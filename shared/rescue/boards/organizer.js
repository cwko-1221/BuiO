import {svg,rect,text,renderChoices} from './common.js';
export function organizer(session){
  const {plan:p,step:s}=session,r=p.relation;
  const nums=r.nums.slice(0,4),w=296/Math.max(nums.length,1);
  let art=text(170,18,r.waiting?'正在分析，先讀題目':'先整理已知資料，暫不假設運算');
  nums.forEach((v,i)=>{art+=rect(22+w*i,30,w-4,32)+text(20+w*(i+.5),51,v)});
  art+=rect(22,78,292,34,'#fff','stroke-dasharray="5 4"')+text(168,100,'？');
  return svg('已知資料和未知量',art,124)+(s.choices?renderChoices(s.choices,p.text+session.index):'');
}
