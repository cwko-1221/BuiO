'use strict';
// Reading aloud, recorded ahead of time. The teacher picks a voice and may set a
// word's reading in Jyutping; pupils only ever play the finished recordings.
const { createHash } = require('crypto');
const core = require('../public/js/core.js');
const azure = require('./azure-voice');
const media = require('./media');
const repo = require('../repository');
const { FORCED, DICTIONARY, CHECKED, found } = require('./word-readings');
const { usedSecond } = require('./word-check');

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
// 「長大」 → <phoneme alphabet="sapi" ph="zoeng 2 daai 6">長大</phoneme>. The teacher's
// readings come first, then those the voice is known to get wrong.
function pronounced(say, fixes, forced = FORCED) {
  const own = found(say, fixes);
  const hits = [...own, ...found(say, forced).filter(hit => !own.some(mine => hit.at < mine.to && hit.to > mine.at))].sort((a, b) => a.at - b.at);
  let out = '', last = 0;
  for (const { at, to, word, jyutping } of hits) {
    out += `${xml(say.slice(last, at))}<phoneme alphabet="sapi" ph="${jyutping.replace(/([a-z])([1-6])/g, '$1 $2')}">${word}</phoneme>`;
    last = to;
  }
  return out + xml(say.slice(last));
}
// A recording's id is a print of exactly what is said and how. If a word, the
// voice or a reading changes, the id changes and the old recording no longer fits.
function plan(homework) {
  const { voice, fixes } = cleanSettings(homework.speech);
  return core.readingGroups(homework.content).map(group => {
    const made = forced => group.parts.map(part => ({ voice: VOICES[voice][part.lang], ssml: part.lang === 'zh-HK' ? pronounced(part.say, part.jyutping ? [{ word: part.say, jyutping: part.jyutping }] : fixes, forced) : xml(part.say), gap: part.gap, rate: part.slow ? '-20%' : '-8%' }));
    const idOf = parts => {
      const print = createHash('sha256').update(JSON.stringify([EDITION, homework.id, group.key, parts])).digest('hex');
      return [[0, 8], [8, 12], [12, 16], [16, 20], [20, 32]].map(([from, to]) => print.slice(from, to)).join('-');
    };
    const parts = made(FORCED);
    // "earlier" is the same recording from before the voice's mistakes were known.
    return { key: group.key, parts, size: group.parts.reduce((sum, part) => sum + part.say.length, 0), clip: idOf(parts), earlier: idOf(made([])) };
  });
}
// A recording with a wrong reading is better than silence for the pupils who have the
// homework already. It is marked "old", so the teacher is asked to make it again.
async function current(homework) {
  const have = await repo.listClips(homework.id);
  return Object.fromEntries(plan(homework).flatMap(({ key, clip, earlier }) => have.has(clip) ? [[key, { clip, marks: have.get(clip) }]] : have.has(earlier) ? [[key, { clip: earlier, marks: have.get(earlier), old: true }]] : []));
}
// What the teacher is told about the readings: the words set right by themselves, and
// those found by the check below where the voice and the dictionary do not agree.
function checked(homework) {
  const { fixes } = cleanSettings(homework.speech), fixed = new Map(), said = [];
  for (const part of core.readingGroups(homework.content).flatMap(group => group.parts)) {
    if (part.lang !== 'zh-HK' || part.jyutping) continue;
    said.push(part.say);
    const own = found(part.say, fixes);
    for (const hit of found(part.say, FORCED)) if (!own.some(mine => hit.at < mine.to && hit.to > mine.at)) fixed.set(hit.word, hit.jyutping);
  }
  const doubts = (homework.speech?.doubts || []).filter(({ word }) => said.some(text => text.includes(word)) && !fixes.some(fix => fix.word.includes(word) || word.includes(fix.word)));
  return { fixed: [...fixed].map(([word, jyutping]) => ({ word, jyutping })), doubts };
}
// Words with a character whose reading depends on the word, and that nobody has checked.
const segments = new Intl.Segmenter('zh-Hant', { granularity: 'word' });
async function open(homework) {
  const { getJyutpingList } = await import('to-jyutping');
  const { fixes } = cleanSettings(homework.speech), words = new Map();
  const lone = word => Array.from(word, char => getJyutpingList(char)[0]?.[1] || '').join(' ');
  for (const part of core.readingGroups(homework.content).flatMap(group => group.parts)) {
    if (part.lang !== 'zh-HK' || part.jyutping) continue;
    const known = found(part.say, [...fixes, ...FORCED, ...DICTIONARY, ...CHECKED]);
    // 薯片 may come as two pieces, so a lone character is also tried with the one before it.
    const pieces = [...segments.segment(part.say)].map(({ segment, index }) => segment.length === 1 && index ? { segment: part.say.slice(index - 1, index + 1), index: index - 1 } : { segment, index });
    for (const { segment, index } of pieces) {
      if (words.has(segment) || !/^[\u4e00-\u9fff]{2,6}$/.test(segment)) continue;
      const usual = usualOf(getJyutpingList, segment), other = lone(segment), apart = other.split(' ');
      if (usual.split(' ').some((sound, i) => sound && apart[i] && sound !== apart[i] && !known.some(hit => index + i >= hit.at && index + i < hit.to))) {
        // With the words around it: the voice may read a word differently in a sentence.
        const [before] = /[^\p{P}\s]{0,4}$/u.exec(part.say.slice(0, index)), [after] = /^[^\p{P}\s]{0,3}/u.exec(part.say.slice(index + segment.length));
        words.set(segment, { word: segment, jyutping: usual, other, before, after });
      }
    }
  }
  return [...words.values()];
}
// Listens to those words before the recordings are handed over. It never holds them up:
// without an answer, the teacher still has the recordings.
const CHECK_WORDS = 8, listened = new Map();
async function listen(homework) {
  const voice = VOICES[cleanSettings(homework.speech).voice]['zh-HK'], key = item => `${voice}|${item.before}|${item.word}|${item.after}`;
  const all = (await open(homework)).slice(0, CHECK_WORDS * 3), fresh = all.filter(item => !listened.has(key(item)));
  const lots = Array.from({ length: Math.ceil(fresh.length / CHECK_WORDS) }, (_, i) => fresh.slice(i * CHECK_WORDS, (i + 1) * CHECK_WORDS));
  await Promise.all(lots.map(async lot => {
    try {
      const parts = lot.flatMap(({ word, jyutping, other, before, after }) => [[], [{ word, jyutping }], [{ word, jyutping: other }]].map(fixes => ({ voice, ssml: `${xml(before)}${pronounced(word, fixes, [])}${xml(after)}。`, gap: 1000 })));
      const { pcm } = await ask(document([{ parts }]));
      const second = await usedSecond(pcm, lot.length);
      if (listened.size > 5000) listened.clear();
      if (second) lot.forEach((item, i) => listened.set(key(item), second[i]));
    } catch { /* The recordings matter more. */ }
  }));
  return all.filter(item => listened.get(key(item))).map(({ word, jyutping, other }) => ({ word, jyutping, heard: other }));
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
  const listening = missing.length ? listen(homework) : null;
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
  // Whatever was found before still counts when nothing new was recorded.
  homework.speech = { ...settings, doubts: listening ? await listening.catch(() => []) : before.speech?.doubts || [] };
  await repo.setSpeech(homework.id, homework.ownerId, homework.speech);
  await repo.keepClips(homework.id, groups.map(group => group.clip));
  return { made: missing.length, groups: await current(homework), readings: checked(homework) };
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
// The dictionary's reading of a word, set right where the dictionary is known to be wrong.
function usualOf(getJyutpingList, word) {
  const sounds = getJyutpingList(word).map(([, sound]) => sound || '');
  for (const hit of found(word, [...FORCED, ...DICTIONARY])) hit.jyutping.split(' ').forEach((sound, i) => { sounds[hit.at + i] = sound; });
  return sounds.join(' ');
}
// The usual reading of each character first, then every other one it can have.
async function readings(word) {
  const { getJyutpingList, getJyutpingCandidates } = await import('to-jyutping');
  const text = String(word ?? '').trim();
  if (!/^\p{Script=Han}{1,12}$/u.test(text)) throw problem('請輸入 1 至 12 個中文字。', 400);
  const usual = usualOf(getJyutpingList, text).split(' ');
  return getJyutpingCandidates(text).map(([char, all], i) => ({ char, readings: [...new Set([usual[i], ...(all || [])].filter(Boolean))] }));
}
// The usual reading of several words at once, for a list of words.
async function usual(words) {
  const { getJyutpingList } = await import('to-jyutping');
  const wanted = String(words ?? '').split('、').map(word => word.trim()).filter(word => /^\p{Script=Han}{1,12}$/u.test(word)).slice(0, 60);
  return Object.fromEntries(wanted.map(word => [word, usualOf(getJyutpingList, word)]));
}
module.exports = { usual, usualOf, checked, VOICES: Object.keys(VOICES), configured: azure.configured, cleanSettings, plan, pieces, current, make, sample, readings };
