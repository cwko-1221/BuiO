'use strict';
// Reading aloud, recorded ahead of time. The teacher picks a voice and may set a
// word's reading in Jyutping; pupils only ever play the finished recordings.
const { createHash } = require('crypto');
const core = require('../public/js/core.js');
const azure = require('./azure-voice');
const media = require('./media');
const repo = require('../repository');

// Each Cantonese voice brings an English and a Putonghua voice of the same kind.
const VOICES = {
  hiumaan: { 'zh-HK': 'zh-HK-HiuMaanNeural', 'en-GB': 'en-GB-SoniaNeural', 'zh-CN': 'zh-CN-XiaoxiaoNeural' },
  hiugaai: { 'zh-HK': 'zh-HK-HiuGaaiNeural', 'en-GB': 'en-GB-LibbyNeural', 'zh-CN': 'zh-CN-XiaoyiNeural' },
  wanlung: { 'zh-HK': 'zh-HK-WanLungNeural', 'en-GB': 'en-GB-RyanNeural', 'zh-CN': 'zh-CN-YunxiNeural' },
};
const EDITION = 2; // Raise this when the same words should be recorded anew.
const BATCH = 250; // characters in one request: about a minute of sound
const LANES = 3; // requests at the same time
const GAP = 700; // silence between recordings

const problem = (message, status, code) => Object.assign(new Error(message), { status, code, expected: true });
const xml = text => text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[char]));
function cleanSettings({ voice, fixes } = {}) {
  const seen = new Map();
  for (const fix of (Array.isArray(fixes) ? fixes : []).slice(0, 100)) {
    const word = String(fix?.word ?? '').trim(), sounds = core.parseJyutping(fix?.jyutping);
    if (/^\p{Script=Han}{1,12}$/u.test(word) && sounds?.length === Array.from(word).length) seen.set(word, sounds.join(' '));
  }
  return { voice: Object.hasOwn(VOICES, voice) ? voice : 'hiumaan', fixes: [...seen].map(([word, jyutping]) => ({ word, jyutping })) };
}
// 「長大」 → <phoneme alphabet="sapi" ph="zoeng 2 daai 6">長大</phoneme>. Longer words win.
function pronounced(say, fixes) {
  const words = new Map(fixes.map(fix => [fix.word, fix.jyutping]));
  if (!words.size) return xml(say);
  const pattern = new RegExp([...words.keys()].sort((a, b) => b.length - a.length).join('|'), 'gu');
  let out = '', last = 0;
  for (const hit of say.matchAll(pattern)) {
    out += `${xml(say.slice(last, hit.index))}<phoneme alphabet="sapi" ph="${words.get(hit[0]).replace(/([a-z])([1-6])/g, '$1 $2')}">${hit[0]}</phoneme>`;
    last = hit.index + hit[0].length;
  }
  return out + xml(say.slice(last));
}
// A recording's id is a print of exactly what is said and how. If a word, the
// voice or a reading changes, the id changes and the old recording no longer fits.
function plan(homework) {
  const { voice, fixes } = cleanSettings(homework.speech);
  return core.readingGroups(homework.content).map(group => {
    const parts = group.parts.map(part => ({ voice: VOICES[voice][part.lang], ssml: part.lang === 'zh-HK' ? pronounced(part.say, part.jyutping ? [{ word: part.say, jyutping: part.jyutping }] : fixes) : xml(part.say), gap: part.gap, rate: part.slow ? '-20%' : '-8%' }));
    const print = createHash('sha256').update(JSON.stringify([EDITION, homework.id, group.key, parts])).digest('hex');
    return { key: group.key, parts, size: group.parts.reduce((sum, part) => sum + part.say.length, 0), clip: [[0, 8], [8, 12], [12, 16], [16, 20], [20, 32]].map(([from, to]) => print.slice(from, to)).join('-') };
  });
}
async function current(homework) {
  const have = await repo.listClips(homework.id);
  return Object.fromEntries(plan(homework).filter(group => have.has(group.clip)).map(group => [group.key, { clip: group.clip, marks: have.get(group.clip) }]));
}

function document(groups) {
  let inside = '', open = '';
  groups.forEach((group, g) => group.parts.forEach((part, p) => {
    const start = `<voice name="${part.voice}"><prosody rate="${part.rate || '-8%'}">`;
    if (start !== open) { inside += `${open ? '</prosody></voice>' : ''}${start}`; open = start; }
    inside += `<bookmark mark="${g}-${p}"/>${part.ssml}`;
    const gap = p === group.parts.length - 1 ? GAP : part.gap;
    if (gap) inside += `<break time="${gap}ms"/>`;
  }));
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-HK">${inside}</prosody></voice></speak>`;
}
// The free plan takes 20 requests a minute for the whole school. A few run side
// by side; a teacher waiting to hear one word does not queue behind them.
const asked = [], waiting = [];
let busy = 0;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function ask(ssml, { hurry = false } = {}) {
  if (!hurry) { if (busy >= LANES) await new Promise(resolve => waiting.push(resolve)); else busy++; }
  try {
    for (;;) {
      while (asked.length && Date.now() - asked[0] > 61000) asked.shift();
      if (asked.length < (hurry ? 19 : 17)) break;
      if (hurry) throw problem('試聽次數太密，請稍後再試。', 429, 'SPEECH_BUSY');
      await wait(Math.max(100, 61100 - (Date.now() - asked[0])));
    }
    asked.push(Date.now());
    try { return await azure.speakSsml(ssml, hurry ? 20000 : 100000); }
    catch (error) {
      const detail = String(error.message);
      console.warn('[online-homework] speech failed:', detail.replace(/https?:\S+|wss?:\S+/g, '').slice(0, 160));
      if (/phoneme|SSML/i.test(detail)) throw problem('有粵拼不正確，未能讀出。', 400, 'SPEECH_READING');
      if (/401|403|authenti|forbidden/i.test(detail)) throw problem('Azure 拒絕了語音金鑰，請管理員檢查設定。', 503, 'SPEECH_KEY');
      if (/429|quota|too many/i.test(detail)) throw problem('語音服務太忙，或本月免費額度已用完。', 503, 'SPEECH_QUOTA');
      throw problem('暫時未能製作朗讀，請稍後再試。', 503, 'SPEECH_DOWN');
    }
  } finally {
    if (!hurry) { const next = waiting.shift(); if (next) next(); else busy--; }
  }
}
// Where each recording begins and ends, in milliseconds. Azure reports the start of
// the next one before the pause between them, after it, or while the last word is
// still fading, so the cut is made where the sound itself is quiet.
function pieces(pcm, starts) {
  const STEP = 10, size = STEP * 24, total = Math.floor(pcm.length / 2 / size);
  const quiet = [];
  for (let step = 0; step < total; step++) {
    let sum = 0;
    for (let i = 0; i < size; i++) sum += pcm.readInt16LE((step * size + i) * 2) ** 2;
    quiet.push(Math.sqrt(sum / size) < 60);
  }
  // The pause between recordings is the long silence nearest to the reported start.
  const silences = [];
  for (let step = 0, from = 0; step <= total; step++) if (step === total || !quiet[step]) { if (step - from >= 40) silences.push([from, step]); from = step + 1; }
  const cuts = starts.slice(1).map(start => {
    const at = start / STEP, away = ([from, to]) => Math.max(0, from - at, at - to);
    const [from, to] = silences.reduce((best, item) => !best || away(item) < away(best) ? item : best, null) || [at, at];
    return { end: Math.min(from + 25, to) * STEP, begin: Math.max(from, to - 8) * STEP };
  });
  return starts.map((start, i) => ({ from: i ? cuts[i - 1].begin : start, to: i < cuts.length ? cuts[i].end : pcm.length / 48 }));
}
const cut = (pcm, from, to) => pcm.subarray(Math.max(0, Math.round(from * 24) * 2), Math.min(pcm.length, Math.round(to * 24) * 2));

// Makes only what is missing. The old recordings stay in use until every new one
// is ready, so a failure half way never takes the reading away from pupils.
async function make(before, settings, progress = () => {}) {
  const homework = { ...before, speech: settings };
  const groups = plan(homework);
  const have = await repo.listClips(homework.id);
  const missing = groups.filter(group => !have.has(group.clip));
  const batches = [];
  for (const group of missing) {
    const last = batches.at(-1);
    // Azure allows 50 changes of voice in one request; each part could be one.
    if (last && last.size + group.size <= BATCH && last.parts + group.parts.length <= 45) { last.groups.push(group); last.size += group.size; last.parts += group.parts.length; }
    else batches.push({ groups: [group], size: group.size, parts: group.parts.length });
  }
  let done = 0;
  progress(done, missing.length);
  const results = await Promise.allSettled(batches.map(async batch => {
    const { pcm, marks } = await ask(document(batch.groups));
    const parts = pieces(pcm, batch.groups.map((_, g) => marks[`${g}-0`] ?? 0));
    for (const [g, group] of batch.groups.entries()) {
      const { from, to } = parts[g];
      if (!(to > from)) throw problem('暫時未能製作朗讀，請稍後再試。', 503, 'SPEECH_DOWN');
      const file = await media.audio(cut(pcm, from, to), { raw: true, seconds: 600 });
      await repo.putClip({ id: group.clip, ownerId: homework.ownerId, homeworkId: homework.id, mime: file.mime, bytes: file.bytes,
        marks: group.parts.map((_, p) => Math.max(0, Math.round(((p ? marks[`${g}-${p}`] : from) - from) / 10) / 100 || 0)) });
      progress(++done, missing.length);
    }
  }));
  const failed = results.find(result => result.status === 'rejected');
  if (failed) throw failed.reason;
  await repo.setSpeech(homework.id, homework.ownerId, settings);
  await repo.keepClips(homework.id, groups.map(group => group.clip));
  return { made: missing.length, groups: await current(homework) };
}

const samples = new Map();
const SAMPLE = '你好！我們一起讀課文，然後回答問題吧。';
async function sample({ voice, word, jyutping }) {
  const settings = cleanSettings({ voice, fixes: word ? [{ word, jyutping }] : [] });
  if (word && !settings.fixes.length) throw problem('粵拼不正確。每個字要有一個讀音和聲調，例如：zoeng2 daai6。', 400, 'SPEECH_READING');
  const key = JSON.stringify(settings);
  if (!samples.has(key)) {
    const { pcm } = await ask(document([{ parts: [{ voice: VOICES[settings.voice]['zh-HK'], ssml: pronounced(word ? settings.fixes[0].word : SAMPLE, settings.fixes) }] }]), { hurry: true });
    if (samples.size > 200) samples.delete(samples.keys().next().value);
    samples.set(key, `data:audio/mpeg;base64,${(await media.audio(pcm, { raw: true })).bytes.toString('base64')}`);
  }
  return samples.get(key);
}
// The usual reading of each character first, then every other one it can have.
async function readings(word) {
  const { getJyutpingList, getJyutpingCandidates } = await import('to-jyutping');
  const text = String(word ?? '').trim();
  if (!/^\p{Script=Han}{1,12}$/u.test(text)) throw problem('請輸入 1 至 12 個中文字。', 400);
  const usual = getJyutpingList(text);
  return getJyutpingCandidates(text).map(([char, all], i) => ({ char, readings: [...new Set([usual[i]?.[1], ...(all || [])].filter(Boolean))] }));
}
// The usual reading of several words at once, for a list of words.
async function usual(words) {
  const { getJyutpingList } = await import('to-jyutping');
  const wanted = String(words ?? '').split('、').map(word => word.trim()).filter(word => /^\p{Script=Han}{1,12}$/u.test(word)).slice(0, 60);
  return Object.fromEntries(wanted.map(word => [word, getJyutpingList(word).map(([, sound]) => sound || '').join(' ')]));
}
module.exports = { usual, VOICES: Object.keys(VOICES), configured: azure.configured, cleanSettings, plan, pieces, current, make, sample, readings };
