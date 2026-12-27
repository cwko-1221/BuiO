// Today's AI allowance, in the bar at the top, and switching between configured Cloudflare accounts.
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
let last = null, loading = false, switching = false;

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
  if (!last) return;
  const { limit, used, usedUp, exact, resetsAt, accounts = [] } = last;
  const { left, part, state, about } = stats(last);
  const active = accounts.length > 1 ? (accounts.find(item => item.active) || accounts[0]) : null;
  const shortLabel = active ? `${t('usage.short')} · ${accountLabel(active)}` : t('usage.short');
  const time = new Date(resetsAt).toLocaleTimeString(document.documentElement.lang.startsWith('en') ? 'en-GB' : 'zh-HK', { hour: 'numeric', minute: '2-digit' });
  button.hidden = false;
  button.dataset.state = panel.dataset.state = state;
  button.style.setProperty('--part', `${part}%`);
  button.innerHTML = `<span class="gauge"><i></i></span><span><small>${esc(shortLabel)}</small> <b>${esc(left === 0 ? t('usage.none') : t('usage.left', { n: about + number(left) }))}</b></span>`;
  panel.innerHTML = `<h2>${esc(t('usage.title'))}</h2>
    <p class="big"><b>${esc(left === 0 ? t('usage.none') : about + number(left))}</b>${left === 0 ? '' : ` ${esc(t('usage.leftOf', { n: number(limit) }))}`}</p>
    <div class="gauge" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(part)}" aria-label="${esc(t('usage.title'))}" style="--part:${part}%"><i></i></div>
    <p>${esc(usedUp ? t('usage.cloudSays') : t('usage.used', { n: about + number(used) }))}</p>
    ${accountsHtml(accounts)}
    <p>${esc(t('usage.reset', { time }))}</p><p>${esc(t('usage.shared'))}</p><p class="small">${esc(t(exact ? 'usage.exact' : 'usage.estimate'))}</p>`;
}
async function load() {
  if (loading || switching || document.hidden) return;
  loading = true;
  // Without the figure the page works as before, so nothing is said about a failure.
  try { last = (await call('/api/ai-chat/usage')).usage; draw(); } catch { /* the last figure stays */ } finally { loading = false; }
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
function show(open) {
  panel.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
  if (open) void load();
}
button.onclick = () => show(panel.hidden);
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
