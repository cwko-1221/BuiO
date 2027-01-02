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
  ['1/'+(5+i%5)+' + 2/'+(5+i%5)+' + 1/'+(5+i%5),'4/'+(5+i%5)]][i%4],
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
 // Unknown relationships must not confirm a guessed operation.
 const org=prepareOrganizer({text:'一個奇妙的未見過問題，有 7 個和 9 個，合共有多少個？'},core,false);
 assert.equal(org.plan.kind,'organizer');
 assert.doesNotMatch(JSON.stringify(org.plan),/題目要求|放到長條|部分 1/);
 assert.equal(org.attempt('add'),false);
 assert.doesNotMatch(JSON.stringify(org.plan),/先統一|用加法|用乘法/);
 org.retry();
 assert.equal(org.attempt('goal'),true);
 assert.equal(org.attempt('known'),true);
 assert.ok(org.finished);
 assert.match(org.state.message,/列式/);
 // Equivalent-fraction circle tool (parts !== denominator): 3/4 on 8-slice circle & 2/3 on 9-slice circle
 const fCirc=prepare({text:'把圓形的 3/4 塗上顏色。',tool:'fraction',question:{type:'tool',tool:'fraction',shape:'circle',parts:8,numerator:3,denominator:4}},core);
 assert.equal(fCirc?.plan.kind,'instrument');
 assert.equal(fCirc.plan.relation.shape,'circle');
 assert.deepEqual(fCirc.plan.steps.slice(0,-1).map(s=>s.accept),['8','2','mul']);
 assert.doesNotMatch(JSON.stringify(fCirc.plan.steps),/塗 6 份|等於 6/);
 for(const a of ['8','2','mul'])assert.equal(fCirc.attempt(a),true);
 assert.ok(fCirc.finished);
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
test('no generic test-taking boilerplate on choice questions; real P1-P6 topics and unseen AI fallback',()=>{
 const fs=require('fs');
 const lesson=require('../shared/math-lesson');
 // 1. Unseen conceptual choice question must return null from prepare() and mathLesson.concept(..., false)
 const unseen='下列哪一項關於古埃及記數符號的說法正確？';
 assert.equal(prepare({text:unseen,exerciseKind:'choice',question:{type:'choice',options:['甲','乙']}},core),null);
 assert.equal(lesson.concept(unseen,'choice',false,false),null);
 // 2. Choice verification: fractions, percentages, metric/symbol units, currency, expression options
 const choiceVerify=(opt)=>exp=>{
  const v=core.evaluate(exp); if(!v)return false;
  const s=core.showNumber(v,true);
  const rawOpt=String(opt||'').trim().replace(/^(?:共|約|合共|一共|大約|[a-zA-Z□]\s*[=＝]|HK\$|\$|＄)\s*/i,'').trim();
  if(/餘|[:：]/.test(rawOpt))return false;
  const m=rawOpt.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)\s*(%|％|°C|℃|°|cm²|m²|cm³|m³|km\/h|m\/s|mm|cm|km|kg|mL|ml|L|g|m|[一-龥]*)$/i);
  if(m){if(core.sameNumber(m[1],s))return true; if(m[2]==='%'||m[2]==='％'){const d=core.evaluate(m[1]+'÷100');return !!d&&core.sameNumber(core.showNumber(d,true),s);}return false;}
  if(/^[\d\s.+−\-×÷*/()]+$/.test(rawOpt)&&/[+−\-×÷*/]/.test(rawOpt)){const ev=core.evaluate(rawOpt);return !!ev&&core.sameNumber(core.showNumber(ev,true),s);}
  return false;
 };
 assert.equal(prepare({text:'0.375 化成最簡分數是多少？',verify:choiceVerify('3/8'),exerciseKind:'choice'},core)?.plan.kind,'convert');
 assert.equal(prepare({text:'0.06 化成百分數是多少？',verify:choiceVerify('6%'),exerciseKind:'choice'},core)?.plan.kind,'convert');
 assert.equal(prepare({text:'把 3/4 化成百分數是多少？',verify:choiceVerify('75%'),exerciseKind:'choice'},core)?.plan.kind,'convert');
 assert.equal(prepare({text:'小明有 45 顆糖，給了朋友 12 顆，又買了 8 顆。下列哪一條算式可以求出現在有多少顆？',verify:choiceVerify('45 − 12 + 8'),exerciseKind:'choice'},core)?.plan.kind,'part-whole');
 assert.equal(prepare({text:'長方形房間長 6 米，闊 4 米，面積是多少？',verify:choiceVerify('24 m²'),exerciseKind:'choice'},core)?.plan.kind,'area');
 assert.equal(prepare({text:'媽媽買了 2 張戲票，每張 35 元。她付了 100 元。應找回多少元？',verify:choiceVerify('$30'),exerciseKind:'choice'},core)?.plan.kind,'part-whole');
 assert.equal(prepare({text:'小紅想買一本故事書，價錢是 12 元。她手上有 20 元紙幣，買完故事書後，她還剩下多少元？',verify:verify('8'),exerciseKind:'calc'},core)?.plan.kind,'part-whole');
 assert.equal(prepare({text:'一班有 6 張桌子，每張桌子坐 5 個學生。請問一班最多可以坐多少個學生？ 一班最多可以坐 ___ 個學生。',verify:verify('30'),exerciseKind:'fill'},core)?.plan.kind,'groups');
 // 3. All new P1-P6 choice/fill topics & bidirectional unit conversion & □/arbitrary-letter equations & fractions
 const cases=[
  ['觀察數列：3, 7, 11, 15, ___，找出規律。',null,'concept','pattern'],
  ['125° 是哪一種角？',null,'concept','angle-type'],
  ['量度鉛筆的長度，最適合用哪個單位？',null,'concept','choose-unit'],
  ['下列哪一個數是質數？',null,'concept','prime'],
  ['下列哪一個數是偶數？',null,'concept','prime'],
  ['12 和 18 的最大公因數是多少？',null,'concept','hcf-lcm'],
  ['6 和 8 的最小公倍數是多少？',null,'concept','hcf-lcm'],
  ['把 3478 四捨五入取至百位是多少？',null,'concept','rounding'],
  ['下午 3 時 45 分用 24 小時報時制表示是甚麼？',null,'concept','time-calc'],
  ['由下午 2:20 到下午 4:05 經過了多少分鐘？',null,'concept','time-calc'],
  ['下列哪一年是閏年？',null,'concept','time-calc'],
  ['公園在學校的哪個方向？',null,'concept','compass'],
  ['五角柱有多少個面？',null,'concept','solid'],
  ['下列哪一個小數最大？',null,'concept','format'],
  ['2500 克等於多少公斤？',verify('2.5'),'unit-convert',null],
  ['350 厘米等於多少米？',verify('3.5'),'unit-convert',null],
  ['3000 米等於多少公里？',verify('3'),'unit-convert',null],
  ['□ + 15 = 42',verify('27'),'balance',null],
  ['50 − □ = 18',verify('32'),'balance',null],
  ['3y − 4 = 11',verify('5'),'balance',null],
  ['1/7 + 2/7',verify('3/7'),'fractions',null],
  ['一條繩長 5/8 米，剪去 2/8 米，還剩多少米？',verify('3/8'),'fractions',null],
  ['一個蛋糕，小明吃了 2/5，還剩幾分之幾？',verify('3/5'),'fractions',null],
  ['班上有 24 名學生，男生佔 3/8，男生有多少名？',verify('9'),'concept','frac-of-whole']
 ];
 for(const [text,v,expKind,expVisual] of cases){
  const sess=prepare({text,verify:v||undefined,exerciseKind:'choice'},core);
  assert.ok(sess,'expected plan for '+text);
  assert.equal(sess.plan.kind,expKind,text);
  if(expVisual)assert.equal(sess.plan.relation.visual,expVisual,text);
  for(const st of sess.plan.steps){
   assert.ok(st.ask.length<=25,'ask too long ('+st.ask.length+'): '+st.ask);
   assert.doesNotMatch(st.ask,/做選擇題|做多選題|做填充題|排除不對/);
  }
 }
 // 4. AI hint panel sits in-flow directly below the question card without scrolling the viewport
 const css=fs.readFileSync(require('path').join(__dirname,'../shared/rescue/guide.css'),'utf8');
 assert.match(css,/\.rg-panel\{[^}]*position:relative/);
 assert.doesNotMatch(css,/padding-right:var\(--rg-width\)/);
 const guideSrc=fs.readFileSync(require('path').join(__dirname,'../shared/rescue/guide.js'),'utf8');
 assert.doesNotMatch(guideSrc,/scrollIntoView/);
 // 5. Adversarial false-positive mismatch audit (casual words like 上午/下午, 罐頭, A盒, 之間, 長度約 must NEVER trigger wrong topics!)
 const juiceSame=prepare({text:'一箱果汁有 24 盒，上午賣出全部的 1/6，下午賣出全部的 3/6，上午和下午共賣出多少盒？',verify:verify('16'),exerciseKind:'calc'},core);
 assert.equal(juiceSame?.plan.relation.visual,'frac-of-whole');
 assert.doesNotMatch(JSON.stringify(juiceSame.plan.steps),/時針|分針|鐘面/);
 const juiceDiff=prepare({text:'一箱果汁有 24 盒，上午賣出全部的 1/3，下午賣出全部的 1/4，上午和下午共賣出多少盒？',verify:verify('14'),exerciseKind:'calc'},core);
 assert.equal(juiceDiff?.plan.relation.visual,'frac-two-parts');
 // Complement fraction-of-whole (5/5 - 2/5 = 3/5 -> 30 × 3/5)
 const classBoys=prepare({text:'班上有 30 人，其中 2/5 是女生，男生有多少人？',verify:verify('18'),exerciseKind:'calc'},core);
 assert.equal(classBoys?.plan.relation.visual,'frac-complement');
 assert.deepEqual(classBoys.plan.steps.slice(0,-1).map(s=>s.accept),['sub','3/5','mul']);
 assert.doesNotMatch(JSON.stringify(classBoys.plan.steps),/18/);
 for(const st of classBoys.plan.steps)assert.ok(st.ask.length<=25,'ask too long: '+st.ask);
 for(const a of ['sub','3/5','mul'])assert.equal(classBoys.attempt(a),true);
 assert.ok(classBoys.finished);
 // Vertical stacked fractions in HTML & SVG (never raw "/" in displayed fractions, while keeping km/h untouched)
 const {fmtHtml,text:svgText}=require('../shared/rescue/boards/common.js');
 const htmlF=fmtHtml('女生佔 2/5，計算 5/5 − 2/5 和 1 3/4，速率 60 km/h');
 assert.match(htmlF,/rg-frac.*rg-fn">2<.*rg-fd">5</);
 assert.match(htmlF,/rg-mixed.*>1<.*rg-fn">3<.*rg-fd">4</);
 assert.match(htmlF,/km\/h/);
 assert.doesNotMatch(htmlF.replace(/km\/h/g,''),/\d\/\d/);
 const svgF=svgText(170,18,'擴分對照：3/4 ＝ ？/8');
 assert.match(svgF,/<line /);
 assert.match(svgF,/rg-svg-f.*>3</);
 assert.match(svgF,/rg-svg-f.*>4</);
 assert.match(svgF,/rg-svg-f.*>？</);
 assert.doesNotMatch(svgF,/>[^<]*\/[^<]*</);
 // Even without verify(), casual words must NEVER hijack into clock, 3D solid, algebra, position, or choose-unit!
 assert.equal(prepare({text:'商店上午賣出 15 個蘋果，下午賣出 20 個蘋果，共賣出多少個？',exerciseKind:'choice'},core),null);
 assert.equal(prepare({text:'超市有 24 個罐頭，賣出 8 個，還剩多少個？',exerciseKind:'choice'},core),null);
 assert.equal(prepare({text:'A 盒有 12 顆糖，B 盒有 15 顆糖，共有多少顆？',exerciseKind:'choice'},core),null);
 assert.equal(prepare({text:'配對等值分數。',exerciseKind:'match'},core),null);
 assert.equal(prepare({text:'一條繩長度約 12 米，剪去 3 米，還剩多少米？',verify:verify('9'),exerciseKind:'calc'},core)?.plan.kind,'part-whole');
 assert.equal(prepare({text:'一塊長方形木板長 1.5 米，闊 0.8 米，面積是多少平方米？',verify:verify('1.2'),exerciseKind:'calc'},core)?.plan.kind,'area');
 assert.equal(prepare({text:'50 和 60 之間有多少個偶數？',exerciseKind:'choice'},core)?.plan.relation.visual,'prime');
 // 6. Live handwriting pencil animation, incremental diffing (no erase/rewrite), replay button, exercise-paper lines, and docked AI fallback
 const animSrc=fs.readFileSync(require('path').join(__dirname,'../shared/rescue/animate.js'),'utf8');
 assert.match(animSrc,/rg-pencil/);
 assert.match(animSrc,/snapshotSvg/);
 assert.match(animSrc,/prefers-reduced-motion:\s*reduce/);
 assert.match(guideSrc,/animateStep/);
 assert.match(guideSrc,/snapshotSvg/);
 assert.match(guideSrc,/button\('重播','replay'\)/);
 assert.match(css,/repeating-linear-gradient/);
 const rescueSrc=fs.readFileSync(require('path').join(__dirname,'../shared/rescue.js'),'utf8');
 const rescueCss=fs.readFileSync(require('path').join(__dirname,'../shared/rescue.css'),'utf8');
 assert.match(rescueSrc,/function dockPanel/);
 assert.match(rescueSrc,/function plainText/);
 assert.match(rescueSrc,/fmtFracHtml/);
 assert.doesNotMatch(rescueSrc,/window\.scrollBy/);
 assert.match(rescueCss,/#rescue-note\s*\{[^}]*position:relative/);
 assert.match(rescueCss,/#rescue-note\s+\.rg-frac/);
 assert.match(animSrc,/visibility\s*=\s*'hidden'/);
 // 7. Fraction shading tool parses question.answer even when text omits raw fraction, and grades accurately via core.partsRight
 const eqCircleQ={type:'tool',tool:'fraction',shape:'circle',parts:8,answer:'3/4'};
 const eqCircleSess=prepare({text:'把圓形塗上指定分數。',tool:'fraction',question:eqCircleQ},core);
 assert.equal(eqCircleSess?.plan.relation.num,3);
 assert.equal(eqCircleSess?.plan.relation.den,4);
 assert.deepEqual(core.partsRight(eqCircleQ,[0,1,2,3,4,5]),[true]);
 assert.deepEqual(core.partsRight(eqCircleQ,[0,1,2]),[false]);
});

test('vertical carry sits on the rule, subtraction crosses out and writes borrowed values above, and multi-operand uses step-by-step verticals instead of trees',async()=>{
 const fs=require('fs');
 const {columns:columnsBoard}=await import('../shared/rescue/boards/columns.js?v=guide23');
 const {opsTree:opsTreeBoard}=await import('../shared/rescue/boards/ops-tree.js?v=guide23');

 // 1. Vertical addition carry: small red digit on the horizontal line (no floating +1)
 const addS=start('274 + 719',993);
 assert.equal(addS.plan.kind,'columns');
 assert.doesNotMatch(columnsBoard(addS),/rg-carry/);
 assert.equal(addS.attempt('yes'),true);
 const addStep2=columnsBoard(addS);
 assert.match(addStep2,/class="rg-carry"[^>]*y="95"[^>]*>1</);
 assert.doesNotMatch(addStep2,/>\+1</);
 assert.equal(addS.attempt('3'),true);
 assert.match(columnsBoard(addS),/class="rg-carry"[^>]*>1</);

 // 2. Vertical subtraction borrow (237 - 118): crosses out 7 -> 17 and 3 -> 2 (no +10 or -1)
 const subS=start('237 - 118',119);
 assert.equal(subS.plan.kind,'columns');
 assert.doesNotMatch(columnsBoard(subS),/rg-strike|rg-borrow/);
 assert.equal(subS.attempt('yes'),true);
 const subStep2=columnsBoard(subS);
 assert.equal((subStep2.match(/rg-strike/g)||[]).length,2);
 assert.deepEqual([...subStep2.matchAll(/rg-borrow[^>]*>([^<]+)</g)].map(m=>m[1]),['2','17']);
 assert.doesNotMatch(subStep2,/>\+10<|>−1</);
 assert.equal(subS.attempt('9'),true);
 assert.equal(subS.acceptable,'no'); // tens: 2 >= 1, no borrow needed!
 assert.equal(subS.attempt('no'),true);
 assert.equal(subS.attempt('1'),true);
 assert.equal(subS.attempt('1'),true);
 assert.ok(subS.finished);

 // 3. Consecutive borrow (237 - 158) and borrow across zero (502 - 167, 1002 - 67)
 const conS=start('237 - 158',79);
 assert.equal(conS.attempt('yes'),true);
 assert.equal(conS.attempt('9'),true);
 assert.equal(conS.acceptable,'yes'); // tens: 2 < 5, needs second borrow!
 assert.equal(conS.attempt('yes'),true);
 const conStep4=columnsBoard(conS);
 assert.equal((conStep4.match(/rg-strike/g)||[]).length,4);
 assert.deepEqual([...conStep4.matchAll(/rg-borrow[^>]*>([^<]+)</g)].map(m=>m[1]),['1','2','12','17']);

 const zeroS=start('502 - 167',335);
 assert.equal(zeroS.attempt('yes'),true);
 const zeroStep2=columnsBoard(zeroS);
 assert.deepEqual([...zeroStep2.matchAll(/rg-borrow[^>]*>([^<]+)</g)].map(m=>m[1]),['4','10','9','12']);
 assert.equal(zeroS.attempt('5'),true);
 assert.equal(zeroS.acceptable,'no'); // tens already became 9 >= 6!
 assert.equal(zeroS.attempt('no'),true);
 assert.equal(zeroS.attempt('3'),true);
 assert.equal(zeroS.attempt('3'),true);
 assert.ok(zeroS.finished);

 // 4. Multi-operand +, -, ×, ÷: no tree diagram, uses step-by-step vertical boards
 for(const [expr,ans] of [
  ['36 + 27 + 32',95],
  ['535 + 189 - 258',466],
  ['7 × 8 × 8',448],
  ['17.6 - 18.6 ÷ 6',14.5],
  ['5 × (9 + 13)',110],
  ['(4 + 15) × (11 - 5)',114]
 ]){
  const sess=start(expr,ans);
  assert.equal(sess?.plan.kind,'ops-tree',expr);
  let sawVertical=false;
  while(!sess.finished){
   const html=opsTreeBoard(sess);
   assert.doesNotMatch(html,/rg-tree-node|算式樹/,expr);
   if(sess.step.subKind)sawVertical=true;
   assert.equal(sess.attempt(sess.acceptable),true,expr+' step '+sess.index);
  }
  const finalHtml=opsTreeBoard(sess);
  assert.doesNotMatch(finalHtml,/rg-tree-node|算式樹/,expr);
  assert.ok(sawVertical,expr+' should use vertical board steps');
 }

 // 5. Verify 535 + 189 - 258 has carry on line in Stage 1 AND cross-out borrow in Stage 2
 const mixS=start('535 + 189 - 258',466);
 assert.equal(mixS.step.subKind,'columns');
 assert.equal(mixS.attempt('yes'),true);
 assert.match(opsTreeBoard(mixS),/class="rg-carry"[^>]*>1</);
 for(const v of ['4','yes','2','no','7'])assert.equal(mixS.attempt(v),true);
 assert.equal(mixS.step.subKind,'columns');
 assert.equal(mixS.attempt('yes'),true);
 assert.deepEqual([...opsTreeBoard(mixS).matchAll(/rg-borrow[^>]*>([^<]+)</g)].map(m=>m[1]),['1','14']);

 // 6. Verify 7 × 8 × 8 goes straight to vertical 7×8 then vertical 56×8 with carry 4 on the line
 const mul3S=start('7 × 8 × 8',448);
 assert.equal(mul3S.step.subKind,'compact');
 assert.equal(mul3S.attempt('56'),true);
 assert.equal(mul3S.step.subKind,'multiply');
 assert.equal(mul3S.attempt('48'),true);
 assert.ok(mul3S.finished);
 assert.match(opsTreeBoard(mul3S),/class="rg-carry"[^>]*>4</);

 // 7. Both math-app and online-homework load the updated guide23 bundle
 for(const rel of ['../math-app/public/quiz.html','../online-homework-app/public/index.html']){
  const html=fs.readFileSync(require('path').join(__dirname,rel),'utf8');
  assert.match(html,/guide\.css\?v=guide23/);
  assert.match(html,/guide\.js\?v=guide23/);
 }
});
