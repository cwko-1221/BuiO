'use strict';

// OpenRouter's free models, for what teachers ask of the AI. Only the two ":free" models named here
// are ever asked, so nothing can be charged. Requests come in the form Workers AI takes
// (shared/ai.js). Pupils never reach it: OpenRouter's terms ask for users of 18 and over.
// More than one OpenRouter API key may be configured (OPENROUTER_API_KEY, then ...2, ...3, ...).
// The active choice is kept in PlatformSettings so both modules and every restart follow it, and a
// quota or key refusal moves on to another configured account automatically.
const { randomUUID } = require('node:crypto');
const config = require('../config');
const store = require('../db/jsonStore');
const { getPool } = require('../math-app/db/database');
const { fail } = require('./workers-ai');

// `sees`: reads pictures. `logs`: its maker keeps what it is sent and asks for no personal data
// (NVIDIA's words on the model's page), so no pupil's record may go there.
const MODELS = [
  { id: 'glm', name: 'GLM 5.3', model: 'z-ai/glm-5.3:free' },
  { id: 'nemotron', name: 'Nemotron 3.5 Super', model: 'nvidia/nemotron-3.5-super-vl:free', sees: true, logs: true },
];
const FIRST = 45000;        // for the first sign of life; another model may take over after that
const SETTING_KEY = 'openrouterAccount';
const REFRESH_MS = 10000;

const setting = name => String(process.env[name] || '').trim();
const postgres = () => config.db.mode === 'postgres';
const day = () => new Date().toISOString().slice(0, 10);
const base = () => setting('OPENROUTER_BASE_URL') || 'https://openrouter.ai/api/v1';

/** Every configured OpenRouter API key, in numeric slot order, never repeating the same key. */
function accounts() {
  const slots = new Set([1]);
  for (const key of Object.keys(process.env)) {
    const match = /^OPENROUTER_API_KEY([1-9]\d*)$/.exec(key);
    if (match) slots.add(Number(match[1]));
  }
  const list = [], seen = new Set();
  for (const n of [...slots].sort((a, b) => a - b)) {
    const suffix = n === 1 ? '' : String(n);
    const key = setting(`OPENROUTER_API_KEY${suffix}`);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    list.push({ id: String(n), key, name: setting(`OPENROUTER_ACCOUNT_NAME${suffix}`) });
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
  }).catch(error => console.warn('[openrouter] account choice not read', error?.code || error?.message))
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

const configured = () => accounts().length > 0;
const find = name => MODELS.find(item => item.model === name);
const isModel = name => Boolean(find(name));
const isChoice = id => MODELS.some(item => item.id === id);
const modelOf = id => MODELS.find(item => item.id === id)?.model || '';
const idOf = name => find(name)?.id || '';
const logs = name => Boolean(find(name)?.logs);

// Accounts/models that have just refused or not answered are left alone for a while.
const until = new Map();
const dailyRefused = new Map();
const restKey = (slot, name) => `${slot.key}\0${name}`;
const rest = (slot, name, ms) => until.set(restKey(slot, name), Date.now() + ms);
const everywhere = (slot, ms) => { for (const item of MODELS) rest(slot, item.model, ms); };
const restAll = (name, ms) => { for (const slot of accounts()) rest(slot, name, ms); };
const wakeAccount = slot => { if (!slot?.key) return; for (const item of MODELS) until.delete(restKey(slot, item.model)); };
const isResting = (slot, name) => (until.get(restKey(slot, name)) || 0) > Date.now();
const resting = name => {
  if (!isModel(name)) return false;
  const list = accounts();
  return list.length > 0 && list.every(slot => isResting(slot, name));
};
const open = ids => (configured() ? ids.map(modelOf).filter(name => name && !resting(name)) : []);

// OpenRouter's own count of today's free requests, cached briefly per key.
const keyCache = new Map();
const keyAsking = new Map();
const usageCacheKey = slot => `${base()}\0${slot.key}`;
const forgetUsage = slot => { if (slot?.key) keyCache.delete(usageCacheKey(slot)); };

async function selectAccount(id) {
  const want = String(id ?? '').trim();
  const chosen = accounts().find(item => item.id === want);
  if (!chosen) fail('找不到這個 AI 帳戶。', 400, 'AI_ACCOUNT');
  selectedId = chosen.id;
  writes++;
  loaded = true;
  readAt = Date.now();
  wakeAccount(chosen);
  forgetUsage(chosen);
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

function rememberFailover(startedWith, chosen) {
  if (chosen.id === startedWith) return Promise.resolve();
  console.log('[openrouter] switched account on quota', JSON.stringify({ from: startedWith, to: chosen.id }));
  return selectAccount(chosen.id).catch(error => console.warn('[openrouter] account switch not saved', error.message));
}

async function accountUsage(slot) {
  const cacheKey = usageCacheKey(slot);
  const cached = keyCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 15000) return cached.data;
  if (keyAsking.has(cacheKey)) return keyAsking.get(cacheKey);
  const work = (async () => {
    let data = null;
    try {
      const response = await fetch(`${base()}/key`, {
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
        headers: { Authorization: `Bearer ${slot.key}` },
      });
      const free = response.ok ? (await response.json()).data?.free_model_daily_requests : null;
      if (Number.isFinite(free?.limit) && Number.isFinite(free?.remaining)) {
        data = { limit: free.limit, left: Math.max(0, free.remaining) };
      }
    } catch { data = null; }
    keyCache.set(cacheKey, { at: Date.now(), data });
    return data;
  })().finally(() => { keyAsking.delete(cacheKey); });
  keyAsking.set(cacheKey, work);
  return work;
}

/** Today's free requests across every configured OpenRouter account, never exposing raw keys. */
async function today({ fresh = false } = {}) {
  const list = accounts();
  if (!list.length) return null;
  await ready(fresh);
  const active = activeAccount(list);
  const figures = await Promise.all(list.map(slot => accountUsage(slot)));
  const todayDay = day();
  const rows = list.map((slot, i) => {
    const figure = figures[i];
    const refusedToday = dailyRefused.get(slot.key) === todayDay;
    const known = Boolean(figure && Number.isFinite(figure.limit) && Number.isFinite(figure.left));
    const limit = known ? figure.limit : null;
    const left = known ? figure.left : null;
    const used = known ? Math.max(0, limit - left) : null;
    const usedUp = known ? left === 0 : refusedToday;
    return {
      id: slot.id,
      name: slot.name || '',
      active: slot.id === active?.id,
      limit,
      left,
      used,
      usedUp,
    };
  });
  const knownRows = rows.filter(row => Number.isFinite(row.limit) && Number.isFinite(row.left));
  const limit = knownRows.length ? knownRows.reduce((sum, row) => sum + row.limit, 0) : null;
  const left = knownRows.length ? knownRows.reduce((sum, row) => sum + row.left, 0) : null;
  const used = knownRows.length ? Math.max(0, limit - left) : null;
  const usedUp = knownRows.length ? left === 0 : rows.every(row => row.usedUp);
  const total = { count: rows.length, known: knownRows.length, limit, left, used, usedUp };
  return {
    limit,
    left,
    used,
    usedUp,
    total,
    activeAccount: active?.id || null,
    accounts: rows,
  };
}

const canFailover = status => status === 429 || status === 402 || status === 401 || status === 403;

function noteRefusal(chosen, status, error, name, tryingNext = false) {
  // Never pass on the response itself, which may quote what was asked or a key.
  console.warn('[openrouter] refused a request', JSON.stringify({ accountId: chosen?.id, model: name, status, ...(tryingNext ? { tryingNext: true } : {}) }));
  const said = JSON.stringify(error || '');
  if (status === 429) {
    // The day's and the minute's limits are for all free models on that account; the maker's own is for one.
    if (/per.?day|daily/i.test(said)) { everywhere(chosen, 3600000); dailyRefused.set(chosen.key, day()); }
    else if (/per.?min/i.test(said)) everywhere(chosen, 60000);
    else rest(chosen, name, 60000);
    forgetUsage(chosen);
    return;
  }
  if (status === 402) { everywhere(chosen, 600000); forgetUsage(chosen); return; }
  if (status === 401 || status === 403) { everywhere(chosen, 60000); forgetUsage(chosen); return; }
  if (status === 404) { restAll(name, 600000); return; }
  if (status === 408 || status >= 500) restAll(name, 30000);
}

function refuse(chosen, status, error, name) {
  noteRefusal(chosen, status, error, name, false);
  if (status === 429) fail('OpenRouter 免費次數已達上限。', 429, 'OPENROUTER_QUOTA');
  if (status === 402) fail('OpenRouter 帳戶餘額不足。', 402, 'OPENROUTER_QUOTA');
  if (status === 401 || status === 403) fail('OpenRouter 拒絕了金鑰或存取要求，請管理員檢查設定。', 403, 'OPENROUTER_KEY');
  if (status === 404) fail('OpenRouter 上的模型暫時不可用。', 502, 'AI_MODEL');
  if (status === 408 || status >= 500) fail('OpenRouter 暫時未能回應，請稍後再試。', 503, 'AI_BUSY');
  fail('OpenRouter 未能處理這個要求。', 502, 'OPENROUTER_REJECTED');
}

async function candidates(name) {
  await ready();
  const list = accounts();
  if (!list.length) fail('未設定 OpenRouter 金鑰。', 503, 'OPENROUTER_OFF');
  const current = activeAccount(list);
  const ordered = [current, ...list.filter(item => item.id !== current.id)];
  const fresh = ordered.filter(item => !isResting(item, name));
  return { startedWith: current.id, list: fresh.length ? fresh : ordered };
}

// What a model thought before it called a tool goes back to it with the result, as OpenRouter
// advises. Neither Workers AI nor Pi has a place for that, so it is kept here by the call's id.
const thoughts = new Map();
function keep(id, model, reasoning) {
  thoughts.set(id, { model, reasoning });
  if (thoughts.size > 500) thoughts.delete(thoughts.keys().next().value);
}
function request(name, { messages, max_completion_tokens: most = 4000, temperature, tools, tool_choice, thinking }) {
  const glm = name === modelOf('glm');
  return {
    model: name, stream: true, stream_options: { include_usage: true },
    messages: messages.map(message => {
      const kept = thoughts.get(message.tool_calls?.[0]?.id);
      return kept?.model === name ? { ...message, reasoning: kept.reasoning } : message;
    }),
    // Thinking counts as output, and GLM always thinks.
    max_tokens: most + (thinking ? 16000 : glm ? 4096 : 0),
    reasoning: glm ? { effort: thinking ? 'high' : 'low' } : { enabled: Boolean(thinking) },
    ...(temperature === undefined ? {} : { temperature }),
    ...(tools?.length ? { tools, tool_choice: tool_choice || 'auto' } : {}),
    // Refused, rather than sent on, if ever only a provider that keeps what it is sent is left.
    ...(logs(name) ? {} : { provider: { data_collection: 'deny' } }),
  };
}

async function* events(body) {
  const decoder = new TextDecoder();
  let held = '';
  for await (const bytes of body) {
    const lines = (held + decoder.decode(bytes, { stream: true })).split('\n');
    held = lines.pop();
    for (const line of lines) if (line.startsWith('data:') && line.slice(5).trim() !== '[DONE]') yield JSON.parse(line.slice(5));
  }
}

/** As workers-ai.js stream(): { text } as it is written, { calls } when it wants tools, and { end }. */
async function* stream(name, body, { signal, timeoutMs = 120000, quietMs = 0 } = {}) {
  if (!configured()) fail('未設定 OpenRouter 金鑰。', 503, 'OPENROUTER_OFF');
  if (!isModel(name)) fail('OpenRouter 模型名稱無效。', 503, 'AI_MODEL');
  const { startedWith, list } = await candidates(name);
  for (let i = 0; i < list.length; i++) {
    const chosen = list[i], hasNext = i < list.length - 1;
    const limit = AbortSignal.timeout(timeoutMs), slow = new AbortController();
    let quiet = setTimeout(() => slow.abort(), Math.min(timeoutMs, body.thinking ? 2 * FIRST : FIRST));
    let yielded = false, failover = false, saving = null;
    const markWorking = () => {
      dailyRefused.delete(chosen.key);
      if (!saving) saving = rememberFailover(startedWith, chosen);
    };
    try {
      const response = await fetch(`${base()}/chat/completions`, {
        method: 'POST', redirect: 'error', signal: AbortSignal.any([...(signal ? [signal] : []), limit, slow.signal]),
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chosen.key}` },
        body: JSON.stringify(request(name, body)),
      });
      if (!response.ok) {
        const error = (await response.json().catch(() => null))?.error;
        if (hasNext && canFailover(response.status)) {
          noteRefusal(chosen, response.status, error, name, true);
          failover = true;
          continue;
        }
        refuse(chosen, response.status, error, name);
      }
      forgetUsage(chosen);
      let end = '', used = null, reasoning = '';
      const calls = [];
      for await (const event of events(response.body)) {
        clearTimeout(quiet);
        if (quietMs) quiet = setTimeout(() => slow.abort(), quietMs);
        const choice = event.choices?.[0];
        const problem = event.error || choice?.error;
        if (problem || choice?.finish_reason === 'error') {
          const status = Number(problem?.code) || 502;
          if (!yielded && hasNext && canFailover(status)) {
            noteRefusal(chosen, status, problem, name, true);
            failover = true;
            break;
          }
          refuse(chosen, status, problem, name);
        }
        if (event.usage) used = event.usage;
        if (choice?.finish_reason) end = choice.finish_reason;
        if (end === 'content_filter') fail('AI 未能提供這個回答，請修改內容後再試。', 502, 'AI_REJECTED');
        if (choice?.delta?.reasoning) reasoning += choice.delta.reasoning;
        if (choice?.delta?.content) { markWorking(); yielded = true; yield { text: choice.delta.content }; }
        for (const piece of choice?.delta?.tool_calls || []) {
          const call = calls[piece.index ?? 0] ||= { id: `r${randomUUID().replaceAll('-', '').slice(0, 24)}`, name: '', arguments: '' };
          if (piece.function?.name) call.name = piece.function.name;
          if (piece.function?.arguments) call.arguments += piece.function.arguments;
        }
      }
      if (failover) continue;
      if (!end) fail('OpenRouter 回應不完整。', 502, 'AI_FORMAT');
      markWorking();
      const wanted = calls.filter(call => call?.name);
      if (wanted.length) { if (reasoning) keep(wanted[0].id, name, reasoning); yield { calls: wanted }; }
      await saving;
      yield { end: end === 'length' ? 'length' : 'stop', ...(used ? { usage: used } : {}) };
      return;
    } catch (error) {
      if (signal?.aborted) return;
      if (error.expected) throw error;
      if (limit.aborted || slow.signal.aborted) { restAll(name, 60000); fail('OpenRouter 太久沒有回應，請再試。', 504, 'AI_TIMEOUT'); }
      if (error instanceof SyntaxError) fail('OpenRouter 回應格式不正確。', 502, 'AI_FORMAT');
      restAll(name, 30000);
      fail('暫時連不上 OpenRouter。', 502, 'AI_UNREACHABLE');
    } finally { clearTimeout(quiet); }
  }
}

module.exports = { accounts, activeAccount, selectAccount, ready, configured, models: () => MODELS, isModel, isChoice, idOf, modelOf, logs, today, open, resting, stream };
