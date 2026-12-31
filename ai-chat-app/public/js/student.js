import { shrink, cover } from './pictures.js?v=20261226-1';
// The pupils' page: ask, and be led to the answer. What a pupil may ask is decided on the server.
import { render } from './markdown.js?v=20261226-4';
import { t, esc, $, call, events, thinking, problemText, toast } from './core.js?v=20261226-1';
import { helpHtml, questionHtml, answerHtml, byDay, frame } from './pupil-talk.js?v=20261227-1';

const talk = $('talk'), box = $('text'), go = $('go');
const STARTS = [['hint', 'pencil'], ['picture', 'camera'], ['why', 'bulb'], ['word', 'letter'], ['write', 'book'], ['practice', 'target']];
let account = '', ready = false, chats = [], left = null, most = 1000;
let chat = null;            // { id, title, messages, problem }
let live = null;            // the answer being written: { id, text }
let turn = 0;               // goes up whenever another conversation is opened

let photo = '', reading = false;
function preview(value) {
  photo = value;
  $('photoDraft').hidden = !photo;
  if (photo) $('photoPreview').src = photo;
  else $('photoPreview').removeAttribute('src');
  buttons();
}
$('addPhoto').onclick = () => $('choosePhoto').click();
$('choosePhoto').onchange = async event => {
  const file = event.target.files[0], mine = turn;
  event.target.value = '';
  if (!file || live || reading) return;
  reading = true; buttons();
  try {
    const jpeg = await shrink(file);
    if (mine === turn) preview(jpeg);
  } catch (error) { toast(error.message, true); }
  finally { reading = false; buttons(); }
};
$('dropPhoto').onclick = () => preview('');
$('coverPhoto').onclick = async () => {
  const original = photo;
  try { const masked = await cover(original); if (masked && photo === original) preview(masked); }
  catch (error) { toast(error.message, true); }
};

const api = (path, options) => call(`/api/ai-chat${path}`, options, account);
let follow = true;
talk.addEventListener('scroll', () => { follow = talk.scrollHeight - talk.scrollTop - talk.clientHeight < 60; }, { passive: true });
const down = () => { if (follow) talk.scrollTop = talk.scrollHeight; };
const showSide = frame(down);

function drawList() {
  $('list').innerHTML = chats.length ? byDay(chats).map(([name, rows]) => `<h2>${esc(t(name))}</h2><ul>${rows.map(row => `<li class="${row.id === chat?.id ? 'now' : ''}"><a href="#${row.id}" ${row.id === chat?.id ? 'aria-current="page"' : ''}>${esc(row.title)}</a></li>`).join('')}</ul>`).join('') : `<p class="none">${esc(t('noChats'))}</p>`;
}
const isLive = () => Boolean(live && chat && live.id === chat.id);
function buttons() {
  const stopping = isLive();
  go.dataset.icon = stopping ? 'stop' : 'send';
  go.type = stopping ? 'button' : 'submit';
  go.setAttribute('aria-label', t(stopping ? 'stop' : 'send'));
  go.classList.toggle('stop', stopping);
  // A pupil with no questions left may still write: a call for help is always taken in.
  $('addPhoto').disabled = !ready || Boolean(live) || reading;
  go.disabled = stopping ? false : !ready || Boolean(live) || reading || (!box.value.trim() && !photo);
  $('left').hidden = left === null;
  $('left').textContent = left === null ? '' : left ? t('p.left', { n: left }) : t('p.none');
  $('left').classList.toggle('low', left !== null && left <= 2);
}
function draw() {
  if (!chat) {
    talk.innerHTML = `<section class="start"><h2>${esc(t('p.hello'))}</h2><p>${esc(t('p.helloNote'))}</p>${ready ? '' : `<p class="problem">${esc(t('p.notReady'))}</p>`}
      ${ready && left !== 0 ? `<div class="starts">${STARTS.map(([name, icon]) => `<button type="button" data-start="${name}"><i data-icon="${icon}"></i><span><b>${esc(t(`p.${name}.name`))}</b><small>${esc(t(`p.${name}.about`))}</small></span></button>`).join('')}</div>` : ''}</section>`;
  } else {
    const { messages } = chat, last = messages.length - 1;
    talk.innerHTML = `<div class="messages">${messages.map(message => message.role === 'user' ? questionHtml(message) + (message.help ? helpHtml() : '') : answerHtml(message)).join('')}
      ${isLive() ? `<article class="answer live" aria-label="${esc(t('ai'))}"><div class="words" id="live"></div></article>`
    : messages[last]?.role === 'user' ? `<div class="problem" role="alert"><p>${esc(chat.problem || t('noAnswer'))}</p>${left === 0 ? '' : `<button type="button" class="quiet" data-again data-icon="redo">${esc(t('retry'))}</button>`}</div>` : ''}</div>`;
    if (isLive()) paint();
  }
  buttons();
}
let painting = 0;
function paint() {
  painting = 0;
  if (!live || !$('live')) return;
  $('live').innerHTML = live.text ? render(live.text) : thinking('thinking');
  down();
}
const later = () => { if (!painting) painting = setTimeout(paint, 80); };

async function ask(text, again = false) {
  const attachment = again ? '' : photo;
  const mine = turn, before = chat && { ...chat, messages: [...chat.messages] };
  if (chat) { delete chat.problem; if (!again) chat.messages.push({ role: 'user', text }); } else chat = { id: '', title: text, messages: [{ role: 'user', text }] };
  const here = chat, job = live = { id: chat.id, text: '' };
  if (!again) { box.value = ''; preview(''); grow(); }
  follow = true;
  draw(); down();
  let ended = null;
  try {
    const response = await api('/send', { method: 'POST', stream: true, headers: { Accept: 'text/event-stream' }, body: JSON.stringify({ chat: here.id || null, ...(again ? { again: true } : { text, ...(attachment ? { pictures: [attachment] } : {}) }) }) });
    for await (const event of events(response)) {
      if (event.chat) {
        here.id = job.id = event.chat.id; here.title = event.chat.title;
        chats = [{ ...event.chat, updatedAt: new Date().toISOString() }, ...chats.filter(row => row.id !== here.id)];
        if (turn === mine) history.replaceState(null, '', `#${here.id}`);
        drawList();
      } else if (event.help) { here.messages.filter(message => message.role === 'user').pop().help = true; if (turn === mine) { draw(); down(); } } else if (event.text) { job.text += event.text; later(); } else if (event.clear) { job.text = ''; later(); } else ended = event;
    }
  } catch (error) {
    if (!job.id || !error.message || error.code) {
      // Nothing was kept: put the words back so that they are not lost.
      if (live === job) live = null;
      if (error.code === 'DAILY') left = 0;
      if (turn !== mine) return;
      chat = before;
      if (!again) { box.value = text; preview(attachment); grow(); }
      draw();
      toast(error.message, true);
      return;
    }
  }
  if (live === job) live = null;
  if (!ended) { if (turn === mine) await rejoin(here.id); else buttons(); return; }
  if (Number.isInteger(ended.left)) left = ended.left;
  if (job.text.trim()) here.messages.push({ role: 'assistant', text: job.text.trim(), ...(ended.cut ? { cut: ended.cut } : {}) });
  if (ended.error) here.problem = problemText(ended.error, ended) || t('error.FAILED');
  if (turn === mine) { const stay = talk.scrollTop; draw(); if (follow) down(); else talk.scrollTop = stay; } else buttons();
}

// The answer goes on being written on the server when the tablet sleeps. Look again until it is there.
async function rejoin(id) {
  const mine = turn;
  for (let misses = 0; turn === mine && misses < 5;) {
    try {
      const data = await api(`/${id}`);
      if (turn !== mine) return;
      chat = data.chat;
      if (!data.busy) {
        if (live?.rejoined) live = null;
        ({ left } = await api('/').catch(() => ({ left })));
        if (turn === mine) { draw(); down(); }
        return;
      }
      misses = 0;
      if (!live) { live = { id, text: data.text, rejoined: true }; draw(); } else { live.text = data.text; later(); }
    } catch (error) {
      if (error.code === 'NO_CHAT') { location.hash = ''; return; }
      misses++;
    }
    await new Promise(resolve => setTimeout(resolve, 1500));
  }
  if (live?.rejoined) live = null;
  if (turn === mine) { if (chat) chat.problem = t('offline'); draw(); } else buttons();
}

async function open() {
  const id = location.hash.slice(1);
  if (chat && id === chat.id) return;
  const mine = ++turn;
  preview('');
  if (live?.rejoined) live = null;
  showSide(false);
  if (!id) { chat = null; draw(); drawList(); talk.scrollTop = 0; return; }
  try {
    const data = await api(`/${id}`);
    if (turn !== mine) return;
    chat = data.chat; follow = true;
    if (data.busy) { live = null; draw(); drawList(); void rejoin(id); return; }
    draw(); drawList(); talk.scrollTop = talk.scrollHeight;
  } catch (error) { if (turn === mine) { toast(error.message, true); chat = null; history.replaceState(null, '', location.pathname); draw(); drawList(); } }
}
addEventListener('hashchange', open);
addEventListener('popstate', open);

const touch = matchMedia('(pointer: coarse)').matches;
function grow() { box.style.height = 'auto'; box.style.height = `${Math.min(box.scrollHeight + 2, Math.max(120, innerHeight * 0.36))}px`; buttons(); }
box.addEventListener('input', grow);
box.addEventListener('keydown', event => {
  // While a Chinese input method is choosing characters, Enter belongs to it.
  if (event.key === 'Enter' && !event.shiftKey && !touch && !event.isComposing && event.keyCode !== 229) { event.preventDefault(); submit(); }
});
// One tap on a marked part chooses all of it, ready to be typed over.
box.addEventListener('click', () => {
  const at = box.selectionStart, from = box.value.lastIndexOf('〔', at), to = box.value.indexOf('〕', from);
  if (at === box.selectionEnd && from >= 0 && to >= at && from < at) box.setSelectionRange(from, to + 1);
});
function submit() {
  if (go.disabled || live) return;
  const text = box.value.replace(/[〔〕]/g, '').trim();
  if (!text && !photo) return;
  if (touch) box.blur();
  void ask(text || t('p.photoAsk'));
}
$('ask').addEventListener('submit', event => { event.preventDefault(); submit(); });
go.addEventListener('click', event => {
  if (!isLive()) return;
  event.preventDefault();
  go.disabled = true;
  api('/stop', { method: 'POST' }).catch(error => { toast(error.message, true); buttons(); });
});
talk.addEventListener('click', event => {
  const start = event.target.closest('[data-start]');
  if (start && ready && left !== 0 && !live) {
    if (start.dataset.start === 'picture') {
      // Use the existing picker. Cancelling it must leave the draft alone.
      if (!photo) $('addPhoto').click();
      else box.focus();
      return;
    }
    box.value = t(`p.${start.dataset.start}.text`); grow(); box.focus();
    const from = box.value.indexOf('〔'); if (from >= 0) box.setSelectionRange(from, box.value.indexOf('〕') + 1);
  } else if (event.target.closest('[data-again]') && !live) void ask('', true);
});
$('newChat').onclick = () => { history.pushState(null, '', location.pathname); chat = chat ? { id: ' ' } : null; void open(); if (!touch) box.focus(); };

addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
try {
  const data = await api('/');
  if (data.role !== 'student') {
    // Do not draw a teacher's cards from a pupil's session, or vice versa.
    if (!location.search.includes('refreshRole')) location.replace('/ai-chat?refreshRole=1');
    throw new Error(t('signIn'));
  }
  ({ account, ready, chats, left, most } = data);
  box.maxLength = most;
  box.placeholder = t('p.ask'); box.setAttribute('aria-label', t('askLabel'));
  $('ask').hidden = false;
  grow(); drawList();
  if (location.hash.length > 1) await open(); else draw();
  if (!touch) box.focus();
} catch (error) {
  talk.innerHTML = `<div class="problem" role="alert"><p>${esc(error.message)}</p><button type="button" class="quiet" data-icon="redo">${esc(t('retry'))}</button></div>`;
  talk.querySelector('button').onclick = () => location.reload();
}
