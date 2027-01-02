// Moving people from the retired address to app.<domain>, against the real
// server. BUIO_LOADING_ENGINE=webkit uses Safari's engine.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import bcrypt from 'bcryptjs';
import { chromium, devices, webkit } from 'playwright';

const root = path.resolve(import.meta.dirname, '..'), useWebkit = process.env.BUIO_LOADING_ENGINE === 'webkit';
const fixture = path.join(await mkdtemp(path.join(os.tmpdir(), 'buio-move-')), 'db.json');
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const passwordhash = bcrypt.hashSync('fixture', 4);
await writeFile(fixture, JSON.stringify({ studentStats: [], questionLogs: [], _logId: 0, homeworkRecords: [], _homeworkRecordId: 0, _homeworkMonitorId: 1,
  homeworkMonitors: [{ id: 1, academicYear: '2025-26', className: 'P5', subject: 'science', studentId: 'MOVE1', createdBy: 'T1' }],
  users: [['MOVE1', 'student', 1], ['MOVE2', 'student', 2], ['T1', 'teacher', 0]].map(([studentid, role, classno]) => ({ studentid, name: '搬遷 ' + studentid, classname: 'P5', classno, role, language: 'zh-HK', passwordhash })) }));
const free = net.createServer().listen(0, '127.0.0.1'); await once(free, 'listening');
const port = free.address().port; await new Promise(resolve => free.close(resolve));
const server = spawn(process.execPath, ['server.js'], { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, NODE_ENV: 'development', PORT: String(port), BUIO_JSON_DB_FILE: fixture, MOCK_AUTH: '0', SUPABASE_DB_URL: '', DATABASE_URL: '', SITE_DOMAIN: 'buio.test', MOVE_FROM_HOSTS: 'old.example.test' } });
let logs = ''; server.stdout.on('data', d => { logs += d; }); server.stderr.on('data', d => { logs += d; });
const OLD = 'http://old.example.test', APP = 'http://app.buio.test', APP2 = 'http://app2.buio.test';
const blocked = new Set(); let uploaded = 0;
const proxy = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://' + req.headers.host);
  if (blocked.has(url.hostname)) { res.destroy(); return; }
  if (!/\.test$/.test(url.hostname)) { res.writeHead(502).end(); return; }
  if (url.pathname === '/api/auth/handoff') uploaded += Number(req.headers['content-length']) || 0;
  const upstream = http.request({ host: '127.0.0.1', port, method: req.method, path: url.pathname + url.search, headers: { ...req.headers, host: url.host } }, reply => {
    const headers = {}; for (let i = 0; i < reply.rawHeaders.length; i += 2) (headers[reply.rawHeaders[i]] ||= []).push(reply.rawHeaders[i + 1]);
    res.writeHead(reply.statusCode, headers); reply.pipe(res);
  });
  upstream.on('error', () => res.destroy()); req.pipe(upstream);
});
proxy.on('connect', (req, socket) => { const up = net.connect(port, '127.0.0.1', () => { socket.write('HTTP/1.1 200 OK\r\n\r\n'); socket.pipe(up).pipe(socket); }); up.on('error', () => socket.destroy()); socket.on('error', () => up.destroy()); });
proxy.listen(0, '127.0.0.1'); await once(proxy, 'listening');

let passed = 0, browser; const pass = name => { passed++; console.log('PASS', name); };
const until = async (check, label, ms = 25000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise(r => setTimeout(r, 100))) { const value = await Promise.resolve(check()).catch(() => false); if (value) return value; } throw Error('Timed out waiting for ' + label); };
const person = async (id, origin = OLD) => {
  const ctx = await browser.newContext(devices['iPad (gen 7) landscape']);
  await ctx.addInitScript(() => { crypto.randomUUID ||= () => '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16)); });
  if (id) assert.equal((await ctx.request.post(origin + '/api/auth/login', { data: { studentId: id, password: 'fixture' } })).status(), 200);
  return { ctx, page: await ctx.newPage() };
};
const who = async (ctx, origin) => { const r = await ctx.request.get(origin + '/api/auth/me'); return r.ok() ? (await r.json()).student.id : null; };
const arrived = (page, host = 'app.buio.test') => until(() => new URL(page.url()).hostname === host && !/^\/(move|arrive)/.test(new URL(page.url()).pathname), 'arrival at ' + host);
// Old-address storage is prepared from a page there that is never redirected.
const seed = async (page, fn, arg) => { await page.goto(OLD + '/health/live'); return page.evaluate(fn, arg); };
const rows = (page, name, store) => page.evaluate(([name, store]) => new Promise(resolve => { const open = indexedDB.open(name, 1); open.onsuccess = () => { const db = open.result; if (!db.objectStoreNames.contains(store)) { db.close(); resolve([]); return; } const q = db.transaction(store).objectStore(store).getAll(); q.onsuccess = () => { resolve(q.result); db.close(); }; }; open.onerror = () => resolve(null); }), [name, store]);

try {
  await until(() => fetch(`http://127.0.0.1:${port}/health/live`).then(r => r.ok), 'server', 40000);
  browser = await (useWebkit ? webkit : chromium).launch({ ...(useWebkit ? {} : { channel: 'chrome' }), proxy: { server: `http://127.0.0.1:${proxy.address().port}`, bypass: '<-loopback>' } });

  {
    const { ctx, page } = await person('MOVE1');
    const homework = { academicYear: '2025-26', className: 'P5', subject: 'science', date: today, homeworks: [{ id: 'h1', title: '舊網址未送出的功課', statuses: ['MOVE1', 'MOVE2'].map(studentId => ({ studentId, status: 'complete' })) }] };
    await seed(page, async ({ homework, today }) => {
      localStorage.setItem('large-progress', '港'.repeat(400000));
      localStorage.setItem('tower-profile-fixture', '{"unlocked":["starport","moon"]}'); localStorage.setItem('buio:network:v1:x', '{}'); localStorage.setItem('assessmentData', 'teacher');
      const put = (name, store, keyPath, row) => new Promise((resolve, reject) => { const open = indexedDB.open(name, 1); open.onupgradeneeded = () => open.result.createObjectStore(store, { keyPath }); open.onerror = () => reject(open.error);
        open.onsuccess = () => { const tx = open.result.transaction(store, 'readwrite'); tx.objectStore(store).put(row); tx.oncomplete = () => { open.result.close(); resolve(); }; }; });
      await put('buio-pending-writes', 'writes', 'id', { id: 'MOVE1:key-1', accountId: 'MOVE1', url: '/api/homework/records', method: 'POST', resource: '/api/homework/records:2025-26:P5:science:' + today,
        headers: { 'content-type': 'application/json', 'idempotency-key': 'key-1-fixture-move' }, body: { type: 'text', value: JSON.stringify(homework) }, createdAt: Date.now() - 60000, followUp: null });
      await put('buio-pet-coin-pusher', 'studentSessions', 'studentId', { version: 1, studentId: 'MOVE1', updatedAt: 1, model: { coins: [{ x: 1.5 }] }, plays: [{ playId: 'p', remaining: 2 }], payoutSequence: 0, pendingPayouts: [] });
      await put('buio-pet-coin-pusher', 'studentSessions', 'studentId', { studentId: 'MOVE2', plays: [] });
    }, { homework, today });
    await page.goto(OLD + '/homework/?subject=science#list').catch(() => {});
    await arrived(page);
    const url = new URL(page.url());
    assert.equal(url.pathname + url.search + url.hash, '/homework/?subject=science#list');
    assert.equal(await who(ctx, APP), 'MOVE1'); assert.equal(await who(ctx, APP2), 'MOVE1');
    pass('someone signed in at the old address lands on the same page of the new one, already signed in');
    const local = await page.evaluate(() => ({ tower: localStorage.getItem('tower-profile-fixture'), report: localStorage.getItem('buio:network:v1:x'), teacher: localStorage.getItem('assessmentData') }));
    assert.deepEqual(local, { tower: '{"unlocked":["starport","moon"]}', report: null, teacher: null });
    assert.equal((await rows(page, 'buio-pet-coin-pusher', 'studentSessions'))[0].plays[0].remaining, 2);
    pass('progress kept only on the device comes along');
    assert.equal(await page.evaluate(() => localStorage.getItem('large-progress') === '港'.repeat(400000)), true);
    assert.equal((await rows(page, 'buio-pet-coin-pusher', 'studentSessions')).length, 1);
    pass('over one MiB of UTF-8 data survives batching, excluding other students’ records');
    const record = await until(async () => (await (await ctx.request.get(APP + '/api/homework/records?' + new URLSearchParams({ academicYear: '2025-26', className: 'P5', subject: 'science', date: today }))).json()).record, 'homework');
    assert.equal(record.homeworks[0].title, '舊網址未送出的功課');
    await until(async () => (await rows(page, 'buio-pending-writes', 'writes')).length === 0, 'empty queue');
    pass('homework still waiting at the old address is sent');

    // A later visit must not bring finished work or old progress back.
    await page.evaluate(() => localStorage.setItem('tower-profile-fixture', 'newer'));
    assert.ok(uploaded > 1000000); uploaded = 0;
    await page.goto(OLD + '/pet').catch(() => {}); await arrived(page);
    assert.ok(uploaded < 1000, 'confirmed progress is not uploaded again: ' + uploaded);
    assert.equal(await page.evaluate(() => localStorage.getItem('tower-profile-fixture')), 'newer');
    await page.evaluate(() => localStorage.removeItem('tower-profile-fixture'));
    await seed(page, () => localStorage.setItem('buio:moved', String(Date.now() - 3600000)));
    await page.goto(OLD + '/').catch(() => {}); await arrived(page);
    assert.equal(await page.evaluate(() => localStorage.getItem('tower-profile-fixture')), null);
    pass('later visits sign in again but never overwrite or restore old data');
    await ctx.close();
  }
  {
    const { ctx, page } = await person('MOVE1');
    await seed(page, () => localStorage.setItem('retry-fixture', '作'.repeat(300000)));
    let claims = 0;
    await page.route('**/api/auth/handoff/claim', route => ++claims === 2 ? route.abort() : route.continue());
    await page.goto(OLD + '/').catch(() => {});
    await page.locator('#message').filter({ hasText: '部分進度未能轉移' }).waitFor({ timeout: 12000 });
    assert.equal(await page.evaluate(() => localStorage.getItem('buio:moved:MOVE1')), null);
    assert.equal(await page.evaluate(() => localStorage.getItem('retry-fixture')), null);
    await page.unroute('**/api/auth/handoff/claim');
    await page.goto(OLD + '/').catch(() => {}); await arrived(page);
    assert.equal(await page.evaluate(() => localStorage.getItem('retry-fixture')?.length), 300000);
    assert.ok(await page.evaluate(() => localStorage.getItem('buio:moved:MOVE1')));
    pass('lost part does not confirm a partial restore; returning to the original URL retries successfully');
    await ctx.close();
  }
  {
    const { ctx } = await person('MOVE1');
    const give = async (data = {}) => (await (await ctx.request.post(OLD + '/api/auth/handoff', { data: { data } })).json()).ticket;
    const claim = (ticket, context = ctx, origin = APP) => context.request.post(origin + '/api/auth/handoff/claim', { data: { ticket } });
    const other = await person(null), ticket = await give();
    assert.equal((await claim(ticket, other.ctx, OLD)).status(), 410); // the old address cannot redeem
    assert.equal((await claim(ticket, other.ctx)).status(), 200);
    assert.equal((await claim(ticket, other.ctx)).status(), 410);
    for (const bad of ['', 'x', null, { a: 1 }]) assert.equal((await claim(bad)).status(), 410);
    const plain = await fetch(`http://127.0.0.1:${port}/api/auth/handoff`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(plain.status, 404);
    pass('a ticket works once, only at the new address, and unrelated hostnames cannot make one');
    const signedIn = await person('MOVE2', APP);
    const mismatch = await (await claim(await give({ local: { private: 'MOVE1' } }), signedIn.ctx)).json();
    assert.equal(mismatch.studentId, 'MOVE2'); assert.equal(mismatch.data, null);
    assert.equal(await who(signedIn.ctx, APP), 'MOVE2');
    pass('a different account already signed in at the new address is left alone');
    const anonymous = await person(null);
    const anonTicket = (await (await anonymous.ctx.request.post(OLD + '/api/auth/handoff', { data: { data: { local: { private: 'anonymous' } } } })).json()).ticket;
    assert.equal((await (await claim(anonTicket, signedIn.ctx)).json()).data, null);
    await anonymous.ctx.close();
    pass('no anonymous data is restored into a signed-in account');
    const quiz = await (await ctx.request.get(OLD + '/api/quiz/questions?count=2')).json();
    assert.ok(quiz.quizId);
    const moved = await (await claim(await give(), other.ctx)).json();
    assert.equal(moved.currentQuiz, undefined);
    const submit = () => other.ctx.request.post(APP + '/api/quiz/submit', { headers: { 'Idempotency-Key': quiz.quizId },
      data: { answers: quiz.questions.map(q => ({ index: q.index, userAnswer: 1, timeTaken: 1 })) } });
    const first = await submit();
    assert.equal(first.status(), 200);
    assert.deepEqual(await (await submit()).json(), await first.json());
    pass('an unfinished quiz can be submitted on the new host and replay returns the same receipt');
    const teacher = await person('T1'); const t = await person(null);
    const taken = (await (await teacher.ctx.request.post(OLD + '/api/auth/handoff', { data: {} })).json()).ticket; await claim(taken, t.ctx);
    assert.equal((await (await t.ctx.request.get(APP + '/api/auth/admin-status')).json()).unlocked, false);
    pass('a teacher moves signed in with Admin still locked');
    for (const c of [ctx, other.ctx, signedIn.ctx, teacher.ctx, t.ctx]) await c.close();
  }
  {
    const { ctx, page } = await person(null);
    await page.goto(OLD + '/').catch(() => {}); await arrived(page); await page.locator('#loginForm').waitFor();
    pass('someone not signed in reaches the login page of the new address');
    for (const to of ['https://evil.test/x', '//evil.test/x', '/\\evil.test', 'javascript:alert(1)', '/move?to=/move']) {
      await page.goto(OLD + '/move?to=' + encodeURIComponent(to)).catch(() => {}); await arrived(page);
      assert.equal(new URL(page.url()).hostname, 'app.buio.test');
    }
    pass('the destination can only be a page of this site');
    await ctx.close();
  }
  {
    const { ctx, page } = await person('MOVE1');
    blocked.add('app.buio.test');
    await page.goto(OLD + '/homework/').catch(() => {}); await arrived(page, 'app2.buio.test');
    pass('when the main new address is blocked the second one is used');
    blocked.add('app2.buio.test');
    await page.goto(OLD + '/homework/').catch(() => {}); await arrived(page, 'old.example.test');
    await page.waitForSelector('#submitRecord');
    await page.goto(OLD + '/'); assert.equal(new URL(page.url()).hostname, 'old.example.test'); await page.locator('.app-shell').waitFor();
    pass('where the new address is blocked entirely, the old one keeps working, signed in');
    await ctx.close(); blocked.clear();
  }
  const ask = (url, headers) => fetch(`http://127.0.0.1:${port}${url}`, { redirect: 'manual', headers }).then(r => r.status);
  const raw = (url, headers = {}) => new Promise((resolve, reject) => http.get({ host: '127.0.0.1', port, path: url, headers: { host: 'old.example.test', accept: 'text/html', ...headers } }, r => { r.resume(); resolve(r.statusCode); }).on('error', reject));
  assert.equal(await raw('/'), 302); assert.equal(await raw('/', { 'user-agent': 'Mozilla BuiOApp/0.2.0' }), 200);
  assert.equal(await raw('/health/live'), 200); assert.equal(await raw('/api/auth/me'), 401); assert.equal(await raw('/shared/loading.js'), 200);
  assert.equal(await raw('/', { 'sec-fetch-dest': 'empty' }), 200); assert.equal(await raw('/', { accept: '*/*' }), 200);
  assert.equal(await ask('/', { accept: 'text/html' }), 200);
  pass('the mobile app, background requests, health checks and other hostnames are not redirected');
  console.log(JSON.stringify({ engine: useWebkit ? 'webkit' : 'chromium', passed }));
} catch (error) {
  console.error(error); console.error(logs.split('\n').filter(l => /rror/.test(l)).slice(-5).join('\n')); process.exitCode = 1;
} finally { await browser?.close(); proxy.closeAllConnections(); proxy.close(); server.kill(); }
