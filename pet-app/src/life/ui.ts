import { GLYPH, esc } from './words';
import type { Sounds } from './sounds';
import type { Speaker } from './talk';
export const el = (cls: string, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
export const pill = (label: string, act: string, cls = '', data = '') => `<button class="life-pill ${cls}" data-do="${act}" ${data}>${label}</button>`;

/** The speech bubble: words appear one by one to the speaker's chatter, then wait to be answered. */
export class Talk {
  private box?: HTMLElement; private timer = 0; private finish?: () => void; private done?: (n: number) => void; private queue = Promise.resolve();
  constructor(private root: HTMLElement, private sounds: Sounds) {}
  get open() { return Boolean(this.box); }
  /** Resolves with the number of the choice taken (0 when there were none). */
  say(who: Speaker | null, text: string, choices: string[] = [], keep = false): Promise<number> {
    return new Promise(resolve => { this.queue = this.queue.then(() => this.speak(who, text, choices, keep)).then(resolve); });
  }
  private speak(who: Speaker | null, text: string, choices: string[], keep: boolean): Promise<number> {
    let box = this.box; if (!box) { box = this.box = el('life-talk', '<div class="life-choices" hidden></div><div class="life-bubble" role="dialog" aria-live="polite"><b class="life-name"></b><p></p><i class="life-more"></i></div>'); this.root.append(box); box.addEventListener('click', this.tap); } box.classList.remove('leaving');
    const name = box.querySelector<HTMLElement>('.life-name')!, p = box.querySelector('p')!, more = box.querySelector<HTMLElement>('.life-more')!, list = box.querySelector<HTMLElement>('.life-choices')!; name.hidden = !who; name.textContent = who?.name ?? ''; if (who) name.style.background = who.colour; more.hidden = true; list.hidden = true; list.replaceChildren();
    const letters = [...text], still = document.documentElement.classList.contains('reduced-motion'); p.innerHTML = letters.map(c => `<span>${esc(c)}</span>`).join(''); const spans = p.children; let i = 0;
    return new Promise(resolve => {
      this.done = n => { this.done = undefined; this.sounds.play('tap'); resolve(n); if (!keep) setTimeout(() => { if (!this.done) this.close(); }, 60); };
      this.finish = () => { clearInterval(this.timer); this.finish = undefined; for (const s of spans) s.className = 'on'; if (choices.length) { list.hidden = false; choices.forEach((c, n) => { const b = el('life-choice', esc(c), 'button'); b.addEventListener('click', e => { e.stopPropagation(); this.done?.(n); }); list.append(b); }); (list.firstElementChild as HTMLElement).focus({ preventScroll: true }); } else more.hidden = false; };
      if (still) { this.finish(); return; } clearInterval(this.timer); this.timer = window.setInterval(() => { const s = spans[i]; if (!s) { this.finish?.(); return; } s.className = 'on'; if (who && i % 2 === 0) this.sounds.babble(who.voice, letters[i]); else if (!who && i % 3 === 0) this.sounds.play('tick'); i++; }, 34);
    });
  }
  /** Hurry the words along, or go on to the next line. */
  next() { if (this.finish) this.finish(); else if (this.box?.querySelector<HTMLElement>('.life-choices')?.hidden) this.done?.(0); else { const f = document.activeElement as HTMLElement | null; if (f?.classList.contains('life-choice')) f.click(); } }
  private tap = (e: Event) => { e.stopPropagation(); this.next(); };
  close() { clearInterval(this.timer); const b = this.box; if (!b) return; this.box = undefined; b.classList.add('leaving'); setTimeout(() => b.remove(), 180); }
}

export type Page = { title: string; body: string; kind?: string; foot?: string };
/** A sheet over the game. Its buttons carry data-do; what they do is told to `act`. */
export class Panel {
  private box?: HTMLElement; private make?: () => Page; onClose?: () => void;
  constructor(private root: HTMLElement, private sounds: Sounds, private act: (name: string, el: HTMLElement) => void, private label: () => string) {}
  get open() { return Boolean(this.box); }
  show(make: () => Page) { const first = !this.box; this.make = make; if (first) { this.box = el('life-panel'); this.root.append(this.box); this.box.addEventListener('click', this.click); this.sounds.play('open'); } this.draw(true); if (first) this.box!.querySelector<HTMLElement>('.life-x')?.focus({ preventScroll: true }); }
  /** Draw the page again where it stands, keeping what was scrolled. */
  draw(top = false) { if (!this.box || !this.make) return; const { title, body, kind = '', foot = '' } = this.make(), was = this.box.querySelector('.life-body')?.scrollTop ?? 0, tabs = this.box.querySelector('.life-tabs')?.scrollLeft ?? 0; this.box.innerHTML = `<section class="life-sheet ${kind}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><h2>${esc(title)}</h2><button class="life-x" data-do="close" aria-label="${this.label()}">${GLYPH.close}</button></header><div class="life-body">${body}</div>${foot ? `<footer>${foot}</footer>` : ''}</section>`; if (!top) { this.box.querySelector('.life-body')!.scrollTop = was; const t = this.box.querySelector('.life-tabs'); if (t) t.scrollLeft = tabs; } }
  find<T extends HTMLElement>(q: string) { return this.box?.querySelector<T>(q) ?? null; }
  private click = (e: Event) => { const t = e.target as HTMLElement; if (t === this.box) { this.close(); return; } const b = t.closest<HTMLElement>('[data-do]'); if (!b || (b as HTMLButtonElement).disabled) return; e.stopPropagation(); if (b.dataset.do === 'close') { this.close(); return; } this.sounds.play('tap'); this.act(b.dataset.do!, b); };
  close() { const b = this.box; if (!b) return; this.box = undefined; this.make = undefined; this.sounds.play('close'); b.classList.add('leaving'); setTimeout(() => b.remove(), 170); const f = this.onClose; this.onClose = undefined; f?.(); }
}
