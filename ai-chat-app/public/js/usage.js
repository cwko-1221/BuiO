// Today's AI allowance, in the bar at the top. The page itself needs to know nothing of it.
import { t, esc, $, call } from './core.js?v=20261226-1';

const button = $('usage'), panel = $('usagePanel'), go = $('go');
const number = value => Math.round(value).toLocaleString('en-US');
let last = null, loading = false;

function draw() {
  if (!last) return;
  const { limit, used, usedUp, exact, resetsAt } = last;
  const left = usedUp ? 0 : Math.max(0, limit - used), part = usedUp ? 100 : Math.min(100, used / limit * 100);
  const state = left === 0 ? 'none' : part >= 80 ? 'low' : 'fine';
  const about = exact ? '' : t('usage.about');
  const time = new Date(resetsAt).toLocaleTimeString(document.documentElement.lang.startsWith('en') ? 'en-GB' : 'zh-HK', { hour: 'numeric', minute: '2-digit' });
  button.hidden = false;
  button.dataset.state = panel.dataset.state = state;
  button.style.setProperty('--part', `${part}%`);
  button.innerHTML = `<span class="gauge"><i></i></span><span><small>${esc(t('usage.short'))}</small> <b>${esc(left === 0 ? t('usage.none') : t('usage.left', { n: about + number(left) }))}</b></span>`;
  panel.innerHTML = `<h2>${esc(t('usage.title'))}</h2>
    <p class="big"><b>${esc(left === 0 ? t('usage.none') : about + number(left))}</b>${left === 0 ? '' : ` ${esc(t('usage.leftOf', { n: number(limit) }))}`}</p>
    <div class="gauge" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(part)}" aria-label="${esc(t('usage.title'))}" style="--part:${part}%"><i></i></div>
    <p>${esc(usedUp ? t('usage.cloudSays') : t('usage.used', { n: about + number(used) }))}</p>
    <p>${esc(t('usage.reset', { time }))}</p><p>${esc(t('usage.shared'))}</p><p class="small">${esc(t(exact ? 'usage.exact' : 'usage.estimate'))}</p>`;
}
async function load() {
  if (loading || document.hidden) return;
  loading = true;
  // Without the figure the page works as before, so nothing is said about a failure.
  try { last = (await call('/api/ai-chat/usage')).usage; draw(); } catch { /* the last figure stays */ } finally { loading = false; }
}
function show(open) {
  panel.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
  if (open) void load();
}
button.onclick = () => show(panel.hidden);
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
void load();
