'use strict';

// The connection to Cloudflare Workers AI, used by 網上功課 and AI 聊天助手.
// It is called from the server only, so the keys never reach a browser.
// More than one Cloudflare account may be configured (CLOUDFLARE_ACCOUNT_ID /
// CLOUDFLARE_AI_TOKEN, then ...2, ...3, ...). The active choice is kept in
// PlatformSettings so both modules and every restart follow it, and a quota
// refusal (3036 / 4006) moves on to another configured account automatically.
const config = require('../config');
const store = require('../db/jsonStore');
const { getPool } = require('../math-app/db/database');

const SETTING_KEY = 'aiAccount';
const REFRESH_MS = 10000;

const setting = name => String(process.env[name] || '').trim();
const postgres = () => config.db.mode === 'postgres';

/** Every configured Cloudflare account, in numeric slot order, never repeating the same credentials. */
function accounts() {
  const slots = new Set([1]);
  for (const key of Object.keys(process.env)) {
    const match = /^CLOUDFLARE_(?:ACCOUNT_ID|AI_TOKEN)([1-9]\d*)$/.exec(key);
    if (match) slots.add(Number(match[1]));
  }
  const list = [], seen = new Set(), primaryAccount = setting('CLOUDFLARE_ACCOUNT_ID');
  for (const n of [...slots].sort((a, b) => a - b)) {
    const suffix = n === 1 ? '' : String(n);
    const token = setting(`CLOUDFLARE_AI_TOKEN${suffix}`);
    const account = setting(`CLOUDFLARE_ACCOUNT_ID${suffix}`) || (n > 1 && token ? primaryAccount : '');
    if (!account || !token) continue;
    const key = `${account}\0${token}`;
    if (seen.has(key)) continue;
    seen.add(key);
    list.push({ id: String(n), account, token, name: setting(`CLOUDFLARE_ACCOUNT_NAME${suffix}`) });
  }
  return list;
}

let selectedId = '', readAt = 0, reading = null, writes = 0, loaded = false;

const parseChoice = raw => {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    try { const parsed = JSON.parse(trimmed); return String(parsed?.id ?? parsed ?? '').trim(); } catch { return trimmed; }
  }
  if (raw && typeof raw === 'object') return String(raw.id ?? '').trim();
  return '';
};

async function readChoice() {
  if (!postgres()) return parseChoice(store.load().platformSettings?.[SETTING_KEY]);
  try {
    const { rows } = await getPool().query('SELECT SettingValue AS value FROM PlatformSettings WHERE SettingKey = $1', [SETTING_KEY]);
    return rows[0] ? parseChoice(rows[0].value) : '';
  } catch (error) {
    if (error?.code === '42P01') return ''; // a new database: no choice saved yet
    throw error;
  }
}

function refresh() {
  if (reading) return reading;
  const before = writes;
  reading = readChoice().then(found => {
    // A choice saved while this read was under way is newer than what it found.
    if (before === writes) selectedId = found;
    loaded = true;
  }).catch(error => console.warn('[workers-ai] account choice not read', error?.code || error?.message))
    .finally(() => { readAt = Date.now(); reading = null; });
  return reading;
}

/** Wait for the saved choice once after a start, without holding up a request on a slow database. */
async function ready(force = false) {
  if (accounts().length <= 1) return;
  if (!force && loaded && Date.now() - readAt < REFRESH_MS) return;
  const pending = refresh();
  if (!loaded || force) await Promise.race([pending, new Promise(resolve => setTimeout(resolve, 2500).unref())]);
}

function activeAccount(list = accounts()) {
  if (!list.length) return null;
  return list.find(item => item.id === selectedId) || list[0];
}

async function selectAccount(id) {
  const want = String(id ?? '').trim();
  const chosen = accounts().find(item => item.id === want);
  if (!chosen) fail('找不到這個 AI 帳戶。', 400, 'AI_ACCOUNT');
  selectedId = chosen.id;
  writes++;
  loaded = true;
  readAt = Date.now();
  const value = { id: chosen.id, updatedAt: new Date().toISOString() };
  if (postgres()) {
    const pool = getPool();
    await pool.query(`CREATE TABLE IF NOT EXISTS PlatformSettings (
      SettingKey VARCHAR(80) PRIMARY KEY, SettingValue TEXT NOT NULL, UpdatedAt TIMESTAMPTZ DEFAULT NOW())`);
    await pool.query(`INSERT INTO PlatformSettings (SettingKey, SettingValue, UpdatedAt) VALUES ($1, $2, NOW())
      ON CONFLICT (SettingKey) DO UPDATE SET SettingValue = EXCLUDED.SettingValue, UpdatedAt = NOW()`, [SETTING_KEY, JSON.stringify(value)]);
  } else {
    const data = store.load();
    if (!data.platformSettings || typeof data.platformSettings !== 'object') data.platformSettings = {};
    data.platformSettings[SETTING_KEY] = value;
    store.save();
  }
  return { id: chosen.id, name: chosen.name };
}

// The strongest first, whatever order they are named in: about 20 for Qwen and 4 for Gemma on
// Artificial Analysis' index in December 2026. Others keep their places behind Qwen.
const strongest = models => [...models.filter(model => /qwen3\.8-27b/.test(model)), ...models.filter(model => !/qwen3\.8-27b/.test(model))];
const textModels = () => (setting('CLOUDFLARE_AI_TEXT_MODEL') || '@cf/google/gemma-4-26b-a4b-it,@cf/qwen/qwen3.8-27b').split(',').map(item => item.trim()).filter(Boolean);

const settings = (chosen = activeAccount()) => ({
  accountId: chosen?.id || '',
  account: chosen?.account || '',
  token: chosen?.token || '',
  // For pupils, tried in order: the second is used when the first is withdrawn or full.
  // Compared on 2026-12-26 with the same tasks: Gemma was right throughout and
  // cheapest; Qwen writes well at about nine times the cost.
  textModels: textModels(),
  // For teachers, who asked on 2026-12-28 for the strongest to come first.
  bestModels: strongest(textModels()),
  // Reads handwriting. Compared on 2026-12-26: Qwen copied a pupil's mistakes as they
  // were, while Gemma quietly put them right, which is no use for marking.
  readModel: setting('CLOUDFLARE_AI_READ_MODEL') || '@cf/qwen/qwen3.8-27b',
  imageModel: setting('CLOUDFLARE_AI_IMAGE_MODEL') || '@cf/black-forest-labs/flux-1-schnell',
  // Several pictures that must match, drawn on one sheet. Compared on 2026-12-27: it kept
  // one character through four panels and follows a sample picture; flux-1-schnell did neither.
  setModel: setting('CLOUDFLARE_AI_SET_MODEL') || '@cf/black-forest-labs/flux-2-klein-4b',
  base: setting('CLOUDFLARE_AI_BASE_URL') || 'https://api.cloudflare.com/client/v4',
});
const configured = () => accounts().length > 0;

// Told of every answer, { accountId, account, model, body, startedAt, usage, text }, and of
// { accountId, account, refused: true } when the day's allowance has gone. Only the server
// sets this (ai-usage.js), so tests write nothing.
let told = null;
const onUse = fn => { told = fn; };
const tell = event => { try { told?.(event); } catch (error) { console.warn('[workers-ai] use not counted', error.message); } };

function fail(message, status, code) { throw Object.assign(new Error(message), { status, code, expected: true }); }

const quotaCodes = data => (data?.errors || []).map(item => Number(item.code));
// 3036 in the documents, 4006 in what Cloudflare really sends.
const isQuota = data => quotaCodes(data).some(code => [3036, 4006].includes(code));

// `session`: requests that begin with the same words go to the same machine, which has read them
// before: the part it knows costs a ninth with Qwen (Cloudflare, prompt caching).
const send = (chosen, model, body, signal, session = '') => {
  const { base } = settings(chosen);
  if (!chosen?.account || !chosen?.token) fail('AI 未設定。請管理員加入 Cloudflare 帳戶編號和 Workers AI 金鑰。', 503, 'AI_NOT_SET');
  return fetch(`${base}/accounts/${encodeURIComponent(chosen.account)}/ai/run/${model}`, {
    method: 'POST', headers: { Authorization: `Bearer ${chosen.token}`, ...(session ? { 'x-session-affinity': session } : {}), ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }) }, body: body instanceof FormData ? body : JSON.stringify(body), signal });
};
function lost(error) {
  if (error.expected) throw error;
  if (error.name === 'TimeoutError') fail('AI 太久沒有回應，請再試。', 504, 'AI_TIMEOUT');
  fail('暫時連不上 AI，請稍後再試。', 502, 'AI_UNREACHABLE');
}
function refuse(chosen, model, status, data) {
  const codes = quotaCodes(data);
  console.warn('[workers-ai] refused a request', { accountId: chosen?.id, model, status, codes });
  const usedUp = isQuota(data);
  if (usedUp) tell({ accountId: chosen?.id || '', account: chosen?.account || '', refused: true });
  if (usedUp) fail('今日的免費 AI 用量已用完，早上八時會重設。', 429, 'AI_QUOTA');
  if (codes.some(code => [3042, 5007, 5028, 5035].includes(code))) fail('AI 模型已停用或不可用，請管理員更換模型。', 502, 'AI_MODEL');
  if (codes.includes(3040) || status === 429 || status >= 500 || status === 408) fail('AI 現在太忙，請稍後再試。', 503, 'AI_BUSY');
  if ([401, 403].includes(status)) fail('Cloudflare 拒絕了 AI 金鑰，請管理員檢查設定。', 502, 'AI_KEY');
  fail('AI 未能處理這個要求，請修改內容後再試。', 502, 'AI_REJECTED');
}

async function candidates() {
  await ready();
  const list = accounts();
  if (!list.length) fail('AI 未設定。請管理員加入 Cloudflare 帳戶編號和 Workers AI 金鑰。', 503, 'AI_NOT_SET');
  const current = activeAccount(list);
  return { startedWith: current.id, list: [current, ...list.filter(item => item.id !== current.id)] };
}

function rememberFailover(startedWith, chosen) {
  if (chosen.id === startedWith) return Promise.resolve();
  console.log('[workers-ai] switched account on quota', JSON.stringify({ from: startedWith, to: chosen.id }));
  return selectAccount(chosen.id).catch(error => console.warn('[workers-ai] account switch not saved', error.message));
}

/** One whole answer. */
async function call(model, body, timeoutMs) {
  const { startedWith, list } = await candidates();
  for (const [i, chosen] of list.entries()) {
    const startedAt = Date.now();
    let response, data;
    try {
      response = await send(chosen, model, body, AbortSignal.timeout(timeoutMs));
      data = await response.json().catch(() => null);
    } catch (error) { lost(error); }
    if (response.ok && data?.success !== false) {
      await rememberFailover(startedWith, chosen);
      const result = data?.result ?? data;
      tell({ accountId: chosen.id, account: chosen.account, model, body, startedAt, cost: Number(response.headers.get('cf-ai-neurons')) || 0, usage: result?.usage, text: String(result?.choices?.[0]?.message?.content ?? result?.response ?? '') });
      return result;
    }
    if (isQuota(data) && i < list.length - 1) {
      console.warn('[workers-ai] quota reached, trying next account', { accountId: chosen.id, model });
      tell({ accountId: chosen.id, account: chosen.account, refused: true });
      continue;
    }
    return refuse(chosen, model, response.status, data);
  }
  return undefined;
}

/**
 * An answer as it is written: yields { text } and, last, { end } with why it ended
 * ('stop', or 'length' when it reached the limit). When the body offers tools and the
 * model wants some, { calls: [{ id, name, arguments }] } comes just before the end.
 * `signal` stops the model as well. `quietMs`: how long the line may be silent before it is given up.
 */
async function* stream(model, body, { signal, timeoutMs = 120000, quietMs = 0, session = '' } = {}) {
  const { startedWith, list } = await candidates();
  for (const [i, chosen] of list.entries()) {
    const silent = new AbortController(), startedAt = Date.now();
    let silence;
    const heard = () => { clearTimeout(silence); if (quietMs) silence = setTimeout(() => silent.abort(new DOMException('The line is silent', 'TimeoutError')), quietMs); };
    const limit = AbortSignal.any([AbortSignal.timeout(timeoutMs), silent.signal, ...(signal ? [signal] : [])]);
    let response;
    heard();
    try { response = await send(chosen, model, { ...body, stream: true }, limit, session); } catch (error) { clearTimeout(silence); if (signal?.aborted) return; lost(error); }
    if (!response.ok || !/event-stream/.test(response.headers.get('content-type') || '')) {
      const data = await response.json().catch(() => null);
      clearTimeout(silence);
      // Some models answer in one piece all the same.
      const whole = response.ok && data?.success !== false && (data?.result?.choices?.[0]?.message?.content ?? data?.result?.response);
      if (!whole) {
        if (isQuota(data) && i < list.length - 1) {
          console.warn('[workers-ai] quota reached, trying next account', { accountId: chosen.id, model });
          tell({ accountId: chosen.id, account: chosen.account, refused: true });
          continue;
        }
        refuse(chosen, model, response.status, data);
      }
      await rememberFailover(startedWith, chosen);
      const text = typeof whole === 'string' ? whole : JSON.stringify(whole);
      tell({ accountId: chosen.id, account: chosen.account, model, body, startedAt, usage: data?.result?.usage, text });
      yield { text };
      yield { end: 'stop' };
      return;
    }
    const saving = rememberFailover(startedWith, chosen);
    const decoder = new TextDecoder();
    let held = '', end = '', written = '', usage;
    const calls = [], open = new Map();
    try {
      for await (const part of response.body) {
        heard();
        held += decoder.decode(part, { stream: true });
        const rows = held.split('\n');
        held = rows.pop();
        for (const row of rows) {
          if (!row.startsWith('data:')) continue;
          const raw = row.slice(5).trim();
          if (raw === '[DONE]') continue;
          let data;
          try { data = JSON.parse(raw); } catch { continue; }
          if (data.usage) usage = data.usage;
          const choice = data.choices?.[0];
          const text = choice ? choice.delta?.content : data.response;
          if (choice?.finish_reason) end = choice.finish_reason;
          if (typeof text === 'string' && text) { written += text; yield { text }; }
          // A call arrives in pieces: its name first, then its arguments bit by bit. Some of
          // Cloudflare's machines number every call 0, so a new id also begins a new call.
          for (const piece of choice?.delta?.tool_calls || []) {
            const at = piece.index ?? 0;
            let call = open.get(at);
            if (!call || (piece.id && call.id && piece.id !== call.id)) { call = { id: '', name: '', arguments: '' }; open.set(at, call); calls.push(call); }
            if (piece.id) call.id = piece.id;
            if (piece.function?.name) call.name = piece.function.name;
            if (piece.function?.arguments) call.arguments += piece.function.arguments;
          }
        }
      }
    } catch (error) { if (signal?.aborted) return; lost(error); }
    // Runs for an answer that was stopped half way too: that part was used all the same.
    finally { clearTimeout(silence); tell({ accountId: chosen.id, account: chosen.account, model, body, startedAt, usage, text: written + calls.map(call => call.name + call.arguments).join('') }); }
    const wanted = calls.filter(call => call.name);
    if (wanted.length) yield { calls: wanted };
    await saving;
    yield { end: end || 'stop', ...(usage ? { usage } : {}) };
    return;
  }
}

module.exports = { accounts, activeAccount, selectAccount, ready, settings, configured, call, stream, fail, onUse };
