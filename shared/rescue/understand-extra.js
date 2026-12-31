// Tools (all 18 instruments), unit conversions, chicken-rabbit, narrative algebra, and conceptual/format plans.
const UNIT_SPECS={
  kgTog:{largeZh:'公斤',smallZh:'克',factor:1000,mixed:false},
  kgPlusg:{largeZh:'公斤',smallZh:'克',factor:1000,mixed:true},
  LTomL:{largeZh:'公升',smallZh:'毫升',factor:1000,mixed:false},
  LPlusmL:{largeZh:'公升',smallZh:'毫升',factor:1000,mixed:true},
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
      tool:t,step,spaces,majorVal,majorLabel:majorVal?majorVal+rawUnit:'',startVal,endVal,baseVal,extraSpaces,rawUnit,unit,...conv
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
    const m=raw.match(/(\d+)\s*\/\s*(\d+)/);
    const num=m?+m[1]:question?.numerator||1, den=m?+m[2]:question?.denominator||parts;
    return {version:1,kind:'instrument',text:raw,givens:[],unknown:{},relation:{tool:'fraction',parts,num,den,targetFrac:num+'/'+den}};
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
    const chartStep=question?.step||(chartKind==='icons'?1:null);
    const bars=Array.isArray(question?.bars)?question.bars.map(b=>({name:String(b.name),value:Number(b.value)})):null;
    let namedBars=null;
    if(bars){
      const found=bars.filter(b=>raw.includes(b.name)||raw.includes(b.name.replace(/·/g,'')));
      if(found.length===2)namedBars=found;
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
  if(mVol&&(!verify||valid(mVol[1]))){
    return makeConcept(raw,'solid',[
      {ask:'1 立方厘米等於多少毫升？',accept:'1',tip:'1 立方厘米和 1 毫升的容量完全相等。',example:'例如 50 立方厘米 = 50 毫升。',why:'容積換算：1 cm³ = 1 mL。',mistakes:{1000:'1 升才是 1000 毫升，1 立方厘米剛好等於 1 毫升！'},choices:[['1','1 毫升'],['1000','1000 毫升']]}
    ],'數值相同，直接寫出毫升數。');
  }
  for(const spec of Object.values(UNIT_SPECS)){
    const reMix=new RegExp('(\\d+)\\s*'+spec.largeZh+'\\s*(\\d+)\\s*'+spec.smallZh+'.*多少\\s*'+spec.smallZh);
    const reOne=new RegExp('(\\d+(?:\\.\\d+)?)\\s*'+spec.largeZh+'.*多少\\s*'+spec.smallZh);
    const mm=spec.mixed?raw.match(reMix):raw.match(reOne);
    if(mm){
      const major=mm[1], minor=spec.mixed?Number(mm[2]):0;
      const exp=spec.mixed?major+'×'+spec.factor+'+'+minor:major+'×'+spec.factor;
      if(!verify||valid(exp))
        return {version:1,kind:'unit-convert',text:raw,givens:[],unknown:{},relation:{...spec,major,minor,expression:exp}};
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
      if(valid(exp))return {version:1,kind:'balance',text:raw,givens:[],unknown:{},relation:{mode:'grouped',outer:'2',op:'+',offset:String(L),right:String(P),undo:'-',afterDiv:String(P/2),expression:exp}};
    }
    // C2. 原有 x 元，買 k 件每件 p 元，剩 r 元 -> x - k×p = r
    const mXSpend=raw.match(/[xX]\s*元.*?買了?\s*(\d+)\s*[支枝個張本盒包件].*?每[支枝個張本盒包件]\s*(\d+)\s*元.*?剩[下餘]?\s*(\d+)\s*元/);
    if(mXSpend){
      const k=+mXSpend[1], p=+mXSpend[2], rem=+mXSpend[3], spent=k*p, exp=rem+'+'+spent;
      if(valid(exp))return {version:1,kind:'balance',text:raw,givens:[],unknown:{},relation:{factor:1,op:'-',offset:spent,right:rem,undo:'+',afterOffset:String(rem+spent),expression:exp}};
    }
    // C3. 總數 T，分給 x 人每人 a（或買 a 件每件 x 元），剩 r -> ax + r = T
    const mAxPlusR=raw.match(/(\d+)\s*[瓶元顆粒支枝本個].*?(?:每人分?\s*(\d+)|買了?\s*(\d+)\s*[支枝個本盒包件]).*?剩[下餘]?\s*(\d+)/);
    if(mAxPlusR){
      const T=+mAxPlusR[1], a=+(mAxPlusR[2]||mAxPlusR[3]), rem=+mAxPlusR[4], exp='('+T+'-'+rem+')÷'+a;
      if(a>0&&valid(exp))return {version:1,kind:'balance',text:raw,givens:[],unknown:{},relation:{factor:a,op:'+',offset:rem,right:T,undo:'-',afterOffset:String(T-rem),expression:exp}};
    }
    // C4. 爸爸年齡是小明的 k 倍（可加多 m 歲），爸爸 T 歲 -> kx (+ m) = T
    const mAgeX=raw.match(/(\d+)\s*倍(?:多\s*(\d+))?.*?(?:爸爸|媽媽|哥哥|姊姊).*?(\d+)\s*歲/);
    if(mAgeX){
      const k=+mAgeX[1], m=+(mAgeX[2]||0), T=+mAgeX[3], exp=m?'('+T+'-'+m+')÷'+k:T+'÷'+k;
      if(valid(exp))return {version:1,kind:'balance',text:raw,givens:[],unknown:{},relation:{factor:k,op:m?'+':'',offset:m,right:T,undo:m?'-':'',afterOffset:String(T-m),expression:exp}};
    }
    // C5. 原有 A，借出 B，新進 x，現有 C -> x + (A - B) = C
    const mStockX=raw.match(/原有[^\d]*(\d+)[^\d]*(?:借出|拿走|用去)[^\d]*(\d+)[^\d]*新進[^\d]*現[在有][^\d]*(\d+)/);
    if(mStockX){
      const A=+mStockX[1], B=+mStockX[2], C=+mStockX[3], left=A-B, exp=C+'-'+left;
      if(left>=0&&valid(exp))return {version:1,kind:'balance',text:raw,givens:[],unknown:{},relation:{factor:1,op:'+',offset:left,right:C,undo:'-',afterOffset:String(C-left),expression:exp}};
    }
  }

  // D. Conceptual / Geometry / Number Sense / All non-calc formats (choice, multi, fill, order, sort, match)
  const kind=exerciseKind||question?.type||'';
  const nonCalc=['choice','multi','fill','order','sort','match'].includes(kind);

  // D1. Order format (由細到大 / 由大到細)
  if(kind==='order'||/由[細小]到大|由大到[細小]|順序排列/.test(raw)){
    const asc=/由[細小]到大/.test(raw);
    return makeConcept(raw,'format',[
      {ask:asc?'「由細到大」最左邊應放哪一個數？':'「由大到細」最左邊應放哪一個數？',accept:'edge',tip:asc?'由最小開始，愈往右愈大。':'由最大開始，愈往右愈小。',example:asc?'例如 12、35、89。':'例如 89、35、12。',why:'先確定方向，再逐對比較。',mistakes:{wrong:'看清楚題目是「由細到大」還是「由大到細」！'},choices:[['edge',asc?'最小的數':'最大的數'],['wrong',asc?'最大的數':'最小的數']]},
      {ask:'比較多位數或小數的大小時，應從哪一位開始比？',accept:'high',tip:'整數位越多數越大；整數位相同時，由最高位逐位往右比。',example:'例如比 0.48 和 0.5，個位相同就比十分位（5>4）。',why:'先對齊數位，再從最高位逐位比較。',mistakes:{low:'最後一位大不代表整個數大，要先比最高位！'},choices:[['high','先對齊數位，再從最高位比起'],['low','只比最後一位數字']]}
    ],'按順序排好後，由左至右再讀一次檢查。',{sub:'order',banner:'排序題：先定方向，再比數位',diagramNote:asc?'最小 → 較小 → 較大 → 最大':'最大 → 較大 → 較小 → 最小'});
  }

  // D2. Sort format (分類，例如按是否為 5 或 100 的倍數分類)
  if(kind==='sort'||/分類/.test(raw)){
    const mDiv=raw.match(/(\d+)\s*的倍數/);
    const d=mDiv?mDiv[1]:'';
    return makeConcept(raw,'factor',[
      {ask:d?'怎樣判斷一個數是不是 '+d+' 的倍數？':'做分類題時，怎樣檢驗每個項目？',accept:'div',tip:d?'能被 '+d+' 整除（餘數為 0）才是 '+d+' 的倍數。':'把每個項目逐一對照分類條件。',example:d==='5'?'5 的倍數個位一定是 0 或 5。':d==='100'?'100 的倍數末尾有兩個 0。':'逐一檢驗條件，放入相應類別。',why:'按明確數學條件逐個檢驗。',mistakes:{even:'偶數不一定能被 '+d+' 整除，要用除法檢查餘數！',tens:'只看十位數字不能判斷是否為 '+d+' 的倍數！'},choices:d?[['div','檢查能否被 '+d+' 整除（餘數為 0）'],['even','只要是雙數（偶數）就可以'],['tens','只要十位是 '+d+' 就可以']]:[['div','逐項核對每個數是否符合條件'],['even','只看大小把一半放左邊、一半放右邊']]}
    ],'逐個數檢驗後，放進正確的分類框。',{div:Number(d)||5});
  }

  // D3. Match format (圖形與性質配對)
  if(kind==='match'||/配對/.test(raw)){
    return makeConcept(raw,'quad',[
      {ask:'分辨正方形、長方形和菱形時，要看哪兩項？',accept:'both',tip:'同時檢查「四條邊是否等長」和「四個角是否都是直角」。',example:'正方形兩項都有；長方形有四角直角；菱形四邊等長。',why:'邊長和角度兩項條件合起來才能唯一分辨圖形。',mistakes:{sides:'正方形和菱形都四邊等長，只看邊長分不開！',angles:'正方形和長方形都有四個直角，只看角分不開！'},choices:[['both','同時看邊長和有沒有四個直角'],['sides','只看四條邊是否等長'],['angles','只看有沒有四個直角']]}
    ],'逐一核對每個圖形的邊和角，完成配對。');
  }

  // D4. Symmetry (軸對稱與對稱軸)
  if(/對稱軸|對摺|軸對稱/.test(raw)){
    return makeConcept(raw,'symmetry',[
      {ask:'怎樣判斷一條直線是不是圖形的對稱軸？',accept:'fold',tip:'沿直線對摺後，左右兩邊必須完全重合。',example:'長方形的對角線對摺後不能完全重合，所以不是對稱軸。',why:'對摺完全重合才是對稱軸。',mistakes:{half:'分成面積一樣的兩半不一定重合，必須沿線對摺完全重合！'},choices:[['fold','沿線對摺後兩部分完全重合'],['half','只要把圖形平分兩半就是']]},
      {ask:'正方形和（非正方形的）長方形各有幾條對稱軸？',accept:'42',tip:'正方形有 4 條（含兩條對角線）；非正方形長方形只有 2 條。',example:'等腰三角形（非等邊）只有 1 條對稱軸。',why:'記住常見平面圖形的對稱軸數目。',mistakes:{same:'非正方形長方形沿對角線對摺不會重合，只有 2 條！'},choices:[['42','正方形 4 條，非正方形長方形 2 條'],['same','兩者都是 4 條']]}
    ],'想像沿線對摺，核對每個選項或空格。');
  }

  // D5. Circle (圓心、半徑、直徑、圓周、圓面積)
  if(/圓心|半徑|直徑|圓周|圓面積/.test(raw)){
    if(/圓周長|圓周/.test(raw)){
      return makeConcept(raw,'circle',[
        {ask:'已知直徑，求圓周要用哪條公式？',accept:'pid',tip:'圓周 ＝ π × 直徑（或 2 × π × 半徑）。',example:'直徑 10 米，圓周 ≈ 3.14 × 10 = 31.4 米。',why:'圓周與直徑成正比，比例是 π。',mistakes:{area:'π × 半徑 × 半徑是圓面積，不是圓周！',half:'直徑乘 π 才是圓周，不用除以 2！'},choices:[['pid','π × 直徑'],['area','π × 半徑 × 半徑'],['half','π × 半徑']]}
      ],'代入題目的直徑和 π 計算圓周。');
    }
    if(/圓面積/.test(raw)){
      return makeConcept(raw,'circle',[
        {ask:'已知半徑 r，求圓面積要用哪條公式？',accept:'pir2',tip:'圓面積 ＝ π × 半徑 × 半徑。',example:'半徑 2 厘米，面積 ≈ 3.14 × 2 × 2。',why:'圓面積是 π 乘半徑的平方。',mistakes:{circ:'2 × π × 半徑是圓周，面積要把半徑乘自己！'},choices:[['pir2','π × 半徑 × 半徑'],['circ','2 × π × 半徑']]}
      ],'先算半徑 × 半徑，再乘 π。');
    }
    return makeConcept(raw,'circle',[
      {ask:'在同一個圓內，直徑和半徑有甚麼關係？',accept:'double',tip:'直徑穿過圓心，等於 2 條半徑接在一起。',example:'半徑 5 厘米，直徑是 10 厘米；直徑 12 厘米，半徑是 6 厘米。',why:'直徑 ＝ 半徑 × 2，半徑 ＝ 直徑 ÷ 2。',mistakes:{half:'直徑比半徑長，是半徑的 2 倍！'},choices:[['double','直徑是半徑的 2 倍'],['half','半徑比直徑長']]},
      {ask:'圓心（通常記作 O）到圓周上每一點的距離怎樣？',accept:'eq',tip:'圓心到圓周各點的線段都是半徑，長度全部相等。',example:'畫圓時圓規針尖放在圓心，張開的距離就是半徑。',why:'圓心到圓周處處等距。',mistakes:{diff:'圓周上所有點到圓心的距離都相等！'},choices:[['eq','全部相等（都是半徑）'],['diff','遠近不同']]}
    ],'按圓心、半徑和直徑的關係作答。');
  }

  // D6. Triangles (等邊、等腰、直角三角形)
  if(/三角形/.test(raw)&&/邊|角|等邊|等腰|直角/.test(raw)){
    return makeConcept(raw,'tri',[
      {ask:'按邊長分類，等邊和等腰三角形怎樣區分？',accept:'sides',tip:'三條邊都等長叫等邊；有兩條邊等長叫等腰。',example:'邊長 5、5、8 厘米有兩邊相等，是等腰三角形。',why:'數清楚有幾條邊長度相等。',mistakes:{mix:'等邊要求三條邊全等，兩邊相等是等腰三角形！'},choices:[['sides','等邊：三邊等長；等腰：至少兩邊等長'],['mix','等邊只要兩邊等長']]},
      {ask:'有一個角與紙角（直角）重合，是甚麼三角形？',accept:'right',tip:'含有一個直角（90°）的三角形是直角三角形。',example:'三角尺有一個直角，所以是直角三角形。',why:'辨認直角即可判斷直角三角形。',mistakes:{eq:'有直角稱為直角三角形，不一定三邊等長！'},choices:[['right','直角三角形'],['eq','等邊三角形']]}
    ],'對照邊長和直角特徵，選出或填寫正確答案。');
  }

  // D7. Quadrilaterals, perpendicular & parallel lines (正方形、長方形、菱形、梯形、平行四邊形、垂直、平行)
  if(/正方形|長方形|菱形|梯形|平行四邊形|互相垂直|距離處處相等|平行線|互相平行|四條.*(?:相等|一樣長|等長)|四邊等長|四個角.*直角/.test(raw)){
    if(/距離處處相等|平行線|互相平行/.test(raw)){
      return makeConcept(raw,'parallel',[
        {ask:'兩條直線處處距離相等且永不相交，叫甚麼？',accept:'parallel',tip:'像火車路軌一樣，兩條線處處保持相同距離，無限延長也不會相交。',example:'長方形的上下兩條對邊就是一組平行線。',why:'同平面內永不相交、處處等距的兩條直線互相平行。',mistakes:{perp:'互相垂直的兩條直線會相交成直角，不會處處保持相同距離！'},choices:[['parallel','互相平行（平行線）'],['perp','互相垂直']]}
      ],'觀察實驗圖中兩線距離，選出正確關係。');
    }
    if(/互相垂直/.test(raw)){
      return makeConcept(raw,'quad',[
        {ask:'兩條直線互相垂直相交，交點周圍有幾個直角？',accept:'4',tip:'像「十」字一樣相交，四個方向各有一個直角。',example:'十字路口四個角落都是 90° 直角。',why:'兩條垂直線的交點周圍共有 4 個直角。',mistakes:{1:'兩條直線穿過交點，四個角落都有直角，共 4 個！',2:'直線向兩邊延伸，上下左右四個角落都有直角！'},choices:[['4','4 個直角'],['2','2 個直角'],['1','1 個直角']]}
      ],'想像「十」字形交點，確認直角個數。',{perp:true});
    }
    return makeConcept(raw,'quad',[
      {ask:'長方形和正方形都有多少個直角？',accept:'4',tip:'四個內角全部是直角，對邊長度相等。',example:'書本封面和方格紙每一格都有 4 個直角。',why:'長方形和正方形的四個角都是直角。',mistakes:{2:'四邊形有 4 個角，長方形和正方形四個角全都是直角！'},choices:[['4','都有 4 個直角'],['2','只有 2 個直角']]},
      {ask:'正方形與菱形、長方形的最大區別在哪裏？',accept:'both',tip:'正方形「四邊等長」且「四角都是直角」；菱形四邊等長但角不一定是直角。',example:'梯形只有一組對邊平行；平行四邊形有兩組對邊平行。',why:'同時檢驗「邊」和「角」的條件。',mistakes:{edge:'只看四邊等長可能是菱形，還要看是否四個角都是直角！'},choices:[['both','同時核對四邊是否等長及四角是否直角'],['edge','四邊等長的一定是長方形']]}
    ],'逐條核對每項描述是否適用於題目指定的圖形。');
  }

  // D8. 3D Solids, cross-sections, volume (立體、截面、圓柱、圓錐、角柱、體積)
  if(/截面|立體|圓柱|圓錐|角柱|體積|立方厘米|罐頭/.test(raw)){
    if(/體積/.test(raw)){
      return makeConcept(raw,'solid',[
        {ask:'求長方體體積，要把長、闊、高怎樣運算？',accept:'mul',tip:'體積 ＝ 長 × 闊 × 高。',example:'長 5、闊 3、高 2，體積 = 5×3×2 = 30 立方厘米。',why:'底面積（長×闊）再乘高得體積。',mistakes:{add:'相加只算邊長和，體積要用乘法：長 × 闊 × 高！'},choices:[['mul','長 × 闊 × 高'],['add','長 ＋ 闊 ＋ 高']]}
      ],'代入題目的長、闊、高計算體積。');
    }
    if(/截面/.test(raw)){
      return makeConcept(raw,'solid',[
        {ask:'用平行底面的平面切開柱體，截面是甚麼形狀？',accept:'base',tip:'直柱體由底面一直向上延伸，平行底面切開處處一樣。',example:'橫切直圓柱得圓形；橫切三角柱得三角形。',why:'平行底面的截面與底面形狀大小相同。',mistakes:{rect:'垂直底面切開才會看到側面長方形，平行底面切開與底面相同！'},choices:[['base','與底面相同的形狀'],['rect','一定是長方形']]}
      ],'想想這個柱體的底面是甚麼形狀，選出答案。');
    }
    return makeConcept(raw,'solid',[
      {ask:'分辨圓柱和圓錐時，要數它們有多少個平的底面？',accept:'count',tip:'圓柱上下有 2 個圓形平面、無尖頂；圓錐有 1 個圓形底面和 1 個尖頂。',example:'罐頭上下都有圓形平面且無尖頂，像圓柱體。',why:'按底面個數、形狀和有無尖頂判斷立體。',mistakes:{none:'圓柱有 2 個平的圓形底面，圓錐有 1 個平的圓形底面。'},choices:[['count','圓柱 2 個平底面（無尖頂）；圓錐 1 個平底面'],['none','兩者都沒有平面']]}
    ],'對照立體的平面、曲面和尖頂特徵作答。');
  }

  // D9. Place Value & Counting (個十百千萬位數字、順數倒數)
  if(/[個十百千萬]位數字|順數|倒數/.test(raw)){
    const num=raw.match(/\d{2,6}/)?.[0]||'';
    if(/順數|倒數/.test(raw)){
      const fwd=/順數/.test(raw);
      return makeConcept(raw,'format',[
        {ask:fwd?'「順數」下一個數要加 1 還是減 1？':'「倒數」下一個數要加 1 還是減 1？',accept:fwd?'add':'sub',tip:fwd?'順數是由小到大，每次加 1。':'倒數是由大到小，每次減 1。',example:fwd?'12 順數下一個是 13。':'12 倒數下一個是 11。',why:'確認數數方向再加減 1。',mistakes:{[fwd?'sub':'add']:fwd?'順數是愈數愈大，要加 1！':'倒數是愈數愈小，要減 1！'},choices:[['add','加 1（變大）'],['sub','減 1（變小）']]}
      ],'按方向數出下一個數。',{banner:'順數與倒數',diagramNote:fwd?'順數：每次 ＋1':'倒數：每次 −1'});
    }
    return makeConcept(raw,'place',[
      {ask:'看數位表時，由最右邊開始第一位是甚麼位？',accept:'ones',tip:'由右至左依次是：個位、十位、百位、千位、萬位。',example:'例如 406：個位是 6、十位是 0、百位是 4。',why:'對齊數位表即可準確讀出每一位數字。',mistakes:{left:'不能從左邊固定算起，一定要由最右邊個位開始往左數！'},choices:[['ones','最右邊是個位，再往左是十、百、千、萬位'],['left','最左邊永遠是千位']]}
    ],'看上方數位表，找出題目指定那一位的數字。',{num});
  }

  // D10. Factors & Multiples (因數、倍數)
  if(/因數|倍數/.test(raw)){
    return makeConcept(raw,'factor',[
      {ask:'怎樣分別檢驗「因數」和「倍數」？',accept:'rule',tip:'A 能整除 B（B÷A 餘 0），則 A 是 B 的因數，B 是 A 的倍數。',example:'12÷3=4（餘 0），所以 3 是 12 的因數，12 是 3 的倍數。',why:'用除法檢查能否整除（餘數為 0）。',mistakes:{flip:'注意大小：一個數的因數不大於它，倍數不小於它！'},choices:[['rule','因數能整除該數；倍數能被該數整除'],['flip','因數一定比原數大']]}
    ],'把每個選項逐一用除法檢驗，看餘數是否為 0。');
  }

  // D11. Position, Direction, Comparison without numbers (方向、左右之間、絲帶比較)
  if(/面向|向右轉|向左轉|正北|正東|之間|左端對齊/.test(raw)){
    if(/面向|向右轉|向左轉|正北|正東/.test(raw)){
      return makeConcept(raw,'compass',[
        {ask:'面向北方時，你的右手邊是哪一個方向？',accept:'east',tip:'順時針順序是：北 → 東 → 南 → 西。',example:'面向北，向右轉一個直角（順時針 90°）就面向東。',why:'記住「上北下南、左西右東」及順時針方向。',mistakes:{west:'面向北時左手才是西，右手是東！'},choices:[['east','東方（順時針轉一格）'],['west','西方']]}
      ],'看指南針圖，按轉動方向找出現在面向哪方。');
    }
    return makeConcept(raw,'position',[
      {ask:'排位置或比長短時，怎樣找「之間」或較長者？',accept:'order',tip:'照題目給的左至右順序排好，或看左端對齊後右端誰更遠。',example:'左至右排「甲、乙、丙」，「乙」在甲和丙之間。',why:'先按題意擺放次序，再讀出位置。',mistakes:{first:'「之間」是指排在兩者中間的那一件，不是最左邊！',right:'比較長短時左端對齊，右端伸得更遠的一條才較長！'},choices:[['order','按題目順序擺好，找出中間或較遠的一項'],['first','直接選排在最左邊的那一項']]}
    ],'對照上方位置圖，選出正確答案。',{compareRibbon:/左端對齊|長短|絲帶/.test(raw)});
  }

  // D12. Money, Time, Multiplication meaning, Algebra expression, Fractions-of-whole, Chart choice, Distributive, Fraction compare
  if(/壹毫|硬幣|鐘面|24 小時|個\s*\d+\s*相加|總價是多少|薄餅平均分|用去了全長的|哪種統計圖|乘以\s*10+|除以\s*10+|分配性質|量度|哪一個分數最大|哪一個分數最小/.test(raw)||nonCalc){
    if(/分配性質/.test(raw)){
      return makeConcept(raw,'distributive',[
        {ask:'把 99 寫成 100−1，怎樣用分配性質？',accept:'both',tip:'括號外面的數要分別乘括號裏的每一個數，再相減。',example:'例如 5 × (10 − 1) = 5 × 10 − 5 × 1。',why:'乘法對減法的分配性質：a × (b − c) = a × b − a × c。',mistakes:{one:'括號裏的兩個數都要分別乘外面的數，不能漏乘後面的 1！'},choices:[['both','外面的數分別乘 100 和 1，再相減'],['one','只乘 100，後面直接減 1']]}
      ],'對照展開圖，找出正確的等式。');
    }
    if(/哪一個分數最大|哪一個分數最小/.test(raw)){
      return makeConcept(raw,'frac-compare',[
        {ask:'比較異分母分數的大小時，甚麼方法最準確？',accept:'same',tip:'先把各分數通分成同分母（或與 1/2、1 比較），再比分子大小。',example:'例如比 2/3 和 3/5：通分成 10/15 和 9/15，所以 2/3 較大。',why:'分母相同時每份一樣大，分子越大分數就越大。',mistakes:{den:'分母越大反而代表每份切得越細，不能只看分母大就說分數大！'},choices:[['same','先通分成同分母，再比較分子大小'],['den','直接選分母數字最大的分數']]}
      ],'把選項分數通分或與 1/2 比較，找出答案。');
    }
    if(/壹毫|硬幣/.test(raw)){
      return makeConcept(raw,'format',[
        {ask:'在香港貨幣中，「一毫」和「一角」有甚麼關係？',accept:'same',tip:'1 毫就是 1 角（10 毫 ＝ 1 元）。',example:'壹毫硬幣表示 1 角（0.1 元）。',why:'「毫」和「角」代表相同幣值。',mistakes:{ten:'1 元才是 10 角，1 毫等於 1 角！'},choices:[['same','1 毫等於 1 角'],['ten','1 毫等於 10 角']]}
      ],'確認幣值換算後選出答案。',{banner:'香港硬幣換算',diagramNote:'1 元 ＝ 10 角 ＝ 10 毫；1 毫 ＝ 1 角'});
    }
    if(/鐘面|時針|分針|24 小時/.test(raw)){
      return makeConcept(raw,'format',[
        {ask:'分針每走 1 大格代表多少分鐘？',accept:'5',tip:'鐘面 12 大格共 60 分鐘，每大格 5 分鐘。',example:'分針指着 8，代表 8×5 = 40 分鐘。',why:'時針看剛過哪個數，分針數字乘 5 得分鐘。',mistakes:{1:'分針指着 8 不是 8 分鐘，是 8×5 = 40 分鐘！'},choices:[['5','5 分鐘（數字 × 5）'],['1','1 分鐘']]}
      ],'先看時針定幾時，再用分針乘 5 算分鐘。',{banner:'看鐘面報時',diagramNote:'時針在兩數之間讀較小數；分針大格 × 5'});
    }
    if(/個\s*\d+\s*相加/.test(raw)){
      const m=raw.match(/(\d+)\s*個\s*(\d+)\s*相加/);
      return makeConcept(raw,'format',[
        {ask:'「多個相同的數相加」可以用哪種運算簡寫？',accept:'mul',tip:'幾個幾相加就是乘法。',example:'例如 3 個 5 相加 = 5+5+5 = 3×5。',why:'乘法表示同數連加。',mistakes:{add:'直接相加兩個數字只加了一次，要用乘法！'},choices:[['mul','乘法（個數 × 每個數）'],['add','兩個數直接相加']]}
      ],'找出表示 '+(m?m[1]+' 個 '+m[2]:'同數連加')+' 的算式。',{banner:'乘法的意義',diagramNote:'幾個相同數相加 ＝ 乘法'});
    }
    if(/用去了全長的/.test(raw)){
      return makeConcept(raw,'format',[
        {ask:'求「全長的幾分之幾」是多少，要用哪種運算？',accept:'mul',tip:'求一個數的幾分之幾，就是把兩者相乘。',example:'例如 1/2 米的 1/3，列式 1/2 × 1/3。',why:'分數乘法表示取部分的再一部分。',mistakes:{sub:'題目說「全長的」幾分之幾，不是減去固定長度，要用乘法！'},choices:[['mul','全長 × 所佔分數'],['sub','全長 − 所佔分數']]}
      ],'列分數乘法並約簡，再選出正確答案。',{banner:'分數佔整體的幾分之幾',diagramNote:'「的」幾分之幾 → 用乘法，分子乘分子、分母乘分母'});
    }
    if(/薄餅平均分|平均分給/.test(raw)&&nonCalc){
      return makeConcept(raw,'format',[
        {ask:'把物件平均分時，商寫成分數，誰做分子、誰做分母？',accept:'div',tip:'被除數（要分的總數）作分子，除數（份數）作分母。',example:'3 個薄餅分給 5 人，3 ÷ 5 = 3/5 個。',why:'分數與除法關係：a ÷ b = a/b。',mistakes:{rev:'被除數在上面（分子），除數（人數）在下面（分母）！'},choices:[['div','被除數作分子，人數（份數）作分母'],['rev','人數作分子，物件數作分母']]}
      ],'按「被除數 ÷ 除數＝分子/分母」作答。',{banner:'除法與分數的關係',diagramNote:'a ÷ b ＝ a / b'});
    }
    if(/乘以\s*10+|除以\s*10+/.test(raw)){
      const mul=/乘以/.test(raw);
      return makeConcept(raw,'format',[
        {ask:mul?'乘以 10、100 時，小數點向哪邊移動？':'除以 10、100 時，小數點向哪邊移動？',accept:mul?'right':'left',tip:mul?'乘以 100 變大，小數點向右移 2 位。':'除以 100 變小，小數點向左移 2 位。',example:mul?'0.35 × 100 = 35。':'48.5 ÷ 100 = 0.485。',why:'乘 10 的次方右移，除 10 的次方左移。',mistakes:{[mul?'left':'right']:mul?'乘以 100 會變大，小數點應向右移！':'除以 100 會變小，小數點應向左移！'},choices:[['right','向右移（數值變大）'],['left','向左移（數值變小）']]}
      ],'數一數有幾個 0，移動相應位數。',{banner:'小數點移位',diagramNote:mul?'× 100 → 右移 2 位':'÷ 100 → 左移 2 位'});
    }
    if(/哪種統計圖|變化趨勢/.test(raw)){
      return makeConcept(raw,'format',[
        {ask:'要清楚顯示數據隨時間的「變化趨勢」，應用哪種圖？',accept:'trend',tip:'折線圖用線段連接各日數據，最易看出上升或下降趨勢。',example:'一星期每日氣溫變化最適合用折線圖。',why:'折線圖看趨勢，棒形圖比數量，圓形圖看百分比。',mistakes:{pie:'圓形圖用來表示各部分佔整體百分比，不是看時間趨勢！'},choices:[['trend','折線圖（看時間上升／下降趨勢）'],['pie','圓形圖']]}
      ],'依圖表用途選出最合適的一種。',{sub:'charts',banner:'選擇合適的統計圖',diagramNote:'趨勢→折線圖｜比較→棒形圖｜比例→圓形圖'});
    }
    if(/x|X/.test(raw)&&/總價|一共|共/.test(raw)){
      const cnt=raw.match(/(\d+)\s*[本支枝個件張盒包]/)?.[1]||'幾';
      return makeConcept(raw,'format',[
        {ask:'每件 x 元買多件，怎樣用代數式表示價錢？',accept:'mul',tip:'幾個 x 相加簡寫成「數字連着 x」（省略乘號）。',example:'例如買 3 枝每枝 y 元再加 2 元，寫成 3y + 2。',why:'先用乘法表示相同貨品的總價，再加上另一項。',mistakes:{add:'買多件相同價錢的貨品要用乘法，不是把件數加 x！',div:'求總價要把數量乘單價，不是除法！'},choices:[['mul','件數乘以 x（寫成 '+cnt+'x）'],['add','件數加上 x（寫成 '+cnt+' + x）'],['div','件數除以 x']]}
      ],'把同價部分和另加部分合起來，選出正確代數式。',{banner:'列代數式',diagramNote:'數量 × 單價 ＋ 額外費用'});
    }
    if(nonCalc){
      return makeConcept(raw,'format',[
        {ask:kind==='multi'?'做多選題時，應該怎樣檢查選項？':kind==='fill'?'做填充題時，填完空格後應怎樣檢查？':'做選擇題時，怎樣排除不對的選項？',
          accept:'check',tip:kind==='multi'?'逐條讀清楚，只勾選完全符合題目條件的。':kind==='fill'?'把答案放回空格，連同單位整句再讀一次。':'先找題目關鍵條件，排除明顯不符的選項。',
          example:'找出單位、數量或圖形條件，逐項核對。',why:'用題目條件檢驗，不靠猜測。',
          mistakes:{first:'不要只看到第一個像對的就停，所有選項都要核對！'},
          choices:[['check',kind==='multi'?'逐條核對所有條件並找反例':'先用題目條件排除錯項再驗算'],['first','只看第一個覺得熟悉的詞就選']]}
      ],'核對題目關鍵詞與單位後，自己選出或填入答案。',{banner:'解題核對策略',diagramNote:'1. 找關鍵條件 → 2. 逐項檢驗 → 3. 代回檢查'});
    }
  }
  return null;
}
