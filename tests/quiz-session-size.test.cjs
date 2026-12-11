'use strict';

// The live quiz is stored in the cookie session; a cookie over 4096 bytes is
// silently dropped by browsers and the student appears to be signed out.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { generateQuestion, TAG_INFO } = require('../math-app/engine/questionGenerator');

const source = fs.readFileSync(path.join(__dirname, '../math-app/routes/quiz.js'), 'utf8');
const MAX_QUIZ_SIZE = Number(/const MAX_QUIZ_SIZE = (\d+);/.exec(source)?.[1]);
const COOKIE_LIMIT = 4096;
const HEADROOM = 300; // future session fields and longer names

test('the largest allowed quiz keeps the session cookie under the browser limit', () => {
  assert.ok(MAX_QUIZ_SIZE > 0, 'MAX_QUIZ_SIZE must be a literal in math-app/routes/quiz.js');
  assert.match(source, /Math\.min\(rawCount, MAX_QUIZ_SIZE\)/, 'the route must apply the cap');
  const attributes = 'session='.length + '; path=/; expires=Thu, 10 Dec 2027 00:00:00 GMT; secure; samesite=lax; httponly'.length;
  const session = { studentId: 'S20261234', studentName: '歐陽志明慧', role: 'student', sessionPolicyVersion: 12,
    language: 'zh-HK', loginAttempt: crypto.randomUUID(), currentQuizId: crypto.randomUUID() };
  let worst = 0, worstTag = '';
  for (const tag of Object.keys(TAG_INFO)) {
    for (let trial = 0; trial < 10; trial++) {
      const currentQuiz = Array.from({ length: MAX_QUIZ_SIZE }, (_, i) => {
        const q = generateQuestion(tag);
        return { index: i + 1, tag: q.tag, questionText: q.questionText, correctAnswer: q.answer,
          denominator: q.denominator || null, answerType: q.answerType || null, answerWhole: q.answerWhole ?? null,
          answerNumerator: q.answerNumerator ?? null, answerDenominator: q.answerDenominator ?? null };
      });
      const bytes = attributes + Buffer.from(JSON.stringify({ ...session, currentQuiz })).toString('base64').length;
      if (bytes > worst) { worst = bytes; worstTag = tag; }
    }
  }
  assert.ok(worst <= COOKIE_LIMIT - HEADROOM,
    `${MAX_QUIZ_SIZE} questions of "${worstTag}" need a ${worst}-byte cookie; lower MAX_QUIZ_SIZE or move the quiz server-side`);
});
