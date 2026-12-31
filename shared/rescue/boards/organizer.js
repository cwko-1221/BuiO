import {svg,rect,text,button,renderChoices} from './common.js';
export function organizer(session){
  const {plan:p,step:s,state:w}=session, r=p.relation;
  const slots=session.orgSlots||{};
  const whole=slots.whole||'全部總數（長條）';
  const left=slots.left||'第一個數量';
  const right=slots.right||'第二個數量';
  let art=text(170,18,r.waiting?'正在分析題意，你可以先把數字分類…':'把題目的數字按「全部」與「各段」排好')+
    rect(16,28,308,34,'#eef7ec')+text(170,50,whole)+
    rect(16,68,150,34,'#bce6df')+text(91,90,left)+
    rect(174,68,150,34,'#ffdc97')+text(249,90,right);
  let controls='';
  if(s.task==='choose'&&s.choices){
    controls=renderChoices(s.choices,p.text+':'+session.index);
  }
  if(s.task==='organize'){
    const chips=r.chips||[];
    controls+=chips.map(c=>button(c,'card',c,'aria-pressed="'+(w.card===c)+'"')).join('');
    controls+=button('放上全部','org','whole','class="rg-drop"')+
      button('放進左段','org','left','class="rg-drop"')+
      button('放進右段','org','right','class="rg-drop"')+
      button('排好了','test','','class="rg-main"');
  }
  return svg('題目數量整理圖',art,110)+controls;
}
