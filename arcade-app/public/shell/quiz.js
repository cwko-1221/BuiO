// The question panel. A game asks for one question and waits for the result; the server marks it.
import { L, esc, element, $, $$, wait, line, press } from './kit.js';
const KEYS = { 1: 0, 2: 1, 3: 2, 4: 3, a: 0, b: 1, c: 2, d: 3 };
export class Quiz {
  constructor({ room, sound, root }) { this.room = room; this.sound = sound; this.root = root; this.busy = false; this.lockedUntil = 0; }
  get open() { return this.busy; }
  /** title says what the answer is for. Resolves with the marked result, or null when the game ended meanwhile. */
  async ask({ title, art = '' }) {
    if (this.busy) return null; this.busy = true;
    const panel = this.panel = element(`<section class="quiz" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="quiz-card"><header><span class="quiz-art">${art}</span><b>${esc(title)}</b><em class="quiz-again" hidden>${L('這題之前答錯過', 'You missed this one before')}</em><span class="quiz-time" hidden>${line('clock')}<b></b></span></header><div class="quiz-bar"><i></i></div><div class="quiz-body"><p class="quiz-wait">${L('正在取題…', 'Getting a question…')}</p></div></div></section>`);
    this.root.append(panel); requestAnimationFrame(() => panel.classList.add('in'));
    try {
      for (;;) {
        await this.cool(panel); if (this.stopped) return null;
        try { return await this.one(panel); } catch (error) {
          if (this.stopped) return null; if (error.waitMs) { this.lockedUntil = Date.now() + error.waitMs; continue; }
          if (error.status === 410) return null;
          if (error.status === 409) continue;                       // the question ran out while the network was slow
          await this.problem(panel, error);
        }
      }
    } finally { this.busy = false; this.panel = null; panel.classList.remove('in'); setTimeout(() => panel.remove(), 220); }
  }
  stop() { this.stopped = true; this.release?.(); }
  async cool(panel) { while (Date.now() < this.lockedUntil && !this.stopped) { $('.quiz-body', panel).innerHTML = `<div class="quiz-cool"><b>${Math.ceil((this.lockedUntil - Date.now()) / 1000)}</b><p>${this.rushed ? L('答得太快了。<br>先看清楚題目，再選答案。', 'That was too quick to read.<br>Read the question first, then choose.') : L('連錯三題，先停一停。<br>慢慢看清楚題目再答。', 'Three misses in a row, so take a short pause.<br>Read the next one slowly.')}</p></div>`; $('.quiz-time', panel).hidden = true; await wait(250); } }
  problem(panel, error) { return new Promise(resolve => { this.release = resolve; $('.quiz-body', panel).innerHTML = `<div class="quiz-cool"><p>${esc(error.message)}</p><button class="btn main">${L('再試一次', 'Try again')}</button></div>`; $('button', panel).onclick = resolve; setTimeout(resolve, 4000); }); }
  async one(panel) {
    const q = await this.room.question(), body = $('.quiz-body', panel), ends = q.leftMs === null ? null : performance.now() + q.leftMs, long = Math.max(...q.choices.map(c => String(c).length)) > 14;
    $('.quiz-again', panel).hidden = !q.again; $('.quiz-time', panel).hidden = ends === null;
    body.innerHTML = `<div class="quiz-ask${q.image ? ' has-image' : ''}">${q.image ? `<img src="${esc(q.image)}" alt="">` : ''}<h2 class="${q.prompt.length > 60 ? 'small' : ''}">${esc(q.prompt)}</h2></div><div class="quiz-choices${long ? ' long' : ''}">${q.choices.map((c, i) => `<button type="button" data-choice="${i}"><kbd>${'ABCD'[i]}</kbd><span>${esc(c)}</span></button>`).join('')}</div><p class="quiz-note" role="status"></p>`;
    const choice = await new Promise(resolve => {
      let shown = -1; const opened = performance.now(); const done = value => { clearInterval(timer); removeEventListener('keydown', key, true); this.release = null; resolve(value); };
      const key = event => { const i = KEYS[event.key.toLowerCase()]; if (i === undefined || event.repeat || event.metaKey || event.ctrlKey || performance.now() - opened < 600) return; // a hand still steering with A or D is not an answer
        event.preventDefault(); event.stopPropagation(); if (i < q.choices.length) done(i); };
      addEventListener('keydown', key, true); for (const button of $$('[data-choice]', body)) press(button, () => done(Number(button.dataset.choice)), 'pointerup'); this.release = () => done(null);
      const timer = setInterval(() => { if (ends === null) return; const left = Math.max(0, ends - performance.now()), s = Math.ceil(left / 1000); $('.quiz-bar i', panel).style.transform = `scaleX(${left / (q.seconds * 1000)})`; if (s !== shown) { shown = s; $('.quiz-time b', panel).textContent = s; panel.classList.toggle('hurry', s <= 5); if (s <= 5 && s > 0) this.sound.play('tick'); } if (!left) done(-1); }, 100);
    });
    if (choice === null) return null;
    const buttons = $$('[data-choice]', body); for (const b of buttons) b.disabled = true; buttons[choice]?.classList.add('chosen'); panel.classList.remove('hurry');
    const slow = setTimeout(() => { $('.quiz-note', panel).textContent = L('正在交答案…', 'Sending your answer…'); }, 700);
    let result; try { result = await this.room.answer(q.token, choice); } finally { clearTimeout(slow); }
    buttons[result.right]?.classList.add('right'); if (!result.correct) buttons[choice]?.classList.add('wrong'); panel.classList.add(result.correct ? 'good' : 'bad');
    $('.quiz-note', panel).textContent = result.correct ? (result.mended ? L('答對！之前的錯題訂正了', 'Correct! You fixed an earlier mistake') : result.streak >= 3 ? L(`答對！連對 ${result.streak} 題`, `Correct! ${result.streak} in a row`) : L('答對！', 'Correct!')) : result.late ? L('時間到了。記住正確答案。', 'Out of time. Remember the right answer.') : L('答錯了。正確答案是綠色那個。', 'Not this time. The green one is right.');
    this.sound.play(result.correct ? 'right' : 'wrong'); this.rushed = result.rushed; if (result.waitMs) this.lockedUntil = Date.now() + result.waitMs;
    await Promise.race([wait(result.correct ? 850 : 2300), new Promise(resolve => { if (!result.correct) setTimeout(() => panel.addEventListener('pointerdown', resolve, { once: true }), 900); })]);
    panel.classList.remove('good', 'bad'); return result;
  }
}
