// The App Review account typed on "/" and on /login.html, in the app and on the website: both open "/" of the
// demonstration school. The portal is built from the present source into a temporary folder.
//
//   node tests/review-login.mjs
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url)), require = createRequire(path.join(root, 'package.json'));
const { chromium, webkit } = require('playwright'), bcrypt = require('bcryptjs');
const folder = await mkdtemp(path.join(os.tmpdir(), 'buio-review-login-')), data = path.join(folder, 'db.json'), portal = path.join(folder, 'portal');
const word = 'review-login-test', review = 'https://review.example.test';
await writeFile(data, JSON.stringify({ studentStats: [], questionLogs: [], _logId: 0, users: [
  { studentid: 'PUPIL', name: '試用學生', role: 'student', classname: '4A', classno: 1, passwordhash: bcrypt.hashSync(word, 4), language: 'zh-HK' }] }));
let server;
const browsers = [];
try {
  execFileSync(process.execPath, ['pet-app/build-portal.mjs'], { cwd: root, windowsHide: true, stdio: 'pipe', env: { ...process.env, BUIO_PORTAL_DIST: portal } });
  const free = createServer().listen(0, '127.0.0.1'); await once(free, 'listening'); const { port } = free.address(); await new Promise(done => free.close(done));
  const baseURL = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ['server.js'], { cwd: root, windowsHide: true, stdio: 'ignore', env: { ...process.env, PORT: String(port), NODE_ENV: 'development', BUIO_PORTAL_DIST: portal, BUIO_JSON_DB_FILE: data,
    SUPABASE_DB_URL: '', SUPABASE_URL: '', SUPABASE_SECRET_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '', MOCK_AUTH: '0', REVIEW_SITE: '', REVIEW_ACCOUNTS: 'REVIEW-TEACHER,REVIEW-PUPIL', REVIEW_SITE_URL: review } });
  for (let i = 0; ; i++) {
    if (await fetch(baseURL + '/health/live').then(answer => answer.ok, () => false)) break;
    if (i > 200 || server.exitCode !== null) throw Error('The test server did not start');
    await new Promise(done => setTimeout(done, 200));
  }
  for (const [engine, type] of [['webkit', webkit], ['chromium', chromium]]) {
    const browser = await type.launch();
    browsers.push(browser);
    for (const app of [true, false]) for (const [address, id, password, button, message] of [
      ['/', '#userIdInput', '#passwordInput', '#loginForm button[type=submit]', '.login-error'],
      ['/login.html', '#student-id', '#password', '#login-btn', '#login-error']]) {
      const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, ...(app && { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 BuiOApp/1.0.0' }) });
      const page = await context.newPage(), faults = []; page.on('pageerror', error => faults.push(error.message));
      await page.route(review + '/**', route => route.fulfill({ contentType: 'text/html', body: 'the demonstration school' }));
      const signIn = async (who, secret) => { await page.locator(id).fill(who); await page.locator(password).fill(secret); await page.locator(button).click(); };
      await page.goto(address);
      await signIn('review-pupil', 'anything'); await page.locator(message).getByText('示範').waitFor();
      assert.equal(await page.locator(password).inputValue(), '', 'the password does not stay in the field');
      await page.waitForURL(review + '/', { timeout: 8000 });
      // Everybody else signs in as before.
      await page.goto(address);
      await signIn('PUPIL', 'wrong'); await page.locator(message).getByText('錯誤').waitFor(); await page.waitForTimeout(2100); assert.ok(page.url().startsWith(baseURL));
      await signIn('PUPIL', word);
      if (address === '/') await page.locator('#loginForm').waitFor({ state: 'detached' }); else await page.waitForURL(/quiz\.html|\/math/);
      assert.deepEqual(faults, []);
      console.log(`ok  ${engine}, ${app ? 'app' : 'website'}, ${address}`);
      await context.close();
    }
  }
} finally {
  setTimeout(() => process.exit(process.exitCode ?? 0), 10000).unref();
  await Promise.allSettled(browsers.map(b => b.close())); if (server) { server.kill(); await once(server, 'exit').catch(() => {}); }
  await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
}
