import {svg,rect,text,renderChoices} from './common.js';
export function unitConvert(session){
  const {plan:p,step:s}=session, r=p.relation;
  const converted=session.filled('majorPart');
  const rateKnown=session.index>0;
  const toLarge=r.dir==='toLarge';
  const leftLabel=toLarge?r.smallVal+' '+r.smallZh:r.major+' '+r.largeZh;
  const rightLabel=toLarge?'？ '+r.largeZh:(converted!=null?converted+' '+r.smallZh:'？ '+r.smallZh);
  let art=text(170,20,'單位換算：1 '+r.largeZh+' ＝ '+(rateKnown?r.factor:'？')+' '+r.smallZh)+
    rect(20,34,130,44,'#bce6df')+text(85,61,leftLabel)+
    '<path d="M156 56H186m-7-6l7 6-7 6" fill="none" stroke="#b2461b" stroke-width="2.5"/>'+
    rect(192,34,130,44,'#ffdc97')+text(257,61,rightLabel);
  if(r.minor){
    art+=text(170,98,'另一部分是 '+r.minor+' '+r.smallZh);
  }else if(session.finished){
    art+=text(170,98,toLarge?'小單位 → 大單位：除以 '+r.factor:'大單位 → 小單位：乘以 '+r.factor);
  }
  const controls=s.task==='choose'&&s.choices?renderChoices(s.choices,p.text+':'+session.index):'';
  return svg('單位換算圖',art,110)+controls;
}
