'use strict';

// Preloaded only by the browser tests, with a data file of their own: OpenRouter without OpenRouter.
const fs = require('node:fs');
const path = require('node:path');
const realFetch = globalThis.fetch, log = () => path.join(path.dirname(process.env.BUIO_JSON_DB_FILE), 'openrouter.log');
let left = 47;
globalThis.fetch = async (url, init) => {
  if (!String(url).startsWith('https://openrouter.ai/')) return realFetch(url, init);
  if (String(url).endsWith('/key')) return Response.json({ data: { free_model_daily_requests: { used: 50 - left, limit: 50, remaining: left } } });
  const body = JSON.parse(init.body), said = body.messages.at(-1).content, text = Array.isArray(said) ? said[0].text : said;
  fs.appendFileSync(log(), JSON.stringify({ url, hasKey: init.headers.Authorization === 'Bearer openrouter-stand-in', body }) + '\n');
  if (text.includes('額度')) return Response.json({ error: { code: 429, message: 'Rate limit exceeded: free-models-per-day' } }, { status: 429 });
  if (text.includes('金鑰')) return Response.json({ error: { code: 401, message: 'openrouter-stand-in is not valid' } }, { status: 401 });
  left--;
  const row = (delta, finish_reason = null) => `data: ${JSON.stringify({ choices: [{ delta, finish_reason }] })}\n\n`;
  const data = Buffer.from(': OPENROUTER PROCESSING\n\n' + row({ reasoning: 'hidden' }) + row({ content: '第一' }) + row({ content: '句。' }) + row({}, 'stop') + 'data: [DONE]\n\n');
  const split = data.indexOf('第') + 1;
  return new Response(new ReadableStream({ start(controller) { controller.enqueue(data.subarray(0, split)); controller.enqueue(data.subarray(split)); controller.close(); } }), { headers: { 'Content-Type': 'text/event-stream' } });
};
