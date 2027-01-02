import {svg,rect,text,choice,ticket,cards,slot,repeat} from './common.js';
export function rate(session){
  const {plan:p,step:s,state:w}=session, r=p.relation;
  const get=id=>p.givens.find(g=>g.id===id);
  let art='', controls='';
  if(r.mode==='two-segment'){
    const v1=get(r.v1), h1=get(r.h1), v2=get(r.v2), h2=get(r.h2);
    const n1=s.task==='count'&&s.seg===1?(w.count??0):+h1.value;
    const n2=s.task==='count'&&s.seg===1?0:s.task==='count'&&s.seg===2?(w.count??0):+h2.value;
    const tot=Math.max(1,n1+n2);
    const dx=Math.min(58,308/tot), x0=16;
    art+=text(170,18,'每段代表 1 '+h1.unit+'的路程');
    art+=repeat(n1,i=>rect(x0+i*dx,30,dx,42,'#bce6df')+text(x0+(i+.5)*dx,56,v1.value));
    art+=repeat(n2,i=>rect(x0+(n1+i)*dx,30,dx,42,'#ffdc97')+text(x0+(n1+i+.5)*dx,56,v2.value));
    art+=text(170,94,'第 1 段 '+n1+h1.unit+(n2?'　＋　第 2 段 '+n2+h2.unit:''));
    return svg('兩段路程圖',art,106);
  }
  if(r.mode==='unitary'){
    const d=get(r.dist), h1=get(r.t1), h2=get(r.t2);
    const one=session.filled('one');
    const placed=s.task!=='place';
    const maxSeg=Math.max(+h1.value,+h2.value,1);
    const u=Math.min(56,308/maxSeg);
    if(!placed){
      art='<rect data-act="drop" x="80" y="6" width="180" height="30" rx="6" fill="#f1fcfa" stroke="#087773" stroke-dasharray="4 3"/>'+text(170,26,'已行路程 ＝ ？')+
        rect(16,44,Math.max(80,+h1.value*u),40,'#bce6df');
      controls=ticket(cards(p).slice(0,-1),w)+slot('放上已行路程');
    }else if(one==null){
      const n=s.task==='count'?(w.count??1):+h1.value;
      const bw=Math.max(80,+h1.value*u);
      art+=text(16+bw/2,20,d.value+' '+d.unit)+repeat(n,i=>rect(16+i*bw/n,30,bw/n,42,'#bce6df'));
      art+=text(16+bw/2,92,'分成 '+n+' 段（每段 1 '+h1.unit+'）');
    }else{
      const m=s.task==='count'?(w.count??+h1.value):+h2.value;
      art+=text(170,20,'每 '+h1.unit+' '+one+' '+d.unit+'　共 '+m+' '+h1.unit);
      art+=repeat(Math.min(m,10),i=>rect(16+i*u,30,u,42,i<+h1.value?'#bce6df':'#ffdc97')+(u>=28?text(16+(i+.5)*u,56,one):''));
      if(m>10)art+=text(318,56,'…'+m);
      art+=text(170,94,'一共 ？ '+d.unit);
    }
    return svg('速率路程段圖',art,106)+controls;
  }
  // find-speed, find-distance, find-time
  const d=r.dist?get(r.dist):null, t=r.time?get(r.time):null, v=r.speed?get(r.speed):null;
  const placed=s.task!=='place';
  if(r.mode==='find-speed'){
    const n=s.task==='place'?1:s.task==='count'?(w.count??1):+t.value;
    const dx=308/Math.min(n,12);
    art+=(!placed?'<rect data-act="drop" x="80" y="4" width="180" height="28" rx="6" fill="#f1fcfa" stroke="#087773" stroke-dasharray="4 3"/>'+text(170,23,'總路程 ＝ ？'):text(170,20,'總路程 '+d.value+' '+d.unit))+
      repeat(Math.min(n,12),i=>rect(16+i*dx,36,dx,40,'#bce6df')+(dx>=36?text(16+(i+.5)*dx,62,'？'):''))+
      text(170,96,'每段 1 '+t.unit+'，共 '+n+' 段');
    if(!placed)controls=ticket(cards(p).slice(0,-1),w)+slot('放上總路程');
  }else if(r.mode==='find-distance'){
    const n=s.task==='place'?1:s.task==='count'?(w.count??1):+t.value;
    const dx=308/Math.min(n,12);
    art+=text(170,20,placed?'每 '+t.unit+' '+v.value+' '+r.distUnit+'　共 ？'+r.distUnit:'1 '+t.unit+'行多少？')+
      repeat(Math.min(n,12),i=>rect(16+i*dx,36,dx,40,'#bce6df')+(dx>=30?text(16+(i+.5)*dx,62,placed?v.value:'？'):''))+
      text(170,96,placed?n+' '+t.unit:'放上每'+t.unit+'的路程');
    if(!placed)controls=ticket(cards(p).slice(0,-1),w)+slot('放入 1 '+t.unit);
  }else{
    // find-time
    const first=s.accept===r.dist;
    art+=text(170,20,first?'總路程 ＝ ？':'總路程 '+d.value+' '+d.unit)+
      rect(16,36,308,40,'#eef7ec')+
      rect(16,36,78,40,'#bce6df')+text(55,62,s.task==='place'?'1 '+r.timeUnit+'？':v.value)+text(196,62,'…… 共 ？ '+r.timeUnit);
    if(s.task==='place')controls=ticket(cards(p).slice(0,-1),w)+slot(first?'放上總路程':'放上每'+r.timeUnit+'路程');
  }
  return svg('速率路程圖',art,106)+controls;
}
