// End-to-end check of the app./app2. backup connection against the real server.
// A forward proxy plays both network paths and can freeze either one: frozen
// requests are accepted and never answered, as with a dead reused connection.
// BUIO_LOADING_ENGINE=webkit runs the same cases in Safari's engine.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import bcrypt from 'bcryptjs';
import { chromium, devices, webkit } from 'playwright';

const root = path.resolve(import.meta.dirname, '..');
const useWebkit = process.env.BUIO_LOADING_ENGINE === 'webkit';
const output = path.join(root, 'tmp', useWebkit ? 'backup-route-qa-webkit' : 'backup-route-qa');
await mkdir(output, { recursive: true });
const fixture = path.join(await mkdtemp(path.join(os.tmpdir(), 'buio-route-')), 'db.json');
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const scope = subject => ({ academicYear: '2025-26', className: 'P5', subject, date: today });
await writeFile(fixture, JSON.stringify({ studentStats: [], questionLogs: [], _logId: 0, homeworkRecords: [], _homeworkRecordId: 0, _homeworkMonitorId: 2,
  homeworkMonitors: ['science', 'music'].map((subject, index) => ({ id: index + 1, academicYear: '2025-26', className: 'P5', subject, studentId: 'MONITOR', createdBy: 'ROUTE1' })), users: [
  { studentid: 'MONITOR', name: '科長', classname: 'P5', classno: 1, role: 'student', language: 'zh-HK', passwordhash: bcrypt.hashSync('fixture', 4) },
  { studentid: 'ROUTE1', name: '後備測試', classname: '5A', role: 'student', language: 'zh-HK', passwordhash: bcrypt.hashSync('fixture', 4) },
] }));
const free = net.createServer().listen(0, '127.0.0.1'); await once(free, 'listening');
const port = free.address().port; await new Promise(resolve => free.close(resolve));
const server = spawn(process.execPath, ['server.js'], { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, NODE_ENV: 'development', PORT: String(port), BUIO_JSON_DB_FILE: fixture, MOCK_AUTH: '0', SUPABASE_DB_URL: '', DATABASE_URL: '', SITE_DOMAIN: 'buio.test' } });
let dropReply = null; // a path whose reply is lost after the server has handled it
let logs = ''; server.stdout.on('data', d => { logs += d; }); server.stderr.on('data', d => { logs += d; });

const APP = 'http://app.buio.test', APP2 = 'http://app2.buio.test';
const frozen = { 'app.buio.test': () => false, 'app2.buio.test': () => false };
const seen = [];
let delay = () => 0, handoffs = 0; // added wait per request, and handoff parts sent
const reset = () => { delay = () => 0; handoffs = 0; for (const host of Object.keys(frozen)) frozen[host] = () => false; };
const proxy = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://' + req.headers.host);
  if (url.pathname === '/api/auth/handoff' && req.method === 'POST') handoffs++;
  const wait = delay(url.pathname); if (wait) await new Promise(resolve => setTimeout(resolve, wait));
  const held = frozen[url.hostname]?.(url.pathname, req.method) || false;
  seen.push({ host: url.hostname, path: url.pathname, method: req.method, held, at: Date.now() });
  if (held) { req.resume(); return; }
  if (!frozen[url.hostname]) { res.writeHead(502).end(); return; }
  const upstream = http.request({ host: '127.0.0.1', port, method: req.method, path: url.pathname + url.search, headers: { ...req.headers, host: url.host } },
    reply => { if (url.hostname === 'app.buio.test' && dropReply === req.method + ' ' + url.pathname) { reply.resume(); return; } res.writeHead(reply.statusCode, reply.rawHeaders.reduce((all, v, i, raw) => { if (i % 2 === 0) (all[v] ||= []).push(raw[i + 1]); return all; }, {})); reply.pipe(res); });
  upstream.on('error', () => res.destroy()); req.pipe(upstream);
});
proxy.on('connect', (req, socket) => {
  const upstream = net.connect(port, '127.0.0.1', () => { socket.write('HTTP/1.1 200 OK\r\n\r\n'); socket.pipe(upstream).pipe(socket); });
  upstream.on('error', () => socket.destroy()); socket.on('error', () => upstream.destroy());
});
proxy.listen(0, '127.0.0.1'); await once(proxy, 'listening');

let passed = 0, browser;
const pass = name => { passed++; console.log('PASS', name); };
const until = async (check, label, ms = 20000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise(r => setTimeout(r, 100))) { const value = await check(); if (value) return value; }
  throw Error('Timed out waiting for ' + label);
};
const count = (host, path, method = 'GET') => seen.filter(r => r.host === host && r.path === path && r.method === method).length;

try {
  await until(() => fetch(`http://127.0.0.1:${port}/health/live`).then(r => r.ok, () => false), 'server', 40000);
  browser = await (useWebkit ? webkit : chromium).launch({ headless: true, ...(useWebkit ? {} : { channel: 'chrome' }),
    proxy: { server: `http://127.0.0.1:${proxy.address().port}`, bypass: '<-loopback>' } });
  const context = await browser.newContext(devices['iPad (gen 7) landscape']);

  // --- one login for both hostnames
  const signIn = (origin, ctx = context) => ctx.request.post(origin + '/api/auth/login', { data: { studentId: 'ROUTE1', password: 'fixture' } });
  assert.equal((await signIn(APP)).status(), 200);
  const session = (await context.cookies(APP)).find(c => c.name === 'buio_session');
  assert.equal(session.domain, '.buio.test'); assert.equal(session.httpOnly, true); if (!useWebkit) assert.equal(session.sameSite, 'Lax'); // WebKit on Windows does not report it
  assert.equal((await context.request.get(APP2 + '/api/auth/me')).status(), 200);
  assert.equal((await context.request.post(APP2 + '/api/auth/logout')).status(), 200);
  assert.equal((await context.request.get(APP + '/api/auth/me')).status(), 401);
  assert.equal((await context.cookies(APP)).length, 0);
  const plain = await fetch(`http://127.0.0.1:${port}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"studentId":"ROUTE1","password":"fixture"}' });
  const plainCookies = plain.headers.getSetCookie();
  assert.ok(plainCookies.some(c => c.startsWith('session='))); assert.ok(!plainCookies.some(c => /domain=|buio_session/i.test(c)));
  pass('one login and logout cover both hostnames, and other hostnames keep their own cookie');

  // --- a page in use loses its connection
  await signIn(APP);
  const page = await context.newPage(); const errors = [];
  // WebKit reports a live-room poll cancelled by leaving the page as a page error.
  page.on('pageerror', e => { if (!/\/socket\.io\/.*due to access control checks/.test(e.message)) errors.push(e.message); });
  await page.goto(APP + '/pet'); await page.waitForLoadState('load');
  await page.waitForFunction(() => window.BuiLoading && !document.querySelector('.boot-screen'), null, { timeout: 30000 });
  assert.ok((await page.evaluate(() => fetch('/api/auth/me').then(r => r.status))) === 200);
  assert.equal(seen.filter(r => r.host === 'app2.buio.test' && r.path === '/health/live').length, 0, 'a healthy page never contacts the backup');
  frozen['app.buio.test'] = () => true;
  const write = page.evaluate(() => fetch('/api/pet/no-such-write', { method: 'POST', body: '{}' }).then(r => r.status, e => e.name));
  const started = Date.now();
  const me = await page.evaluate(() => fetch('/api/auth/me').then(async r => ({ status: r.status, body: await r.json() })));
  const took = Date.now() - started;
  assert.equal(me.status, 200); assert.equal(me.body.student.id, 'ROUTE1');
  assert.ok(took < 10000, 'read recovered in ' + took + ' ms');
  assert.ok(count('app2.buio.test', '/api/auth/me') > 0);
  pass(`a stuck read continues on the backup with the same login (${(took / 1000).toFixed(1)} s), under the page's security policy`);
  assert.equal(count('app2.buio.test', '/api/pet/no-such-write', 'POST'), 0);
  assert.equal(await page.evaluate(() => fetch('/api/pet/no-such-write', { method: 'POST', body: '{}' }).then(r => r.status)), 404);
  assert.equal(count('app2.buio.test', '/api/pet/no-such-write', 'POST'), 1);
  pass('a write already sent is not repeated; the next one uses the backup');
  const notice = page.locator('[data-buio-route]');
  await notice.waitFor(); assert.match(await notice.textContent(), /已改用後備線路/);
  assert.equal(new URL(page.url()).hostname, 'app.buio.test', 'a page in use stays open');
  await page.screenshot({ path: path.join(output, 'backup-notice.png') });
  await until(() => /network-incident\].*"operation":"connect".*"probe":"(?:timeout|error)".*"backup":"ok"/.test(logs), 'incident through the backup');
  pass('the page in use stays open with a notice, and its report arrives through the backup');
  reset(); await page.waitForTimeout(5200);
  assert.equal((await page.evaluate(() => window.BuiNetwork.probeOrigin())).probe, 'ok');
  await notice.waitFor({ state: 'detached' });
  const before = count('app.buio.test', '/api/auth/me');
  await page.evaluate(() => fetch('/api/auth/me').then(r => r.status));
  assert.equal(count('app.buio.test', '/api/auth/me'), before + 1);
  pass('requests return to the normal connection once it answers');
  // Kept only on the device: the copy in use wins over an older one on the backup.
  const older = await context.newPage(); await older.goto(APP2 + '/health/live');
  await older.evaluate(() => { localStorage.setItem('lab-fixture', '{"stars":1,"updatedAt":1000}'); localStorage.setItem('later-fixture', '{"stars":9,"updatedAt":9000}'); }); await older.close();
  await page.evaluate(() => { localStorage.setItem('lab-fixture', '{"stars":3,"updatedAt":2000}'); localStorage.setItem('later-fixture', '{"stars":2,"updatedAt":2000}'); sessionStorage.setItem('room-fixture', 'held'); });
  frozen['app.buio.test'] = () => true;
  await page.evaluate(() => fetch('/api/auth/me').then(r => r.status));
  await notice.getByRole('button', { name: '重新開啟' }).click();
  await page.waitForURL(url => url.hostname === 'app2.buio.test' && !url.searchParams.has('_route'), { timeout: 30000 });
  await page.waitForFunction(() => window.BuiLoading && !document.querySelector('.boot-screen'), null, { timeout: 30000 });
  assert.deepEqual(await page.evaluate(() => [localStorage.getItem('lab-fixture'), localStorage.getItem('later-fixture'), sessionStorage.getItem('room-fixture')]),
    ['{"stars":3,"updatedAt":2000}', '{"stars":9,"updatedAt":9000}', 'held']);
  pass('reopening moves the same page to the backup, still signed in, with the newest progress from the device');
  assert.deepEqual(errors, []); await page.close(); void write.catch?.(() => {});

  // --- pages that never finish starting (each in a new browser profile, so no file is cached)
  const fresh = async () => { const ctx = await browser.newContext(devices['iPad (gen 7) landscape']); assert.equal((await signIn(APP2, ctx)).status(), 200); return { ctx, page: await ctx.newPage() }; };
  const onBackup = async (target, ready) => {
    // Polled: a superseded navigation is an error to waitForURL, and here it is the point.
    await until(() => new URL(target.url()).hostname === 'app2.buio.test', 'the backup hostname', 30000);
    await until(() => target.evaluate(ready).catch(() => false), 'the page on the backup', 30000);
  };
  const petReady = () => window.BuiLoading && !document.querySelector('.boot-screen'), hubReady = () => document.querySelector('.app-shell');
  for (const [route, ready] of [['/', hubReady], ['/pet', petReady]]) {
    reset(); frozen['app.buio.test'] = pathname => pathname !== route;
    const { ctx, page: stuck } = await fresh(); const from = Date.now();
    await stuck.goto(APP + route, { waitUntil: 'commit' });
    await onBackup(stuck, ready); await ctx.close();
    pass(`${route} with every file stuck moves to the backup by itself, signed in (${((Date.now() - from) / 1000).toFixed(1)} s)`);
  }
  {
    reset(); frozen['app.buio.test'] = pathname => pathname === '/health/live' || /\/assets\/main-/.test(pathname);
    const { ctx, page: half } = await fresh();
    await half.goto(APP + '/pet', { waitUntil: 'commit' }); await onBackup(half, petReady); await ctx.close();
    pass('the pet page moves when only its main program is stuck');
  }
  {
    reset(); frozen['app.buio.test'] = pathname => pathname.startsWith('/api/') || pathname === '/health/live';
    const { ctx, page: portal } = await fresh();
    await portal.goto(APP + '/', { waitUntil: 'commit' });
    await portal.waitForFunction(hubReady, null, { timeout: 20000 });
    assert.equal(await portal.locator('#loginForm').count(), 0);
    pass('a stuck sign-in check finishes on the backup instead of asking a signed-in student to log in');
    await ctx.close();
  }
  {
    reset(); const { ctx, page: portal } = await fresh();
    await portal.goto(APP + '/'); await portal.waitForFunction(hubReady);
    await portal.waitForTimeout(5200); // past the reuse window of the last probe
    frozen['app.buio.test'] = () => true;
    const from = Date.now();
    await portal.evaluate(() => window.BuiNetwork.goTo('/pet'));
    await onBackup(portal, petReady);
    assert.equal(new URL(portal.url()).pathname.replace(/\/$/, ''), '/pet');
    pass(`opening a module whose page never arrives continues on the backup (${((Date.now() - from) / 1000).toFixed(1)} s)`);
    await ctx.close();
  }

  for (const [subject, choice, lost] of [['science', '1', false], ['music', '2', true]]) {
    reset(); dropReply = null;
    const ctx = await browser.newContext({ ...devices['iPad (gen 7) landscape'] });
    // The plain-http fixture is not a secure context; the real site is.
    await ctx.addInitScript(() => { crypto.randomUUID ||= () => '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16)); });
    assert.equal((await ctx.request.post(APP + '/api/auth/login', { data: { studentId: 'MONITOR', password: 'fixture' } })).status(), 200);
    const form = await ctx.newPage(); await form.goto(APP + '/homework/'); await form.waitForSelector('#submitRecord');
    if (await form.locator('#studentAssignment').inputValue() !== choice) {
      await form.locator('#studentAssignment').selectOption(choice); await form.waitForTimeout(800);
    }
    await form.locator('.homework-name').first().fill('斷線測試 ' + subject);
    for (const input of await form.locator('.status-options input[value="complete"]').all()) await input.check();
    if (lost) { dropReply = 'POST /api/homework/records'; frozen['app.buio.test'] = pathname => pathname === '/health/live'; }
    else frozen['app.buio.test'] = () => true;
    const from = Date.now(); await form.locator('#submitRecord').click();
    await until(() => seen.some(r => r.host === 'app2.buio.test' && r.method === 'POST' && r.path === '/api/homework/records' && r.at >= from), 'the save on the backup');
    const saved = await until(async () => (await (await ctx.request.get(APP2 + '/api/homework/records?' + new URLSearchParams(scope(subject)))).json()).record, 'the saved record');
    assert.equal(saved.homeworks[0].title, '斷線測試 ' + subject);
    await form.waitForFunction(() => document.querySelector('#submitRecord') && !document.querySelector('#submitRecord').disabled, null, { timeout: 10000 });
    const took = Date.now() - from;
    assert.ok(took < 12000, 'saved in ' + took + ' ms');
    assert.equal(new URL(form.url()).hostname, 'app.buio.test'); assert.equal(await form.locator('#loginForm').count(), 0);
    assert.equal(await form.locator('.notice.error').count(), 0, await form.locator('.notice').allTextContents().then(t => t.join()));
    if (!lost) await form.screenshot({ path: path.join(output, 'homework-saved.png') });
    dropReply = null; await ctx.close();
    pass(lost ? 'homework the server already took, but whose reply was lost, is confirmed once and not duplicated' : `homework typed before the connection died is saved through the backup on the same page, without signing in (${(took / 1000).toFixed(1)} s)`);
  }
  {
    reset(); const { ctx, page: slowBackup } = await fresh();
    await slowBackup.goto(APP + '/pet'); await until(() => slowBackup.evaluate(petReady).catch(() => false), 'pet page');
    await slowBackup.waitForTimeout(5200);
    let first = true; frozen['app.buio.test'] = () => true;
    frozen['app2.buio.test'] = pathname => pathname === '/health/live' && first && !(first = false);
    const from = Date.now();
    assert.equal(await slowBackup.evaluate(() => fetch('/api/auth/me').then(r => r.status)), 200);
    const took = Date.now() - from; assert.ok(took < 13000, 'recovered in ' + took + ' ms'); await ctx.close();
    pass(`a lost first attempt on the backup is repeated soon (${(took / 1000).toFixed(1)} s)`);
  }

  // --- what is kept on the device never holds a student up on the way
  const carry = async ({ prepare, backup, slow, limit }) => {
    reset(); const { ctx, page: moving } = await fresh();
    await moving.goto(APP2 + '/health/live'); if (backup) await moving.evaluate(backup);
    await moving.goto(APP + '/health/live'); await moving.addScriptTag({ url: '/shared/loading.js' });
    await moving.evaluate(prepare); if (slow) delay = slow;
    const from = Date.now();
    await moving.evaluate(() => { setTimeout(() => window.BuiNetwork.openBackup(new URL('/health/live?done=1', location.origin))); });
    await until(() => { const url = new URL(moving.url()); return url.hostname === 'app2.buio.test' && url.pathname === '/health/live'; }, 'arrival without a tap', 20000);
    const took = Date.now() - from; delay = () => 0; assert.ok(took < limit, 'arrived in ' + took + ' ms');
    await moving.waitForLoadState('load');
    return { ctx, moving, took: (took / 1000).toFixed(1) + ' s', partial: await moving.evaluate(() => sessionStorage.getItem('buio:partial')) };
  };
  {
    const { ctx, moving, took, partial } = await carry({ limit: 4000, prepare: () => new Promise((resolve, reject) => {
      localStorage.setItem('progress', 'kept'); const open = indexedDB.open('buio-pending-writes', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('writes', { keyPath: 'id' }); open.onerror = () => reject(open.error);
      open.onsuccess = () => { const tx = open.result.transaction('writes', 'readwrite');
        tx.objectStore('writes').put({ id: 'ROUTE1:r', accountId: 'ROUTE1', url: '/api/chinese/upload', createdAt: Date.now(), body: { type: 'form', entries: [['audio', new Date(), 'a.webm']] } });
        tx.oncomplete = () => { open.result.close(); resolve(); }; tx.onerror = () => reject(tx.error); };
    }) });
    assert.equal(partial, '1'); assert.equal(await moving.evaluate(() => localStorage.getItem('progress')), 'kept');
    await moving.goto(APP2 + '/games'); const tip = moving.locator('[data-buio-partial]'); await tip.waitFor();
    await moving.screenshot({ path: path.join(output, 'partial-notice.png') });
    await tip.getByRole('button').click(); await moving.reload(); await moving.waitForFunction(() => window.BuiLoading);
    assert.equal(await tip.count(), 0); await ctx.close();
    pass(`a recording that cannot come along does not stop the move (${took}); a small note says so once`);
  }
  {
    const { ctx, moving, took, partial } = await carry({ limit: 9000, slow: pathname => pathname.startsWith('/api/auth/handoff') ? 500 : 0,
      prepare: () => { for (let i = 0; i < 10; i++) localStorage.setItem('big-' + i, 'x'.repeat(300000)); localStorage.setItem('small', 'first'); } });
    assert.equal(partial, null); assert.equal(await moving.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('big-')).length), 10);
    assert.equal(await moving.evaluate(() => localStorage.getItem('small')), 'first'); assert.ok(handoffs > 5); await ctx.close();
    pass(`3 MB of progress arrives whole over a slow connection (${took})`);
  }
  {
    const { ctx, took, partial } = await carry({ limit: 8000, slow: pathname => pathname.startsWith('/api/auth/handoff') ? 6000 : 0, prepare: () => localStorage.setItem('progress', '1') });
    assert.equal(partial, '1'); await ctx.close();
    pass(`a handoff that does not answer is given up on (${took})`);
  }
  {
    const { ctx, moving, partial } = await carry({ limit: 4000, backup: () => localStorage.setItem('filled', 'x'.repeat(5000000)),
      prepare: () => { localStorage.setItem('a-big', 'x'.repeat(400000)); localStorage.setItem('z-progress', 'kept'); sessionStorage.setItem('room', 'held'); } });
    assert.equal(partial, '1'); assert.deepEqual(await moving.evaluate(() => [localStorage.getItem('z-progress'), localStorage.getItem('a-big'), sessionStorage.getItem('room')]), ['kept', null, 'held']);
    await ctx.close(); pass('a value too large for the backup address does not cost the others');
  }

  // --- cases that must not move
  reset(); frozen['app.buio.test'] = pathname => pathname !== '/'; frozen['app2.buio.test'] = () => true;
  const { ctx: bothCtx, page: both } = await (async () => { const ctx = await browser.newContext(devices['iPad (gen 7) landscape']); return { ctx, page: await ctx.newPage() }; })(); await both.goto(APP + '/', { waitUntil: 'commit' });
  await both.locator('#buio-boot-message').filter({ hasText: '暫時未能連接 BuiO' }).waitFor({ timeout: 20000 });
  assert.equal(new URL(both.url()).hostname, 'app.buio.test'); await bothCtx.close();
  pass('with both connections stuck the page stays and shows the advice');
  reset(); const { ctx: bouncedCtx, page: bounced } = await fresh();
  frozen['app2.buio.test'] = pathname => pathname !== '/';
  await bounced.goto(APP2 + '/?_route=' + Date.now(), { waitUntil: 'commit' });
  await bounced.waitForTimeout(10500);
  assert.equal(new URL(bounced.url()).hostname, 'app2.buio.test');
  await bounced.locator('#hub-boot-retry').click();
  await bounced.waitForURL(url => url.hostname === 'app.buio.test', { timeout: 20000 });
  await bounced.locator('.app-shell').waitFor(); await bouncedCtx.close();
  pass('a page that just moved does not bounce back by itself, but its button can');
  reset(); frozen['app.buio.test'] = pathname => pathname === '/health/live' || /\/assets\/main-/.test(pathname);
  const { ctx: typingCtx, page: typing } = await fresh(); await typing.goto(APP + '/pet', { waitUntil: 'commit' });
  await typing.waitForFunction(() => window.BuiNetwork);
  await typing.evaluate(() => document.body.dispatchEvent(new Event('input', { bubbles: true })));
  await typing.locator('[data-buio-route]').waitFor({ timeout: 20000 });
  await typing.waitForTimeout(2500);
  assert.equal(new URL(typing.url()).hostname, 'app.buio.test'); await typingCtx.close();
  pass('a page with typed input is never moved by itself');
  console.log(JSON.stringify({ engine: useWebkit ? 'webkit' : 'chromium', passed, artifacts: output }));
} catch (error) {
  console.error(error); console.error(logs.split('\n').slice(-12).join('\n')); process.exitCode = 1;
} finally {
  await browser?.close(); proxy.closeAllConnections(); proxy.close(); server.kill();
}
