import {read,task,build,check} from './common.js';
export default function perimeter(p){
  const r=p.relation, get=id=>p.givens.find(g=>g.id===id);
  const L=get(r.length), W=get(r.width||r.length);
  const a=L.value, b=W.value, steps=read(p);
  steps.push({...task('geometry','choose','圍欄或周界是指圖形的哪裏？','edge','想像繞着外邊走一圈。','例如花壇四周的圍欄在邊線上。','周界是圖形外圍全部邊的總長。',{in:'那是裏面（面積）。題目問的是四周的邊！'}),
    region:true,choices:[['edge','四周的邊線'],['in','圖形的裏面']]});
  if(r.shape==='square'){
    steps.push({...task('geometry','choose','正方形另外三條邊與已知邊的長短關係是？','same','想想正方形四條邊的特點。','邊長 5 米的正方形，四條邊都是 5 米。','正方形四條邊完全等長。',{two:'長方形才只有對邊相等，正方形四條邊都一樣長！',diff:'正方形四條邊都一樣長，全部都是 '+a+L.unit+'！'}),
      choices:[['same','每條邊都是 '+a+' '+L.unit],['two','只有對面一條是 '+a+' '+L.unit],['diff','其餘邊長無法確定']]});
    const forms=[a+'×4','4×'+a,a+'+'+a+'+'+a+'+'+a];
    steps.push(build('geometry',[a,'4','+','×'],forms,'四條邊一樣長，全部加起來或用乘法。','例如邊長 5 米，寫 5×4 或 5+5+5+5。',{[a+'×'+a]:'邊長乘邊長是面積，周界要計四條邊！',[a+'+4']:'有 4 條邊，不是加 4。'}));
  }else{
    steps.push(
      {...task('geometry','place','長方形對邊一樣長。把下方邊的長度放上去。',r.length,'看看對面（上方）的邊有多長。','上方長 8 米，下方也是 8 米。','長方形的兩條長一樣長。',{[r.width]:'這是闊。看看上方那條長邊有多長？'}),side:'bottom'},
      {...task('geometry','place','把右方邊的長度放上去。',r.width,'看看對面（左方）的邊有多長。','左方闊 5 米，右方也是 5 米。','長方形的兩條闊一樣長。',{[r.length]:'這是長。看看左方那條闊邊有多長？'}),side:'right'}
    );
    const forms=[
      '('+a+'+'+b+')×2','('+b+'+'+a+')×2','2×('+a+'+'+b+')','2×('+b+'+'+a+')',
      a+'×2+'+b+'×2',b+'×2+'+a+'×2','2×'+a+'+2×'+b,'2×'+b+'+2×'+a,
      a+'+'+b+'+'+a+'+'+b,b+'+'+a+'+'+b+'+'+a,a+'+'+a+'+'+b+'+'+b,b+'+'+b+'+'+a+'+'+a,a+'+'+b+'+'+b+'+'+a,b+'+'+a+'+'+a+'+'+b
    ];
    const mistakes={
      [a+'×'+b]:'長乘闊是求面積，我們要找四周的長度。',
      [b+'×'+a]:'長乘闊是求面積，我們要找四周的長度。',
      [a+'+'+b]:'你只走了兩條邊，回到起點了嗎？',
      [b+'+'+a]:'你只走了兩條邊，回到起點了嗎？',
      [a+'+'+b+'×2']:'這樣會先算乘。兩條長和兩條闊都要乘 2！',
      [b+'+'+a+'×2']:'這樣會先算乘。兩條長和兩條闊都要乘 2！'
    };
    steps.push(build('geometry',[a,b,'2','+','×','(',')'],forms,'沿四條邊走一圈，每條邊都要算進去。','例如長 8 闊 5，寫 (8+5)×2 或 8+5+8+5。',mistakes));
  }
  steps.push(check('geometry','自己算一算，再數一次有沒有四條邊。'));
  return steps;
}
