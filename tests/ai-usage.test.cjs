'use strict';
// The daily AI allowance and Cloudflare account switching in AI 聊天助手 and 網上功課.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const noExtraAccounts = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [[`CLOUDFLARE_ACCOUNT_ID${i + 2}`, ''], [`CLOUDFLARE_AI_TOKEN${i + 2}`, ''], [`CLOUDFLARE_ACCOUNT_NAME${i + 2}`, ''], [`OPENROUTER_API_KEY${i + 2}`, ''], [`OPENROUTER_ACCOUNT_NAME${i + 2}`, ''], [`GEMINI_API_KEY${i + 2}`, ''], [`GEMINI_ACCOUNT_NAME${i + 2}`, '']]).flat().concat([['CLOUDFLARE_ACCOUNT_NAME', ''], ['OPENROUTER_ACCOUNT_NAME', ''], ['GEMINI_ACCOUNT_NAME', '']]));

const freePort = () => new Promise((resolve, reject) => {
  const probe = net.createServer();
  probe.once('error', reject);
  probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(String(port))); });
});

/** Starts the platform against an existing `file` and stand-in Cloudflare `cloud`. */
async function boot(t, { file, cloud, extraEnv = {} }) {
  const port = await freePort(), base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['server.js'], { cwd: root, stdio: 'ignore', env: { ...process.env, PORT: port, BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', NODE_ENV: 'test', SESSION_SECRET: 'ai-usage-test', GOOGLE_CREDENTIALS_JSON: '',
    ...noExtraAccounts, GEMINI_API_KEY: '', OPENROUTER_API_KEY: '', CLOUDFLARE_ACCOUNT_ID: 'acct', CLOUDFLARE_AI_TOKEN: 'secret-token',
    CLOUDFLARE_AI_BASE_URL: `http://127.0.0.1:${cloud.address().port}`, CLOUDFLARE_AI_TEXT_MODEL: '@cf/google/gemma-4-26b-a4b-it', ...extraEnv } });
  const stop = () => { if (!child.killed) child.kill(); };
  t.after(stop);
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`${base}/health/live`)).ok) break; } catch { /* starting */ } await wait(100); }
  const login = async id => (await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentId: id, password: 'fixture-password' }) })).headers.getSetCookie().map(item => item.split(';')[0]).join('; ');
  const T = await login('T1'), S = await login('S1');
  return {
    base, T, S, stop,
    usage: async (cookie = T) => { const response = await fetch(`${base}/api/ai-chat/usage`, { headers: { cookie } }); const body = await response.json(); return { status: response.status, ...body.usage, openrouter: body.openrouter, google: body.google }; },
    switchAccount: async (account, cookie = T) => {
      const response = await fetch(`${base}/api/ai-chat/account`, { method: 'PUT', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ account }) });
      return { status: response.status, ...(await response.json()) };
    },
    switchOpenRouter: async (account, cookie = T) => {
      const response = await fetch(`${base}/api/ai-chat/openrouter-account`, { method: 'PUT', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ account }) });
      return { status: response.status, ...(await response.json()) };
    },
    switchGoogle: async (account, cookie = T) => {
      const response = await fetch(`${base}/api/ai-chat/google-account`, { method: 'PUT', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ account }) });
      return { status: response.status, ...(await response.json()) };
    },
    hwUsage: async (cookie = T) => { const response = await fetch(`${base}/api/online-homework/ai-usage`, { headers: { cookie } }); const body = await response.json(); return { status: response.status, ...body.usage, openrouter: body.openrouter, google: body.google }; },
    hwSwitchAccount: async (account, cookie = T) => {
      const response = await fetch(`${base}/api/online-homework/ai-account`, { method: 'PUT', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ account }) });
      return { status: response.status, ...(await response.json()) };
    },
    hwSwitchOpenRouter: async (account, cookie = T) => {
      const response = await fetch(`${base}/api/online-homework/openrouter-account`, { method: 'PUT', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ account }) });
      return { status: response.status, ...(await response.json()) };
    },
    hwSwitchGoogle: async (account, cookie = T) => {
      const response = await fetch(`${base}/api/online-homework/google-account`, { method: 'PUT', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ account }) });
      return { status: response.status, ...(await response.json()) };
    },
    say: async model => (await fetch(`${base}/api/ai-chat/send`, { method: 'POST', headers: { cookie: T, 'Content-Type': 'application/json' }, body: JSON.stringify({ text: '你好', model }) })).text(),
    homeworkPassage: async model => {
      const started = await (await fetch(`${base}/api/online-homework/ai/passage`, { method: 'POST', headers: { cookie: T, 'Content-Type': 'application/json' }, body: JSON.stringify({ subject: 'chinese', grade: 'P3', topic: '環保', length: 80, ...(model ? { model } : {}) }) })).json();
      for (let i = 0; i < 80; i++) {
        const job = await (await fetch(`${base}/api/online-homework/ai/${started.job}`, { headers: { cookie: T } })).json();
        if (job.done) return job;
        await wait(40);
      }
      throw new Error('online homework job timed out');
    },
  };
}

/** The platform with a stand-in for Cloudflare; `plan` says how that answers. */
async function start(t, plan, extraEnv = {}) {
  plan.calls ||= [];
  const cloud = http.createServer((req, res) => {
    let body = '';
    req.on('data', part => { body += part; });
    req.on('end', () => {
      const json = (status, data) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
      if (req.url === '/graphql') {
        const parsed = JSON.parse(body);
        const acct = parsed.variables?.account;
        plan.graph.push({ body: parsed, key: req.headers.authorization, account: acct });
        const figures = plan.usedByAccount ? plan.usedByAccount[acct] : plan.used;
        return json(200, figures == null ? { data: null, errors: [{ message: 'not authorized for that account' }] }
          : { data: { viewer: { accounts: [{ aiInferenceAdaptiveGroups: figures.map(totalNeurons => ({ sum: { totalNeurons } })) }] } } });
      }
      const account = /^\/accounts\/([^/]+)\//.exec(req.url)?.[1] || '';
      const parsed = JSON.parse(body);
      plan.calls.push({ account, key: req.headers.authorization, url: req.url });
      const gone = plan.goneByAccount ? Boolean(plan.goneByAccount[account]) : Boolean(plan.gone);
      if (gone) return json(429, { success: false, errors: [{ code: 4006 }] });
      const isPassage = /輸出格式：\{"title"/.test(parsed.messages?.[1]?.content || '');
      const content = isPassage ? JSON.stringify({ title: '愛護環境', text: '今天我們一起清理沙灘。\n大家把膠樽放進回收箱，沙灘變得十分整潔。' }) : '你好。';
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: 'stop' }] })}\n\n`);
      const usage = plan.usageByAccount ? plan.usageByAccount[account] : plan.usage;
      if (usage) res.write(`data: ${JSON.stringify({ choices: [], usage })}\n\n`);
      return res.end('data: [DONE]\n\n');
    });
  });
  await new Promise(resolve => cloud.listen(0, '127.0.0.1', resolve));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-ai-usage-')), file = path.join(dir, 'db.json');
  const passwordhash = require('bcrypt').hashSync('fixture-password', 4);
  fs.writeFileSync(file, JSON.stringify({ aiUsage: { day: '2020-01-01', neurons: 9999, usedUp: true }, users: ['T1', 'S1'].map(studentid => ({ studentid, name: studentid, role: studentid[0] === 'T' ? 'teacher' : 'student', classname: 'P3', classno: 1, language: 'zh-HK', passwordhash, plainpassword: '', isactive: true })) }));
  t.after(() => { cloud.closeAllConnections(); cloud.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const app = await boot(t, { file, cloud, extraEnv });
  return { ...app, restart: (moreEnv = {}) => boot(t, { file, cloud, extraEnv: { ...extraEnv, ...moreEnv } }) };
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

test('teachers can switch between two Cloudflare accounts, persisted across restarts and shared with Online Homework', async t => {
  const plan = {
    usedByAccount: { acct1: null, acct2: [2400] },
    usageByAccount: { acct1: { prompt_tokens: 100000, completion_tokens: 10000 }, acct2: { prompt_tokens: 50000, completion_tokens: 5000 } },
    graph: [],
  };
  const extra = { CLOUDFLARE_ACCOUNT_ID: 'acct1', CLOUDFLARE_AI_TOKEN: 'tok1', CLOUDFLARE_ACCOUNT_ID2: 'acct2', CLOUDFLARE_AI_TOKEN2: 'tok2' };
  const app = await start(t, plan, extra);

  const initial = await app.usage();
  assert.equal(initial.activeAccount, '1');
  assert.equal(initial.accounts.length, 2);
  assert.deepEqual(initial.accounts.map(a => [a.id, a.active, a.used, a.exact]), [['1', true, 0, false], ['2', false, 2400, true]]);
  assert.doesNotMatch(JSON.stringify(initial), /acct1|acct2|tok1|tok2/, 'neither tokens nor raw Cloudflare account IDs reach the browser');

  // Permissions & validation.
  assert.equal((await app.switchAccount('2', '')).status, 401);
  assert.equal((await app.switchAccount('2', app.S)).status, 403);
  const bad = await app.switchAccount('9');
  assert.deepEqual([bad.status, bad.code], [400, 'AI_ACCOUNT']);

  // Chat on account 1 first.
  await app.say();
  assert.deepEqual([plan.calls.at(-1).account, plan.calls.at(-1).key], ['acct1', 'Bearer tok1']);
  assert.equal((await app.usage()).used, 1182);

  // Switch to account 2.
  const switched = await app.switchAccount('2');
  assert.deepEqual([switched.status, switched.account, switched.usage.activeAccount, switched.usage.used], [200, '2', '2', 2400]);
  assert.deepEqual(switched.usage.accounts.map(a => [a.id, a.active, a.used]), [['1', false, 1182], ['2', true, 2400]]);

  // Both AI chat and Online Homework now use account 2, and Online Homework's own endpoints mirror & switch it.
  await app.say();
  assert.deepEqual([plan.calls.at(-1).account, plan.calls.at(-1).key], ['acct2', 'Bearer tok2']);
  const passage = await app.homeworkPassage();
  assert.equal(passage.result.title, '愛護環境');
  assert.deepEqual([plan.calls.at(-1).account, plan.calls.at(-1).key], ['acct2', 'Bearer tok2']);
  assert.equal((await app.hwUsage(app.S)).status, 403, 'pupils cannot read Online Homework AI usage');
  assert.equal((await app.hwSwitchAccount('1', app.S)).status, 403, 'pupils cannot switch from Online Homework');
  assert.equal((await app.hwSwitchAccount('9')).code, 'AI_ACCOUNT');
  assert.equal((await app.hwUsage()).activeAccount, '2');
  const hwSwitched = await app.hwSwitchAccount('1');
  assert.deepEqual([hwSwitched.status, hwSwitched.account, hwSwitched.usage.activeAccount], [200, '1', '1']);
  assert.equal((await app.usage()).activeAccount, '1', 'AI chat sees the switch made in Online Homework');
  await app.hwSwitchAccount('2');

  // Restart server with ai-chat closed: Online Homework's usage & switch endpoints still work and keep account 2.
  app.stop();
  await wait(150);
  const restarted = await app.restart({ HIDDEN_MODULES: 'ai-chat' });
  assert.equal((await restarted.usage()).status, 410, 'ai-chat is closed');
  const hwAfter = await restarted.hwUsage();
  assert.deepEqual([hwAfter.status, hwAfter.activeAccount], [200, '2']);
  const passageAfter = await restarted.homeworkPassage();
  assert.equal(passageAfter.result.title, '愛護環境');
  assert.deepEqual([plan.calls.at(-1).account, plan.calls.at(-1).key], ['acct2', 'Bearer tok2']);
});

test('a quota refusal automatically fails over across multiple accounts and persists the switch', async t => {
  const plan = {
    usedByAccount: { acct1: null, acct2: null, acct3: null },
    goneByAccount: { acct1: true, acct2: false, acct3: false },
    usageByAccount: {
      acct2: { prompt_tokens: 100000, completion_tokens: 10000 },
      acct3: { prompt_tokens: 50000, completion_tokens: 5000 },
    },
    graph: [],
  };
  const extra = {
    CLOUDFLARE_ACCOUNT_ID: 'acct1', CLOUDFLARE_AI_TOKEN: 'tok1',
    CLOUDFLARE_ACCOUNT_ID2: 'acct2', CLOUDFLARE_AI_TOKEN2: 'tok2',
    CLOUDFLARE_ACCOUNT_ID3: 'acct3', CLOUDFLARE_AI_TOKEN3: 'tok3',
  };
  const app = await start(t, plan, extra);

  assert.equal((await app.usage()).activeAccount, '1');
  assert.equal((await app.usage()).accounts.length, 3);
  const first = await app.say();
  assert.match(first, /你好。/, 'fails over seamlessly from account 1 to account 2');
  assert.deepEqual(plan.calls.map(c => c.account), ['acct1', 'acct2']);

  const after = await app.usage();
  assert.equal(after.activeAccount, '2');
  assert.deepEqual(after.accounts.map(a => [a.id, a.active, a.usedUp, a.used]), [['1', false, true, 0], ['2', true, false, 1182], ['3', false, false, 0]]);

  // Next request goes straight to account 2.
  let beforeCount = plan.calls.length;
  await app.say();
  assert.deepEqual(plan.calls.slice(beforeCount).map(c => c.account), ['acct2']);

  // When account 2 also runs out, it automatically cascades over to account 3.
  plan.goneByAccount.acct2 = true;
  beforeCount = plan.calls.length;
  const third = await app.say();
  assert.match(third, /你好。/, 'fails over seamlessly from account 2 to account 3');
  assert.equal(plan.calls.at(-1).account, 'acct3');
  assert.equal(plan.calls.at(-1).key, 'Bearer tok3');
  const onThird = await app.usage();
  assert.equal(onThird.activeAccount, '3');
  assert.deepEqual(onThird.accounts.map(a => [a.id, a.active, a.usedUp, a.used]), [['1', false, true, 0], ['2', false, true, 2364], ['3', true, false, 591]]);

  // If all three accounts are out of quota, AI_QUOTA is returned and all are marked usedUp.
  plan.goneByAccount.acct3 = true;
  const allGone = await app.say();
  assert.match(allGone, /AI_QUOTA/);
  const final = await app.usage();
  assert.deepEqual(final.accounts.map(a => [a.id, a.usedUp]), [['1', true], ['2', true], ['3', true]]);
});

test('the live database keeps per-account usage and persisted account selection', async t => {
  const { PGlite } = await import('@electric-sql/pglite');
  const vm = require('node:vm'), db = new PGlite(); t.after(() => db.close());
  // PGlite runs one statement at a time when there are values, as the driver does.
  const pool = { query: (text, values) => (values ? db.query(text, values) : db.exec(text)) };

  // Test workers-ai account persistence in Postgres across two module instances.
  const loadWorkersAi = env => {
    const mod = { exports: {} };
    const stand = { '../config': { db: { mode: 'postgres' } }, '../db/jsonStore': {}, '../math-app/db/database': { getPool: () => pool } };
    vm.runInNewContext(fs.readFileSync(path.join(root, 'shared/workers-ai.js'), 'utf8'), {
      module: mod, exports: mod.exports, require: name => stand[name],
      process: { env }, Date, Promise, console, AbortSignal, fetch, setTimeout, TextDecoder, Set, Map,
    });
    return mod.exports;
  };
  const env = { CLOUDFLARE_ACCOUNT_ID: 'pg-acct-1', CLOUDFLARE_AI_TOKEN: 'pg-tok-1', CLOUDFLARE_ACCOUNT_ID2: 'pg-acct-2', CLOUDFLARE_AI_TOKEN2: 'pg-tok-2', CLOUDFLARE_ACCOUNT_ID10: 'pg-acct-10', CLOUDFLARE_AI_TOKEN10: 'pg-tok-10', CLOUDFLARE_ACCOUNT_ID6: 'pg-acct-6', CLOUDFLARE_AI_TOKEN6: 'pg-tok-6' };
  const w1 = loadWorkersAi(env);
  assert.deepEqual([...w1.accounts().map(a => a.id)], ['1', '2', '6', '10'], 'discovers accounts dynamically in numeric slot order');
  await w1.ready();
  assert.equal(w1.activeAccount().id, '1');
  await w1.selectAccount('6');
  assert.equal(w1.activeAccount().id, '6');
  const w2 = loadWorkersAi(env);
  await w2.ready();
  assert.equal(w2.activeAccount().id, '6', 'saved choice survives restart in Postgres');

  // Test OpenRouter dynamic discovery, deduplication and Postgres persistence across two module instances.
  const loadOpenRouter = orEnv => {
    const mod = { exports: {} };
    const stand = {
      'node:crypto': require('node:crypto'),
      '../config': { db: { mode: 'postgres' } },
      '../db/jsonStore': {},
      '../math-app/db/database': { getPool: () => pool },
      './workers-ai': { fail: (message, status, code) => { throw Object.assign(new Error(message), { status, code, expected: true }); } },
    };
    vm.runInNewContext(fs.readFileSync(path.join(root, 'shared/openrouter.js'), 'utf8'), {
      module: mod, exports: mod.exports, require: name => stand[name],
      process: { env: orEnv }, Date, Promise, console, AbortSignal, AbortController, fetch, setTimeout, clearTimeout, TextDecoder, Set, Map,
    });
    return mod.exports;
  };
  const orEnv = {
    OPENROUTER_API_KEY: 'or-pg-1', OPENROUTER_API_KEY2: 'or-pg-2', OPENROUTER_API_KEY3: 'or-pg-2',
    OPENROUTER_API_KEY5: 'or-pg-5', OPENROUTER_API_KEY10: 'or-pg-10',
  };
  const o1 = loadOpenRouter(orEnv);
  assert.deepEqual([...o1.accounts().map(a => a.id)], ['1', '2', '5', '10'], 'discovers OpenRouter accounts dynamically in numeric order and deduplicates keys');
  await o1.ready();
  assert.equal(o1.activeAccount().id, '1');
  await o1.selectAccount('5');
  assert.equal(o1.activeAccount().id, '5');
  const o2 = loadOpenRouter(orEnv);
  await o2.ready();
  assert.equal(o2.activeAccount().id, '5', 'saved OpenRouter account choice survives restart in Postgres');

  // Test Google AI dynamic discovery, deduplication, Postgres account persistence, per-account usage and RLS.
  const loadGoogleUsage = () => {
    const mod = { exports: {} };
    const stand = { 'node:crypto': require('node:crypto'), '../config': { db: { mode: 'postgres' } }, '../db/jsonStore': {}, '../math-app/db/database': { getPool: () => pool } };
    vm.runInNewContext(fs.readFileSync(path.join(root, 'shared/google-usage.js'), 'utf8'), {
      module: mod, exports: mod.exports, require: name => stand[name], Date, Promise, console, Set, Map, Intl, Number, Math, Boolean, String, Object,
    });
    return mod.exports;
  };
  const gUsage = loadGoogleUsage();
  const loadGoogleAi = gEnv => {
    const mod = { exports: {} };
    const stand = {
      'node:crypto': require('node:crypto'),
      '../config': { db: { mode: 'postgres' } },
      '../db/jsonStore': {},
      '../math-app/db/database': { getPool: () => pool },
      './workers-ai': { fail: (message, status, code) => { throw Object.assign(new Error(message), { status, code, expected: true }); } },
      './google-usage': gUsage,
    };
    vm.runInNewContext(fs.readFileSync(path.join(root, 'shared/google-ai.js'), 'utf8'), {
      module: mod, exports: mod.exports, require: name => stand[name],
      process: { env: gEnv }, Date, Promise, console, AbortSignal, AbortController, fetch, setTimeout, clearTimeout, TextDecoder, Set, Map,
    });
    return mod.exports;
  };
  const gEnv = {
    GEMINI_API_KEY: 'gm-pg-1', GEMINI_API_KEY2: 'gm-pg-2', GEMINI_API_KEY3: 'gm-pg-2',
    GEMINI_API_KEY5: 'gm-pg-5', GEMINI_API_KEY10: 'gm-pg-10',
  };
  const g1 = loadGoogleAi(gEnv);
  assert.deepEqual([...g1.accounts().map(a => a.id)], ['1', '2', '5', '10'], 'discovers Google accounts dynamically in numeric order and deduplicates keys');
  await g1.ready();
  assert.equal(g1.activeAccount().id, '1');
  await g1.selectAccount('5');
  assert.equal(g1.activeAccount().id, '5');
  const g2 = loadGoogleAi(gEnv);
  await g2.ready();
  assert.equal(g2.activeAccount().id, '5', 'saved Google account choice survives restart in Postgres');
  await gUsage.record('gm-pg-1', 'gemini-3.8-flash', true);
  await gUsage.record('gm-pg-2', 'gemini-3.8-flash', false);
  const gToday = await g2.today();
  assert.deepEqual(Array.from(gToday.accounts, a => [a.id, a.models.find(m => m.id === 'flash38').left]), [['1', 0], ['2', 19], ['5', 20], ['10', 20]]);
  assert.equal(gToday.models.find(m => m.id === 'flash38').left, 59, 'combines remaining requests across all 4 keys');
  assert.equal(gToday.models.find(m => m.id === 'flash38').limit, 80);
  assert.equal((await db.query("SELECT relrowsecurity AS on FROM pg_class WHERE relname='aigoogleaccountusage'")).rows[0].on, true);
  assert.doesNotMatch(JSON.stringify((await db.query('SELECT AccountTag FROM AiGoogleAccountUsage')).rows), /gm-pg-/, 'raw Google API keys are hashed before storing');

  // Test ai-usage per-account tracking and RLS in Postgres.
  let use;
  const stand = {
    '../config': { db: { mode: 'postgres' } },
    '../db/jsonStore': {},
    '../math-app/db/database': { getPool: () => pool },
    './workers-ai': {
      onUse: fn => { use = fn; },
      configured: () => true,
      ready: async () => {},
      accounts: () => [{ id: '1', account: 'pg-acct-1', token: '', name: '' }, { id: '2', account: 'pg-acct-2', token: '', name: '' }],
      activeAccount: list => list[0],
      settings: () => ({ base: 'http://127.0.0.1:1' }),
    },
  };
  const mod = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'shared/ai-usage.js'), 'utf8'), { module: mod, exports: mod.exports, require: name => stand[name], Date, Promise, console, AbortSignal, fetch, Map });
  const answer = account => use({ account, model: '@cf/qwen/qwen3.8-27b', body: { messages: [] }, usage: { prompt_tokens: 1000, completion_tokens: 200 }, startedAt: Date.now() });
  assert.equal((await mod.exports.today()).used, 0);
  answer('pg-acct-1'); answer('pg-acct-1'); answer('pg-acct-2'); await wait(100);
  const mid = await mod.exports.today();
  assert.deepEqual(mid.accounts.map(a => [a.id, a.used, a.usedUp]), [['1', 198, false], ['2', 99, false]]);
  use({ account: 'pg-acct-1', refused: true }); await wait(50);
  assert.deepEqual((await mod.exports.today()).accounts.map(a => [a.id, a.usedUp]), [['1', true], ['2', false]], 'refusal on account 1 does not mark account 2');
  use({ account: 'pg-acct-1', model: 'flux', body: { prompt: 'a cat' }, startedAt: Date.now() + 10 }); await wait(50);
  const { used, usedUp } = await mod.exports.today();
  assert.deepEqual([used, usedUp], [256, false], 'a picture is counted, and shows the allowance is back');
  assert.equal((await db.query("SELECT relrowsecurity AS on FROM pg_class WHERE relname='aiaccountusagedays'")).rows[0].on, true);
});

test('OpenRouter combines allowance across 5 accounts, supports manual switching, persists across restarts and auto-fails over before Cloudflare', async t => {
  const orCalls = [];
  const orState = {
    'or-tok-1': { limit: 50, remaining: 29, status: 200 },
    'or-tok-2': { limit: 50, remaining: 50, status: 200 },
    'or-tok-3': { limit: 50, remaining: 0, status: 429, error: 'Rate limit exceeded: free-models-per-day' },
    'or-tok-4': { limit: 50, remaining: 40, status: 200 },
    'or-tok-5': { limit: 50, remaining: 50, status: 200 },
  };
  const openrouterServer = http.createServer((req, res) => {
    let body = '';
    req.on('data', part => { body += part; });
    req.on('end', () => {
      const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      const slot = orState[token];
      if (req.url.endsWith('/key')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ data: slot ? { free_model_daily_requests: { limit: slot.limit, remaining: slot.remaining, used: slot.limit - slot.remaining } } : {} }));
      }
      const parsed = JSON.parse(body || '{}');
      orCalls.push({ token, model: parsed.model });
      if (!slot || slot.status !== 200) {
        res.writeHead(slot?.status || 401, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: { code: slot?.status || 401, message: slot?.error || 'bad key' } }));
      }
      slot.remaining = Math.max(0, slot.remaining - 1);
      const isPassage = /輸出格式：\{"title"/.test(parsed.messages?.[1]?.content || '');
      const content = isPassage ? JSON.stringify({ title: '愛護環境', text: '今天我們一起清理沙灘。\n大家把膠樽放進回收箱，沙灘變得十分整潔。' }) : `由 ${token} 回答。`;
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: 'stop' }] })}\n\n`);
      return res.end('data: [DONE]\n\n');
    });
  });
  await new Promise(resolve => openrouterServer.listen(0, '127.0.0.1', resolve));
  t.after(() => { openrouterServer.closeAllConnections(); openrouterServer.close(); });

  const plan = { used: null, graph: [] };
  const extra = {
    OPENROUTER_BASE_URL: `http://127.0.0.1:${openrouterServer.address().port}`,
    OPENROUTER_API_KEY: 'or-tok-1',
    OPENROUTER_API_KEY2: 'or-tok-2',
    OPENROUTER_API_KEY3: 'or-tok-3',
    OPENROUTER_API_KEY4: 'or-tok-4',
    OPENROUTER_API_KEY5: 'or-tok-5',
  };
  const app = await start(t, plan, extra);

  const initial = (await app.usage()).openrouter;
  assert.equal(initial.activeAccount, '1');
  assert.deepEqual([initial.limit, initial.left, initial.used, initial.total.count], [250, 169, 81, 5]);
  assert.deepEqual(initial.accounts.map(a => [a.id, a.active, a.left, a.usedUp]), [
    ['1', true, 29, false], ['2', false, 50, false], ['3', false, 0, true], ['4', false, 40, false], ['5', false, 50, false],
  ]);
  assert.doesNotMatch(JSON.stringify(initial), /or-tok-/, 'raw OpenRouter API keys never reach the browser');

  // Permissions & validation on both modules.
  assert.equal((await app.switchOpenRouter('2', '')).status, 401);
  assert.equal((await app.switchOpenRouter('2', app.S)).status, 403);
  assert.equal((await app.hwSwitchOpenRouter('2', app.S)).status, 403);
  assert.deepEqual([(await app.switchOpenRouter('9')).status, (await app.switchOpenRouter('9')).code], [400, 'AI_ACCOUNT']);
  assert.deepEqual([(await app.hwSwitchOpenRouter('9')).status, (await app.hwSwitchOpenRouter('9')).code], [400, 'AI_ACCOUNT']);

  // Chat on account 1, then manually switch to account 4 from AI chat.
  await app.say();
  assert.equal(orCalls.at(-1).token, 'or-tok-1');
  assert.equal(plan.calls.length, 0);

  const switched = await app.switchOpenRouter('4');
  assert.deepEqual([switched.status, switched.account, switched.openrouter.activeAccount, switched.openrouter.left], [200, '4', '4', 168]);
  assert.equal((await app.hwUsage()).openrouter.activeAccount, '4', 'Online Homework mirrors the OpenRouter switch');

  // Both AI chat and Online Homework now use account 4.
  await app.say();
  assert.equal(orCalls.at(-1).token, 'or-tok-4');
  const passage = await app.homeworkPassage();
  assert.equal(passage.result.title, '愛護環境');
  assert.equal(orCalls.at(-1).token, 'or-tok-4');

  // Switch from Online Homework to account 5, restart with ai-chat closed, and verify persistence.
  const hwSwitched = await app.hwSwitchOpenRouter('5');
  assert.deepEqual([hwSwitched.status, hwSwitched.account, hwSwitched.openrouter.activeAccount], [200, '5', '5']);
  app.stop();
  await wait(150);
  const restarted = await app.restart({ HIDDEN_MODULES: 'ai-chat' });
  assert.equal((await restarted.hwUsage()).openrouter.activeAccount, '5', 'saved OpenRouter choice survives restart with ai-chat closed');
  const passageAfter = await restarted.homeworkPassage();
  assert.equal(passageAfter.result.title, '愛護環境');
  assert.equal(orCalls.at(-1).token, 'or-tok-5');
  restarted.stop();
  await wait(150);

  // Automatic failover across OpenRouter accounts (5 -> 1 -> 2), then Cloudflare only once all 5 are exhausted.
  const fresh = await app.restart();
  orState['or-tok-5'] = { limit: 50, remaining: 0, status: 429, error: 'Rate limit exceeded: free-models-per-day' };
  orState['or-tok-1'] = { limit: 50, remaining: 0, status: 402, error: 'Insufficient credits' };
  const beforeLen = orCalls.length;
  const reply1 = await fresh.say();
  assert.match(reply1, /or-tok-2/, 'fails over from 5 (429) and 1 (402) to account 2');
  assert.deepEqual(orCalls.slice(beforeLen).map(c => c.token), ['or-tok-5', 'or-tok-1', 'or-tok-2']);
  assert.equal(plan.calls.length, 0, 'Cloudflare is not used while an OpenRouter account can still answer');
  assert.equal((await fresh.usage()).openrouter.activeAccount, '2', 'failover switch is persisted');

  // Exhaust remaining OpenRouter accounts -> falls back to Cloudflare.
  orState['or-tok-2'] = { limit: 50, remaining: 0, status: 429, error: 'Rate limit exceeded: free-models-per-day' };
  orState['or-tok-4'] = { limit: 50, remaining: 0, status: 429, error: 'Rate limit exceeded: free-models-per-day' };
  const replyCloud = await fresh.say('glm');
  assert.match(replyCloud, /你好。/, 'falls back to Cloudflare once every OpenRouter account is exhausted');
  assert.equal(plan.calls.length, 1);
});

test('Google AI combines allowance across 4 keys, supports manual switching, persists across restarts and auto-fails over on quota/key errors', async t => {
  const gCalls = [];
  const gState = {
    'g-tok-1': { status: 200 },
    'g-tok-2': { status: 200 },
    'g-tok-3': { status: 200 },
    'g-tok-4': { status: 200 },
  };
  const googleServer = http.createServer((req, res) => {
    let body = '';
    req.on('data', part => { body += part; });
    req.on('end', () => {
      const token = String(req.headers['x-goog-api-key'] || '');
      const model = /models\/([^:]+):/.exec(req.url)?.[1] || '';
      const slot = gState[token];
      const parsed = JSON.parse(body || '{}');
      gCalls.push({ token, model });
      if (!slot || slot.status !== 200) {
        res.writeHead(slot?.status || 401, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: slot?.error || { message: 'API key not valid' } }));
      }
      const prompt = JSON.stringify(parsed.contents || []);
      const isPassage = /輸出格式/.test(prompt);
      const text = isPassage ? JSON.stringify({ title: '愛護環境', text: '今天我們一起清理沙灘。\n大家把膠樽放進回收箱，沙灘變得十分整潔。' }) : `由 ${token} 回答。`;
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      return res.end(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20 } })}\r\n\r\n`);
    });
  });
  await new Promise(resolve => googleServer.listen(0, '127.0.0.1', resolve));
  t.after(() => { googleServer.closeAllConnections(); googleServer.close(); });

  const plan = { used: null, graph: [] };
  const extra = {
    GOOGLE_AI: 'on',
    GEMINI_BASE_URL: `http://127.0.0.1:${googleServer.address().port}`,
    GEMINI_API_KEY: 'g-tok-1',
    GEMINI_API_KEY2: 'g-tok-2',
    GEMINI_API_KEY3: 'g-tok-3',
    GEMINI_API_KEY4: 'g-tok-4',
  };
  const app = await start(t, plan, extra);

  const initial = (await app.usage()).google;
  assert.equal(initial.activeAccount, '1');
  assert.equal(initial.total.count, 4);
  assert.deepEqual(initial.models.map(m => [m.id, m.limit, m.left]), [
    ['gemma31', 57600, 57600],
    ['gemini', 80, 80],
    ['flash38', 80, 80],
    ['flashLite', null, null],
  ]);
  assert.equal(initial.left, 57760);
  assert.doesNotMatch(JSON.stringify(initial), /g-tok-/, 'raw Google API keys never reach the browser');

  // Permissions & validation on both modules.
  assert.equal((await app.switchGoogle('2', '')).status, 401);
  assert.equal((await app.switchGoogle('2', app.S)).status, 403);
  assert.equal((await app.hwSwitchGoogle('2', app.S)).status, 403);
  assert.deepEqual([(await app.switchGoogle('9')).status, (await app.switchGoogle('9')).code], [400, 'AI_ACCOUNT']);
  assert.deepEqual([(await app.hwSwitchGoogle('9')).status, (await app.hwSwitchGoogle('9')).code], [400, 'AI_ACCOUNT']);

  // Chat on account 1 using flash38, then manually switch to account 3 from AI chat.
  await app.say('flash38');
  assert.equal(gCalls.at(-1).token, 'g-tok-1');
  assert.equal((await app.usage()).google.models.find(m => m.id === 'flash38').left, 79);

  const switched = await app.switchGoogle('3');
  assert.deepEqual([switched.status, switched.account, switched.google.activeAccount], [200, '3', '3']);
  assert.equal((await app.hwUsage()).google.activeAccount, '3', 'Online Homework mirrors the Google switch');

  // Both AI chat and Online Homework now use account 3.
  await app.say('flash38');
  assert.equal(gCalls.at(-1).token, 'g-tok-3');
  const passage = await app.homeworkPassage('gemma31');
  assert.equal(passage.result.title, '愛護環境');
  assert.equal(gCalls.at(-1).token, 'g-tok-3');

  // Switch from Online Homework to account 4, restart with ai-chat closed, and verify persistence.
  const hwSwitched = await app.hwSwitchGoogle('4');
  assert.deepEqual([hwSwitched.status, hwSwitched.account, hwSwitched.google.activeAccount], [200, '4', '4']);
  app.stop();
  await wait(150);
  const restarted = await app.restart({ HIDDEN_MODULES: 'ai-chat' });
  assert.equal((await restarted.hwUsage()).google.activeAccount, '4', 'saved Google choice survives restart with ai-chat closed');
  const passageAfter = await restarted.homeworkPassage('gemma31');
  assert.equal(passageAfter.result.title, '愛護環境');
  assert.equal(gCalls.at(-1).token, 'g-tok-4');
  restarted.stop();
  await wait(150);

  // Automatic failover across Google accounts (4 -> 1 -> 2) on daily 429 and bad key 403.
  const fresh = await app.restart();
  gState['g-tok-4'] = { status: 429, error: { message: 'Quota exceeded', details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }] } };
  gState['g-tok-1'] = { status: 403, error: { message: 'API key expired' } };
  const beforeLen = gCalls.length;
  const reply1 = await fresh.say('flash38');
  assert.match(reply1, /g-tok-2/, 'fails over from 4 (daily 429) and 1 (403 key error) to account 2');
  assert.deepEqual(gCalls.slice(beforeLen).map(c => c.token), ['g-tok-4', 'g-tok-1', 'g-tok-2']);
  const afterFail = (await fresh.usage()).google;
  assert.equal(afterFail.activeAccount, '2', 'failover switch is persisted');
  assert.equal(afterFail.accounts.find(a => a.id === '4').models.find(m => m.id === 'flash38').left, 0, 'account 4 flash38 marked exhausted');
  assert.equal(afterFail.accounts.find(a => a.id === '2').models.find(m => m.id === 'flash38').left, 19);

  // Region block is IP-level and does NOT waste retries across remaining accounts.
  gState['g-tok-2'] = { status: 400, error: { message: 'User location is not supported for the API use.' } };
  const beforeRegion = gCalls.length;
  const regionReply = await fresh.say('flash38');
  assert.match(regionReply, /GEMINI_REGION/);
  assert.deepEqual(gCalls.slice(beforeRegion).map(c => c.token), ['g-tok-2']);
});
