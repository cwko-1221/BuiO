'use strict';
// AI 聊天助手: what is shown, what is kept back, and the running site with a stand-in for Cloudflare.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const { PGlite } = require('@electric-sql/pglite');
const root = path.resolve(__dirname, '..');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

test('the AI’s words become tidy pages and can never run as code', async () => {
  const { render } = await import('../ai-chat-app/public/js/markdown.js');
  assert.equal(render('# 教案\n\n**目標**：認識*標點*。\n第二行'), '<h2>教案</h2><p><strong>目標</strong>：認識<em>標點</em>。<br>第二行</p>');
  assert.equal(render('1. 引入\n   - 看圖\n   - 提問\n2. 發展\n\n3. 總結'), '<ol><li>引入<ul><li>看圖</li><li>提問</li></ul></li><li>發展</li><li>總結</li></ol>');
  assert.equal(render('| 時間 | 活動 |\n|---|:-:|\n| 5 分鐘 | 熱身<br>唱歌 |\n| 10 | a \\| b |\n\n完'), '<div class="table"><table><thead><tr><th>時間</th><th>活動</th></tr></thead><tbody><tr><td>5 分鐘</td><td>熱身<br>唱歌</td></tr><tr><td>10</td><td>a | b</td></tr></tbody></table></div><p>完</p>');
  assert.equal(render('算式：$\\frac{3}{4} \\times 2$，價錢 $5 和 $10'), '<p>算式：3/4 × 2，價錢 $5 和 $10</p>');
  assert.equal(render('3 * 4 = 12，2 * 6 = 12，____'), '<p>3 * 4 = 12，2 * 6 = 12，____</p>');
  assert.equal(render('> 注意\n\n---\n```\n<b>\n```'), '<blockquote><p>注意</p></blockquote><hr><pre><code>&lt;b&gt;</code></pre>');
  assert.equal(render('3. 第三題\n4. 第四題'), '<ol start="3"><li>第三題</li><li>第四題</li></ol>');
  for (const bad of ['<img src=x onerror=alert(1)>', '[x](javascript:alert(1))', '`<script>`', '[a](https://x.hk/"onmouseover="y)', '| <svg onload=x> |\n|---|', '# <iframe>', '- <a href="javascript:1">'])
    assert.doesNotMatch(render(bad), /<(?!\/?(?:p|code|a|h2|ul|li|div|table|thead|tbody|tr|th|td|br)\b)|href="(?!https?:)|<a [^>]*onmouse[^&]*="/, bad);
  // Half-written text is drawn many times a second; none of it may fail or take long.
  const long = '## 標題\n- 甲\n  1. 乙\n\n| a | b |\n|--|--|\n| **粗 | `碼 |\n> 引\n```js\nx'.repeat(40);
  const from = performance.now();
  for (let i = 0; i < long.length; i += 37) render(long.slice(0, i));
  assert.ok(performance.now() - from < 4000);
});

test('pupils’ names and identity numbers are found and replaced', () => {
  const { check } = require('../ai-chat-app/privacy');
  const names = ['陳大文', '李小明明', '小美', 'CHAN Tai Man', '黃志強 WONG Chi Keung', 'Amy'];
  assert.deepEqual(check('陳大文和黃志強打架，陳大文哭了。', names), { found: ['陳大文', '黃志強'], safe: '學生甲和學生乙打架，學生甲哭了。' });
  assert.deepEqual(check('Write to the parents of chan tai  man.', names), { found: ['CHAN Tai Man'], safe: 'Write to the parents of Pupil A.' });
  assert.deepEqual(check('小美和 Amy 去公園。', names).found, [], 'short names are ordinary words in stories');
  assert.deepEqual(check('號碼 A123456(7) 和 12345678', []), { found: ['A123456(7)'], safe: '號碼 （身份證號碼） 和 12345678' });
  assert.deepEqual(check('Merchant Taimanov', names).found, []);
});

for (const mode of ['json', 'postgres']) test(`${mode}: each teacher has their own conversations`, async t => {
  const data = { users: [{ studentid: 'T1', name: '老師', role: 'teacher' }, { studentid: 'S1', name: '陳大文', role: 'student' }] };
  let db;
  if (mode === 'postgres') {
    db = new PGlite(); t.after(() => db.close());
    await db.exec("CREATE TABLE Users (StudentID VARCHAR(20) PRIMARY KEY, Name TEXT, Role TEXT); INSERT INTO Users VALUES ('T1','老師','teacher'),('T2','老師二','teacher'),('S1','陳大文','student');");
  }
  const pool = { query: async (text, values) => values ? db.query(text, values) : (await db.exec(text)).at(-1) };
  const filename = path.join(root, 'ai-chat-app/repository.js'), native = createRequire(filename), module = { exports: {} };
  const stand = { '../config': { db: { mode } }, '../db/jsonStore': { load: () => data, save() {} }, '../math-app/db/database': { getPool: () => pool } };
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), { module, exports: module.exports, require: name => stand[name] || native(name), structuredClone, Date, Promise });
  const repo = module.exports, plain = value => JSON.parse(JSON.stringify(value));
  const made = await repo.create('T1', '教案', [{ role: 'user', text: '教案' }]);
  await repo.save(made.id, 'T1', [{ role: 'user', text: '教案' }, { role: 'assistant', text: '好' }]);
  await repo.save(made.id, 'T2', []);
  assert.equal((await repo.get(made.id, 'T1')).messages.length, 2);
  assert.equal(await repo.get(made.id, 'T2'), null);
  assert.equal(await repo.get("x' OR 1=1", 'T1'), null);
  await repo.remove(made.id, 'T2');
  await wait(5);
  const second = await repo.create('T1', '第二', []);
  assert.deepEqual(plain(await repo.list('T1')).map(row => row.title), ['第二', '教案']);
  assert.equal((await repo.list('T2')).length, 0);
  assert.deepEqual(plain(await repo.pupilNames()), ['陳大文']);
  await repo.remove(second.id, 'T1');
  assert.equal((await repo.list('T1')).length, 1);
  for (let i = 0; i < repo.KEEP + 2; i++) await repo.create('T2', `${i}`, []);
  assert.deepEqual([(await repo.list('T2')).length, (await repo.list('T1')).length], [repo.KEEP, 1], 'only the teacher with too many loses the oldest');
  if (db) assert.equal((await db.query("SELECT relrowsecurity AS on FROM pg_class WHERE relname='aichats'")).rows[0].on, true);
});

test('the running site writes answers out, keeps them and is for teachers only', async t => {
  const asked = [], plan = { mode: 'ok' };
  let gone = 0;
  const cloud = http.createServer((req, res) => {
    let body = '';
    req.on('data', part => { body += part; });
    req.on('end', async () => {
      asked.push({ model: req.url.split('/').pop(), ...JSON.parse(body) });
      if (plan.mode === 'quota') { res.writeHead(429, { 'Content-Type': 'application/json' }); res.end('{"success":false,"errors":[{"code":3036}]}'); return; }
      if (plan.mode === 'withdrawn' && req.url.endsWith('/one')) { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end('{"success":false,"errors":[{"code":5028}]}'); return; }
      let open = true;
      res.on('close', () => { if (!res.writableFinished) gone++; open = false; });
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const send = data => res.write(`data: ${JSON.stringify(data)}\n\n`);
      const words = plan.mode === 'slow' ? Array.from({ length: 60 }, (_, i) => `字${i}。`) : ['第一', '句。', '第二句。'];
      for (const [i, content] of words.entries()) {
        if (!open) return;
        // Characters are cut in the middle on purpose.
        const bytes = Buffer.from(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`), half = Math.floor(bytes.length / 2) + i % 3;
        res.write(bytes.subarray(0, half)); await wait(plan.mode === 'slow' ? 40 : 5); res.write(bytes.subarray(half));
      }
      send({ choices: [{ delta: {}, finish_reason: plan.mode === 'long' ? 'length' : 'stop' }] });
      send({ response: '', usage: {} });
      res.end('data: [DONE]\n\n');
    });
  });
  await new Promise(resolve => cloud.listen(0, '127.0.0.1', resolve));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-ai-chat-')), file = path.join(dir, 'db.json');
  const passwordhash = require('bcrypt').hashSync('fixture-password', 4);
  fs.writeFileSync(file, JSON.stringify({ users: [['T1', '陳老師'], ['T2', '李老師'], ['S1', '陳大文']].map(([studentid, name]) => ({ studentid, name, role: studentid[0] === 'T' ? 'teacher' : 'student', classname: 'P3', classno: 1, language: 'zh-HK', passwordhash })) }));
  const port = String(4700 + Math.floor(Math.random() * 300)), base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['server.js'], { cwd: root, stdio: 'ignore', env: { ...process.env, PORT: port, BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', NODE_ENV: 'test', SESSION_SECRET: 'ai-chat-test', GOOGLE_CREDENTIALS_JSON: '',
    CLOUDFLARE_ACCOUNT_ID: 'acct', CLOUDFLARE_AI_TOKEN: 'secret-token', CLOUDFLARE_AI_BASE_URL: `http://127.0.0.1:${cloud.address().port}`, CLOUDFLARE_AI_TEXT_MODEL: '@cf/one,@cf/two' } });
  t.after(() => { child.kill(); cloud.closeAllConnections(); cloud.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`${base}/health/live`)).ok) break; } catch { /* starting */ } await wait(100); }
  const login = async id => (await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentId: id, password: 'fixture-password' }) })).headers.getSetCookie().map(item => item.split(';')[0]).join('; ');
  const [T, U, S] = [await login('T1'), await login('T2'), await login('S1')];
  const raw = (cookie, url, method = 'GET', body, more = {}) => fetch(`${base}${url}`, { method, redirect: 'manual', headers: { cookie, 'Content-Type': 'application/json', 'Accept-Encoding': 'gzip' }, body: body && JSON.stringify(body), ...more });
  const call = async (...args) => { const response = await raw(...args); return { status: response.status, ...await response.json().catch(() => ({})) }; };
  const say = async (cookie, body) => {
    const response = await raw(cookie, '/api/ai-chat/send', 'POST', body);
    if (!/event-stream/.test(response.headers.get('content-type'))) return { status: response.status, ...await response.json() };
    assert.equal(response.headers.get('content-encoding'), null, 'nothing holds the words back');
    const events = (await response.text()).split('\n').filter(row => row.startsWith('data:')).map(row => JSON.parse(row.slice(5)));
    return { status: 200, events, chat: events[0].chat, text: events.map(event => event.text || '').join(''), end: events.at(-1) };
  };

  assert.deepEqual([(await raw(T, '/ai-chat')).status, (await raw(S, '/ai-chat')).headers.get('location'), (await raw('', '/ai-chat')).status], [200, '/', 302]);
  assert.deepEqual([(await call('', '/api/ai-chat')).status, (await call(S, '/api/ai-chat')).status, (await call(S, '/api/ai-chat/send', 'POST', { text: '你好' })).status], [401, 403, 403]);

  const first = await say(T, { text: '寫一句' });
  assert.deepEqual([first.text, first.end], ['第一句。第二句。', { done: true, cut: '' }]);
  assert.match(asked[0].messages[0].content, /香港/);
  assert.doesNotMatch(JSON.stringify(asked[0]), /陳老師|T1/, 'the teacher is not named to the AI');
  plan.mode = 'long';
  const more = await say(T, { chat: first.chat.id, text: '再寫' });
  assert.equal(more.end.cut, 'length');
  assert.deepEqual(asked[1].messages.slice(1).map(message => message.role), ['user', 'assistant', 'user']);
  plan.mode = 'ok';
  await say(T, { chat: first.chat.id, again: true });
  let kept = (await call(T, `/api/ai-chat/${first.chat.id}`)).chat.messages;
  assert.deepEqual(kept.map(message => [message.role, message.cut]), [['user', undefined], ['assistant', undefined], ['user', undefined], ['assistant', undefined]]);
  assert.deepEqual([(await call(U, `/api/ai-chat/${first.chat.id}`)).status, (await say(U, { chat: first.chat.id, text: '看' })).status], [404, 404], 'colleagues cannot read it');

  const sent = asked.length;
  const named = await say(T, { text: '寫評語給陳大文' });
  assert.deepEqual([named.status, named.code, named.names, named.safe], [422, 'NAMES', ['陳大文'], '寫評語給學生甲']);
  assert.equal(asked.length, sent, 'nothing left the school');
  assert.equal((await call(T, '/api/ai-chat')).chats.length, 1);
  assert.deepEqual([(await say(T, { text: '  ' })).status, (await say(T, { text: 'x'.repeat(8001) })).status], [400, 400]);

  // A used-up allowance is said plainly; the question stays and can be tried again.
  plan.mode = 'quota';
  const refused = await say(T, { text: '第二個問題' });
  assert.deepEqual([refused.end, asked.length], [{ error: 'AI_QUOTA' }, sent + 1], 'a dearer model is not tried when the allowance is gone');
  plan.mode = 'withdrawn';
  assert.equal((await say(T, { chat: refused.chat.id, text: '補充' })).text, '第一句。第二句。');
  assert.deepEqual([asked.at(-1).model, asked.at(-1).messages.slice(1)], ['two', [{ role: 'user', content: '第二個問題\n\n補充' }]]);

  // Leaving half way: the answer is finished and waiting. Stopping: it is not.
  plan.mode = 'slow';
  const leave = new AbortController();
  const response = await raw(T, '/api/ai-chat/send', 'POST', { text: '長文' }, { signal: leave.signal });
  const reader = response.body.getReader();
  const id = /"id":"([^"]+)"/.exec(new TextDecoder().decode((await reader.read()).value))[1];
  await wait(300); leave.abort(); reader.read().catch(() => {});
  await wait(200);
  const half = await call(T, `/api/ai-chat/${id}`);
  assert.ok(half.busy && half.text.startsWith('字0。'));
  assert.deepEqual([(await say(T, { text: '另一題' })).status, gone], [409, 0]);
  for (let i = 0; i < 60 && (await call(T, `/api/ai-chat/${id}`)).busy; i++) await wait(100);
  kept = (await call(T, `/api/ai-chat/${id}`)).chat.messages;
  assert.ok(kept[1].text.endsWith('字59。'));
  const stopping = say(T, { chat: id, text: '再來' });
  await wait(500);
  await call(T, '/api/ai-chat/stop', 'POST', {});
  const stopped = await stopping;
  assert.equal(stopped.end.cut, 'stopped');
  assert.ok(stopped.text.length > 0 && !stopped.text.includes('字59'));
  await wait(100);
  assert.equal(gone, 1, 'the AI is told to stop as well');
  assert.equal((await call(T, `/api/ai-chat/${id}`)).chat.messages.at(-1).cut, 'stopped');
  assert.equal((await call(T, `/api/ai-chat/${id}`, 'DELETE')).status, 200);
  assert.equal((await call(T, `/api/ai-chat/${id}`)).status, 404);
});
