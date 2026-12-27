// Today's AI allowance and Cloudflare account switching inside 網上功課's AI helper.
import { t, esc, api, toast } from './common.js';

const number = value => Math.round(value).toLocaleString('en-US');
const accountLabel = item => item?.name || t('usage.account', { n: item?.id });
const stats = ({ limit, used, usedUp, exact }) => {
  const left = usedUp ? 0 : Math.max(0, limit - used), part = usedUp ? 100 : Math.min(100, used / limit * 100);
  const state = left === 0 ? 'none' : part >= 80 ? 'low' : 'fine';
  const about = exact ? '' : t('usage.about');
  return { left, part, state, about };
};

let slot = null, last = null, openrouter = null, open = false, loading = false, switching = false, listened = false;

function accountsHtml(accounts) {
  if (!Array.isArray(accounts) || accounts.length <= 1) return '';
  return `<section class="ai-usage-accounts" aria-label="${esc(t('usage.switchTitle'))}">
    <h4>${esc(t('usage.switchTitle'))}</h4>
    <div class="ai-usage-account-list${accounts.length >= 4 ? ' many' : ''}">${accounts.map(item => {
      const { left, state, about } = stats(item);
      const label = accountLabel(item);
      const balance = left === 0 ? t('usage.none') : t('usage.left', { n: about + number(left) });
      return `<button type="button" class="ai-usage-account" data-ai-account="${esc(item.id)}" data-state="${state}" aria-pressed="${item.active ? 'true' : 'false'}"${switching ? ' disabled' : ''}>
        <span class="ai-usage-account-head"><b>${esc(label)}</b>${item.active ? `<em class="ai-usage-tag">${esc(t('usage.current'))}</em>` : ''}</span>
        <small>${esc(balance)}</small>
      </button>`;
    }).join('')}</div>
    <p class="small">${esc(t('usage.switchNote'))}</p>
  </section>`;
}

/** OpenRouter's free requests left, asked before Cloudflare: { button, panel }. */
function freeHtml() {
  if (!openrouter) return { button: '', panel: '' };
  const { left, limit } = openrouter, known = Number.isFinite(left);
  return {
    button: `<span class="ai-usage-text"><small>OpenRouter</small> <b>${esc(!known ? t('usage.gMissing') : left ? t('usage.fLeft', { n: number(left) }) : t('usage.none'))}</b></span>`,
    panel: `<section class="ai-usage-free"><h3>${esc(t('usage.fTitle'))}</h3><p><span>GLM 5.3 · Nemotron</span><b>${known ? `${number(left)} / ${number(limit)}` : esc(t('usage.gMissing'))}</b></p><p class="small">${esc(t('usage.fNote'))}</p></section>`,
  };
}

function draw() {
  if (!slot?.isConnected) return;
  if (!last) { slot.hidden = true; slot.innerHTML = ''; return; }
  const { resetsAt, accounts = [] } = last, total = last.total || last, free = freeHtml();
  const { limit, used, usedUp, exact } = total;
  const { left, part, state, about } = stats(total);
  const shortLabel = accounts.length > 1 || openrouter ? 'Cloudflare' : t('usage.short');
  const time = new Date(resetsAt).toLocaleTimeString(document.cookie.includes('buiLang=en-US') ? 'en-GB' : 'zh-HK', { hour: 'numeric', minute: '2-digit' });
  slot.hidden = false;
  slot.dataset.state = state;
  slot.innerHTML = `<button type="button" class="ai-usage-btn" id="aiUsageBtn" data-state="${state}" aria-expanded="${open ? 'true' : 'false'}" aria-controls="aiUsagePanel" style="--part:${part}%">
      <span class="ai-gauge"><i></i></span>
      <span class="ai-usage-lines">${free.button}<span class="ai-usage-text"><small>${esc(shortLabel)}</small> <b>${esc(left === 0 ? t('usage.none') : t('usage.left', { n: about + number(left) }))}</b></span></span>
      <span class="ai-usage-caret" aria-hidden="true"></span>
    </button>
    <section class="ai-usage-panel" id="aiUsagePanel" data-state="${state}" ${open ? '' : 'hidden'}>
      ${free.panel}
      <h3>${esc(total.count > 1 ? t('usage.total', { n: total.count }) : t('usage.title'))}</h3>
      <p class="big"><b>${esc(left === 0 ? t('usage.none') : about + number(left))}</b>${left === 0 ? '' : ` ${esc(t('usage.leftOf', { n: number(limit) }))}`}</p>
      <div class="ai-gauge" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(part)}" aria-label="${esc(t('usage.title'))}" style="--part:${part}%"><i></i></div>
      <p>${esc(usedUp ? t('usage.cloudSays') : t('usage.used', { n: about + number(used) }))}</p>
      ${accountsHtml(accounts)}
      <p>${esc(t('usage.reset', { time }))}</p>
      <p>${esc(t('usage.shared'))}</p>
      <p class="small">${esc(t(exact ? 'usage.exact' : 'usage.estimate'))}</p>
    </section>`;
}

async function load({ force = false } = {}) {
  if (loading || switching || (!force && (!slot?.isConnected || document.hidden))) return;
  loading = true;
  // Without the figure the editor still works as before, so a silent failure keeps the last value.
  try { ({ usage: last, openrouter } = await api('/ai-usage')); draw(); } catch { /* the last figure stays */ } finally { loading = false; }
}

async function choose(id) {
  if (switching || !last) return;
  const target = (last.accounts || []).find(item => item.id === id);
  if (!target || target.active) return;
  switching = true;
  if (slot) for (const node of slot.querySelectorAll('.ai-usage-account')) node.disabled = true;
  try {
    const data = await api('/ai-account', { method: 'PUT', body: { account: id } });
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

function setOpen(next) {
  open = Boolean(next);
  draw();
  if (open) void load({ force: true });
}

function ensureListeners() {
  if (listened) return;
  listened = true;
  document.addEventListener('click', event => {
    if (!open || !slot?.isConnected) return;
    if (!event.target.closest('#aiUsage')) setOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !open || !slot?.isConnected || document.querySelector('dialog[open]')) return;
    setOpen(false);
    slot.querySelector('#aiUsageBtn')?.focus();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && slot?.isConnected) void load(); });
  setInterval(() => { if (slot?.isConnected && !document.hidden) void load(); }, 120000);
}

export function mountAiUsage(node) {
  slot = node || null;
  if (!slot) return;
  ensureListeners();
  slot.onclick = event => {
    const account = event.target.closest('.ai-usage-account[data-ai-account]');
    if (account) { event.stopPropagation(); void choose(account.dataset.aiAccount); return; }
    if (event.target.closest('#aiUsageBtn')) { event.stopPropagation(); setOpen(!open); }
  };
  draw();
  void load({ force: !last });
}

export function refreshAiUsage() {
  setTimeout(() => { void load({ force: Boolean(slot?.isConnected) }); }, 400);
}
