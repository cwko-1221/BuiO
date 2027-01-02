import { Recording, type MusicTrack } from './recording';
import type { AudioEngine } from '../audio';
/** Unhurried guitar, electric piano and shaker, written for this place: a different piece as the day goes by. */
type Piece = { beat: number; swing: number; chords: string[]; tune: string; voice: 'reed' | 'bell' | 'keys'; shaker: number };
const N: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, FORMS: Record<string, number[]> = { M: [0, 4, 7, 11], m: [0, 3, 7, 10], '7': [0, 4, 7, 10], '6': [0, 4, 7, 9], s: [0, 5, 7, 10] };
// One bar of tune is eight eighth notes; a letter is a note, ' raises it an octave, - holds, . rests.
const PIECES: Record<string, Piece> = {
  morning: { beat: 92, swing: .16, voice: 'bell', shaker: .5, chords: ['FM', 'Em', 'Dm', 'G7', 'CM', 'Am', 'Dm', 'G7'], tune: "A-C'-A-G-|G-E-..E-|F-A-G-F-|D---....|E-G-C'-B-|A-G-E---|F-F-A-C'-|B---G-..|A-A-C'-D'-|C'-B-G---|A-G-F-D-|G---..G-|C'-B-A-G-|E-A-C'---|D'-C'-A-B-|C'-------" },
  day: { beat: 104, swing: .12, voice: 'reed', shaker: .8, chords: ['CM', 'C6', 'FM', 'F6', 'Dm', 'G7', 'CM', 'A7'], tune: "G-G-E-G-|A-G-....|A-C'-A-F-|E-D-....|F-F-A-F-|G-B-D'-B-|C'---G---|A-..E-G-|C'-C'-B-A-|G-E-..G-|A-A-G-F-|A-C'-..C'-|D'-C'-A-F-|G-A-B-D'-|C'-------|........" },
  evening: { beat: 80, swing: .18, voice: 'keys', shaker: .35, chords: ['Am', 'D7', 'GM', 'CM', 'Fm', 'E7', 'Am', 'A7'], tune: "E---C'---|B-A-F---|D-G-B---|G-------|G-A-C'-A-|G-E-B---|C'-B-A---|........|C'-B-A-E-|A---D'---|B-D'-B-G-|E---G---|A-C'-F'-D'-|B-A-G-E-|A-------|........" },
  night: { beat: 66, swing: .1, voice: 'keys', shaker: 0, chords: ['CM', 'Em', 'FM', 'CM', 'Am', 'Em', 'Dm', 'Gs'], tune: "E---G---|B-------|A---C'-A-|G-------|C'---E'---|D'-B-G---|A---F---|G-------|G---E'---|D'---B---|C'---A---|G-E-....|A---C'---|B---G---|F-A-D'---|........" },
  snow: { beat: 76, swing: .12, voice: 'bell', shaker: .25, chords: ['CM', 'GM', 'Am', 'Em', 'FM', 'CM', 'Dm', 'G7'], tune: "G---C'---|B-D'-B---|C'-A-E---|G---B---|A-C'-F'---|E'-C'-G---|F-A-D'-C'-|B-------|E'---C'---|D'---B---|C'-B-A---|G-------|A---C'---|G---E---|D-F-B---|C'-------" },
  home: { beat: 84, swing: .14, voice: 'keys', shaker: .3, chords: ['FM', 'G7', 'Em', 'Am', 'Dm', 'G7', 'CM', 'C6'], tune: "C'---A-G-|B---G---|G-B-E'-B-|C'-------|A-F-A-C'-|B-G-B-D'-|E'---C'---|........|A-A-C'---|D'-B-G---|E-G-B---|A---....|F-A-D'-A-|G-B-F'-D'-|C'-------|........" },
};
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const notes = Object.fromEntries(Object.entries(PIECES).map(([k, p]) => [k, p.tune.split('|').map(bar => { const out: { at: number; midi: number; len: number }[] = []; let at = 0; for (const [cell] of bar.matchAll(/[A-G]'?|[-.]/g)) { if (cell === '-') { const l = out.at(-1); if (l) l.len++; } else if (cell !== '.') out.push({ at, midi: 72 + N[cell[0]] + (cell[1] ? 12 : 0), len: 1 }); at++; } return out; })]));
export class Tunes {
  private piece = ''; private timer = 0; private at = 0; private bar = 0; private bus?: GainNode; private hiss?: AudioBuffer; hushed = false;
  constructor(private audio: AudioEngine) {}
  private recording = new Recording();
  private track?: MusicTrack;
  private scale = 1;
  private recorded = false;
  private fallback = false;
  play(piece: string, track?: MusicTrack, scale = 1) {
    this.scale = scale;
    if (this.track !== track) {
      this.recording.stop();
      this.track = track;
      this.recorded = this.fallback = false;
    }
    const outlet = this.audio.musicOutlet();
    if (track && outlet) {
      this.recording.start(track, outlet.context, outlet.node, .76 * scale, () => {
        this.recorded = true;
        this.arrange('');
      }, () => { this.fallback = true; this.arrange(piece); });
    }
    if (!this.recorded && (!track || this.fallback)) this.arrange(piece);
  }
  private arrange(piece: string) { if (piece === this.piece) return; this.piece = PIECES[piece] ? piece : ''; const old = this.bus; this.bus = undefined; if (old) { const now = old.context.currentTime; old.gain.setTargetAtTime(0, now, .35); setTimeout(() => old.disconnect(), 2500); } this.at = 0; this.bar = 0; clearInterval(this.timer); this.timer = 0; if (this.piece) { this.timer = window.setInterval(this.fill, 220); this.fill(); } }
  /** Write the bars that are about to be heard. */
  private fill = () => {
    const out = this.audio.musicOutlet(), p = PIECES[this.piece]; if (!out || !p) { this.at = 0; return; } const c = out.context; if (!this.bus) { this.bus = c.createGain(); this.bus.gain.value = 0; this.bus.connect(out.node); } this.bus.gain.setTargetAtTime((this.hushed ? .35 : 1) * this.scale, c.currentTime, .4);
    if (this.at < c.currentTime - .1) this.at = c.currentTime + .12; while (this.at < c.currentTime + .9) { this.write(p, this.at); this.at += 60 / p.beat * 4; this.bar++; }
  };
  private write(p: Piece, t0: number) {
    const e = 60 / p.beat / 2, when = (i: number) => t0 + i * e + (i % 2 ? e * p.swing : 0) + Math.random() * .008, bar = this.bar % 32, name = p.chords[bar % p.chords.length], root = N[name[0]], form = FORMS[name.slice(1)], low = 36 + root + (root < 5 ? 12 : 0), chord = form.map(x => { let m = 48 + root + x; while (m > 66) m -= 12; while (m < 55) m += 12; return m; });
    this.pluck(low, when(0), e * 3, .2); this.pluck(low + 7, when(3), e * 2, .1); this.pluck(low + (bar % 2 ? 12 : 7), when(4), e * 3, .15);
    for (const [i, level] of [[1, .06], [3, .08], [4, .045], [6, .075]]) chord.forEach((m, k) => this.pluck(m, when(i) + k * .011, e * 1.7, level)); if (bar % 2 === 0) this.pad(chord, t0, e * 16);
    // the tune is played, rests for a while, then comes back
    if (bar < 16) for (const n of notes[this.piece][bar]) this.lead(p.voice, n.midi, when(n.at), n.len * e, .13); else if (bar % 4 === 3) [0, 2, 1, 3].forEach((k, i) => this.lead(p.voice, chord[k] + 12, when(i + 2), e * 2, .055));
    if (p.shaker) for (let i = 0; i < 8; i++) this.shake(when(i), (i % 4 === 2 ? .05 : .022) * p.shaker);
  }
  private voice(type: OscillatorType, f: number, at: number, len: number, level: number, attack = .006, cut = 0) { const c = this.bus!.context, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + attack); g.gain.exponentialRampToValueAtTime(.0004, at + attack + len); let last: AudioNode = o; if (cut) { const b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.setValueAtTime(cut, at); b.frequency.exponentialRampToValueAtTime(Math.max(200, cut * .3), at + len); o.connect(b); last = b; } last.connect(g).connect(this.bus!); o.start(at); o.stop(at + attack + len + .03); o.onended = () => g.disconnect(); return o; }
  private pluck(midi: number, at: number, len: number, level: number) { this.voice('triangle', hz(midi), at, len * 1.15, level, .004, 2200); }
  private pad(chord: number[], at: number, len: number) { for (const m of chord) this.voice('sine', hz(m), at, len, .02, len * .35); }
  private lead(kind: Piece['voice'], midi: number, at: number, len: number, level: number) { const f = hz(midi); if (kind === 'bell') { this.voice('sine', f, at, .5 + len, level, .003); this.voice('sine', f * 4, at, .16, level * .22, .002); } else if (kind === 'keys') { this.voice('sine', f, at, .4 + len * 1.1, level, .006); this.voice('sine', f * 2, at, .3 + len * .5, level * .25, .004); } else { const o = this.voice('triangle', f, at, .15 + len, level * .95, .03, 2600); const c = this.bus!.context, v = c.createOscillator(), d = c.createGain(); v.frequency.value = 5.2; d.gain.setValueAtTime(0, at); d.gain.linearRampToValueAtTime(f * .006, at + .3); v.connect(d).connect(o.frequency); v.start(at); v.stop(at + len + .2); } }
  private shake(at: number, level: number) { const c = this.bus!.context; if (!this.hiss || this.hiss.sampleRate !== c.sampleRate) { this.hiss = c.createBuffer(1, c.sampleRate * .2, c.sampleRate); const d = this.hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.hiss; b.type = 'highpass'; b.frequency.value = 6200; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + .012); g.gain.exponentialRampToValueAtTime(.0004, at + .075); s.connect(b).connect(g).connect(this.bus!); s.start(at); s.stop(at + .1); s.onended = () => g.disconnect(); }
  stop() { this.play(''); }
}
/** The piece for this hour of the day. */
export const pieceAt = (hour: number, snow: boolean) => hour < 5 || hour >= 21 ? 'night' : hour < 9 ? 'morning' : hour < 17 ? snow ? 'snow' : 'day' : 'evening';
