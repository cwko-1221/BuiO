'use strict';

// OpenRouter's free models, for what teachers ask of the AI. Only the two ":free" models named here
// are ever asked, so nothing can be charged. Requests come in the form Workers AI takes
// (shared/ai.js). Pupils never reach it: OpenRouter's terms ask for users of 18 and over.
const { randomUUID } = require('node:crypto');
const { fail } = require('./workers-ai');

// `sees`: reads pictures. `logs`: its maker keeps what it is sent and asks for no personal data
// (NVIDIA's words on the model's page), so no pupil's record may go there.
const MODELS = [
  { id: 'glm', name: 'GLM 5.3', model: 'z-ai/glm-5.3:free' },
  { id: 'nemotron', name: 'Nemotron 3.5 Super', model: 'nvidia/nemotron-3.5-super-vl:free', sees: true, logs: true },
];
const FIRST = 45000;        // for the first sign of life; another model may take over after that
const setting = name => String(process.env[name] || '').trim();
const key = () => setting('OPENROUTER_API_KEY');
const base = () => setting('OPENROUTER_BASE_URL') || 'https://openrouter.ai/api/v1';
const configured = () => Boolean(key());
const find = name => MODELS.find(item => item.model === name);
const isModel = name => Boolean(find(name));
const isChoice = id => MODELS.some(item => item.id === id);
const modelOf = id => MODELS.find(item => item.id === id)?.model || '';
const idOf = name => find(name)?.id || '';
const logs = name => Boolean(find(name)?.logs);

// Models that have just refused or not answered are left alone for a while.
const until = new Map();
const rest = (name, ms) => until.set(name, Date.now() + ms);
const everywhere = ms => { for (const item of MODELS) rest(item.model, ms); };
const resting = name => (until.get(name) || 0) > Date.now();
const open = ids => (configured() ? ids.map(modelOf).filter(name => name && !resting(name)) : []);

/** Today's free requests, counted by OpenRouter for the whole account: { limit, left }, null when it does not say. */
let counted = null, countedAt = 0;
async function today() {
  if (!configured()) return null;
  if (Date.now() - countedAt < 15000) return counted;
  countedAt = Date.now();
  try {
    const response = await fetch(`${base()}/key`, { redirect: 'error', signal: AbortSignal.timeout(5000), headers: { Authorization: `Bearer ${key()}` } });
    const free = response.ok ? (await response.json()).data?.free_model_daily_requests : null;
    counted = Number.isFinite(free?.limit) && Number.isFinite(free?.remaining) ? { limit: free.limit, left: Math.max(0, free.remaining) } : null;
  } catch { counted = null; }
  return counted;
}

function refuse(status, error, name) {
  // Never pass on the response itself, which may quote what was asked.
  console.warn('[openrouter] refused a request', JSON.stringify({ model: name, status }));
  const said = JSON.stringify(error || '');
  if (status === 429) {
    // The day's and the minute's limits are for all free models together; the maker's own is for one.
    if (/per.?day|daily/i.test(said)) everywhere(3600000);
    else if (/per.?min/i.test(said)) everywhere(60000);
    else rest(name, 60000);
    countedAt = 0;
    fail('OpenRouter 免費次數已達上限。', 429, 'OPENROUTER_QUOTA');
  }
  if (status === 402) { everywhere(600000); fail('OpenRouter 帳戶餘額不足。', 402, 'OPENROUTER_QUOTA'); }
  if (status === 401 || status === 403) { everywhere(60000); fail('OpenRouter 拒絕了金鑰或存取要求，請管理員檢查設定。', 403, 'OPENROUTER_KEY'); }
  if (status === 404) { rest(name, 600000); fail('OpenRouter 上的模型暫時不可用。', 502, 'AI_MODEL'); }
  if (status === 408 || status >= 500) { rest(name, 30000); fail('OpenRouter 暫時未能回應，請稍後再試。', 503, 'AI_BUSY'); }
  fail('OpenRouter 未能處理這個要求。', 502, 'OPENROUTER_REJECTED');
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
  const limit = AbortSignal.timeout(timeoutMs), slow = new AbortController();
  let quiet = setTimeout(() => slow.abort(), Math.min(timeoutMs, body.thinking ? 2 * FIRST : FIRST));
  try {
    const response = await fetch(`${base()}/chat/completions`, {
      method: 'POST', redirect: 'error', signal: AbortSignal.any([...(signal ? [signal] : []), limit, slow.signal]),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key()}` },
      body: JSON.stringify(request(name, body)),
    });
    if (!response.ok) refuse(response.status, (await response.json().catch(() => null))?.error, name);
    countedAt = 0;
    let end = '', used = null, reasoning = '';
    const calls = [];
    for await (const event of events(response.body)) {
      clearTimeout(quiet);
      if (quietMs) quiet = setTimeout(() => slow.abort(), quietMs);
      if (event.error) refuse(Number(event.error.code) || 502, event.error, name);
      if (event.usage) used = event.usage;
      const choice = event.choices?.[0];
      if (choice?.finish_reason) end = choice.finish_reason;
      if (end === 'content_filter') fail('AI 未能提供這個回答，請修改內容後再試。', 502, 'AI_REJECTED');
      if (choice?.delta?.reasoning) reasoning += choice.delta.reasoning;
      if (choice?.delta?.content) yield { text: choice.delta.content };
      for (const piece of choice?.delta?.tool_calls || []) {
        const call = calls[piece.index ?? 0] ||= { id: `r${randomUUID().replaceAll('-', '').slice(0, 24)}`, name: '', arguments: '' };
        if (piece.function?.name) call.name = piece.function.name;
        if (piece.function?.arguments) call.arguments += piece.function.arguments;
      }
    }
    if (!end) fail('OpenRouter 回應不完整。', 502, 'AI_FORMAT');
    const wanted = calls.filter(call => call?.name);
    if (wanted.length) { if (reasoning) keep(wanted[0].id, name, reasoning); yield { calls: wanted }; }
    yield { end: end === 'length' ? 'length' : 'stop', ...(used ? { usage: used } : {}) };
  } catch (error) {
    if (signal?.aborted) return;
    if (error.expected) throw error;
    if (limit.aborted || slow.signal.aborted) { rest(name, 60000); fail('OpenRouter 太久沒有回應，請再試。', 504, 'AI_TIMEOUT'); }
    if (error instanceof SyntaxError) fail('OpenRouter 回應格式不正確。', 502, 'AI_FORMAT');
    rest(name, 30000);
    fail('暫時連不上 OpenRouter。', 502, 'AI_UNREACHABLE');
  } finally { clearTimeout(quiet); }
}

module.exports = { configured, models: () => MODELS, isModel, isChoice, idOf, modelOf, logs, today, open, resting, stream };
