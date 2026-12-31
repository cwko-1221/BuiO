import { core, t, esc, api, setAccount, toast, showDate, areaName } from './common.js';
import { createPlayer } from './player.js?v=guide14';
import { reviewHtml } from './review.js';
import * as recordings from './recordings.js';

const app = document.getElementById('app');
let account = '', today = '', homeworks = [];

// Work is kept on this device the moment it is done; the server copy lets a
// pupil carry on elsewhere. Handing in is retried until the server confirms it.
const place = id => `buio:online-homework:${account}:${id}`;
function kept(id) { try { return JSON.parse(localStorage.getItem(place(id))) || null; } catch { return null; } }
function keep(id, data) { try { localStorage.setItem(place(id), JSON.stringify({ ...data, updatedAt: Date.now() })); return true; } catch { return false; } }
// How often each sound was played, so a limit still holds after coming back.
const heardPlace = id => `${place(id)}:heard`;
function heardBefore(id) { try { return JSON.parse(localStorage.getItem(heardPlace(id))) || {}; } catch { return {}; } }
function keepHeard(id, heard) { try { localStorage.setItem(heardPlace(id), JSON.stringify(heard)); } catch { /* The limit is then only for this visit. */ } }
const draftPlace = id => `${place(id)}:draft`;
function draftsOf(id) { try { return JSON.parse(localStorage.getItem(draftPlace(id))) || {}; } catch { return {}; } }
function keepDrafts(id, drafts) { try { localStorage.setItem(draftPlace(id), JSON.stringify(drafts)); } catch { /* The page still holds it. */ } }
function forget(id) { try { localStorage.removeItem(place(id)); localStorage.removeItem(draftPlace(id)); localStorage.removeItem(heardPlace(id)); } catch { /* Nothing was kept. */ } }

let saving = null;
async function saveNow(keepalive = false) {
  if (!saving) return;
  const { id, answers, timer } = saving;
  clearTimeout(timer);
  saving = null;
  try { await api(`/mine/${id}`, { method: 'PUT', body: { answers }, keepalive }); } catch { /* The copy on this device remains. */ }
}
function saveSoon(id, answers) {
  if (saving) saving.answers = answers;
  else saving = { id, answers, timer: setTimeout(saveNow, 15000) };
}
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(true); });
addEventListener('pagehide', () => saveNow(true));

// A recording that cannot be used is taken out, so the pupil is asked for it again.
const without = (answers, question) => { if (question) delete answers[question]; return answers; };
async function send(id, answers) {
  await recordings.flush(id, answers);
  const data = await api(`/mine/${id}/submit`, { method: 'POST', body: { answers }, timeout: 25000 });
  forget(id);
  return data;
}
// Homework finished without a connection is handed in as soon as there is one.
let resending = false;
async function resend() {
  if (resending || !account) return;
  resending = true;
  try {
    for (const row of homeworks.filter(item => item.state !== 'submitted' && kept(item.id)?.finished)) {
      try { await send(row.id, kept(row.id).answers); toast(t('sentLater', { title: row.title })); }
      catch (error) { if (error.offline || error.status >= 500) break; keep(row.id, { answers: without(kept(row.id).answers, error.question) }); }
      if (!location.hash) await list();
    }
  } finally { resending = false; }
}
addEventListener('online', resend);

const top = back => `<header class="top"><a class="ghost" href="${back ? '#' : '/'}">← ${t(back ? 'backList' : 'backHome')}</a><h1>${t('title')}</h1></header>`;
function card(row) {
  const local = kept(row.id);
  const waiting = row.state !== 'submitted' && local?.finished;
  const answered = Math.max(row.answeredCount, Object.keys(local?.answers || {}).length);
  const state = row.state === 'submitted' ? (row.waiting ? t('waitMark') : t('scoreN', { n: row.percent }))
    : waiting ? t('waitSend') : answered ? t('doneN', { n: answered, total: row.questionCount }) : t('notBegun');
  return `<a class="hw ${row.state} ${row.overdue && row.state !== 'submitted' ? 'overdue' : ''}" href="#${row.id}"><span class="subject ${esc(row.subject)}">${t(`subject.${row.subject}`)}</span>
    <strong>${esc(row.title)}</strong><span class="meta">${areaName(row) ? `${areaName(row)} · ` : ''}${row.dueDate ? `${row.overdue && row.state !== 'submitted' ? `${t('overdue')} · ` : row.dueDate === today && row.state !== 'submitted' ? `${t('dueToday')} · ` : ''}${t('dueOn', { date: showDate(row.dueDate) })}` : t('noDue')} · ${t('countN', { n: row.questionCount })}${row.coins ? ` · <span data-icon="coin">${row.coins}</span>` : ''}</span>
    <span class="state">${esc(state)}</span></a>`;
}
async function list() {
  ({ homeworks } = await api('/mine'));
  const open = homeworks.filter(row => row.state !== 'submitted').sort((a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9'));
  const done = homeworks.filter(row => row.state === 'submitted');
  app.innerHTML = `${top()}<div class="wrap"><h2>${t('toDo')} <em>${open.length}</em></h2><div class="hws">${open.map(card).join('') || `<p class="empty" data-icon="sparkle">${t('noneToDo')}</p>`}</div>
    ${done.length ? `<h2>${t('handedIn')}</h2><div class="hws">${done.map(card).join('')}</div>` : ''}</div>`;
}

function result(homework, submission, coins) {
  app.onclick = app.oninput = app.onkeydown = app.onpointerdown = null;
  const { result: marks } = submission;
  const face = marks.percent === null ? 'pencil' : marks.percent >= 80 ? 'star' : marks.percent >= 50 ? 'thumb' : 'flame';
  app.innerHTML = `${top(true)}<div class="wrap"><section class="score"><div class="bigicon" data-icon="${face}" aria-hidden="true"></div><h2>${esc(homework.content.title)}</h2>
    ${marks.percent === null ? '' : `<p class="percent">${marks.percent}<small>%</small></p>`}${marks.waiting ? `<p>${t('waitingN', { n: marks.waiting })}</p>` : ''}
    ${coins?.amount ? `<p class="coins" data-icon="coin">${t(coins.paid ? 'coinsPaid' : 'coinsLater', { n: coins.amount })}</p>` : ''}</section>${reviewHtml(homework.content, submission)}</div>`;
  window.scrollTo(0, 0);
}

async function play(id) {
  const { homework, submission } = await api(`/mine/${id}`);
  if (location.hash.slice(1) !== id) return;
  if (submission?.status === 'submitted') { forget(id); result(homework, submission); return; }
  const local = kept(id);
  // Whichever copy got further is the one to continue.
  const size = answers => Object.values(answers || {}).reduce((sum, tries) => sum + tries.length, 0);
  const answers = size(local?.answers) >= size(submission?.answers) ? { ...local?.answers } : submission.answers;
  const sendRecordings = () => recordings.flush(id, answers).catch(() => { /* Handing in tries again. */ });
  sendRecordings();
  createPlayer(app, {
    content: homework.content, answers, seed: account, clips: homework.speech,
    recordings: { url: recordings.url, keep: recordings.keep, send: sendRecordings, say: recordingId => recordings.say(id, recordingId) },
    heard: heardBefore(id), onHeard: heard => keepHeard(id, heard), drafts: draftsOf(id), onDraft: drafts => keepDrafts(id, drafts),
    onChange: next => { keep(id, { answers: next }); saveSoon(id, next); },
    onExit: () => { saveNow(); location.hash = ''; },
    onSubmit: async next => {
      keep(id, { answers: next, finished: true });
      if (saving) { clearTimeout(saving.timer); saving = null; }
      try { const data = await send(id, next); result(homework, data.submission, data.coins); window.BuiSound?.play(data.coins > 0 ? 'reward' : 'complete'); }
      catch (error) {
        if (error.offline || error.status >= 500) throw new Error(t('sendKept'));
        keep(id, { answers: without(next, error.question) });
        throw error;
      }
    },
  });
}

async function route() {
  await saveNow();
  app.onclick = app.oninput = app.onkeydown = app.onpointerdown = null;
  // A link copied from the teacher's address bar carries an editor/results route.
  // Only open the pupil endpoint. It independently checks publication and audience.
  const hash = location.hash.slice(1);
  const id = hash.match(/^(?:(?:edit|results|print|mine)\/)?([a-zA-Z0-9_-]+)(?:\/(?:edit|results))?$/)?.[1] || '';
  if (hash !== id) history.replaceState(null, '', location.pathname + location.search + (id ? '#' + id : ''));
  try {
    if (!account) { const meta = await api('/meta'); account = meta.account; today = meta.today; setAccount(account); }
    if (id) await play(id); else { await list(); resend(); }
  } catch (error) {
    app.innerHTML = `${top(Boolean(id))}<div class="wrap"><div class="empty" role="alert"><p>${esc(error.message)}</p>${error.status === 401 ? `<a class="primary" href="/">${t('signIn')}</a>` : `<button type="button" class="primary" id="again">${t('retry')}</button>`}</div></div>`;
    const again = document.getElementById('again');
    if (again) again.onclick = route;
  }
}
addEventListener('hashchange', route);
route();
