'use strict';
// The line to Cloudflare: one piece of work stays on one machine, a silent line is given up, and
// what Cloudflare had already read costs less.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const QWEN = '@cf/qwen/qwen3.8-27b';
const seen = [];
let act = () => {};
const cloud = http.createServer((req, res) => { seen.push(req.headers); req.resume(); req.on('end', () => { res.writeHead(200, { 'Content-Type': 'text/event-stream' }); act(res); }); });
after(() => { cloud.closeAllConnections(); cloud.close(); });

test('silence ends a line, talking keeps it open, and the session goes with every request', async () => {
  await new Promise(resolve => cloud.listen(0, '127.0.0.1', resolve));
  for (const name of Object.keys(process.env)) if (/^CLOUDFLARE_/.test(name)) delete process.env[name];
  Object.assign(process.env, { CLOUDFLARE_ACCOUNT_ID: 'a', CLOUDFLARE_AI_TOKEN: 't', CLOUDFLARE_AI_BASE_URL: `http://127.0.0.1:${cloud.address().port}` });
  const ai = require('../shared/workers-ai'), say = (res, text) => res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`);
  const all = async options => { let text = ''; for await (const part of ai.stream(QWEN, { messages: [] }, options)) text += part.text || ''; return text; };
  act = res => { say(res, 'a'); };
  await assert.rejects(all({ quietMs: 200, session: 'work-1' }), error => error.code === 'AI_TIMEOUT'); assert.equal(seen[0]['x-session-affinity'], 'work-1');
  act = async res => { for (let i = 0; i < 6; i++) { say(res, 'b'); await new Promise(resolve => setTimeout(resolve, 100)); } res.end('data: [DONE]\n\n'); };
  assert.equal(await all({ quietMs: 300 }), 'bbbbbb'); assert.equal(seen[1]['x-session-affinity'], undefined);
});

test('words read before are counted at their own price', () => {
  const { neurons } = require('../shared/ai-usage'), of = cached => Math.round(neurons({ model: QWEN, usage: { prompt_tokens: 10000, completion_tokens: 0, ...(cached ? { prompt_tokens_details: { cached_tokens: cached } } : {}) } }));
  assert.deepEqual([of(0), of(9000)], [409, 82]);
});
