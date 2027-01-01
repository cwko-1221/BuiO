const test=require('node:test');
const assert=require('node:assert/strict');
const core=require('../online-homework-app/public/js/core');
const {prepare,prepareStored,questionHash}=require('../shared/rescue/guide.js');
const {scheduleHomeworkPrep}=require('../online-homework-app/lib/rescue-prep');
const repo=require('../online-homework-app/repository');
const rules=require('../ai-chat-app/rules');
const usage=require('../ai-chat-app/repository');
const school=require('../ai-chat-app/school-data');
const workers=require('../shared/workers-ai');
const config=require('../config');
const store=require('../db/jsonStore');
const text='蘋果標記 30 個，移走 12 個，尚存多少個？';
const q={id:'q1',type:'calc',prompt:text,answer:'18'};
const verify=e=>core.sameNumber('18',core.showNumber(core.evaluate(e),true));
const good={kind:'part-whole',givens:[{id:'a',value:'30',quote:'30 個',unit:'個'},{id:'b',value:'12',quote:'12 個',unit:'個'}],unknown:{quote:'尚存多少個？',unit:'個'},relation:{mode:'bar',signs:['-'],expression:'30-12'}};
const live=understanding=>prepareStored({text,verify,understanding},core);
test('validated remote plan, malformed replies, and version integrity',()=>{
 assert.equal(prepare({text,verify},core),null);
 assert.equal(live(good).plan.kind,'part-whole');
 for(const kind of ['groups','area','balance','part-whole','compare','perimeter','fractions','percent','rate','remainder','multiples']){
   assert.equal(live({kind,givens:[],relation:{expression:'30-12'}}),null);
 }
 for(const [key,value] of Object.entries({unit:'盒',quote:'0 個',occurrence:-1,id:'b',value:'3'}))
   assert.equal(live({...good,givens:[{...good.givens[0],[key]:value},good.givens[1]]}),null);
 for(const relation of [{...good.relation,expression:'18'},{...good.relation,signs:['+']},{expression:'30-12'}])assert.equal(live({...good,relation}),null);
 assert.equal(live({...good,unknown:{}}),null);
 assert.equal(prepareStored({storedPlan:{understanding:good},text,verify},core),null);
 for(const prop of ['prompt','parts','chartKind','tick','step','shape','answer','unit','options'])assert.notEqual(questionHash(q),questionHash({...q,[prop]:'changed'}));
});
for(const status of ['draft','published'])test('teacher preparation '+status+' consent, redaction, quota, persistence and invalidation',async t=>{
 const id='00000000-0000-0000-0000-000000000031';
 const homework={id,status,revision:3,ownerId:'T1',content:{subject:'math',title:'mock',questions:[{...q}]}};
 const db={onlineHomeworks:[homework]};
 const mode=config.db.mode;config.db.mode='json';t.after(()=>{config.db.mode=mode});
 t.mock.method(store,'load',()=>db);t.mock.method(store,'save',()=>{});
 let sent=[],spent=0,words=[],response=good;
 t.mock.method(rules,'get',async()=>({...rules.clean({}),daily:2,words,updatedAt:'2027'}));
 t.mock.method(usage,'answersToday',async()=>spent);
 t.mock.method(usage,'countAnswer',async()=>spent++);
 t.mock.method(school,'everybody',async()=>[{id:'S000001',name:'陳大文',key:'test'}]);
 t.mock.method(workers,'configured',()=>true);
 t.mock.method(workers,'stream',async function*(model,body){sent.push(body.messages.at(-1).content);yield {text:JSON.stringify(response)}});
 await scheduleHomeworkPrep(homework);
 await scheduleHomeworkPrep(homework,false);
 words=['蘋果'];await scheduleHomeworkPrep(homework,true);words=[];
 spent=2;await scheduleHomeworkPrep(homework,true);spent=0;
 assert.equal(sent.length,0);
 await scheduleHomeworkPrep(homework,true);
 assert.equal(sent.length,1);
 assert.equal(homework.revision,3);
 const saved=homework.content.questions[0].rescuePlan;
 assert.ok(saved);
 assert.equal(prepareStored({text,verify,storedPlan:saved,questionHash:questionHash(q)},core)?.plan.kind,'part-whole');
 await scheduleHomeworkPrep(homework,true);assert.equal(sent.length,1);
 assert.equal(await repo.cacheRescuePlans({...homework,revision:2},new Map([['q1',{}]])),false);
 if(status==='draft'){
  const same=await repo.saveContent(id,'T1',{...homework.content,questions:[{...q,rescuePlan:{malicious:true}}]},3);
  assert.deepEqual(same.content.questions[0].rescuePlan,saved);
  const changed=await repo.saveContent(id,'T1',{...same.content,questions:[{...q,prompt:'陳大文'+text}]},4);
  assert.equal(changed.content.questions[0].rescuePlan,undefined);
  response=null;await scheduleHomeworkPrep(changed,true);
  assert.equal(sent.length,2);
  assert.doesNotMatch(sent.at(-1),/陳大文/);
 }
});
test('student view regression cases retain their own relationships',()=>{
 const rows=require('../docs/math-audit/repair.json');
 for(const [id,visual] of [['fix-P3-shapes-14-4','triangleSides'],['fix-P5-shapes-32-1','centre']]){
  const q=rows.find(x=>x.id===id).question;
  assert.equal(prepare({text:q.prompt+' '+(q.text||'').replace(/\[[^\]]+\]/g,'___'),exerciseKind:q.type},core).plan.relation.visual,visual);
 }
 assert.equal(prepare({text:'把圓形塗上指定分數。',tool:'fraction',question:{parts:8}},core).plan.relation.missing,true);
});
