import {text,rect,svg,renderChoices,repeat} from './common.js';
export function factorSum(session){
  const {step:s,plan:p}=session,{n,pairs,factors}=p.relation;
  const found=pairs.filter(([d])=>session.filled('pair'+d)!=null);
  const d=s.d;
  let art=text(170,18,d?'把 '+n+' 分組，每組 '+d+' 個':'把找到的因數配對核對');
  if(d){
    const perRow=Math.max(1,Math.min(12,Math.floor(32/d)))*d;
    const size=Math.min(260/perRow,65/Math.ceil(n/perRow));
    art+=repeat(n,i=>{
      const x=i%perRow,y=Math.floor(i/perRow);
      const cx=170+(x-(perRow-1)/2)*size+Math.floor(x/d)*3-1.5*(perRow/d-1);
      return '<circle cx="'+cx+'" cy="'+(32+size*y)+'" r="'+Math.min(9,size*.4)+'" fill="'+(Math.floor(i/d)%2?'#c97024':'#087773')+'"/>';
    });
    art+=text(170,110,s.key.startsWith('rem')?'最後一組還能分滿嗎？':d+' × ？ ＝ '+n);
  }
  const top=d?134:45,cols=3;
  found.forEach(([a,b],i)=>{
    const x=13+i%cols*106,y=top+Math.floor(i/cols)*32;
    art+=rect(x,y,100,28,'#d9f2ea')+text(x+50,y+20,a+' × '+b);
  });
  const height=top+Math.ceil(found.length/cols)*32+8;
  return svg('因數配對記錄',art,height)+(s.choices?renderChoices(s.choices,p.text):'');
}
