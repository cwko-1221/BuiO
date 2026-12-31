import {svg,rect,text,button,renderChoices} from './common.js';
export function organizer(session){
  const {plan:p,step:s,state:w}=session, r=p.relation;
  const slots=session.orgSlots||{};
  const whole=slots.whole||'整條（全部？）';
  const left=slots.left||'部分 1？';
  const right=slots.right||'部分 2？';
  let art=text(170,18,r.waiting?'正在分析題意，你可以先用空白長條整理…':'用已知小卡和空白長條自己整理關係')+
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
    controls+=button('放上整條','org','whole','class="rg-drop"')+
      button('放進左段','org','left','class="rg-drop"')+
      button('放進右段','org','right','class="rg-drop"')+
      button('整理好了','test','','class="rg-main"');
  }
  return svg('已知與要求空白長條整理區',art,110)+controls;
}
