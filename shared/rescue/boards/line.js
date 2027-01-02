import {svg,text,line,choice,button,ticket,cards,slot} from './common.js';
export function numberLine(session){
  const {plan:p,state:w,step:s}=session;
  const {signs,owner,ordered}=p.relation;
  const seq=ordered?ordered.map(id=>p.givens.find(g=>g.id===id)):p.givens;
  const pos=[+seq[0].value];
  signs.forEach((sign,i)=>pos.push(pos[i]+Number(sign+seq[i+1].value)));
  const extent=Math.max(1,...pos.map(n=>Math.abs(n-pos[0])));
  const x=i=>s.task==='jump'?170+137*(pos[i]-pos[0])/extent:25+290*(pos[i]-Math.min(...pos))/Math.max(1,Math.max(...pos)-Math.min(...pos));
  const count=s.move??signs.length;
  let art=line(9,82,332,82)+line(x(0),77,x(0),87)+text(x(0),104,pos[0]);
  const arrow=(from,to,y,label)=>'<path d="M'+from+' 78 Q'+((from+to)/2)+' '+(y*2-78)+' '+to+' 78 l-6 -9 m6 9 l6 -9" stroke="#087773" stroke-width="3" fill="none"/>'+text((from+to)/2,y-5,label);
  for(let i=0;i<count;i++){
    art+=arrow(x(i),x(i+1),20+28*(i%2),signs[i]+seq[i+1].value);
    if(Math.abs(x(i+1)-x(0))>26)art+=text(x(i+1),104,'？');
  }
  if(s.task==='place')art+=arrow(x(count),x(count+1),20+28*(count%2),'？')+text(x(count+1),104,'？');
  if(s.task==='jump'&&w.level>2)art=text(170,19,s.transfer?((signs[count]==='-'?(owner||'原有人')+' → 收到的人':'送出的人 → '+(owner||'原有人'))):'較少 ← 起點 → 較多')+line(20,55,320,55)+text(170,80,'起點 '+seq[0].value);
  const controls=s.task==='jump'?w.gate?button('指出這次改變的資料','gate'):choice('← 變少','-')+choice('變多 →','+'):
    s.task==='place'?ticket(cards(p).slice(0,-1),w)+slot('放到箭嘴上'):'';
  return svg('數線跳步',art)+controls;
}
