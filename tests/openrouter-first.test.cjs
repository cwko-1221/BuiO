'use strict';
// OpenRouter's free models first, Cloudflare after them: on the running site, with stand-ins for both.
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

const GLM = 'z-ai/glm-5.3:free', NEMOTRON = 'nvidia/nemotron-3.5-super-vl:free';
const free = [], cloudy = [];
let said = [], replies = [], servers = [], child, dir, base, T, S, log = '', keyed = {};
const listen = handler => new Promise(resolve => {
  const server = http.createServer((req, res) => { let body = ''; req.on('data', part => { body += part; }); req.on('end', () => handler(req, res, JSON.parse(body || '{}'))); });
  servers.push(server); server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`));
});
/** OpenRouter's reply is words, a list of [tool, arguments], { status, error }, or { broken }: an error half way. */
const answering = (req, res, body) => {
  if (req.url.endsWith('/key')) { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ data: keyed })); return; }
  const next = said.shift() ?? '好的。', reply = typeof next === 'function' ? next(body) : next;
  free.push({ key: req.headers.authorization, ...body });
  if (reply.status) { res.writeHead(reply.status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: { code: reply.status, message: reply.error } })); return; }
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  const row = (delta, finish_reason = null, more = {}) => res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason }], ...more })}\n\n`);
  res.write(': OPENROUTER PROCESSING\n\n'); row({ reasoning: `想${free.length}` });
  if (reply.partial) row({ content: reply.partial });
  if (reply.broken) row({ content: '' }, 'error', { error: { code: reply.broken, message: 'Rate limit exceeded: free-models-per-min' } });
  else if (typeof reply === 'string') { row({ content: reply }); row({}, 'stop', { usage: { prompt_tokens: 900, completion_tokens: 50 } }); }
  // Every call is numbered call_0 by the maker, and its arguments come in pieces.
  else { reply.forEach(([name, args], index) => { const text = JSON.stringify(args); row({ tool_calls: [{ index, id: 'call_0', function: { name, arguments: text.slice(0, 5) } }] }); row({ tool_calls: [{ index, function: { arguments: text.slice(5) } }] }); }); row({}, 'tool_calls'); }
  res.end('data: [DONE]\n\n');
};
const cloudflare = (req, res, body) => {
  cloudy.push({ model: req.url.split('/').pop(), ...body });
  const next = replies.shift() ?? '雲端完成。';
  const reply = typeof next === 'function' ? next(body) : next;
  if (reply.status) { res.writeHead(reply.status, { 'Content-Type': 'application/json' }); res.end('{"success":false}'); return; }
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  const delta = typeof reply === 'string' ? { content: reply } : { tool_calls: reply.map(([name, args], index) => ({ index, id: `c${cloudy.length}_${index}`, function: { name, arguments: JSON.stringify(args) } })) };
  res.end(`data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason: typeof reply === 'string' ? 'stop' : 'tool_calls' }] })}\n\ndata: [DONE]\n\n`);
};
before(async () => {
  const [g, c] = [await listen(answering), await listen(cloudflare)];
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-openrouter-first-'));
  const file = path.join(dir, 'db.json'), school = make({ passwordhash: require('bcrypt').hashSync('fixture-password', 4) });
  school.platformSettings.aiChatRules = { pupil: { role: '', answers: 'full', topics: '', rules: '', words: [], daily: 0, classes: ['P3'], updatedAt: '2026-12-26T00:00:00.000Z' } };
  fs.writeFileSync(file, JSON.stringify(school));
  const port = String(6400 + Math.floor(Math.random() * 300));
  base = `http://127.0.0.1:${port}`;
  const others = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [[`CLOUDFLARE_ACCOUNT_ID${i + 2}`, ''], [`CLOUDFLARE_AI_TOKEN${i + 2}`, ''], [`OPENROUTER_API_KEY${i + 2}`, ''], [`OPENROUTER_ACCOUNT_NAME${i + 2}`, ''], [`GEMINI_API_KEY${i + 2}`, ''], [`GEMINI_ACCOUNT_NAME${i + 2}`, '']]).flat().concat([['OPENROUTER_ACCOUNT_NAME', ''], ['GEMINI_ACCOUNT_NAME', '']]));
  child = spawn(process.execPath, ['server.js'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: port, BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', NODE_ENV: 'test', SESSION_SECRET: 'openrouter-first-test', GOOGLE_CREDENTIALS_JSON: '',
    ...others, CLOUDFLARE_ACCOUNT_ID: 'acct', CLOUDFLARE_AI_TOKEN: 'secret-token', CLOUDFLARE_AI_BASE_URL: c, CLOUDFLARE_AI_TEXT_MODEL: '', CLOUDFLARE_AI_READ_MODEL: '', OPENROUTER_API_KEY: 'stand-in-key', OPENROUTER_BASE_URL: g, GOOGLE_AI: 'off', GEMINI_API_KEY: 'google-key' } });
  for (const stream of [child.stdout, child.stderr]) stream.on('data', part => { log += part; });
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`${base}/health/live`)).ok) break; } catch { /* starting */ } await wait(100); }
  const login = async id => (await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentId: id, password: 'fixture-password' }) })).headers.getSetCookie().map(item => item.split(';')[0]).join('; ');
  [T, S] = [await login('T1'), await login('S1000002')];
});
after(() => { child?.kill(); for (const server of servers) { server.closeAllConnections(); server.close(); } fs.rmSync(dir, { recursive: true, force: true }); });

const call = async (cookie, url, method = 'GET', body) => { const response = await fetch(base + url, { method, headers: { cookie, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); const raw = await response.text(); return { raw, ...(raw.startsWith('{') ? JSON.parse(raw) : {}) }; };
async function say(body, fromFree = [], fromCloud = [], cookie = T) {
  said = fromFree; replies = fromCloud; free.length = cloudy.length = 0;
  const { raw } = await call(cookie, '/api/ai-chat/send', 'POST', { model: 'auto', ...body });
  const events = raw.split('\n').filter(row => row.startsWith('data:')).map(row => JSON.parse(row.slice(5)));
  let text = '';
  for (const event of events) { if (event.clear) text = ''; if (event.text) text += event.text; }
  return { raw, text, end: events.at(-1), files: events.filter(event => event.files).at(-1)?.files || [] };
}
const photo = async () => `data:image/jpeg;base64,${(await require('sharp')({ create: { width: 60, height: 40, channels: 3, background: '#fff' } }).jpeg().toBuffer()).toString('base64')}`;
const sheet = rows => [['make_spreadsheet', { filename: '數', sheets: [{ name: 'a', columns: ['數'], rows }] }]];

test('records are looked up by GLM, which sees codes only and gets its own thoughts back', async () => {
  const done = await say({ text: '陳大文和黃詠詩的考試成績' }, [[['exam_results', { class: 'P3' }], ['missing_homework', { class: 'P3' }]], 'X001 和 X002 的成績已列出。']);
  assert.deepEqual([free.map(item => item.model), cloudy.length, done.end.model], [[GLM, GLM], 0, 'glm'], done.raw + log.slice(-1500));
  assert.match(done.text, /大文/);
  assert.doesNotMatch(done.raw, /想1/);
  assert.doesNotMatch(JSON.stringify(free), /大文|詠詩|secret-token|google-key|enable_thinking|max_completion_tokens/);
  const [first, second] = free, turn = second.messages.at(-3);
  assert.deepEqual([first.key, first.reasoning, first.provider, first.tool_choice], ['Bearer stand-in-key', { effort: 'low' }, { data_collection: 'deny' }, 'auto']);
  assert.deepEqual(turn.tool_calls.map(call => [call.function.name, call.function.arguments]), [['exam_results', '{"class":"P3"}'], ['missing_homework', '{"class":"P3"}']]);
  assert.equal(turn.reasoning, '想1');
  assert.notEqual(turn.tool_calls[0].id, turn.tool_calls[1].id);
  assert.deepEqual(second.messages.slice(-2).map(item => item.tool_call_id), turn.tool_calls.map(call => call.id));
});

test('pictures go to Cloudflare, unless the teacher chooses Nemotron for them', async () => {
  const pictures = [await photo()];
  for (const model of ['auto', 'glm']) { const done = await say({ text: '形容這幅圖', pictures, model }, [], ['一幅圖。']); assert.deepEqual([free.length, cloudy.length, done.end.model], [0, 1, 'qwen'], model + done.raw); }
  const done = await say({ text: '形容這幅圖', pictures, model: 'nemotron' }, ['一幅圖。']);
  assert.deepEqual([free.map(item => item.model), cloudy.length, done.end.model], [[NEMOTRON], 0, 'nemotron'], done.raw);
  assert.match(free[0].messages.at(-1).content[1].image_url.url, /^data:image\/jpeg/);
  assert.deepEqual([free[0].reasoning, free[0].provider], [{ enabled: false }, undefined]);
});

test('Nemotron, whose maker keeps what it is sent, never sees a pupil’s record', async () => {
  const named = await say({ text: '陳大文的考試成績', model: 'nemotron' }, [[['exam_results', { class: 'P3' }]], 'X001 的成績已列出。']);
  assert.deepEqual([free.map(item => item.model), named.end.model], [[GLM, GLM], 'glm'], named.raw);
  // It asks for the records itself, which the question did not foretell.
  const asked = await say({ text: '寫一段給家長的話', model: 'nemotron' }, [[['exam_results', { class: 'P3' }]], '已寫好。']);
  assert.deepEqual(free.map(item => item.model), [NEMOTRON, GLM], asked.raw);
  const file = await say({ text: '請摘要', model: 'nemotron', papers: [{ name: '名單.pdf', kind: 'pdf', text: '黃詠詩在海邊散步。' }] }, ['好。']);
  assert.deepEqual(free.map(item => item.model), [GLM], file.raw);
  const work = await say({ text: '用 Excel 列出 1 至 3，並參考班上情況', model: 'nemotron', work: true }, [body => { assert.equal(body.model, NEMOTRON); return [['exam_results', { class: 'P3' }]]; }, sheet([[1], [2], [3]]), '已做好。']);
  assert.ok(free.length > 1 && free.slice(1).every(item => item.model === GLM), work.raw);
});

test('工作 is done by GLM, through every step', async () => {
  const done = await say({ text: '用 Excel 列出 1 至 3', work: true }, [sheet([[1], [2], [3]]), '已做好。']);
  assert.deepEqual([done.files.length, done.end.model, cloudy.length, free.every(item => item.model === GLM)], [1, 'glm', 0, true], done.raw + log.slice(-1500));
  assert.equal(free.at(-1).messages.find(item => item.tool_calls).reasoning, '想1', 'its thoughts come back by way of Pi');
  assert.deepEqual(free[0].reasoning, { effort: 'low' });

  // Thinking can be turned on in 工作 mode too.
  const deep = await say({ text: '用 Excel 列出 1 至 2', work: true, thinking: true }, [sheet([[1], [2]]), '已做好。']);
  assert.deepEqual([deep.files.length, deep.end.thinking, free[0].reasoning], [1, true, { effort: 'high' }]);
});

test('passage and two rounds of homework use GLM for writing, Qwen for review and Gemma for blind solving', async () => {
  const generate = async (kind, body) => {
    const { job } = await call(T, '/api/online-homework/ai/' + kind, 'POST', { subject: 'chinese', grade: 'P3', topic: '郊遊', ...body });
    assert.ok(job);
    let state;
    do { await wait(50); state = await call(T, '/api/online-homework/ai/' + job); } while (!state.done);
    assert.ok(state.result, state.raw);
    return state.result;
  };
  const choice = prompt => JSON.stringify({ questions: [{ type: 'choice', prompt, options: ['公園', '課室', '車站'], answer: '公園' }] });
  const check = good => body => {
    const letter = /([A-F])\. 公園/.exec(body.messages[1].content)?.[1];
    return JSON.stringify({ checks: [letter ? { n: 1, fits: [letter] } : { n: 1, good, why: '核對' }] });
  };
  free.length = cloudy.length = 0;
  said = [JSON.stringify({ title: '郊遊', text: '星期天，爺爺帶我去公園郊遊。我們在公園吃午餐，十分快樂。' }), choice('我們去了哪裏？'), choice('我們在哪裏吃午餐？')];
  replies = [check(false), check(false), check(true), check(true)];
  const passage = await generate('passage', { length: 60 });
  const result = await generate('questions', { passage: passage.text, counts: { choice: 1 } });
  assert.deepEqual(result.rounds.map(round => round.models), Array(2).fill({ write: 'GLM 5.3', review: 'Qwen 3.8', blind: 'Gemma 4' }));
  assert.deepEqual(free.map(request => request.model), [GLM, GLM, GLM]);
  assert.equal(cloudy.length, 4);
  assert.equal(result.questions[0].prompt, '我們在哪裏吃午餐？');

  // GLM fails without entering cooldown. Qwen actually writes, so GLM reviews.
  said = [{ status: 400, error: 'unavailable' }, check(true)];
  replies = [choice('爺爺帶我去哪裏？'), check(true)];
  const fallback = await generate('questions', { passage: passage.text, counts: { choice: 1 } });
  assert.deepEqual(fallback.rounds[0].models, { write: 'Qwen 3.8', review: 'GLM 5.3', blind: 'Gemma 4' });

  const { writers } = await call(T, '/api/online-homework/meta');
  assert.deepEqual(writers.map(w => w.id).sort(), ['gemma', 'glm', 'nemotron', 'qwen']);
  assert.equal((await call(S, '/api/online-homework/meta')).writers, undefined);
  const bad = await call(T, '/api/online-homework/ai/questions', 'POST', { model: 'not-allowed', topic: '郊遊', counts: { choice: 1 } });
  assert.equal(bad.code, 'AI_MODEL');
  free.length = cloudy.length = 0;
  said = [JSON.stringify(passage)];
  await generate('passage', { model: 'nemotron', length: 60 });
  assert.deepEqual(free.map(q => q.model), [NEMOTRON]);
  replies = [choice('我們在哪兒郊遊？'), check(true)];
  said = [check(true)];
  const manual = await generate('questions', { model: 'qwen', passage: passage.text, counts: { choice: 1 } });
  assert.deepEqual(manual.rounds[0].models, { write: 'Qwen 3.8', review: 'GLM 5.3', blind: 'Gemma 4' });
});

test('homework questions go to GLM, Qwen and Nemotron in turn, and the count is OpenRouter’s own', async () => {
  free.length = cloudy.length = 0; said = ['不是題目', '{"title":"郊遊","text":"星期天，爺爺帶我去郊遊。我們在草地上吃午餐，十分快樂。"}']; keyed = { free_model_daily_requests: { used: 8, limit: 50, remaining: 42 } };
  const { job, ...rest } = await call(T, '/api/online-homework/ai/passage', 'POST', { subject: 'chinese', grade: 'P3', topic: '郊遊', length: 60 });
  assert.ok(job, JSON.stringify(rest));
  let state; do { await wait(50); state = await call(T, `/api/online-homework/ai/${job}`); } while (!state.done);
  assert.equal(state.result?.title, '郊遊', state.raw);
  assert.deepEqual([free.map(item => item.model), cloudy.length], [[GLM, NEMOTRON], 1]);
  for (const url of ['/api/online-homework/ai-usage', '/api/ai-chat/usage']) {
    const { usage, openrouter } = await call(T, url);
    assert.deepEqual([{ limit: openrouter.limit, left: openrouter.left, activeAccount: openrouter.activeAccount, count: openrouter.accounts.length }, usage.total.limit], [{ limit: 50, left: 42, activeAccount: '1', count: 1 }, 10000]);
  }
});

test('Google is switched off, though a key is there', async () => {
  const [{ google }, { models }] = [await call(T, '/api/ai-chat/usage'), await call(T, '/api/ai-chat')];
  assert.deepEqual([google, models.map(item => item.id)], [null, ['auto', 'glm', 'nemotron', 'gemma', 'qwen']]);
  assert.equal((await call(T, '/api/ai-chat/send', 'POST', { text: '你好', model: 'gemma31' })).code, 'GEMINI_OFF');
});

test('a pupil’s question never reaches OpenRouter', async () => {
  const done = await say({ text: '甚麼是分數？', model: 'glm' }, [], ['分數是一部分。'], S);
  assert.deepEqual([free.length, cloudy.length], [0, 1], done.raw);
});

test('manually chosen GLM hands a failed chat over to Qwen, then Gemma', async () => {
  const done = await say({ text: 'hi', model: 'glm' }, [{ status: 400, error: 'bad request stand-in-key' }], ['你好。']);
  assert.deepEqual([done.text, done.end.model, free.length, cloudy.length], ['你好。', 'qwen', 1, 1]);
  assert.doesNotMatch(done.raw + log, /stand-in-key/);
  const restarted = await say({ text: 'hi', model: 'glm' }, [{ partial: '未完成的回答 X12', broken: 400 }], [{ status: 503 }, '完整回答。']);
  assert.match(restarted.raw, /"clear":true/);
  assert.deepEqual([restarted.text, restarted.end.model, free.length, cloudy.length], ['完整回答。', 'gemma', 1, 2]);
});

test('teachers get the strongest model that can answer, pupils the lightest', async t => {
  const extraKeys = Array.from({ length: 40 }, (_, i) => [`OPENROUTER_API_KEY${i + 2}`, `GEMINI_API_KEY${i + 2}`]).flat();
  const names = ['OPENROUTER_API_KEY', 'GEMINI_API_KEY', ...extraKeys, 'GOOGLE_AI', 'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_AI_TOKEN', 'CLOUDFLARE_AI_TEXT_MODEL', 'CLOUDFLARE_AI_READ_MODEL', 'BUIO_JSON_DB_FILE', 'SUPABASE_DB_URL'], before = names.map(name => process.env[name]);
  t.after(() => names.forEach((name, i) => { if (before[i] === undefined) delete process.env[name]; else process.env[name] = before[i]; }));
  Object.assign(process.env, { ...Object.fromEntries(extraKeys.map(k => [k, ''])), OPENROUTER_API_KEY: 'stand-in-key', GEMINI_API_KEY: '', GOOGLE_AI: '', CLOUDFLARE_ACCOUNT_ID: 'acct', CLOUDFLARE_AI_TOKEN: 'secret-token', CLOUDFLARE_AI_TEXT_MODEL: '', CLOUDFLARE_AI_READ_MODEL: '', BUIO_JSON_DB_FILE: path.join(dir, 'unit.json'), SUPABASE_DB_URL: '' });
  fs.writeFileSync(path.join(dir, 'unit.json'), '{}');
  const ai = require('../shared/ai'), models = require('../ai-chat-app/models'), QWEN = '@cf/qwen/qwen3.8-27b', GEMMA = '@cf/google/gemma-4-26b-a4b-it';
  assert.deepEqual(await ai.order(), [GLM, QWEN, GEMMA]);
  assert.deepEqual(await ai.order({ free: ['glm', 'nemotron'] }), [GLM, QWEN, NEMOTRON, GEMMA]);
  assert.deepEqual(await ai.order({ free: [], ids: [] }), [QWEN, GEMMA], 'a look at a picture');
  assert.deepEqual(await models.pick('auto'), [GLM, QWEN, GEMMA]);
  assert.deepEqual(await models.pick('auto', { work: true, pupils: true }), [GLM, QWEN, GEMMA]);
  assert.deepEqual(await models.pick('glm', { work: true }), [GLM, QWEN, GEMMA]);
  assert.deepEqual(await models.pick('glm'), [GLM, QWEN, GEMMA]);
  assert.deepEqual(await models.pick('auto', { pictured: true }), [QWEN]);
  assert.deepEqual(await models.pick('gemma'), [GEMMA], 'a teacher’s own choice');
  assert.deepEqual(models.forPupils(), [GEMMA, QWEN], 'pupils as before');
  process.env.GEMINI_API_KEY = 'google-key';
  for (const { id, model } of require('../shared/google-ai').models()) {
    assert.deepEqual(await models.pick(id), [model, GLM, QWEN, GEMMA]);
    assert.deepEqual(await models.pick(id, { work: true }), [model, GLM, QWEN, GEMMA]);
    assert.deepEqual(await models.pick(id, { pictured: true }), [model, QWEN]);
  }
});

// From here on the free models are resting, as they would be for a minute.
test('when the free requests go half way through work, Cloudflare finishes it', async () => {
  const done = await say({ text: '用 Excel 列出 1', work: true }, [sheet([[1]]), { broken: 429 }], ['已做好。']);
  assert.deepEqual([done.files.length, done.text, done.end.model], [1, '已做好。', 'qwen'], done.raw + log.slice(-1500));
  assert.deepEqual([free.length, cloudy.length], [2, 1]);
  assert.doesNotMatch(JSON.stringify(cloudy), /想1|"thinking"|"reasoning"/);
  const next = await say({ text: '再寫一句' }, [], ['好。']);
  assert.deepEqual([free.length, cloudy.length, next.end.model], [0, 1, 'qwen'], 'not asked again within the minute');
  const manual = await say({ text: 'hi', model: 'glm' }, [], ['你好。']);
  assert.deepEqual([free.length, cloudy.length, manual.end.model], [0, 1, 'qwen']);
});

test('what a pupil handed in goes to Cloudflare only', async t => {
  const extraKeys = Array.from({ length: 40 }, (_, i) => `OPENROUTER_API_KEY${i + 2}`);
  const names = ['OPENROUTER_API_KEY', ...extraKeys, 'OPENROUTER_BASE_URL', 'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_AI_TOKEN', 'CLOUDFLARE_AI_BASE_URL', 'CLOUDFLARE_AI_TEXT_MODEL', 'CLOUDFLARE_AI_READ_MODEL', 'BUIO_JSON_DB_FILE', 'SUPABASE_DB_URL'], kept = { ...process.env };
  t.after(() => { for (const name of names) if (kept[name] === undefined) delete process.env[name]; else process.env[name] = kept[name]; });
  const file = path.join(dir, 'unit.json'); fs.writeFileSync(file, '{}');
  Object.assign(process.env, { ...Object.fromEntries(extraKeys.map(k => [k, ''])), OPENROUTER_API_KEY: 'stand-in-key', OPENROUTER_BASE_URL: await listen(answering), CLOUDFLARE_ACCOUNT_ID: 'acct', CLOUDFLARE_AI_TOKEN: 'secret-token', CLOUDFLARE_AI_BASE_URL: await listen(cloudflare), CLOUDFLARE_AI_TEXT_MODEL: '', CLOUDFLARE_AI_READ_MODEL: '', BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '' });
  free.length = cloudy.length = 0; replies = ['{"rows":["我喜歡小狗。"]}', '{"mistakes":[],"reason":"切題","level":4,"comment":"寫得清楚。"}'];
  const marked = await require('../online-homework-app/lib/ai').suggestMark({ question: { type: 'write', prompt: '寫一句' }, subject: 'chinese', grade: 'P3', images: [Buffer.from('photo')], typed: '' });
  assert.deepEqual([marked.text, cloudy.length, free.length], ['我喜歡小狗。', 2, 0]);
  // The day's limit is for both models together; only the two free models are ever asked.
  const router = require('../shared/openrouter'), ask = async model => { for await (const part of router.stream(model, { messages: [{ role: 'user', content: '你好' }] })) if (part.end) return part; };
  await assert.rejects(ask('z-ai/glm-5.3'), { code: 'AI_MODEL' });
  assert.equal(free.length, 0);
  said = ['好', { status: 429, error: 'Rate limit exceeded: free-models-per-day. Add 10 credits to unlock 1000' }];
  assert.deepEqual(await ask(NEMOTRON), { end: 'stop', usage: { prompt_tokens: 900, completion_tokens: 50 } });
  await assert.rejects(ask(GLM), { code: 'OPENROUTER_QUOTA' });
  assert.deepEqual(router.open(['glm', 'nemotron']), []);
});
