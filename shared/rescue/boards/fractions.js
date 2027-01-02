import {svg,text,rect,repeat,button,choice,fmtHtml} from './common.js';
export function fractions(session){
  const {plan:p,step:s,state:w}=session,r=p.relation;
  const factors=s.task==='divide'?(w.factors||[1,1]):session.factors;
  const ready=['choose','build','answer'].includes(s.task);
  const art=repeat(2,row=>{
    const den=row?r.e:r.d,num=row?r.n:r.m;
    const count=den*factors[row],dx=312/count,y=25+row*60;
    const fill=s.task==='fill'&&r.whole1?(row?0:count):
      s.task==='paint'&&row>=s.row?(row===s.row?w.count||0:0):num*factors[row];
    const removing=!row&&r.op==='-'&&['strike','build','answer'].includes(s.task);
    const struck=removing?(s.task==='strike'?w.count||0:r.n*factors[1]):0;
    const label=r.whole1&&!row?(s.task==='fill'?'1 個整體（分成 '+count+' 格）':'上面　1 ＝ '+count+'/'+count):(row?'下':'上')+'面　'+count+' 格';
    return text(170,y-7,label)+
      repeat(count,i=>((s.task==='paint'&&s.row===row||s.task==='strike'&&!row)?'<g data-act="shade" data-val="'+(i+1)+'">':'<g>')+rect(14+i*dx,y,dx,30,i<fill?row?'#ffdc97':'#a3ded5':'#fff')+(i<struck?'<path d="M'+(14+i*dx)+' '+(y+30)+'l'+dx+' -30" stroke="#ae3018" stroke-width="3"/>':'')+'</g>');
  });
  let controls='';
  if(s.task==='divide'){
    for(const [i,k] of factors.entries())controls+='<div>'+button('−','factor',i+':-1','aria-label="減少第'+(i+1)+'條分格"')+' '+(i?'下':'上')+' × '+k+' '+button('＋','factor',i+':1','aria-label="增加第'+(i+1)+'條分格"')+'</div>';
    controls+=button('對齊了','test');
  }
  if(s.task==='numerator')controls+='<strong>'+fmtHtml((s.row?r.n+'/'+r.e:r.m+'/'+r.d)+' ＝ ？/'+r.d*factors[0])+'</strong>';
  if(s.task==='choose')controls+=choice('接起來','+')+choice('劃去','-');
  if(ready&&s.task!=='choose')controls+='<span>'+fmtHtml(session.fractionValues.join('　與　'))+'</span>';
  return svg('兩條同樣長的分數條',art,120)+controls;
}
