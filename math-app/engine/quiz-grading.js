'use strict';

const { gradeAnswer, fractionAnswerFormat } = require('../../shared/math-grading');

// Used by quiz pages that were already open when marking moved to the device.
// They still ask for each answer; current pages never do.
function gradeQuizAnswer(session, attempt = {}, requireQuizId = false) {
  if (!session?.studentId) return { status: 401, success: false, message: '請先登入' };
  for (const key of ['index', 'quizId', 'userAnswer', 'userNumerator', 'userDenominator', 'userWhole', 'timeTaken']) {
    const value = attempt[key];
    if (value != null && (typeof value !== 'string' && typeof value !== 'number' || typeof value === 'string' && value.length > 256 || typeof value === 'number' && !Number.isFinite(value))) {
      return { status: 400, success: false, message: '答案資料格式不正確，請重試。' };
    }
  }
  const quiz = session.currentQuiz;
  if (!quiz?.length) return { status: 400, success: false, message: '沒有進行中的測驗，請先取得題目' };
  if ((requireQuizId || attempt.quizId) && attempt.quizId !== session.currentQuizId) {
    return { status: 409, success: false, message: '測驗已更改，請重新載入。' };
  }
  const question = quiz.find(q => q.index === Number(attempt.index));
  if (!question) return { status: 400, success: false, message: '找不到這一題，請重新載入。' };
  const graded = gradeAnswer(question, attempt.userAnswer, attempt.userDenominator, attempt.userNumerator, attempt.userWhole);
  return {
    status: 200, success: true,
    result: {
      index: question.index, questionText: question.questionText,
      correctAnswer: graded.correctAnswerDisplay, userAnswer: graded.userAnswerDisplay,
      isCorrect: graded.isCorrect, timeTaken: Math.max(0, Math.round(Number(attempt.timeTaken) || 0)), tag: question.tag,
    },
  };
}

module.exports = { gradeAnswer, fractionAnswerFormat, gradeQuizAnswer };
