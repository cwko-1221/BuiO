'use strict';

// Maths practice: what is asked, which answers count as right, and how much of
// a set comes from the student's own grade.
const test = require('node:test');
const assert = require('node:assert/strict');
const { generateQuestion, ALL_TAGS } = require('../math-app/engine/questionGenerator');
const { gradeAnswer, fractionAnswerFormat } = require('../math-app/engine/quiz-grading');
const { pickQuizTags } = require('../math-app/engine/adaptiveEngine');
const { tagsForClass, ownTagsForClass } = require('../math-app/engine/classTags');

const SAMPLES = 1500;
const EXACT = new Set(['frac_expand', 'frac_reduce', 'convert_decimal_fraction', 'convert_percent_fraction']);
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const places = n => (String(n).split('.')[1] || '').length;
const value = q => (q.answerType === 'fraction' || q.answerType === 'mixed'
  ? (q.answerWhole || 0) + q.answerNumerator / q.answerDenominator : q.answer);
// The session keeps the question under these names.
const stored = q => ({ ...q, correctAnswer: q.answer });
const gradeFraction = (q, n, d) => gradeAnswer(stored(q), `${n}/${d}`, String(d), String(n), String(q.answerWhole ?? '')).isCorrect;
const each = (tag, check) => { for (let i = 0; i < SAMPLES; i++) check(generateQuestion(tag)); };
const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));

// Independent evaluator: no code shared with the generator.
function evaluate(text, x) {
  const js = text.replace(/（.*?）|\(只寫商\)/g, '')
    .replace(/(\d+)\/(\d+)/g, '($1/$2)')
    .replace(/([\d.]+)%/g, '($1/100)')
    .replace(/([\d.)])\s*(?=[x(])/g, '$1*')
    .replace(/x/g, `(${x})`)
    .replace(/×/g, '*').replace(/÷/g, '/').replace(/\[/g, '(').replace(/\]/g, ')');
  assert.match(js, /^[\d\s.()+\-*/e]+$/, text);
  return Function(`return ${js}`)();
}

test('every topic has the right answer, and its own answer is marked correct', () => {
  for (const tag of ALL_TAGS) each(tag, q => {
    const text = q.questionText.replace(/（.*?）/, '');
    const answer = value(q);
    if (text.includes('x')) {
      const [left, right] = text.split('=');
      const solve = side => evaluate(side.replace(/x \/ (\d+)/, 'x ÷ $1'), answer);
      assert.ok(near(solve(left), solve(right)), `${tag}: ${q.questionText}, x = ${answer}`);
    } else if (text.includes('=')) {
      const [left, right] = text.split('=').map(part => part.trim());
      const from = /^\d+ \d+\/\d+$/.test(left) ? evaluate(left.replace(' ', '+')) : evaluate(left);
      const to = right.startsWith('?%') ? answer / 100 : answer;
      assert.ok(near(from, to), `${tag}: ${q.questionText} gives ${answer}`);
    } else {
      const expected = evaluate(text);
      assert.ok(near(text.includes('只寫商') ? Math.floor(expected) : expected, answer), `${tag}: ${q.questionText} gives ${answer}`);
    }
    const ok = q.answerType === 'fraction' || q.answerType === 'mixed'
      ? gradeFraction(q, q.answerNumerator, q.answerDenominator)
      : gradeAnswer(stored(q), String(q.answer)).isCorrect;
    assert.ok(ok, `${tag}: ${q.questionText} rejects its own answer`);
  });
});

test('a sum accepts every equivalent fraction, and still rejects wrong ones', () => {
  for (const tag of ALL_TAGS.filter(t => !EXACT.has(t))) each(tag, q => {
    if (q.answerType !== 'fraction') return;
    const { answerNumerator: n, answerDenominator: d } = q;
    const k = gcd(n, d);
    assert.ok(gradeFraction(q, n / k, d / k), `${tag}: ${q.questionText} rejects ${n / k}/${d / k}`);
    assert.ok(gradeFraction(q, n / k * 3, d / k * 3), `${tag}: ${q.questionText} rejects ${n / k * 3}/${d / k * 3}`);
    assert.ok(!gradeFraction(q, n + 1, d));
    assert.ok(!gradeFraction(q, d, n) || n === d);
    assert.ok(!gradeFraction(q, n, 0));
  });
});

test('simplifying, expanding and mixed numbers still need the form asked for', () => {
  for (const tag of EXACT) each(tag, q => {
    if (q.answerType === 'fraction') assert.ok(!gradeFraction(q, q.answerNumerator * 2, q.answerDenominator * 2), q.questionText);
  });
  each('frac_reduce', q => assert.match(q.questionText, /最簡分數/));
  each('frac_convert', q => {
    if (q.answerType === 'mixed') assert.ok(!gradeFraction(q, q.answerNumerator * 2, q.answerDenominator * 2), q.questionText);
  });
});

test('fraction boxes are one size and hold the working before it is simplified', () => {
  for (const tag of ALL_TAGS) each(tag, q => {
    const format = fractionAnswerFormat(q);
    if (!format) return;
    assert.ok(format.fields.every(field => field.maxLength === 4), `${tag}: ${q.questionText}`);
  });
});

test('P5 and P6 numbers stay within reach of pencil and paper', () => {
  const maxPlaces = { mul_by_powers10: 1, mul_by_decimal_scales: 4, mul_decimal_or_integer: 3, div_by_powers10: 4,
    div_by_decimal_scales: 1, div_decimal_general: 2, mix_decimal_or_integer_up_to_4: 2, linear_equation_easy_2: 1 };
  const maxDenominator = { frac_unlike_up_to_3_add: 60, frac_unlike_up_to_3_sub: 60, frac_unlike_3_mix: 60,
    frac_mul_up_to_3: 100, frac_div_up_to_3: 100, frac_3_mix_4ops: 60, convert_decimal_fraction: 100,
    convert_percent_fraction: 100, linear_equation_easy_2: 6 };
  for (const [tag, limit] of Object.entries(maxPlaces)) each(tag, q => {
    if (q.answerType !== 'fraction') assert.ok(places(q.answer) <= limit, `${tag}: ${q.questionText} = ${q.answer}`);
  });
  for (const [tag, limit] of Object.entries(maxDenominator)) each(tag, q => {
    if (q.answerType !== 'fraction') return;
    assert.ok(q.answerDenominator <= limit, `${tag}: ${q.questionText} = ${q.answerNumerator}/${q.answerDenominator}`);
    if (tag.startsWith('frac_')) assert.ok(q.answerDenominator > 1, `${tag}: ${q.questionText} is a whole number`);
  });
  each('mul_decimal_or_integer', q => assert.match(q.questionText, /\./));
  each('div_decimal_general', q => assert.match(q.questionText, /\./));
  each('linear_equation_easy_2', q => {
    assert.doesNotMatch(q.questionText, /\d+\/1(?!\d)|(?<![\d.])1x/, q.questionText);
    for (const [, d] of q.questionText.matchAll(/\/(\d+)/g)) assert.ok(Number(d) <= 12, q.questionText);
  });
  each('linear_equation_easy_2', q => {
    const fraction = q.questionText.split('=')[0].includes('/') || q.answerType === 'fraction';
    const decimal = q.questionText.split('=')[0].includes('.') || q.answerType === 'decimal';
    assert.ok(!(fraction && decimal), q.questionText + ' mixes fractions and decimals');
  });
  let divisions = 0;
  each('mix_decimal_or_integer_up_to_4', q => { if (q.questionText.includes('÷')) divisions++; });
  assert.ok(divisions > SAMPLES * 0.4, `only ${divisions} of ${SAMPLES} mixed questions divide`);
});

test('a practice set is mostly the student\'s own grade', () => {
  const share = (grade, options = {}) => {
    const allowedTags = options.allowedTags || tagsForClass(grade), own = new Set(ownTagsForClass(grade));
    const picks = pickQuizTags({ count: 6, allowedTags, ownTags: ownTagsForClass(grade), ...options });
    assert.equal(picks.length, 6);
    assert.ok(picks.every(pick => allowedTags.includes(pick.tag)));
    return { own: picks.filter(pick => own.has(pick.tag)).length, weak: picks.filter(pick => pick.weak).length };
  };
  for (let i = 0; i < 300; i++) {
    assert.equal(share('P1A').own, 6);
    for (const grade of ['P2', 'P3', 'P4', 'P5', 'P6B']) assert.equal(share(grade).own, 4, grade);
    // Weak spots keep their half; the rest of the set then moves to the own grade.
    assert.deepEqual(share('P6', { weakTags: ['add_2d_nc'] }), { own: 3, weak: 3 });
    const ownWeak = share('P6', { weakTags: ['div_by_powers10'] });
    assert.equal(ownWeak.weak, 3); assert.equal(ownWeak.own, 4);
    // A teacher closed this grade's topics, or left only them open.
    assert.equal(share('P6', { allowedTags: tagsForClass('P5') }).own, 0);
    assert.equal(share('P6', { allowedTags: ownTagsForClass('P6') }).own, 6);
    // Nothing but weak spots, and an account without a grade.
    assert.equal(share('P5', { weakTags: tagsForClass('P5') }).weak, 6);
    assert.equal(share('', {}).own, 0);
  }
});
