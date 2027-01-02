import {svg,line,text,rect,repeat,choice,renderChoices} from './common.js';
import {analyzeColumns} from '../plans/columns.js?v=guide23';

export function columns(session){
  const {plan:p,step:s}=session;
  const {a,b,op,dp=0}=p.relation;
  const sum=op==='+';
  const meta=analyzeColumns(a,b,op);
  const {intA,intB}=meta;
  const width=meta.width+1;
  const dx=Math.min(40,Math.floor(260/width));
  const hw=Math.min(15,Math.floor(dx*0.38));
  const x=i=>Math.round(170+(width-1)*dx/2-i*dx);

  const twoLv=!sum&&meta.hasTwoLevels;
  const yRow0=16, yRow1=twoLv?40:24;
  const yA=sum?44:(twoLv?67:52);
  const yB=sum?80:(twoLv?99:86);
  const yLine=sum?95:(twoLv?111:98);
  const yAns=sum?124:(twoLv?138:126);
  const h=sum?144:(twoLv?156:144);
  const hlTop=sum?10:(twoLv?3:6);
  const hlH=yAns+14-hlTop;

  const digits=(n,y)=>repeat(n.length,i=>text(x(i),y,n.at(-1-i)));
  const dotX=dp?(x(dp)+x(dp-1))/2:0;
  const dots=dp?text(dotX,yA,'.')+text(dotX,yB,'.')+text(dotX,yAns,'.'):'';

  const curCol=s.col!=null?s.col:-1;
  const isCheck=s.stage==='check';
  const colConfirmed=col=>isCheck||(curCol>=0&&(col<curCol||(col===curCol&&s.task==='digit')));

  let marks='';
  if(sum){
    for(const c of meta.cols){
      if(c.next&&colConfirmed(c.col)){
        const targetCol=c.col+1;
        const halo=curCol===targetCol?' style="stroke:#fff0bd"':'';
        marks+='<text class="rg-carry" x="'+x(targetCol)+'" y="'+yLine+'" dy=".35em" text-anchor="middle"'+halo+'>1</text>';
      }
    }
  }else{
    const origCrossed=Array(meta.width).fill(false);
    const stacks=Array.from({length:meta.width},()=>[]);
    for(const c of meta.cols){
      if(!c.needBorrow||!colConfirmed(c.col))continue;
      for(const m of c.mutations){
        if(m.kind==='zero'){
          origCrossed[m.col]=true;
          stacks[m.col].push({val:m.mid,crossed:true},{val:m.val,crossed:false});
        }else{
          if(stacks[m.col].length===0)origCrossed[m.col]=true;
          else stacks[m.col].at(-1).crossed=true;
          stacks[m.col].push({val:m.val,crossed:false});
        }
      }
    }
    for(let k=meta.width-1;k>=0;k--){
      const cx=x(k);
      if(origCrossed[k]){
        marks+='<line class="rg-strike" x1="'+(cx-9)+'" y1="'+(yA+2)+'" x2="'+(cx+9)+'" y2="'+(yA-16)+'" stroke="#c14424" stroke-width="2"/>';
      }
      if(stacks[k][0]){
        marks+='<text class="rg-borrow" x="'+cx+'" y="'+yRow1+'" text-anchor="middle">'+stacks[k][0].val+'</text>';
        if(stacks[k][0].crossed){
          const sw=String(stacks[k][0].val).length>1?9:7;
          marks+='<line class="rg-strike" x1="'+(cx-sw)+'" y1="'+(yRow1+2)+'" x2="'+(cx+sw)+'" y2="'+(yRow1-12)+'" stroke="#c14424" stroke-width="1.7"/>';
        }
      }
      if(stacks[k][1]){
        marks+='<text class="rg-borrow" x="'+cx+'" y="'+yRow0+'" text-anchor="middle">'+stacks[k][1].val+'</text>';
      }
    }
  }

  let writtenSvg='';
  for(let col=0;col<=meta.width;col++){
    const v=session.filled('d_'+col);
    if(v!=null&&col!==curCol)writtenSvg+=text(x(col),yAns,v);
  }

  const art=(curCol>=0?rect(x(curCol)-hw,hlTop,hw*2,hlH,'#fff0bd'):'')+
    digits(intA,yA)+digits(intB,yB)+dots+text(x(width-1),yB,sum?'+':'−')+
    line(x(width-1)-16,yLine,x(0)+18,yLine)+
    marks+writtenSvg+
    (curCol>=0?text(x(curCol),yAns,'？'):'');

  const controls=s.task==='choose'?(s.choices?renderChoices(s.choices,p.text+':'+session.index):choice('要','yes')+choice('不用','no')):'';
  return svg('直式，黃色為目前數位',art,h).replace('<svg ','<svg class="rg-digits" ')+controls;
}
