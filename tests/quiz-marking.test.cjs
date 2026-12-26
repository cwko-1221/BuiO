'use strict';

// Answers are marked on the device and each finished set is handed in on its
// own: late, twice, after newer sets, or by the wrong person.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-marking-'));
const file = path.join(folder, 'db.json');
Object.assign(process.env, { BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', NODE_ENV: 'test', SESSION_SECRET: 'fixture-only' });
fs.writeFileSync(file, JSON.stringify({
  users: ['A', 'B'].map(id => ({ studentid: id, name: id, role: 'student', classname: 'P6A', passwordhash: 'x' })),
  studentStats: [], questionLogs: [], _logId: 0 }));

const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const marking = require('../shared/math-grading');
const tickets = require('../math-app/engine/quiz-ticket');
const { generateQuestion, ALL_TAGS } = require('../math-app/engine/questionGenerator');
const store = require('../db/jsonStore');

const DAY = 86400000;
let user = 'A', base, server;
const session = {};
test.before(async () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.session = Object.assign(session, { studentId: user, role: 'student' }); next(); });
  app.use('/api/quiz', require('../math-app/routes/quiz'));
  await new Promise(resolve => { server = app.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}/api/quiz`;
});
test.after(() => { server.close(); fs.rmSync(folder, { recursive: true, force: true }); });

const logs = id => store.load().questionLogs.filter(row => row.studentid === id);
const start = async () => (await fetch(base + '/questions?marking=device')).json();
// What the quiz page does with an answer typed by a pupil.
function mark(set, isRight = () => true) {
  return marking.openAnswers(set.answers, set.quizId).map(answer => {
    const right = isRight(answer.index);
    const graded = answer.answerNumerator !== null
      ? marking.gradeAnswer(answer, '', String(answer.answerDenominator), String(answer.answerNumerator + (right ? 0 : 1)), String(answer.answerWhole ?? ''))
      : marking.gradeAnswer(answer, String(Number((answer.correctAnswer + (right ? 0 : 1)).toFixed(6)))); // 0.719 + 1 is not exactly 1.719
    return { index: answer.index, isCorrect: graded.isCorrect, value: graded.userAnswer, userAnswer: graded.userAnswerDisplay, timeTaken: 2.4 };
  });
}
const send = (ticket, answers, key, extra = {}) => fetch(base + '/submit', { method: 'POST',
  headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key }, body: JSON.stringify({ ticket, answers, ...extra }) });

test('every topic can be marked from what is sent to the device', () => {
  for (const tag of ALL_TAGS) for (let i = 0; i < 100; i++) {
    const q = generateQuestion(tag);
    const question = { index: 1, tag, correctAnswer: q.answer, denominator: q.denominator || null, answerType: q.answerType || null,
      answerWhole: q.answerWhole ?? null, answerNumerator: q.answerNumerator ?? null, answerDenominator: q.answerDenominator ?? null };
    const sealed = marking.sealAnswers([question], 'quiz-' + i);
    assert.deepEqual(marking.openAnswers(sealed, 'quiz-' + i), [question]);
    const [marked] = mark({ answers: sealed, quizId: 'quiz-' + i });
    assert.equal(marked.isCorrect, true, tag + ' ' + q.questionText);
    assert.equal(mark({ answers: sealed, quizId: 'quiz-' + i }, () => false)[0].isCorrect, false, tag + ' ' + q.questionText);
  }
});

test('answers cannot be read straight from the reply, and the session cookie stays small', async () => {
  const set = await start();
  assert.equal(set.questions.length, 6);
  assert.doesNotMatch(JSON.stringify(set.questions), /correctAnswer|answerNumerator/);
  for (const text of [set.answers, set.ticket]) assert.doesNotMatch(Buffer.from(text, 'base64').toString('latin1'), /correct/i);
  assert.equal(session.currentQuiz, undefined);
});

test('three unsent sets are all saved later, in any order, once each', async () => {
  const before = logs('A').length;
  const sets = [await start(), await start(), await start()];
  for (const n of [2, 0, 1]) {
    const answers = mark(sets[n], index => index !== 1);
    const first = await send(sets[n].ticket, answers, sets[n].quizId);
    assert.equal(first.status, 200);
    const result = await first.json();
    assert.equal(result.summary.correctCount, 5);
    assert.deepEqual(await (await send(sets[n].ticket, answers, sets[n].quizId)).json(), result);
  }
  const saved = logs('A').slice(before);
  assert.equal(saved.length, 18);
  assert.equal(saved.filter(row => row.iscorrect).length, 15);
  assert.ok(saved.every(row => row.timespent === 2 && row.question && row.correctanswer !== undefined));
  assert.equal(store.load().studentStats.filter(row => row.studentid === 'A').reduce((sum, row) => sum + row.totalattempted, 0), saved.length + before);
});

test('a set handed in late counts for the day it was done, whatever the device clock says', async () => {
  const quiz = [{ index: 1, tag: 'add_1d', questionText: '1 + 2', correctAnswer: 3 }];
  const issued = Date.now() - 3 * DAY;
  const answers = [{ index: 1, isCorrect: true, value: 3, userAnswer: 3, timeTaken: 1 }];
  const dayOf = async (id, finishedAt) => {
    const ticket = tickets.issue({ studentId: 'A', quizId: id, questions: quiz, now: issued });
    assert.equal((await send(ticket, answers, id, { finishedAt })).status, 200);
    return Date.parse(logs('A').at(-1).timestamp);
  };
  assert.equal(await dayOf('late-set-1', issued + 60000), issued + 60000);
  assert.equal(await dayOf('late-set-2', 5), issued);
  assert.ok(Math.abs(await dayOf('late-set-3', Date.now() + 400 * DAY) - Date.now()) < 5000);
});

test('altered, incomplete or somebody else\'s sets are refused and store nothing', async () => {
  const set = await start(), answers = mark(set), before = store.load().questionLogs.length;
  const status = async (...args) => (await send(...args)).status;
  const altered = (set.ticket[40] === 'A' ? 'B' : 'A');
  assert.equal(await status(set.ticket.slice(0, 40) + altered + set.ticket.slice(41), answers, set.quizId), 400);
  assert.equal(await status(null, answers, set.quizId), 400);
  assert.equal(await status(set.ticket, answers, 'another-quiz-id'), 400);
  assert.equal(await status(set.ticket, answers.slice(1), set.quizId), 400);
  assert.equal(await status(set.ticket, [...answers.slice(1), answers[1]], set.quizId), 400);
  assert.equal(await status(set.ticket, answers.map(a => ({ ...a, isCorrect: 'yes' })), set.quizId), 400);
  assert.equal(await status(set.ticket, answers.map(a => ({ ...a, userAnswer: 'x'.repeat(51) })), set.quizId), 400);
  assert.equal(await status(set.ticket, 'nothing', set.quizId), 400);
  user = 'B';
  assert.equal(await status(set.ticket, answers, set.quizId), 403);
  user = 'A';
  assert.equal(store.load().questionLogs.length, before);
  assert.equal(await status(set.ticket, answers, set.quizId), 200);
  assert.equal(await status(set.ticket, mark(set, () => false), set.quizId), 409, 'marks cannot be changed afterwards');
  assert.equal(store.load().questionLogs.length, before + 6);
});

test('a page opened before this change can still finish its set', async () => {
  const set = await (await fetch(base + '/questions')).json();
  assert.equal(set.ticket, undefined); assert.equal(set.answers, undefined);
  assert.equal(session.currentQuiz.length, 6);
  const answers = session.currentQuiz.map(q => ({ index: q.index, userAnswer: q.answerNumerator ?? q.correctAnswer,
    userNumerator: q.answerNumerator, userDenominator: q.answerDenominator, userWhole: q.answerWhole, timeTaken: 1 }));
  const one = await fetch(base + '/grade', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ quizId: set.quizId, ...answers[0] }) });
  assert.equal((await one.json()).result.isCorrect, true);
  // A newer page handing in its own set must not disturb the older one's.
  const reply = await fetch(base + '/submit', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': set.quizId }, body: JSON.stringify({ answers }) });
  assert.equal((await reply.json()).summary.correctCount, 6);
});
