'use strict';

// Maths sets for the time without a network (mobile-app/web/offline-practice.js). The questions, the marking and the
// records are those of math-app. What differs: the device never holds the answers. Each set goes out with a sealed
// record that only this server can read, and comes back with it, so the server keeps no list of sets.
const crypto = require('node:crypto');
const config = require('../config');
const receipts = require('../shared/operation-receipts');
const logs = require('../math-app/repositories/logs.repo');
const stats = require('../math-app/repositories/stats.repo');
const { gradeAnswer, fractionAnswerFormat } = require('../shared/math-grading');
const { generateAdaptiveQuiz } = require('../math-app/engine/adaptiveEngine');
const { scopeForStudent } = require('../math-app/engine/studentScope');

const SETS = 5, SIZE = 6, LONGEST = 30 * 86400000;
const key = () => crypto.createHash('sha256').update('offline-maths:' + config.session.secret).digest();

function seal(record) {
  const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(record), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64url');
}
function unseal(text) {
  if (typeof text !== 'string' || text.length > 12000) return null;
  try {
    const raw = Buffer.from(text, 'base64url'), decipher = crypto.createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12), { authTagLength: 16 });
    decipher.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8'));
  } catch { return null; }
}

/** Sets at the pupil's level, chosen as the online practice chooses them. */
async function issue(studentId, now = Date.now()) {
  const scope = await scopeForStudent(studentId);
  if (!scope.tags?.length) return [];
  const { questions } = await generateAdaptiveQuiz(studentId, SETS * SIZE, { allowedTags: scope.tags, classname: scope.classname || null });
  return Array.from({ length: SETS }, (_, n) => {
    const set = crypto.randomUUID(), part = questions.slice(n * SIZE, (n + 1) * SIZE);
    return {
      set,
      sealed: seal({ studentId, set, at: now, questions: part.map(({ tag, questionText, answer, denominator, answerType, answerWhole, answerNumerator, answerDenominator }) =>
        ({ tag, questionText, correctAnswer: answer, denominator, answerType, answerWhole, answerNumerator, answerDenominator })) }),
      questions: part.map(question => ({ text: question.questionText, form: fractionAnswerFormat({ ...question, correctAnswer: question.answer })?.type || 'number' })),
    };
  });
}

// As much as the keypad takes (web/offline-practice.js). Anything else is an answer nobody can read: wrong, but it does not sink the set.
const PART = /^(?=.{1,9}$)\d+(\.\d{1,6})?$/;
const read = (answer, name) => typeof answer?.[name] === 'string' && PART.test(answer[name]) ? answer[name] : '';

/** Marks one set and stores it as ordinary practice. The set number counts once, however often it is sent. Otherwise { refused }, with the reason. */
async function hand(studentId, { sealed, answers, finishedAt }, now = Date.now()) {
  const record = unseal(sealed);
  if (!record) return { refused: 'unreadable' }; // damaged, or sealed before SESSION_SECRET was changed
  if (record.studentId !== studentId) return { refused: 'other' };
  if (now - record.at > LONGEST) return { refused: 'late' };
  if (!Array.isArray(answers) || answers.length !== record.questions.length) return { refused: 'answers' };
  const marked = record.questions.map((question, i) => {
    const [value, whole, top, bottom] = ['value', 'whole', 'top', 'bottom'].map(name => read(answers[i], name)), seconds = answers[i]?.seconds, graded = gradeAnswer(question, value, bottom, top, whole);
    return { question, graded, seconds: Math.min(3600, Math.max(0, Math.round(Number(seconds) || 0))) };
  });
  // The device's clock is believed only between the moment the set was made and now.
  const timestamp = new Date(Math.min(now, Math.max(record.at, Number(finishedAt) || now))).toISOString();
  const shown = value => value === null || value === undefined || Number.isNaN(value) ? '' : String(value);
  try {
    return await receipts.run(receipts.operation(studentId, record.set, 'offline_maths', answers), async client => {
      await logs.insertMany(marked.map(({ question, graded, seconds }) => ({ studentId, tag: question.tag, questionText: question.questionText,
        correctAnswer: graded.correctAnswerValue, userAnswer: Number.isFinite(graded.userAnswer) ? graded.userAnswer : null, isCorrect: graded.isCorrect, timeSpent: seconds, timestamp })), { client });
      await stats.recordAttempts(studentId, marked.map(({ question, graded }) => ({ tag: question.tag, isCorrect: graded.isCorrect })), { client });
      return { set: record.set, results: marked.map(({ question, graded }) => ({ text: question.questionText, right: Boolean(graded.isCorrect), given: shown(graded.userAnswerDisplay), answer: shown(graded.correctAnswerDisplay) })) };
    });
  } catch (error) {
    if (error.statusCode === 409) return { refused: 'before' }; // the same set with other answers: the first ones stay
    throw error;
  }
}

module.exports = { SETS, SIZE, issue, hand };
