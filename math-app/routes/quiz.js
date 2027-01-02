'use strict';

const express = require('express');
const router = express.Router();

const logs = require('../repositories/logs.repo');
const stats = require('../repositories/stats.repo');
const receipts = require('../../shared/operation-receipts');
const crypto = require('node:crypto');
const { generateAdaptiveQuiz, DEFAULT_QUIZ_SIZE } = require('../engine/adaptiveEngine');
const { generateQuestion, TAG_INFO } = require('../engine/questionGenerator');
const { tagsForClass } = require('../engine/classTags');
const { scopeForStudent } = require('../engine/studentScope');
const { requireAuth, requireTeacher } = require('../middleware/auth');

// For pages opened before marking moved to the device, the live quiz, answers
// included, is kept in the signed cookie session.
// Browsers silently drop cookies over ~4 KB, which looks to the student like a
// sudden sign-out. At 10 questions the worst topic still leaves ~700 bytes of
// headroom; tests/quiz-session-size.test.cjs guards this against longer text.
const MAX_QUIZ_SIZE = 10;

// A "random" (adaptive) practice session is 6 questions; if the student's
// today log count is >= this, they've finished at least one random session
// today and the tag-picker / dashboard are unlocked.
const DAILY_RANDOM_THRESHOLD = DEFAULT_QUIZ_SIZE;

const { gradeAnswer, fractionAnswerFormat, sealAnswers } = require('../../shared/math-grading');
const { gradeQuizAnswer } = require('../engine/quiz-grading');
const tickets = require('../engine/quiz-ticket');

async function studentGradeTags(studentId) {
  const scope = await scopeForStudent(studentId);
  return { classname: scope.classname || null, tags: scope.tags };
}

async function todayRandomDone(studentId, tags) {
  const t = await logs.todayOverview(studentId, tags);
  const n = Number(t.todayquestions) || 0;
  return { done: n >= DAILY_RANDOM_THRESHOLD, todayCount: n, need: DAILY_RANDOM_THRESHOLD };
}

router.use(requireAuth);

function teacherTopicGroups() {
  const seen = new Set();
  return ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'].map(grade => {
    const topics = tagsForClass(grade)
      .filter(tag => !seen.has(tag))
      .map(tag => ({
        tag,
        name: TAG_INFO[tag]?.name || tag,
        category: TAG_INFO[tag]?.category || '',
      }));
    tagsForClass(grade).forEach(tag => seen.add(tag));
    return { grade, topics };
  });
}

function exampleAnswerDisplay(question) {
  if (question.answerType === 'mixed') {
    const whole = question.answerWhole || 0;
    const numerator = question.answerNumerator ?? 0;
    const denominator = question.answerDenominator ?? question.denominator;
    return `${whole} ${numerator}/${denominator}`;
  }
  if (question.answerType === 'fraction') {
    const numerator = question.answerNumerator ?? question.answer;
    const denominator = question.answerDenominator ?? question.denominator;
    return `${numerator}/${denominator}`;
  }
  return String(question.answer);
}

router.get('/teacher/topics', requireTeacher, (req, res) => {
  res.json({ success: true, groups: teacherTopicGroups() });
});

router.get('/teacher/topics/:tag/examples', requireTeacher, (req, res) => {
  const allowedTags = new Set(teacherTopicGroups().flatMap(group => group.topics.map(topic => topic.tag)));
  if (!allowedTags.has(req.params.tag)) {
    return res.status(404).json({ success: false, message: '找不到這個課題。' });
  }
  const examples = Array.from({ length: 5 }, () => {
    const question = generateQuestion(req.params.tag);
    return {
      questionText: question.questionText,
      answer: exampleAnswerDisplay(question),
    };
  });
  res.json({ success: true, examples });
});

// ----------------------------------------------------------------
// GET /questions  — adaptive quiz
// ----------------------------------------------------------------
// GET /today-status  — used by the math hub to unlock/lock advanced options.
router.get('/today-status', async (req, res, next) => {
  try {
    const { tags } = await studentGradeTags(req.session.studentId);
    const status = await todayRandomDone(req.session.studentId, tags);
    res.json({ success: true, ...status });
  } catch (e) { next(e); }
});

// GET /grade-tags  — hub uses this to render the tag picker.
router.get('/grade-tags', async (req, res, next) => {
  try {
    const { tags } = await studentGradeTags(req.session.studentId);
    res.json({
      success: true,
      tags: tags.map(t => ({
        tag: t,
        tagName: TAG_INFO[t]?.name || t,
        category: TAG_INFO[t]?.category || '',
      })),
    });
  } catch (e) { next(e); }
});

router.get('/questions', async (req, res, next) => {
  try {
    const rawCount = parseInt(req.query.count, 10);
    const count = Number.isFinite(rawCount) && rawCount > 0
      ? Math.min(rawCount, MAX_QUIZ_SIZE) : DEFAULT_QUIZ_SIZE;
    const studentId = req.session.studentId;
    const { classname, tags: allowedTags } = await studentGradeTags(studentId);
    const requestedTag = req.query.tag ? String(req.query.tag) : null;

    let full;
    if (requestedTag) {
      // Tag-specific practice — gated by "random must be done today".
      if (!allowedTags.includes(requestedTag)) {
        return res.status(403).json({ success: false, message: '此題型不在你的年級範圍。' });
      }
      const status = await todayRandomDone(studentId, allowedTags);
      if (!status.done) {
        return res.status(403).json({
          success: false,
          message: `請先完成今天的隨機練習（${status.todayCount}/${status.need}）。`,
          gated: true,
        });
      }
      full = Array.from({ length: count }, () => generateQuestion(requestedTag));
    } else {
      // Random / adaptive practice.
      const result = await generateAdaptiveQuiz(studentId, count, { allowedTags, classname });
      full = result.questions;
      res.locals._distribution = result.distribution;
    }

    const quiz = full.map((q, idx) => ({
      index: idx + 1,
      tag: q.tag,
      questionText: q.questionText,
      correctAnswer: q.answer,
      denominator: q.denominator || null,
      answerType: q.answerType || null,
      answerWhole: q.answerWhole ?? null,
      answerNumerator: q.answerNumerator ?? null,
      answerDenominator: q.answerDenominator ?? null,
    }));
    const quizId = crypto.randomUUID();
    // The page marks its own answers and hands the whole set in once, at the end.
    const onDevice = req.query.marking === 'device';
    if (!onDevice) {
      req.session.currentQuiz = quiz;
      req.session.currentQuizId = quizId;
    }

    res.json({
      success: true,
      mode: requestedTag ? 'tag' : 'random',
      quizId,
      ...(onDevice ? {
        ticket: tickets.issue({ studentId, quizId, questions: quiz }),
        answers: sealAnswers(quiz.map(({ questionText, ...answer }) => answer), quizId),
      } : {}),
      requestedTag,
      count: full.length,
      questions: full.map((q, idx) => ({
        index: idx + 1,
        tag: q.tag,
        category: q.category,
        tagName: q.tagName,
        questionText: q.questionText,
        symbol: q.symbol,
        answerType: q.answerType || null,
        answerFormat: fractionAnswerFormat(q),
      })),
      distribution: res.locals._distribution || null,
    });
  } catch (e) { next(e); }
});

// POST /grade — check one answer without writing to the database. Only pages
// opened before marking moved to the device still call this.
router.post('/grade', (req, res) => {
  const { status, ...data } = gradeQuizAnswer(req.session, req.body || {});
  res.status(status).json(data);
});

function quizResponse(results) {
  const correctCount = results.filter(result => result.isCorrect).length;
  const totalTime = results.reduce((sum, result) => sum + result.timeTaken, 0);
  return {
    success: true,
    message: '答案已提交',
    summary: {
      totalQuestions: results.length,
      correctCount,
      incorrectCount: results.length - correctCount,
      accuracyRate: results.length > 0 ? Math.round((correctCount / results.length) * 100) : 0,
      totalTime: Math.round(totalTime * 10) / 10,
      avgTime: results.length > 0 ? Math.round((totalTime / results.length) * 10) / 10 : 0,
    },
    results,
  };
}

const isMark = answer => typeof answer?.isCorrect === 'boolean'
  && (answer.value === null || Number.isFinite(answer.value))
  && (Number.isFinite(answer.userAnswer) || (typeof answer.userAnswer === 'string' && answer.userAnswer.length <= 50));

// A set the device has already marked. Its marks are stored as they are; the
// sealed ticket says whose set it is and what was asked, so each set stands
// alone however late it arrives. The receipt keeps a repeat from counting twice.
async function saveMarkedSet(req, res) {
  const studentId = req.session.studentId;
  const { answers, ticket, finishedAt } = req.body;
  const set = tickets.open(ticket);
  if (!set || set.quizId !== req.get('Idempotency-Key')) {
    return res.status(400).json({ success: false, message: '答案資料不完整，請重新開始這組練習。' });
  }
  if (set.studentId !== studentId) {
    return res.status(403).json({ success: false, code: 'ACCOUNT_CHANGED', message: '登入帳戶已變更，請重新載入。' });
  }
  const marks = new Map((Array.isArray(answers) ? answers : []).filter(isMark).map(answer => [answer.index, answer]));
  if (answers?.length !== set.questions.length || set.questions.some(question => !marks.has(question.index))) {
    return res.status(400).json({ success: false, message: '答案資料不完整，請重新開始這組練習。' });
  }
  const results = set.questions.map(question => {
    const mark = marks.get(question.index);
    return {
      index: question.index, questionText: question.questionText, correctAnswer: question.correctDisplay,
      userAnswer: mark.userAnswer, isCorrect: mark.isCorrect,
      timeTaken: Math.min(86400, Math.max(0, Math.round(Number(mark.timeTaken) || 0))), tag: question.tag,
    };
  });
  // Work handed in days late still counts for the day it was done. The device's
  // clock is only believed between the moment the set was made and now.
  const now = Date.now();
  const finished = new Date(Math.min(now, Math.max(set.at, Number(finishedAt) || now))).toISOString();
  const op = receipts.operation(studentId, set.quizId, 'math_submit', answers);
  const response = await receipts.run(op, async client => {
    await logs.insertMany(set.questions.map((question, i) => ({
      studentId, tag: question.tag, questionText: question.questionText, correctAnswer: question.correctAnswer,
      userAnswer: marks.get(question.index).value, isCorrect: results[i].isCorrect, timeSpent: results[i].timeTaken,
      timestamp: finished,
    })), { client });
    await stats.recordAttempts(studentId, results.map(({ tag, isCorrect }) => ({ tag, isCorrect })), { client });
    return quizResponse(results);
  });
  // Left by a page from before marking moved to the device: it only adds weight
  // to every request.
  if (req.session.currentQuiz) req.session.currentQuiz = null;
  res.json(response);
}

// ----------------------------------------------------------------
// POST /submit  — save one finished set
// ----------------------------------------------------------------
router.post('/submit', async (req, res, next) => {
  try {
    if (req.body?.ticket !== undefined) return await saveMarkedSet(req, res);
    const studentId = req.session.studentId;
    const { answers } = req.body;
    if (!Array.isArray(answers)) {
      return res.status(400).json({ success: false, message: '請提供答案陣列' });
    }
    const key = req.get('Idempotency-Key') || req.session.currentQuizId;
    const op = key ? receipts.operation(studentId, key, 'math_submit', answers) : null;
    const cached = op ? await receipts.read(op) : null;
    if (cached) {
      if (req.session.currentQuizId === key) req.session.currentQuiz = null;
      return res.json(cached);
    }
    const quiz = req.session.currentQuiz;
    if (!quiz || quiz.length === 0) {
      return res.status(400).json({ success: false, message: '沒有進行中的測驗，請先取得題目' });
    }
    if (key && req.session.currentQuizId && key !== req.session.currentQuizId) return res.status(409).json({ success: false, message: '測驗已更改，請重新載入。' });
    if (answers.length !== quiz.length) {
      return res.status(400).json({ success: false, message: '題目尚未全部作答，請完成後再提交。' });
    }
    const submittedIndices = new Set();
    for (const answer of answers) {
      const index = Number(answer?.index);
      if (!quiz.some(question => question.index === index) || submittedIndices.has(index)) {
        return res.status(400).json({ success: false, message: '答案資料不完整，請重新開始這組練習。' });
      }
      submittedIndices.add(index);
    }

    const graded = [];

    for (const ans of answers) {
      const question = quiz.find(q => q.index === Number(ans.index));
      if (!question) continue;
      const gradedAnswer = gradeAnswer(
        question,
        ans.userAnswer,
        ans.userDenominator,
        ans.userNumerator,
        ans.userWhole,
      );
      // QuestionLogs.TimeSpent is an integer column in Postgres. The client
      // measures tenths of a second, so normalize batch timings like /answer.
      const timeTaken = Math.max(0, Math.round(Number(ans.timeTaken) || 0));
      graded.push({ question, ...gradedAnswer, timeTaken });
    }

    const persist = async client => {
      await logs.insertMany(graded.map(g => ({
        studentId,
        tag: g.question.tag,
        questionText: g.question.questionText,
        correctAnswer: g.correctAnswerValue,
        userAnswer: g.userAnswer,
        isCorrect: g.isCorrect,
        timeSpent: g.timeTaken,
      })), { client });
      await stats.recordAttempts(studentId, graded.map(g => ({
        tag: g.question.tag,
        isCorrect: g.isCorrect,
      })), { client });
    };

    const results = graded.map(g => ({
      index: g.question.index,
      questionText: g.question.questionText,
      correctAnswer: g.correctAnswerDisplay,
      userAnswer: g.userAnswerDisplay,
      isCorrect: g.isCorrect,
      timeTaken: g.timeTaken,
      tag: g.question.tag,
    }));

    const response = quizResponse(results);
    if (op) await receipts.run(op, async client => { await persist(client); return response; });
    else { const { withTransaction } = require('../db/database'); await withTransaction(persist); }
    if (!key || req.session.currentQuizId === key) req.session.currentQuiz = null;
    res.json(response);
  } catch (e) { next(e); }
});

// ----------------------------------------------------------------
// POST /answer  — single-question submit
// ----------------------------------------------------------------
router.post('/answer', async (req, res, next) => {
  try {
    const studentId = req.session.studentId;
    const { index, userAnswer, userDenominator, userNumerator, userWhole, timeTaken } = req.body;

    const quiz = req.session.currentQuiz;
    if (!quiz || quiz.length === 0) {
      return res.status(400).json({ success: false, message: '沒有進行中的測驗' });
    }
    const question = quiz.find(q => q.index === index);
    if (!question) {
      return res.status(400).json({ success: false, message: `找不到第 ${index} 題` });
    }
    const gradedAnswer = gradeAnswer(question, userAnswer, userDenominator, userNumerator, userWhole);
    const ts = Math.round(parseFloat(timeTaken)) || 0;

    await logs.insert({
      studentId,
      tag: question.tag,
      questionText: question.questionText,
      correctAnswer: gradedAnswer.correctAnswerValue,
      userAnswer: gradedAnswer.userAnswer,
      isCorrect: gradedAnswer.isCorrect,
      timeSpent: ts,
    });
    await stats.recordAttempt(studentId, question.tag, gradedAnswer.isCorrect);

    req.session.currentQuiz = quiz.filter(q => q.index !== index);

    res.json({
      success: true,
      result: {
        index,
        questionText: question.questionText,
        correctAnswer: gradedAnswer.correctAnswerDisplay,
        userAnswer: gradedAnswer.userAnswerDisplay,
        isCorrect: gradedAnswer.isCorrect,
        timeTaken: ts,
        tag: question.tag,
      },
      remaining: req.session.currentQuiz.length,
    });
  } catch (e) { next(e); }
});

module.exports = router;
