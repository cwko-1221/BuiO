'use strict';

// Google AI Studio (Gemini API), for what teachers ask of the AI. Its quota is separate from
// Workers AI. Requests come in the form Workers AI takes and are put into Google's own here, so
// that every module can use either (shared/ai.js). Pupils never reach it: Google's terms do not
// allow users under 18.
// Switched off since 2026-12-27: Google does not offer the API in Hong Kong. GOOGLE_AI=on brings it back.
const { randomUUID } = require('node:crypto');
const { fail } = require('./workers-ai');
const usage = require('./google-usage');

const GEMMA = 'gemma-4-31b-it', FLASH = 'gemini-3.8-flash';
const FIRST = 45000;        // for the first words; another model may take over after that
const setting = name => String(process.env[name] || '').trim();
const key = () => setting('GEMINI_API_KEY');
const configured = () => setting('GOOGLE_AI') === 'on' && Boolean(key());
const model = () => setting('GEMINI_MODEL') || 'gemini-helium';
const base = () => setting('GEMINI_BASE_URL') || 'https://generativelanguage.googleapis.com/v1beta';
const isModel = name => name === GEMMA || /^gemini-[\w.-]+$/.test(name);
const label = () => ({ 'gemini-helium': 'Gemini Helium', 'gemini-4-hydrogen': 'Gemini Hydrogen' })[model()] || (isModel(model()) ? model() : 'Gemini');

/** `limit`: requests a day on the free tier, an estimate. */
function models() {
  const list = [
    { id: 'gemma31', name: 'Gemma 4 31B', model: GEMMA, limit: 14400 },
    { id: 'gemini', name: label(), model: model(), limit: ['gemini-helium', 'gemini-4-hydrogen', FLASH].includes(model()) ? 20 : null },
  ];
  if (model() !== FLASH) list.push({ id: 'flash38', name: 'Gemini 3.8 Flash', model: FLASH, limit: 20 });
  return list;
}
const isGoogle = id => ['gemma31', 'gemini', 'flash38'].includes(id);
const modelOf = id => models().find(item => item.id === id)?.model || '';
const idOf = name => models().find(item => item.model === name)?.id || '';
const today = () => usage.today(models());

// Models that have just refused or not answered are left alone for a while.
const until = new Map();
const rest = (name, ms) => until.set(name, Date.now() + ms);
const resting = name => (until.get(name) || 0) > Date.now();
/** Of these choices, the models that can be asked now, in the same order. */
async function open(ids) {
  if (!configured()) return [];
  const spent = new Set((await today()).filter(row => row.left === 0).map(row => row.id));
  return ids.filter(id => !spent.has(id)).map(modelOf).filter(name => name && !resting(name));
}

function refuse(status, error, name) {
  // Never pass Google's response (which may quote request data) through to the page or log.
  console.warn('[google-ai] refused a request', JSON.stringify({ model: name, status }));
  if (status === 429) {
    const daily = /per.?day|daily|\bRPD\b/i.test(JSON.stringify(error));
    rest(name, 60000);
    throw Object.assign(new Error('Google 已達用量上限。'), { expected: true, status, daily, code: 'GEMINI_QUOTA' });
  }
  const everywhere = ms => { for (const item of models()) rest(item.model, ms); };
  if (/location|region|country/i.test(error?.message || '')) { everywhere(600000); fail('這個地區未能使用 Gemini API。', 403, 'GEMINI_REGION'); }
  if (status === 401 || status === 403 || /api.?key/i.test(error?.message || '') || error?.details?.some?.(item => item.reason?.startsWith('API_KEY_'))) {
    everywhere(60000);
    fail('Google 拒絕了金鑰或存取要求，請管理員檢查設定。', 403, 'GEMINI_KEY');
  }
  if (status === 404) { rest(name, 600000); fail('Gemini 模型不可用，請管理員檢查設定。', 502, 'AI_MODEL'); }
  if (status >= 500) { rest(name, 30000); fail('Gemini 暫時未能回應，請稍後再試。', 503, 'AI_BUSY'); }
  fail('Google 未能處理這個要求，請檢查內容或模型設定。', 502, 'GEMINI_REJECTED');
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
  const level = gemma ? (body.thinking ? 'high' : 'minimal') : /^gemini-(helium|4-)/.test(name) ? 'medium' : '';
  return {
    ...(system.length ? { systemInstruction: { parts: system } } : {}), contents,
    ...(body.tools?.length ? {
      tools: [{ functionDeclarations: body.tools.map(({ function: { name: tool, description, parameters } }) => ({ name: tool, description, ...(parameters ? { parametersJsonSchema: parameters } : {}) })) }],
      toolConfig: { functionCallingConfig: { mode: { required: 'ANY', none: 'NONE' }[body.tool_choice] || 'AUTO' } },
    } : {}),
    // Thinking counts as output. Gemini is meant to be left at its own temperature.
    generationConfig: { maxOutputTokens: (body.max_completion_tokens || 4000) + 4096, ...(gemma && body.temperature !== undefined ? { temperature: body.temperature } : {}), ...(level ? { thinkingConfig: { thinkingLevel: level } } : {}) },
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
  const limit = AbortSignal.timeout(timeoutMs), slow = new AbortController(), started = usage.day();
  let quiet = setTimeout(() => slow.abort(), Math.min(timeoutMs, body.thinking ? 2 * FIRST : FIRST));
  try {
    const response = await fetch(`${base()}/models/${name}:streamGenerateContent?alt=sse`, {
      method: 'POST', redirect: 'error', signal: AbortSignal.any([...(signal ? [signal] : []), limit, slow.signal]),
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key() },
      body: JSON.stringify(request(name, body)),
    });
    if (!response.ok) refuse(response.status, (await response.json().catch(() => null))?.error, name);
    await usage.record(name, false, started);
    let end = '', used = null;
    const calls = [];
    for await (const event of events(response.body)) {
      // `quietMs`: how long it may say nothing once it has begun.
      clearTimeout(quiet);
      if (quietMs) quiet = setTimeout(() => slow.abort(), quietMs);
      if (event.error) refuse(event.error.code, event.error, name);
      if (event.usageMetadata) used = { prompt_tokens: event.usageMetadata.promptTokenCount || 0, completion_tokens: (event.usageMetadata.candidatesTokenCount || 0) + (event.usageMetadata.thoughtsTokenCount || 0) };
      const candidate = event.candidates?.[0];
      if (event.promptFeedback?.blockReason || (candidate?.finishReason && !['STOP', 'MAX_TOKENS'].includes(candidate.finishReason))) {
        fail('Gemini 未能提供這個回答，請修改內容後再試。', 502, 'AI_REJECTED');
      }
      for (const part of candidate?.content?.parts || []) {
        if (part.functionCall?.name) {
          const id = `g${randomUUID().replaceAll('-', '').slice(0, 24)}`;
          keep(id, part.thoughtSignature || '');
          calls.push({ id, name: part.functionCall.name, arguments: JSON.stringify(part.functionCall.args || {}) });
        } else if (!part.thought && typeof part.text === 'string' && part.text) yield { text: part.text };
      }
      if (candidate?.finishReason) end = candidate.finishReason === 'MAX_TOKENS' ? 'length' : 'stop';
    }
    if (!end) fail('Gemini 回應不完整。', 502, 'AI_FORMAT');
    if (calls.length) yield { calls };
    yield { end, ...(used ? { usage: used } : {}) };
  } catch (error) {
    if (error.daily) await usage.record(name, true, started);
    if (signal?.aborted) return;
    if (error.expected) throw error;
    if (limit.aborted || slow.signal.aborted) { rest(name, 60000); fail('Gemini 太久沒有回應，請再試。', 504, 'AI_TIMEOUT'); }
    if (error instanceof SyntaxError) fail('Gemini 回應格式不正確。', 502, 'AI_FORMAT');
    rest(name, 30000);
    fail('暫時連不上 Gemini。', 502, 'AI_UNREACHABLE');
  } finally { clearTimeout(quiet); }
}

module.exports = { configured, models, isGoogle, isModel, idOf, modelOf, today, open, resting, stream };
