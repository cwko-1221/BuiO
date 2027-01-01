'use strict';

// Google AI Studio (Gemini API), for what teachers ask of the AI. Its quota is separate from
// Workers AI. Requests come in the form Workers AI takes and are put into Google's own here, so
// that every module can use either (shared/ai.js). Pupils never reach it: Google's terms do not
// allow users under 18.
// Google is manual only. Set GOOGLE_AI=off to disable.
// More than one Gemini API key may be configured (GEMINI_API_KEY, then ...2, ...3, ...). The
// active choice is kept in PlatformSettings so both modules and every restart follow it, and a
// quota or key refusal moves on to another configured account automatically.
const { randomUUID } = require('node:crypto');
const config = require('../config');
const store = require('../db/jsonStore');
const { getPool } = require('../math-app/db/database');
const { fail } = require('./workers-ai');
const usage = require('./google-usage');

const GEMMA = 'gemma-4-31b-it', FLASH = 'gemini-3.8-flash';
const LITE = 'gemini-3.1-flash-lite';
const FIRST = 45000;        // for the first words; another model may take over after that
const SETTING_KEY = 'googleAccount';
const REFRESH_MS = 10000;

const setting = name => String(process.env[name] || '').trim();
const postgres = () => config.db.mode === 'postgres';
const enabled = () => !/^(off|false|0)$/i.test(setting('GOOGLE_AI'));
const model = () => setting('GEMINI_MODEL') || 'gemini-helium';
const base = () => setting('GEMINI_BASE_URL') || 'https://generativelanguage.googleapis.com/v1beta';
const isModel = name => name === GEMMA || /^gemini-[\w.-]+$/.test(name);
const label = () => ({ 'gemini-helium': 'Gemini Helium', 'gemini-4-hydrogen': 'Gemini Hydrogen' })[model()] || (isModel(model()) ? model() : 'Gemini');

/** Every configured Gemini API key, in numeric slot order, never repeating the same key. */
function accounts() {
  const slots = new Set([1]);
  for (const key of Object.keys(process.env)) {
    const match = /^GEMINI_API_KEY([1-9]\d*)$/.exec(key);
    if (match) slots.add(Number(match[1]));
  }
  const list = [], seen = new Set();
  for (const n of [...slots].sort((a, b) => a - b)) {
    const suffix = n === 1 ? '' : String(n);
    const key = setting(`GEMINI_API_KEY${suffix}`);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    list.push({ id: String(n), key, name: setting(`GEMINI_ACCOUNT_NAME${suffix}`) });
  }
  return list;
}

const configured = () => enabled() && accounts().length > 0;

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
  }).catch(error => console.warn('[google-ai] account choice not read', error?.code || error?.message))
    .finally(() => { readAt = Date.now(); reading = null; });
  return reading;
}

/** Wait for the saved choice once after a start, without holding up a request on a slow database. */
async function ready(force = false) {
  if (!configured() || accounts().length <= 1) return;
  if (!force && loaded && Date.now() - readAt < REFRESH_MS) return;
  const pending = refresh();
  if (!loaded || force) await Promise.race([pending, new Promise(resolve => setTimeout(resolve, 2500).unref())]);
}

function activeAccount(list = accounts()) {
  if (!list.length) return null;
  return list.find(item => item.id === selectedId) || list[0];
}

/** `limit`: requests a day on the free tier per API key, an estimate. */
function models() {
  const list = [
    { id: 'gemma31', name: 'Gemma 4 31B', model: GEMMA, limit: 14400 },
    { id: 'gemini', name: label(), model: model(), limit: ['gemini-helium', 'gemini-4-hydrogen', FLASH].includes(model()) ? 20 : null },
  ];
  if (model() !== FLASH) list.push({ id: 'flash38', name: 'Gemini 3.8 Flash', model: FLASH, limit: 20 });
  if (model() !== LITE) list.push({ id: 'flashLite', name: 'Gemini 3.1 Flash-Lite', model: LITE, limit: null });
  return list;
}
const isGoogle = id => models().some(item => item.id === id);
const modelOf = id => models().find(item => item.id === id)?.model || '';
const idOf = name => models().find(item => item.model === name)?.id || '';

// Accounts/models that have just refused or not answered are left alone for a while.
const until = new Map();
const restKey = (slot, name) => `${slot.key}\0${name}`;
const rest = (slot, name, ms) => until.set(restKey(slot, name), Date.now() + ms);
const everywhere = (slot, ms) => { for (const item of models()) rest(slot, item.model, ms); };
const restAll = (name, ms) => { for (const slot of accounts()) rest(slot, name, ms); };
const everywhereAll = ms => { for (const slot of accounts()) everywhere(slot, ms); };
const wakeAccount = slot => { if (!slot?.key) return; for (const item of models()) until.delete(restKey(slot, item.model)); };
const isResting = (slot, name) => (until.get(restKey(slot, name)) || 0) > Date.now();
const resting = name => {
  if (!isModel(name)) return false;
  const list = configured() ? accounts() : [];
  return list.length > 0 && list.every(slot => isResting(slot, name));
};

async function selectAccount(id) {
  const want = String(id ?? '').trim();
  const list = configured() ? accounts() : [];
  const chosen = list.find(item => item.id === want);
  if (!chosen) fail('找不到這個 AI 帳戶。', 400, 'AI_ACCOUNT');
  selectedId = chosen.id;
  writes++;
  loaded = true;
  readAt = Date.now();
  wakeAccount(chosen);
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
  console.log('[google-ai] switched account on quota', JSON.stringify({ from: startedWith, to: chosen.id }));
  return selectAccount(chosen.id).catch(error => console.warn('[google-ai] account switch not saved', error.message));
}

async function today({ fresh = false } = {}) {
  if (!configured()) return null;
  await ready(fresh);
  const list = accounts();
  const active = activeAccount(list);
  return usage.today(models(), list, active?.id || '');
}

/** Of these choices, the models that can be asked now on at least one configured account, in the same order. */
async function open(ids) {
  if (!configured()) return [];
  const list = accounts();
  const info = await today();
  return ids.map(modelOf).filter((name, idx) => {
    if (!name) return false;
    const id = ids[idx];
    return list.some((slot, slotIdx) => {
      if (isResting(slot, name)) return false;
      const row = info?.accounts?.[slotIdx]?.models?.find(item => item.id === id);
      return !row || row.left !== 0;
    });
  });
}

const isRegionError = error => /location|region|country/i.test(error?.message || '');
const isKeyError = (status, error) => !isRegionError(error) && (status === 401 || status === 403 || /api.?key/i.test(error?.message || '') || Boolean(error?.details?.some?.(item => item.reason?.startsWith('API_KEY_'))));
const isDailyQuota = error => /per.?day|daily|\bRPD\b/i.test(JSON.stringify(error || ''));
const canFailover = (status, error) => !isRegionError(error) && (status === 429 || isKeyError(status, error));

function noteRefusal(chosen, status, error, name, tryingNext = false) {
  // Never pass Google's response (which may quote request data or a key) through to the page or log.
  console.warn('[google-ai] refused a request', JSON.stringify({ accountId: chosen?.id, model: name, status, ...(tryingNext ? { tryingNext: true } : {}) }));
  if (status === 429) {
    rest(chosen, name, isDailyQuota(error) ? 3600000 : 60000);
    return;
  }
  if (isRegionError(error)) { everywhereAll(600000); return; }
  if (isKeyError(status, error)) { everywhere(chosen, 60000); return; }
  if (status === 404) { restAll(name, 600000); return; }
  if (status >= 500) restAll(name, 30000);
}

function refuse(chosen, status, error, name) {
  noteRefusal(chosen, status, error, name, false);
  if (status === 429) {
    const daily = isDailyQuota(error);
    throw Object.assign(new Error('Google 已達用量上限。'), { expected: true, status, daily, code: 'GEMINI_QUOTA' });
  }
  if (isRegionError(error)) fail('這個地區未能使用 Gemini API。', 403, 'GEMINI_REGION');
  if (isKeyError(status, error)) fail('Google 拒絕了金鑰或存取要求，請管理員檢查設定。', 403, 'GEMINI_KEY');
  if (status === 404) fail('Gemini 模型不可用，請管理員檢查設定。', 502, 'AI_MODEL');
  if (status === 408 || status === 504) fail('Google 回應逾時。', 504, 'AI_TIMEOUT');
  if (status >= 500) fail('Gemini 暫時未能回應，請稍後再試。', 503, 'AI_BUSY');
  fail('Google 未能處理這個要求，請檢查內容或模型設定。', 502, 'GEMINI_REJECTED');
}

async function candidates(name) {
  await ready();
  const list = accounts();
  if (!enabled() || !list.length) fail('未設定 Gemini 金鑰。', 503, 'GEMINI_OFF');
  const current = activeAccount(list);
  const ordered = [current, ...list.filter(item => item.id !== current.id)];
  const exhausted = await usage.exhaustedAccounts(list, name);
  const fresh = ordered.filter(slot => !isResting(slot, name) && !exhausted.has(slot.key));
  if (fresh.length) return { startedWith: current.id, list: fresh };
  const awake = ordered.filter(slot => !isResting(slot, name));
  return { startedWith: current.id, list: awake.length ? awake : ordered };
}

// ---------------------------------------------------------------- Google's own form
// Gemini wants the signature of each call back with it. Neither Workers AI nor Pi has a place for
// one, so they are kept here by the call's id. A call another model made has none: Google names
// this value for those.
const signatures = new Map(), NONE = 'skip_thought_signature_validator';
function keep(id, signature) {
  signatures.set(id, signature);
  if (signatures.size > 2000) signatures.delete(signatures.keys().next().value);
}
const parsed = text => { try { const value = JSON.parse(text || '{}'); return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; } catch { return {}; } };
function partsOf(content) {
  return (Array.isArray(content) ? content : [{ type: 'text', text: content }]).flatMap(part => {
    const picture = /^data:([^;]+);base64,([\s\S]+)$/.exec(part.image_url?.url || '');
    return picture ? [{ inlineData: { mimeType: picture[1], data: picture[2] } }] : part.text ? [{ text: String(part.text) }] : [];
  });
}
function request(name, body) {
  const system = [], contents = [], called = new Map(), gemma = name === GEMMA;
  const add = (role, parts) => { if (!parts.length) return; const last = contents.at(-1); if (last?.role === role) last.parts.push(...parts); else contents.push({ role, parts }); };
  for (const { role, content, tool_calls: calls, tool_call_id: id } of body.messages) {
    if (role === 'system') system.push(...partsOf(content));
    else if (role === 'tool') add('user', [{ functionResponse: { name: called.get(id) || 'tool', response: { result: partsOf(content).map(part => part.text || '').join('\n') } } }]);
    else if (role === 'assistant') add('model', [...partsOf(content), ...(calls || []).map((call, i) => {
      called.set(call.id, call.function.name);
      const signature = signatures.get(call.id) ?? (i || gemma ? '' : NONE);
      return { functionCall: { name: call.function.name, args: parsed(call.function.arguments) }, ...(signature ? { thoughtSignature: signature } : {}) };
    })]);
    else add('user', partsOf(content));
  }
  const level = gemma ? (body.thinking ? 'high' : 'minimal') : /^gemini-(helium|4-)/.test(name) ? (body.thinking ? 'high' : 'medium') : '';
  return {
    ...(system.length ? { systemInstruction: { parts: system } } : {}), contents,
    ...(body.tools?.length ? {
      tools: [{ functionDeclarations: body.tools.map(({ function: { name: tool, description, parameters } }) => ({ name: tool, description, ...(parameters ? { parametersJsonSchema: parameters } : {}) })) }],
      toolConfig: { functionCallingConfig: { mode: { required: 'ANY', none: 'NONE' }[body.tool_choice] || 'AUTO' } },
    } : {}),
    // Thinking counts as output. Gemini is meant to be left at its own temperature.
    generationConfig: { maxOutputTokens: (body.max_completion_tokens || 4000) + (body.thinking ? 12288 : 4096), ...(gemma && body.temperature !== undefined ? { temperature: body.temperature } : {}), ...(level ? { thinkingConfig: { thinkingLevel: level } } : {}) },
  };
}

async function* events(body) {
  const decoder = new TextDecoder();
  let held = '';
  for await (const bytes of body) {
    const lines = (held + decoder.decode(bytes, { stream: true })).split('\n');
    held = lines.pop();
    for (const line of lines) if (line.startsWith('data:')) yield JSON.parse(line.slice(5));
  }
  held += decoder.decode();
  if (held.startsWith('data:')) yield JSON.parse(held.slice(5));
}

/** As workers-ai.js stream(): { text } as it is written, { calls } when it wants tools, and { end }. */
async function* stream(name, body, { signal, timeoutMs = 120000, quietMs = 0 } = {}) {
  if (!configured()) fail('未設定 Gemini 金鑰。', 503, 'GEMINI_OFF');
  if (!isModel(name)) fail('Gemini 模型名稱無效。', 503, 'AI_MODEL');
  const { startedWith, list } = await candidates(name);
  const started = usage.day();
  for (let i = 0; i < list.length; i++) {
    const chosen = list[i], hasNext = i < list.length - 1;
    const limit = AbortSignal.timeout(timeoutMs), slow = new AbortController();
    let quiet = setTimeout(() => slow.abort(), Math.min(timeoutMs, body.thinking ? 2 * FIRST : FIRST));
    let yielded = false, failover = false, tracked = null;
    const markWorking = () => {
      if (!tracked) tracked = Promise.all([usage.record(chosen.key, name, false, started), rememberFailover(startedWith, chosen)]);
    };
    try {
      const response = await fetch(`${base()}/models/${name}:streamGenerateContent?alt=sse`, {
        method: 'POST', redirect: 'error', signal: AbortSignal.any([...(signal ? [signal] : []), limit, slow.signal]),
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chosen.key },
        body: JSON.stringify(request(name, body)),
      });
      if (!response.ok) {
        const error = (await response.json().catch(() => null))?.error;
        if (hasNext && canFailover(response.status, error)) {
          noteRefusal(chosen, response.status, error, name, true);
          if (response.status === 429 && isDailyQuota(error)) await usage.record(chosen.key, name, true, started);
          failover = true;
          continue;
        }
        refuse(chosen, response.status, error, name);
      }
      let end = '', used = null;
      const calls = [];
      for await (const event of events(response.body)) {
        // `quietMs`: how long it may say nothing once it has begun.
        clearTimeout(quiet);
        if (quietMs) quiet = setTimeout(() => slow.abort(), quietMs);
        if (event.error) {
          const status = Number(event.error.code) || 502;
          if (!yielded && hasNext && canFailover(status, event.error)) {
            noteRefusal(chosen, status, event.error, name, true);
            if (status === 429 && isDailyQuota(event.error)) await usage.record(chosen.key, name, true, started);
            failover = true;
            break;
          }
          refuse(chosen, status, event.error, name);
        }
        if (event.usageMetadata) used = { prompt_tokens: event.usageMetadata.promptTokenCount || 0, completion_tokens: (event.usageMetadata.candidatesTokenCount || 0) + (event.usageMetadata.thoughtsTokenCount || 0) };
        const candidate = event.candidates?.[0];
        if (event.promptFeedback?.blockReason || (candidate?.finishReason && !['STOP', 'MAX_TOKENS'].includes(candidate.finishReason))) {
          fail('Gemini 未能提供這個回答，請修改內容後再試。', 502, 'AI_REJECTED');
        }
        for (const part of candidate?.content?.parts || []) {
          if (part.functionCall?.name) {
            markWorking();
            const id = `g${randomUUID().replaceAll('-', '').slice(0, 24)}`;
            keep(id, part.thoughtSignature || '');
            calls.push({ id, name: part.functionCall.name, arguments: JSON.stringify(part.functionCall.args || {}) });
          } else if (!part.thought && typeof part.text === 'string' && part.text) {
            markWorking();
            yielded = true;
            yield { text: part.text };
          }
        }
        if (candidate?.finishReason) end = candidate.finishReason === 'MAX_TOKENS' ? 'length' : 'stop';
      }
      if (failover) continue;
      if (!end) fail('Gemini 回應不完整。', 502, 'AI_FORMAT');
      markWorking();
      await tracked;
      if (calls.length) yield { calls };
      yield { end, ...(used ? { usage: used } : {}) };
      return;
    } catch (error) {
      if (error.daily) await usage.record(chosen.key, name, true, started);
      if (signal?.aborted) return;
      if (error.expected) throw error;
      if (limit.aborted || slow.signal.aborted) {
        console.warn('[google-ai] timeout', JSON.stringify({ accountId: chosen.id, model: name, yielded, deadline: limit.aborted ? 'total' : 'silence' }));
        restAll(name, 60000);
        fail('Gemini 太久沒有回應，請再試。', 504, 'AI_TIMEOUT');
      }
      if (error instanceof SyntaxError) fail('Gemini 回應格式不正確。', 502, 'AI_FORMAT');
      restAll(name, 30000);
      fail('暫時連不上 Gemini。', 502, 'AI_UNREACHABLE');
    } finally { clearTimeout(quiet); }
  }
}

module.exports = { accounts, activeAccount, selectAccount, ready, configured, models, isGoogle, isModel, idOf, modelOf, today, open, resting, stream };
