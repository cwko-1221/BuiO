// A word to hear, write and say: how it looks, and what was heard when it was said.
import { core, t, esc } from './common.js';

const soundsOf = question => core.jyutpingOf(question).split(' ').filter(Boolean);
export function wordHead(question, inside = '') {
  const sounds = soundsOf(question);
  return `<div class="wordhead"><p class="wordbig" lang="zh-HK">${Array.from(question.word).map((char, i) => `<span><small>${esc(sounds[i] || '')}</small>${esc(char)}</span>`).join('')}</p>${question.meaning ? `<p class="wordmeaning">${esc(question.meaning)}</p>` : ''}${inside}</div>`;
}
const shade = score => score >= core.PASS_SAYING ? 'good' : score >= core.HALF_SAYING ? 'near' : 'low';
// Each character with the reading wanted and, where it differs, the one heard.
export function soundsHtml(question, { sounds = [], heard = '' }) {
  const chars = Array.from(question.word), off = sounds.some(sound => sound.heard !== sound.want);
  return `${sounds.length === chars.length ? `<div class="sounds">${sounds.map((sound, i) => `<span class="${shade(sound.score)}"><b>${esc(chars[i])}</b><small>${esc(sound.want)}</small>${sound.heard !== sound.want ? `<em>${sound.heard ? t('heardSound', { sound: esc(sound.heard) }) : t('heardNone')}</em>` : ''}</span>`).join('')}</div>` : ''}${off && heard ? `<p class="muted">${t('heardAs', { text: esc(heard) })}</p>` : ''}`;
}
// What a pupil handed in.
export function wordWork(question, value) {
  const { strokes, skipped, score, cannot } = value || {}, slips = (strokes || []).reduce((sum, n) => sum + n, 0);
  return `${question.write ? `<p>${t('stepWrite')}：${core.wroteWord(question, value) ? t(slips ? 'wroteSlips' : 'wroteClean', { n: slips }) : t(skipped ? 'wroteSkipped' : 'notWritten')}</p>` : ''}
    ${question.say ? `<p>${t('stepSay')}：${Number.isFinite(score) ? `<b class="sayscore small ${shade(score)}">${score}</b>` : t(cannot ? 'noRecording' : 'notScored')}</p>${soundsHtml(question, value || {})}` : ''}`;
}
