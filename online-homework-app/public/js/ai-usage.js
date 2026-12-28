// Today's AI allowance and Cloudflare / OpenRouter / Google account switching inside 網上功課's AI helper.
import { t, esc, api, toast } from './common.js';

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

let slot = null, last = null, openrouter = null, google = null, open = false, loading = false, switching = false, switchingFree = false, switchingGoogle = false, listened = false;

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

function freeAccountsHtml(accounts) {
  if (!Array.isArray(accounts) || accounts.length <= 1) return '';
  return `<section class="ai-usage-accounts" aria-label="${esc(t('usage.fSwitchTitle'))}">
    <h4>${esc(t('usage.fSwitchTitle'))}</h4>
    <div class="ai-usage-account-list${accounts.length >= 4 ? ' many' : ''}">${accounts.map(item => {
      const { known, left, usedUp, state } = freeStats(item);
      const label = accountLabel(item);
      const balance = usedUp ? t('usage.none') : known ? t('usage.fLeft', { n: number(left) }) : t('usage.gMissing');
      return `<button type="button" class="ai-usage-account" data-openrouter-account="${esc(item.id)}" data-state="${state}" aria-pressed="${item.active ? 'true' : 'false'}"${switchingFree ? ' disabled' : ''}>
        <span class="ai-usage-account-head"><b>${esc(label)}</b>${item.active ? `<em class="ai-usage-tag">${esc(t('usage.current'))}</em>` : ''}</span>
        <small>${esc(balance)}</small>
      </button>`;
    }).join('')}</div>
    <p class="small">${esc(t('usage.fSwitchNote'))}</p>
  </section>`;
}

/** OpenRouter's free requests left across configured accounts, asked before Cloudflare. */
function freeHtml() {
  if (!openrouter) return { button: '', panel: '', state: 'fine', part: 0 };
  const accounts = openrouter.accounts || [];
  const total = openrouter.total || openrouter;
  const count = total.count || accounts.length;
  const { known, left, limit, used, usedUp, part, state } = freeStats(total);
  const summary = count > 1
    ? (known ? `<p class="big"><b>${esc(left === 0 ? t('usage.none') : number(left))}</b>${left === 0 ? '' : ` ${esc(t('usage.fLeftOf', { n: number(limit) }))}`}</p>
        <div class="ai-gauge" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(part)}" aria-label="${esc(t('usage.fTitle'))}" style="--part:${part}%"><i></i></div>
        <p>${esc(t('usage.fUsed', { n: number(used) }))}</p>` : '')
    : `<p class="ai-usage-free-row"><span>GLM 5.3 · Nemotron</span><b>${known ? `${number(left)} / ${number(limit)}` : esc(usedUp ? t('usage.none') : t('usage.gMissing'))}</b></p>`;
  return {
    state,
    part,
    button: `<span class="ai-usage-text"><small>OpenRouter</small> <b>${esc(!known ? (usedUp ? t('usage.none') : t('usage.gMissing')) : left ? t('usage.fLeft', { n: number(left) }) : t('usage.none'))}</b></span>`,
    panel: `<section class="ai-usage-free" data-state="${state}">
      <h3>${esc(count > 1 ? t('usage.fTotal', { n: count }) : t('usage.fTitle'))}</h3>
      ${summary}
      ${freeAccountsHtml(accounts)}
      <p class="small">${esc(t('usage.fNote'))}</p>
    </section>`,
  };
}

function googleAccountsHtml(accounts) {
  if (!Array.isArray(accounts) || accounts.length <= 1) return '';
  return `<section class="ai-usage-accounts" aria-label="${esc(t('usage.gSwitchTitle'))}">
    <h4>${esc(t('usage.gSwitchTitle'))}</h4>
    <div class="ai-usage-account-list${accounts.length >= 4 ? ' many' : ''}">${accounts.map(item => {
      const { known, left, usedUp, state } = freeStats(item);
      const label = accountLabel(item);
      const balance = usedUp ? t('usage.none') : known ? t('usage.gLeft', { n: number(left) }) : t('usage.gMissing');
      return `<button type="button" class="ai-usage-account" data-google-account="${esc(item.id)}" data-state="${state}" aria-pressed="${item.active ? 'true' : 'false'}"${switchingGoogle ? ' disabled' : ''}>
        <span class="ai-usage-account-head"><b>${esc(label)}</b>${item.active ? `<em class="ai-usage-tag">${esc(t('usage.current'))}</em>` : ''}</span>
        <small>${esc(balance)}</small>
      </button>`;
    }).join('')}</div>
    <p class="small">${esc(t('usage.gSwitchNote'))}</p>
  </section>`;
}

/** Google's combined free-tier request estimates across configured API keys. */
function googleHtml() {
  if (!google) return { button: '', panel: '', state: 'fine', part: 0 };
  const rows = Array.isArray(google) ? google : (google.models || []);
  const accounts = Array.isArray(google) ? [] : (google.accounts || []);
  const count = google.total?.count || accounts.length;
  const left = Number.isFinite(google.left) ? google.left : rows.reduce((sum, item) => sum + (item.left || 0), 0);
  const limit = Number.isFinite(google.limit) ? google.limit : rows.reduce((sum, item) => sum + (item.limit || 0), 0);
  const used = limit ? Math.max(0, limit - left) : 0;
  const part = limit ? Math.min(100, used / limit * 100) : 0;
  const state = !limit ? 'fine' : !left ? 'none' : part >= 80 ? 'low' : 'fine';
  return {
    state,
    part,
    button: `<span class="ai-usage-text"><small>Google</small> <b>${esc(!limit ? t('usage.gMissing') : left ? t('usage.gLeft', { n: number(left) }) : t('usage.none'))}</b></span>`,
    panel: `<section class="ai-usage-free ai-usage-google" data-state="${state}">
      <h3>${esc(count > 1 ? t('usage.gTotal', { n: count }) : t('usage.gTitle'))}</h3>
      ${rows.map(item => `<p class="ai-usage-free-row"><span>${esc(item.name)}</span><b>${item.limit ? `${number(item.left)} / ${number(item.limit)}` : esc(t('usage.gMissing'))}</b></p>`).join('')}
      ${googleAccountsHtml(accounts)}
      <p class="small">${esc(t('usage.gNote'))}</p>
    </section>`,
  };
}

function draw() {
  if (!slot?.isConnected) return;
  if (!last && !openrouter && !google) { slot.hidden = true; slot.innerHTML = ''; return; }
  const free = freeHtml(), goog = googleHtml();
  if (!last) {
    const primary = openrouter ? free : goog;
    slot.hidden = false;
    slot.dataset.state = primary.state;
    slot.innerHTML = `<button type="button" class="ai-usage-btn" id="aiUsageBtn" data-state="${primary.state}" aria-expanded="${open ? 'true' : 'false'}" aria-controls="aiUsagePanel" style="--part:${primary.part}%">
        <span class="ai-gauge"><i></i></span>
        <span class="ai-usage-lines">${free.button}${goog.button}</span>
        <span class="ai-usage-caret" aria-hidden="true"></span>
      </button>
      <section class="ai-usage-panel" id="aiUsagePanel" data-state="${primary.state}" ${open ? '' : 'hidden'}>${free.panel}${goog.panel}</section>`;
    return;
  }
  const { resetsAt, accounts = [] } = last, total = last.total || last;
  const { limit, used, usedUp, exact } = total;
  const { left, part, state, about } = stats(total);
  const shortLabel = accounts.length > 1 || openrouter || google ? 'Cloudflare' : t('usage.short');
  const time = new Date(resetsAt).toLocaleTimeString(document.cookie.includes('buiLang=en-US') ? 'en-GB' : 'zh-HK', { hour: 'numeric', minute: '2-digit' });
  slot.hidden = false;
  slot.dataset.state = state;
  slot.innerHTML = `<button type="button" class="ai-usage-btn" id="aiUsageBtn" data-state="${state}" aria-expanded="${open ? 'true' : 'false'}" aria-controls="aiUsagePanel" style="--part:${part}%">
      <span class="ai-gauge"><i></i></span>
      <span class="ai-usage-lines">${free.button}${goog.button}<span class="ai-usage-text"><small>${esc(shortLabel)}</small> <b>${esc(left === 0 ? t('usage.none') : t('usage.left', { n: about + number(left) }))}</b></span></span>
      <span class="ai-usage-caret" aria-hidden="true"></span>
    </button>
    <section class="ai-usage-panel" id="aiUsagePanel" data-state="${state}" ${open ? '' : 'hidden'}>
      ${free.panel}
      ${goog.panel}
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
  if (loading || switching || switchingFree || switchingGoogle || (!force && (!slot?.isConnected || document.hidden))) return;
  loading = true;
  // Without the figure the editor still works as before, so a silent failure keeps the last value.
  try { ({ usage: last, openrouter, google } = await api('/ai-usage')); draw(); } catch { /* the last figure stays */ } finally { loading = false; }
}

async function choose(id) {
  if (switching || !last) return;
  const target = (last.accounts || []).find(item => item.id === id);
  if (!target || target.active) return;
  switching = true;
  if (slot) for (const node of slot.querySelectorAll('.ai-usage-account[data-ai-account]')) node.disabled = true;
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

async function chooseFree(id) {
  if (switchingFree || !openrouter) return;
  const target = (openrouter.accounts || []).find(item => item.id === id);
  if (!target || target.active) return;
  switchingFree = true;
  if (slot) for (const node of slot.querySelectorAll('.ai-usage-account[data-openrouter-account]')) node.disabled = true;
  try {
    const data = await api('/openrouter-account', { method: 'PUT', body: { account: id } });
    openrouter = data.openrouter;
    const chosen = (openrouter?.accounts || []).find(item => item.id === data.account) || target;
    toast(t('usage.fSwitched', { name: accountLabel(chosen) }));
  } catch (error) {
    toast(error.message, true);
  } finally {
    switchingFree = false;
    draw();
  }
}

async function chooseGoogle(id) {
  if (switchingGoogle || !google) return;
  const target = (google.accounts || []).find(item => item.id === id);
  if (!target || target.active) return;
  switchingGoogle = true;
  if (slot) for (const node of slot.querySelectorAll('.ai-usage-account[data-google-account]')) node.disabled = true;
  try {
    const data = await api('/google-account', { method: 'PUT', body: { account: id } });
    google = data.google;
    const chosen = (google?.accounts || []).find(item => item.id === data.account) || target;
    toast(t('usage.gSwitched', { name: accountLabel(chosen) }));
  } catch (error) {
    toast(error.message, true);
  } finally {
    switchingGoogle = false;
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
    const googleAccount = event.target.closest('.ai-usage-account[data-google-account]');
    if (googleAccount) { event.stopPropagation(); void chooseGoogle(googleAccount.dataset.googleAccount); return; }
    const openrouterAccount = event.target.closest('.ai-usage-account[data-openrouter-account]');
    if (openrouterAccount) { event.stopPropagation(); void chooseFree(openrouterAccount.dataset.openrouterAccount); return; }
    const account = event.target.closest('.ai-usage-account[data-ai-account]');
    if (account) { event.stopPropagation(); void choose(account.dataset.aiAccount); return; }
    if (event.target.closest('#aiUsageBtn')) { event.stopPropagation(); setOpen(!open); }
  };
  draw();
  void load({ force: !last && !openrouter && !google });
}

export function refreshAiUsage() {
  setTimeout(() => { void load({ force: Boolean(slot?.isConnected) }); }, 400);
}
