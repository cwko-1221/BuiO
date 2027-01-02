import {svg,rect,text,choice,ticket,cards,slot} from './common.js';
export function compare({plan:p,state:w,step:s}){
  const a=p.givens.find(g=>g.id===p.relation.long),b=p.givens.find(g=>g!==a);
  const k=300*b.value/a.value;
  const ready=s.task!=='place',first=s.accept===p.relation.long;
  const labels=p.givens.map(g=>[g.id,g.label.slice(-5)+g.value+' '+g.unit]);
  const zone=(value,body)=>s.task==='choose'?'<g data-act="answer" data-val="'+value+'">'+body+'</g>':body;
  return svg('左端對齊的兩條長條',zone('all',rect(14,10,300,35)+text(164,33,first?'較長的一條':a.value+' '+a.unit))+zone('same',rect(14,60,k,35)+text(14+Math.max(22,k/2),83,ready?b.value:'？'))+
    (ready?zone('gap',rect(14+k,60,300-k,35,'#ffe4a4')+text(Math.min(306,164+k/2),83,'？')):''))+
    (!ready?ticket(labels,w)+slot(first?'放到長條':'放到短條'):s.task==='choose'?choice('整條','all')+choice('重疊部分','same')+choice('多出的一段','gap'):'');
}
