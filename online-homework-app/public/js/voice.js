// Reading aloud, and recording a spoken answer. Pupils play recordings made ahead
// of time, so nothing here asks a speech service for anything; the device's own
// voice stands in when there is no recording.
import { core, t, media, toast } from './common.js';

const speech = window.speechSynthesis;
speech?.getVoices(); // Some browsers load their voices only after being asked once.
const WANTED = { 'zh-HK': [/^(zh|yue)([-_]Hant)?[-_]HK/i, /^yue/i], 'zh-CN': [/^(zh|cmn)([-_]Hans)?[-_]CN/i], 'en-GB': [/^en[-_]GB/i, /^en[-_](HK|AU|NZ|IE)/i, /^en/i] };
// Apple lists joke voices beside the real ones.
const JOKES = /\b(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Eddy|Flo|Fred|Good News|Grandma|Grandpa|Jester|Junior|Kathy|Organ|Ralph|Reed|Rocko|Sandy|Shelley|Superstar|Trinoids|Whisper|Wobble|Zarvox)\b/i;
function voiceFor(lang) {
  const voices = speech.getVoices();
  for (const pattern of WANTED[lang]) {
    const fit = voices.filter(voice => pattern.test(voice.lang));
    const real = fit.filter(voice => !JOKES.test(voice.name));
    const from = real.length ? real : fit;
    if (from.length) return from.find(voice => /Enhanced|Premium|Natural/i.test(voice.name)) || from.find(voice => voice.localService) || from[0];
  }
  return null;
}
let saying; // Kept here because Chrome can drop an utterance nobody holds.
function utter(text, lang, { rate = 0.9, done = () => {}, failed = () => {} } = {}) {
  const voice = voiceFor(lang);
  if (!voice && speech.getVoices().length) return false;
  saying = new SpeechSynthesisUtterance(text);
  saying.lang = lang;
  saying.rate = rate;
  if (voice) saying.voice = voice;
  saying.onend = done;
  saying.onerror = event => failed(event.error);
  speech.speak(saying);
  return true;
}

let active = null, sound = null;
export function hush() {
  sound?.pause();
  if (active) active.stop();
  else if (speech?.speaking) speech.cancel();
}
addEventListener('pagehide', hush);
document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); });

// Some browsers ask for a sound without saying who is signed in and are refused.
// The page can always ask properly, so it fetches the file and plays its own copy.
const copies = new Map();
async function copyOf(src) {
  if (copies.has(src)) return copies.get(src);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(src, { credentials: 'include', signal: controller.signal });
    if (!response.ok) throw new Error('refused');
    copies.set(src, URL.createObjectURL(await response.blob()));
    return copies.get(src);
  } finally { clearTimeout(timer); }
}
// Plays a file, or its copy; "failed" is called once, and only if neither works.
function playFile(player, src, current, failed) {
  const attempt = (url, next) => {
    let over = false;
    const lost = () => { if (over || !current()) return; over = true; next(); };
    player.onerror = lost;
    player.src = url;
    player.play().catch(error => { if (error.name !== 'AbortError') lost(); });
  };
  const copied = () => copyOf(src).then(url => { if (current()) attempt(url, failed); }, () => { if (current()) failed(); });
  if (copies.has(src)) attempt(copies.get(src), failed); else attempt(src, copied);
}

// A word for dictation: the teacher's own recording, then the one made ahead of
// time, and this device's voice only when there is neither.
export function speak(question, clip) {
  hush();
  const file = question.audio || clip?.clip;
  const device = () => { if (!speech || !utter(question.word, question.lang === 'en' ? 'en-GB' : 'zh-HK', { rate: 0.8 })) toast(t('noVoice'), true); };
  if (!file) { device(); return; }
  const mine = sound = new Audio();
  playFile(mine, media(file), () => sound === mine, () => { if (question.audio) toast(t('noSound'), true); else device(); });
}
// Safari lets a page play a sound only straight after a tap. This takes hold of a
// player during the tap, for a sound that has yet to be fetched.
const SILENCE = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';
export function prepareSound() {
  hush();
  const mine = sound = new Audio(SILENCE);
  mine.play().catch(() => {});
  return (src, ended) => { if (sound !== mine) return; mine.onended = ended || null; playFile(mine, src, () => sound === mine, () => toast(t('noSound'), true)); };
}

// Reads a list of tracks one after another. A track is a finished recording with
// the second at which each part begins, or only the words, for this device's voice.
// "paint" is told what is being read, so the page can mark it; a passage carries
// on from where it was stopped. "finished" is told when a whole list has been heard.
export function createReader({ paint, finished = () => {} }) {
  const stopped = {};
  const player = new Audio();
  let now = null;
  const reader = {
    get state() { return { key: now?.key, at: now?.tracks[now.n]?.parts[now.i]?.at, stopped }; },
    stop() {
      if (!now) return;
      stopped[now.key] = { n: now.n, i: now.i, time: now.playing ? player.currentTime : 0 };
      end();
      speech?.cancel();
    },
    toggle(key, tracks, carryOn = false) {
      if (now?.key === key) { reader.stop(); return; }
      hush();
      now = { key, tracks, n: 0, i: 0, time: 0, ...(carryOn ? stopped[key] : {}) };
      active = reader;
      step();
    },
  };
  function end() {
    now = null; active = null;
    player.onended = player.onerror = player.ontimeupdate = player.onloadedmetadata = null;
    player.pause();
    paint();
  }
  function step() {
    const turn = now, track = turn.tracks[turn.n];
    turn.playing = false;
    if (!track) { delete stopped[turn.key]; end(); finished(turn.key); return; }
    if (track.src && !track.broken) { play(turn, track); return; }
    const part = track.parts[turn.i];
    const ok = speech && utter(part.say, part.lang, {
      done: () => { if (now !== turn) return; if (++turn.i >= track.parts.length) { turn.n++; turn.i = 0; } step(); },
      failed: reason => { if (now !== turn) return; end(); if (!/interrupted|canceled/.test(reason)) toast(t('readFailed'), true); },
    });
    if (!ok) { end(); toast(t('noReader'), true); return; }
    paint();
  }
  function play(turn, track) {
    const from = turn.time;
    turn.time = 0; turn.playing = true;
    // A recording that will not play is read by the device instead, from the same place.
    // A teacher's own sound has no such stand-in.
    const broken = () => { if (track.own) { end(); toast(t('noSound'), true); return; } track.broken = true; step(); };
    player.onloadedmetadata = () => { if (from) player.currentTime = from; };
    player.ontimeupdate = () => {
      if (now !== turn || player.currentTime < from - 0.5) return;
      const i = Math.max(0, track.marks.filter(mark => mark <= player.currentTime + 0.05).length - 1);
      if (i !== turn.i) { turn.i = i; paint(); }
    };
    player.onended = () => { if (now === turn) { turn.n++; turn.i = 0; step(); } };
    playFile(player, track.src, () => now === turn, broken);
    paint();
  }
  return reader;
}

export const canRecord = () => Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
export const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
// Resolves once the microphone is on, or null when it may not be used.
export async function startRecording({ tick, done, most = core.MAX_RECORDING }) {
  hush();
  let stream, recorder;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recorder = new MediaRecorder(stream);
  } catch { stream?.getTracks().forEach(track => track.stop()); toast(t('noMic'), true); return null; }
  const parts = [], began = performance.now();
  const length = () => (performance.now() - began) / 1000;
  let wanted = true;
  const timer = setInterval(() => { tick(length()); if (length() >= most) stop(); }, 250);
  const stop = () => { if (recorder.state !== 'inactive') recorder.stop(); };
  // Leaving the page or a phone call must keep what was already said.
  const away = () => { if (document.hidden) stop(); };
  document.addEventListener('visibilitychange', away);
  recorder.ondataavailable = event => { if (event.data.size) parts.push(event.data); };
  recorder.onstop = () => {
    const seconds = length();
    clearInterval(timer);
    document.removeEventListener('visibilitychange', away);
    stream.getTracks().forEach(track => track.stop());
    if (!wanted) return;
    if (seconds < 0.7 || !parts.length) { toast(t('tooShort'), true); done(null); return; }
    done(new Blob(parts, { type: recorder.mimeType || parts[0].type || 'audio/mp4' }));
  };
  recorder.start();
  return { stop, cancel: () => { wanted = false; stop(); } };
}
