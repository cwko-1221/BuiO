'use strict';

// Each practice set carries its own sealed record: who it was made for, and its
// questions. It comes back with the results, so a set can be handed in late, or
// after newer sets were started, without the server remembering any of them.
// Sealed with a server-only key: a device can neither read nor alter it.
const crypto = require('node:crypto');
const config = require('../../config');
const { gradeAnswer } = require('../../shared/math-grading');

const key = () => crypto.createHash('sha256').update('math-quiz-ticket:' + config.session.secret).digest();

function issue({ studentId, quizId, questions, now = Date.now() }) {
  const record = {
    studentId, quizId, at: now,
    questions: questions.map(question => {
      const { correctAnswerValue, correctAnswerDisplay } = gradeAnswer(question);
      return { index: question.index, tag: question.tag, questionText: question.questionText,
        correctAnswer: correctAnswerValue, correctDisplay: correctAnswerDisplay };
    }),
  };
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(record), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64url');
}

function open(ticket) {
  if (typeof ticket !== 'string' || ticket.length > 20000) return null;
  try {
    const raw = Buffer.from(ticket, 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12), { authTagLength: 16 });
    decipher.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8'));
  } catch { return null; }
}

module.exports = { issue, open };
