const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const core=require('../online-homework-app/public/js/core');
const visual=require('../online-homework-app/lib/math-visual');
const {prepare}=require('../shared/rescue/guide.js');
const {supplement}=require('../online-homework-app/lib/math-supplement');
const request={subject:'math',category:'number',grade:'P4',level:'normal',topic:'倍數和因數；小數；比較大小；應用',counts:{calc:1},passage:''};
const verify=answer=>exp=>!!core.evaluate(exp)&&core.sameNumber(String(answer),core.showNumber(core.evaluate(exp),true));
test('mixed selection retains decimals, strict factor-only selection remains strict',()=>{
 const q={type:'calc',prompt:'紅帶有 4.8 米，藍帶有 3.1 米。兩者相差多少米？',expression:'4.8-3.1',answer:'1.7'};
 assert.ok(visual.suitable(q,'number',request.topic,'P4'));
 assert.equal(visual.suitable(q,'number','倍數和因數','P4'),false);
 for(const options of [{category:'algebra'},{topic:'只考三步題'},{passage:'按課文回答'},{grade:'P2'}])assert.equal(supplement({...request,...options},1).length,0);
 const ten=supplement(request,10);
 assert.equal(ten.length,10);
 assert.ok(ten.some(q=>q.prompt.includes('倍')));
 assert.ok(ten.some(q=>q.prompt.includes('相差')));
 assert.equal(new Set(ten.map(q=>q.prompt)).size,10);
 for(const q of ten){
   assert.ok(verify(q.answer)(q.expression));
   assert.ok(prepare({text:q.prompt,expression:q.expression,verify:verify(q.answer)},core));
 }
 assert.ok(!supplement({...request,avoid:ten.map(core.questionCue)},1).some(q=>ten.some(prev=>prev.prompt===q.prompt)));
});
test('resume 11/12 against model returning no usable question, preserve other 11 in teacher editor',async t=>{
 const shared=require('../shared/ai');
 t.mock.method(shared,'order',async()=>['test']);
 t.mock.method(shared,'stream',async function*(){yield {text:'{"questions":[]}'}});
 const ai=require('../online-homework-app/lib/ai');
 const counts={calc:1,choice:2,fill:2,order:1,match:1,sort:1,multi:1,tool:3};
 const fixtures=['questions','questions-extra','fresh','repair'].flatMap(f=>require('../docs/math-audit/'+f+'.json')).map(x=>x.question);
 const pending=Object.entries(counts).filter(([k])=>k!=='calc').flatMap(([k,n])=>fixtures.filter(q=>q.type===k).slice(0,n));
 assert.equal(pending.length,11);
 const source=fs.readFileSync(require.resolve('../online-homework-app/public/js/teacher.js'),'utf8');
 const code=source.slice(source.indexOf('function generateQuestions('),source.indexOf('function drawAll()'));
 const state={counts},added=[];
 const env={ai:state,askScope:()=>1,helperWork:(_,__,run)=>run(()=>{}),askBody:counts=>({...request,counts,avoid:[]}),totalAsked:()=>12,runAi:(_,body)=>ai.questions(body),core,content:{questions:[]},add:qs=>added.push(...qs),toast:()=>{},t:k=>k};
 const generate=Function(...Object.keys(env),code+';return generateQuestions;')(...Object.values(env));
 await generate({scope:1,missing:{calc:1},pending});
 assert.equal(added.length,12);
 assert.deepEqual(added.slice(0,11),pending);
 assert.equal(added[11].type,'calc');assert.ok(added[11].localSupplement);
 assert.ok(state.result.rounds.at(-1).local);
 assert.deepEqual(state.result.missing,{});
});
for(let n=1;n<=60;n++)test('factor sum '+n,()=>{
 const list=Array.from({length:n},(_,i)=>i+1).filter(i=>!(n%i));
 const answer=list.reduce((a,b)=>a+b);
 const session=prepare({text:n+' 的所有因數的總和是多少？',verify:verify(answer)},core);
 assert.deepEqual(session.plan.relation.factors,list);
 while(!session.finished){
  if(session.step.task==='build')session.state.tokens=[list.reverse().join('+')];
  assert.equal(session.attempt(session.acceptable),true);
 }
});
for(let k=2;k<=20;k++)test('joint reduction '+k,()=>{
 const text='小明的書包裏有 3 支鉛筆，小華的鉛筆數量是小明的 '+k+' 倍。如果他們兩人一起用掉了 5 支鉛筆，請問還剩下多少支鉛筆？';
 const s=prepare({text,verify:verify(3*(k+1)-5)},core);
 assert.equal(s.plan.relation.joint,true);
 assert.equal(s.plan.steps.find(x=>x.key==='other').accept,String(k*3));
 assert.equal(s.plan.steps.find(x=>x.key==='together').accept,String(k*3+3));
 assert.equal(prepare({text,verify:verify(k*3-5)},core),null);
});
