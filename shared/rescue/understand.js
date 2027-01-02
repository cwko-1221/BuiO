import {understandArith} from './understand-arith.js?v=guide24';
import {understandTool,understandExtra} from './understand-extra.js?v=guide24';
// Only recognised relationships with a locally verified result can become lessons.
const number=/\d+\/\d+|\d+(?:\.\d+)?/g;
const units=/^\s*(平方厘米|平方米|公里每小時|厘米|毫米|公斤|公升|公里|小時|分鐘|名學生|名同學|個百分點|%|％|倍|星期|秒|個|名|粒|枝|支|本|件|元|盒|包|人|顆|張|隻|朵|米|瓶|杯|塊|條|片|套|輛|箱|棵|枚|份|克|頁|袋|罐|串|班|把|株|束|位|升|缸|層|排|天|組|樽|部|段|次|架|籃|隻)/;
const id=i=>String.fromCharCode(97+i);
export function understand(input,core){
  let {text='',expression='',verify,tool='',question=null,exerciseKind=''}=input;
  text=text.trim();
  const norm=x=>x.replace(/\s/g,'').replace(/[−–－]/g,'-').replace(/\*/g,'×');
  const valid=exp=>!!core.evaluate(exp)&&(!verify||verify(exp));
  const make=(kind,relation,givens=[],unknown={})=>({version:1,kind,text,relation,givens,unknown});
  const toolPlan=understandTool(input,core);
  if(toolPlan)return toolPlan;
  const short=text.normalize('NFKC').replace(/\s/g,'');
  const shape=short.match(/(?:正)?(十一|十二|[三四五六七八九十]|1?[0-9])邊形(?:共有|有|的邊數是)(?:_+|□|幾|多少)/);
  const sorting=/按(?:照)?(?:圖形的?|各圖形的?)?(?:邊數|邊的數目|邊的數量)(?:進行)?分類/.test(short);
  if(sorting||shape){
    const sides=sorting?0:Number(shape[1])||[...'〇一二三四五六七八九十','十一','十二'].indexOf(shape[1]);
    if(!sorting&&(sides<3||sides>12||exerciseKind==='calc'&&!valid(String(sides))))return null;
    const tip='從橙點起，沿外框走到下一個角算一條邊。回到起點就停。';
    const prompts=[{ask:sorting?'按邊數分類，應逐個圖形數甚麼？':'沿着圖形走一圈，怎樣才不會重複數邊？',
      choices:[['trace',sorting?'沿外框逐條數直邊':'從標記出發，回到標記就停'],['other',sorting?'比較哪個圖形較大':'回到標記再數第一條邊']],
      accept:'trace',tip,why:tip,example:'用手指沿書本封面的外框走一圈，每轉一次彎，便開始下一條邊。',mistakes:{other:tip}}];
    if(sorting)prompts.push({ask:'把圖形轉一轉或拉斜，直邊沒有增減，要換組嗎？',choices:[['keep','留在同一組'],['move','斜了就換組']],accept:'keep',tip:'再沿兩個外框各走一圈，比較邊數。',why:'分類只看邊數，邊的長短和方向不影響分組。',example:'把一本書轉斜，封面仍有同樣多條邊。'});
    return make('concept',{visual:'sides',sides,prompts,finalAsk:sorting?'逐張卡畫出圖形，數完邊再對照組名分類。':'從橙點數完一圈，回到題目填上邊數。'});
  }
  // Keep interval endpoints separate from the step. Only teach an aggregate verified by the marking key.
  const range=short.match(/(?:^|在|從)(\d+)(?:至|到|~|–|-)(\d+)(?:之間|範圍內|內)?[,、:]?(\d+)的(?:所有|全部)?倍數(?:的)?(?:總和|和|之和)/)
    ||short.match(/(?:^|在|從)(\d+)(?:至|到|~|–|-)(\d+)(?:之間|範圍內|內)?[,、:]?(\d+)的最大倍數(?:和|與|跟|及)最小倍數(?:的差|相差|之差)/);
  if(range){
    const [lo,hi,d]=range.slice(1).map(Number), diff=range[0].includes('最大');
    if(lo<1||hi>99999||d<1||hi<lo)return null;
    const first=Math.ceil(lo/d)*d,last=Math.floor(hi/d)*d;
    const count=(last-first)/d+1;
    if(count<1||count>1000||!valid(String(diff?last-first:count*(first+last)/2)))return null;
    const prompts=[{ask:'由 0 起，每次加多少才會得到 '+d+' 的倍數？',task:'fill',accept:String(d),key:'stride',tip:'看「的倍數」前面的數。'+hi+' 是上限。',why:'每多一組，就多 '+d+'。',example:'找 3 的倍數，每次加 3。'}];
    if(count>1){
      prompts.push({ask:'範圍內第一個倍數是多少？',task:'fill',key:'first',accept:String(first),tip:'用 '+d+' 乘 1、2、3……，直到積不小於 '+lo+'。',why:'前一個倍數小於下限。',example:'從 5 至 14 找 3 的倍數，第一個是 6。'});
      prompts.push({ask:'最後一個不超過 '+hi+' 的倍數是多少？',task:'fill',key:'last',accept:String(last),tip:'把 '+hi+' 除以 '+d+'，用整數商乘回 '+d+'。',why:'再加一次就超出上限。',example:'在 5 至 14 內，12 再加 3 就超過 14。'});
    }
    if(!diff&&count>=3&&count<=8){
      for(let i=1;i<count-1;i++)prompts.push({ask:'範圍內第 '+(i+1)+' 個倍數是多少？',task:'fill',key:'item'+i,accept:String(first+i*d),tip:'從上一個數再加 '+d+'。',why:'每一步都相差 '+d+'。',example:'檢查相鄰兩數的差，看看是否漏了一步。'});
    }
    const tip=diff?'相差就是用最大的一個減去最小的一個。':'總和要包括範圍內每一個倍數，每個只加一次。';
    prompts.push({ask:diff?'要找兩端相差多少，應怎樣計？':'找出倍數後，怎樣求總和？',choices:[['sum','把範圍內所有倍數相加'],['diff','最大倍數減最小倍數']],accept:diff?'diff':'sum',tip,why:tip,example:diff?'兩個高度相差多少，用較高的減較矮的。':'買幾件物品求總價，要把每件的價錢加起來。'});
    return make('concept',{visual:'interval',lo,hi,d,diff,count,first,last,prompts,finalAsk:diff?'寫出最大倍數減最小倍數，自己計算。':'沿着每一步寫出範圍內的倍數，再逐個相加。'});
  }
  // An aggregate over the divisors is different from classifying options.
  const target=text.match(/(\d+)\s*(?:的)?(?:所有|全部|各個|各|正|的|\s)*因數(?:的)?(?:總和|和是多少|相加|之和)/);
  if(target&&!/公因數|質因數|真因數|不包括|除了/.test(text)){
    const n=Number(target[1]);
    if(!Number.isInteger(n)||n<1||n>400)return null;
    const pairs=[];
    for(let d=1;d*d<=n;d++)if(n%d===0)pairs.push([d,n/d]);
    const factors=[...new Set(pairs.flat())].sort((a,b)=>a-b);
    const expression=factors.join('+');
    if(!valid(expression))return null;
    return make('factor-sum',{n,pairs,factors,expression});
  }
  const arith=understandArith({text,expression,verify},core);
  if(arith)return arith;
  const fractionPlan=(a,b,op,givens=[],unknown={})=>{
    const [m,d]=a.split('/').map(Number),[n,e]=b.split('/').map(Number);
    const gcd=(a,b)=>b?gcd(b,a%b):a;
    const common=d*e/gcd(d,e);
    const expression=a+op+b;
    if(!op||!(d>=m&&m>0&&e>=n&&n>0)||common>120||!valid(expression)||core.evaluate(expression).n<0n)return null;
    return make('fractions',{m,d,n,e,common,op,expression},givens,unknown);
  };
  // Normalize Chinese numeral "兩" after a verb (e.g., "買了兩張電影票") without touching "兩條繩合共"
  const textNorm=text.replace(/(買了?|付了?|送了?|吃了?|拿了?|用了?)兩(?=[張個盒包輛本枝支件瓶杯塊條片套箱袋罐])/g,'$12');
  const clauses=[...textNorm.matchAll(/[^，。？！；,!?;\n]+/g)].map(m=>({quote:m[0].trim(),start:m.index+m[0].search(/\S/)})).filter(c=>c.quote);
  let ask=clauses.findLast(c=>/多少|幾|求出|計算|面積|周界|周長|算式|列式|___/.test(c.quote));
  if(!ask||/原來有多少|原有多少|還差/.test(ask.quote)||!clauses.length||!verify||!/[一-龥]/.test(text)||/[=＝]|年齡|歲/.test(text)){
    return understandExtra(input,core);
  }
  const askWithQ=clauses.filter(c=>/[？?]/.test(textNorm.slice(c.start,c.start+c.quote.length+2))&&/多少|幾/.test(c.quote));
  if(askWithQ.length>1)return null;
  // For fill questions that repeat the question as a blank sentence ("...多少個學生？ 一班最多可以坐 ___ 個學生。"),
  // prefer the sentence with "___" as ask only when all givens precede it.
  if(/\d/.test(ask.quote)){
    const tail=ask.quote.match(/(?:合共|一共|共有|總共|共|還剩|還空餘|餘下|現有|本月|今年|最少需要|最多可|有)?[^\d，。？！；]{0,6}(?:多少|幾)[^\d]*$/)?.[0];
    if(!tail)return understandExtra(input,core);
    ask={start:ask.start+ask.quote.length-tail.length,quote:tail};
  }
  const matches=[...textNorm.matchAll(number)];
  if(matches.length<1||matches.length>5)return understandExtra(input,core);
  const givens=matches.map((m,i)=>{
    const afterUnit=textNorm.slice(m.index+m[0].length).match(units)?.[0]?.trim()||'';
    const clause=clauses.findLast(c=>c.start<=m.index);
    const start=i?Math.max(clause.start,matches[i-1].index+matches[i-1][0].length):clause.start;
    const prefix=textNorm.slice(start,m.index);
    // Support implicit fraction unit like "一張紙的 1/5", "吃了 2/5", "男生佔 3/8"
    const unit=afterUnit||(m[0].includes('/')?'份':'');
    const before=prefix.match(/(?:平均分給|每[^，。；\d]{0,8}|(?:送|分|交)?給[^，。\d]{0,4}|(?:又|再)?買(?:了|回)?|吃了|拿走了?|剪去|用去了?|用了?|倒入了?|付了|帶了?|放入|賣出|借出了?|增加了?|減少了?|多了|少了|長(?:是|為)?|闊(?:是|為)?|寬(?:是|為)?|邊長(?:是|為)?|底(?:是|為)?|高(?:是|為)?|行了?|首|前|後|接着|收到)[ ]*$/)?.[0]||'';
    const from=m.index-(/^(?:甲|乙|丙|丁|小[一-龥])(?:跑了|用了|走了)\s*$/.test(prefix)?prefix.length:before.length);
    const end=m.index+m[0].length;
    const rawQuote=textNorm.slice(from,end+(textNorm.slice(end).match(units)?.[0].length||0));
    const origStart=text.indexOf(rawQuote,Math.max(0,from-2));
    const quote=origStart>=0?rawQuote:text.slice(from,end+(textNorm.slice(end).match(units)?.[0].length||0));
    const useStart=origStart>=0?origStart:from;
    return {id:id(i),value:m[0],unit,label:prefix.trim(),quote,start:useStart,occurrence:text.slice(0,useStart).split(quote).length-1};
  });
  if(givens.some(g=>g.start>=ask.start||!g.unit||!core.evaluate(g.value)))return understandExtra(input,core);
  // Restore exact ask start/quote in original text
  const origAskStart=text.lastIndexOf(ask.quote);
  const unknown={start:origAskStart>=0?origAskStart:ask.start,quote:origAskStart>=0?ask.quote:ask.quote,label:ask.quote,unit:ask.quote.match(/(?:多少|幾)(.*)/)?.[1].match(units)?.[1]||givens[0].unit};
  const story=(kind,relation)=>valid(relation.expression)?make(kind,relation,givens,unknown):null;
  const values=givens.map(g=>g.value);
  const [a,b,c]=values;
  const given=norm(expression);
  const sameUnits=new Set(givens.map(g=>g.unit)).size===1 || (/座位|空位/.test(text)&&givens.every(g=>['個','人','張','名'].includes(g.unit)));
  // 1. Remainder (有餘數分組 — only when asking min-needed/max-full/leftover, NOT simple "坐滿一共有多少人")
  if(values.length===2&&values.every(x=>/^\d+$/.test(x))&&/最少|至少|最多可|餘下|餘數|每[^，。\d]{1,6}最多/.test(text)&&/每|一[盒箱輛車袋包組]/.test(text)){
    const cap=givens.find(g=>/每|一[盒箱輛車袋包組]/.test(g.label));
    const tot=givens.find(g=>g!==cap);
    if(cap&&tot&&+cap.value>=2&&+cap.value<=200&&+tot.value>=1){
      const q=Math.floor(+tot.value/+cap.value), rem=+tot.value%+cap.value;
      const groupUnit=(cap.label.match(/[每一]([一-龥])/)?.[1])||unknown.unit||'組';
      const vehicle=/車|巴|船|艇|輛/.test(text);
      const askMode=/最少|至少/.test(ask.quote)?'ceil':/最多|滿/.test(ask.quote)?'floor':/剩|餘/.test(ask.quote)?'leftover':null;
      if(askMode){
        const ans=askMode==='ceil'?q+(rem>0?1:0):askMode==='floor'?q:rem;
        if(valid(String(ans)))return make('remainder',{all:tot.id,each:cap.id,q,rem,groupUnit,vehicle,askMode,expression:tot.value+'÷'+cap.value},givens,unknown);
      }
    }
  }
  // 2. Perimeter & Area (周界 / 面積，以題意區分圍住與鋪滿)
  const isPerim=/周界|周長|圍欄|四周|圍住|圍上|花邊|繞一圈/.test(text);
  const isArea=/面積|地磚|鋪滿|鋪磚|花苗|草皮|平方/.test(text);
  if((isPerim||isArea)&&!(isPerim&&isArea)&&values.every(x=>/^\d+(?:\.\d+)?$/.test(x))&&!/[xX]/.test(text)){
    const isSq=/正方形/.test(text), isTri=/三角形/.test(text), isPara=/平行四邊形/.test(text);
    const lenUnits=new Set(['米','厘米','毫米','公里']);
    const dims=givens.filter(g=>lenUnits.has(g.unit));
    const price=givens.find(g=>!lenUnits.has(g.unit)&&/每/.test(g.label));
    if(isPerim&&!price){
      if(isSq&&dims.length===1&&givens.length===1){
        return story('perimeter',{shape:'square',length:dims[0].id,expression:dims[0].value+'×4'});
      }
      if(!isSq&&dims.length===2&&givens.length===2&&dims[0].unit===dims[1].unit){
        return story('perimeter',{shape:'rectangle',length:dims[0].id,width:dims[1].id,expression:'('+dims[0].value+'+'+dims[1].value+')×2'});
      }
    }
    if(isArea){
      if(isTri&&dims.length===2&&dims[0].unit===dims[1].unit&&(givens.length===2||givens.length===3&&price)){
        const exp=dims[0].value+'×'+dims[1].value+'÷2'+(price?'×'+price.value:'');
        return story('area',{shape:'triangle',length:dims[0].id,width:dims[1].id,price:price?.id,expression:exp});
      }
      if(isPara&&dims.length===2&&dims[0].unit===dims[1].unit&&(givens.length===2||givens.length===3&&price)){
        const exp=dims[0].value+'×'+dims[1].value+(price?'×'+price.value:'');
        return story('area',{shape:'parallelogram',length:dims[0].id,width:dims[1].id,price:price?.id,expression:exp});
      }
      if(isSq&&dims.length===1&&(givens.length===1||givens.length===2&&price)){
        const s=dims[0].value, grid=+s<=12;
        return story('area',{shape:'square',length:dims[0].id,width:dims[0].id,price:price?.id,grid,expression:s+'×'+s+(price?'×'+price.value:'')});
      }
      if(!isTri&&!isPara&&dims.length===2&&dims[0].unit===dims[1].unit&&(givens.length===2||givens.length===3&&price)){
        const L=dims[0], W=dims[1], grid=+L.value<=15&&+W.value<=12;
        return story('area',{shape:'rectangle',length:L.id,width:W.id,price:price?.id,grid,expression:L.value+'×'+W.value+(price?'×'+price.value:'')});
      }
    }
    return null;
  }
  // 3. Multiples (幾倍 / 幾倍多幾多 / 幾倍少幾多)
  if(/倍/.test(text)&&values.every(x=>/^\d+$/.test(x))&&givens.length>=2&&givens.length<=3){
    const mult=givens.find(g=>g.unit==='倍');
    if(mult&&+mult.value>=2&&+mult.value<=20){
      const rest=givens.filter(g=>g!==mult);
      const off=rest.length===2?rest.find(g=>/多|少/.test(g.label))||rest[1]:null;
      const base=rest.find(g=>g!==off);
      if(base&&(!off||off.unit===base.unit)){
        if(off&&/一起|共用|合共|一共|兩人|二人|合起來/.test(text)&&/用掉|用去|用了|賣掉|送出|送給|吃掉|拿走|消耗|減去/.test(off.label)&&/還剩|餘下|剩下|餘|還有/.test(ask.quote)){
          for(const g of givens){
            const start=text.lastIndexOf(g.label,g.start);
            if(g.label&&start>=0&&start+g.label.length<=g.start&&!/[，。；]/.test(text.slice(start,g.start))){
              g.quote=text.slice(start,g.start+g.quote.length);g.start=start;
            }
          }
          const expression=base.value+'+'+base.value+'×'+mult.value+'-'+off.value;
          return +base.value*(1+Number(mult.value))>=+off.value?story('multiples',{base:base.id,mult:mult.id,offset:off.id,sign:'-',askTotal:true,joint:true,expression}):null;
        }
        const sign=off?(/少/.test(off.label)?'-':'+'):'';
        const askTotal=/一共|合共|共有|總共/.test(ask.quote);
        const prod=base.value+'×'+mult.value;
        const coreExp=off?prod+sign+off.value:prod;
        const exp=askTotal?base.value+'+'+coreExp:coreExp;
        if(!off||sign==='+'||+base.value*+mult.value>+off.value){
          return story('multiples',{base:base.id,mult:mult.id,offset:off?.id,sign,askTotal,expression:exp});
        }
      }
    }
    return null;
  }
  // 4. Percentage (百分數應用 — supports inc, dec, part/delta-only)
  if(/[%％]/.test(text)&&givens.length===2){
    const pct=givens.find(g=>g.unit==='%'||g.unit==='％');
    const whole=givens.find(g=>g!==pct);
    if(pct&&whole&&/^\d+$/.test(pct.value)&&/^\d+$/.test(whole.value)&&+pct.value>0&&+pct.value<100){
      const n=+whole.value, pv=+pct.value;
      const askDeltaOnly=/增加的|多幾|用掉|減輕|減少了多少|便宜了多少|折扣是多少/.test(ask.quote);
      const mode=askDeltaOnly?'part':/增加|上升|加價|多了|增長|提高/.test(text)?'inc':/減少|下降|用去|減價|折扣|少了|便宜|花去|餘下|剩/.test(text)?'dec':'part';
      const delta=n*pv/100;
      let stepPct=0, gridCount=0, partGrids=0;
      if(pv%25===0&&n%4===0){stepPct=25;gridCount=4;partGrids=pv/25;}
      else if(pv%10===0){stepPct=10;gridCount=10;partGrids=pv/10;}
      else if(pv%5===0&&pv<=50){stepPct=5;gridCount=20;partGrids=pv/5;}
      const exp=mode==='inc'?n+'+'+n+'×'+pv+'÷100':mode==='dec'?n+'-'+n+'×'+pv+'÷100':n+'×'+pv+'÷100';
      return story('percent',{whole:whole.id,pct:pct.id,mode,delta,stepPct,gridCount,partGrids,expression:exp});
    }
    return null;
  }
  // 5. Rate / Speed (速率、時間與距離)
  if(/速率|每小時|小時|公里/.test(text)&&values.every(x=>/^\d+$/.test(x))){
    const isDist=g=>/^(公里|米)$/.test(g.unit);
    const isTime=g=>/^(小時|分鐘|秒)$/.test(g.unit);
    const dists=givens.filter(isDist), times=givens.filter(isTime);
    if(givens.length===4&&dists.length===2&&times.length===2&&dists.every(d=>/每/.test(d.label))&&/共|全程|總/.test(ask.quote)){
      // Two segments: pair each time with its nearest speed
      const h1=times[0], h2=times[1], v1=dists[0], v2=dists[1];
      const exp=v1.value+'×'+h1.value+'+'+v2.value+'×'+h2.value;
      return story('rate',{mode:'two-segment',h1:h1.id,v1:v1.id,h2:h2.id,v2:v2.id,distUnit:v1.unit,expression:exp});
    }
    if(givens.length===3&&dists.length===1&&times.length===2&&times[0].unit===times[1].unit&&!/每/.test(dists[0].label)){
      const d=dists[0], t1=times[0], t2=times[1];
      if(+d.value%+t1.value===0&&+t1.value>0&&+t2.value>0){
        return story('rate',{mode:'unitary',dist:d.id,t1:t1.id,t2:t2.id,expression:d.value+'÷'+t1.value+'×'+t2.value});
      }
    }
    if(givens.length===2&&dists.length===1&&times.length===1){
      const d=dists[0], t=times[0];
      if(/每/.test(d.label)&&!/小時|時間|分鐘/.test(ask.quote)){
        return story('rate',{mode:'find-distance',speed:d.id,time:t.id,distUnit:d.unit,expression:d.value+'×'+t.value});
      }
      if(!/每/.test(d.label)&&/速率|每小時|平均/.test(ask.quote)&&+d.value%+t.value===0){
        return story('rate',{mode:'find-speed',dist:d.id,time:t.id,expression:d.value+'÷'+t.value});
      }
    }
    if(givens.length===2&&dists.length===2&&dists.some(d=>/每/.test(d.label))&&/小時|時間|分鐘/.test(ask.quote)){
      const v=dists.find(d=>/每/.test(d.label)), d=dists.find(x=>x!==v);
      if(+d.value%+v.value===0){
        const timeUnit=/分鐘/.test(ask.quote)?'分鐘':'小時';
        return story('rate',{mode:'find-time',dist:d.id,speed:v.id,timeUnit,expression:d.value+'÷'+v.value});
      }
    }
    return understandExtra(input,core);
  }
  // 5b. Whole-minus-fraction word problem (e.g. "一個蛋糕，吃了 2/5，還剩幾分之幾？" or "1 公升果汁，喝去 3/5 公升，還剩多少？")
  if(values.length===1&&values[0].includes('/')&&/剩|餘下/.test(ask.quote)&&/一[個條瓶盒杯張塊份]|1\s*[個條瓶盒杯張塊份公升米]/.test(text)){
    const [n,e]=values[0].split('/').map(Number);
    const exp='1-'+values[0];
    if(e>n&&n>0&&e<=20&&valid(exp)){
      return make('fractions',{m:e,d:e,n,e,common:e,op:'-',whole1:true,expression:exp},givens,unknown);
    }
  }
  if(values.length===2&&values[0]==='1'&&values[1].includes('/')&&/剩|餘下/.test(ask.quote)){
    const [n,e]=values[1].split('/').map(Number);
    const exp='1-'+values[1];
    if(e>n&&n>0&&e<=20&&valid(exp)){
      return make('fractions',{m:e,d:e,n,e,common:e,op:'-',whole1:true,expression:exp},givens,unknown);
    }
  }
  // 5d. Multi-fraction of a whole quantity (e.g. "一箱果汁有 24 盒，上午賣出全部的 1/6，下午賣出全部的 3/6，上午和下午共賣出多少盒？")
  if(values.length===3){
    const fracs=givens.filter(g=>g.value.includes('/'));
    const wholes=givens.filter(g=>/^\d+$/.test(g.value));
    if(fracs.length===2&&wholes.length===1){
      const wholeG=wholes[0], tot=+wholeG.value;
      const [n1,d1]=fracs[0].value.split('/').map(Number);
      const [n2,d2]=fracs[1].value.split('/').map(Number);
      const isRem=/剩|餘下/.test(ask.quote);
      const isDiff=/相差|多多少|少多少|多幾|少幾/.test(ask.quote);
      const isSum=!isRem&&!isDiff&&/共|一共|合共|總共/.test(ask.quote);
      if(d1>n1&&n1>0&&d2>n2&&n2>0&&(isRem||isDiff||isSum)){
        const exp=isRem?tot+'×(1-'+fracs[0].value+'-'+fracs[1].value+')':
          isDiff?tot+'×('+(n1*d2>=n2*d1?fracs[0].value+'-'+fracs[1].value:fracs[1].value+'-'+fracs[0].value)+')':
          tot+'×('+fracs[0].value+'+'+fracs[1].value+')';
        if(valid(exp)){
          if(d1===d2&&tot%d1===0){
            const targetParts=isRem?(d1-n1-n2):isDiff?Math.abs(n1-n2):(n1+n2);
            const step2Ask=isRem?'去掉 '+n1+' 份和 '+n2+' 份，還剩幾份？':isDiff?'兩段塗色相差多少份？':'把 '+n1+' 份和 '+n2+' 份合起，共幾份？';
            const step2Tip=isRem?'全部 '+d1+' 份減去 '+n1+' 份和 '+n2+' 份。':isDiff?'用較大的分子減較小的分子。':'把兩個分子相加（'+n1+' + '+n2+'）。';
            return make('concept',{visual:'frac-of-whole',tot,num:n1,num2:n2,den:d1,unit:wholeG.unit,isRem,isDiff,prompts:[
              {ask:'把 '+tot+' 平均分成 '+d1+' 份，每份是多少？',accept:String(tot/d1),task:'fill',key:'unitShare',tip:'用總數 '+tot+' 除以分母 '+d1+'。',example:'例如 24 平均分成 6 份，每份 24÷6 = 4。',why:'先求 1 份（1/'+d1+'）是多少。'},
              {ask:step2Ask,accept:String(targetParts),task:'fill',key:'targetParts',tip:step2Tip,example:isRem?'全部 6 份用去 1 份和 3 份，還剩 2 份。':'1 份加 3 份等於 4 份。',why:'同分母每份一樣大，直接加減份數。'}
            ],finalAsk:'用每份的數量乘以份數，寫出答案。',expression:exp},[],{});
          }
          if(tot%d1===0&&tot%d2===0){
            const v1=(tot/d1)*n1, v2=(tot/d2)*n2;
            const opChoice=isRem?'subAll':isDiff?'sub':'add';
            return make('concept',{visual:'frac-two-parts',tot,n1,d1,n2,d2,v1,v2,unit:wholeG.unit,isRem,isDiff,prompts:[
              {ask:'先算第一部分：'+tot+' 的 '+n1+'/'+d1+' 是多少？',accept:String(v1),task:'fill',key:'part1',tip:'先把 '+tot+' 除以 '+d1+' 得 1 份，再乘 '+n1+'。',example:'例如 24 的 1/3 是 24÷3×1 = 8。',why:'先分別算出每部分實際有多少'+wholeG.unit+'。'},
              {ask:'再算第二部分：'+tot+' 的 '+n2+'/'+d2+' 是多少？',accept:String(v2),task:'fill',key:'part2',tip:'先把 '+tot+' 除以 '+d2+' 得 1 份，再乘 '+n2+'。',example:'例如 24 的 1/4 是 24÷4×1 = 6。',why:'求出第二部分的實際數量。'},
              {ask:isRem?'算出兩部分後，怎樣求剩下的數量？':isDiff?'求兩部分相差多少，要用加還是減？':'求兩部分合共多少，要用加還是減？',accept:opChoice,tip:isRem?'用總數減去兩部分之和。':isDiff?'用較大數量減去較小數量。':'把剛才算出的兩部分相加。',example:'對照題目問「共」、「相差」還是「還剩」。',why:'按題意把兩部分合併、比較或從總數扣除。',
                choices:isRem?[['subAll','總數減去兩部分'],['add','把兩部分加起來']]:[['add','把兩部分相加'],['sub','較大部分 − 較小部分']]}
            ],finalAsk:'按剛才的兩部分數量列式計算答案。',expression:exp},[],{});
          }
        }
      }
    }
  }
  // 5c. Fraction of a quantity — direct (e.g. "24 名學生，男生佔 3/8，男生有多少名？") OR complement (e.g. "班上有 30 人，其中 2/5 是女生，男生有多少人？")
  if(values.length===2&&values.some(x=>x.includes('/'))&&values.some(x=>/^\d+$/.test(x))&&/佔|其中|用了|吃了|看了|全部的|是/.test(text)){
    const fracG=givens.find(g=>g.value.includes('/'));
    const wholeG=givens.find(g=>g!==fracG);
    const [num,den]=fracG.value.split('/').map(Number);
    const tot=+wholeG.value;
    if(den>num&&num>0){
      const directExp=tot+'×'+fracG.value;
      const compExp=tot+'×(1-'+fracG.value+')';
      const compNum=den-num, compStr=compNum+'/'+den;
      if(valid(compExp)&&!valid(directExp)){
        // Complement fraction-of-whole: e.g. 2/5 是女生 → 男生佔 5/5 − 2/5 = 3/5 → 30 × 3/5
        const afterFrac=text.slice(fracG.start+fracG.quote.length).match(/^\s*(?:是|為)?\s*([一-龥]{1,3})/)?.[1]||'';
        const givenLabel=afterFrac&&!/多少|幾|剩下|還剩|餘下/.test(afterFrac)?afterFrac:'已知部分';
        const askSubj=ask.quote.match(/([一-龥]{1,3}?)(?:有|佔)?(?:多少|幾)/)?.[1]||'';
        const targetLabel=askSubj&&askSubj!==givenLabel&&!/還剩|剩下|餘下|一共|共有/.test(askSubj)?askSubj:'餘下部分';
        const wholeFrac=den+'/'+den;
        return make('concept',{visual:'frac-complement',tot,num,den,compNum,compStr,wholeFrac,unit:wholeG.unit,givenLabel,targetLabel,prompts:[
          {ask:givenLabel+'佔 '+num+'/'+den+'，怎樣求'+targetLabel+'？',accept:'sub',tip:'全部整體是 1，也就是 '+wholeFrac+'，減去'+givenLabel+'的 '+num+'/'+den+'。',example:'例如女生佔 2/5，男生就是 5/5 − 2/5。',why:'兩部分合起來是一個整體（'+wholeFrac+'）。',
            mistakes:{same:num+'/'+den+' 是'+givenLabel+'，題目要問的是'+targetLabel+'！',add:'整體最多是 '+wholeFrac+'，要減去'+givenLabel+'才得出'+targetLabel+'！'},
            choices:[['sub',wholeFrac+' − '+num+'/'+den],['same','直接用 '+num+'/'+den],['add',wholeFrac+' ＋ '+num+'/'+den]]},
          {ask:'算一算：'+wholeFrac+' − '+num+'/'+den+' ＝ ？',task:'fill',accept:compStr,key:'compFrac',tip:'同分母分數相減，分母不變（'+den+'），分子相減（'+den+' − '+num+'）。',example:'例如 5/5 − 2/5 = 3/5（輸入 3/5）。',why:'先求出'+targetLabel+'佔整體的幾分之幾。'},
          {ask:targetLabel+'佔 '+compStr+'，怎樣算'+targetLabel+'？',accept:'mul',key:'mulOp',tip:'求整體 '+tot+' 的 '+compStr+'，把整體乘以 '+compStr+'。',example:'例如 30 的 3/5，列式 30 × 3/5。',why:'「整體的幾分之幾」用乘法計算。',
            mistakes:{wrongFrac:num+'/'+den+' 是'+givenLabel+'，要乘剛算出的 '+compStr+'！',div:'求整體的幾分之幾要用乘法，不是除法！'},
            choices:[['mul',tot+' × '+compStr],['wrongFrac',tot+' × '+num+'/'+den],['div',tot+' ÷ '+compStr]]}
        ],finalAsk:'計算 '+tot+' × '+compStr+'，先約簡再寫答案。',expression:compExp},[],{});
      }
      if(tot%den===0&&valid(directExp)){
        return make('concept',{visual:'frac-of-whole',tot,num,den,unit:wholeG.unit,isRem:false,prompts:[
          {ask:'把 '+tot+' 平均分成 '+den+' 份，每份是多少？',accept:String(tot/den),task:'fill',key:'unitShare',tip:'用總數 '+tot+' 除以分母 '+den+'。',example:'例如 12 平均分成 4 份，每份 12÷4 = 3。',why:'先求 1 份（1/'+den+'）是多少。'},
          {ask:'取 '+num+'/'+den+'，要把 1 份乘以多少？',accept:String(num),task:'fill',tip:'分子是 '+num+'，代表取 '+num+' 份。',example:'取 3 份就把 1 份乘 3。',why:'用 1 份的數量乘以所需份數。'}
        ],finalAsk:'用每份的數量乘以份數，寫出答案。',expression:directExp},[],{});
      }
    }
  }
  if(matches.length<2||/[%％]|速率|小時|周界|周長|面積|倍|最少|餘數/.test(text))return understandExtra(input,core);
  if(values.length===2&&values.every(x=>x.includes('/'))&&sameUnits){
    const op=/剩|餘下/.test(ask.quote)?'-':/合共|一共|共有|總共/.test(ask.quote)?'+':'';
    return fractionPlan(a,b,op,givens,unknown);
  }
  if(!values.every(x=>/^\d+(?:\.\d+)?$/.test(x)))return understandExtra(input,core);
  const allInt=values.every(x=>/^\d+$/.test(x));
  if(values.length===2&&sameUnits&&/相差|多多少|少多少|多幾|少幾|長多少|短多少/.test(ask.quote)&&!/合共|一共|共有|總共/.test(ask.quote)){
    if(+a===+b)return null;
    for(const g of givens){
      const start=text.lastIndexOf(g.label,g.start);
      if(g.label&&start>=0&&g.start-start<=16&&!/[，。；\d]/.test(text.slice(start,g.start))){
        g.quote=text.slice(start,g.start+g.quote.length);g.start=start;
      }
    }
    const long=+a>=+b?'a':'b';
    return story('compare',{long,expression:long==='a'?a+'-'+b:b+'-'+a});
  }
  const payment=givens.find(g=>(/付|交了|拿出|帶|手上有|原有|有/.test(g.label)||text.slice(g.start+g.quote.length,g.start+g.quote.length+4).includes('紙幣'))&&g.unit==='元'&&!/每/.test(g.label));
  const rate=givens.find(g=>/每|一星期|一天|一盒|一枝|一本|一個/.test(g.label));
  if(payment&&/找回|找續|找多少|找給|應找|剩|還餘|餘下/.test(ask.quote)){
    const others=givens.filter(g=>g!==payment);
    // Multi-item change: e.g., 付 100 元買 38 元和 12 元 -> 100 - 38 - 12
    if(others.length===2&&others.every(g=>g.unit==='元')&&!rate){
      const exp=payment.value+'-'+others[0].value+'-'+others[1].value;
      if(+others[0].value+ +others[1].value<+payment.value){
        return story('part-whole',{mode:'line',owner:text.match(/^(.{1,3}?)(?:買|付|帶)/)?.[1],signs:['-','-'],expression:exp,ordered:[payment.id,others[0].id,others[1].id]});
      }
    }
    // Change with k×p + extra: e.g., 帶 200 元買 3 盒每盒 25 元和 30 元麵粉 -> 200 - (3×25 + 30)
    if(others.length===3&&rate&&rate.unit==='元'){
      const count=others.find(g=>g!==rate&&g.unit!=='元');
      const extra=others.find(g=>g!==rate&&g!==count&&g.unit==='元');
      if(count&&extra){
        const exp=payment.value+'-('+count.value+'×'+rate.value+'+'+extra.value+')';
        if(+count.value*+rate.value+ +extra.value<+payment.value){
          return story('part-whole',{mode:'change',payment:payment.id,price:rate.id,count:count.id,extra:extra.id,times:+count.value,expression:exp});
        }
      }
    }
    const price=rate||givens.find(g=>g!==payment&&g.unit==='元');
    const count=givens.find(g=>g.unit!=='元');
    if(price&&price!==payment&&price.unit==='元'&&givens.length===(count?3:2)&&(!count||rate)){
      const times=Number(count?.value||1);
      if(+price.value&&times<=24&&times&&+price.value*times<+payment.value){
        return story('part-whole',{mode:'change',payment:payment.id,price:price.id,count:count?.id,times,expression:payment.value+'-'+price.value+(count?'×'+times:'')});
      }
    }
  }
  // Share / unit weight or unit price ("總重量是 450 克... 3 個蘋果... 1 個蘋果是多少克")
  const effectiveGivens=givens.length===3&&givens[2].value==='1'&&/相同/.test(text)?givens.slice(0,2):givens;
  if(effectiveGivens.length===2&&(/平均[分放裝剪倒]|平分/.test(text)&&/每|各/.test(ask.quote)||/總/.test(text)&&/相同/.test(text)&&/1\s*[個枝支本件盒包]/.test(text))){
    const group=effectiveGivens.find(g=>/平均[分放裝剪倒]|平分/.test(g.label))||effectiveGivens.find(g=>g.unit!==unknown.unit)||effectiveGivens[1];
    const all=effectiveGivens.find(g=>g!==group);
    if(all&&group&&+group.value>=2&&+group.value<=60&&(all.value.includes('.')||+all.value%+group.value===0)){
      const exp=all.value+'÷'+group.value;
      if(valid(exp))return make('groups',{mode:'share',all:all.id,groups:group.id,expression:exp},effectiveGivens,unknown);
    }
  }
  // 3-factor nested equal groups (e.g. 6 個書架，每架 8 層，每層 5 本 -> 6 × 8 × 5)
  const rates=givens.filter(g=>/每/.test(g.label));
  if(rates.length===2&&givens.length===3&&/共|總|合計/.test(ask.quote)){
    const base=givens.find(g=>!rates.includes(g));
    if(base){
      const exp=base.value+'×'+rates[0].value+'×'+rates[1].value;
      return story('groups',{mode:'nested',groups:base.id,each:rates[0].id,third:rates[1].id,expression:exp});
    }
  }
  if(rate&&values.length<=3&&/共|總|合計|需要|花了|付|最多可|可坐|可裝|可載|收入|算式|列式/.test(ask.quote)){
    const count=givens.find(g=>g!==rate&&g.unit!==rate.unit);
    const extra=givens.find(g=>g!==count&&g!==rate);
    if(count&&+count.value<=60&&+count.value>=1&&(!extra||extra.unit===rate.unit)){
      return story('groups',{mode:'equal',groups:count.id,each:rate.id,extra:extra?.id,expression:count.value+'×'+rate.value+(extra?'+'+extra.value:'')});
    }
  }
  // Spending total with distractor budget (e.g. "媽媽給小紅 8 元，買了 2 元和 1 元，一共花了多少元？")
  if(sameUnits&&givens[0].unit==='元'&&givens.length===3&&/一共花|共花|共付/.test(ask.quote)){
    const bought=givens.filter(g=>/買|花/.test(g.label)||g!==givens[0]&&!/給/.test(g.label));
    if(bought.length===2){
      const exp=bought[0].value+'+'+bought[1].value;
      if(valid(exp))return make('part-whole',{mode:'bar',signs:['+'],expression:exp},bought.map((g,i)=>({...g,id:id(i)})),unknown);
    }
  }
  const increase=/增加|收到|拿來|放入|買|加入|得到|又有|找到|拿回|放上|多了|種了|飛來|上車|歸還/;
  const decrease=/給|送|減少|吃|用去|用了|用掉|賣|借出|拿走|取走|剪|掉|花了|花去|花掉|付|派出|落車|下車|入座|售出|飛走/;
  if(!sameUnits||!values.every(v=>/^\d+(?:\.\d+)?$/.test(v))||/每|平均|相差|比|多少倍|分成/.test(text))return understandExtra(input,core);
  if(!allInt&&values.length!==2)return understandExtra(input,core);
  if(!/有|原來|原本|剩下|共有|合共|一共|買|花|種|剪|長|重|用|剩|賣|售/.test(text))return understandExtra(input,core);
  const owner=text.match(/^(.{1,5}?)(?:原來|原本|原先|原)?有/)?.[1];
  const askSumAll=/一共|合共|共有|總共|共賣出|共付|共需|一共花|共花/.test(ask.quote);
  const signs=[];
  for(const g of givens.slice(1)){
    const after=text.slice(g.start+g.quote.length,g.start+g.quote.length+6);
    const p=g.label+' '+after;
    let sign;
    if(/給/.test(g.label)&&owner&&(g.label.includes('給'+owner)||/給(?:他|她|我)/.test(g.label)))sign='+';
    else if(askSumAll&&!/剩|餘|空位|空餘/.test(ask.quote))sign='+';
    else if(/買/.test(g.label)&&g.unit==='元'&&!askSumAll)sign='-';
    else if(decrease.test(p)&&!askSumAll)sign='-';
    else if(increase.test(p)||askSumAll)sign='+';
    else if(/還剩|餘下|空位|空餘/.test(ask.quote)&&given.includes('-'))sign='-';
    else return understandExtra(input,core);
    signs.push(sign);
  }
  let stock=+a;
  if(signs.some((op,i)=>(stock+=Number(op+values[i+1]))<0))return understandExtra(input,core);
  const exp=a+signs.map((op,i)=>op+values[i+1]).join('');
  if(given&&given!==exp&&!(signs.length===1&&signs[0]==='+'&&given===b+'+'+a))return understandExtra(input,core);
  return story('part-whole',{mode:signs.length===1?'bar':'line',owner,signs,expression:exp})||understandExtra(input,core);
}
