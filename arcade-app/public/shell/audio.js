// Sound made on the device: nothing to download, and nothing plays before the first tap.
import { store, clamp } from './kit.js';
export class Sound {
  constructor() { this.muted = store.get('arcade:muted') === true; this.voices = 0; this.bank = {}; for (const type of ['pointerdown', 'keydown', 'touchend']) addEventListener(type, () => this.unlock(), { capture: true, passive: true }); document.addEventListener('visibilitychange', () => { if (document.hidden) this.ctx?.suspend(); else if (this.ctx) this.unlock(); }); }
  unlock() {
    if (!this.ctx) { const Context = window.AudioContext || window.webkitAudioContext; if (!Context) return; const c = this.ctx = new Context();
      this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 1; const squash = c.createDynamicsCompressor(); this.master.connect(squash); squash.connect(c.destination);
      this.fx = c.createGain(); this.fx.gain.value = .5; this.fx.connect(globalThis.BuiSound?.bus(this.master, 'effects') ?? this.master); this.music = c.createGain(); this.music.gain.value = .2; this.music.connect(globalThis.BuiSound?.bus(this.master, 'music') ?? this.master);
      const echo = c.createDelay(1), back = c.createGain(), wet = c.createGain(); echo.delayTime.value = .28; back.gain.value = .34; wet.gain.value = .3; echo.connect(back); back.connect(echo); echo.connect(wet); wet.connect(globalThis.BuiSound?.bus(this.master, 'effects') ?? this.master); this.echo = echo;
      this.hiss = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume().catch(() => {});
  }
  toggle() { this.muted = !this.muted; store.set('arcade:muted', this.muted); this.master?.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, .02); return this.muted; }
  get live() { return this.ctx?.state === 'running' && !this.muted; }
  /** f: start and end pitch; d: seconds; g: loudness; w: wait before it starts */
  tone({ f = 440, to = f, d = .15, type = 'sine', g = .2, w = 0, pan = 0, echo = 0, out = this.fx, at = null }) {
    if (!this.live || this.voices > 40) return; const c = this.ctx, t = at ?? c.currentTime + w, o = c.createOscillator(), e = c.createGain(); this.voices++; o.onended = () => this.voices--;
    o.type = type; o.frequency.setValueAtTime(Math.max(20, f), t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + d); e.gain.setValueAtTime(.0001, t); e.gain.exponentialRampToValueAtTime(Math.max(.0002, g), t + Math.min(.02, d / 4)); e.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(e); let last = e; if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); e.connect(p); last = p; } last.connect(out); if (echo) { const s = c.createGain(); s.gain.value = echo; last.connect(s); s.connect(this.echo); } o.start(t); o.stop(t + d + .03);
  }
  noise({ d = .2, g = .2, low = 0, high = 4000, to = high, w = 0, pan = 0 }) {
    if (!this.live || this.voices > 40) return; const c = this.ctx, t = c.currentTime + w, s = c.createBufferSource(), f = c.createBiquadFilter(), e = c.createGain(); this.voices++; s.onended = () => this.voices--;
    s.buffer = this.hiss; s.loop = true; f.type = low ? 'bandpass' : 'lowpass'; f.frequency.setValueAtTime(low || high, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + d); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(f); f.connect(e);
    let last = e; if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); e.connect(p); last = p; } last.connect(this.fx); s.start(t, Math.random() * .5); s.stop(t + d + .02);
  }
  add(sounds) { Object.assign(this.bank, sounds); }
  play(name, pan = 0, loud = 1) { if (this.live) this.bank[name]?.(this, pan, loud); }
  /** Repeats a tune: `play(step, at, sound)` is called for every step a little ahead of time. */
  tune(id, song) {
    if (this.song?.id === id) return; clearInterval(this.beat); this.song = null; if (!song) return;
    let step = 0, next = 0; this.song = { id }; this.beat = setInterval(() => { if (!this.live) { next = 0; return; } const now = this.ctx.currentTime, gap = 60 / song.bpm / 2; if (next < now) next = now + .06; while (next < now + .25) { song.play(step++, next, (note, more) => this.tone({ f: 440 * 2 ** ((note - 69) / 12), out: this.music, at: next, ...more })); next += gap; } }, 90);
  }
}
/** Sounds of the shell itself; games add their own. */
export const SHELL_SOUNDS = {
  tap: (a) => a.tone({ f: 620, to: 780, d: .06, g: .12 }),
  right: (a) => [523, 659, 784, 1047].forEach((f, i) => a.tone({ f, d: .22, w: i * .06, g: .16, type: 'triangle', echo: .3 })),
  wrong: (a) => { a.tone({ f: 300, to: 180, d: .28, g: .18, type: 'triangle' }); a.tone({ f: 226, to: 140, d: .32, w: .1, g: .14, type: 'triangle' }); },
  tick: (a) => a.tone({ f: 900, d: .05, g: .1, type: 'square' }),
  count: (a) => a.tone({ f: 440, d: .18, g: .22, type: 'triangle', echo: .3 }),
  go: (a) => [440, 554, 659, 880].forEach(f => a.tone({ f, d: .55, g: .12, type: 'triangle', echo: .4 })),
  join: (a) => { a.tone({ f: 660, d: .09, g: .12 }); a.tone({ f: 880, d: .12, w: .07, g: .12 }); },
  end: (a) => [392, 494, 587, 784, 988].forEach((f, i) => a.tone({ f, d: .5, w: i * .11, g: .14, type: 'triangle', echo: .4 })),
};
