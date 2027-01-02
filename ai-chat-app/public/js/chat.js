import { t, esc, $, call, events, thinking, problemText, toast } from './core.js?v=20261226-1';
import { renderAnswer, pagesIn, openGame, closeGame } from './games.js?v=20261226-2';
import { workHtml, filesHtml, openFile, openedFile, closeFile, setNotes, onFile } from './files.js?v=20270102-1';
import { shrink, cover, view } from './pictures.js?v=20261227-9';
import { PAPERS, isPaper, readPaper, papersHtml, waitingHtml } from './papers.js?v=20261227-6';
import { cite, sourcesHtml, sourcesCopy } from './sources.js?v=20261227-7';
import { askHtml, setAsking } from './asking.js?v=20261227-16';
import { setModels, withPictures, chosenModel, modelName, chosenArt, forWork, modelCare, thinkingOn } from './models.js?v=20270102-1';

const talk = $('talk'), box = $('text'), go = $('go'), side = $('chats');
// Questions about the school's own records, then things to write.
const LOOKUPS = [['pupil', 'person'], ['weak', 'target'], ['missing', 'warning'], ['exam', 'medal']];
// Handed to the agent, which makes a file.
const MAKES = [['deck', 'chart'], ['lesson', 'book'], ['show', 'play'], ['paper', 'file'], ['tracker', 'number']];
const STARTS = [['paperread', 'file'], ['plan', 'book'], ['sheet', 'pencil'], ['photo', 'image'], ['web', 'radar'], ['play', 'play'], ['game', 'dice'], ['explain', 'bulb'], ['level', 'chart'], ['letter', 'letter'], ['comment', 'thumb'], ['polish', 'sparkle']];

let account = '', ready = false, makes = false, chats = [], keep = 100;
let chat = null;            // { id, title, messages }
let live = null;            // the answer being written: { id, text, steps }
let photos = [];            // data addresses of the pictures to go with the next question
const PHOTOS = 4;
let papers = [];            // files to go with it, already read; `reading`: not yet
let mode = 'chat';          // 'work': the agent, which plans, calculates and makes files
let turn = 0;               // goes up whenever another conversation is opened

const api = (path, options) => call(`/api/ai-chat${path}`, options, account);
function providerNote() {
  const care = modelCare();
  $('modelCare').hidden = !care; $('modelCare').textContent = care && t(care);
  $('chatNote').hidden = Boolean(care);
}

function modelChanged() {
  providerNote();
  tray();
}

/** Chosen by the teacher, and kept with each conversation. */
function setMode(value) {
  mode = makes && value === 'work' ? 'work' : 'chat';
  document.querySelector(`#modes [value="${mode}"]`).checked = true;
  $('modeNote').hidden = mode !== 'work';
  forWork(mode === 'work');
  providerNote();
  box.placeholder = t(mode === 'work' ? 'mode.ask' : 'ask');
}
const modeOf = messages => (messages.filter(message => message.role === 'user').pop()?.work ? 'work' : 'chat');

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
const canSend = () => ready && !live && !papers.some(paper => paper.reading) && Boolean(box.value.trim() || photos.length || papers.length);
function buttons() {
  withPictures(photos.length > 0 || Boolean(chat?.messages?.some(message => message.pictures?.length)));
  const stopping = isLive();
  go.dataset.icon = stopping ? 'stop' : 'send';
  go.type = stopping ? 'button' : 'submit';
  go.setAttribute('aria-label', t(stopping ? 'stop' : 'send'));
  go.classList.toggle('stop', stopping);
  go.disabled = stopping ? false : !canSend();
}
const action = (name, icon, label, extra = '') => `<button type="button" class="quiet" data-do="${name}" data-icon="${icon}" ${extra}>${esc(t(label))}</button>`;
// Pictures just sent are still here; those of an opened conversation come from the server.
const source = picture => (/^data:/.test(picture) ? picture : `/api/ai-chat/${chat.id}/pictures/${picture}`);
const questionHtml = ({ text, pictures, papers: files }) => `<article class="question" aria-label="${esc(t('you'))}">${pictures?.length ? `<span class="shots">${pictures.map(picture => `<button type="button" data-view aria-label="${esc(t('photo.view'))}"><img src="${esc(source(picture))}" alt=""></button>`).join('')}</span>` : ''}${papersHtml(files)}${esc(text)}</article>`;
/** The version each file of this conversation has now. */
const newest = () => { const found = {}; for (const file of [...chat.messages, ...(isLive() ? [live] : [])].flatMap(message => message.files || [])) found[file.id] = Math.max(found[file.id] || 0, file.version); return found; };
function answerHtml(message, i, last) {
  // Questions still open are a card to fill in; once answered only their first line stays.
  if (message.ask) return `<article class="answer" aria-label="${esc(t('ai'))}"><div class="words" data-i="${i}">${renderAnswer(message.text)}</div>${last ? askHtml(message.ask, `${chat.id}/${i}`) : ''}</article>`;
  const half = message.cut && pagesIn(message.text).some(page => !page.done);
  const cut = message.cut ? `<p class="cut">${esc(t(`cut.${message.cut}`))}</p>` : '';
  return `<article class="answer" aria-label="${esc(t('ai'))}">${workHtml(message)}<div class="words" data-i="${i}">${cite(renderAnswer(message.text), message.sources)}</div>${filesHtml(message, false, newest())}${sourcesHtml(message)}${cut}
    <div class="tools">${message.cut && last ? action(half ? 'shorter' : 'more', 'pencil', half ? 'game.retry' : 'more') : ''}${action('copy', 'copy', 'copy', `data-i="${i}"`)}${last ? action('again', 'redo', 'again') : ''}${modelName(message.model) ? `<small class="by">${esc(t('model.by', { name: modelName(message.model) + (['glm', 'nemotron', 'gemma31', 'gemini'].includes(message.model) && message.thinking !== undefined ? ' · ' + t(message.thinking ? 'model.thinkOn' : 'model.thinkOff') : '') }))}</small>` : ''}</div></article>`;
}
const cards = rows => `<div class="starts">${rows.map(([name, icon]) => `<button type="button" data-start="${name}"><i data-icon="${icon}"></i><span><b>${esc(t(`${name}.name`))}</b><small>${esc(t(`${name}.about`))}</small></span></button>`).join('')}</div>`;
function draw() {
  if (!chat) {
    talk.innerHTML = `<section class="start"><h2>${esc(t('hello'))}</h2><p>${esc(t('helloNote'))}</p>${ready ? '' : `<p class="problem">${esc(t('notReady'))}</p>`}
      <h3>${esc(t('lookupsTitle'))}</h3>${cards(LOOKUPS)}${makes ? `<h3>${esc(t('makesTitle'))}</h3>${cards(MAKES)}` : ''}<h3>${esc(t('startsTitle'))}</h3>${cards(makes ? STARTS : STARTS.slice(1))}</section>`;
  } else {
    const { messages } = chat, last = messages.length - 1;
    talk.innerHTML = `<div class="messages">${messages.map((message, i) => message.role === 'user'
      ? questionHtml(message) : answerHtml(message, i, i === last && !isLive())).join('')}
      ${isLive() ? `<article class="answer live" aria-label="${esc(t('ai'))}"><div id="liveSteps"></div><div class="words" id="live"></div><div id="liveFiles"></div></article>`
    : chat.needsWork ? `<div class="offer" role="alert"><p><b>${esc(t('mode.offer'))}</b> ${esc(t('mode.offerNote'))}</p>${action('work', 'sparkle', 'mode.useWork')}${action('plain', 'chat', 'mode.stay')}</div>`
    : messages[last]?.role === 'user' ? `<div class="problem" role="alert"><p>${esc(chat.problem || t('noAnswer'))}</p>${action('again', 'redo', 'retry')}</div>` : ''}</div>`;
    if (isLive()) paint();
  }
  buttons();
}
// The page follows the words down, unless the reader has scrolled up.
let follow = true;
talk.addEventListener('scroll', () => { follow = talk.scrollHeight - talk.scrollTop - talk.clientHeight < 60; }, { passive: true });
// Questions to fill in are read from the top.
const down = () => { if (!follow || !chat) return; const card = talk.querySelector('.asking'); talk.scrollTop = card ? card.closest('.answer').offsetTop - talk.offsetTop - 12 : talk.scrollHeight; };
let painting = 0;
function paint() {
  painting = 0;
  const node = $('live');
  if (!node || !live) return;
  const above = $('liveSteps'), below = $('liveFiles'), next = live.plan?.find(item => !item.done);
  for (const [part, html] of [[above, workHtml(live)], [below, filesHtml(live, true)]]) if (part.shown !== html) { part.innerHTML = html; part.shown = html; }
  if (live.text) node.innerHTML = cite(renderAnswer(live.text, true), live.sources);
  else if (next) node.innerHTML = `<p class="thinking"><span></span><span></span><span></span>${esc(t('doing', { step: next.text }))}</p>`;
  else if (live.fallback) node.innerHTML = `<p class="thinking" role="status">${esc(t('google.fallback', { name: modelName(live.fallback) || live.fallback }))}</p>`;
  else node.innerHTML = thinking(live.waiting ? 'writing' : live.files?.length ? 'checking' : live.steps?.length ? 'reading' : live.slowGoogle ? 'google.wait' : 'thinking');
  down();
}
/** On a wide screen a new file is shown beside the conversation while it is being worked on. */
onFile(file => { const message = chat?.messages.findLast(item => item.files?.some(one => one.id === file.id)); if (message) { message.files = message.files.map(one => (one.id === file.id ? file : one)); draw(); } });
function showFile(files, always) { const file = files?.[files.length - 1]; if (!file || (!always && innerWidth <= 960)) return; closeGame(); void openFile(file.id, account, true); }
// Drawing at most a dozen times a second is enough to read, and light on a tablet.
const later = () => { if (!painting) painting = setTimeout(paint, 80); };

async function ask(text, again = false, pictures = [], plain = false, files = [], wish = null) {
  const startedAt = performance.now();
  const work = mode === 'work';
  const mine = turn, before = chat && { ...chat, messages: [...chat.messages] };
  if (chat) { delete chat.problem; delete chat.needsWork; if (again) { while (chat.messages[chat.messages.length - 1]?.role === 'assistant') chat.messages.pop(); chat.messages[chat.messages.length - 1].work = work; } else chat.messages.push({ role: 'user', text, pictures, papers: files, work }); }
  else chat = { id: '', title: text, messages: [{ role: 'user', text, pictures, papers: files, work }] };
  const here = chat, job = live = { id: chat.id, text: '', steps: [] };
  const manualGoogle = !work && modelCare() === 'model.gemini.note';
  const waitNotice = manualGoogle && setTimeout(() => {
    if (live === job && !job.text) { job.slowGoogle = true; later(); }
  }, 8000);
  if (!again) { box.value = ''; photos = []; papers = []; tray(); grow(); }
  follow = true;
  draw(); down();
  let ended = null;
  try {
    const response = await api('/send', { method: 'POST', stream: true, headers: { Accept: 'text/event-stream' }, body: JSON.stringify({ chat: here.id || null, ...(again ? { again: true } : { text, pictures, papers: files.map(({ name, kind, count, cut, text: words }) => ({ name, kind, count, cut, text: words })) }), ...(wish ? { wish } : {}), model: chosenModel(), thinking: thinkingOn(), art: chosenArt(), work, plain }) });
    for await (const event of events(response)) {
      if (event.fallback) { job.fallback = event.fallback; later(); continue; }
      if (event.chat) {
        here.id = job.id = event.chat.id; here.title = event.chat.title;
        chats = [{ ...event.chat, updatedAt: new Date().toISOString() }, ...chats.filter(row => row.id !== here.id)].slice(0, keep);
        if (turn === mine) history.replaceState(null, '', `#${here.id}`);
        drawList();
      } else if (event.text) { job.text += event.text; later(); } else if (event.step) { job.steps.push(event.step); later(); } else if (event.sources) { job.sources = event.sources; later(); } else if (event.plan) { job.plan = event.plan; later(); } else if (event.files) { job.files = event.files; later(); if (turn === mine) { draw(); showFile(job.files); } } else if (event.clear) { job.text = ''; later(); } else ended = event;
    }
  } catch (error) {
    if (!job.id || !error.message || error.code) {
      // Nothing was kept: put the words back so that they are not lost.
      if (live === job) live = null;
      if (turn !== mine) return;
      chat = before;
      if (!again) { box.value = text; photos = pictures; papers = files; tray(); grow(); }
      draw();
      toast(error.message, true);
      return;
    }
  } finally { if (waitNotice) clearTimeout(waitNotice); }
  if (live === job) live = null;
  if (!ended) { if (turn === mine) await rejoin(here.id); else buttons(); return; }
  if (job.text.trim() || job.files?.length) here.messages.push({ role: 'assistant', text: job.text.trim(), ask: ended.ask, steps: job.steps, plan: job.plan, files: job.files, sources: ended.sources, check: ended.check, coded: ended.coded, model: ended.model, thinking: ended.thinking, ...(ended.cut ? { cut: ended.cut } : {}) });
  if (ended.error === 'NEEDS_WORK') here.needsWork = true;
  else if (job.fallback && ['AI_BUSY', 'AI_TIMEOUT', 'AI_UNREACHABLE'].includes(ended.error)) here.problem = t('google.exhausted');
  else if (manualGoogle && !job.fallback && ['AI_BUSY', 'AI_TIMEOUT'].includes(ended.error)) here.problem = t(ended.error === 'AI_BUSY' ? 'google.busy' : 'google.timeout');
  else if (ended.error) here.problem = problemText(ended.error) || t('error.FAILED');
  // A new game opens by itself; those in an old conversation wait to be asked for.
  const made = ended.done && !ended.cut && pagesIn(job.text).filter(page => page.done).pop();
  if (made && turn === mine) play(made.code);
  else if (turn === mine && ended.done && !ended.cut && !ended.error && performance.now() - startedAt >= 8000) {
    window.BuiSound?.play('saved');
  }
  if (turn === mine) { const stay = talk.scrollTop; draw(); if (follow) down(); else talk.scrollTop = stay; } else buttons();
}

// The class named in the questions (「小三」, P3, Primary 3) is offered first when it is given to pupils.
const gradeIn = messages => {
  for (const { role, text } of [...messages].reverse()) { const found = role === 'user' && /小([一二三四五六])|\bP\.?\s?([1-6])(?!\d)|\bPrimary ([1-6])\b/i.exec(text); if (found) return found[1] ? '一二三四五六'.indexOf(found[1]) + 1 : found[2] || found[3]; }
  return '';
};
const play = code => { closeFile(); openGame(code, problem => { if (!live) void ask(t('game.fixText', { problem })); }, { chat: chat.id, grade: gradeIn(chat.messages) }); };

// The answer goes on being written on the server when the connection drops or the
// tablet sleeps. Look again until it is there.
async function rejoin(id) {
  const mine = turn;
  for (let misses = 0; turn === mine && misses < 5;) {
    try {
      const data = await api(`/${id}`);
      if (turn !== mine) return;
      chat = data.chat;
      if (!data.busy) { if (live?.rejoined) live = null; draw(); down(); if (openedFile()) showFile(chat.messages[chat.messages.length - 1]?.files, true); return; }
      misses = 0;
      if (!live) { live = { id, text: data.text, steps: data.steps, plan: data.plan, files: data.files, sources: data.sources, rejoined: true, waiting: true }; draw(); } else { live.text = data.text; live.steps = data.steps; live.plan = data.plan; live.files = data.files; live.sources = data.sources; later(); }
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
  showSide(false); closeGame(); closeFile();
  if (!id) { chat = null; setMode('chat'); draw(); drawList(); talk.scrollTop = 0; return; }
  const mine = turn;
  // Going back to the conversation that is still being written.
  try {
    const data = await api(`/${id}`);
    if (turn !== mine) return;
    chat = data.chat; setMode(modeOf(chat.messages));
    follow = true;
    if (data.busy) { live = null; draw(); drawList(); void rejoin(id); return; }
    draw(); drawList(); down();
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
  const text = box.value.replace(/[〔〕]/g, '').trim() || t(photos.length ? 'photo.default' : 'paper.default');
  if (text.length > 8000) { toast(t('tooLong'), true); return; }
  if (touch) box.blur();
  void ask(text, false, photos, false, papers);
}
$('ask').addEventListener('submit', event => { event.preventDefault(); submit(); });
go.addEventListener('click', event => {
  if (!isLive()) return;
  event.preventDefault();
  go.disabled = true;
  api('/stop', { method: 'POST' }).catch(error => { toast(error.message, true); buttons(); });
});

// ---------------------------------------------------------------- pictures
function tray() {
  $('tray').hidden = !photos.length && !papers.length;
  $('tray').innerHTML = waitingHtml(papers) + (photos.length ? `<ul>${photos.map((src, i) => `<li><img src="${src}" alt=""><button type="button" class="quiet" data-cover="${i}">${esc(t('photo.cover'))}</button><button type="button" class="drop" data-drop="${i}" data-icon="cross" aria-label="${esc(t('photo.remove'))}"></button></li>`).join('')}</ul><p>${esc(t('photo.note'))}</p>${['gemma', 'gemma31'].includes(chosenModel()) ? `<p class="warn">${esc(t('model.gemma.photo'))}</p>` : ''}` : '');
  $('attach').disabled = photos.length >= PHOTOS && (!makes || papers.length >= PAPERS);
  buttons();
}
async function add(files) {
  void addPapers([...files].filter(isPaper));
  const list = [...files].filter(file => /^image\//.test(file.type) || /\.(?:jpe?g|png|webp|heic|heif)$/i.test(file.name));
  if (list.length > PHOTOS - photos.length) toast(t('photo.most', { n: PHOTOS }), true);
  for (const file of list.slice(0, PHOTOS - photos.length)) { try { const src = await shrink(file); if (photos.length < PHOTOS) photos.push(src); } catch (error) { toast(error.message, true); } }
  tray();
}
async function addPapers(list) {
  if (!list.length) return;
  if (!makes) { toast(t('error.PAPER_OFF'), true); return; }
  if (list.length > PAPERS - papers.length) toast(t('error.PAPERS', { n: PAPERS }), true);
  await Promise.all(list.slice(0, PAPERS - papers.length).map(async file => {
    const stop = new AbortController(), row = { name: file.name, reading: true, stop };
    papers.push(row); tray();
    try { const paper = await readPaper(file, account, stop.signal); papers = papers.map(item => (item === row ? paper : item)); } catch (error) { if (papers.includes(row)) { papers = papers.filter(item => item !== row); toast(`${file.name}：${error.message}`, true); } }
    tray();
  }));
}
$('attach').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', () => { const files = [...$('file').files]; $('file').value = ''; void add(files); });
$('tray').addEventListener('click', async event => {
  const shed = event.target.closest('[data-shed]'), drop = event.target.closest('[data-drop]'), black = event.target.closest('[data-cover]');
  if (shed) { const [gone] = papers.splice(Number(shed.dataset.shed), 1); gone.stop?.abort(); tray(); }
  if (drop) { photos.splice(Number(drop.dataset.drop), 1); tray(); }
  if (black) { const before = photos[Number(black.dataset.cover)], after = await cover(before); if (after) { photos = photos.map(src => (src === before ? after : src)); tray(); } }
});
box.addEventListener('paste', event => { const files = [...(event.clipboardData?.files || [])].filter(file => /^image\//.test(file.type) || isPaper(file)); if (files.length) { event.preventDefault(); void add(files); } });
const main = document.querySelector('main');
main.addEventListener('dragover', event => { if ([...event.dataTransfer.types].includes('Files')) event.preventDefault(); });
main.addEventListener('drop', event => { if (event.dataTransfer.files.length) { event.preventDefault(); void add(event.dataTransfer.files); } });
// A picture is kept for two weeks; after that a word stands in its place.
talk.addEventListener('error', event => { if (event.target.matches?.('.shots img')) { const gone = document.createElement('small'); gone.textContent = t('photo.gone'); event.target.closest('button').replaceWith(gone); } }, true);

async function copy(node, sources) {
  // Both forms: tables and headings stay in Word, plain words go everywhere else.
  const copyOf = node.cloneNode(true);
  for (const table of copyOf.querySelectorAll('table')) { table.setAttribute('border', '1'); table.style.borderCollapse = 'collapse'; }
  const list = sourcesCopy(sources), html = copyOf.innerHTML + list.html, plain = node.innerText + list.text;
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
  if ((start?.dataset.start === 'photo' && !photos.length) || (start?.dataset.start === 'paperread' && !papers.length)) $('file').click();
  if (start) { setMode(MAKES.some(([name]) => name === start.dataset.start) ? 'work' : 'chat'); box.value = t(`${start.dataset.start}.text`); grow(); const first = blank(0); if (first) select(first); return; }
  const game = event.target.closest('[data-game]'), shown = event.target.closest('[data-view]');
  if (game) { play(pagesIn(chat.messages[Number(game.closest('.words').dataset.i)].text)[Number(game.dataset.game)].code); return; }
  const file = event.target.closest('[data-file]');
  if (file) { closeGame(); void openFile(file.dataset.file, account); return; }
  if (shown) { view(shown.querySelector('img').src); return; }
  const button = event.target.closest('[data-do]');
  if (!button) return;
  if (button.dataset.do === 'copy') { void copy(button.closest('.answer').querySelector('.words'), chat.messages[Number(button.dataset.i)]?.sources); return; }
  if (live) return;
  if (button.dataset.do === 'again') void ask('', true);
  if (button.dataset.do === 'work') { setMode('work'); void ask('', true); }
  if (button.dataset.do === 'plain') void ask('', true, [], true);
  if (['more', 'shorter'].includes(button.dataset.do)) { const words = box.value, held = photos, files = papers; void ask(t(button.dataset.do === 'more' ? 'moreText' : 'game.retryText')); box.value = words; photos = held; papers = files; tray(); grow(); }
});
setAsking(talk, () => (live ? null : chat?.messages[chat.messages.length - 1]?.ask || null), (text, wish) => {
  // What is being typed or attached below is left as it is.
  const words = box.value, held = photos, files = papers;
  setMode('work'); void ask(text, false, [], false, [], wish);
  box.value = words; photos = held; papers = files; tray(); grow();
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

addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
try {
  const data = await api('/');
  if (data.role !== 'teacher') {
    // Do not draw a teacher's cards from a pupil's session, or vice versa.
    if (!location.search.includes('refreshRole')) location.replace('/ai-chat?refreshRole=1');
    throw new Error(t('signIn'));
  }
  ({ account, ready, chats, keep, makes = false } = data);
  if (makes) { $('file').accept += ',.docx,.pdf,.xlsx,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation'; const attach = $('attach'); attach.dataset.icon = 'plus'; attach.title = t('paper.add'); attach.setAttribute('aria-label', t('paper.add')); setNotes(account); $('modes').hidden = false; $('modes').addEventListener('change', event => { setMode(event.target.value); box.focus(); }); }
  $('keep').textContent = t('keepNote', { n: keep });
  setMode('chat'); box.setAttribute('aria-label', t('askLabel'));
  $('ask').hidden = false;
  setModels(data.models, account, modelChanged, data.drawers);
  modelChanged();
  if (data.waiting) { const link = $('pupilsLink'), words = t('s.linkWaiting', { n: data.waiting }); link.dataset.waiting = data.waiting; link.setAttribute('aria-label', words); link.firstElementChild.textContent = words; }
  grow(); drawList();
  if (location.hash.length > 1) await open(); else draw();
  if (!touch) box.focus();
} catch (error) {
  talk.innerHTML = `<div class="problem" role="alert"><p>${esc(error.message)}</p><button type="button" class="quiet" data-icon="redo">${esc(t('retry'))}</button></div>`;
  talk.querySelector('button').onclick = () => location.reload();
}
