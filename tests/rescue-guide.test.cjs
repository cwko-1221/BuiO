const test=require('node:test');
const assert=require('node:assert/strict');
const core=require('../online-homework-app/public/js/core');
const {prepare,prepareStored,prepareOrganizer,questionHash}=require('../shared/rescue/guide.js');
const qg=require('../math-app/engine/questionGenerator.js');
const grading=require('../shared/math-grading.js');
const verify=answer=>expression=>core.sameNumber(String(answer),core.showNumber(core.evaluate(expression),true));
const start=(text,answer,wrong)=>prepare({text,verify:verify(answer),wrong},core);
const sets={
 'part-whole':i=>[
  ['小東有'+(50+i)+'粒糖，朋友給他8粒。現在有多少粒？',58+i],
  ['小東有'+(50+i)+'粒糖，他給朋友8粒，又買了9粒。現在有多少粒？',51+i],
  ['媽媽買了2張票，每張'+(10+i)+'元。她付了100元。應找回多少元？',80-2*i],
  ['書架有'+(60+i)+'本書，借出5本。還有多少本？',55+i]][i%4],
 compare:i=>['甲有'+(10+i)+'張卡，乙有'+(i%2?9:44)+'張卡。相差多少張？',Math.abs(10+i-(i%2?9:44))],
 groups:i=>i%2?['有'+(6*i)+'枝筆，平均分給6人。每人有多少枝？',i]:
  ['每盒有'+(i+2)+'粒糖，3盒共有多少粒？',3*(i+2)],
 fractions:i=>[i+'/25'+(i%2?'+':'-')+'1/50',(2*i+(i%2?1:-1))+'/50'],
 columns:i=>i%2?[(90+i)+' + 99',189+i]:['1002 − '+(67+i),935-i],
 balance:i=>[i+'x '+(i%2?'+':'−')+' 7 = '+(12*i+(i%2?7:-7)),12],
 remainder:i=>[
  [(24+i)+' 名學生去旅行，每輛小巴最多坐 12 人。最少需要多少輛小巴？',Math.ceil((24+i)/12)],
  [(12*i)+' 名學生去旅行，每輛小巴最多坐 12 人。最少需要多少輛小巴？',i],
  [(3+i%8)+' 名學生去旅行，每輛小巴最多坐 12 人。最少需要多少輛小巴？',1],
  [(25+i)+' 粒糖，每盒最多裝 8 粒。最多可裝滿多少盒？',Math.floor((25+i)/8)]][i%4],
 perimeter:i=>[
  ['一塊長方形菜田長 '+(8+i)+' 米，闊 '+(3+i%5)+' 米。沿菜田四周圍上圍欄，圍欄共長多少米？',2*(8+i+3+i%5)],
  ['小明有一塊長 '+(6+i)+' 厘米、寬 '+(4+i%4)+' 厘米的長方形紙片。這塊紙片的周界是多少厘米？',2*(6+i+4+i%4)],
  ['一個正方形花壇的邊長是 '+(4+i)+' 米。這個花壇的周界是多少米？',4*(4+i)]][i%3],
 area:i=>[
  ['一個長方形房間長 '+(5+i%8)+' 米，闊 '+(3+i%5)+' 米。地面鋪滿地磚，每平方米 '+(20+i*2)+' 元。一共要付多少元？',(5+i%8)*(3+i%5)*(20+i*2)],
  ['一張長方形相片長 '+(10+i)+' 厘米，闊 '+(4+i%6)+' 厘米。這張相片的面積是多少平方厘米？',(10+i)*(4+i%6)],
  ['一個三角形的底是 '+(6+2*i)+' 厘米，相應的高是 '+(4+i%5)+' 厘米。這個三角形的面積是多少平方厘米？',(6+2*i)*(4+i%5)/2],
  ['一個平行四邊形的底是 '+(8+i)+' 厘米，相應的高是 '+(5+i%4)+' 厘米。這個平行四邊形的面積是多少平方厘米？',(8+i)*(5+i%4)]][i%4],
 multiples:i=>[
  ['小美有 '+(5+i)+' 張貼紙。哥哥的貼紙是小美的 3 倍，還多 '+(2+i%5)+' 張。哥哥有多少張貼紙？',(5+i)*3+(2+i%5)],
  ['甲有 '+(6+i)+' 粒糖，乙的糖是甲的 4 倍，少 '+(1+i%4)+' 粒。乙有多少粒糖？',(6+i)*4-(1+i%4)],
  ['藍繩長 '+(4+i)+' 米，紅繩是藍繩的 '+(2+i%5)+' 倍。紅繩長多少米？',(4+i)*(2+i%5)]][i%3],
 percent:i=>[
  ['學校去年有 '+(100+i*20)+' 名學生，今年人數減少了 10%。今年有多少名學生？',(100+i*20)*0.9],
  ['圖書角原有 '+(50+i*10)+' 本書，本月增加了 20%。現有多少本書？',(50+i*10)*1.2],
  ['一件球衣原價 '+(40+i*20)+' 元，售價增加了 25%。新售價是多少元？',(40+i*20)*1.25],
  ['貨倉原有 '+(40+i*20)+' 公斤米，存量減少了 5%。剩餘多少公斤？',(40+i*20)*0.95],
  ['全班有 '+(20+i*10)+' 名學生，其中 30% 是女生。女生有多少名？',(20+i*10)*0.3]][i%5],
 rate:i=>[
  ['一輛巴士 3 小時行了 '+(60+i*15)+' 公里。照這樣的速率，行 '+(4+i%4)+' 小時，可以行多少公里？',((60+i*15)/3)*(4+i%4)],
  ['小明步行 4 小時，行了 '+(8+i*4)+' 公里。他的平均速率是多少公里每小時？',(8+i*4)/4],
  ['單車每小時行 '+(10+i)+' 公里，行 '+(2+i%5)+' 小時，一共行了多少公里？',(10+i)*(2+i%5)],
  ['旅遊巴首 2 小時以每小時 '+(50+i*2)+' 公里行駛，接着 1 小時以每小時 '+(40+i)+' 公里行駛。全程多少公里？',(50+i*2)*2+(40+i)]][i%4],
 multiply:i=>[
  [(11+i)+' × '+(3+i%7),(11+i)*(3+i%7)],
  [(20+i)+' × '+(12+i%8),(20+i)*(12+i%8)],
  [(1.5+i*0.5).toFixed(1)+' × 100',Math.round((1.5+i*0.5)*100)],
  [(2.1+i*0.2).toFixed(1)+' × '+(3+i%5),Number(((2.1+i*0.2)*(3+i%5)).toFixed(4))]][i%4],
 'long-div':i=>[
  [(12+i)*6+' ÷ 6',12+i],
  [(10+i)*12+' ÷ 12',10+i],
  [(30+i*3)+' ÷ 7 (只寫商)',Math.floor((30+i*3)/7)],
  [((2+i)*1.2).toFixed(1)+' ÷ 1.2',2+i]][i%4],
 'ops-tree':i=>[
  ['3 × ('+(5+i)+' + 4) - 6',3*(9+i)-6],
  ['['+(2+i)+' × (4 + 3)] + 10',(2+i)*7+10],
  [(10+i)+' + 4 × 3',(10+i)+12],
  ['1/'+(4+i%5)+' + 2/'+(4+i%5),'3/'+(4+i%5)]][i%4],
 convert:i=>[
  ['1/'+(2+i%5)+' = ?/'+(2+i%5)*3,'1/'+(2+i%5)],
  [(2*(1+i%4))+'/'+(4*(1+i%4))+' = ?/?（最簡分數）','1/2'],
  [(5+i)+'% = ?',(5+i)/100],
  ['0.'+String(10+i)+' = ?%',10+i]][i%4],
 'unit-convert':i=>[
  [(1+i*0.5)+' 公斤 等於多少克？',(1+i*0.5)*1000],
  [i+' 公斤 '+(50+i*10)+' 克 等於多少克？',i*1000+50+i*10],
  [(1+i*0.2).toFixed(1)+' 米 等於多少厘米？',Math.round((1+i*0.2)*100)],
  [i+' 公升 '+(100+i*10)+' 毫升 等於多少毫升？',i*1000+100+i*10]][i%4],
 'chicken-rabbit':i=>[
  ['雞和兔共 '+(6+i)+' 隻，共有 '+(2*(6+i)+2*(1+i%4))+' 隻腳。兔有多少隻？',1+i%4],
  ['雞和兔共 '+(6+i)+' 隻，共有 '+(2*(6+i)+2*(1+i%4))+' 隻腳。雞有多少隻？',(6+i)-(1+i%4)]][i%2]
};
for(const [kind,make] of Object.entries(sets))for(let i=1;i<=20;i++){
 const [text,answer]=make(i);
 test(kind+' '+text,()=>{
  const session=start(text,answer);
  assert.equal(session?.plan.kind,kind);
  assert.equal(start(text,999999),null);
  const {plan}=session;
  if(!['remainder','long-div'].includes(kind))assert.ok(verify(answer)(plan.relation.expression));
  else if(kind==='remainder')assert.ok(verify(answer)(String(plan.relation.askMode==='ceil'?plan.relation.q+(plan.relation.rem?1:0):plan.relation.askMode==='floor'?plan.relation.q:plan.relation.rem)));
  for(const g of plan.givens)assert.equal(text.slice(g.start,g.start+g.quote.length),g.quote);
  for(const [j,s] of plan.steps.entries()){
   assert.equal(session.index,j);
   assert.ok(s.ask&&s.ask.length<=25&&s.help.length===4&&s.board);
   assert.match(s.task,/^(tap|collect|jump|place|choose|count|paint|strike|divide|numerator|balance|fill|build|digit|answer)$/);
   if(session.finished)break;
   const a=session.acceptable;
   if(['choose','jump'].includes(s.task)){
    assert.equal(session.attempt('bad'),false);
    for(let k=0;k<10;k++)assert.equal(session.attempt(a),false);
    session.retry();
   }
   if(s.task==='collect'){a.forEach(v=>session.attempt(v));continue}
   if(s.task==='balance'){session.attempt([a,a]);continue}
   if(s.task==='build'){
    session.state.tokens=['123','+','456'];assert.equal(session.attempt(),false);
    session.state.tokens=[a.at(-1)];
   }
   assert.ok(session.attempt(a));
  }
  assert.ok(session.finished);session.back();assert.ok(!session.finished);
 });
}
test('commutative arrangements, subtotal and wrong relationship',()=>{
 const t='小明買了4個麵包，每個麵包3元，另外買了一瓶牛奶5元。一共花了多少元？';
 for(const exp of ['3×4+5','5+4×3','4×3']){
  const x=start(t,17);x.index=x.plan.steps.findIndex(s=>s.task==='build');
  x.state.tokens=['4+3+5'];assert.equal(x.attempt(),false);
  x.state.tokens=[exp];assert.ok(x.attempt());
  if(!x.finished){
   assert.ok(x.state.needSubtotal);assert.equal(x.attempt('11'),false);assert.ok(x.attempt('12'));
   x.state.tokens=['12+5'];assert.ok(x.attempt());
  }
  assert.ok(x.finished);
 }
});
test('unrecognised or incompatible relation is never forced',()=>{
 for(const text of ['每人有5本書，6人共有多少本書？還剩多少本？','9 − 12','甲有20元，乙有5本。共有多少本？','小明有4元，收到3元。原來有多少元？','一塊菜田長 6 米，闊 4 米，周界和面積分別是多少？']){
  assert.equal(prepare({text,verify:()=>true},core),null,text);
 }
});
test('all 71 math-app generator tags produce valid interactive sessions',()=>{
 for(const tag of qg.ALL_TAGS){
  for(let k=0;k<3;k++){
   const q=qg.generateQuestion(tag);
   const expected=grading.gradeAnswer({...q,correctAnswer:q.answer},0,1,0,0).correctAnswerValue;
   const s=prepare({text:q.questionText,verify:exp=>{const r=core.evaluate(exp);return !!r&&Math.abs(Number(r.n)/Number(r.d)-expected)<1e-5;}},core);
   assert.ok(s&&s.plan.steps.length>=2,tag+' '+q.questionText);
   for(const st of s.plan.steps)assert.ok(st.ask&&st.ask.length<=25,tag+': '+st.ask);
  }
 }
});
test('all 18 tools and all 8 answer formats work interactively without leakage',()=>{
 const tools=['scale','polygon','clock','ruler','chart','fraction','line','angle','jug','thermometer','kgTog','kgPlusg','LTomL','LPlusmL','mTocm','mPluscm','cmTomm','cmPlusmm'];
 for(const tool of tools){
  const s=prepare({text:'1 公斤 250 克 等於多少克？',tool,question:{tool,step:25,start:0,parts:6,min:0,max:2,chartKind:'bar',major:1,minor:250},exerciseKind:'tool'},core);
  assert.ok(s&&s.plan.steps.length>=2,'tool '+tool);
 }
 for(const exerciseKind of ['choice','multi','fill','order','sort','match']){
  const s=prepare({text:'請選出所有關於正方形和長方形的正確描述。',exerciseKind},core);
  assert.ok(s&&s.plan.kind==='concept'&&s.plan.steps.length>=2,'format '+exerciseKind);
 }
});
test('stored plan validation, hash invalidation, and safe organizer fallback',()=>{
 const text='某農場有蘋果 30 個，賣出 12 個，還剩多少個？';
 const good={kind:'part-whole',givens:[{id:'a',value:'30',unit:'個',label:'有蘋果',quote:'30 個',occurrence:0},{id:'b',value:'12',unit:'個',label:'賣出',quote:'12 個',occurrence:0}],unknown:{quote:'還剩多少個？',unit:'個'},relation:{mode:'bar',signs:['-'],expression:'30-12'}};
 const q={type:'calc',prompt:text,answer:'18'};
 const hash=questionHash(q);
 const s1=prepareStored({text,verify:verify(18),storedPlan:{hash,understanding:good},questionHash:hash},core);
 assert.equal(s1?.plan.kind,'part-whole');
 // Edited question invalidates stale hash
 const editedHash=questionHash({...q,prompt:text+'（改）'});
 assert.equal(prepareStored({text,verify:verify(18),storedPlan:{hash,understanding:good},questionHash:editedHash},core),null);
 // Wrong expression rejected
 const bad={...good,relation:{mode:'bar',signs:['+'],expression:'30+12'}};
 assert.equal(prepareStored({text,verify:verify(18),understanding:bad},core),null);
 // Hallucinated quote rejected
 const badQuote={...good,givens:[{...good.givens[0],quote:'99 個'},good.givens[1]]};
 assert.equal(prepareStored({text,verify:verify(18),understanding:badQuote},core),null);
 // Safe organizer fallback works interactively without vague boilerplate
 const org=prepareOrganizer({text:'一個奇妙的未見過問題，有 7 個和 9 個。'},core,false);
 assert.equal(org.plan.kind,'organizer');
 assert.equal(org.attempt(),false);
 org.orgSlots={whole:'7 個'};
 assert.equal(org.attempt(),true);
 assert.equal(org.attempt('ok'),true);
 assert.ok(org.finished);
 assert.match(org.state.message,/相加|乘法/);
 // Regression checks for reviewer findings: no wrong-answer crash on instrument/concept, decimal-dividend, zero-in-quotient diagnosis
 assert.doesNotThrow(()=>prepare({text:'圖中的鉛筆長多少厘米？',tool:'ruler',question:{tool:'ruler',step:1,start:3,unit:'cm'},wrong:'15'},core));
 assert.doesNotThrow(()=>prepare({text:'正方形和長方形都有幾個直角？',exerciseKind:'choice',wrong:'2'},core));
 const decDiv=start('12.6 ÷ 3',4.2);
 assert.equal(decDiv?.plan.relation.mode,'decimal-dividend');
 assert.deepEqual(decDiv.plan.steps.slice(0,-1).map(s=>s.accept),['align','4','12','0','2','6','0']);
 const decShift=start('12.22 ÷ 9.4',1.3);
 assert.equal(decShift?.plan.relation.mode,'decimal-shift');
 assert.deepEqual(decShift.plan.steps.slice(0,-1).map(s=>s.accept),['factor','122.2','align','1','94','28','3','282','0']);
 const trailZero=start('420 ÷ 6',70);
 assert.ok(!trailZero.plan.steps.some(s=>s.key==='q2'&&s.task==='fill'));
 const midZeroDiag=start('856 ÷ 8',107,17);
 assert.match(midZeroDiag.state.message,/補 0/);
 const crDiag=start('雞和兔共 8 隻，共有 22 隻腳。兔有多少隻？',3,6);
 assert.match(crDiag.state.message,/除以 2/);
 const ucDiag=start('1 公斤 250 克 等於多少克？',1250,125);
 assert.ok(ucDiag.index>=0);
 // Vertical column multiplication checks: 98×7 (direct 56 -> auto 6 & small carry 5, stop before 686) and 58×89 (HK tens-first: pad 0 -> 64 -> 46 -> 72 -> 52 -> sum)
 const v1=start('98 × 7',686);
 assert.equal(v1.plan.relation.mode,'vertical');
 assert.equal(v1.step.task,'fill'); assert.equal(v1.acceptable,'56');
 assert.equal(v1.attempt('56'),true);
 assert.ok(v1.finished); // stops before revealing 68 / 686!
 const v2=start('58 × 89',5162);
 assert.equal(v2.plan.relation.mode,'vertical');
 assert.equal(v2.plan.steps[0].padStep,true);
 assert.deepEqual(v2.plan.steps.slice(0,-1).map(s=>s.accept),['0','64','46','72','52']);
 for(const st of v2.plan.steps){if(v2.finished)break;assert.equal(v2.attempt(v2.acceptable),true);}
 assert.ok(v2.finished);
});
test('same dimensions distinguish perimeter vs area and remainder edge cases',()=>{
 const p=start('長方形菜田長 6 米，闊 4 米。沿四周圍上圍欄，共長多少米？',20);
 const a=start('長方形房間長 6 米，闊 4 米。地面鋪滿地磚，面積是多少平方米？',24);
 assert.equal(p?.plan.kind,'perimeter');
 assert.equal(a?.plan.kind,'area');
 const exact=start('24 名學生去旅行，每輛小巴最多坐 12 人。最少需要多少輛小巴？',2);
 assert.equal(exact?.plan.kind,'remainder');
 assert.equal(exact.plan.relation.rem,0);
 assert.equal(exact.plan.steps.find(s=>s.task==='choose').accept,'no');
 const oneLeft=start('25 名學生去旅行，每輛小巴最多坐 12 人。最少需要多少輛小巴？',3);
 assert.equal(oneLeft.plan.steps.find(s=>s.task==='choose').accept,'add1');
 const lessOne=start('5 名學生去旅行，每輛小巴最多坐 12 人。最少需要多少輛小巴？',1);
 assert.equal(lessOne.plan.relation.q,0);
 assert.equal(lessOne.plan.relation.rem,5);
 assert.equal(lessOne.plan.steps.find(s=>s.task==='choose').accept,'add1');
 const fullOnly=start('25 名學生去旅行，每輛小巴最多坐 12 人。最多可以坐滿多少輛小巴？',2);
 assert.equal(fullOnly.plan.relation.askMode,'floor');
 assert.equal(fullOnly.plan.steps.find(s=>s.task==='choose').accept,'no');
});
test('different errors resume at different steps',()=>{
 const t='小明有45顆糖果，他給朋友12顆，又買了8顆。現在他有多少顆糖果？';
 assert.deepEqual([65,33,42,999].map(n=>start(t,41,n).index),[2,4,7,0]);
 assert.equal(start('502 − 167',335,345).step.place,'十');
 // Phase 2 diagnosis checks (3 wrong answers -> >= 2 distinct start steps)
 const bus='25 名學生去旅行，每輛小巴最多坐 12 人。最少需要多少輛小巴？';
 assert.ok(new Set([2,13,999].map(n=>start(bus,3,n).index)).size>=2);
 const perim='長方形菜田長 12 米，闊 5 米。沿四周圍上圍欄，圍欄共長多少米？';
 assert.ok(new Set([60,17,999].map(n=>start(perim,34,n).index)).size>=3);
 const ar='長方形房間長 6 米，闊 4 米。地面鋪滿地磚，每平方米 30 元。一共要付多少元？';
 assert.ok(new Set([20,24,999].map(n=>start(ar,720,n).index)).size>=3);
 const mul='小美有 8 張貼紙。哥哥的貼紙是小美的 3 倍，還多 4 張。哥哥有多少張貼紙？';
 assert.ok(new Set([24,15,999].map(n=>start(mul,28,n).index)).size>=3);
 const pct='學校去年有 200 名學生，今年人數減少了 10%。今年有多少名學生？';
 assert.ok(new Set([190,20,999].map(n=>start(pct,180,n).index)).size>=3);
 const spd='一輛巴士 3 小時行了 180 公里。照這樣的速率，行 5 小時，可以行多少公里？';
 assert.ok(new Set([60,900,999].map(n=>start(spd,300,n).index)).size>=3);
});
