// Tools (all 18 instruments), unit conversions, chicken-rabbit, narrative algebra, and conceptual/format plans.
const UNIT_SPECS={
  kgTog:{largeZh:'公斤',smallZh:'克',factor:1000,mixed:false},
  kgPlusg:{largeZh:'公斤',smallZh:'克',factor:1000,mixed:true},
  LTomL:{largeZh:'公升',smallZh:'毫升',factor:1000,mixed:false},
  LPlusmL:{largeZh:'公升',smallZh:'毫升',factor:1000,mixed:true},
  kmTom:{largeZh:'公里',smallZh:'米',factor:1000,mixed:false},
  kmPlusm:{largeZh:'公里',smallZh:'米',factor:1000,mixed:true},
  mTocm:{largeZh:'米',smallZh:'厘米',factor:100,mixed:false},
  mPluscm:{largeZh:'米',smallZh:'厘米',factor:100,mixed:true},
  cmTomm:{largeZh:'厘米',smallZh:'毫米',factor:10,mixed:false},
  cmPlusmm:{largeZh:'厘米',smallZh:'毫米',factor:10,mixed:true}
};

function makeConcept(text,visual,prompts,finalAsk,extra={}){
  return {version:1,kind:'concept',text,givens:[],unknown:{},relation:{visual,prompts,finalAsk,...extra}};
}

export function understandTool(input,core){
  const {text='',tool='',question=null,verify}=input;
  const t=tool||question?.tool||'';
  if(!t)return null;
  const valid=exp=>!!core.evaluate(exp)&&(!verify||verify(exp));
  const raw=text.trim()||question?.prompt||'';

  // 1. Unit conversion tools (8 tools: kgTog..cmPlusmm)
  if(Object.hasOwn(UNIT_SPECS,t)){
    const spec=UNIT_SPECS[t];
    const major=question?.major??raw.match(/(\d+(?:\.\d+)?)/)?.[1];
    const minor=spec.mixed?(question?.minor??raw.match(/\d+(?:\.\d+)?[^\d]+(\d+)/)?.[1]??0):0;
    if(major!=null){
      const exp=spec.mixed?major+'×'+spec.factor+'+'+minor:major+'×'+spec.factor;
      if(!verify||valid(exp))
        return {version:1,kind:'unit-convert',text:raw,givens:[],unknown:{},relation:{...spec,major:String(major),minor:Number(minor)||0,expression:exp}};
    }
  }

  // 2. Dial/Scale/Ruler/Angle/Jug/Thermometer instruments
  if(['scale','jug','thermometer','angle','ruler'].includes(t)){
    const step=question?.step||input.division||null;
    const rawUnit={scale:'g',jug:'mL',thermometer:'°C',angle:'°',ruler:'cm'}[t]||'';
    const unit=question?.unit||input.unit||rawUnit;
    const startVal=question?.start?Number(question.start)*Number(step||1):0;
    const tick=question?.tick!=null?Number(question.tick):null;
    const endVal=tick!=null&&step!=null?tick*Number(step):null;
    const convMap={
      'scale:kg':{conversion:true,conversionOp:'克數 ÷ 1000',conversionWrong:'克數 × 1000',conversionTip:'1000 克 = 1 公斤，小單位換大單位除以 1000。'},
      'jug:L':{conversion:true,conversionOp:'毫升數 ÷ 1000',conversionWrong:'毫升數 × 1000',conversionTip:'1000 毫升 = 1 公升，小單位換大單位除以 1000。'},
      'ruler:mm':{conversion:true,conversionOp:'厘米數 × 10',conversionWrong:'厘米數 ÷ 10',conversionTip:'1 厘米 = 10 毫米，大單位換小單位乘以 10。'},
      'ruler:m':{conversion:true,conversionOp:'厘米數 ÷ 100',conversionWrong:'厘米數 × 100',conversionTip:'100 厘米 = 1 米，小單位換大單位除以 100。'}
    };
    const conv=convMap[t+':'+unit]||{conversion:false};
    // Exact division counts matching online-homework-app/public/js/instruments.js!
    const spaces=(t==='angle'||t==='ruler')?2:5;
    const majorVal=step?Number(step)*spaces:null;
    const baseTick=tick!=null?Math.max(0,Math.floor((tick-1)/spaces)*spaces):null;
    const baseVal=baseTick!=null&&step!=null?baseTick*Number(step):null;
    const extraSpaces=tick!=null&&baseTick!=null?tick-baseTick:null;
    return {version:1,kind:'instrument',text:raw,givens:[],unknown:{},relation:{
      tool:t,step,spaces,majorVal,majorLabel:majorVal?majorVal+rawUnit:'',startVal,endVal,baseVal,extraSpaces,rawUnit,unit,...conv,conversion:!!conv.conversion&&input.conversionReady===true
    }};
  }

  // 3. Clock (read & set)
  if(t==='clock'){
    const mode=question?.mode||(/撥|調/.test(raw)?'set':'read');
    const time=question?.time!=null?Number(question.time):null;
    const hour=mode==='read'&&time!=null?(Math.floor(time/60)%12||12):null;
    const minute=mode==='read'&&time!=null?(time%60):null;
    return {version:1,kind:'instrument',text:raw,givens:[],unknown:{},relation:{tool:'clock',mode,hour,minute}};
  }

  // 4. Polygon
  if(t==='polygon'){
    return {version:1,kind:'instrument',text:raw,givens:[],unknown:{},relation:{tool:'polygon',sides:question?.sides||null}};
  }

  // 5. Fraction shading tool
  if(t==='fraction'){
    const parts=question?.parts||input.parts||4;
    const m=raw.match(/(\d+)\s*\/\s*(\d+)/)||String(question?.answer||'').match(/(\d+)\s*\/\s*(\d+)/);
    if(!m&&!question?.numerator)return {version:1,kind:'instrument',text:raw,givens:[],unknown:{},relation:{tool:'fraction',parts,missing:true}};
    const num=m?+m[1]:question.numerator, den=m?+m[2]:question.denominator||parts;
    return {version:1,kind:'instrument',text:raw,givens:[],unknown:{},relation:{tool:'fraction',shape:question?.shape||'bar',parts,num,den,targetFrac:num+'/'+den}};
  }

  // 6. Number line tool
  if(t==='line'){
    const parts=question?.parts||input.parts||null;
    const fromRaw=question?.from??question?.min;
    const toRaw=question?.to??question?.max;
    const minLabel=fromRaw!=null?String(fromRaw):'起點';
    const maxLabel=toRaw!=null?String(toRaw):'終點';
    let spanStr=null;
    if(fromRaw!=null&&toRaw!=null){
      const sp=core.evaluate('('+String(toRaw)+')-('+String(fromRaw)+')');
      if(sp)spanStr=core.showNumber(sp,/\//.test(String(fromRaw)+String(toRaw)));
    }
    return {version:1,kind:'instrument',text:raw,givens:[],unknown:{},relation:{tool:'line',parts,minLabel,maxLabel,spanStr}};
  }

  // 7. Statistical charts (bar, grouped, pie, trend, icons, draw)
  if(t==='chart'){
    const chartKind=question?.mode==='draw'||input.chartMode==='draw'?'draw':(question?.chartKind||input.chartKind||'bar');
    const chartOp=/平均數/.test(raw)?'mean':/相差|多多少|少多少|差/.test(raw)?'diff':/合共|一共|共有|總共/.test(raw)?'sum':'read';
    const chartStep=chartKind==='icons'?1:question?.step||null;
    const bars=Array.isArray(question?.bars)?question.bars.map(b=>({name:String(b.name),value:Number(b.value)})):null;
    let namedBars=null;
    if(bars){
      const found=bars.filter(b=>raw.includes(b.name)||raw.includes(b.name.replace(/·/g,'')));
      if(found.length===1||found.length===2)namedBars=found;
    }
    return {version:1,kind:'instrument',text:raw,givens:[],unknown:{},relation:{tool:'chart',chartKind,chartOp,chartStep,bars,namedBars}};
  }

  return null;
}

export function understandExtra({text='',question=null,verify,exerciseKind=''},core){
  const raw=text.trim();
  const valid=exp=>!!core.evaluate(exp)&&(!verify||verify(exp));

  // A. Text-based unit conversion (e.g. "1.5 公斤 等於多少克？" or "750 立方厘米的水，即多少毫升？")
  const mVol=raw.match(/(\d+(?:\.\d+)?)\s*立方厘米.*毫升/);
  if(mVol){
    return makeConcept(raw,'capacity',[
      {ask:'1 立方厘米等於多少毫升？',accept:'1',tip:'1 立方厘米和 1 毫升的容量完全相等。',example:'例如 50 立方厘米 = 50 毫升。',why:'容積換算：1 cm³ = 1 mL。',mistakes:{1000:'1 升才是 1000 毫升，1 立方厘米剛好等於 1 毫升！'},choices:[['1','1 毫升'],['1000','1000 毫升']]}
    ],'數值相同，直接寫出毫升數。');
  }
  for(const spec of Object.values(UNIT_SPECS)){
    const reMix=new RegExp('(\\d+)\\s*'+spec.largeZh+'\\s*(\\d+)\\s*'+spec.smallZh+'.*(?:多少|幾|＝|=|\\?|___)\\s*'+spec.smallZh);
    const reOne=new RegExp('(\\d+(?:\\.\\d+)?)\\s*'+spec.largeZh+'.*(?:多少|幾|＝|=|\\?|___)\\s*'+spec.smallZh);
    const mm=spec.mixed?raw.match(reMix):raw.match(reOne);
    if(mm){
      const major=mm[1], minor=spec.mixed?Number(mm[2]):0;
      const exp=spec.mixed?major+'×'+spec.factor+'+'+minor:major+'×'+spec.factor;
      if(!verify||valid(exp))
        return {version:1,kind:'unit-convert',text:raw,givens:[],unknown:{},relation:{...spec,major,minor,dir:'toSmall',expression:exp}};
    }
    // Small -> Large (÷), e.g., "2500 克等於多少公斤？", "350 厘米 = ? 米"
    if(!spec.mixed){
      const reSmall=new RegExp('(\\d+(?:\\.\\d+)?)\\s*'+spec.smallZh+'(?![\\d\\s]*'+spec.largeZh+').*(?:多少|幾|＝|=|\\?|___)\\s*'+spec.largeZh);
      const ms=raw.match(reSmall);
      if(ms){
        const smallVal=ms[1], exp=smallVal+'÷'+spec.factor;
        if(!verify||valid(exp))
          return {version:1,kind:'unit-convert',text:raw,givens:[],unknown:{},relation:{...spec,smallVal,major:smallVal,minor:0,dir:'toLarge',expression:exp}};
      }
    }
  }

  // B. Chicken & Rabbit (雞兔同籠)
  if(/雞/.test(raw)&&/兔/.test(raw)&&/腳/.test(raw)){
    const hm=raw.match(/共\s*(\d+)\s*隻(?!腳)/);
    const lm=raw.match(/(\d+)\s*隻腳/);
    if(hm&&lm){
      const heads=+hm[1], legs=+lm[1];
      const rabbits=(legs-heads*2)/2, hens=heads-rabbits;
      if(Number.isInteger(rabbits)&&rabbits>=0&&hens>=0){
        const ask=/雞有多少隻|幾隻雞/.test(raw)?'hen':'rabbit';
        const exp=ask==='rabbit'?'('+legs+'-'+heads+'×2)÷2':heads+'-('+legs+'-'+heads+'×2)÷2';
        if(!verify||valid(exp)){
          const m1=raw.match(/共\s*\d+\s*隻/), m2=raw.match(/\d+\s*隻腳/);
          const askQ=raw.match(/[^，。？]+(?:多少隻|幾隻)[^。？]*[？?]?$/)?.[0]||'求隻數';
          const givens=[];
          if(m1)givens.push({id:'a',value:String(heads),unit:'隻',label:'總隻數',quote:m1[0],start:m1.index,occurrence:0});
          if(m2)givens.push({id:'b',value:String(legs),unit:'隻腳',label:'總腳數',quote:m2[0],start:m2.index,occurrence:0});
          const unknown={start:raw.lastIndexOf(askQ),quote:askQ,label:askQ,unit:'隻'};
          return {version:1,kind:'chicken-rabbit',text:raw,givens,unknown,relation:{heads,legs,rabbits,hens,ask,expression:exp}};
        }
      }
    }
  }

  // C. Narrative Algebra Word Problems (without explicit "=" in text)
  if(/x|X|新進了多少/.test(raw)&&verify){
    // C1. 周長與未知闊: 長 L，寬 x，周長 P -> 2(L + x) = P
    const mPerimX=raw.match(/長[是為]?\s*(\d+)\s*(?:厘米|米).*?[寬闊][是為]?\s*[xX].*?(?:周長|周界)[是為]?\s*(\d+)/);
    if(mPerimX){
      const L=+mPerimX[1], P=+mPerimX[2], exp='('+P+'÷2)-'+L;
      if(valid(exp))return {version:1,kind:'balance',text:raw,givens:[],unknown:{},relation:{story:'perimeter',mode:'grouped',outer:'2',op:'+',offset:String(L),right:String(P),undo:'-',afterDiv:String(P/2),expression:exp}};
    }
    // C2. 原有 x 元，買 k 件每件 p 元，剩 r 元 -> x - k×p = r
    const mXSpend=raw.match(/[xX]\s*元.*?買了?\s*(\d+)\s*[支枝個張本盒包件].*?每[支枝個張本盒包件]\s*(\d+)\s*元.*?剩[下餘]?\s*(\d+)\s*元/);
    if(mXSpend){
      const k=+mXSpend[1], p=+mXSpend[2], rem=+mXSpend[3], spent=k*p, exp=rem+'+'+spent;
      if(valid(exp))return {version:1,kind:'balance',text:raw,givens:[],unknown:{},relation:{story:'spend',pair:[k,p],factor:1,op:'-',offset:spent,right:rem,undo:'+',afterOffset:String(rem+spent),expression:exp}};
    }
    // C3. 總數 T，分給 x 人每人 a（或買 a 件每件 x 元），剩 r -> ax + r = T
    const mAxPlusR=raw.match(/(\d+)\s*[瓶元顆粒支枝本個].*?(?:每人分?\s*(\d+)|買了?\s*(\d+)\s*[支枝個本盒包件]).*?剩[下餘]?\s*(\d+)/);
    if(mAxPlusR){
      const T=+mAxPlusR[1], a=+(mAxPlusR[2]||mAxPlusR[3]), rem=+mAxPlusR[4], exp='('+T+'-'+rem+')÷'+a;
      if(a>0&&valid(exp))return {version:1,kind:'balance',text:raw,givens:[],unknown:{},relation:{story:'share',factor:a,op:'+',offset:rem,right:T,undo:'-',afterOffset:String(T-rem),expression:exp}};
    }
    // C4. 爸爸年齡是小明的 k 倍（可加多 m 歲），爸爸 T 歲 -> kx (+ m) = T
    const mAgeX=raw.match(/(\d+)\s*倍(?:多\s*(\d+))?.*?(?:爸爸|媽媽|哥哥|姊姊).*?(\d+)\s*歲/);
    if(mAgeX){
      const k=+mAgeX[1], m=+(mAgeX[2]||0), T=+mAgeX[3], exp=m?'('+T+'-'+m+')÷'+k:T+'÷'+k;
      if(valid(exp))return {version:1,kind:'balance',text:raw,givens:[],unknown:{},relation:{story:'multiple',factor:k,op:m?'+':'',offset:m,right:T,undo:m?'-':'',afterOffset:String(T-m),expression:exp}};
    }
    // C5. 原有 A，借出 B，新進 x，現有 C -> x + (A - B) = C
    const mStockX=raw.match(/原有[^\d]*(\d+)[^\d]*(?:借出|拿走|用去)[^\d]*(\d+)[^\d]*新進[^\d]*現[在有][^\d]*(\d+)/);
    if(mStockX){
      const A=+mStockX[1], B=+mStockX[2], C=+mStockX[3], left=A-B, exp=C+'-'+left;
      if(left>=0&&valid(exp))return {version:1,kind:'balance',text:raw,givens:[],unknown:{},relation:{story:'stock',pair:[A,B],factor:1,op:'+',offset:left,right:C,undo:'-',afterOffset:String(C-left),expression:exp}};
    }
  }

  // D. Conceptual / Geometry / Number Sense / All non-calc formats (choice, multi, fill, order, sort, match)
  const kind=exerciseKind||question?.type||'';
  const nonCalc=['choice','multi','fill','order','sort','match'].includes(kind);

  function method(visual,ask,yes,no,tip,extra={}){
    return makeConcept(raw,visual,[{ask,accept:'try',choices:[['try',yes],['other',no]],tip,example:extra.example||({cut:'例如把紙片剪開，兩塊各多一條切邊。',bisect:'例如把南和西之間的角分成兩個相等的小角。',turn:'例如面向東，向右轉四分之一圈會面向南。',prism:'例如方柱橫切後，比對上下兩個面。',tri:'例如把紙角疊在三角尺的一個角上。',quad:'例如用紙角逐一檢查窗框的角。',circle:'例如從輪軸向輪邊拉幾條線，再比較長度。'})[visual]||'例如用紙角量書角，先對準頂點。',why:tip,mistakes:{other:tip}}],extra.finish||'回到原題，按剛才的發現自己作答。',extra);
  }
  if(/對角線.*剪開/.test(raw))return method('cut','剪開之後，怎樣辨認每一塊？','沿切口和外邊數一圈','只數原來的外邊','剪開後，切口也成為新圖形的邊。');
  if(/正北和正東|北.*東.*正中間/.test(raw))return method('bisect','怎樣找兩個方向的正中間？','把兩方向的夾角平分','從東再轉一個直角','先找出北和東，再看夾角內的方向。');
  if(/面向北.*向右轉/.test(raw))return method('turn','面向北，向右轉直角該怎樣轉？','順時針轉四分之一圈','逆時針轉半圈','想像自己站在箭頭起點，先找右手。');
  if(/壹毫/.test(raw))return method('coin','硬幣上的「壹」表示甚麼？','看作一個單位','看作十個單位','比較同一枚硬幣的兩種叫法。',{example:'例如「貳毫」也叫兩角。',finish:'毫和角是同一個幣值單位。再看看硬幣上的數字。'});
  if(/變化趨勢/.test(raw))return method('format','要看變化，應怎樣安排每日的數據？','按日子順序比較升降','把一星期的數值加起來','總和不能告訴你在哪一天升高。',{sub:'charts',example:'例如逐天比較一星期的降雨量。'});
  if(/因數/.test(raw)&&!/公因數/.test(raw)&&/\d+\s*的因數/.test(raw)){
    const n=Number(raw.match(/(\d+)\s*的因數/)[1]);
    const optNums=Array.isArray(question?.options)?question.options.map(o=>Number(String(o||'').trim())).filter(x=>Number.isInteger(x)&&x>=2&&x<=Math.max(n,12)):[];
    const trySizes=[...new Set(optNums)].slice(0,5);
    const plan=method('divisor','試一個數是不是因數，怎樣分組？','用題目的總數按候選數分組','把候選數當總數','總數固定，看看按候選數分組有沒有剩餘。',{n,...(trySizes.length>=2?{trySizes}:{}),example:'例如 14 粒每組 4 粒，最後剩 2 粒。',finish:/倍數/.test(raw)?'檢查因數後，還要核對另一個倍數條件。':'逐一試分，找出沒有餘數的組法。'});
    const div=raw.match(/(\d+)\s*的倍數/);
    if(div)plan.relation.prompts.push({ask:'再檢查倍數，要把哪個數拿來除？',accept:'candidate',choices:[['candidate','把候選數除以 '+div[1]],['total','把總數除以 '+div[1]]],tip:'第二個條件要檢查的是候選數。',example:'例如 20 是 5 的倍數，因為 20 可以被 5 整除。',why:'兩個條件須同時成立。'});
    return plan;
  }
  // D1. Order format (由細到大 / 由小至大 / 由大到細 / 由大至小)
  if(kind==='order'||/由[細小][到至]大|由大[到至][細小]|從[細小][到至]大|從大[到至][細小]|順序排列/.test(raw)){
    const asc=/由[細小][到至]大|從[細小][到至]大|遞增/.test(raw);
    const isFrac=/分數|\d+\/\d+/.test(raw), isPct=/百分數|%/.test(raw), isDec=/小數|\d+\.\d+/.test(raw);
    const mode=isPct?'percent':isFrac?'fraction':isDec?'decimal':'integer';
    return makeConcept(raw,'order-compare',[
      {ask:asc?'「由小至大」最左邊應放哪一個數？':'「由大至小」最左邊應放哪一個數？',accept:'edge',tip:asc?'由最小開始，愈往右愈大。':'由最大開始，愈往右愈小。',example:asc?'例如 12、35、89。':'例如 89、35、12。',why:'先確定方向，再逐對比較。',mistakes:{wrong:'看清楚題目是「由小至大」還是「由大至小」！'},choices:[['edge',asc?'最小的數':'最大的數'],['wrong',asc?'最大的數':'最小的數']]},
      isFrac
        ?{ask:'比較分數的大小時，怎樣最準確？',accept:'high',tip:'先把分數通分成同分母，或與 1/2、1 比較。',example:'例如比 1/2 和 2/3，通分成 3/6 和 4/6，4/6 較大。',why:'每份大小相同後，直接比較分子。',mistakes:{low:'分母越大反而代表每份切得越細，不能只看分母大！'},choices:[['high','先通分成同分母，再比較分子'],['low','直接看哪個分母最大']]}
        :{ask:'比較多位數或小數的大小時，應從哪一位開始比？',accept:'high',tip:'整數位越多數越大；整數位相同時，由最高位逐位往右比。',example:'例如比 0.48 和 0.5，個位相同就比十分位（5>4）。',why:'先對齊數位，再從最高位逐位比較。',mistakes:{low:'最後一位大不代表整個數大，要先比最高位！'},choices:[['high','先對齊數位，再從最高位比起'],['low','只比最後一位數字']]}
    ],'按順序排好後，由左至右再讀一次檢查。',{asc,mode,diagramNote:asc?'最小 → 較小 → 較大 → 最大':'最大 → 較大 → 較小 → 最小'});
  }

  // D2. Sort format (分類，例如按是否為 5 或 100 的倍數、算式結果、分數大小等)
  if(kind==='sort'||(/分類/.test(raw)&&/倍數|因數|質數|奇數|偶數/.test(raw))){
    const mDiv=raw.match(/(\d+)\s*的倍數/);
    const d=mDiv?mDiv[1]:'';
    if(/算式|計算結果/.test(raw)){
      return makeConcept(raw,'sort-calc',[
        {ask:'把算式按結果大小分類，可以先用甚麼方法？',accept:'est',tip:'先估算大概數值，接近界線的算式再用直式或心算精確計算。',example:'例如判斷 480 + 620 是否大於 1000：400 + 600 已是 1000，所以一定大於 1000。',why:'先估算可加快判斷，接近分界線再仔細算出準確值。',mistakes:{guess:'不能只看數字個數猜測，要估算或實際計算！'},choices:[['est','先估算大小，接近界線時精確計算'],['guess','只看算式第一個數字決定']]}
      ],'逐張算式計算或估算後，放進正確的分類框。',{banner:'算式結果分類',bins:['較大一組','較小一組'],exText:'例：480 + 620 > 400 + 600 = 1000'});
    }
    if(!d||Number(d)<2||Number(d)>100)return method('categories','把卡片分組之前，先看甚麼？','讀每個分類框的條件','只看卡片排在哪裏','找出每組的共同特徵，再逐張卡核對。',{example:'例如按顏色分類時，大小不同的紅色卡片也放在同一組。',finish:'讀一次組名，逐張檢查有沒有放錯。',banner:'讀組名 → 找條件 → 核對卡片',diagramNote:'每張卡都要符合所在組的條件'});
    return makeConcept(raw,'factor',[
      {ask:d?'怎樣判斷一個數是不是 '+d+' 的倍數？':'做分類題時，怎樣檢驗每個項目？',accept:'div',tip:d?'能被 '+d+' 整除（餘數為 0）才是 '+d+' 的倍數。':'把每個項目逐一對照分類條件。',example:d==='5'?'5 的倍數個位一定是 0 或 5。':d==='100'?'100 的倍數末尾有兩個 0。':'逐一檢驗條件，放入相應類別。',why:'按明確數學條件逐個檢驗。',mistakes:{even:'偶數不一定能被 '+d+' 整除，要用除法檢查餘數！',tens:'只看十位數字不能判斷是否為 '+d+' 的倍數！'},choices:d?[['div','檢查能否被 '+d+' 整除（餘數為 0）'],['even','只要是雙數（偶數）就可以'],['tens','只要十位是 '+d+' 就可以']]:[['div','逐項核對每個數是否符合條件'],['even','只看大小把一半放左邊、一半放右邊']]}
    ],'逐個數檢驗後，放進正確的分類框。',{div:Number(d)});
  }

  // D3. Match format — distinguish Fraction/Decimal/Percent vs Shapes (never match 左邊/右邊 as geometry 邊!)
  const rawNoSideWords=raw.replace(/[左右旁這那哪上下前後]邊/g,'');
  if((kind==='match'||/配對/.test(raw))&&/分數.*小數|小數.*分數|百分數/.test(raw)){
    return makeConcept(raw,'match-equiv',[
      {ask:'把分數化成小數，要用哪種運算？',accept:'div',tip:'把分子除以分母（或擴分成分母 10、100），就得到等值小數。',example:'例如 3/5 ＝ 3 ÷ 5 ＝ 0.6（或 6/10 ＝ 0.6）。',why:'分數線就代表除號：分子 ÷ 分母。',mistakes:{add:'不能把分子和小數點直接拼起來，要用分子除以分母！'},choices:[['div','分子 ÷ 分母（或擴分成十分之幾／百分之幾）'],['add','直接把分子和分母用小數點隔開']]}
    ],'逐一把左邊換算成等值數，再配對右邊的答案。',{banner:'分數與小數等值配對',leftTitle:'分數',rightTitle:'小數',bridgeLabel:'分子 ÷ 分母',exLeft:'3/5',exMid:'3 ÷ 5 ＝ 6/10',exRight:'0.6'});
  }
  if((kind==='match'||/配對/.test(raw))&&/方形|菱形|四邊形|梯形|平行四邊形/.test(rawNoSideWords)&&!/對稱|面積|周界|立體|多邊形|角柱|角錐/.test(rawNoSideWords)){
    return makeConcept(raw,'quad',[
      {ask:'分辨正方形、長方形和菱形時，要看哪兩項？',accept:'both',tip:'同時檢查「四條邊是否等長」和「四個角是否都是直角」。',example:'例如比較兩個三角形，既看邊長，也量角。',why:'邊長和角度兩項條件合起來才能唯一分辨圖形。',mistakes:{sides:'有沒有兩個圖形的邊長特徵相同？',angles:'有沒有兩個圖形的角完全一樣？'},choices:[['both','同時看邊長和有沒有四個直角'],['sides','只看四條邊是否等長'],['angles','只看有沒有四個直角']]}
    ],'逐一核對每個圖形的邊和角，完成配對。');
  }

  // D4. Symmetry (軸對稱與對稱軸)
  if(/對稱軸|對摺|軸對稱/.test(raw)){
    return method('fold','如何檢查一條線是不是對稱軸？','沿線對摺，比較兩邊能否完全重合','只看兩邊面積是否相等','面積相等時，形狀和位置也要對得上。',{n:/正五邊形/.test(raw)?5:4,wide:/長方形/.test(raw)&&!/正方形和/.test(raw),example:'例如把一個圓沿直徑對摺。'});
  }

  // D5. Circle (圓心、半徑、直徑、圓周、圓面積)
  if(/圓心|半徑|直徑|圓周|圓面積/.test(raw)){
    if(/圓心.*字母/.test(raw))return method('letter','找中心的記號時，要看哪一個位置？','圓內各條直徑的交點旁','圓周任意一點旁','先找中心，再回想課本的常用記號。',{example:'例如線段兩端常標 A 和 B。'});
    if(/圓心|距離都?相同|等距|哪一點/.test(raw)&&!/直徑|求圓周長/.test(raw)){
      return makeConcept(raw,'centre',[
        {ask:'比較兩個起點，怎樣檢查距離相同？',accept:'measure',tip:'輪流從甲、乙連線到圓周上不同位置。',example:'試從操場不同位置量到跑道兩端的距離。',why:'比較同一起點伸向不同方向的線段。',choices:[['measure','同一起點，量往圓周的幾條線'],['across','只量一條穿過圓形的線']],mistakes:{across:'只有一條線，怎能比較不同方向的長度？'}}
      ],'找出各線等長的起點，再對照題目選項。');
    }
    if(kind==='multi')return method('circle','如何檢查圖中各線段的說法？','看兩端位置和是否經過中心','只看線段的顏色','試拉出另一條半徑，比較兩端位置。');
    if(/圓周長|圓周/.test(raw)){
      return makeConcept(raw,'circle',[
        {ask:'已知直徑，求圓周要用哪條公式？',accept:'pid',tip:'圓周 ＝ π × 直徑（或 2 × π × 半徑）。',example:'直徑 10 米，圓周 ≈ 3.14 × 10 = 31.4 米。',why:'圓周與直徑成正比，比例是 π。',mistakes:{area:'π × 半徑 × 半徑是圓面積，不是圓周！',half:'直徑乘 π 才是圓周，不用除以 2！'},choices:[['pid','π × 直徑'],['area','π × 半徑 × 半徑'],['half','π × 半徑']]}
      ],'代入題目的直徑和 π 計算圓周。');
    }
    if(/圓面積/.test(raw)){
      return makeConcept(raw,'disk',[
        {ask:'已知半徑 r，求圓面積要用哪條公式？',accept:'pir2',tip:'圓面積 ＝ π × 半徑 × 半徑。',example:'半徑 2 厘米，面積 ≈ 3.14 × 2 × 2。',why:'圓面積是 π 乘半徑的平方。',mistakes:{circ:'2 × π × 半徑是圓周，面積要把半徑乘自己！'},choices:[['pir2','π × 半徑 × 半徑'],['circ','2 × π × 半徑']]}
      ],'先算半徑 × 半徑，再乘 π。');
    }
    return makeConcept(raw,'circle',[
      {ask:'在同一個圓內，直徑和半徑有甚麼關係？',accept:'double',tip:'直徑穿過圓心，等於 2 條半徑接在一起。',example:'半徑 7 厘米，直徑是 14 厘米。',why:'直徑 ＝ 半徑 × 2，半徑 ＝ 直徑 ÷ 2。',mistakes:{half:'直徑比半徑長，是半徑的 2 倍！'},choices:[['double','直徑是半徑的 2 倍'],['half','半徑比直徑長']]},
      {ask:'圓心（通常記作 O）到圓周上每一點的距離怎樣？',accept:'eq',tip:'圓心到圓周各點的線段都是半徑，長度全部相等。',example:'畫圓時圓規針尖放在圓心，張開的距離就是半徑。',why:'圓心到圓周處處等距。',mistakes:{diff:'圓周上所有點到圓心的距離都相等！'},choices:[['eq','全部相等（都是半徑）'],['diff','遠近不同']]}
    ],'按圓心、半徑和直徑的關係作答。');
  }

  // D6. Triangles (等邊、等腰、直角三角形 — conceptual/classification, not area/perimeter calculation)
  if(/三角形/.test(raw)&&/邊|角|等邊|等腰|直角/.test(raw)&&!/面積|周界|周長|多少平方米|多少平方厘米|多少元/.test(raw)){
    const lengths=raw.match(/(\d+)\s*[、,，]\s*(\d+)\s*[、,，和及]\s*(\d+)/);
    if(lengths){
      const sides=lengths.slice(1).map(Number).sort((a,b)=>a-b);
      if(sides[0]>0&&sides[0]+sides[1]>sides[2])return makeConcept(raw,'triangleSides',[
        {ask:'把三條邊對齊，最多有幾條一樣長？',accept:String([3,2,0][new Set(sides).size-1]),tip:'逐條比較對齊後的右端。',example:'例如 4、6、7 的右端各不相同。',why:'相等的邊對齊左端後，右端也重合。',choices:[['0','沒有相等的邊'],['2','兩條'],['3','三條']],mistakes:{3:'要三條右端都重合才算。',0:'檢查有沒有重複出現的長度。',2:'再看看第三條是否也一樣長。'}}
      ],'用相等的邊數判斷三角形的種類。',{sides});
    }
    const angle=/直角|紙張的角/.test(raw);
    return angle?method('tri','要檢查一個角，紙角應放在哪裏？','頂點重疊，一邊對齊','只貼在邊的中間','先把紙角頂點貼着要量的角，再比較另一邊。',{finish:/等長/.test(raw)?'再檢查有多少條邊等長，兩種條件都要符合。':'按比對結果選出合適的名稱。'}):method('tri','按邊長分類要比較甚麼？','比較各邊是否一樣長','只看尖角朝向','把三邊的長度逐一比較。',{example:'例如量三枝紙條，將左端對齊，再看右端。'});

  }

  // D7. Quadrilaterals, perpendicular & parallel lines (conceptual/properties — never hijack numeric area/perimeter/fraction stories)
  if(/正方形|長方形|菱形|梯形|平行四邊形|互相垂直|距離處處相等|平行線|互相平行|四條.*(?:相等|一樣長|等長)|四邊等長|四個角.*直角/.test(raw)&&
     (!/面積|周界|周長|多少平方米|多少平方厘米|多少元|多少米|多少厘米|幾分之幾/.test(raw)||/性質|描述|正確|直角|對邊|四條邊|對角線|平行|垂直|甚麼圖形|哪個圖形/.test(raw))){
    if(/距離處處相等|平行線|互相平行/.test(raw)){
      return makeConcept(raw,'parallel',[
        {ask:'兩條直線處處距離相等且永不相交，叫甚麼？',accept:'parallel',tip:'像火車路軌一樣，兩條線處處保持相同距離，無限延長也不會相交。',example:'長方形的上下兩條對邊就是一組平行線。',why:'同平面內永不相交、處處等距的兩條直線互相平行。',mistakes:{perp:'互相垂直的兩條直線會相交成直角，不會處處保持相同距離！'},choices:[['parallel','互相平行（平行線）'],['perp','互相垂直']]}
      ],'觀察實驗圖中兩線距離，選出正確關係。');
    }
    if(/互相垂直/.test(raw)){
      return method('quad','怎樣檢查交點周圍的角？','用紙角沿交點逐個比對','只量直線的長度','把紙角頂點放在交點上，再順時針轉動。',{perp:true});
    }
    return method('quad','要核對邊和角，該怎樣檢查？','量邊長，用紙角對準頂點','只憑圖形擺放方向','轉動圖形不會改變邊長和角的大小。',{example:'例如把書本轉斜，四周的邊長會改變嗎？'});
  }

  // D8. 3D Solids, cross-sections, volume, prisms/pyramids (require solid/shape context for 罐頭!)
  if(/截面|立體|圓柱|圓錐|角柱|角錐|長方體|正方體|球體|體積|立方厘米|頂點.*稜|稜.*面/.test(raw)||(/罐頭/.test(raw)&&/形狀|立體|像|平面|曲面|底面|尖頂/.test(raw))){
    if(/體積/.test(raw)){
      return makeConcept(raw,'volume',[
        {ask:'求長方體體積，要把長、闊、高怎樣運算？',accept:'mul',tip:'體積 ＝ 長 × 闊 × 高。',example:'長 4、闊 2、高 3，體積 = 4×2×3 = 24 立方厘米。',why:'底面積（長×闊）再乘高得體積。',mistakes:{add:'相加只算邊長和，體積要用乘法：長 × 闊 × 高！'},choices:[['mul','長 × 闊 × 高'],['add','長 ＋ 闊 ＋ 高']]}
      ],'代入題目的長、闊、高計算體積。');
    }
    if(/三角柱/.test(raw)&&/截面/.test(raw))return method('prism','橫切後應拿哪個面來比較？','與切面平行的底面','只看側面的高度','試把切面沿柱身移到底面。');
    if(/截面/.test(raw)){
      return method('solid','切開後，該把切面與哪裏比較？','平行的底面','彎曲的側面','移動切面，看看輪廓會否改變。',{example:'例如橫切一根方柱，試把切面和底面疊起來。'});
    }
    if(/角柱|角錐|長方體|正方體|球體|頂點|稜/.test(raw)){
      return makeConcept(raw,'solid',[
        {ask:'角柱和角錐的側面各是甚麼形狀？',accept:'side',tip:'角柱有上下兩個相同底面，側面是長方形；角錐只有一個底面和尖頂，側面是三角形。',example:'五角柱側面是長方形；四角錐側面是三角形。',why:'先分清「柱體」和「錐體」，再數底面邊數。',mistakes:{same:'角錐的側面匯聚到尖頂，是三角形，不是長方形！'},choices:[['side','角柱側面是長方形，角錐側面是三角形'],['same','兩者側面都是長方形']]},
        {ask:'n 邊形底的角柱或角錐，怎樣由底面邊數數面數？',accept:'base',tip:'角柱有 n 個側面加 2 個底面（共 n+2 面）；角錐有 n 個側面加 1 個底面（共 n+1 面）。',example:'三角柱有 3+2=5 面；四角錐有 4+1=5 面。',why:'先確定底面形狀（邊數 n），再推算面、稜、頂點。',mistakes:{just:'別忘了把底面也算進去！角柱有上下 2 個底面，角錐有 1 個底面。'},choices:[['base','角柱＝底邊數＋2 面；角錐＝底邊數＋1 面'],['just','面數就等於底面邊數']]}
      ],'先找出立體的底面形狀，再核對面、稜或頂點數。');
    }
    return method('solid','如何分辨平面和曲面？','看整個面能否貼平桌面','只看那一面是否朝上','轉動立體，再試把每一個面放在桌面上。',{example:'例如球放在桌面時，只有一點碰到桌面。'});
  }

  // D8b. Angles classification (銳角、直角、鈍角、平角、周角)
  if(/銳角|鈍角|平角|周角|比直角小|比直角大|是甚麼角|哪一?個角|哪一?種角|\d+\s*°.*角/.test(raw)){
    return makeConcept(raw,'angle-type',[
      {ask:'跟 90° 直角比較，銳角和鈍角有甚麼分別？',accept:'cmp',tip:'小於 90° 是銳角，等於 90° 是直角，大於 90° 且小於 180° 是鈍角。',example:'例如 45° 是銳角，90° 是直角，125° 是鈍角，180° 是平角。',why:'以 90° 直角為基準即可準確分類。',mistakes:{flip:'銳角比 90° 小（尖尖的），鈍角比 90° 大（張得較開）！'},choices:[['cmp','銳角小於 90°，鈍角大於 90°（小於 180°）'],['flip','銳角大於 90°，鈍角小於 90°']]}
    ],'將角度與 90° 直角比較，選出正確名稱。');
  }

  // D8c. Choosing appropriate measurement units (must actually ask for the unit, not a story problem with "約 12 米")
  if(/合適的?單位|哪一?個單位|甚麼單位|用甚麼單位|最適合用哪|(?:量度|測量).*(?:長度|距離|高度|重量|容量|厚度).*(?:單位|用哪|最適合)|(?:長度|高度|重量|容量|距離)約(?:為|是)?\s*\d+\s*(?:___|？|\?|\(\s*\))/.test(raw)){
    const dim=/重量|重約|公斤|克|kg|體重|書包重|蘋果重|米重/.test(raw)?'weight':
      /容量|毫升|公升|mL|水瓶|水壺|杯|湯匙|浴缸|水箱/.test(raw)?'capacity':'length';
    const qMap={
      length:{ask:'量度物體長度或距離時，怎樣選用合適單位？',tip:'硬幣厚用毫米(mm)，鉛筆用厘米(cm)，課室門用米(m)，城市距離用公里(km)。',example:'例如鉛筆長約 15 厘米，香港至深圳距離用公里。',choices:[['ref','先與身邊實物比較（如手指闊約 1 厘米）'],['big','一律選最大的公里']]},
      weight:{ask:'量度物體重量時，甚麼時候用克、甚麼時候用公斤？',tip:'輕小物（回形針約 1 克、蘋果約 200 克）用克；較重物（書包、人、一袋米）用公斤。',example:'例如一袋米重 5 公斤，一粒糖重 5 克。',choices:[['ref','輕小物用克(g)，較重物用公斤(kg)'],['big','所有東西都用公斤']]},
      capacity:{ask:'量度液體容量時，怎樣區分毫升和公升？',tip:'小容量（滴管約 1 毫升、細盒飲品 250 毫升）用毫升；大容量（大支水 1 公升、水桶）用公升。',example:'1 公升 ＝ 1000 毫升，一罐汽水約 330 毫升。',choices:[['ref','少量液體用毫升(mL)，大量液體用公升(L)'],['big','所有液體都用公升']]}
    }[dim];
    return makeConcept(raw,'choose-unit',[
      {ask:qMap.ask,accept:'ref',tip:qMap.tip,example:qMap.example,why:'用生活常見實物作參照，最容易選出合適單位。',mistakes:{big:'要配合數值與實物大小，選太大的單位會不合常理！'},choices:qMap.choices}
    ],'對照上方生活實物尺標，選出最合理的單位。',{dim});
  }

  // D8d. Rounding & Estimation (四捨五入、近似值、取至十位/百位/千位/十分位、估算)
  if(/四捨五入|近似值|取至|約等於|估算/.test(raw)){
    const num=raw.match(/\d+(?:\.\d+)?/)?.[0]||'';
    const target=raw.match(/(?:十萬|萬|千|百|十|個|十分|百分)位/)?.[0]||'指定數位';
    return makeConcept(raw,'rounding',[
      {ask:'四捨五入取至'+target+'，要看哪一位數字？',accept:'right',tip:'要看「'+target+'」右邊緊鄰的那一位數字。',example:'例如把 3478 取至百位，要看百位右邊的十位數字 7。',why:'由目標位右邊一位決定「捨去」還是「進 1」。',mistakes:{self:'不是看'+target+'自己，要看它右邊緊鄰的那一位！'},choices:[['right','看'+target+'右邊緊鄰的那一位'],['self','只看'+target+'自己原本的數字']]},
      {ask:'那一位數字是幾多時要「進 1」？',accept:'59',tip:'0、1、2、3、4 捨去（四捨）；5、6、7、8、9 向前一位進 1（五入）。',example:'例如 3478 十位是 7（≥5），進 1 得 3500。',why:'記住「0–4 捨去，5–9 進 1」。',mistakes:{49:'4 屬於「四捨」要捨去，5 或以上才進 1！'},choices:[['59','5、6、7、8、9 向前進 1；0–4 捨去'],['49','4 或以上都要進 1']]}
    ],'找出決定位數字，按四捨五入求出近似值。',{num,target});
  }

  // D8e. Number Patterns / Sequences (數的規律 / 數列)
  const seqMatches=[...raw.matchAll(/\d+(?:\.\d+)?/g)].map(m=>Number(m[0]));
  if((/規律|數列|下一個數|填上適當的數|依規律|按規律/.test(raw)&&seqMatches.length>=3)||(/^\s*\d+\s*[,，、]\s*\d+\s*[,，、]\s*\d+/.test(raw)&&seqMatches.length>=3)){
    const seq=seqMatches.slice(0,5);
    const diffs=[];
    for(let i=1;i<seq.length;i++)diffs.push(Number((seq[i]-seq[i-1]).toFixed(6)));
    const sameDiff=diffs.every(d=>d===diffs[0])&&diffs[0]!==0;
    const ratios=seq.every(x=>x>0)?seq.slice(1).map((v,i)=>Number((v/seq[i]).toFixed(6))):[];
    const sameRatio=!sameDiff&&ratios.length>=2&&ratios.every(r=>r===ratios[0])&&ratios[0]!==1&&Number.isInteger(ratios[0]);
    if(sameDiff){
      const d=diffs[0], up=d>0, absD=Math.abs(d);
      return makeConcept(raw,'pattern',[
        {ask:'觀察相鄰兩數，數列是愈來愈大還是小？',accept:up?'up':'down',tip:'比較 '+seq[0]+' 和 '+seq[1]+' 的大小。',example:up?'例如 3 → 7 愈來愈大，是加法或乘法。':'例如 20 → 16 愈來愈小，是減法或除法。',why:'先判斷增減方向，再計算每次相差多少。',mistakes:{[up?'down':'up']:up?seq[1]+' 比 '+seq[0]+' 大，數列在增加！':seq[1]+' 比 '+seq[0]+' 小，數列在減少！'},choices:[['up','愈來愈大（每次增加）'],['down','愈來愈小（每次減少）']]},
        {ask:'相鄰兩數每次'+(up?'加':'減')+'多少？',task:'fill',accept:String(absD),tip:'算一算 '+Math.max(seq[0],seq[1])+' − '+Math.min(seq[0],seq[1])+'，再用下一對檢查。',example:'例如 3, 7, 11 每次相差 4，填 4。',why:'找出固定公差，就能推算空缺的數。',key:'stepDiff'}
      ],'把最後一個已知數'+(up?'加':'減')+'上公差，求出空缺的數。',{seq,kind:'arith',step:d});
    }
    if(sameRatio){
      const rat=ratios[0];
      return makeConcept(raw,'pattern',[
        {ask:'相鄰兩數的差不同，試看後數是前數的幾倍？',task:'fill',accept:String(rat),tip:'算一算 '+seq[1]+' ÷ '+seq[0]+'，再用下一對驗證。',example:'例如 2, 6, 18 每次乘 3，填 3。',why:'等比數列每次乘以相同的倍數。',key:'stepDiff'}
      ],'把已知數乘以相同的倍數，求出下一個數。',{seq,kind:'geom',step:rat});
    }
    return makeConcept(raw,'pattern',[
      {ask:'找數列規律時，第一步應該先做甚麼？',accept:'adj',tip:'先逐對計算相鄰兩數的差（或倍數），寫在箭嘴上方。',example:'例如 1, 2, 4, 7 的差是 +1, +2, +3，下一個差是 +4。',why:'寫出相鄰兩數的變化，規律就會一目了然。',mistakes:{first:'只看第一個和最後一個數看不出每步的變化，要逐對看相鄰兩數！'},choices:[['adj','逐對算出相鄰兩數的差或倍數'],['first','只看第一個和最後一個數']]}
    ],'在箭嘴上標出每一步的變化，再推算空格的數。',{seq,kind:'general'});
  }

  // D8f. Prime / Composite / Odd / Even (質數、合成數、單數、奇數、雙數、偶數)
  if(/質數|合成數|奇數|偶數|單數|雙數/.test(raw)){
    if(/質數|合成數/.test(raw)){
      return makeConcept(raw,'prime',[
        {ask:'一個數要符合甚麼條件才是「質數」？',accept:'two',tip:'質數大於 1，且只有 1 和它自己剛好 2 個因數。',example:'例如 2、3、5、7、11 是質數；1 只有 1 個因數，既不是質數也不是合成數。',why:'數清楚因數個數：剛好 2 個是質數，3 個或以上是合成數。',mistakes:{odd:'9 和 15 都是單數但能被 3 整除，所以單數不一定是質數！而且 2 是偶數質數！'},choices:[['two','大於 1，且只有 1 和自己 2 個因數'],['odd','只要是單數（奇數）就是質數']]}
      ],'逐個檢查有幾個因數（注意 1 非質數）。');
    }
    return makeConcept(raw,'prime',[
      {ask:'怎樣快速分辨偶數（雙數）和奇數（單數）？',accept:'ones',tip:'看個位數字：0、2、4、6、8 是偶數（能被 2 整除）；1、3、5、7、9 是奇數。',example:'例如 248 個位是 8，是偶數；351 個位是 1，是奇數。',why:'個位決定能否被 2 整除。',mistakes:{first:'不能看最高位，要看最右邊的個位數字！'},choices:[['ones','看個位：0,2,4,6,8 是偶數，其餘是奇數'],['first','看最左邊第一位數字']]}
    ],'檢查每個數的個位數字，選出正確答案。',{parity:true});
  }

  // D9. Place Value & Counting (個十百千萬位數字、順數倒數)
  if(/[個十百千萬]位數字|順數|倒數/.test(raw)){
    const num=raw.match(/\d{1,9}/)?.[0]||'';
    if(/順數|倒數/.test(raw)){
      const fwd=/順數/.test(raw);
      return makeConcept(raw,'format',[
        {ask:fwd?'「順數」下一個數要加 1 還是減 1？':'「倒數」下一個數要加 1 還是減 1？',accept:fwd?'add':'sub',tip:fwd?'順數是由小到大，每次加 1。':'倒數是由大到小，每次減 1。',example:fwd?'7 順數下一個是 8。':'7 倒數下一個是 6。',why:'確認數數方向再加減 1。',mistakes:{[fwd?'sub':'add']:fwd?'順數是愈數愈大，要加 1！':'倒數是愈數愈小，要減 1！'},choices:[['add','加 1（變大）'],['sub','減 1（變小）']]}
      ],'按方向數出下一個數。',{num,fwd,banner:'順數與倒數',diagramNote:fwd?'順數：每次 ＋1':'倒數：每次 −1'});
    }
    return makeConcept(raw,'place',[
      {ask:'看數位表時，由最右邊開始第一位是甚麼位？',accept:'ones',tip:'由右至左依次是：個位、十位、百位、千位、萬位。',example:'例如 406：個位是 6、十位是 0、百位是 4。',why:'對齊數位表即可準確讀出每一位數字。',mistakes:{left:'不能從左邊固定算起，一定要由最右邊個位開始往左數！'},choices:[['ones','最右邊是個位，再往左是十、百、千、萬位'],['left','最左邊永遠是千位']]}
    ],'看上方數位表，找出題目指定那一位的數字。',{num});
  }

  // D10. HCF, LCM, Factors & Multiples (最大公因數、最小公倍數、公因數、公倍數、因數、倍數)
  if(/最大公因數|最小公倍數|HCF|LCM|公因數|公倍數|因數|倍數/i.test(raw)){
    const nums=[...raw.matchAll(/\d+/g)].map(m=>Number(m[0])).filter(n=>n>=2&&n<=200);
    if(/最大公因數|HCF|公因數/i.test(raw)){
      return makeConcept(raw,'hcf-lcm',[
        {ask:'求兩數的最大公因數（HCF），第一步怎樣做？',accept:'list',tip:'分別列出兩個數的所有因數，再圈出共同擁有的最大那個。',example:'例：4 的因數有 1,2,4；6 的因數有 1,2,3,6，最大公因數是 2。',why:'公因數必須同時能整除兩個數，且不會大於較小的原數。',mistakes:{mul:'倍數會愈乘愈大；公因數是用除法找能整除原數的數！'},choices:[['list','先列出兩數的因數，再找共同的最大數'],['mul','把兩個數相乘就是最大公因數']]}
      ],'分別列出題目兩數的因數，找出最大的共同因數。',{mode:'hcf',a:nums[0]||12,b:nums[1]||18});
    }
    if(/最小公倍數|LCM|公倍數/i.test(raw)){
      return makeConcept(raw,'hcf-lcm',[
        {ask:'求兩數的最小公倍數（LCM），第一步怎樣做？',accept:'list',tip:'順序寫出兩數的倍數（×1, ×2, ×3…），找出第一個共同出現的數。',example:'例：4 的倍數 4,8,12…；6 的倍數 6,12…，最小公倍數是 12。',why:'公倍數必須同時被兩個數整除，且不小於較大的原數。',mistakes:{add:'把兩個數相加不一定能同時被兩數整除，要順序寫出倍數！'},choices:[['list','順序寫出兩數的倍數，找第一個共同的數'],['add','直接把兩個數相加']]}
      ],'順序寫出題目兩數的倍數，找出共同的倍數作答。',{mode:'lcm',a:nums[0]||6,b:nums[1]||8});
    }
    const base=Number(raw.match(/(\d+)\s*的(?:所有)?倍數/)?.[1]);
    return makeConcept(raw,base>=2&&base<=100?'factor':'rule',[
      {ask:'怎樣分別檢驗「因數」和「倍數」？',accept:'rule',tip:'A 能整除 B（B÷A 餘 0），則 A 是 B 的因數，B 是 A 的倍數。',example:'12÷3=4（餘 0），所以 3 是 12 的因數，12 是 3 的倍數。',why:'用除法檢查能否整除（餘數為 0）。',mistakes:{flip:'注意大小：一個數的因數不大於它，倍數不小於它！'},choices:[['rule','因數能整除該數；倍數能被該數整除'],['flip','因數一定比原數大']]}
    ],'按題意用除法核對整除關係，再作答。',{div:base||null,banner:'分清被除數和除數',diagramNote:'整除時，餘數是零'});
  }

  // D11. Position, Direction (strict "之間" and exclude "配對" so "把左邊...和右邊...配對" never triggers position!)
  const isCompass=/面向|向右轉|向左轉|正北|正東|正南|正西|東南|東北|西南|西北|指南針|哪個方向/.test(raw);
  const isPosition=kind!=='match'&&!/配對/.test(raw)&&(/左端對齊|由左至右|由右至左|從左至右|從右至左|左邊|右邊/.test(raw)||(/之間/.test(raw)&&!/\d+\s*(?:和|與|至)\s*\d+|距離|相差|小時|分鐘|分數|質數|偶數|奇數|倍數|因數/.test(raw)));
  if(isCompass||isPosition){
    if(isCompass){
      const eight=/東南|東北|西南|西北|哪個方向/.test(raw);
      return makeConcept(raw,'compass',[
        eight
          ?{ask:'問「甲在乙的哪個方向」時，要站在哪裏看？',accept:'b',tip:'「的」字前面的地點是觀測中心，把方向十字畫在觀測中心上。',example:'例如「公園在學校的東北方」，先站在學校看公園的位置。',why:'先定觀測點，再看上北下南、左西右東與四個斜方向。',mistakes:{a:'站錯觀測點會看成完全相反的方向！要站在「的」前面的地點！'},choices:[['b','站在「乙」（觀測中心）望向「甲」'],['a','站在「甲」望向「乙」']]}
          :{ask:'面向北方時，你的右手邊是哪一個方向？',accept:'east',tip:'順時針順序是：北 → 東 → 南 → 西。',example:'面向北，向右轉一個直角（順時針 90°）就面向東。',why:'記住「上北下南、左西右東」及順時針方向。',mistakes:{west:'面向北時左手才是西，右手是東！'},choices:[['east','東方（順時針轉一格）'],['west','西方']]}
      ],'看指南針方向圖，確認觀測點與指向後選出答案。',{eight});
    }
    return makeConcept(raw,'position',[
      {ask:'排位置或比長短時，怎樣找「之間」或較長者？',accept:'order',tip:'照題目給的左至右順序排好，或看左端對齊後右端誰更遠。',example:'左至右排「甲、乙、丙」，「乙」在甲和丙之間。',why:'先按題意擺放次序，再讀出位置。',mistakes:{first:'「之間」是指排在兩者中間的那一件，不是最左邊！',right:'比較長短時左端對齊，右端伸得更遠的一條才較長！'},choices:[['order','按題目順序擺好，找出中間或較遠的一項'],['first','直接選排在最左邊的那一項']]}
    ],'對照上方位置圖，選出正確答案。',{compareRibbon:/左端對齊|長短|絲帶/.test(raw)});
  }

  // D12. Specific Real Math Concepts (NO generic test-taking boilerplate!)
  if(/分配性質/.test(raw)){
    return makeConcept(raw,'distributive',[
      {ask:'把 99 寫成 100−1，怎樣用分配性質？',accept:'both',tip:'括號外面的數要分別乘括號裏的每一個數，再相減。',example:'例如 5 × (10 − 1) = 5 × 10 − 5 × 1。',why:'乘法對減法的分配性質：a × (b − c) = a × b − a × c。',mistakes:{one:'括號裏的兩個數都要分別乘外面的數，不能漏乘後面的 1！'},choices:[['both','外面的數分別乘 100 和 1，再相減'],['one','只乘 100，後面直接減 1']]}
    ],'對照展開圖，找出正確的等式。');
  }
  if(/分數/.test(raw)&&/(?:大於|小於|等於)\s*(?:1\/2|1(?![\d/]))/.test(raw)){
    const half=/1\/2/.test(raw);
    return makeConcept(raw,'frac-benchmark',[
      half
        ?{ask:'怎樣快速判斷一個分數是否大於 1/2？',accept:'half',tip:'把「分子 × 2」跟「分母」比較：分子 × 2 大於分母，就大於 1/2。',example:'例如 3/5：3 × 2 = 6 ＞ 5，所以 3/5 大於 1/2；2/5：2 × 2 = 4 ＜ 5，所以小於 1/2。',why:'分母的一半就是 1/2；分子超過分母一半時，分數就大於 1/2。',mistakes:{den:'不能只看分子或分母的數字大小，要比較「分子 × 2」和「分母」！'},choices:[['half','比較「分子 × 2」和「分母」的大小'],['den','只看哪個分數的分母較大']]}
        :{ask:'怎樣判斷一個分數是真分數（小於 1）還是假分數（大於或等於 1）？',accept:'cmp1',tip:'分子小於分母就小於 1；分子大於或等於分母就大於或等於 1。',example:'例如 3/4 分子 3＜4（小於 1）；5/4 分子 5＞4（大於 1）。',why:'當分子等於分母時剛好是 1 個整體。',mistakes:{den:'要同時比較分子和分母，不能只看分母！'},choices:[['cmp1','比較分子和分母的大小'],['den','只看分母是否大於 1']]}
    ],'逐個選項用基準數檢查，小心不要漏選。',{target:half?'1/2':'1'});
  }
  if(/哪一個分數最大|哪一個分數最小|分數.*最大|分數.*最小|比較.*分數/.test(raw)){
    return makeConcept(raw,'frac-compare',[
      {ask:'比較異分母分數的大小時，甚麼方法最準確？',accept:'same',tip:'先把各分數通分成同分母（或與 1/2、1 比較），再比分子大小。',example:'例如比 2/3 和 3/5：通分成 10/15 和 9/15，所以 2/3 較大。',why:'分母相同時每份一樣大，分子越大分數就越大。',mistakes:{den:'分母越大反而代表每份切得越細，不能只看分母大就說分數大！'},choices:[['same','先通分成同分母，再比較分子大小'],['den','直接選分母數字最大的分數']]}
    ],'把選項分數通分或與 1/2 比較，找出答案。');
  }
  if(/哪一?個(?:小數|數)?最大|哪一?個(?:小數|數)?最小|最大的是|最小的是/.test(raw)){
    return makeConcept(raw,'format',[
      {ask:'比較幾個多位數或小數時，先對齊甚麼？',accept:'high',tip:'先對齊小數點（或個位），再由最高位逐位往右比較。',example:'例如比 0.48 和 0.5：個位都是 0，比十分位 5 > 4，所以 0.5 較大。',why:'對齊數位再由左至右比，才不會被位數長短誤導。',mistakes:{len:'小數位多不代表數值大！例如 0.5 比 0.489 大！'},choices:[['high','對齊小數點與數位，從最高位逐位比'],['len','數字越長的小數一定越大']]}
    ],'把選項的小數點或個位對齊，由左至右比較。',{sub:'order',banner:'比較數的大小',diagramNote:'先對齊小數點／個位，再由最高位逐位比'});
  }
  if(/壹毫|硬幣|幾毫|多少毫|多少角|幾角|幣值|毫(?!升|米)/.test(raw)&&!/毫升|毫米|三角|直角|銳角|鈍角|角柱|角錐|量角/.test(raw)){
    return makeConcept(raw,'format',[
      {ask:'在香港貨幣中，1 元等於多少角（毫）？',accept:'10',tip:'1 元 ＝ 10 角 ＝ 10 毫，1 毫就是 1 角（0.1 元）。',example:'例如 1 元 5 角 ＝ 1.5 元 ＝ 15 毫。',why:'掌握元與角（毫）的十進換算。',mistakes:{100:'1 元是 10 角（10 毫），不是 100 角！'},choices:[['10','10 角（10 毫）'],['100','100 角']]}
    ],'先統一成元或角，再點算總幣值。',{banner:'香港貨幣換算',diagramNote:'1 元 ＝ 10 角 ＝ 10 毫；1 毫 ＝ 1 角'});
  }
  // Strict time-calc triggers: NEVER match bare "上午/下午" in non-time stories (e.g. "上午賣出 1/6，下午賣出 3/6")!
  const is24h=/24\s*小時/.test(raw);
  const isElapsed=(/經過|開始|結束/.test(raw)&&/(?:\d+[:：]\d+|\d+\s*時|\d+\s*分鐘|多少小時|多少分鐘|幾小時|幾分鐘|多久)/.test(raw))||
    (/(?:上午|下午)\s*\d+[:：時]/.test(raw)&&/(?:到|至|經過|多久|分鐘|小時)/.test(raw));
  const isCalendar=/閏年|二月有|大月|小月|平年/.test(raw);
  const isClock=/鐘面|時針|分針|幾時幾分/.test(raw);
  if(is24h||isElapsed||isCalendar||isClock){
    if(is24h){
      return makeConcept(raw,'time-calc',[
        {ask:'下午改為 24 小時報時，小時要怎樣改？',accept:'add12',tip:'中午 12 時後（下午 1:00–11:59），小時加 12，分鐘保持不變。',example:'例如下午 3:45 → 3+12 = 15，寫成 15:45。',why:'24 小時制由午夜 00:00 連續數到 23:59。',mistakes:{sub12:'下午轉 24 小時制是加 12；24 小時制轉下午才減 12！'},choices:[['add12','小時加 12，分鐘不變'],['sub12','小時減 12，分鐘也加 12']]}
      ],'按上午不變、下午小時加 12 的規則換算。',{mode:'24h'});
    }
    if(isElapsed&&!isClock){
      return makeConcept(raw,'time-calc',[
        {ask:'計算兩段時間相差多久時，1 小時等於多少分鐘？',accept:'60',tip:'時間是 60 進制（1 小時 = 60 分鐘），可先跳到下一個整點再加零數。',example:'例如 2:20 → 3:00（40 分）→ 4:05（65 分），共 1 小時 45 分。',why:'分段跳到整點，就不易把 60 進制算成 100 進制。',mistakes:{100:'1 小時是 60 分鐘，不是 100 分鐘！千萬別當普通小數相減！'},choices:[['60','60 分鐘（可先跳到整點再分段加）'],['100','100 分鐘']]}
      ],'在時間線上先跳到整點，再把各段分鐘加起來。',{mode:'elapsed'});
    }
    if(isCalendar){
      return makeConcept(raw,'time-calc',[
        {ask:'平年與閏年的二月分別有多少日？怎樣判斷閏年？',accept:'leap',tip:'平年二月 28 日，閏年二月 29 日；一般年份能被 4 整除（整百年須被 400 整除）就是閏年。',example:'例如 2024 ÷ 4 = 506（整除），所以 2024 是閏年。',why:'用年份除以 4 檢查餘數是否為 0。',mistakes:{two:'能被 2 整除不一定是閏年（如 2022 不是），要能被 4 整除！'},choices:[['leap','閏年二月 29 日，年份一般能被 4 整除'],['two','只要是雙數年份就是閏年']]}
      ],'年份除 4 查餘數，或按大小月判斷。',{mode:'calendar'});
    }
    if(isClock){
      return makeConcept(raw,'time-calc',[
        {ask:'鐘面上分針每走 1 大格代表多少分鐘？',accept:'5',tip:'鐘面 12 大格共 60 分鐘，每大格 5 分鐘。',example:'分針指着 8，代表 8×5 = 40 分鐘。',why:'時針看剛過哪個數，分針數字乘 5 得分鐘。',mistakes:{1:'分針指着 8 不是 8 分鐘，是 8×5 = 40 分鐘！'},choices:[['5','5 分鐘（數字 × 5）'],['1','1 分鐘']]}
      ],'先看時針定幾時，再用分針乘 5 算分鐘。',{mode:'clock'});
    }
  }
  if(/個\s*\d+\s*相加/.test(raw)){
    const m=raw.match(/(\d+)\s*個\s*(\d+)\s*相加/);
    return makeConcept(raw,'format',[
      {ask:'「多個相同的數相加」可以用哪種運算簡寫？',accept:'mul',tip:'幾個幾相加就是乘法。',example:'例如 3 個 5 相加 = 5+5+5 = 3×5。',why:'乘法表示同數連加。',mistakes:{add:'直接相加兩個數字只加了一次，要用乘法！'},choices:[['mul','乘法（個數 × 每個數）'],['add','兩個數直接相加']]}
    ],'找出表示 '+(m?m[1]+' 個 '+m[2]:'同數連加')+' 的算式。',{banner:'乘法的意義',diagramNote:'幾個相同數相加 ＝ 乘法'});
  }
  if(/用去了全長的|佔全長的|的\s*\d+\/\d+/.test(raw)&&/\d+\/\d+/.test(raw)){
    return makeConcept(raw,'format',[
      {ask:'求「一個數的幾分之幾」是多少，要用哪種運算？',accept:'mul',tip:'求一個數的幾分之幾，就是把兩者相乘。',example:'例如 1/2 米的 1/3，列式 1/2 × 1/3。',why:'分數乘法表示取部分的再一部分。',mistakes:{sub:'題目說「全長的」幾分之幾，不是減去固定長度，要用乘法！'},choices:[['mul','原長 × 所佔分數'],['sub','原長 − 所佔分數']]}
    ],'列分數乘法並約簡，再選出正確答案。',{banner:'分數佔整體的幾分之幾',diagramNote:'「的」幾分之幾 → 用乘法，分子乘分子、分母乘分母'});
  }
  if(/薄餅平均分|平均分給/.test(raw)&&nonCalc){
    return makeConcept(raw,'format',[
      {ask:'把物件平均分寫成分數，誰做分子、誰做分母？',accept:'div',tip:'被除數（要分的總數）作分子，除數（份數）作分母。',example:'3 個薄餅分給 5 人，3 ÷ 5 = 3/5 個。',why:'分數與除法關係：a ÷ b = a/b。',mistakes:{rev:'被除數在上面（分子），除數（人數）在下面（分母）！'},choices:[['div','被除數作分子，人數（份數）作分母'],['rev','人數作分子，物件數作分母']]}
    ],'按「被除數 ÷ 除數＝分子/分母」作答。',{banner:'除法與分數的關係',diagramNote:'a ÷ b ＝ a / b'});
  }
  if(/乘以\s*10+|除以\s*10+/.test(raw)){
    const mul=/乘以/.test(raw);
    return makeConcept(raw,'format',[
      {ask:mul?'乘以 10、100 時，小數點向哪邊移動？':'除以 10、100 時，小數點向哪邊移動？',accept:mul?'right':'left',tip:mul?'乘以 100 變大，小數點向右移 2 位。':'除以 100 變小，小數點向左移 2 位。',example:mul?'0.35 × 100 = 35。':'48.5 ÷ 100 = 0.485。',why:'乘 10 的次方右移，除 10 的次方左移。',mistakes:{[mul?'left':'right']:mul?'乘以 100 會變大，小數點應向右移！':'除以 100 會變小，小數點應向左移！'},choices:[['right','向右移（數值變大）'],['left','向左移（數值變小）']]}
    ],'數一數有幾個 0，移動相應位數。',{mul,banner:'小數點移位',diagramNote:mul?'× 100 → 右移 2 位':'÷ 100 → 左移 2 位'});
  }
  if(/哪種統計圖|變化趨勢/.test(raw)){
    return makeConcept(raw,'format',[
      {ask:'要清楚顯示數據隨時間的「變化趨勢」，應用哪種圖？',accept:'trend',tip:'折線圖用線段連接各日數據，最易看出上升或下降趨勢。',example:'一星期每日氣溫變化最適合用折線圖。',why:'折線圖看趨勢，棒形圖比數量，圓形圖看百分比。',mistakes:{pie:'圓形圖用來表示各部分佔整體百分比，不是看時間趨勢！'},choices:[['trend','折線圖（看時間上升／下降趨勢）'],['pie','圓形圖']]}
    ],'依圖表用途選出最合適的一種。',{sub:'charts',banner:'選擇合適的統計圖',diagramNote:'趨勢→折線圖｜比較→棒形圖｜比例→圓形圖'});
  }
  // Lowercase algebra letters only (avoid matching uppercase labels like "A 盒", "B 袋", or unit abbreviations after digits like "5 m")
  const mAlgVar=raw.match(/(?:^|[^a-zA-Z0-9.])([a-z])(?=\s*(?:元|歲|個|本|枝|支|件|張|盒|包|顆|粒|米|厘米|公斤|克|公升|人|名|倍))|代數式/);
  if(mAlgVar&&/總價|一共|共|多|少|年後|年前|代數式|表示/.test(raw)){
    const sym=mAlgVar[1]||'x';
    const isMul=/每|倍/.test(raw);
    const cnt=raw.match(/(\d+)\s*[本支枝個件張盒包倍]/)?.[1]||'幾';
    return makeConcept(raw,'format',[
      isMul
        ?{ask:'每件 '+sym+' 元買多件，怎樣用代數式表示價錢？',accept:'mul',tip:'幾個 '+sym+' 相加簡寫成「數字連着 '+sym+'」（省略乘號）。',example:'例如買 3 枝每枝 y 元再加 2 元，寫成 3y + 2。',why:'先用乘法表示相同貨品的總價，再加上另一項。',mistakes:{add:'買多件相同價錢的貨品要用乘法，不是把件數加 '+sym+'！',div:'求總價要把數量乘單價，不是除法！'},choices:[['mul','件數乘以 '+sym+'（寫成 '+cnt+sym+'）'],['add','件數加上 '+sym+'（寫成 '+cnt+' + '+sym+'）'],['div','件數除以 '+sym]]}
        :{ask:'用字母 '+sym+' 表示數，變多或變少用甚麼符號？',accept:'op',tip:'「多、年後、增加」用 ＋；「少、年前、減去」用 −。',example:'例如今年 n 歲，3 年後是 n + 3 歲；少 5 元是 n − 5 元。',why:'把文字關係直接翻譯成字母和運算符號。',mistakes:{mul:'多幾或少幾是加減關係，只有「幾倍」或「每件」才用乘法！'},choices:[['op','變多用 ＋，變少用 −'],['mul','一律把數字乘以 '+sym]]}
    ],'按題意把未知字母 '+sym+' 與數字連結成代數式。',{cnt,sym,banner:'用字母列代數式',diagramNote:isMul?'數量 × 單價 ＋ 額外費用':'多／增加 → ＋ ｜ 少／減少 → −'});
  }
  return null;
}
