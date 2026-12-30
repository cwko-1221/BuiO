'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../online-homework-app/public/js/core');
const ai = require('../online-homework-app/lib/ai');
const generate = raw => ai.toQuestion({type:'tool',...raw},['tool'],'',false,'math');

test('every measurement mark is valid after saving and uses the same scale for marking', () => {
  for (const [tool,spec] of Object.entries(core.DIAGRAMS)) {
    for (const step of spec.steps) for (let tick=1;tick<=spec.ticks;tick++) {
      const start = tool==='ruler' ? Math.floor(tick/2) : 0;
      const q=generate({tool,step,tick,start,answer:'99999',prompt:'下圖的答案是 99999'});
      assert.equal(q.answer,String((tick-start)*step));
      assert.equal(q.prompt,spec.prompt);
      assert.deepEqual(core.clean(q),q);
      assert.equal(core.markOf(q,[q.answer]),1);
      assert.equal(core.markOf(q,['99999']),0);
      assert.equal(core.correctText(q),q.answer+' '+spec.unit);
    }
  }
});
test('the AI cannot supply a fake image or an unsupported reading', () => {
  for (const raw of [{tool:'scale',tick:41,step:25},{tool:'jug',step:30,tick:10},{tool:'angle',step:5,tick:3.5},{tool:'ruler',step:1,start:10,tick:5},{tool:'fake'}]) {
    assert.equal(generate(raw),null);
  }
  assert.equal(ai.toQuestion({type:'choice',prompt:'下圖是甚麼？',options:['甲','乙'],answer:'甲'},['choice']),null);
  assert(core.problems(core.clean({type:'tool',tool:'scale',prompt:'重量？',tick:-1,step:25})).some(p=>p.level==='stop'));
});
test('AI can also produce clock, chart, fraction and number-line tasks', () => {
  assert.equal(core.markOf(generate({tool:'clock',time:225}),['3:45']),1);
  assert.equal(core.markOf(generate({tool:'chart',bars:[{name:'梨',value:3},{name:'桃',value:6}],target:1}),['6']),1);
  assert.equal(core.markOf(generate({tool:'fraction',parts:8,tick:3}),[[1,2,4]]),1);
  assert.equal(core.markOf(generate({tool:'line',parts:8,tick:3}),[3]),1);
});

test('diagram units stay fixed while the answer key follows the selected unit', () => {
  for (const [tool,step,tick,start,unit,expected] of [
    ['scale',25,13,0,'kg','0.325'], ['jug',25,14,0,'L','0.35'],
    ['ruler',0.5,17,4,'mm','65'], ['ruler',0.5,17,4,'m','0.065']
  ]) {
    const q=generate({tool,step,tick,start,unit,answer:'23'});
    assert.equal(q.unit,unit);
    assert.equal(q.answer,expected);
    assert.equal(q.prompt,core.CONVERSIONS[tool+':'+unit].prompt);
    assert.equal(core.markOf(q,[expected]),1);
    assert.equal(core.markOf(q,[String((tick-start)*step)]),0);
    assert.deepEqual(core.clean(q),q);
    const original=core.clean({...q,unit:core.DIAGRAMS[tool].unit});
    assert.equal(original.answer,String((tick-start)*step));
  }
});

test('large units, decimal measures and mixed units have exact small-unit keys', () => {
  for (const [tool,major,minor,answer] of [
    ['kgTog',1.5,0,'1500'],['LTomL',2.003,0,'2003'],['mTocm',3,0,'300'],['cmTomm',0.7,0,'7'],
    ['kgPlusg',1,250,'1250'],['LPlusmL',3,40,'3040'],['mPluscm',2,5,'205'],['cmPlusmm',6,7,'67']
  ]) {
    const q=generate({tool,major,minor,answer:'123456'});
    assert.equal(q.answer,answer);
    assert.deepEqual(core.clean(q),q);
    assert.equal(core.markOf(q,[answer]),1);
    assert.equal(core.markOf(q,['123456']),0);
  }
  for (const [major,minor] of [[1,1000],[1,0],[1.2,20],[1,-1]]) {
    assert.equal(generate({tool:'kgPlusg',major,minor}),null);
  }
});
