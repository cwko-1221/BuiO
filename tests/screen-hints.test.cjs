'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const lesson = require('../shared/math-lesson');
const { parse } = require('../ai-chat-app/screen-hints');
const { finder } = require('../ai-chat-app/rules');
const { ALL_TAGS, generateQuestion } = require('../math-app/engine/questionGenerator');

test('borrowing, carrying, brackets and fractions leave the final calculation to the pupil', () => {
  assert.equal(lesson('52 - 28').methods.column.formula, '12-8=?');
  assert.equal(lesson('17 + 25').methods.column.formula, '7+5=10+?');
  assert.equal(lesson('[(5 + 3) × 4] - 8').first.formula, '5 + 3=?');
  assert.equal(lesson('1/3 ÷ 2/5').methods.guide.formula, '2/3×4/1');
});
test('every generated topic has two local steps in either language', () => {
  for (const tag of ALL_TAGS) {
    const {questionText} = generateQuestion(tag);
    for (const en of [true,false]) {
      const {first,methods} = lesson(questionText,en);
      for (const item of [first,...Object.values(methods)]) {
        assert.ok(item.caption && item.formula, tag);
      }
    }
  }
});
test('only allow valid screen targets, quotes and bounded illustration coordinates', () => {
  const read = (row, image = false) => parse(JSON.stringify([row]), ['look here'], finder(['blocked']),image);
  const row = {target:0, hint:'Read again', quote:'here', point:[5,25], action:'submit'};
  assert.deepEqual(read(row),[{target:0,caption:'Read again',quote:'here',point:null}]);
  assert.deepEqual(read(row,true)[0].point,[5,25]);
  assert.equal(read({...row,point:[-1,0]},true)[0].point,null);
  assert.equal(read({...row,quote:'secret'})[0].quote,'');
  for (const change of [{target:3},{target:'body'},{hint:'blocked'},{hint:'<img>'},{hint:'答案是 12'}]) {
    assert.deepEqual(read({...row,...change}),[]);
  }
});

test('column animation transfers a ten, works the ones and leaves tens blank', () => {
  const steps = lesson.columns('52 − 28').steps;
  assert.deepEqual(steps.map(s=>s.marks[0]), [
    {kind:'sum',a:'52',b:'28',sign:'-'},
    {kind:'trade',from:1,left:4,right:12},
    {kind:'ones',digit:4,carry:false},
    {kind:'turn'}
  ]);
  assert.deepEqual(lesson.columns('502 - 167').steps.slice(1,3).map(s=>s.marks[0]), [
    {kind:'trade',from:2,left:4,right:10},
    {kind:'trade',from:1,left:9,right:12}
  ]);
  assert.deepEqual(lesson.columns('37 + 8').steps[1].marks[0],{kind:'ones',digit:5,carry:true});
  for (const text of ['12 - 19','5 + 8','1.3 + 2','10 - 1 + 2','1/2 + 1/3']) assert.equal(lesson.columns(text),null);
});
