import {svg,text,rect,repeat,choice,renderChoices,cards,ticket,slot} from './common.js';
export function bar(session){
  const {plan:p,step:s,state:w}=session;
  if(p.relation.mode==='change'){
    const r=p.relation,paid=p.givens.find(g=>g.id===r.payment),price=p.givens.find(g=>g.id===r.price);
    const extraG=r.extra?p.givens.find(g=>g.id===r.extra):null;
    const count=s.task==='place'?0:s.task==='count'?w.count||0:r.times;
    const showExtra=extraG&&s.task!=='place'&&s.task!=='count'&&s.accept!=='extra_yes';
    const exW=showExtra?Math.max(24,Math.min(120,310*extraG.value/paid.value)):0;
    const dx=Math.min((310-exW)/Math.max(1,count),310*price.value/paid.value);
    const usedW=count*dx+exW;
    const zone=(v,body)=>s.task==='choose'&&!s.choices?'<g data-act="answer" data-val="'+v+'">'+body+'</g>':body;
    const art=rect(15,10,310,32)+text(170,32,s.task==='place'?'付出 ？ 元':'付出 '+paid.value+' 元')+
      zone('cost',repeat(count,i=>rect(15+dx*i,50,dx,34)+(dx>28?text(15+dx*(i+.5),73,price.value):''))+
      (showExtra?rect(15+count*dx,50,exW,34,'#f8c6b4')+(exW>=26?text(15+count*dx+exW/2,73,extraG.value):''):''))+
      (usedW<310?zone('rest',rect(15+usedW,50,310-usedW,34,'#ffe3aa')+text(15+usedW+(310-usedW)/2,73,'？')):'');
    return svg('付款包含貨價和餘款',art,92)+(s.task==='place'?ticket(cards(p).slice(0,-1),w)+slot('放在整條'):
      s.task==='choose'?(s.choices?renderChoices(s.choices,p.text+':'+session.index):choice('藍色貨價','cost')+choice('黃色餘下部分','rest')):'');
  }
  const [a,b]=p.givens,minus=p.relation.signs[0]==='-';
  const left=minus?+b.value:+a.value,total=minus?+a.value:left+Number(b.value);
  const size=Math.max(38,Math.min(271,310*left/total));
  const first=s.task==='place'&&s.accept===(minus?'a':'goal');
  return svg('整條和兩個部分',rect(15,8,310,35)+text(170,31,first?'整體':minus?a.value:'？')+
    rect(15,53,size,35)+rect(15+size,53,310-size,35,'#ffda98')+
    text(15+size/2,76,s.task==='place'?'部分':left)+text(170+size/2,76,s.task==='place'?'部分':minus?'？':b.value),98)+
    (s.task==='place'?ticket(cards(p),w)+slot(first?'放在整條':'放在左段'):'');
}
