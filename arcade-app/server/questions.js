'use strict';

// One pupil's run through the question bank. Answers are marked here and the right one is sent only after an answer.
// A question answered wrongly comes back a few questions later.
const { randomInt, randomUUID } = require('node:crypto');
const Penalty = require('../../shared/game-question-penalty');

const GRACE_MS = 2000;            // a tap on the last second still counts after a slow trip to the server
const UNTIMED_MS = 15 * 60_000;
const RETURN_AFTER = 4;
const RUSH_STEP_MS = 3000, RUSH_MOST = 4;        // tapping without reading: each quick wrong answer waits longer than the last
const REQUEST_ID = /^[\w-]{16,80}$/;
const fail = (status, message, extra) => { throw Object.assign(new Error(message), { status, expected: true, ...extra }); };
function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) { const j = randomInt(i + 1); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}

/** The least time it takes to look at a question at all; Chinese characters carry more than letters. */
function readingMs({ question, choices }) {
  const text = [question, ...choices].join(''), wide = (text.match(/[\u3400-\u9fff]/g) || []).length;
  return Math.max(2500, Math.min(4500, 1500 + wide * 60 + (text.length - wide) * 20));
}

class QuestionRun {
  constructor(set, seconds) {
    this.set = set; this.seconds = seconds; this.queue = []; this.active = null; this.last = -1;
    this.correct = 0; this.answered = 0; this.streak = 0; this.bestStreak = 0; this.penalty = new Penalty(); this.rush = 0; this.rushUntil = 0;
    this.issued = new Map(); this.marked = new Map(); this.missed = new Map();
  }

  draw() {
    if (!this.queue.length) {
      this.queue = shuffle(this.set.questions.map((_, index) => index));
      if (this.queue.length > 1 && this.queue[0] === this.last) this.queue.push(this.queue.shift());
    }
    return this.last = this.queue.shift();
  }

  next(requestId, now = Date.now()) {
    if (typeof requestId !== 'string' || !REQUEST_ID.test(requestId)) fail(400, '取題請求識別碼不正確。');
    const cooldownMs = Math.max(this.rushUntil - now, this.penalty.snapshot(now).cooldownMs);
    if (cooldownMs > 0) fail(429, '請先看清楚題目，稍後再答。', { waitMs: cooldownMs });
    const before = this.issued.get(requestId);
    if (before && (!this.active || this.active.token !== before)) fail(409, '這條題目已經失效。');
    if (!this.active || this.active.closesAt <= now) {
      const index = this.draw(), question = this.set.questions[index];
      const order = shuffle(question.choices.map((_, i) => i)), life = this.seconds ? this.seconds * 1000 : UNTIMED_MS;
      this.active = { index, order, token: randomUUID(), openedAt: now, endsAt: now + life, closesAt: now + life + GRACE_MS, again: this.missed.has(index) };
    }
    const { index, order, token, endsAt, again } = this.active, question = this.set.questions[index];
    this.issued.set(requestId, token);
    if (this.issued.size > 8) this.issued.delete(this.issued.keys().next().value);
    return { token, prompt: question.question, image: question.image || null, choices: order.map(i => question.choices[i]), seconds: this.seconds, leftMs: this.seconds ? Math.max(0, endsAt - now) : null, again };
  }

  /** choice is the place on the pupil's screen, or -1 when the time ran out. The same answer sent twice counts once. */
  answer(token, choice, now = Date.now()) {
    const before = this.marked.get(token);
    if (before) return { ...before, repeated: true };
    const active = this.active;
    if (!active || active.token !== token) fail(409, '這條題目已經失效。');
    this.active = null;
    let mended = false;
    const question = this.set.questions[active.index], right = active.order.indexOf(question.correctIndex);
    const late = now > active.closesAt || choice === -1, correct = !late && Number.isInteger(choice) && choice === right;
    this.answered++;
    if (correct) { this.correct++; this.streak++; this.bestStreak = Math.max(this.bestStreak, this.streak); const miss = this.missed.get(active.index); if (miss && !miss.mended) mended = miss.mended = true; }
    else {
      this.streak = 0;
      const row = this.missed.get(active.index) || { times: 0 };
      this.missed.set(active.index, { times: row.times + 1, chose: late ? null : question.choices[active.order[choice]] ?? null, mended: false });
      if (!this.queue.includes(active.index)) this.queue.splice(Math.min(RETURN_AFTER, this.queue.length), 0, active.index);
    }
    // Only a wrong answer given before the question could be read is a rushed one; a slow mistake costs nothing extra.
    const rushed = !correct && !late && now - active.openedAt < readingMs(question);
    this.rush = rushed ? Math.min(RUSH_MOST, this.rush + 1) : Math.max(0, this.rush - 1);
    if (rushed) this.rushUntil = now + this.rush * RUSH_STEP_MS;
    const waitMs = Math.max(0, this.rushUntil - now, this.penalty.recordAnswer(correct, now).cooldownMs);
    const result = { correct, late, right, streak: this.streak, waitMs, rushed, mended, index: active.index };
    this.marked.set(token, result);
    if (this.marked.size > 8) this.marked.delete(this.marked.keys().next().value);
    return result;
  }

  /** Mistakes with their right answers, for the pupil to read after the game. */
  review(limit = 12) {
    return [...this.missed].sort((a, b) => a[1].mended - b[1].mended || b[1].times - a[1].times).slice(0, limit).map(([index, row]) => {
      const question = this.set.questions[index];
      return { prompt: question.question, image: question.image || null, answer: question.choices[question.correctIndex], chose: row.chose, mended: row.mended };
    });
  }
}
module.exports = { QuestionRun, fail };
