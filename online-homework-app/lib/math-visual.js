'use strict';
const core=require('../public/js/core');
const areas=require('../public/js/areas');
const chartNames={icons:/象形圖|pictogram/i,bar:/棒[型形]圖|bar chart/i,trend:/折線圖|line graph/i,pie:/[扇圓]形圖|pie chart/i};
function chartKinds(topic,grade){
  if(/複合棒|grouped bar/i.test(topic))return ['grouped'];
  const kinds=Object.keys(chartNames).filter(k=>chartNames[k].test(topic));
  const year=areas.yearOf(grade);
  if(year===5 && (!kinds.length||kinds[0]==='bar'))return ['grouped'];
  if(kinds.length)return kinds;
  return year<3?['icons']:year<6?['bar']:['bar','trend','pie'];
}
function gradedChart(raw,kind,grade,topic){
  const year=areas.yearOf(grade);
  const out={...raw,chartKind:kind,operation:/平均數|average/i.test(topic)?'mean':/相差|差額|difference/i.test(topic)&&!/合共|總和|sum/i.test(topic)?'difference':/合共|總和|sum/i.test(topic)&&!/相差|差額|difference/i.test(topic)?'sum':raw.operation};
  if(kind==='pie'&&(!Array.isArray(raw.bars)||raw.bars.some(b=>![25,50,75].includes(b?.value))))return null;
  if(kind==='grouped'||(kind==='bar'&&year===4)){
    if(!Array.isArray(raw.bars))return null;
    const large=kind==='grouped';
    const step=large?1000:10;
    if(large && (raw.bars.length<2 ||raw.bars.length>3||!Array.isArray(raw.series)||raw.series.length!==2||
       raw.series.some(s=>typeof s!=='string'||!s.trim()||s.length>3)))return null;
    const values=raw.bars.flatMap(b=>large?[b?.value,b?.second]:[b?.value]);
    if(!values.every(n=>Number.isInteger(n)&&n>=0&&n<=20))return null;
    out.step=step;
    out.bars=raw.bars.flatMap((b,i)=>large?raw.series.map((name,j)=>({name:b.name+'·'+name,value:values[2*i+j]*step})):[{name:b.name,value:b.value*step}]);
    if(large)out.target=2*raw.target;
  }
  return out;
}
function chart(raw){
  const {bars,target}=raw;
  const kind=core.CHARTS.includes(raw.chartKind)?raw.chartKind:'bar';
  const step=['bar','grouped'].includes(kind)&&[1,2,5,10,50,100,1000].includes(raw.step)?raw.step:1;
  if(kind==='grouped' && (!Array.isArray(bars)||bars.length%2||bars.length<4))return null;
  if(kind==='trend' && Array.isArray(bars) && !bars.every(b=>/年|月|日|時|點|星期|週|周|季|分|天|^\d+$|mon|tue|wed|thu|fri|sat|sun/i.test(b?.name)))return null;
  if(!Array.isArray(bars)||bars.length<2||bars.length>6||!Number.isInteger(target)||!bars[target]||
    !bars.every(b=>typeof b?.name==='string'&&b.name.trim()&&b.name.length<=(kind==='grouped'?7:5)&&Number.isInteger(b.value)&&b.value>=0&&b.value<=(kind==='pie'?100:20*step)&&b.value%step===0)||
    new Set(bars.map(b=>core.bare(b.name))).size!==bars.length||!bars.some(b=>b.value))return null;
  const total=bars.reduce((n,b)=>n+b.value,0),pie=kind==='pie';
  if(pie && (bars.some(b=>!b.value)||![20,100].includes(total)))return null;
  const data=bars.map(b=>({name:b.name.trim(),value:pie?b.value*100/total:b.value}));
  const a=data[target], b=data[(target+1)%data.length];
  const title=String(raw.title||'').trim().slice(0,32).replace(/[（(][^）)]*$/,'');
  let answer=a.value,prompt='圖中「'+a.name+'」的數值是多少？';
  const op=raw.operation || (pie?'sum':'read');
  if(op==='mean'&&!pie){
    if(total%bars.length)return null;
    answer=total/bars.length;
    prompt='圖中各項數值的平均數是多少？';
  }else if(op==='difference'){
    answer=Math.abs(a.value-b.value);
    prompt='「'+a.name+'」和「'+b.name+'」相差多少'+(pie?'個百分點':'')+'？';
  }else if(op==='sum'||pie){
    if(pie && bars.length<3)return null;
    answer=a.value+b.value;
    prompt='「'+a.name+'」和「'+b.name+'」合共'+(pie?'佔百分之幾':'是多少')+'？';
  }
  const printedUnit=title.match(/[（(]([^（）()]{1,8})[）)]$/)?.[1]||'';
  const unit=pie?(op==='difference'?'個百分點':'%'):/^(?:百|千|萬)?(?:人次|人|個|枚|本|束|篇|小時|分鐘|秒|次|瓶|盒|元|冊|公升|毫升|公斤|克|厘米|米|公里|件|隻|枝|票|張|顆|朵|棵|架|套|支|袋|度|kg|km|mL|cm|g|m|L)$/.test(printedUnit)?printedUnit:'';
  return {title,chartKind:kind,bars:data,mode:'read',step,prompt,unit,answer:String(answer)};
}
function suitable(q,category,topic='',grade='P6'){
  const area=areas.get('math',category||'mixed');
  if(!area?.types.includes(q.type))return false;
  const year=areas.yearOf(grade);
  if(category==='algebra'&&year<5||category==='data'&&year<2)return false;
  if(q.type!=='tool'){
    const text=[q.prompt,q.text].join(' ');
    if(/棒[型形]圖|折線圖|象形圖|[扇圓]形圖|pie chart|bar chart|line graph|pictogram|如右圖|按圖|圖示|圖所示|從圖|根據圖|看刻度|指針所指|讀出水位|用量角器量|在數線上標|塗上顏色/i.test(text))return false;
    if(category==='algebra' && /方程|未知數|equation|missing number|字母/i.test(topic) &&
       !/(?:^|[^a-z])[a-z](?![a-z])|[□△○]|未知數/i.test(text))return false;
    const labels=(q.options||[]).join(' ');
    if(year<4 && /底角|等邊所對的角|相等邊所對的角|兩腰所對的角/.test(labels))return false;
    if(/對稱軸/.test(text)){
      if(/只有一條/.test(text)&&q.options?.includes('等腰三角形'))return false;
      if(/長方形(只)?有[二兩2]條對稱軸/.test(labels)&&!/非正方形|長和闊不相等/.test(text))return false;
    }
    if(q.type==='match'&&q.pairs?.some(([name])=>name==='正方形')&&
       q.pairs.some(([name,properties])=>['長方形','菱形'].includes(name)&&!/非正方形|不相等|不是直角|不全相等/.test(properties)))return false;
    if(/(?:^|\D)(?:1|2|5)\s*元紙幣/.test(text))return false;
    if(q.type==='calc'){
      if(/真分數/.test(topic)&&!/假分數|帶分數/.test(topic)){
        const value=core.parseNumber(q.answer);
        if(!value||value.n<=0n||value.n>=value.d)return false;
      }
      const sumRange=topic.match(/和在\s*(\d+)\s*(?:至|到)\s*(\d+)/);
      if(sumRange&&(+q.answer<+sumRange[1]||+q.answer>+sumRange[2]))return false;
      if(/乘加或乘減|乘加和乘減/.test(topic)&&(!/[×*]/.test(q.expression)||!/[+−-]/.test(q.expression)))return false;
      // Focus chips are alternatives across the worksheet. Keep a factor-only brief strict.
      const focus=topic.split(/[；;]/).map(x=>x.trim());
      const factor=/倍數|因數|整除|倍|公因|公倍|質數|合成數/.test(text);
      const decimal=focus.includes('小數')&&year>=4&&/\d+\.\d+/.test(text);
      const comparison=focus.includes('比較大小')&&/相差|大多少|小多少|多多少|少多少|長多少|短多少|差多少/.test(text);
      if(/倍數|因數/.test(topic)&&!factor&&!decimal&&!comparison&&!/加減|四則|乘除/.test(topic))return false;
      if(/另一張|又用了一張/.test(text)&&/這張紙的/.test(text))return false;
    }
    if(year===1 && (/找[續贖]|找回|找錢|付了|買了|[×÷><]/.test(text)||/[×÷*/]/.test(q.expression||'')||
       /[-−]/.test(q.expression||'')&&(q.expression.match(/[+−-]/g)||[]).length>1))return false;
    if(year===1 && [text,q.expression].some(s=>Array.from(String(s).matchAll(/(\d+)\s*[-−]\s*(\d+)/g)).some(([,a,b])=>a%10<b%10)))return false;
    if(year<4 && /長方形.*相鄰.*不相等|特殊的長方形|銳角三角形|鈍角三角形|底角|\d+\s*度/.test(text+' '+(q.options||[]).join(' ')))return false;
    if(/折扣|打.{1,2}折|利息/.test(text))return false;
    if(q.type==='calc' && /試解釋|為甚麼|說明理由|列出所有|畫出|分別是|分別有|由小至大|依次寫/.test(text))return false;
    return true;
  }
  if(Object.hasOwn(core.UNIT_TASKS,q.tool))return false;
  if(q.tool==='angle'&&/非整十度/.test(topic)&&Number(q.answer)%10===0)return false;
  if(q.tool==='angle'&&year<6||q.tool==='clock'&&year===1&&q.time%30)return false;
  if(['fraction','line','jug','scale'].includes(q.tool)&&year<3)return false;
  if(year<4&&['jug','scale','ruler'].includes(q.tool)&&(!Number.isInteger(q.step)||!Number.isInteger(Number(q.answer))))return false;
  if(q.tool==='chart'){
    if((/折線圖|line graph/i.test(topic))&&chartKinds(topic,grade).length===1&&q.chartKind!=='trend')return false;
    if(/人數/.test(q.title)&&q.bars?.some(b=>/班/.test(b.name)&&b.value>=1000))return false;
  }
  if(q.tool==='chart' && (year<2||year<3&&q.chartKind!=='icons'||year<5&&q.chartKind==='grouped'||year<6&&(['pie','trend'].includes(q.chartKind)||/平均數/.test(q.prompt))))return false;
  switch(category){
    case 'data':return q.tool==='chart';
    case 'number':return ['fraction','line'].includes(q.tool);
    case 'shapes':return q.tool==='polygon';
    case 'measures':return ['clock','scale','jug','ruler','thermometer','angle'].includes(q.tool);
    default:return category==='mixed'||!category;
  }
}
module.exports={chart,chartKinds,suitable,gradedChart};
