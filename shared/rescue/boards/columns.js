import {svg,line,text,rect,repeat,choice,renderChoices} from './common.js';
export function columns(session){
  const {plan:p,step:s,work}=session;
  const {a,b,op,dp=0}=p.relation;
  const intA=a.replace('.',''), intB=b.replace('.','');
  const width=Math.max(intA.length,intB.length)+1,x=i=>170+(width-1)*20-i*40;
  const digits=(n,y)=>repeat(n.length,i=>text(x(i),y,n.at(-1-i)));
  const dotX=dp?(x(dp)+x(dp-1))/2:0;
  const dots=dp?text(dotX,49,'.')+text(dotX,86,'.')+text(dotX,125,'.'):'';
  const written=Array.from(work,(w)=>w).map((w,i)=>[p.steps[i],w?.result]).filter(([st,val])=>st?.task==='digit'&&val!=null);
  const art=(s.col!=null?rect(x(s.col)-15,6,30,132,'#fff0bd'):'')+
    digits(intA,49)+digits(intB,86)+dots+text(x(width-1),86,op==='+'?'+':'−')+line(x(width-1)-16,96,x(0)+18,96)+
    written.map(([st,v])=>text(x(st.col),125,v)).join('')+
    (s.col!=null?text(x(s.col),125,'？')+(s.carry?text(x(s.col),23,op==='+'?'+1':'−1'):''):'')+
    (s.task==='digit'&&s.next&&op==='-'?text(x(s.col)+21,65,'+10'):'');
  const controls=s.task==='choose'?(s.choices?renderChoices(s.choices,p.text+':'+session.index):choice('要','yes')+choice('不用','no')):'';
  return svg('直式，黃色為目前數位',art,145).replace("<svg ","<svg class=\"rg-digits\" ")+controls;
}
