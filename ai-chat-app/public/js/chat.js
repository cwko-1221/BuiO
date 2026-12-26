import { render } from './markdown.js?v=20261226-2';

const t = (key, vars) => window.BuiI18n.t(`ac.${key}`, vars);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const $ = id => document.getElementById(id);
const talk = $('talk'), box = $('text'), go = $('go'), side = $('chats');
// Questions about the school's own records, then things to write.
const LOOKUPS = [['pupil', 'person'], ['weak', 'target'], ['missing', 'warning'], ['exam', 'medal']];
const STARTS = [['plan', 'book'], ['sheet', 'pencil'], ['game', 'dice'], ['explain', 'bulb'], ['level', 'chart'], ['letter', 'letter'], ['comment', 'thumb'], ['polish', 'sparkle']];

let account = '', ready = false, chats = [], keep = 100;
let chat = null;            // { id, title, messages }
let live = null;            // the answer being written: { id, text, steps }
let turn = 0;               // goes up whenever another conversation is opened

async function api(path, options = {}) {
  let response;
  try {
    response = await fetch(`/api/ai-chat${path}`, { credentials: 'include', cache: 'no-store', ...options,
      headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(account ? { 'X-BuiO-Account': account } : {}), ...options.headers } });
  } catch { throw new Error(t('offline')); }
  if (response.status === 401) throw new Error(t('signIn'));
  if (options.stream && response.ok) return response;
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.success) throw Object.assign(new Error(data.message || t('error.FAILED')), data);
  return data;
}
let toastTimer;
function toast(message, bad = false) {
  let node = document.querySelector('.toast');
  if (!node) { node = document.createElement('div'); node.className = 'toast'; node.setAttribute('role', 'status'); document.body.append(node); }
  node.textContent = message; node.classList.toggle('bad', bad); node.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { node.hidden = true; }, bad ? 6000 : 2600);
}

// ---------------------------------------------------------------- past conversations
function drawList() {
  const day = 86400000, start = new Date().setHours(0, 0, 0, 0);
  const groups = [['today', []], ['week', []], ['older', []]];
  for (const row of chats) { const at = new Date(row.updatedAt).getTime(); groups[at >= start ? 0 : at >= start - 6 * day ? 1 : 2][1].push(row); }
  $('list').innerHTML = chats.length ? groups.filter(([, rows]) => rows.length).map(([name, rows]) => `<h2>${esc(t(name))}</h2><ul>${rows.map(row => `<li class="${row.id === chat?.id ? 'now' : ''}">
    <a href="#${row.id}" ${row.id === chat?.id ? 'aria-current="page"' : ''}>${esc(row.title)}</a><button type="button" data-remove="${row.id}" data-icon="trash" aria-label="${esc(t('remove'))}：${esc(row.title)}"></button></li>`).join('')}</ul>`).join('') : `<p class="none">${esc(t('noChats'))}</p>`;
}
function showSide(open) { side.classList.toggle('open', open); $('veil').hidden = !open; $('openChats').setAttribute('aria-expanded', String(open)); }

// ---------------------------------------------------------------- the conversation
const isLive = () => Boolean(live && chat && live.id === chat.id);
const canSend = () => ready && !live && Boolean(box.value.trim());
function buttons() {
  const stopping = isLive();
  go.dataset.icon = stopping ? 'stop' : 'send';
  go.type = stopping ? 'button' : 'submit';
  go.setAttribute('aria-label', t(stopping ? 'stop' : 'send'));
  go.classList.toggle('stop', stopping);
  go.disabled = stopping ? false : !canSend();
}
// What was looked up for an answer, so that a teacher can see where it comes from.
function stepsHtml(steps, coded) {
  if (!steps?.length) return '';
  return `<p class="steps"><span>${esc(t('looked'))}</span>${steps.map(({ name, who }) => `<b>${esc(t(`tool.${name}`))}${who ? `<small>${esc(who)}</small>` : ''}</b>`).join('')}${coded ? `<em data-icon="lock">${esc(t('coded'))}</em>` : ''}</p>`;
}
const action = (name, icon, label, extra = '') => `<button type="button" class="quiet" data-do="${name}" data-icon="${icon}" ${extra}>${esc(t(label))}</button>`;
function answerHtml(message, i, last) {
  const cut = message.cut ? `<p class="cut">${esc(t(`cut.${message.cut}`))}</p>` : '';
  return `<article class="answer" aria-label="${esc(t('ai'))}">${stepsHtml(message.steps, message.coded)}<div class="words">${render(message.text)}</div>${cut}
    <div class="tools">${message.cut && last ? action('more', 'pencil', 'more') : ''}${action('copy', 'copy', 'copy', `data-i="${i}"`)}${last ? action('again', 'redo', 'again') : ''}</div></article>`;
}
const cards = rows => `<div class="starts">${rows.map(([name, icon]) => `<button type="button" data-start="${name}"><i data-icon="${icon}"></i><span><b>${esc(t(`${name}.name`))}</b><small>${esc(t(`${name}.about`))}</small></span></button>`).join('')}</div>`;
function draw() {
  if (!chat) {
    talk.innerHTML = `<section class="start"><h2>${esc(t('hello'))}</h2><p>${esc(t('helloNote'))}</p>${ready ? '' : `<p class="problem">${esc(t('notReady'))}</p>`}
      <h3>${esc(t('lookupsTitle'))}</h3>${cards(LOOKUPS)}<h3>${esc(t('startsTitle'))}</h3>${cards(STARTS)}</section>`;
  } else {
    const { messages } = chat, last = messages.length - 1;
    talk.innerHTML = `<div class="messages">${messages.map((message, i) => message.role === 'user'
      ? `<article class="question" aria-label="${esc(t('you'))}">${esc(message.text)}</article>` : answerHtml(message, i, i === last && !isLive())).join('')}
      ${isLive() ? `<article class="answer live" aria-label="${esc(t('ai'))}"><div id="liveSteps"></div><div class="words" id="live"></div></article>`
    : messages[last]?.role === 'user' ? `<div class="problem" role="alert"><p>${esc(chat.problem || t('noAnswer'))}</p>${action('again', 'redo', 'retry')}</div>` : ''}</div>`;
    if (isLive()) paint();
  }
  buttons();
}
// The page follows the words down, unless the reader has scrolled up.
let follow = true;
talk.addEventListener('scroll', () => { follow = talk.scrollHeight - talk.scrollTop - talk.clientHeight < 60; }, { passive: true });
const down = () => { if (follow) talk.scrollTop = talk.scrollHeight; };
let painting = 0;
function paint() {
  painting = 0;
  const node = $('live');
  if (!node || !live) return;
  const steps = stepsHtml(live.steps), above = $('liveSteps');
  if (above.dataset.shown !== String(live.steps?.length || 0)) { above.innerHTML = steps; above.dataset.shown = live.steps?.length || 0; }
  if (live.text) node.innerHTML = render(live.text);
  else node.innerHTML = `<p class="thinking"><span></span><span></span><span></span>${esc(t(live.waiting ? 'writing' : live.steps?.length ? 'reading' : 'thinking'))}</p>`;
  down();
}
// Drawing at most a dozen times a second is enough to read, and light on a tablet.
const later = () => { if (!painting) painting = setTimeout(paint, 80); };

async function* events(response) {
  const decoder = new TextDecoder();
  let left = '';
  const take = function* (rows) { for (const row of rows) if (row.startsWith('data:')) { try { yield JSON.parse(row.slice(5)); } catch { /* half a line */ } } };
  if (!response.body?.getReader) { yield* take((await response.text()).split('\n')); return; }
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    left += decoder.decode(value, { stream: true });
    const rows = left.split('\n');
    left = rows.pop();
    yield* take(rows);
  }
  yield* take([left]);
}

async function ask(text, again = false) {
  const mine = turn, before = chat && { ...chat, messages: [...chat.messages] };
  if (chat) { delete chat.problem; if (again) while (chat.messages[chat.messages.length - 1]?.role === 'assistant') chat.messages.pop(); else chat.messages.push({ role: 'user', text }); }
  else chat = { id: '', title: text, messages: [{ role: 'user', text }] };
  const here = chat, job = live = { id: chat.id, text: '', steps: [] };
  if (!again) { box.value = ''; grow(); }
  follow = true;
  draw(); down();
  let ended = null;
  try {
    const response = await api('/send', { method: 'POST', stream: true, headers: { Accept: 'text/event-stream' }, body: JSON.stringify({ chat: here.id || null, ...(again ? { again: true } : { text }) }) });
    for await (const event of events(response)) {
      if (event.chat) {
        here.id = job.id = event.chat.id; here.title = event.chat.title;
        chats = [{ ...event.chat, updatedAt: new Date().toISOString() }, ...chats.filter(row => row.id !== here.id)].slice(0, keep);
        if (turn === mine) history.replaceState(null, '', `#${here.id}`);
        drawList();
      } else if (event.text) { job.text += event.text; later(); } else if (event.step) { job.steps.push(event.step); later(); } else if (event.clear) { job.text = ''; later(); } else ended = event;
    }
  } catch (error) {
    if (!job.id || !error.message || error.code) {
      // Nothing was kept: put the words back so that they are not lost.
      if (live === job) live = null;
      if (turn !== mine) return;
      chat = before;
      if (!again) { box.value = text; grow(); }
      draw();
      toast(error.message, true);
      return;
    }
  }
  if (live === job) live = null;
  if (!ended) { if (turn === mine) await rejoin(here.id); else buttons(); return; }
  if (job.text.trim()) here.messages.push({ role: 'assistant', text: job.text.trim(), steps: job.steps, coded: ended.coded, ...(ended.cut ? { cut: ended.cut } : {}) });
  if (ended.error) { const key = `error.${ended.error}`; here.problem = t(key) === `ac.${key}` ? t('error.FAILED') : t(key); }
  if (turn === mine) { const stay = talk.scrollTop; draw(); if (follow) down(); else talk.scrollTop = stay; } else buttons();
}

// The answer goes on being written on the server when the connection drops or the
// tablet sleeps. Look again until it is there.
async function rejoin(id) {
  const mine = turn;
  for (let misses = 0; turn === mine && misses < 5;) {
    try {
      const data = await api(`/${id}`);
      if (turn !== mine) return;
      chat = data.chat;
      if (!data.busy) { if (live?.rejoined) live = null; draw(); down(); return; }
      misses = 0;
      if (!live) { live = { id, text: data.text, steps: data.steps, rejoined: true, waiting: true }; draw(); } else { live.text = data.text; live.steps = data.steps; later(); }
    } catch (error) {
      if (error.code === 'NO_CHAT') { location.hash = ''; return; }
      misses++;
    }
    await new Promise(resolve => setTimeout(resolve, 1500));
  }
  if (live?.rejoined) live = null;
  if (turn === mine) { if (chat) chat.problem = t('offline'); draw(); } else buttons();
}

// ---------------------------------------------------------------- opening
async function open() {
  const id = location.hash.slice(1);
  if (chat && id === chat.id) return;
  turn++;
  if (live?.rejoined) live = null;
  showSide(false);
  if (!id) { chat = null; draw(); drawList(); talk.scrollTop = 0; return; }
  const mine = turn;
  // Going back to the conversation that is still being written.
  try {
    const data = await api(`/${id}`);
    if (turn !== mine) return;
    chat = data.chat;
    follow = true;
    if (data.busy) { live = null; draw(); drawList(); void rejoin(id); return; }
    draw(); drawList(); talk.scrollTop = talk.scrollHeight;
  } catch (error) { if (turn === mine) { toast(error.message, true); chat = null; history.replaceState(null, '', location.pathname); draw(); drawList(); } }
}
addEventListener('hashchange', open);

// ---------------------------------------------------------------- writing
const touch = matchMedia('(pointer: coarse)').matches;
function grow() { box.style.height = 'auto'; box.style.height = `${Math.min(box.scrollHeight + 2, Math.max(120, innerHeight * 0.36))}px`; buttons(); }
const blank = from => { const at = box.value.indexOf('〔', from), end = box.value.indexOf('〕', at); return at >= 0 && end > at ? [at, end + 1] : null; };
function select([from, to]) { box.focus(); box.setSelectionRange(from, to); }
box.addEventListener('input', grow);
box.addEventListener('keydown', event => {
  if (event.key === 'Tab' && !event.shiftKey) { const next = blank(box.selectionEnd) || (box.selectionEnd ? blank(0) : null); if (next && !(next[0] === box.selectionStart && next[1] === box.selectionEnd)) { event.preventDefault(); select(next); } }
  // While a Chinese input method is choosing characters, Enter belongs to it.
  if (event.key === 'Enter' && !event.shiftKey && !touch && !event.isComposing && event.keyCode !== 229) { event.preventDefault(); if (!live) $('ask').requestSubmit ? $('ask').requestSubmit() : submit(); }
});
// One tap on a marked part chooses all of it, ready to be typed over.
box.addEventListener('click', () => {
  const at = box.selectionStart;
  if (at !== box.selectionEnd) return;
  const from = box.value.lastIndexOf('〔', at), to = box.value.indexOf('〕', from);
  if (from >= 0 && to >= at && from < at) box.setSelectionRange(from, to + 1);
});
function submit() {
  if (!canSend()) return;
  const paste = /〔(?:在這裏貼上文字|Paste the text here)〕/.exec(box.value);
  if (paste) { select([paste.index, paste.index + paste[0].length]); toast(t('fillFirst')); return; }
  const text = box.value.replace(/[〔〕]/g, '').trim();
  if (text.length > 8000) { toast(t('tooLong'), true); return; }
  if (touch) box.blur();
  void ask(text);
}
$('ask').addEventListener('submit', event => { event.preventDefault(); submit(); });
go.addEventListener('click', event => {
  if (!isLive()) return;
  event.preventDefault();
  go.disabled = true;
  api('/stop', { method: 'POST' }).catch(error => { toast(error.message, true); buttons(); });
});

async function copy(node) {
  // Both forms: tables and headings stay in Word, plain words go everywhere else.
  const copyOf = node.cloneNode(true);
  for (const table of copyOf.querySelectorAll('table')) { table.setAttribute('border', '1'); table.style.borderCollapse = 'collapse'; }
  const html = copyOf.innerHTML, plain = node.innerText;
  try {
    if (window.ClipboardItem && navigator.clipboard?.write) await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([plain], { type: 'text/plain' }) })]);
    else await navigator.clipboard.writeText(plain);
    toast(t('copied'));
  } catch {
    const range = document.createRange(); range.selectNodeContents(node);
    const chosen = getSelection(); chosen.removeAllRanges(); chosen.addRange(range);
    if (document.execCommand('copy')) { chosen.removeAllRanges(); toast(t('copied')); } else toast(t('copyFailed'), true);
  }
}
talk.addEventListener('click', event => {
  const start = event.target.closest('[data-start]');
  if (start) { box.value = t(`${start.dataset.start}.text`); grow(); const first = blank(0); if (first) select(first); return; }
  const button = event.target.closest('[data-do]');
  if (!button) return;
  if (button.dataset.do === 'copy') { void copy(button.closest('.answer').querySelector('.words')); return; }
  if (live) return;
  if (button.dataset.do === 'again') void ask('', true);
  if (button.dataset.do === 'more') { const keepDraft = box.value; void ask(t('moreText')); box.value = keepDraft; grow(); }
});
side.addEventListener('click', async event => {
  const remove = event.target.closest('[data-remove]');
  if (!remove) { if (event.target.closest('a')) showSide(false); return; }
  const row = chats.find(item => item.id === remove.dataset.remove);
  if (!row || !confirm(t('removeAsk', { title: row.title }))) return;
  try {
    await api(`/${row.id}`, { method: 'DELETE' });
    chats = chats.filter(item => item !== row);
    if (chat?.id === row.id) fresh(); else drawList();
  } catch (error) { toast(error.message, true); }
});
function fresh() { history.pushState(null, '', location.pathname); chat = chat ? { id: ' ' } : null; void open(); if (!touch) box.focus(); }
$('newChat').onclick = fresh;
$('openChats').onclick = () => showSide(!side.classList.contains('open'));
$('veil').onclick = () => showSide(false);
addEventListener('keydown', event => { if (event.key === 'Escape') showSide(false); });
addEventListener('popstate', open);

// An on-screen keyboard covers the page without making it shorter.
const fit = () => document.documentElement.style.setProperty('--tall', `${Math.round(window.visualViewport?.height || innerHeight)}px`);
window.visualViewport?.addEventListener('resize', () => { fit(); down(); });
addEventListener('resize', fit);
fit();

try {
  const data = await api('/');
  ({ account, ready, chats, keep } = data);
  $('keep').textContent = t('keepNote', { n: keep });
  box.placeholder = t('ask'); box.setAttribute('aria-label', t('askLabel'));
  $('ask').hidden = false;
  grow(); drawList();
  if (location.hash.length > 1) await open(); else draw();
  if (!touch) box.focus();
} catch (error) {
  talk.innerHTML = `<div class="problem" role="alert"><p>${esc(error.message)}</p><button type="button" class="quiet" data-icon="redo">${esc(t('retry'))}</button></div>`;
  talk.querySelector('button').onclick = () => location.reload();
}
