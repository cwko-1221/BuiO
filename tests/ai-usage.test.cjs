'use strict';
// The daily AI allowance shown in AI 聊天助手.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/** The platform with a stand-in for Cloudflare; `plan` says how that answers. */
async function start(t, plan) {
  const cloud = http.createServer((req, res) => {
    let body = '';
    req.on('data', part => { body += part; });
    req.on('end', () => {
      const json = (status, data) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
      if (req.url === '/graphql') {
        plan.graph.push({ body: JSON.parse(body), key: req.headers.authorization });
        return json(200, plan.used === null ? { data: null, errors: [{ message: 'not authorized for that account' }] }
          : { data: { viewer: { accounts: [{ aiInferenceAdaptiveGroups: plan.used.map(totalNeurons => ({ sum: { totalNeurons } })) }] } } });
      }
      if (plan.gone) return json(429, { success: false, errors: [{ code: 4006 }] });
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: '你好。' }, finish_reason: 'stop' }] })}\n\n`);
      if (plan.usage) res.write(`data: ${JSON.stringify({ choices: [], usage: plan.usage })}\n\n`);
      return res.end('data: [DONE]\n\n');
    });
  });
  await new Promise(resolve => cloud.listen(0, '127.0.0.1', resolve));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-ai-usage-')), file = path.join(dir, 'db.json');
  const passwordhash = require('bcrypt').hashSync('fixture-password', 4);
  fs.writeFileSync(file, JSON.stringify({ aiUsage: { day: '2020-01-01', neurons: 9999, usedUp: true }, users: ['T1', 'S1'].map(studentid => ({ studentid, name: studentid, role: studentid[0] === 'T' ? 'teacher' : 'student', classname: 'P3', classno: 1, language: 'zh-HK', passwordhash, plainpassword: '', isactive: true })) }));
  const port = String(5000 + Math.floor(Math.random() * 300)), base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['server.js'], { cwd: root, stdio: 'ignore', env: { ...process.env, PORT: port, BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', NODE_ENV: 'test', SESSION_SECRET: 'ai-usage-test', GOOGLE_CREDENTIALS_JSON: '',
    CLOUDFLARE_ACCOUNT_ID: 'acct', CLOUDFLARE_AI_TOKEN: 'secret-token', CLOUDFLARE_AI_BASE_URL: `http://127.0.0.1:${cloud.address().port}`, CLOUDFLARE_AI_TEXT_MODEL: '@cf/google/gemma-4-26b-a4b-it' } });
  t.after(() => { child.kill(); cloud.closeAllConnections(); cloud.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`${base}/health/live`)).ok) break; } catch { /* starting */ } await wait(100); }
  const login = async id => (await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentId: id, password: 'fixture-password' }) })).headers.getSetCookie().map(item => item.split(';')[0]).join('; ');
  const T = await login('T1'), S = await login('S1');
  return {
    usage: async (cookie = T) => { const response = await fetch(`${base}/api/ai-chat/usage`, { headers: { cookie } }); return { status: response.status, ...(await response.json()).usage }; },
    say: async () => (await fetch(`${base}/api/ai-chat/send`, { method: 'POST', headers: { cookie: T, 'Content-Type': 'application/json' }, body: JSON.stringify({ text: '你好' }) })).text(), S };
}

test('the platform adds up its own use while the key may not read Cloudflare’s figure', async t => {
  const plan = { used: null, graph: [], usage: { prompt_tokens: 100000, completion_tokens: 10000 } };
  const { usage, say, S } = await start(t, plan);
  assert.equal((await usage(S)).status, 403, 'pupils cannot see it');
  const before = await usage();
  assert.deepEqual([before.used, before.limit, before.usedUp, before.exact], [0, 10000, false, false], 'yesterday is not counted');
  assert.match(before.resetsAt, /T00:00:00\.000Z$/);
  assert.ok(new Date(before.resetsAt) > new Date());
  await say();
  // 100,000 x 9,091 + 10,000 x 27,273, each for a million.
  assert.equal((await usage()).used, 1182);
  plan.usage = null;
  await say();
  const rough = (await usage()).used - 1182;
  assert.ok(rough >= 0 && rough < 60, `an answer without figures is estimated: ${rough}`);
  plan.gone = true;
  assert.match(await say(), /AI_QUOTA/);
  assert.equal((await usage()).usedUp, true);
  plan.gone = false;
  await wait(5); await say();
  assert.equal((await usage()).usedUp, false, 'an answer after that shows there is an allowance again');
  assert.equal(plan.graph.length, 1, 'a key without the permission is not tried again each time');
});

test('Cloudflare’s own figure is shown when the key may read it', async t => {
  const plan = { used: [4200.4, 300], graph: [] };
  const { usage } = await start(t, plan);
  const [one, two] = await Promise.all([usage(), usage()]);
  assert.deepEqual([one.used, one.exact, two.used], [4500, true, 4500]);
  assert.equal(plan.graph.length, 1, 'asked once for everybody');
  assert.equal(plan.graph[0].body.variables.account, 'acct');
  assert.equal(plan.graph[0].body.variables.day, new Date().toISOString().slice(0, 10));
  assert.ok(!JSON.stringify(one).includes('secret-token'));
});

test('the live database keeps the same count', async t => {
  const { PGlite } = await import('@electric-sql/pglite');
  const vm = require('node:vm'), db = new PGlite(); t.after(() => db.close());
  // PGlite runs one statement at a time when there are values, as the driver does.
  const pool = { query: (text, values) => (values ? db.query(text, values) : db.exec(text)) };
  let use;
  const stand = { '../config': { db: { mode: 'postgres' } }, '../db/jsonStore': {}, '../math-app/db/database': { getPool: () => pool }, './workers-ai': { onUse: fn => { use = fn; }, configured: () => false } };
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'shared/ai-usage.js'), 'utf8'), { module, exports: module.exports, require: name => stand[name], Date, Promise, console, AbortSignal, fetch });
  const answer = () => use({ model: '@cf/qwen/qwen3.8-27b', body: { messages: [] }, usage: { prompt_tokens: 1000, completion_tokens: 200 }, startedAt: Date.now() });
  assert.equal((await module.exports.today()).used, 0);
  answer(); answer(); await wait(100);
  assert.deepEqual([(await module.exports.today()).used, (await module.exports.today()).usedUp], [198, false]);
  use({ refused: true }); await wait(50);
  assert.equal((await module.exports.today()).usedUp, true);
  use({ model: 'flux', body: { prompt: 'a cat' }, startedAt: Date.now() + 10 }); await wait(50);
  const { used, usedUp } = await module.exports.today();
  assert.deepEqual([used, usedUp], [256, false], 'a picture is counted, and shows the allowance is back');
});
