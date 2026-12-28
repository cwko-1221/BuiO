// Today's AI allowance, in the bar at the top, and switching between configured Cloudflare / OpenRouter / Google accounts.
import { t, esc, $, call, toast } from './core.js?v=20261226-1';

const button = $('usage'), panel = $('usagePanel'), go = $('go');
const number = value => Math.round(value).toLocaleString('en-US');
const accountLabel = item => item?.name || t('usage.account', { n: item?.id });
const stats = ({ limit, used, usedUp, exact }) => {
  const left = usedUp ? 0 : Math.max(0, limit - used), part = usedUp ? 100 : Math.min(100, used / limit * 100);
  const state = left === 0 ? 'none' : part >= 80 ? 'low' : 'fine';
  const about = exact ? '' : t('usage.about');
  return { left, part, state, about };
};
const freeStats = item => {
  const known = Number.isFinite(item?.left) && Number.isFinite(item?.limit) && item.limit > 0;
  const usedUp = Boolean(item?.usedUp) || (known && item.left === 0);
  const left = known ? (usedUp ? 0 : Math.max(0, item.left)) : 0;
  const limit = known ? item.limit : 0;
  const used = known ? Math.max(0, limit - left) : 0;
  const part = !known ? 0 : usedUp ? 100 : Math.min(100, used / limit * 100);
  const state = usedUp ? 'none' : known && part >= 80 ? 'low' : 'fine';
  return { known, left, limit, used, usedUp, part, state };
};
const googleButton = $('googleUsage'), googlePanel = $('googlePanel');
const freeButton = $('freeUsage'), freePanel = $('freePanel');
let last = null, loading = false, switching = false, switchingFree = false, switchingGoogle = false, google = null, openrouter = null;

function freeAccountsHtml(accounts) {
  if (!Array.isArray(accounts) || accounts.length <= 1) return '';
  return `<section class="usage-accounts" aria-label="${esc(t('usage.fSwitchTitle'))}">
    <h3>${esc(t('usage.fSwitchTitle'))}</h3>
    <div class="usage-account-list${accounts.length >= 4 ? ' many' : ''}">${accounts.map(item => {
      const { known, left, usedUp, state } = freeStats(item);
      const label = accountLabel(item);
      const balance = usedUp ? t('usage.none') : known ? t('usage.fLeft', { n: number(left) }) : t('usage.gMissing');
      return `<button type="button" class="usage-account" data-openrouter-account="${esc(item.id)}" data-state="${state}" aria-pressed="${item.active ? 'true' : 'false'}"${switchingFree ? ' disabled' : ''}>
        <span class="usage-account-head"><b>${esc(label)}</b>${item.active ? `<em class="usage-tag">${esc(t('usage.current'))}</em>` : ''}</span>
        <small>${esc(balance)}</small>
      </button>`;
    }).join('')}</div>
    <p class="small">${esc(t('usage.fSwitchNote'))}</p>
  </section>`;
}

/** OpenRouter's own count of today's free requests across configured accounts. */
function drawFree() {
  const accounts = openrouter?.accounts || [];
  const total = openrouter?.total || openrouter;
  const count = total?.count || accounts.length;
  const { known, left, limit, used, usedUp, part, state } = freeStats(total);
  freeButton.hidden = false;
  freeButton.innerHTML = `<small>OpenRouter</small> <b>${esc(!openrouter ? t('usage.fOff') : !known ? (usedUp ? t('usage.none') : t('usage.gMissing')) : left ? t('usage.fLeft', { n: number(left) }) : t('usage.none'))}</b>`;
  freeButton.dataset.state = freePanel.dataset.state = openrouter ? state : 'fine';
  const hasBasicLimit = accounts.length ? accounts.some(item => Number.isFinite(item.limit) && item.limit < 1000) : (known && limit < 1000);
  freePanel.innerHTML = `<h2>${esc(count > 1 ? t('usage.fTotal', { n: count }) : t('usage.fTitle'))}</h2>
    ${known ? `<p class="big"><b>${esc(left === 0 ? t('usage.none') : number(left))}</b>${left === 0 ? '' : ` ${esc(t('usage.fLeftOf', { n: number(limit) }))}`}</p>
      <div class="gauge" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(part)}" aria-label="${esc(t('usage.fTitle'))}" style="--part:${part}%"><i></i></div>
      <p>${esc(t('usage.fUsed', { n: number(used) }))}</p>` : ''}
    ${freeAccountsHtml(accounts)}
    <p>${esc(t(openrouter ? 'usage.fNote' : 'usage.fSetup'))}</p>${hasBasicLimit ? `<p class="small">${esc(t('usage.fMore'))}</p>` : ''}`;
}
function googleAccountsHtml(accounts) {
  if (!Array.isArray(accounts) || accounts.length <= 1) return '';
  return `<section class="usage-accounts" aria-label="${esc(t('usage.gSwitchTitle'))}">
    <h3>${esc(t('usage.gSwitchTitle'))}</h3>
    <div class="usage-account-list${accounts.length >= 4 ? ' many' : ''}">${accounts.map(item => {
      const { known, left, usedUp, state } = freeStats(item);
      const label = accountLabel(item);
      const balance = usedUp ? t('usage.none') : known ? t('usage.gLeft', { n: number(left) }) : t('usage.gMissing');
      return `<button type="button" class="usage-account" data-google-account="${esc(item.id)}" data-state="${state}" aria-pressed="${item.active ? 'true' : 'false'}"${switchingGoogle ? ' disabled' : ''}>
        <span class="usage-account-head"><b>${esc(label)}</b>${item.active ? `<em class="usage-tag">${esc(t('usage.current'))}</em>` : ''}</span>
        <small>${esc(balance)}</small>
      </button>`;
    }).join('')}</div>
    <p class="small">${esc(t('usage.gSwitchNote'))}</p>
  </section>`;
}
function drawGoogle() {
  const rows = Array.isArray(google) ? google : (google?.models || []);
  const accounts = Array.isArray(google) ? [] : (google?.accounts || []);
  const count = google?.total?.count || accounts.length;
  const left = Number.isFinite(google?.left) ? google.left : rows.reduce((sum, item) => sum + (item.left || 0), 0);
  const limit = Number.isFinite(google?.limit) ? google.limit : rows.reduce((sum, item) => sum + (item.limit || 0), 0);
  const used = limit ? Math.max(0, limit - left) : 0;
  const part = limit ? Math.min(100, used / limit * 100) : 0;
  const state = !google || !limit ? 'fine' : !left ? 'none' : part >= 80 ? 'low' : 'fine';
  googleButton.disabled = !google;
  googleButton.title = google ? '' : t('usage.gPaused');
  const label = !google ? t('usage.gOff') : !limit ? t('usage.gMissing') : left ? t('usage.gLeft', { n: number(left) }) : t('usage.none');
  googleButton.hidden = false;
  googleButton.innerHTML = '<small>Google</small> <b>' + esc(label) + '</b>';
  googleButton.dataset.state = googlePanel.dataset.state = state;
  googlePanel.innerHTML = `<h2>${esc(count > 1 ? t('usage.gTotal', { n: count }) : t('usage.gTitle'))}</h2>${rows.map(item =>
    `<p class="googleRow"><span>${esc(item.name)}</span><b>${item.limit ? number(item.left) + ' / ' + number(item.limit) : esc(t('usage.gMissing'))}</b></p>`
  ).join('')}${googleAccountsHtml(accounts)}<p class="small">${esc(t(google ? 'usage.gNote' : 'usage.gPaused'))}</p>`;
}

function accountsHtml(accounts) {
  if (!Array.isArray(accounts) || accounts.length <= 1) return '';
  return `<section class="usage-accounts" aria-label="${esc(t('usage.switchTitle'))}">
    <h3>${esc(t('usage.switchTitle'))}</h3>
    <div class="usage-account-list${accounts.length >= 4 ? ' many' : ''}">${accounts.map(item => {
      const { left, state, about } = stats(item);
      const label = accountLabel(item);
      const balance = left === 0 ? t('usage.none') : t('usage.left', { n: about + number(left) });
      return `<button type="button" class="usage-account" data-account="${esc(item.id)}" data-state="${state}" aria-pressed="${item.active ? 'true' : 'false'}"${switching ? ' disabled' : ''}>
        <span class="usage-account-head"><b>${esc(label)}</b>${item.active ? `<em class="usage-tag">${esc(t('usage.current'))}</em>` : ''}</span>
        <small>${esc(balance)}</small>
      </button>`;
    }).join('')}</div>
    <p class="small">${esc(t('usage.switchNote'))}</p>
  </section>`;
}

function draw() {
  drawFree(); drawGoogle();
  button.hidden = !last;
  if (!last) return;
  const { resetsAt, accounts = [] } = last;
  const total = last.total || last;
  const { limit, used, usedUp, exact } = total;
  const { left, part, state, about } = stats(total);
  const shortLabel = accounts.length > 1 || openrouter || google ? 'Cloudflare' : t('usage.short');
  const time = new Date(resetsAt).toLocaleTimeString(document.documentElement.lang.startsWith('en') ? 'en-GB' : 'zh-HK', { hour: 'numeric', minute: '2-digit' });
  button.hidden = false;
  button.dataset.state = panel.dataset.state = state;
  button.style.setProperty('--part', `${part}%`);
  button.innerHTML = `<span class="gauge"><i></i></span><span><small>${esc(shortLabel)}</small> <b>${esc(left === 0 ? t('usage.none') : t('usage.left', { n: about + number(left) }))}</b></span>`;
  panel.innerHTML = `<h2>${esc(total.count > 1 ? t('usage.total', { n: total.count }) : t('usage.title'))}</h2>
    <p class="big"><b>${esc(left === 0 ? t('usage.none') : about + number(left))}</b>${left === 0 ? '' : ` ${esc(t('usage.leftOf', { n: number(limit) }))}`}</p>
    <div class="gauge" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(part)}" aria-label="${esc(t('usage.title'))}" style="--part:${part}%"><i></i></div>
    <p>${esc(usedUp ? t('usage.cloudSays') : t('usage.used', { n: about + number(used) }))}</p>
    ${accountsHtml(accounts)}
    <p>${esc(t('usage.reset', { time }))}</p><p>${esc(t('usage.shared'))}</p><p class="small">${esc(t(exact ? 'usage.exact' : 'usage.estimate'))}</p>`;
}
async function load() {
  if (loading || switching || switchingFree || switchingGoogle || document.hidden) return;
  loading = true;
  // Without the figure the page works as before, so nothing is said about a failure.
  try { ({ usage: last, openrouter, google } = await call('/api/ai-chat/usage')); draw(); } catch { /* the last figure stays */ } finally { loading = false; }
}
async function choose(id) {
  if (switching || !last) return;
  const target = (last.accounts || []).find(item => item.id === id);
  if (!target || target.active) return;
  switching = true;
  for (const node of panel.querySelectorAll('.usage-account')) node.disabled = true;
  try {
    const data = await call('/api/ai-chat/account', { method: 'PUT', body: JSON.stringify({ account: id }) });
    last = data.usage;
    const chosen = (last.accounts || []).find(item => item.id === data.account) || target;
    toast(t('usage.switched', { name: accountLabel(chosen) }));
  } catch (error) {
    toast(error.message, true);
  } finally {
    switching = false;
    draw();
  }
}
async function chooseFree(id) {
  if (switchingFree || !openrouter) return;
  const target = (openrouter.accounts || []).find(item => item.id === id);
  if (!target || target.active) return;
  switchingFree = true;
  for (const node of freePanel.querySelectorAll('.usage-account')) node.disabled = true;
  try {
    const data = await call('/api/ai-chat/openrouter-account', { method: 'PUT', body: JSON.stringify({ account: id }) });
    openrouter = data.openrouter;
    const chosen = (openrouter?.accounts || []).find(item => item.id === data.account) || target;
    toast(t('usage.fSwitched', { name: accountLabel(chosen) }));
  } catch (error) {
    toast(error.message, true);
  } finally {
    switchingFree = false;
    drawFree();
  }
}
async function chooseGoogle(id) {
  if (switchingGoogle || !google) return;
  const target = (google.accounts || []).find(item => item.id === id);
  if (!target || target.active) return;
  switchingGoogle = true;
  for (const node of googlePanel.querySelectorAll('.usage-account')) node.disabled = true;
  try {
    const data = await call('/api/ai-chat/google-account', { method: 'PUT', body: JSON.stringify({ account: id }) });
    google = data.google;
    const chosen = (google?.accounts || []).find(item => item.id === data.account) || target;
    toast(t('usage.gSwitched', { name: accountLabel(chosen) }));
  } catch (error) {
    toast(error.message, true);
  } finally {
    switchingGoogle = false;
    drawGoogle();
  }
}
function show(open) {
  panel.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
  if (open) void load();
}
function showGoogle(open) {
  googlePanel.hidden = !open;
  googleButton.setAttribute('aria-expanded', String(open));
  if (open) void load();
}
function showFree(open) {
  freePanel.hidden = !open;
  freeButton.setAttribute('aria-expanded', String(open));
  if (open) void load();
}
button.onclick = () => { showGoogle(false); showFree(false); show(panel.hidden); };
googleButton.onclick = () => { show(false); showFree(false); showGoogle(googlePanel.hidden); };
freeButton.onclick = () => { show(false); showGoogle(false); showFree(freePanel.hidden); };
freePanel.addEventListener('click', event => {
  const item = event.target.closest('.usage-account[data-openrouter-account]');
  if (!item) return;
  event.stopPropagation();
  void chooseFree(item.dataset.openrouterAccount);
});
googlePanel.addEventListener('click', event => {
  const item = event.target.closest('.usage-account[data-google-account]');
  if (!item) return;
  event.stopPropagation();
  void chooseGoogle(item.dataset.googleAccount);
});
document.addEventListener('click', event => { if (!freePanel.hidden && !event.target.closest('#freeUsage, #freePanel')) showFree(false); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !freePanel.hidden) { showFree(false); freeButton.focus(); } });
document.addEventListener('click', event => { if (!googlePanel.hidden && !event.target.closest('#googleUsage, #googlePanel')) showGoogle(false); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !googlePanel.hidden) { showGoogle(false); googleButton.focus(); } });
panel.addEventListener('click', event => {
  const item = event.target.closest('.usage-account[data-account]');
  if (!item) return;
  event.stopPropagation();
  void choose(item.dataset.account);
});
document.addEventListener('click', event => { if (!panel.hidden && !event.target.closest('#usage, #usagePanel')) show(false); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !panel.hidden) { show(false); button.focus(); } });
document.addEventListener('visibilitychange', () => void load());
// The send button turns back from "stop" when an answer is finished.
let answering = false;
new MutationObserver(() => {
  const now = go.classList.contains('stop');
  if (answering && !now) setTimeout(load, 400);
  answering = now;
}).observe(go, { attributes: true, attributeFilter: ['class'] });
setInterval(load, 120000);
addEventListener('ai-used', () => void load());   // a picture has just been drawn
void load();
