'use strict';
// Google is available only by explicit teacher choice.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { make } = require('./fixtures/school.cjs');
const root = path.resolve(__dirname, '..');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

const GEMMA = 'gemma-4-31b-it', FLASH = 'gemini-3.8-flash', HELIUM = 'gemini-helium', SKIP = 'skip_thought_signature_validator';
const google = [], cloudy = [];
let said = [], replies = [], servers = [], child, dir, base, T, S, log = '';
const listen = handler => new Promise(resolve => {
  const server = http.createServer((req, res) => { let body = ''; req.on('data', part => { body += part; }); req.on('end', () => handler(req, res, JSON.parse(body || '{}'))); });
  servers.push(server); server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`));
});
/** A Google reply is words, a list of [tool, arguments], or { status, error }. */
const answering = (req, res, body) => {
  const model = /models\/([^:]+):/.exec(req.url)[1], next = said.shift() ?? '好的。', reply = typeof next === 'function' ? next(body, model) : next;
  google.push({ model, key: req.headers['x-goog-api-key'], ...body });
  if (reply.status) { res.writeHead(reply.status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: reply.error })); return; }
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  const parts = typeof reply === 'string' ? [{ text: reply }] : reply.map(([name, args], i) => ({ functionCall: { name, args }, ...(i ? {} : { thoughtSignature: `sig-${google.length}` }) }));
  res.end(`data: ${JSON.stringify({ candidates: [{ content: { parts }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 50 } })}\r\n\r\n`);
};
const cloudflare = (req, res, body) => {
  cloudy.push({ model: req.url.split('/').pop(), ...body });
  const reply = replies.shift() ?? '雲端完成。';
  if (reply.status) { res.writeHead(reply.status); res.end('{}'); return; }
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  const delta = typeof reply === 'string' ? { content: reply } : { tool_calls: reply.map(([name, args], index) => ({ index, id: `c${cloudy.length}_${index}`, function: { name, arguments: JSON.stringify(args) } })) };
  res.end(`data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason: typeof reply === 'string' ? 'stop' : 'tool_calls' }] })}\n\ndata: [DONE]\n\n`);
};
before(async () => {
  const [g, c] = [await listen(answering), await listen(cloudflare)];
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-google-first-'));
  const file = path.join(dir, 'db.json'), school = make({ passwordhash: require('bcrypt').hashSync('fixture-password', 4) });
  school.platformSettings.aiChatRules = { pupil: { role: '', answers: 'full', topics: '', rules: '', words: [], daily: 0, classes: ['P3'], updatedAt: '2026-12-26T00:00:00.000Z' } };
  fs.writeFileSync(file, JSON.stringify(school));
  const port = String(6000 + Math.floor(Math.random() * 300));
  base = `http://127.0.0.1:${port}`;
  const others = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [[`CLOUDFLARE_ACCOUNT_ID${i + 2}`, ''], [`CLOUDFLARE_AI_TOKEN${i + 2}`, ''], [`OPENROUTER_API_KEY${i + 2}`, ''], [`OPENROUTER_ACCOUNT_NAME${i + 2}`, ''], [`GEMINI_API_KEY${i + 2}`, ''], [`GEMINI_ACCOUNT_NAME${i + 2}`, '']]).flat().concat([['OPENROUTER_ACCOUNT_NAME', ''], ['GEMINI_ACCOUNT_NAME', '']]));
  child = spawn(process.execPath, ['server.js'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: port, BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', NODE_ENV: 'test', SESSION_SECRET: 'google-first-test', GOOGLE_CREDENTIALS_JSON: '',
    ...others, CLOUDFLARE_ACCOUNT_ID: 'acct', CLOUDFLARE_AI_TOKEN: 'secret-token', CLOUDFLARE_AI_BASE_URL: c, CLOUDFLARE_AI_TEXT_MODEL: '', CLOUDFLARE_AI_READ_MODEL: '', OPENROUTER_API_KEY: '', GOOGLE_AI: '', GEMINI_API_KEY: 'stand-in-key', GEMINI_MODEL: '', GEMINI_BASE_URL: g } });
  for (const stream of [child.stdout, child.stderr]) stream.on('data', part => { log += part; });
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`${base}/health/live`)).ok) break; } catch { /* starting */ } await wait(100); }
  const login = async id => (await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentId: id, password: 'fixture-password' }) })).headers.getSetCookie().map(item => item.split(';')[0]).join('; ');
  [T, S] = [await login('T1'), await login('S1000002')];
});
after(() => { child?.kill(); for (const server of servers) { server.closeAllConnections(); server.close(); } fs.rmSync(dir, { recursive: true, force: true }); });

const call = async (cookie, url, method = 'GET', body) => { const response = await fetch(base + url, { method, headers: { cookie, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); const raw = await response.text(); return { raw, ...(raw.startsWith('{') ? JSON.parse(raw) : {}) }; };
async function say(body, fromGoogle = [], fromCloud = [], cookie = T) {
  said = fromGoogle; replies = fromCloud; google.length = cloudy.length = 0;
  const { raw } = await call(cookie, '/api/ai-chat/send', 'POST', { model: 'auto', ...body });
  const events = raw.split('\n').filter(row => row.startsWith('data:')).map(row => JSON.parse(row.slice(5)));
  let text = '';
  for (const event of events) { if (event.clear) text = ''; if (event.text) text += event.text; }
  return { raw, text, end: events.at(-1), files: events.filter(event => event.files).at(-1)?.files || [] };
}
const calls = body => body.contents.flatMap(turn => turn.parts).filter(part => part.functionCall);
const results = body => body.contents.flatMap(turn => turn.parts).filter(part => part.functionResponse).map(part => part.functionResponse);

test('auto skips Google even with a key', async () => {
  const done = await say({ text: '用邏輯推理解釋' }, [], ['好。']);
  assert.deepEqual([google.length, cloudy.length, done.end.model], [0, 1, 'qwen']);
});

test('records are looked up by Google, which sees codes only and gets its signature back', async () => {
  const done = await say({ model: 'gemma31', text: '陳大文和黃詠詩的考試成績' }, [[['exam_results', { class: 'P3' }], ['missing_homework', { class: 'P3' }]], 'X001 和 X002 的成績已列出。']);
  assert.deepEqual([google.map(item => item.model), cloudy.length, done.end.model], [[GEMMA, GEMMA], 0, 'gemma31'], done.raw + log.slice(-1500));
  assert.match(done.text, /大文/);
  assert.doesNotMatch(JSON.stringify(google), /大文|詠詩|secret-token|enable_thinking/);
  const [first, second] = google;
  assert.equal(first.key, 'stand-in-key');
  assert.match(first.systemInstruction.parts[0].text, /香港/);
  assert.ok(first.tools[0].functionDeclarations.some(tool => tool.name === 'exam_results' && tool.parametersJsonSchema.type === 'object'));
  assert.deepEqual(first.generationConfig.thinkingConfig, { thinkingLevel: 'minimal' });
  assert.deepEqual(calls(second).map(part => [part.functionCall.name, part.thoughtSignature]), [['exam_results', 'sig-1'], ['missing_homework', undefined]]);
  assert.deepEqual(results(second).map(item => item.name), ['exam_results', 'missing_homework']);
  assert.deepEqual(second.contents.map(turn => turn.role), ['user', 'model', 'user']);
});

test('manual selection works with text and photos', async () => {
  const jpeg = `data:image/jpeg;base64,${(await require('sharp')({ create: { width: 60, height: 40, channels: 3, background: '#fff' } }).jpeg().toBuffer()).toString('base64')}`;
  for (const [body, model] of [[{ text: '設計一個遊戲' }, FLASH], [{ text: '用邏輯推理解釋' }, HELIUM], [{ text: '寫一段通告' }, GEMMA], [{ text: '請批改這份工作紙', pictures: [jpeg] }, HELIUM], [{ text: '形容這幅圖', pictures: [jpeg] }, GEMMA]]) {
    const done = await say({ ...body, model: model === FLASH ? "flash38" : model === HELIUM ? "gemini" : "gemma31" }, ['好。']);
    assert.deepEqual([google[0]?.model, cloudy.length], [model, 0], body.text + done.raw);
    assert.equal(google[0].contents.at(-1).parts.some(part => part.inlineData), Boolean(body.pictures));
  }
});

test('工作 is done by Google, through every step', async () => {
  const done = await say({ model: 'gemma31', text: '用 Excel 列出 1 至 3', work: true }, [[['make_spreadsheet', { filename: '數', sheets: [{ name: 'a', columns: ['數'], rows: [[1], [2], [3]] }] }]], '已做好。']);
  assert.deepEqual([done.files.length, done.end.model, cloudy.length, google.every(item => item.model === GEMMA)], [1, 'gemma31', 0, true], done.raw + log.slice(-1500));
  assert.equal(calls(google.at(-1))[0].thoughtSignature, 'sig-1', 'the signature comes back by way of Pi');
  assert.equal(results(google.at(-1))[0].name, 'make_spreadsheet');
  assert.deepEqual(google[0].generationConfig.thinkingConfig, { thinkingLevel: 'minimal' });

  // Thinking can be turned on in 工作 mode too.
  const deep = await say({ model: 'gemma31', text: '用 Excel 列出 1 至 2', work: true, thinking: true }, [[['make_spreadsheet', { filename: '數2', sheets: [{ name: 'a', columns: ['數'], rows: [[1], [2]] }] }]], '已做好。']);
  assert.deepEqual([deep.files.length, deep.end.thinking, google[0].generationConfig.thinkingConfig], [1, true, { thinkingLevel: 'high' }]);
  const deepGem = await say({ model: 'gemini', text: '用 Excel 列出 1', work: true, thinking: true }, [[['make_spreadsheet', { filename: '數3', sheets: [{ name: 'a', columns: ['數'], rows: [[1]] }] }]], '已做好。']);
  assert.deepEqual([deepGem.files.length, deepGem.end.thinking, google[0].generationConfig.thinkingConfig], [1, true, { thinkingLevel: 'high' }]);
});

test('homework passage uses explicitly selected Google model', async () => {
  google.length = cloudy.length = 0; said = ['{"title":"郊遊","text":"星期天，爺爺帶我去郊遊。我們在草地上吃午餐，十分快樂。"}'];
  const { job, ...rest } = await call(T, '/api/online-homework/ai/passage', 'POST', { subject: 'chinese', grade: 'P3', topic: '郊遊', model: 'gemma31', length: 60 });
  assert.ok(job, JSON.stringify(rest));
  let state; do { await wait(50); state = await call(T, `/api/online-homework/ai/${job}`); } while (!state.done);
  assert.equal(state.result?.title, '郊遊', state.raw);
  assert.deepEqual([google.map(item => item.model), cloudy.length], [[GEMMA], 0]);
  const [{ google: left }, { usage, google: hwLeft }] = [await call(T, '/api/ai-chat/usage'), await call(T, '/api/online-homework/ai-usage')];
  assert.ok(left.models[0].left < 14400 && hwLeft.models[0].left < 14400 && usage.total.limit === 10000);
});

test('manual reviewers and blind solvers stay selected through a refill', async () => {
  const path = '/api/online-homework/ai/questions';
  const body = { subject: 'chinese', grade: 'P3', topic: '郊遊', counts: { choice: 1 } };
  for (const role of ['reviewModel', 'blindModel']) {
    assert.equal((await call(T, path, 'POST', { ...body, [role]: 'unknown' })).code, 'AI_MODEL');
  }
  google.length = cloudy.length = 0;
  replies = ['我們去了哪裏？', '我們在哪裏吃午餐？'].map(prompt => JSON.stringify({ questions: [{ type: 'choice', prompt, options: ['公園', '課室', '車站'], answer: '公園' }] }));
  const check = good => (request, model) => {
    const letter = /([A-F])\. 公園/.exec(JSON.stringify(request.contents))?.[1];
    return JSON.stringify({ checks: [model === FLASH ? { n: 1, fits: [letter] } : { n: 1, good, why: '核對' }] });
  };
  said = [check(false), check(false), check(true), check(true)];
  const { job } = await call(T, path, 'POST', { ...body, passage: '我們星期天去公園郊遊，在公園吃午餐。', reviewModel: 'gemini', blindModel: 'flash38' });
  assert.ok(job);
  let state;
  do { await wait(50); state = await call(T, '/api/online-homework/ai/' + job); } while (!state.done);
  assert.deepEqual(state.result?.rounds.map(round => round.models), Array(2).fill({ write: 'Qwen 3.8', review: 'Gemini Helium', blind: 'Gemini 3.8 Flash' }), state.raw);
});

test('a pupil’s question never reaches Google', async () => {
  const done = await say({ text: '甚麼是分數？', model: 'gemini' }, [], ['分數是一部分。'], S);
  assert.deepEqual([google.length, cloudy.length], [0, 1], done.raw);
});

test('a Google request rejection stays on the selected model', async () => {
  const done = await say({ text: '寫一句話', model: 'gemini' }, [{ status: 400, error: { message: 'bad request stand-in-key' } }]);
  assert.deepEqual([done.end.error, google.length, cloudy.length], ['GEMINI_REJECTED', 1, 0]);
  assert.doesNotMatch(done.raw + log, /stand-in-key/);
});

test('Google overload and timeouts hand off once to Qwen when OpenRouter is absent', async () => {
  for (const [model, status] of [['gemini', 503], ['flash38', 504], ['flashLite', 408]]) {
    const done = await say({ text: 'hi', model }, [{ status, error: { message: 'busy' } }], ['接手回答。']);
    assert.deepEqual([google.length, cloudy.length, done.end.model, done.text], [1, 1, 'qwen', '接手回答。'], done.raw);
    assert.match(done.raw, /"fallback":"qwen"/);
  }
});

test('failed models stay out across lookups, but can answer the next request', async () => {
  const lookup = [['exam_results', { class: 'P3' }]];
  for (const work of [true, false]) {
    // 408 does not trigger the provider-wide cooldown, so this tests the reply alone.
    const body = { model: 'flashLite', text: '三年級考試成績', work };
    const done = await say(body, [{ status: 408, error: { message: 'timeout' } }],
      [lookup, { status: 503 }, lookup, '已查閱。']);
    assert.deepEqual([google.length, done.end.model, done.text], [1, 'gemma', '已查閱。'], done.raw);
    assert.deepEqual(cloudy.map(item => item.model.split('/').pop()), ['qwen3.8-27b', 'qwen3.8-27b', 'gemma-4-26b-a4b-it', 'gemma-4-26b-a4b-it']);
    assert.deepEqual([...done.raw.matchAll(/"fallback":"(.*?)"/g)].map(match => match[1]), ['qwen', 'gemma']);
    const next = await say({ ...body, text: 'hi' }, ['你好。']);
    assert.deepEqual([google.length, cloudy.length, next.text], [1, 0, '你好。']);
  }
});

test('a Google request error in work stays skipped after a tool call', async () => {
  const done = await say({ model: 'flashLite', work: true, text: '三年級考試成績' },
    [{ status: 400, error: { message: 'bad request' } }], [[['exam_results', { class: 'P3' }]], '已查閱。']);
  assert.deepEqual([google.length, cloudy.length, done.text], [1, 2, '已查閱。'], done.raw);
});

test('work tries even the final model only once on failure', async () => {
  const done = await say({ model: 'qwen', work: true, text: 'hi' }, [], [{ status: 503 }]);
  assert.deepEqual([cloudy.length, done.end.error], [1, 'AI_BUSY'], done.raw);
});

// From here on Google's models are resting, as they would be for a minute.
test('when the quota goes half way through work, Cloudflare finishes it and Google is left alone', async () => {
  const quota = { status: 429, error: { message: 'Quota exceeded', details: [{ violations: [{ quotaId: 'GenerateContentInputTokensPerModelPerMinute-FreeTier' }] }] } };
  const sheet = [['make_spreadsheet', { filename: '數', sheets: [{ name: 'a', columns: ['數'], rows: [[1]] }] }]];
  const done = await say({ model: 'gemma31', text: '用 Excel 列出 1', work: true }, [sheet, quota], ['已做好。']);
  assert.deepEqual([done.files.length, done.text, done.end.model], [1, '已做好。', 'qwen'], done.raw + log.slice(-1500));
  assert.deepEqual(google.map(item => item.model), [GEMMA, GEMMA]);
  assert.equal(calls(google[1])[0].thoughtSignature, 'sig-1');
  assert.equal(cloudy.length, 1);
  assert.doesNotMatch(JSON.stringify(cloudy), /sig-1|"thinking"/);
  const next = await say({ text: '再寫一句' }, [], ['好。']);
  assert.deepEqual([google.length, cloudy.length, next.end.model], [0, 1, 'qwen'], 'not asked again within the minute');
  const { google: left } = await call(T, '/api/ai-chat/usage');
  assert.ok(left.models.every(row => !row.usedUp && (row.id === 'flashLite' ? row.left === null : row.left > 0)), 'a limit by the minute does not use up the day');
});

test('a day’s quota, a refused key and a call without a signature', async t => {
  const kept = { ...process.env }, extraKeys = Array.from({ length: 40 }, (_, i) => [`OPENROUTER_API_KEY${i + 2}`, `GEMINI_API_KEY${i + 2}`]).flat();
  t.after(() => { for (const name of ['GOOGLE_AI', 'OPENROUTER_API_KEY', ...extraKeys, 'GEMINI_API_KEY', 'GEMINI_BASE_URL', 'GEMINI_MODEL', 'BUIO_JSON_DB_FILE', 'SUPABASE_DB_URL', 'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_AI_TOKEN', 'CLOUDFLARE_AI_BASE_URL', 'CLOUDFLARE_AI_TEXT_MODEL', 'CLOUDFLARE_AI_READ_MODEL']) if (kept[name] === undefined) delete process.env[name]; else process.env[name] = kept[name]; });
  const file = path.join(dir, 'unit.json'); fs.writeFileSync(file, '{}');
  Object.assign(process.env, { ...Object.fromEntries(extraKeys.map(k => [k, ''])), GOOGLE_AI: 'on', OPENROUTER_API_KEY: '', GEMINI_API_KEY: 'stand-in-key', GEMINI_MODEL: '', GEMINI_BASE_URL: await listen(answering), BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '' });
  const ai = require('../shared/google-ai');
  const ask = async (model, messages = [{ role: 'user', content: '你好' }]) => { let end; for await (const part of ai.stream(model, { messages, max_completion_tokens: 100 })) end = part; return end; };
  google.length = 0; said = ['好'];
  const old = [{ role: 'user', content: '查' }, { role: 'assistant', content: '', tool_calls: [{ id: 'cloud-1', type: 'function', function: { name: 'look', arguments: '{"a":1}' } }] }, { role: 'tool', tool_call_id: 'cloud-1', content: '結果' }];
  assert.deepEqual(await ask(HELIUM, old), { end: 'stop', usage: { prompt_tokens: 900, completion_tokens: 50 } });
  assert.deepEqual(calls(google[0]), [{ functionCall: { name: 'look', args: { a: 1 } }, thoughtSignature: SKIP }]);
  assert.deepEqual(results(google[0]), [{ name: 'look', response: { result: '結果' } }]);
  // What a pupil handed in goes to Cloudflare only, photographs and words alike.
  Object.assign(process.env, { CLOUDFLARE_ACCOUNT_ID: 'acct', CLOUDFLARE_AI_TOKEN: 'secret-token', CLOUDFLARE_AI_BASE_URL: await listen(cloudflare), CLOUDFLARE_AI_TEXT_MODEL: '', CLOUDFLARE_AI_READ_MODEL: '' });
  google.length = cloudy.length = 0; replies = ['{"rows":["我喜歡小狗。"]}', '{"mistakes":[],"reason":"切題","level":4,"comment":"寫得清楚。"}'];
  const marked = await require('../online-homework-app/lib/ai').suggestMark({ question: { type: 'write', prompt: '寫一句' }, subject: 'chinese', grade: 'P3', images: [Buffer.from('photo')], typed: '' });
  assert.deepEqual([marked.text, cloudy.length, google.length], ['我喜歡小狗。', 2, 0]);
  said = [{ status: 429, error: { message: 'x', details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }] } }];
  await assert.rejects(ask(FLASH), { code: 'GEMINI_QUOTA' });
  assert.equal((await ai.today()).models.find(row => row.id === 'flash38').left, 0);
  assert.deepEqual(await ai.open(['flash38', 'gemma31']), [GEMMA]);
  said = [{ status: 400, error: { message: 'API key not valid: stand-in-key' } }];
  await assert.rejects(ask(GEMMA), { code: 'GEMINI_KEY' });
  assert.deepEqual(await ai.open(['gemma31', 'gemini', 'flash38']), [], 'one refusal is enough for every model');
});
