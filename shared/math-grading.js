// Decides whether a maths answer is right. The quiz page uses this file to mark
// each answer on the device, with no request; the server uses the same file to
// work out what it stores, so the two can never disagree about a correct answer.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BuiMathGrading = api;
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

// Every fraction box takes this many digits, so its size gives nothing away and
// working left unsimplified (such as 729/504) still fits.
const FRACTION_FIELD_DIGITS = 4;
const MAX_FRACTION_PART = 999999;

// Topics whose whole point is the form of the answer. Everything else accepts
// any equivalent fraction: 2/3 is as right as 4/6 for 1/6 + 3/6.
const EXACT_FRACTION_TAGS = new Set([
  'frac_expand', 'frac_reduce', 'convert_decimal_fraction', 'convert_percent_fraction',
]);

function isFractionQuestion(question) {
  return Boolean(question && (
    question.answerType === 'fraction'
    || question.answerType === 'mixed'
    || (question.tag && question.tag.startsWith('frac_'))
  ));
}

function isDecimalArithmeticQuestion(question) {
  return Boolean(question && [
    'add_up_to_3n', 'sub_up_to_3n', 'mix_3n_4d',
    'mul_by_powers10', 'mul_by_decimal_scales', 'mul_decimal_or_integer',
    'div_by_powers10', 'div_by_decimal_scales', 'div_decimal_general',
    'mix_decimal_or_integer_up_to_4',
    'convert_decimal_fraction', 'convert_decimal_percent', 'convert_percent_fraction',
    'linear_equation_easy_2',
  ].includes(question.tag));
}

function fractionAnswerFormat(question) {
  if (!isFractionQuestion(question)) return null;
  const type = question.answerType || 'fraction';
  const numerator = question.answerNumerator ?? question.correctAnswer;
  const denominator = question.answerDenominator ?? question.denominator;
  const maxLength = Math.max(FRACTION_FIELD_DIGITS, String(numerator).length, String(denominator).length);
  const names = type === 'mixed' ? ['whole', 'numerator', 'denominator'] : ['numerator', 'denominator'];
  return { type, fields: names.map(name => ({ name, maxLength })) };
}

function gradeAnswer(question, rawUserAnswer, rawUserDenominator, rawUserNumerator, rawUserWhole) {
  if (isFractionQuestion(question)) {
    const numerator = parseInt(rawUserNumerator ?? rawUserAnswer, 10);
    const denominator = parseInt(rawUserDenominator, 10);
    const answerType = question.answerType || 'fraction';
    const whole = answerType === 'mixed' ? parseInt(rawUserWhole, 10) : 0;
    const expectedNumerator = question.answerNumerator ?? question.correctAnswer;
    const expectedDenominator = question.answerDenominator ?? question.denominator;
    const expectedWhole = question.answerWhole || 0;
    const valid = Number.isInteger(numerator)
      && Number.isInteger(denominator)
      && denominator > 0
      && numerator >= 0
      && numerator <= MAX_FRACTION_PART
      && denominator <= MAX_FRACTION_PART
      && (answerType !== 'mixed' || numerator < denominator)
      && (answerType !== 'mixed' || (Number.isInteger(whole) && whole >= 0));
    const exactForm = answerType === 'mixed' || EXACT_FRACTION_TAGS.has(question.tag);
    const isCorrect = valid && (exactForm
      ? numerator === expectedNumerator
        && denominator === expectedDenominator
        && (answerType !== 'mixed' || whole === expectedWhole)
      : numerator * expectedDenominator === expectedNumerator * denominator);
    const userValue = valid ? whole + numerator / denominator : null;
    const correctValue = expectedWhole + expectedNumerator / expectedDenominator;
    const userDisplay = valid
      ? (answerType === 'mixed' ? `${whole} ${numerator}/${denominator}` : `${numerator}/${denominator}`)
      : '';
    const correctDisplay = answerType === 'mixed'
      ? `${expectedWhole} ${expectedNumerator}/${expectedDenominator}`
      : `${expectedNumerator}/${expectedDenominator}`;
    return {
      userAnswer: userValue,
      userAnswerDisplay: userDisplay,
      correctAnswerValue: correctValue,
      correctAnswerDisplay: correctDisplay,
      isCorrect,
    };
  }

  const rawAnswer = String(rawUserAnswer ?? '').trim();
  const decimalQuestion = isDecimalArithmeticQuestion(question);
  const validDecimal = !decimalQuestion || /^\d+(?:\.\d{1,6})?$/.test(rawAnswer);
  const userAnswer = decimalQuestion
    ? (validDecimal ? Number(rawAnswer) : null)
    : parseFloat(rawUserAnswer);
  return {
    userAnswer,
    userAnswerDisplay: userAnswer,
    correctAnswerValue: question.correctAnswer,
    correctAnswerDisplay: question.correctAnswer,
    isCorrect: validDecimal && (decimalQuestion
      ? Math.round(userAnswer * 1000000) === Math.round(question.correctAnswer * 1000000)
      : userAnswer === question.correctAnswer),
  };
}

// The answers travel with the questions so marking needs no connection. They are
// scrambled so nobody reads them by accident in the page or the network panel.
// The key travels too: this is not protection from someone determined to look.
function scramble(bytes, key) {
  let state = 2166136261;
  for (const char of String(key)) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  state = state || 1;
  return bytes.map(byte => {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
    return byte ^ (state & 255);
  });
}
function sealAnswers(answers, key) {
  const bytes = [...encodeURIComponent(JSON.stringify(answers))].map(char => char.charCodeAt(0));
  return btoa(String.fromCharCode(...scramble(bytes, key)));
}
function openAnswers(sealed, key) {
  const bytes = scramble([...atob(sealed)].map(char => char.charCodeAt(0)), key);
  return JSON.parse(decodeURIComponent(String.fromCharCode(...bytes)));
}

return { gradeAnswer, fractionAnswerFormat, sealAnswers, openAnswers };
});
