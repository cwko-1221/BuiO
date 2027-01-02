import {svg,text,line,rect,button,choice,renderChoices} from './common.js';
export function balance(session){
  const {plan:p,step:s,state:w,work}=session;
  const r=p.relation, sym=r.sym||'x';
  const left=w.left||'',right=w.right||'',move=left===right?0:(left==='+'||right==='-'?12:-12);
  if(s.key==='storyPart')return svg('已知量',rect(20,30,135,50)+rect(185,30,135,50,'#ffe6ae')+text(87,62,r.pair[0]+(r.story==='spend'?' 件':' 本'))+text(252,62,(r.story==='spend'?'每件 ':'借出 ')+r.pair[1]+(r.story==='spend'?' 元':' 本')));
  if(s.symbolic)return svg('建立方程',rect(12,14,316,35)+text(170,36,({perimeter:'兩條長和兩條闊',spend:'原有金額扣除花費',stock:'餘下和新進的書',share:'分出的數量和餘下的數量',multiple:'比較一份和幾份'})[r.story])+text(170,85,'？ ＝ '+r.right));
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
    const filled=session.filled('afterOffset')??work[p.steps.findIndex(t=>t.task==='fill'&&t.key!=='storyPart')]?.result;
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
