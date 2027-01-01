// What pupils wrote to the AI, for teachers to read. Those that may be a call for help come first.
import { t, esc, $, call, toast } from './core.js?v=20261226-1';
import { questionHtml, answerHtml, byDay, frame } from './pupil-talk.js?v=20261227-1';

const talk = $('talk'), about = $('about'), picked = $('classes');
let account = '', chats = [], chat = null, turn = 0;
const showSide = frame();
const api = (path, options) => call(`/api/ai-chat/pupils${path}`, options, account);
const waits = row => Boolean(row.alert && !row.alert.handledAt);
const who = row => [row.className, row.classNo, row.name].filter(Boolean).join(' ');
const when = value => new Date(value).toLocaleString(document.documentElement.lang.startsWith('en') ? 'en-GB' : 'zh-HK', { dateStyle: 'medium', timeStyle: 'short' });

const item = row => `<li class="${row.id === chat?.id ? 'now' : ''}${waits(row) ? ' waits' : ''}"><a href="#${row.id}" ${row.id === chat?.id ? 'aria-current="page"' : ''}><b>${esc(who(row))}</b><small>${esc(row.title)}</small></a></li>`;
function drawList() {
  // A reported answer waits behind a pupil who may be in trouble.
  const later = row => Number(row.alert.reason === 'reported');
  const first = chats.filter(waits).sort((a, b) => later(a) - later(b)), rest = chats.filter(row => !waits(row)).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  $('list').innerHTML = (first.length ? `<h2 class="alarm" data-icon="bell">${esc(t('s.waiting', { n: first.length }))}</h2><ul>${first.map(item).join('')}</ul>` : '')
    + byDay(rest).map(([name, rows]) => `<h2>${esc(t(name))}</h2><ul>${rows.map(item).join('')}</ul>`).join('') || `<p class="none">${esc(t('s.none'))}</p>`;
}
function draw() {
  about.hidden = !chat;
  if (!chat) { talk.innerHTML = `<p class="empty">${esc(t(chats.length ? 's.pick' : 's.none'))}</p>`; return; }
  const { alert } = chat;
  about.className = `about${waits(chat) ? ' waits' : ''}`;
  about.innerHTML = `<div><h2>${esc(who(chat))}</h2>${alert ? `<p>${esc(waits(chat) ? t(`s.why.${alert.reason}`) : t('s.handledBy', { name: alert.handledBy, when: when(alert.handledAt) }))}</p>` : ''}</div>${waits(chat) ? `<button type="button" class="save" data-done data-icon="check">${esc(t('s.done'))}</button>` : ''}`;
  talk.innerHTML = `<div class="messages">${chat.messages.map(message => message.role === 'user' ? `<div class="${message.help ? 'flagged' : ''}">${questionHtml(message)}${message.help ? `<p>${esc(t('s.flagged'))}</p>` : ''}</div>` : message.report ? `<div class="reported">${answerHtml(message, `<p class="told">${esc(t(`s.told.${message.report}`))}</p>`)}</div>` : answerHtml(message)).join('')}</div>`;
}
async function load() {
  const mine = ++turn, data = await api(picked.value ? `?class=${picked.value}` : '');
  if (turn !== mine) return;
  ({ account, chats } = data);
  if (!picked.options.length) picked.innerHTML = `<option value="">${esc(t('s.all'))}</option>${data.classes.map(name => `<option>${name}</option>`).join('')}`;
  $('keep').textContent = data.open.length ? t('s.open', { classes: data.open.join('、') }) : t('s.closed');
  drawList();
}
async function open() {
  const id = location.hash.slice(1);
  showSide(false);
  if (!id) { chat = null; draw(); drawList(); return; }
  try {
    const data = await api(`/${id}`);
    if (location.hash.slice(1) !== id) return;
    chat = data.chat;
    draw(); drawList();
    // What needs a teacher is shown first; otherwise the newest.
    const flagged = [...talk.querySelectorAll(chat.alert?.reason === 'reported' ? '.reported' : '.flagged')].pop();
    if (waits(chat) && flagged) flagged.scrollIntoView({ block: 'center' }); else talk.scrollTop = talk.scrollHeight;
  } catch (error) { toast(error.message, true); }
}
addEventListener('hashchange', open);
picked.addEventListener('change', () => load().catch(error => toast(error.message, true)));
about.addEventListener('click', async event => {
  const button = event.target.closest('[data-done]');
  if (!button) return;
  button.disabled = true;
  try { await api(`/${chat.id}/handled`, { method: 'POST', body: JSON.stringify({ seen: chat.alert.raisedAt }) }); toast(t('s.doneNote')); } catch (error) { toast(error.message, true); }
  await Promise.all([load().catch(() => {}), open()]);
});
// Something new may have come while the page was away.
document.addEventListener('visibilitychange', () => { if (!document.hidden) load().catch(() => {}); });
setInterval(() => { if (!document.hidden) load().catch(() => {}); }, 30000);

try {
  await load();
  if (location.hash.length > 1) await open(); else { draw(); if (matchMedia('(max-width: 860px)').matches) showSide(true); }
} catch (error) {
  talk.innerHTML = `<div class="problem" role="alert"><p>${esc(error.message)}</p><button type="button" class="quiet" data-icon="redo">${esc(t('retry'))}</button></div>`;
  talk.querySelector('button').onclick = () => location.reload();
}
