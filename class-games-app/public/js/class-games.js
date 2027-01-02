// 老師的遊戲. Pupils play the games their teachers gave them; a teacher sees and manages their own.
import { runGame } from '/shared/game-frame.mjs?v=20261226-1';

const t = (key, vars) => window.BuiI18n.t(`cg.${key}`, vars);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const main = document.getElementById('main'), english = () => document.documentElement.lang.startsWith('en') || window.BuiI18n.lang === 'en-US';
let account = '', role = '', games = [];

async function call(path, method = 'GET', body) {
  let response;
  try { response = await fetch(`/api/class-games${path}`, { method, credentials: 'include', cache: 'no-store', headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(account ? { 'X-BuiO-Account': account } : {}) }, body: body && JSON.stringify(body) }); } catch { throw new Error(t('offline')); }
  const data = await response.json().catch(() => ({}));
  if (response.ok && data.success) return data;
  const key = `error.${response.status === 401 ? 'SIGN_IN' : data.code}`, words = t(key);
  throw Object.assign(new Error(words === `cg.${key}` ? t('error.FAILED') : words), { code: data.code });
}
let toastTimer;
function toast(message) {
  let node = document.querySelector('.toast');
  if (!node) { node = document.createElement('div'); node.className = 'toast'; node.setAttribute('role', 'status'); document.body.append(node); }
  node.textContent = message; node.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { node.hidden = true; }, 4000);
}
const when = value => new Date(value).toLocaleDateString(english() ? 'en-GB' : 'zh-HK', { month: 'long', day: 'numeric' });
const audienceText = rules => (rules.length ? rules.map(rule => [...(rule.classNames.length ? rule.classNames : [t('everyClass')]), ...rule.groupNames].join('、')).join(' / ') : t('everybody'));

function draw() {
  if (role === 'teacher') {
    main.innerHTML = `<p class="lead">${esc(t('teacherNote'))}</p>${games.length ? `<ul class="mine">${games.map(game => `<li data-id="${esc(game.id)}" class="${game.open ? '' : 'shut'}">
      <div><h2>${esc(game.title)}</h2><p><b>${esc(t(game.open ? 'open' : 'shut'))}</b><span>${esc(t('for', { audience: audienceText(game.audience), n: game.pupils }))}</span><span>${esc(when(game.publishedAt))}</span></p></div>
      <div class="acts"><button type="button" class="main" data-do="play" data-icon="play">${esc(t('try'))}</button><button type="button" data-do="who" data-icon="people">${esc(t('who'))}</button><button type="button" data-do="toggle">${esc(t(game.open ? 'close' : 'reopen'))}</button><button type="button" data-do="remove" data-icon="trash" aria-label="${esc(t('remove'))}：${esc(game.title)}"></button></div></li>`).join('')}</ul>`
      : `<div class="empty"><p>${esc(t('noneTeacher'))}</p><a class="main" href="/ai-chat">${esc(t('make'))}</a></div>`}`;
  } else {
    main.innerHTML = games.length ? `<ul class="games">${games.map(game => `<li><button type="button" data-id="${esc(game.id)}" data-do="play"><i data-icon="play"></i><span><b>${esc(game.title)}</b><small>${esc(t('by', { name: game.ownerName }))}</small></span></button></li>`).join('')}</ul>` : `<p class="empty">${esc(t('nonePupil'))}</p>`;
  }
}
async function load() { const data = await call('/'); ({ account, role, games } = data); draw(); }

// ---------------------------------------------------------------- playing
let stage = null, opener = null;
function shut() { if (!stage) return; stage.remove(); stage = null; document.body.classList.remove('playing'); opener?.isConnected && opener.focus({ preventScroll: true }); }
function show({ title, code }) {
  shut();
  stage = document.createElement('section');
  stage.className = 'stage'; stage.setAttribute('role', 'dialog'); stage.setAttribute('aria-modal', 'true'); stage.setAttribute('aria-label', title);
  stage.innerHTML = `<header><button type="button" data-stage="close" data-icon="cross">${esc(t('leave'))}</button><h2>${esc(title)}</h2><button type="button" data-stage="again" data-icon="redo" aria-label="${esc(t('again'))}"><span>${esc(t('again'))}</span></button></header><div class="floor"></div><p class="broken" role="alert" hidden>${esc(t(role === 'teacher' ? 'brokenTeacher' : 'broken'))}</p>`;
  const run = () => { stage.querySelector('.broken').hidden = true; runGame(stage.querySelector('.floor'), code, title, () => { if (stage) stage.querySelector('.broken').hidden = false; }); };
  stage.addEventListener('click', event => { const what = event.target.closest('[data-stage]')?.dataset.stage; if (what === 'close') shut(); if (what === 'again') run(); });
  document.body.append(stage);
  document.body.classList.add('playing');
  stage.querySelector('[data-stage="close"]').focus({ preventScroll: true });
  run();
}
addEventListener('keydown', event => { if (event.key === 'Escape') shut(); });

// ---------------------------------------------------------------- buttons
async function act(what, game, button) {
  if (what === 'play') { window.BuiSound?.play('select'); opener = button; show((await call(`/${game.id}`)).game); return; }
  if (what === 'remove') { if (!confirm(t('removeAsk', { title: game.title }))) return; await call(`/${game.id}`, 'DELETE'); games = games.filter(item => item !== game); draw(); return; }
  let changed = null;
  if (what === 'toggle') changed = (await call(`/${game.id}`, 'PUT', { open: !game.open })).game;
  if (what === 'who') {
    const { openAudienceDialog } = await import('/shared/classroom-audience-dialog.mjs?v=20261226-1');
    await openAudienceDialog({ title: t('whoTitle', { title: game.title }), confirmLabel: t('save'), rules: game.audience, language: english() ? 'en-US' : 'zh-HK', onConfirm: async audience => { changed = (await call(`/${game.id}`, 'PUT', { audience })).game; } });
  }
  if (changed) { games = games.map(item => (item === game ? changed : item)); draw(); }
}
main.addEventListener('click', async event => {
  const button = event.target.closest('[data-do]');
  if (!button) return;
  const game = games.find(item => item.id === button.closest('[data-id]').dataset.id);
  button.disabled = true;
  try { await act(button.dataset.do, game, button); } catch (error) {
    toast(error.message);
    // Taken back while the page was open: the list is out of date.
    if (error.code === 'NO_GAME') await load().catch(() => {});
  }
  button.disabled = false;
});

try { await load(); } catch (error) {
  main.innerHTML = `<div class="empty" role="alert"><p>${esc(error.message)}</p><button type="button" class="main">${esc(t('retry'))}</button></div>`;
  main.querySelector('button').onclick = () => location.reload();
}
