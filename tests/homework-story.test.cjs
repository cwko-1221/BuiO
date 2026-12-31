const test=require('node:test');
const assert=require('node:assert/strict');
const lesson=require('../shared/math-lesson');
const core=require('../online-homework-app/public/js/core');
const {prepare}=require('../shared/rescue/guide.js');
const check=answer=>s=>{
  const result=core.evaluate(s);
  return !!result&&core.sameNumber(answer,core.showNumber(result,true));
};
test('story prompts ask before handwriting signs and stop before the result',()=>{
  const text='小明有45顆糖果，他給朋友12顆，又買了8顆。現在他有多少顆糖果？';
  for(const expr of ['45 - 12 + 8','']){
    const {plan}=prepare({text,expression:expr,verify:check('41')},core);
    assert.deepEqual(plan.givens.map(g=>g.quote),['45顆','給朋友12顆','又買了8顆']);
    assert.equal(plan.unknown.quote,'現在他有多少顆糖果');
    assert.deepEqual(plan.steps.filter(s=>s.task==='jump').map(s=>s.accept),['-','+']);
    assert.doesNotMatch(JSON.stringify(plan.steps),/41/);
  }
  assert.equal(lesson.story(text,'',check('99')),undefined);
  assert.equal(lesson.story(text,'45-12+8',null,false,true),undefined);
});
test('direction depends on the owner and whether we count spending or objects',()=>{
  for(const [text,key,sign] of [
    ['小明有45顆糖，朋友給他12顆。現在有多少顆糖？','57','+'],
    ['小明有45顆糖，他給朋友12顆。現在有多少顆糖？','33','-'],
    ['小明有45元，買了12元的糖果。還剩多少元？','33','-'],
    ['小明有45顆糖，又買了12顆。共有多少顆？','57','+'],
    ['24 枝筆平均分給 6 人，每人有多少枝？','4','÷'],
    ['每盒有 12 枝筆，3 盒共有多少枝？','36','×']
  ])assert.equal(prepare({text,verify:check(key)},core)?.plan.relation.expression.match(/[+×÷-]/)?.[0],sign,text);
  const steps=lesson.story('小明有45顆糖，他給弟弟8顆，又給妹妹3顆。還剩多少顆？','45-8-3');
  assert.equal(steps[2].occurrence,1);
  assert.equal(lesson.story('45 − 12 + 8','45-12+8'),undefined);
  assert.equal(lesson.story('3x + 15 = 465，求 x。','(465-15)÷3'),undefined);
});
test('checked audit stories use visible anchors, valid operators and unsolved formulas',()=>{
  const files=['questions','questions-extra','hints-edge-fixtures','units','revised','repair','fresh'];
  let count=0;
  for(const {question:q} of files.flatMap(file=>require('../docs/math-audit/'+file+'.json'))){
    if(q.tool||!['calc','choice','fill'].includes(q.type))continue;
    const answer=q.type==='choice'?core.optionText(q,q.answer).trim().match(/^(\d+(?:\.\d+)?)\s*[一-龥]*$/)?.[1]:
      q.type==='fill'?core.blanksOf(q).length===1&&core.blanksOf(q)[0].accept[0]:q.answer;
    if(!answer)continue;
    for(const text of [q.prompt,q.text?.replace(/\[.*?\]/g,' ___ ')].filter(Boolean)){
      const guided=prepare({text,verify:check(answer)},core);
      if(guided?.plan.givens.length){
        for(const g of guided.plan.givens)assert.equal(text.slice(g.start,g.start+g.quote.length),g.quote);
        assert.ok(check(answer)(guided.plan.relation.expression));count++;break;
      }
      const plan=lesson.story(text,q.expression&&check(answer)(q.expression)?q.expression:'',check(answer));
      if(!plan)continue;
      count++;
      for(const step of plan){
        if(step.quote)assert.ok(text.includes(step.quote),text);
        if(step.choose)assert.ok('+-×÷'.includes(step.choose)&&step.retry, text);
      }
      const equation=plan.findLast(s=>s.formula?.endsWith('=?')&&!s.formula.slice(0,-2).includes('?'));
      assert.ok(equation&&check(answer)(equation.formula.slice(0,-2)),text);
      break;
    }
  }
  console.log('Verified interactive stories:',count);
  assert.ok(count>=75);
});
