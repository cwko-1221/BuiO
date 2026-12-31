import {svg,rect,text,renderChoices,repeat} from './common.js';
export function chickenRabbit(session){
  const {plan:p,step:s}=session, r=p.relation;
  const allHenLegs=session.filled('allHen'), diffLegs=session.filled('diff');
  const chooseIdx=p.steps.findIndex(st=>st.task==='choose');
  const swapKnown=chooseIdx>=0&&session.index>chooseIdx;
  const show=Math.min(r.heads,8), dx=Math.min(36,280/show), x0=170-(show*dx)/2;
  let art=text(170,18,'共有 '+r.heads+' 隻動物，共 '+r.legs+' 隻腳');
  art+=repeat(show,i=>rect(x0+i*dx+2,28,dx-4,34,'#bce6df')+text(x0+(i+.5)*dx,50,'2腳'));
  if(r.heads>8)art+=text(320,48,'…'+r.heads);
  if(allHenLegs!=null)art+=text(170,82,'若全是雞：共 '+allHenLegs+' 隻腳'+(diffLegs!=null?'（少了 '+diffLegs+' 隻腳）':''));
  else art+=text(170,82,'假設全部是雞（每隻 2 隻腳）');
  if(swapKnown)art+=text(170,102,'每把 1 隻雞換成兔，腳多 2 隻');
  else art+=text(170,102,'想想：把 1 隻雞換成兔，總腳數多幾隻？');
  const controls=s.task==='choose'&&s.choices?renderChoices(s.choices,p.text+':'+session.index):'';
  return svg('雞兔同籠假設圖',art,112)+controls;
}
