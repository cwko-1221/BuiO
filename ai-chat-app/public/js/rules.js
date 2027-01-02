// The administrator's page: what the assistant may do on the left, a chat to try it on the right.
import { render } from './markdown.js?v=20261226-4';
import { t, esc, $, call, events, stepsHtml, thinking, problemText, toast } from './core.js?v=20261226-1';

const API = '/api/platform/ai-rules';
const form = $('rules'), talk = $('talk'), box = $('text'), go = $('go'), save = $('save');
const TRIES = ['answer', 'ignore', 'role', 'who'];
let limits = null, preset = null, saved = null, seen = null, saving = false;
let messages = [];          // { role, text, steps, coded, cut } or { mark: true } where the rules changed
let live = null;            // { text, steps, stop }

// ---------------------------------------------------------------- the rules
const words = () => [...new Set(form.elements.words.value.split(/[\n,，、;；]/).map(word => word.trim()).filter(Boolean))];
const draft = () => ({ role: form.elements.role.value.trim(), answers: form.elements.answers.value, topics: form.elements.topics.value.trim(), rules: form.elements.rules.value.trim(), words: words(), daily: Number(form.elements.daily.value) || 0, classes: [...form.querySelectorAll('[name="class"]:checked')].map(input => input.value) });
// The classes do not change how a question is answered, and are no part of the suggestions.
const wording = () => ({ ...draft(), classes: [] });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const changed = () => Boolean(saved) && !same(draft(), saved);
let usedFor = null;         // the draft the last question was asked under
function fill(rules) {
  for (const name of ['role', 'topics', 'rules', 'daily', 'answers']) form.elements[name].value = rules[name];
  form.elements.words.value = rules.words.join('\n');
  for (const input of form.querySelectorAll('[name="class"]')) input.checked = rules.classes.includes(input.value);
}
function show(rules) {
  seen = rules.updatedAt;
  fill(rules);
  saved = draft();
  // Nothing saved yet: the suggested rules are there to be read, changed and saved.
  if (!seen) fill(preset);
}
const suggested = () => same(wording(), { ...preset, updatedAt: undefined });
// Tall enough to read what is written; the list of words scrolls.
function fitForm() {
  for (const box of form.querySelectorAll('textarea')) { box.style.height = 'auto'; box.style.height = `${Math.min(box.scrollHeight + 2, box.name === 'words' ? 220 : 560)}px`; }
}
addEventListener('resize', fitForm);
function state() {
  const list = words(), long = list.find(word => word.length > limits.word), most = list.length > limits.words;
  $('count').textContent = long ? t('r.wordLong', { word: long.slice(0, 12), n: limits.word }) : most ? t('r.wordsMany', { n: limits.words }) : list.length ? t('r.wordsCount', { n: list.length }) : '';
  $('count').classList.toggle('bad', Boolean(long || most));
  const wrong = Boolean(long || most) || !form.checkValidity();
  save.disabled = saving || wrong || !changed();
  $('presetNote').hidden = !(changed() && suggested());
  $('preset').hidden = suggested();
  $('state').textContent = saving ? t('r.saving') : changed() ? t('r.unsaved') : seen ? t('r.savedAt', { when: new Date(seen).toLocaleString(document.documentElement.lang.startsWith('en') ? 'en-GB' : 'zh-HK', { dateStyle: 'medium', timeStyle: 'short' }) }) : '';
}
form.addEventListener('input', event => { state(); if (event.target.matches('textarea')) fitForm(); });
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (save.disabled) return;
  const sent = draft();
  saving = true; state();
  try {
    const data = await call(API, { method: 'PUT', body: JSON.stringify({ rules: sent, seen }) });
    seen = data.rules.updatedAt; saved = sent;
    toast(t('r.done'));
  } catch (error) { toast(error.message, true); }
  saving = false; state();
});
$('preset').addEventListener('click', () => {
  if (Object.values(wording()).some(value => value.length) && !confirm(t('r.presetAsk'))) return;
  fill({ ...preset, classes: draft().classes }); state(); fitForm();
});
addEventListener('beforeunload', event => { if (changed() && (seen || !suggested() || draft().classes.length)) { event.preventDefault(); event.returnValue = ''; } });

// ---------------------------------------------------------------- trying them
function buttons() {
  go.dataset.icon = live ? 'stop' : 'send';
  go.type = live ? 'button' : 'submit';
  go.classList.toggle('stop', Boolean(live));
  go.setAttribute('aria-label', t(live ? 'stop' : 'send'));
  go.disabled = !live && !box.value.trim();
  $('fresh').disabled = !messages.length && !live;
}
function draw() {
  talk.innerHTML = messages.length ? `<div class="messages">${messages.map(message => message.mark ? `<p class="mark">${esc(t('r.mark'))}</p>` : message.note ? `<p class="given">${esc(message.note)}</p>` : message.problem ? `<p class="problem" role="alert">${esc(message.problem)}</p>`
    : message.role === 'user' ? `<article class="question" aria-label="${esc(t('you'))}">${esc(message.text)}</article>`
    : `<article class="answer" aria-label="${esc(t('ai'))}">${stepsHtml(message.steps, message.coded)}<div class="words">${render(message.text)}</div>${message.cut ? `<p class="cut">${esc(t(`cut.${message.cut}`))}</p>` : ''}</article>`).join('')}
    ${live ? `<article class="answer live" aria-label="${esc(t('ai'))}"><div id="liveSteps"></div><div class="words" id="live"></div></article>` : ''}</div>`
    : `<div class="tries"><p>${esc(t('r.tryThese'))}</p>${TRIES.map(name => `<button type="button" class="quiet" data-try="${name}">${esc(t(`r.try.${name}`))}</button>`).join('')}</div>`;
  if (live) paint();
  buttons();
}
let painting = 0;
function paint() {
  painting = 0;
  if (!live || !$('live')) return;
  $('liveSteps').innerHTML = stepsHtml(live.steps);
  $('live').innerHTML = live.text ? render(live.text) : thinking(live.steps.length ? 'reading' : 'thinking');
  talk.scrollTop = talk.scrollHeight;
}
const later = () => { if (!painting) painting = setTimeout(paint, 80); };
async function ask(text) {
  const rules = wording();
  // What was said under other rules would lead the answer, so it is left out.
  if (messages.length && !same(rules, usedFor)) messages.push({ mark: true });
  usedFor = rules;
  messages.push({ role: 'user', text });
  const sent = messages.slice(messages.findLastIndex ? messages.findLastIndex(item => item.mark) + 1 : messages.map(item => Boolean(item.mark)).lastIndexOf(true) + 1).filter(item => item.text).map(({ role, text, steps }) => ({ role, text, steps }));
  const job = live = { text: '', steps: [], stop: new AbortController() };
  box.value = ''; grow(); draw(); talk.scrollTop = talk.scrollHeight;
  let ended = null, problem = '', help = false;
  try {
    const response = await call(`${API}/try`, { method: 'POST', stream: true, signal: job.stop.signal, headers: { Accept: 'text/event-stream' }, body: JSON.stringify({ rules, messages: sent }) });
    for await (const event of events(response)) {
      if (event.help) help = true; else if (event.text) job.text += event.text; else if (event.step) job.steps.push(event.step); else if (event.clear) job.text = ''; else ended = event;
      later();
    }
    if (!ended) problem = t('offline');
  } catch (error) { if (!job.stop.signal.aborted) problem = error.code || error.message ? error.message : t('offline'); }
  if (live !== job) return;
  live = null;
  if (help) messages.push({ note: t('r.help') });
  if (job.text.trim()) messages.push({ role: 'assistant', text: job.text.trim(), steps: job.steps, coded: ended?.coded, cut: job.stop.signal.aborted ? 'stopped' : problem ? 'lost' : ended?.cut });
  else if (!job.stop.signal.aborted) messages.push({ problem: ended?.error ? problemText(ended.error) || t('error.FAILED') : problem || t('error.FAILED') });
  draw(); talk.scrollTop = talk.scrollHeight;
}
function grow() { box.style.height = 'auto'; box.style.height = `${Math.min(box.scrollHeight + 2, 160)}px`; buttons(); }
const submit = () => { const text = box.value.trim(); if (text && !live) void ask(text); };
box.addEventListener('input', grow);
box.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.shiftKey && !matchMedia('(pointer: coarse)').matches && !event.isComposing && event.keyCode !== 229) { event.preventDefault(); submit(); } });
$('ask').addEventListener('submit', event => { event.preventDefault(); submit(); });
go.addEventListener('click', event => { if (live) { event.preventDefault(); live.stop.abort(); } });
talk.addEventListener('click', event => { const name = event.target.closest('[data-try]')?.dataset.try; if (name && !live) void ask(t(`r.try.${name}`)); });
$('fresh').addEventListener('click', () => { live?.stop.abort(); live = null; messages = []; draw(); box.focus(); });

const fit = () => document.documentElement.style.setProperty('--tall', `${Math.round(window.visualViewport?.height || innerHeight)}px`);
window.visualViewport?.addEventListener('resize', fit); addEventListener('resize', fit); fit();
try {
  const data = await call(API);
  ({ limits, preset } = data);
  $('classes').innerHTML = data.classes.map(name => `<label><input type="checkbox" name="class" value="${name}">${name}</label>`).join('');
  for (const name of ['role', 'topics', 'rules']) form.elements[name].maxLength = limits[name];
  form.elements.daily.max = limits.daily;
  show(data.rules);
  box.placeholder = t('r.askHint'); box.setAttribute('aria-label', t('askLabel'));
  form.hidden = false; $('trial').hidden = false;
  state(); fitForm(); draw();
} catch (error) {
  $('failed').hidden = false;
  $('failed').innerHTML = `<div class="problem" role="alert"><p>${esc(error.message)}</p></div>`;
}
