import {svg,text,line,rect,button,choice,renderChoices} from './common.js';
export function balance(session){
  const {plan:p,step:s,state:w,work}=session;
  const r=p.relation, sym=r.sym||'x';
  const left=w.left||'',right=w.right||'',move=left===right?0:(left==='+'||right==='-'?12:-12);
  const operation=k=>k?(k==='+'?' ＋ ':' − ')+r.offset:'';
  let lhs='', rhs='';
  if(r.mode==='sub-unknown'){
    lhs=r.minuend+' − '+sym;
    rhs=String(r.right);
  }else if(r.mode==='div'){
    const adjusted=s.task!=='balance'&&r.offset;
    const filled=session.filled('afterOffset');
    lhs=r.offset&&!adjusted?sym+' ÷ '+r.divisor+operation(r.op)+operation(left):sym+' ÷ '+r.divisor;
    rhs=r.offset?(adjusted?(filled||r.right+operation(r.undo)):r.right+operation(right)):String(r.right);
  }else if(r.mode==='combine'){
    const comb=session.filled('combined');
    lhs=comb?comb+sym:r.k1+sym+' '+(r.op==='+'?'＋':'−')+' '+r.k2+sym;
    rhs=String(r.right);
  }else if(r.mode==='grouped'){
    const afterDiv=session.filled('afterDiv');
    if(s.task==='choose'){
      lhs=r.outer+'('+sym+' '+(r.op==='+'?'＋':'−')+' '+r.offset+')';
      rhs=String(r.right);
    }else if(afterDiv==null){
      lhs=sym+' '+(r.op==='+'?'＋':'−')+' '+r.offset;
      rhs=r.right+' ÷ '+r.outer;
    }else if(s.task==='balance'){
      lhs=sym+operation(r.op)+operation(left);
      rhs=afterDiv+operation(right);
    }else{
      lhs=sym;
      rhs=afterDiv+operation(r.undo);
    }
  }else{
    const base=(r.factor===1?'':r.factor)+sym;
    const adjusted=s.task!=='balance'&&r.offset;
    const filled=session.filled('afterOffset')??work[p.steps.findIndex(t=>t.task==='fill')]?.result;
    lhs=adjusted?base:base+operation(r.op)+operation(left);
    rhs=adjusted?(filled||r.right+operation(r.undo)):r.right+operation(right);
  }
  const art=line(170,75,170,105)+line(134,105,206,105)+line(74,75+move,266,75-move)+
    rect(3,24+move,150,48)+rect(187,24-move,150,48,'#ffe6ae')+text(78,55+move,lhs)+text(262,55-move,rhs);
  let controls='';
  if(s.task==='balance'){
    for(const side of ['left','right'])controls+='<div>'+button((side==='left'?'左':'右')+'＋'+r.offset,side,'+')+button((side==='left'?'左':'右')+'−'+r.offset,side,'-')+'</div>';
    controls+=button('核對天平','test');
  }
  if(s.task==='choose')controls=s.choices?renderChoices(s.choices,p.text+':'+session.index):choice('同乘 '+r.factor,'multiply')+choice('同除 '+r.factor,'divide');
  return svg('天平兩邊的算式',art)+controls;
}
