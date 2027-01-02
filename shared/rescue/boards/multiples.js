import {svg,rect,text,renderChoices,ticket,cards,slot,repeat} from './common.js';
export function multiples(session){
  const {plan:p,step:s,state:w}=session;
  const r=p.relation, get=id=>p.givens.find(g=>g.id===id);
  const base=get(r.base), mult=get(r.mult), off=r.offset?get(r.offset):null;
  const k=+mult.value, m=off?+off.value:0, a=+base.value;
  const total=k*a+(r.sign==='+'?m:0);
  const maxBar=r.askTotal?212:246;
  const u=Math.min(68,maxBar*a/Math.max(total,1));
  const tailW=off?Math.max(22,Math.min(64,maxBar*m/Math.max(total,1))):0;
  const placed=s.task!=='place';
  const n=s.task==='place'?0:s.task==='count'?(w.count??0):k;
  const showTail=!r.joint&&off&&!['place','count'].includes(s.task)&&s.key!=='offStep';
  let art=text(32,36,'1 份')+text(32,90,r.joint?'另一人':'目標');
  art+=placed?rect(64,14,u,34,'#ffdc97')+text(u<24?112:64+u/2,36,base.value):'<rect data-act="drop" x="64" y="14" width="70" height="34" rx="3" fill="#f1fcfa" stroke="#087773" stroke-dasharray="4 3"/>'+text(99,36,'1 份？');
  const showK=n;
  if(showK>0){
    const bw=Math.min(u,(maxBar-(showTail&&r.sign==='+'?tailW:0))/Math.max(showK,1));
    art+=repeat(showK,i=>rect(64+i*bw,68,bw,34,'#ffdc97')+(bw>=24?text(64+(i+.5)*bw,90,base.value):''));
    if(showTail){
      if(r.sign==='+')art+=rect(64+showK*bw,68,tailW,34,'#bce6df')+text(64+showK*bw+tailW/2,90,'+'+off.value);
      else art+=rect(64+showK*bw-tailW,68,tailW,34,'#f8c6b4')+text(64+showK*bw-tailW/2,90,'−'+off.value);
    }
    if(bw<24)art+=text(170,119,'每格 '+base.value+' '+base.unit+'，共畫了 '+n+' 格');
  }else{
    art+=rect(64,68,54,34,'#fff').replace('stroke="#296269"','stroke="#8fa9a4" stroke-dasharray="4 3"')+text(91,90,'？');
  }
  if(r.askTotal&&placed&&n===k&&(!r.joint||s.key==='together')){
    art+='<path d="M292 16h8v86h-8" fill="none" stroke="#b2461b" stroke-width="2"/>'+text(320,64,'共？');
  }
  let controls='';
  if(s.task==='place')controls=ticket(cards(p).slice(0,-1),w)+slot('放入 1 份');
  if(s.task==='choose'&&s.choices)controls=renderChoices(s.choices,p.text+':'+session.index);
  if(r.joint&&session.filled('together')){
    const sum=+session.filled('together'),w=280*m/sum;
    art=text(170,22,'兩人原來合共 '+sum+' '+base.unit)+rect(30,40,280,36)+text(170,102,'一起用掉 '+m+' '+base.unit);
    if(session.filled('used'))art+=rect(310-w,40,w,36,'#f8c6b4')+text(30+(280-w)/2,64,'？');
  }
  return svg('倍數長條圖',art,128)+controls;
}
