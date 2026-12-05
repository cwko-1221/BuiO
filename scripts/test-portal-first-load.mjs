import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import bcrypt from 'bcryptjs';
import { chromium, webkit } from 'playwright';

const tmp = await mkdtemp(path.join(os.tmpdir(), 'buio-portal-first-'));
const db = path.join(tmp, 'fixture.json');
const password = 'portal-test-fixture';
const passwordhash = bcrypt.hashSync(password, 4);
await writeFile(db, JSON.stringify({ users: [
  { studentid: 'S001', name: '測試學生', classname: '5A', role: 'student', passwordhash },
  { studentid: 'T001', name: '測試老師', role: 'teacher', passwordhash },
] }));
const listener = createServer().listen(0, '127.0.0.1');
await once(listener, 'listening');
const port = listener.address().port;
await new Promise(resolve => listener.close(resolve));
const baseURL = 'http://127.0.0.1:' + port;
const service = spawn(process.execPath, ['server.js'], {
  env: { ...process.env, PORT: String(port), NODE_ENV: 'development', SUPABASE_DB_URL: '', MOCK_AUTH: '0',
    BUIO_JSON_DB_FILE: db, SESSION_SECRET: 'portal-first-load-fixture' },
  windowsHide: true,
});
let logs = '', browser;
service.stdout.on('data', chunk => { logs += chunk; });
service.stderr.on('data', chunk => { logs += chunk; });
try {
  for (let attempt = 0; !(await fetch(baseURL + '/health/live').then(res => res.ok, () => false)); attempt++) {
    assert.ok(attempt < 100 && service.exitCode === null, 'Fixture backend did not start');
    await pause(100);
  }
  const engine = process.env.PORTAL_ENGINE === 'chromium' ? 'chromium' : 'webkit';
  browser = await (engine === 'webkit' ? webkit : chromium).launch();
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  const requests = [], errors = [];
  page.on('request', request => requests.push(new URL(request.url()).pathname));
  page.on('pageerror', error => errors.push(error.message));
  const result = await page.goto('/');
  assert.equal(result.headers()['cache-control'], 'no-store');
  await page.locator('#loginForm').waitFor();
  assert.equal(requests.filter(url => url.endsWith('.js')).length, 1, 'first open uses one compiled JavaScript asset');
  assert.ok(requests.every(url => !url.startsWith('/api/auth/') && !/\b(?:Admin|Settings)-/.test(url)));
  const entry = requests.find(url => url.endsWith('.js'));
  const asset = await context.request.head(entry);
  assert.match(asset.headers()['cache-control'], /public.*max-age=31536000.*immutable/);
  assert.equal(asset.headers()['set-cookie'], undefined);
  await page.goto('/?warm=1');
  const warmTransfer = await page.evaluate(url => performance.getEntriesByName(location.origin + url)[0]?.transferSize, entry);
  assert.equal(warmTransfer, 0, 'same entry is served by the browser cache on a subsequent navigation');
  assert.deepEqual(errors, []);

  const blocked = await browser.newContext({ baseURL });
  const fault = await blocked.newPage();
  const faultRequests = [];
  await fault.addInitScript(() => {
    localStorage.setItem('buiSettings', '{"language":{"toString":null,"valueOf":null}}');
    Object.defineProperty(document, 'cookie', { get() { throw new DOMException('fixture', 'SecurityError'); } });
  });
  fault.on('request', request => faultRequests.push(new URL(request.url()).pathname));
  await fault.route(url => url.pathname.endsWith('.css') || /\bAdmin-/.test(url.pathname),
    route => route.fulfill({ status: 404, body: '' }));
  await fault.goto('/?lang=%');
  const form = fault.locator('#loginForm');
  await form.waitFor();
  await form.locator('#userIdInput').fill('S001');
  assert.equal(await fault.locator('#buio-boot').isVisible(), false);
  assert.equal(faultRequests.filter(url => /\bAdmin-/.test(url)).length, 0);
  assert.equal(new URL(fault.url()).searchParams.has('_reload'), false);

  const signed = await browser.newContext({ baseURL });
  assert.equal((await signed.request.post('/api/auth/login', { data: { studentId: 'T001', password } })).status(), 200);
  const teacher = await signed.newPage();
  await teacher.goto('/');
  await teacher.locator('.app-shell').waitFor();
  const teacherModule = teacher.waitForRequest(request => /\bAdmin-/.test(new URL(request.url()).pathname));
  await teacher.locator('#adminBtn').click();
  await teacherModule;
  await teacher.locator('#adminUnlockForm').waitFor();
  const student = await browser.newContext({ baseURL });
  assert.equal((await student.request.post('/api/auth/login', { data: { studentId: 'S001', password } })).status(), 200);
  const dashboard = await student.newPage();
  await dashboard.addInitScript(() => {
    localStorage.setItem('buiSettings', '{"roomCode":{"toString":null,"valueOf":null}}');
  });
  await dashboard.goto('/');
  await dashboard.locator('.app-shell').waitFor();
  assert.equal(await dashboard.locator('#adminBtn').count(), 0);
  assert.equal(new URL(dashboard.url()).searchParams.has('_reload'), false);
  console.log(JSON.stringify({ engine, entryJavaScriptRequests: 1, warmTransferBytes: warmTransfer,
    anonymousIdentityRequests: 0, teacherImportOnDemand: true, firstOpenWithFailedCssAndInvalidSettings: true,
    studentDashboardWithInvalidRoomPreference: true }));
} catch (error) {
  console.error(logs);
  throw error;
} finally {
  await browser?.close();
  if (service.exitCode === null) {
    const ended = once(service, 'exit');
    service.kill();
    await ended;
  }
  await rm(tmp, { recursive: true, force: true });
}
