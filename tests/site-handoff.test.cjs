'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { issue, redeem } = require('../shared/site-move.cjs');

test('handoff refuses oversized UTF-8 instead of claiming success without the payload', () => {
  const data = { text: '字'.repeat(360000) };
  assert.throws(() => issue({ studentId: 'A', data }), e => e.status === 413);
  assert.equal(redeem(issue({ data })).data, null);
});

test('only retired sites carry active quizzes, and tickets expire and work once', t => {
  const quiz = { currentQuizId: 'current', currentQuiz: [{ index: 1 }] };
  const args = { studentId: 'A', data: { value: 42 }, quiz };
  assert.equal(redeem(issue(args)).quiz, undefined);
  const ticket = issue({ ...args, retired: true });
  assert.deepEqual(redeem(ticket).quiz, quiz);
  assert.equal(redeem(ticket), null);
  const expired = issue(args);
  const now = Date.now();
  t.mock.method(Date, 'now', () => now + 61000);
  assert.equal(redeem(expired), null);
});

test('a confirmed device is remembered for that account only, and not for ever', t => {
  const { confirm, isConfirmed } = require('../shared/site-move.cjs');
  const device = '0b7e2a54-8f0f-4c58-9a3a-0d6c1f6f2b11';
  assert.equal(confirm('A', 'x'), false); assert.equal(confirm(null, device), false);
  assert.equal(confirm('A', device), true);
  assert.equal(isConfirmed('A', device), true); assert.equal(isConfirmed('B', device), false);
  const now = Date.now();
  t.mock.method(Date, 'now', () => now + 13 * 3600000);
  assert.equal(isConfirmed('A', device), false);
});
