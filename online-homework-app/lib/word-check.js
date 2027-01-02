'use strict';
// Which of two readings did the voice use? The word is recorded three times: as the
// voice reads it by itself, then forced to each reading. The nearer one is the reading
// it used. Tried on 2026-12-27 with about 560 words: the nearer one was clear in nearly all.
const RATE = 24000, HOP = 240, FRAME = 720;
const BANDS = [200, 300, 400, 520, 650, 800, 1000, 1250, 1550, 1900, 2300, 2800, 3400, 4200, 5200, 6500];
const window = Float64Array.from({ length: FRAME }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / FRAME));
const waves = BANDS.map(band => { const turn = 2 * Math.PI * band / RATE; return [Float64Array.from(window, (w, i) => w * Math.cos(turn * i)), Float64Array.from(window, (w, i) => w * Math.sin(turn * i))]; });

// The sounds between pauses of half a second or more.
function sounds(pcm) {
  const total = Math.floor(pcm.length / 2 / HOP), out = [];
  let from = -1, quiet = 0;
  const end = step => { if (step - from > 8) out.push(pcm.subarray(from * HOP * 2, step * HOP * 2)); from = -1; };
  for (let step = 0; step < total; step++) {
    let sum = 0;
    for (let i = 0; i < HOP; i++) sum += pcm.readInt16LE((step * HOP + i) * 2) ** 2;
    if (Math.sqrt(sum / HOP) >= 60) { if (from < 0) from = step; quiet = 0; } else if (from >= 0 && ++quiet >= 50) end(step - quiet + 1);
  }
  if (from >= 0) end(total);
  return out;
}
// Every hundredth of a second: how strong each band is, and the pitch, which is the tone.
function features(pcm) {
  const count = pcm.length >> 1, wave = new Float64Array(count), frames = [];
  for (let i = 0; i < count; i++) wave[i] = pcm.readInt16LE(i * 2) / 32768;
  for (let at = 0; at + FRAME * 2 < count; at += HOP) {
    let energy = 0;
    for (let i = 0; i < FRAME; i++) energy += wave[at + i] ** 2;
    if (energy / FRAME < 1e-5) continue;
    const bands = waves.map(([cos, sin]) => { let re = 0, im = 0; for (let i = 0; i < FRAME; i++) { re += wave[at + i] * cos[i]; im += wave[at + i] * sin[i]; } return Math.log(re * re + im * im + 1e-6); });
    let best = 0, lag = 0;
    for (let shift = 60; shift < 330; shift++) {
      let both = 0, here = 0, there = 0;
      for (let i = 0; i < FRAME; i += 2) { const a = wave[at + i], b = wave[at + i + shift]; both += a * b; here += a * a; there += b * b; }
      const same = both / Math.sqrt(here * there + 1e-9);
      if (same > best + 0.02) { best = same; lag = shift; }
    }
    const mean = bands.reduce((a, b) => a + b, 0) / bands.length;
    frames.push([...bands.map(band => (band - mean) * 0.35), best > 0.6 ? Math.log2(RATE / lag) * 8 : null]);
  }
  return frames;
}
const apart = (a, b) => {
  let sum = 0;
  for (let i = 0; i < BANDS.length; i++) sum += (a[i] - b[i]) ** 2;
  const [x, y] = [a[BANDS.length], b[BANDS.length]];
  return Math.sqrt(sum) + (x !== null && y !== null ? Math.abs(x - y) * 1.5 : x !== y ? 1 : 0);
};
// How far apart two sounds are, however fast each is said.
function distance(one, two) {
  if (!one.length || !two.length) return Infinity;
  let row = Array(two.length + 1).fill(Infinity); row[0] = 0;
  for (const frame of one) {
    const next = [Infinity];
    for (let k = 1; k <= two.length; k++) next[k] = apart(frame, two[k - 1]) + Math.min(row[k - 1], row[k] + 0.3, next[k - 1] + 0.3);
    row = next;
  }
  return row[two.length] / (one.length + two.length);
}
/** `pcm` holds for each word: by itself, with the first reading, with the second. Gives true where the voice used the second; null when the recording cannot be told apart. */
async function usedSecond(pcm, words) {
  const parts = sounds(pcm);
  if (parts.length !== words * 3) return null;
  const out = [];
  for (let i = 0; i < words; i++) {
    const [own, first, second] = parts.slice(i * 3, i * 3 + 3).map(features);
    out.push(distance(own, second) < distance(own, first) * 0.92);
    await new Promise(resolve => setImmediate(resolve)); // Pupils' requests go in between.
  }
  return out;
}
module.exports = { sounds, features, distance, usedSecond };
