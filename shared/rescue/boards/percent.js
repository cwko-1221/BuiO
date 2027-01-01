import {svg,rect,text,renderChoices,ticket,cards,slot,repeat} from './common.js';
export function percent(session){
  const {plan:p,step:s,state:w}=session, r=p.relation;
  const get=id=>p.givens.find(g=>g.id===id);
  const whole=get(r.whole), pct=get(r.pct);
  const placed=s.task!=='place';
  const grid=r.gridCount;
  let art='';
  if(!placed){
    art='<rect data-act="drop" x="65" y="4" width="210" height="30" rx="6" fill="#f1fcfa" stroke="#087773" stroke-dasharray="4 3"/>'+text(170,24,'整條 100% ＝ ？')+
      rect(16,44,308,42,'#bce6df')+text(170,70,'100%');
  }else if(grid){
    const isInc=r.mode==='inc';
    const maxAdd=isInc?Math.min(grid,Math.max(r.partGrids+2,4)):0;
    const k=s.task==='count'?(w.count??1):grid;
    const dx=isInc?308/(Math.max(k,grid)+maxAdd):308/k;
    const baseW=dx*k;
    art+=text(Math.max(104,16+baseW/2),20,'原本 '+whole.value+' '+whole.unit+' ＝ 100%');
    const mark=s.task==='paint'||s.task==='strike'?(w.count??0):s.task==='count'?0:r.partGrids;
    if(isInc){
      // Uniform cell width across 100% bar and extension beyond 100%!
      art+=repeat(k,i=>rect(16+i*dx,34,dx,42,'#bce6df'));
      if(s.task==='paint'){
        art+=repeat(maxAdd,i=>{
          const x=16+baseW+i*dx, on=i<mark;
          return '<g data-act="shade" data-val="'+(i+1)+'">'+rect(x,34,dx,42,on?'#ffdc97':'#f4f7f5')+'</g>';
        });
      }else if(mark){
        art+=repeat(mark,i=>rect(16+baseW+i*dx,34,dx,42,'#ffdc97'));
        art+=text(16+baseW+mark*dx/2,20,'+'+pct.value+'%');
      }
      art+=text(170,96,s.task==='count'?'每格 '+r.stepPct+'%':mark?'100% 再向右延伸 '+mark+' 格（+'+pct.value+'%）':'在 100% 右邊點出增加的格數');
    }else{
      art+=repeat(k,i=>{
        const x=16+i*dx;
        const on=r.mode==='dec'?(i>=k-mark):(i<mark);
        const val=r.mode==='dec'?(k-i):(i+1);
        const fill=on?(r.mode==='dec'?'#f8c6b4':'#ffdc97'):'#bce6df';
        const inner=rect(x,34,dx,42,fill)+(on&&r.mode==='dec'?'<path d="M'+(x+3)+' 73L'+(x+dx-3)+' 37" stroke="#ae3018" stroke-width="2.5"/>':'');
        return (s.task==='paint'||s.task==='strike')?'<g data-act="shade" data-val="'+val+'">'+inner+'</g>':inner;
      });
      if(k===grid)art+=text(170,96,'每格 '+r.stepPct+'%'+(mark?'，標出 '+mark+' 格':''));
    }
  }else{
    const baseW=r.mode==='inc'?240:308;
    const partW=Math.max(22,Math.min(76,baseW*(+pct.value)/100));
    art+=text(Math.max(104,16+baseW/2),20,'原本 '+whole.value+' '+whole.unit+' ＝ 100%')+
      rect(16,34,baseW,42,'#bce6df')+
      rect(r.mode==='inc'?16+baseW:r.mode==='dec'?16+baseW-partW:16,34,partW,42,r.mode==='dec'?'#f8c6b4':'#ffdc97')+
      text(170,96,pct.value+'% ＝ 每 100 份佔 '+pct.value+' 份');
  }
  let controls='';
  if(!placed)controls=ticket(cards(p).slice(0,-1),w)+slot('放在 100% 整條');
  if(s.task==='choose'&&s.choices)controls=renderChoices(s.choices,p.text+':'+session.index);
  return svg('百分條圖',art,110)+controls;
}
