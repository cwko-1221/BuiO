import {svg,rect,text,choice,ticket,cards,slot,repeat} from './common.js';
export function groups({plan:p,state:w,step:s}){
  const r=p.relation,share=r.mode==='share',get=id=>p.givens.find(g=>g.id===id);
  const placing=s.task==='place',first=s.accept===(share?r.all:r.each);
  const count=placing?(first?0:1):s.task==='count'?w.count??1:+get(r.groups).value;
  const extra=r.extra&&s.task!=='choose'&&!placing&&s.task!=='count'?get(r.extra):null;
  const each=get(r.each),all=get(r.all),third=r.third?get(r.third):null;
  const plus=extra?Math.max(35,Math.min(180,312*extra.value/(count*each.value+(+extra.value)))):0;
  const wide=(312-plus)/Math.max(1,count);
  let art=text(170,20,share?(first?'要分的全部':all.value+' '+all.unit+'　平均分'):(count?(third?'每組 '+each.value+each.unit+'，每'+each.unit+' '+third.value+third.unit:'每格 '+each.value+' '+each.unit+'　合共 ？'+each.unit):'一格代表一份'));
  if(!count)art+=rect(112,32,116,46)+text(170,62,'？');
  else art+=repeat(count,i=>rect(14+i*wide,32,wide,42)+
    (share&&s.task!=='choose'&&wide>=7?'<circle cx="'+(14+(i+.5)*wide)+'" cy="53" r="'+Math.min(6,wide/3)+'" fill="#125e70"/>':
    wide>=30?text(14+(i+.5)*wide,59,share?'？':third?each.value+'×'+third.value:each.value):''));
  if(plus)art+=rect(326-plus,32,plus,42,'#ffdc97')+text(326-plus/2,59,extra.value);
  if(count&&!placing)art+=text(170,101,share?'每份 ？'+all.unit:count+' 格'+(third?' × 每'+each.unit+' '+third.value+third.unit:plus?' ＋ 另外一段':''));
  let controls='';
  if(placing)controls=ticket(cards(p).slice(0,-1),w)+slot(share?first?'全部':'份數':'放入一格');
  if(s.task==='choose')controls=share?choice('先全給一人','all')+choice('輪流各派一件','rotate'):choice('同一格','same')+choice('接另一段','extra')+choice('略去','skip');
  return svg(share?'平均分組':'每組同樣多',art)+controls;
}
