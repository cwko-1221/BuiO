import {svg,rect,text,renderChoices,ticket,cards,slot,repeat} from './common.js';
export function remainder(session){
  const {plan:p,step:s,state:w}=session, r=p.relation;
  const get=id=>p.givens.find(g=>g.id===id);
  const total=get(r.all), cap=get(r.each);
  const qVal=session.filled('quotient'), remVal=session.filled('rem');
  const shortU=total.unit.length>1?total.unit[0]:total.unit;
  const bus=(x,y,label,fill='#bce6df')=>rect(x,y,62,28,fill)+'<circle cx="'+(x+15)+'" cy="'+(y+30)+'" r="4.5" fill="#296269"/><circle cx="'+(x+47)+'" cy="'+(y+30)+'" r="4.5" fill="#296269"/>'+text(x+31,y+19,label);
  const box=(x,y,label,fill='#bce6df')=>rect(x,y,62,30,fill)+text(x+31,y+20,label);
  const item=r.vehicle?bus:box;
  let art='';
  if(s.task==='place'){
    art=text(170,18,'全部 '+total.value+' '+total.unit)+'<rect data-act="drop" x="112" y="34" width="116" height="48" rx="4" fill="#f1fcfa" stroke="#087773" stroke-dasharray="5 3"/>'+text(170,63,'每'+r.groupUnit+' ？'+shortU);
  }else if(qVal==null||remVal==null){
    // Show 1 template group × ？ instead of hardcoded 3 buses!
    art=text(170,18,'全部 '+total.value+' '+total.unit+'　按每'+r.groupUnit+' '+cap.value+' '+cap.unit+'分組')+
      item(94,40,cap.value+cap.unit)+text(204,58,'× ？'+r.groupUnit);
  }else{
    const q=+qVal, rem=+remVal, show=Math.min(q,4);
    if(show>0){
      const dx=Math.min(70,290/show), x0=170-(show*dx)/2;
      art+=repeat(show,i=>item(x0+i*dx+2,10,cap.value+cap.unit,'#bce6df'));
      if(q>4)art+=text(318,28,'共'+q);
    }else{
      art+=text(170,26,'未滿 1 '+r.groupUnit);
    }
    const decided=s.stage==='check';
    if(rem>0){
      if(decided&&r.askMode==='ceil')art+=item(104,62,rem+shortU,'#ffdc97')+text(224,82,'再加 1 '+r.groupUnit);
      else art+=rect(96,58,148,34,'#f8c6b4')+text(170,80,'餘下 '+rem+' '+shortU);
    }else{
      art+=rect(104,58,132,32,'#d8f4d8')+text(170,79,'剛好分完（餘 0）');
    }
  }
  let controls='';
  if(s.task==='place')controls=ticket(cards(p).slice(0,-1),w)+slot('放入每'+r.groupUnit);
  if(s.task==='choose'&&s.choices)controls=renderChoices(s.choices,p.text+':'+session.index);
  return svg('有餘數分組圖',art,106)+controls;
}
