'use strict';

// The connection to Cloudflare Workers AI, used by 網上功課 and AI 聊天助手.
// It is called from the server only, so the key never reaches a browser.
const setting = name => String(process.env[name] || '').trim();
const settings = () => ({
  account: setting('CLOUDFLARE_ACCOUNT_ID'),
  token: setting('CLOUDFLARE_AI_TOKEN'),
  // Tried in order: the second is used when the first is withdrawn or full.
  // Compared on 2026-12-26 with the same tasks: Gemma was right throughout and
  // cheapest; Qwen writes well at about nine times the cost.
  textModels: (setting('CLOUDFLARE_AI_TEXT_MODEL') || '@cf/google/gemma-4-26b-a4b-it,@cf/qwen/qwen3.8-27b').split(',').map(item => item.trim()).filter(Boolean),
  imageModel: setting('CLOUDFLARE_AI_IMAGE_MODEL') || '@cf/black-forest-labs/flux-1-schnell',
  base: setting('CLOUDFLARE_AI_BASE_URL') || 'https://api.cloudflare.com/client/v4',
});
const configured = () => { const { account, token } = settings(); return Boolean(account && token); };

function fail(message, status, code) { throw Object.assign(new Error(message), { status, code, expected: true }); }

const send = (model, body, signal) => {
  const { account, token, base } = settings();
  if (!account || !token) fail('AI 未設定。請管理員加入 Cloudflare 帳戶編號和 Workers AI 金鑰。', 503, 'AI_NOT_SET');
  return fetch(`${base}/accounts/${encodeURIComponent(account)}/ai/run/${model}`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
};
function lost(error) {
  if (error.expected) throw error;
  if (error.name === 'TimeoutError') fail('AI 太久沒有回應，請再試。', 504, 'AI_TIMEOUT');
  fail('暫時連不上 AI，請稍後再試。', 502, 'AI_UNREACHABLE');
}
function refuse(model, status, data) {
  const codes = (data?.errors || []).map(item => Number(item.code));
  console.warn('[workers-ai] refused a request', { model, status, codes });
  if (codes.includes(3036)) fail('今日的免費 AI 用量已用完，早上八時會重設。', 429, 'AI_QUOTA');
  if (codes.some(code => [3042, 5007, 5028, 5035].includes(code))) fail('AI 模型已停用或不可用，請管理員更換模型。', 502, 'AI_MODEL');
  if (codes.includes(3040) || status === 429 || status >= 500 || status === 408) fail('AI 現在太忙，請稍後再試。', 503, 'AI_BUSY');
  if ([401, 403].includes(status)) fail('Cloudflare 拒絕了 AI 金鑰，請管理員檢查設定。', 502, 'AI_KEY');
  fail('AI 未能處理這個要求，請修改內容後再試。', 502, 'AI_REJECTED');
}

/** One whole answer. */
async function call(model, body, timeoutMs) {
  let response, data;
  try {
    response = await send(model, body, AbortSignal.timeout(timeoutMs));
    data = await response.json().catch(() => null);
  } catch (error) { lost(error); }
  if (response.ok && data?.success !== false) return data?.result ?? data;
  return refuse(model, response.status, data);
}

/**
 * An answer as it is written: yields { text } and, last, { end } with why it ended
 * ('stop', or 'length' when it reached the limit). `signal` stops the model as well.
 */
async function* stream(model, body, { signal, timeoutMs = 120000 } = {}) {
  const limit = AbortSignal.timeout(timeoutMs);
  let response;
  try { response = await send(model, { ...body, stream: true }, signal ? AbortSignal.any([signal, limit]) : limit); } catch (error) { if (signal?.aborted) return; lost(error); }
  if (!response.ok || !/event-stream/.test(response.headers.get('content-type') || '')) refuse(model, response.status, await response.json().catch(() => null));
  const decoder = new TextDecoder();
  let held = '', end = '';
  try {
    for await (const part of response.body) {
      held += decoder.decode(part, { stream: true });
      const rows = held.split('\n');
      held = rows.pop();
      for (const row of rows) {
        if (!row.startsWith('data:')) continue;
        const raw = row.slice(5).trim();
        if (raw === '[DONE]') continue;
        let data;
        try { data = JSON.parse(raw); } catch { continue; }
        const choice = data.choices?.[0];
        const text = choice ? choice.delta?.content : data.response;
        if (choice?.finish_reason) end = choice.finish_reason;
        if (typeof text === 'string' && text) yield { text };
      }
    }
  } catch (error) { if (signal?.aborted) return; lost(error); }
  yield { end: end || 'stop' };
}

module.exports = { settings, configured, call, stream, fail };
