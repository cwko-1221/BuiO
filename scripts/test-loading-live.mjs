import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { chromium, devices, webkit } from 'playwright';
import recovery from '../shared/boot-recovery.js';

const root = path.resolve(import.meta.dirname, '..');
// The startup screenshots deliberately keep render assets in flight.
process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY = '1';
const useWebkit = process.env.BUIO_LOADING_ENGINE === 'webkit';
const output = path.join(root, 'tmp', useWebkit ? 'loading-qa-webkit' : 'loading-qa');
await fs.mkdir(output, { recursive: true });
const counts = new Map();
const hubPath = '/hub-login-fixture';
const lobbyPath = '/games/preview';
const hubStudent = { id: 'FIXTURE', name: 'Fixture Student', role: 'student', language: 'en-US' };
const hubSubmissions = [];
const incidents = [], attempts = new Map();
let incompleteLogin, confirmOnRetry = false;
let legacyPosts = 0;
let healthHang = false;
let hubSessionChecks = 0;
const html = `<!doctype html><html lang="zh-HK"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/shared/loading.css"><script src="/shared/loading.js"></script><script type="module" src="/slow-bootstrap.js"></script><style>body{margin:0;background:#f3f7fc;color:#254b61;font:16px system-ui}main{max-width:720px;margin:90px auto;padding:26px}h1{font-size:26px}.card{background:white;padding:32px;border-radius:22px;box-shadow:0 8px 30px #254b6112}input{padding:12px;border:1px solid #aac5d3;border-radius:10px;width:200px}</style></head><body><main><h1>BuiO 載入流程驗證</h1><div class="card" id="content"><p class="loading-card">正在準備內容…</p><label>保留中的輸入 <input id="draft" value="尚未儲存的內容"></label></div></main></body></html>`;
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const count = (counts.get(url.pathname) || 0) + 1; counts.set(url.pathname, count);
  if (url.pathname === '/api/diagnostics/network') {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    incidents.push(...JSON.parse(Buffer.concat(chunks).toString()).events);
    res.writeHead(204).end(); return;
  }
  if (url.pathname === '/health/live') {
    // A hanging probe stands in for a tab whose every request to the site is stuck.
    if (healthHang) return;
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end('{"status":"ok"}'); return;
  }
  if (url.pathname === '/api/hang') { attempts.set(req.headers['x-buio-request-id'], url.pathname + url.search); return; }
  if (req.headers['x-buio-request-id']) attempts.set(req.headers['x-buio-request-id'], url.pathname);
  if (url.pathname === '/') { res.setHeader('Content-Type', 'text/html'); res.end(html); return; }
  if (url.pathname === hubPath || url.pathname === lobbyPath) {
    res.setHeader('Content-Type', 'text/html');
    const file = url.pathname === lobbyPath ? 'game-hub-app/public/index.html' : 'index.html';
    res.end(recovery.recoveryDocument(await fs.readFile(path.join(root, file), 'utf8'), url.searchParams.get('_reload')));
    return;
  }
  const referrer = new URL(req.headers.referer || 'http://localhost');
  if (url.pathname === '/login.html' || url.pathname === '/math-app/js/login.js' || url.pathname === '/math-app/css/style.css') {
    const asset = url.pathname.replace('/math-app/', '/');
    res.setHeader('Content-Type', asset.endsWith('.html') ? 'text/html' : asset.endsWith('.js') ? 'text/javascript' : 'text/css');
    res.end(await fs.readFile(path.join(root, 'math-app/public', asset))); return;
  }
  if (referrer.pathname === '/login.html' && url.pathname === '/api/auth/login') {
    legacyPosts++;
    res.writeHead(200, { 'Content-Type': 'application/json', 'Set-Cookie': 'verified=' + req.headers['x-buio-login-attempt'] + '; HttpOnly; Path=/' });
    res.write('{"success":'); return;
  }
  if (referrer.pathname === '/login.html' && url.pathname === '/api/auth/me') {
    const token = req.headers['x-buio-login-attempt'];
    const matched = token && req.headers.cookie?.includes('verified=' + token);
    res.writeHead(matched ? 200 : 401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(matched ? { success: true, loginConfirmed: true, student: hubStudent } : { success: false })); return;
  }
  if (url.pathname === '/src/views/Login.js' && referrer.searchParams.has('stall-module')) {
    res.setHeader('Content-Type', 'text/javascript');
    res.flushHeaders();
    return;
  }
  const assetPath = url.pathname.replace(/^\/boot-recovery\/[0-9]{13}(?=\/(?:src|games)\/)/, '');
  if (assetPath.startsWith('/shared/') || assetPath.startsWith('/src/') || assetPath.startsWith('/games/') || assetPath === '/math-app/images/logo.png') {
    const mimeTypes = { '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
    res.setHeader('Content-Type', mimeTypes[path.extname(assetPath)]);
    const file = assetPath === '/math-app/images/logo.png' ? 'math-app/public/images/logo.png'
      : assetPath.replace(/^\/games\//, '/game-hub-app/public/');
    res.end(await fs.readFile(path.join(root, file)));
    return;
  }
  if (url.pathname === '/api/auth/me' && referrer.pathname === hubPath) {
    res.setHeader('Content-Type', 'application/json');
    if (req.headers['x-buio-login-attempt']) {
      const matched = confirmOnRetry && req.headers['x-buio-login-attempt'] === incompleteLogin;
      res.end(JSON.stringify({ success: true, loginConfirmed: matched, student: hubStudent }));
      return;
    }
    if (++hubSessionChecks === 1) {
      res.write('{"success":');
      return;
    }
    res.end(JSON.stringify({ success: true, student: hubStudent }));
    return;
  }
  if (url.pathname === '/api/auth/login' && req.method === 'POST') {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    hubSubmissions.push(JSON.parse(Buffer.concat(chunks).toString()));
    res.setHeader('Content-Type', 'application/json');
    switch (hubSubmissions.length) {
      case 1:
        res.write('{"success":');
        return;
      case 2:
        res.statusCode = 401;
        res.end(JSON.stringify({ success: false, message: '密碼錯誤' }));
        return;
      case 3:
        res.statusCode = 503;
        res.end(JSON.stringify({ success: false }));
        return;
      case 4:
        incompleteLogin = req.headers['x-buio-login-attempt'];
        res.write('{"success":');
        return;
      default:
        res.end(JSON.stringify({ success: true, student: hubStudent }));
        return;
    }
  }
  if (url.pathname === '/slow-bootstrap.js') {
    res.setHeader('Content-Type', 'text/javascript'); setTimeout(() => res.end('window.bootFinished=true;'), 1700); return;
  }
  if (url.pathname === '/missing-script.js' || url.pathname.startsWith('/cdn-cgi/')) {
    res.writeHead(404).end(); return;
  }
  res.setHeader('Content-Type', 'application/json');
  if (url.pathname === '/api/body-stall' || url.pathname === '/api/post-body-stall' || url.pathname === '/api/abort-body' || url.pathname === '/api/pet/access') {
    if (count === 1 || url.pathname !== '/api/body-stall') { res.flushHeaders(); res.write('{"success":'); return; }
    res.end(JSON.stringify({ success: true, recovered: true })); return;
  }
  if (url.pathname === '/api/body-invalid') {
    res.end(count === 1 ? '{"success":' : JSON.stringify({ success: true, recovered: true })); return;
  }
  if (url.pathname === '/api/auth/me') {
    setTimeout(() => res.end(JSON.stringify({ success: true, student: { id: 'fixture' } })), 150); return;
  }
  if (url.pathname === '/api/body') {
    res.write('{"value":'); setTimeout(() => res.end('42}'), 1300); return;
  }
  if (url.pathname === '/api/retry' && count === 1) { res.statusCode = 503; res.end('{"success":false}'); return; }
  if (url.pathname === '/api/retry') { setTimeout(() => res.end('{"value":42}'), 700); return; }
  if (url.pathname === '/api/write' || url.pathname === '/api/abort') { res.statusCode = 503; res.end('{"success":false}'); return; }
  if (url.pathname === '/api/unauthorized') { res.statusCode = 401; res.end('{}'); return; }
  if (url.pathname === '/api/missing') { res.statusCode = 404; res.end('{}'); return; }
  if (url.pathname === '/api/slow') { setTimeout(() => res.end('{"value":42}'), 1200); return; }
  res.end('{"value":42}');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await (useWebkit ? webkit : chromium).launch({ headless: true, ...(useWebkit ? {} : { channel: 'chrome' }) });
const context = await browser.newContext({ viewport: { width: 1100, height: 760 } });
const page = await context.newPage();
const status = page.locator('#buio-loading-status');
let passed = 0;
const pass = name => { passed++; console.log('PASS', name); };
try {
  await page.goto(base, { waitUntil: 'commit' });
  await status.waitFor({ state: 'visible' });
  assert.equal(await page.evaluate(() => Boolean(window.bootFinished)), false);
  await page.screenshot({ path: path.join(output, 'initial-loading.png') });
  await page.waitForFunction(() => window.bootFinished);
  await status.waitFor({ state: 'hidden' });
  pass('animation is visible before a deferred module finishes');
  const recovery = await page.evaluate(async () => {
    const data = await (await window.BuiLoading.fetch('/api/body-stall', {}, { timeoutMs: 500, retries: 1 })).json();
    const repaired = await (await window.BuiLoading.fetch('/api/body-invalid', {}, { timeoutMs: 1000, retries: 1 })).json();
    const controller = new AbortController(); setTimeout(() => controller.abort(), 80);
    let cancelled, uncertain;
    try { await window.BuiLoading.fetch('/api/abort-body', { signal: controller.signal }, { timeoutMs: 1000 }); } catch (e) { cancelled = e.name; }
    try { await window.BuiLoading.fetch('/api/post-body-stall', { method: 'POST', body: '{}' }, { timeoutMs: 500 }); } catch (e) { uncertain = e.name; }
    const copies = await Promise.all([fetch('/api/auth/me'), fetch('/api/auth/me')]);
    return { data, repaired, cancelled, uncertain, copies: await Promise.all(copies.map(r => r.json())) };
  });
  assert.equal(recovery.data.recovered, true); assert.equal(recovery.repaired.recovered, true);
  assert.equal(recovery.cancelled, 'AbortError'); assert.equal(recovery.uncertain, 'TimeoutError');
  assert.equal(counts.get('/api/body-stall'), 2); assert.equal(counts.get('/api/body-invalid'), 2);
  assert.equal(counts.get('/api/abort-body'), 1); assert.equal(counts.get('/api/post-body-stall'), 1);
  assert.equal(counts.get('/api/auth/me'), 1); assert.equal(recovery.copies[0].student.id, 'fixture');
  assert.equal(recovery.copies[1].student.id, 'fixture');
  pass('stalled/truncated JSON recovers, caller cancellation stops retries, uncertain writes do not replay, and duplicate reads share one download');
  await page.waitForFunction(() => !Object.keys(localStorage).some(key => key.startsWith('buio:network:v1:')));
  assert.ok(incidents.some(e => e.phase === 'body' && e.outcome === 'timeout' && attempts.get(e.id) === '/api/body-stall'));
  assert.ok(incidents.some(e => e.method === 'POST' && e.outcome === 'timeout' && attempts.get(e.id) === '/api/post-body-stall'));
  assert.ok(!incidents.some(e => attempts.get(e.id) === '/api/abort-body'));
  pass('read and write timeouts correlate to distinct transmitted requests without treating caller cancellation as a timeout');
  const stuck = await context.newPage();
  await stuck.addInitScript(() => {
    const send = window.fetch.bind(window);
    const attempts = new Map();
    window.fetch = (input, options) => {
      const path = String(input);
      if (!path.startsWith('/api/test-stuck-')) return send(input, options);
      const count = (attempts.get(path) || 0) + 1;
      attempts.set(path, count);
      if (count === 1 && path.endsWith('headers')) return new Promise(() => {});
      const body = count === 1 ? new ReadableStream({}) : JSON.stringify({ count });
      return Promise.resolve(new Response(body, { headers: { 'Content-Type': 'application/json' } }));
    };
  });
  await stuck.goto(base);
  const fixed = await stuck.evaluate(() => Promise.all(['headers', 'body'].map(async phase => {
    const response = await BuiLoading.fetch('/api/test-stuck-' + phase, {}, { timeoutMs: 150, retries: 1 });
    return (await response.json()).count;
  })));
  assert.deepEqual(fixed, [2, 2]);
  await stuck.close();
  pass('safe reads recover when the underlying transport ignores abort before headers or during the body');

  await page.evaluate(async () => {
    await fetch('/api/auth/me');
    try { await BuiLoading.fetch('/api/pet/access', {}, { timeoutMs: 500 }); }
    catch (error) { return; }
    throw new Error('background request unexpectedly completed');
  });
  assert.equal(counts.get('/api/auth/me'), 2, 'a completed identity response is never cached');
  assert.equal(counts.get('/api/pet/access'), 1, 'background timeout releases polling without multiplying requests');
  pass('completed identity reads are fresh and stalled background polls terminate without retries');


  for (let cycle = 0; cycle < 2; cycle++) {
    const task = page.evaluate(() => fetch('/api/slow').then(r => r.json()));
    await status.waitFor({ state: 'visible' }); assert.equal((await task).value, 42);
    await status.waitFor({ state: 'hidden' });
  }
  pass('subsequent slow requests show and clear their animation');

  const body = page.evaluate(() => fetch('/api/body').then(r => r.json()));
  await status.waitFor({ state: 'visible' }); assert.equal((await body).value, 42);
  await status.waitFor({ state: 'hidden' }); pass('slow response bodies remain visibly loading');

  const retry = page.evaluate(() => fetch('/api/retry').then(r => r.json()));
  await status.waitFor({ state: 'visible' }); assert.equal((await retry).value, 42);
  assert.equal(counts.get('/api/retry'), 2); await status.waitFor({ state: 'hidden' }); pass('temporary read failures retry and recover');

  assert.equal(await page.evaluate(() => fetch('/api/write', { method: 'POST', body: '{}' }).then(r => r.status)), 503);
  assert.equal(counts.get('/api/write'), 1); pass('writes are never automatically repeated');

  const cancelled = await page.evaluate(async () => {
    const controller = new AbortController(); setTimeout(() => controller.abort(), 100);
    try { await fetch('/api/abort', { signal: controller.signal }); return 'unexpected'; } catch (error) { return error.name; }
  });
  assert.equal(cancelled, 'AbortError'); assert.equal(counts.get('/api/abort'), 1);
  await status.waitFor({ state: 'hidden' }); pass('cancellation stops retries and releases loading state');

  for (const [url, code] of [['/api/unauthorized', 401], ['/api/missing', 404]]) {
    assert.equal(await page.evaluate(url => fetch(url).then(r => r.status), url), code);
    assert.equal(counts.get(url), 1);
  }
  pass('authorization and missing-data responses are not retried');

  const parallel = page.evaluate(() => Promise.all([fetch('/api/slow').then(r => r.json()), fetch('/api/value').then(r => r.json())]));
  await status.waitFor({ state: 'visible' }); assert.equal((await parallel).length, 2);
  await status.waitFor({ state: 'hidden' }); pass('parallel requests keep feedback until the last finishes');

  await context.setOffline(true);
  const offline = page.evaluate(() => fetch('/api/online').then(r => r.json()));
  await status.waitFor({ state: 'visible' });
  assert.equal(counts.get('/api/online') || 0, 0);
  assert.equal(await page.locator('#draft').inputValue(), '尚未儲存的內容');
  await context.setOffline(false); assert.equal((await offline).value, 42);
  await status.waitFor({ state: 'hidden' }); pass('offline reads wait and resume without losing the form');
  const offlineContext = await browser.newContext();
  const disconnectedPage = await offlineContext.newPage();
  await disconnectedPage.goto(base);
  await offlineContext.setOffline(true);
  const offlineId = await disconnectedPage.evaluate(async () => {
    try { await fetch('/api/homework/records?private=never-export', { method: 'POST', body: 'private-fixture-body' }); } catch {}
    const entries = Object.keys(localStorage).filter(key => key.startsWith('buio:network:v1:')).map(key => localStorage.getItem(key));
    if (entries.some(value => /never-export|private-fixture-body/.test(value))) throw Error('diagnostic leaked request contents');
    return entries.map(value => JSON.parse(value)).find(event => event.module === 'homework' && event.method === 'POST').id;
  });
  await disconnectedPage.close();
  await offlineContext.setOffline(false);
  const nextPage = await offlineContext.newPage();
  await nextPage.goto(base);
  await nextPage.waitForFunction(() => !Object.keys(localStorage).some(key => key.startsWith('buio:network:v1:')));
  assert.ok(incidents.some(e => e.id === offlineId && e.phase === 'headers' && e.outcome === 'offline'));
  assert.ok(!attempts.has(offlineId));
  await offlineContext.close();
  pass('an offline write is never replayed and its anonymous trace is delivered after the original tab closes');

  const until = async (check, label, ms = 15000) => {
    for (const end = Date.now() + ms; Date.now() < end; await new Promise(r => setTimeout(r, 100))) { const value = check(); if (value) return value; }
    throw Error('Timed out waiting for ' + label);
  };
  const probeContext = await browser.newContext();
  const probePage = await probeContext.newPage();
  await probePage.goto(base);
  await probePage.waitForFunction(() => window.BuiNetwork?.probeOrigin && window.BuiLoading);
  await probePage.evaluate(() => window.BuiLoading.fetch('/api/hang?case=reachable', {}, { timeoutMs: 400, retries: 0 }).catch(() => {}));
  const reachableId = [...attempts].find(([, value]) => value === '/api/hang?case=reachable')[0];
  const reachable = await until(() => incidents.find(e => e.id === reachableId && e.outcome === 'timeout' && e.probe !== 'pending'), 'reachable probe');
  assert.equal(reachable.probe, 'ok'); assert.ok(reachable.probeMs >= 0);
  assert.equal(await probePage.locator('#buio-loading-status small').textContent().catch(() => ''), '');
  pass('a stalled request records that the site itself still answered');

  healthHang = true;
  await probePage.waitForTimeout(5100); // past the 5 s reuse window of the previous probe
  const job = await probePage.evaluateHandle(() => window.BuiLoading.begin());
  await probePage.evaluate(() => { window.BuiLoading.recover(new Error('Failed to fetch'), () => fetch('/api/value').then(r => r.json()), undefined, { automatic: false }); });
  await probePage.evaluate(() => window.BuiLoading.fetch('/api/hang?case=unreachable', {}, { timeoutMs: 400, retries: 0 }).catch(() => {}));
  const unreachableId = [...attempts].find(([, value]) => value === '/api/hang?case=unreachable')[0];
  const advice = useWebkit ? '完全關閉 Safari' : '關閉瀏覽器';
  await probePage.locator('#buio-loading-status small').filter({ hasText: '暫時未能連接 BuiO' }).waitFor({ timeout: 10000 });
  assert.ok((await probePage.locator('#buio-loading-status small').textContent()).includes(advice));
  assert.ok((await probePage.locator('.buio-loading-panel small').textContent()).includes('暫時未能連接 BuiO'));
  await probePage.screenshot({ path: path.join(output, 'site-unreachable-advice.png') });
  const unreachable = await until(() => incidents.find(e => e.id === unreachableId && e.probe !== 'pending'), 'unreachable probe');
  assert.equal(unreachable.probe, 'timeout');
  healthHang = false;
  await probePage.waitForTimeout(5100);
  assert.equal((await probePage.evaluate(() => window.BuiNetwork.probeOrigin())).probe, 'ok');
  await probePage.locator('#buio-loading-status small').filter({ hasText: '暫時未能連接 BuiO' }).waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
  assert.equal((await probePage.locator('#buio-loading-status small').textContent()).includes('暫時未能連接 BuiO'), false);
  assert.equal((await probePage.locator('.buio-loading-panel small').textContent()).includes('暫時未能連接 BuiO'), false);
  await probePage.evaluate(done => done(), job);
  await probeContext.close();
  pass('when the site itself does not answer, the page says so and how to recover, then clears once it answers');

  await page.evaluate(() => window.BuiLoading.recover(Object.assign(new Error('raw private server details'), { status: 404 }), () => fetch('/api/value').then(r => r.json())));
  const panel = page.locator('.buio-loading-panel'); await panel.waitFor({ state: 'visible' });
  assert.equal((await panel.textContent()).includes('raw private'), false);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path.join(output, 'retry-mobile.png') });
  const box = await panel.boundingBox(); assert.ok(box.x >= 0 && box.x + box.width <= 390);
  await panel.getByRole('button', { name: '再試一次' }).click(); await panel.waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#draft').inputValue(), '尚未儲存的內容');
  pass('recovery is actionable, fits mobile and preserves unsaved input');

  const addScript = (src, optional = false) => page.evaluate(([src, optional]) => new Promise(resolve => {
    const script = document.createElement('script'); script.src = src;
    if (optional) script.dataset.buiOptional = '';
    script.onerror = () => { script.remove(); setTimeout(resolve, 50); }; document.head.append(script);
  }), [src, optional]);
  const countResourceErrors = async () => incidents.filter(e => e.outcome === 'resource-error').length + await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('buio:network:v1:') && k.includes('resource-error')).length);
  const resourceErrorsBefore = await countResourceErrors();
  await addScript('http://127.0.0.1:1/unreachable.js'); assert.equal(await panel.count(), 0);
  await addScript('/cdn-cgi/scripts/beacon.js'); assert.equal(await panel.count(), 0);
  assert.equal(await countResourceErrors(), resourceErrorsBefore);
  await addScript('/missing-script.js', true); assert.equal(await panel.count(), 0);
  await addScript('/missing-script.js', false); assert.equal(await panel.count(), 1);
  await page.evaluate(() => window.BuiLoading.settle()); assert.equal(await panel.count(), 0);
  await addScript('/missing-script.js', false); assert.equal(await panel.count(), 1); // a later failure is still reported
  await page.evaluate(() => { window.BuiLoading.settle(); window.BuiLoading.recover(Object.assign(new Error('Signed out'), { status: 401 })); window.BuiLoading.settle(); });
  assert.equal(await panel.getByRole('button', { name: '返回登入' }).count(), 1);
  await page.evaluate(() => { window.closeRetry = window.BuiLoading.recover(new Error('Failed to fetch'), () => {}, undefined, { automatic: false }); window.BuiLoading.settle(); });
  assert.equal(await panel.count(), 1); await page.evaluate(() => window.closeRetry()); assert.equal(await panel.count(), 0);
  pass('third-party, /cdn-cgi/ and self-retrying scripts raise no notice, and a page that has opened clears only the notices offering a reload');

  assert.equal(await page.evaluate(() => window.BuiLoading.notify('請填寫題目標題')), false);
  assert.equal(await page.evaluate(() => window.BuiLoading.notify('Failed to fetch')), true);
  assert.equal(await page.locator('[data-buio-network-notice]').getAttribute('role'), 'status');
  await page.locator('[data-buio-network-notice] button').click(); pass('technical notices use animation; validation stays actionable');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const motion = page.evaluate(() => window.BuiLoading.run(new Promise(r => setTimeout(r, 1000))));
  await status.waitFor({ state: 'visible' });
  assert.equal(await status.locator('.buio-spinner').evaluate(el => getComputedStyle(el).animationName), 'none');
  await motion; await status.waitFor({ state: 'hidden' }); pass('reduced-motion preference is respected');

  await page.evaluate(() => {
    const element = document.createElement('div'); element.id = 'editorError'; element.className = 'error'; element.textContent = 'Load failed: private server details'; document.querySelector('#content').append(element);
  });
  await page.waitForFunction(() => document.querySelector('#editorError')?.textContent.startsWith('正在等候'));
  assert.equal(await page.locator('#editorError').getAttribute('role'), 'status');
  assert.equal((await page.locator('#editorError').textContent()).includes('private'), false);
  await page.evaluate(() => { document.querySelector('#editorError').textContent = '請填寫標題'; });
  await page.waitForFunction(() => !document.querySelector('#editorError').classList.contains('buio-loading-inline'));
  assert.equal(await page.locator('#editorError').textContent(), '請填寫標題');
  await page.evaluate(() => {
    const element = document.createElement('p'); element.id = 'scopedNotice'; element.className = 'ClassTeacher_buzzerSetupError_a1b2c'; element.textContent = 'Failed to fetch'; document.querySelector('#content').append(element);
  });
  await page.waitForFunction(() => document.querySelector('#scopedNotice')?.textContent.startsWith('正在等候'));
  assert.equal(await page.locator('#scopedNotice').getAttribute('role'), 'status');
  pass('legacy technical error fields become waiting animations without masking validation');

  const sceneReady = page.evaluate(() => new Promise(resolve => {
    const emitter = () => {
      const handlers = new Map();
      return { on(name, fn) { const rows = handlers.get(name) || []; rows.push(fn); handlers.set(name, rows); }, once(name, fn) { this.on(name, fn); }, off(name, fn) { handlers.set(name, (handlers.get(name) || []).filter(row => row !== fn)); }, emit(name) { for (const fn of [...(handlers.get(name) || [])]) fn(); } };
    };
    const scene = { load: emitter(), events: emitter() };
    window.BuiLoading.watchScene(scene);
    // Cached scenes can enter create without a loader COMPLETE event.
    setTimeout(() => { scene.events.emit('create'); resolve(true); }, 1000);
  }));
  await status.waitFor({ state: 'visible' }); assert.equal(await sceneReady, true);
  await status.waitFor({ state: 'hidden' }); pass('cached game scenes end loading even without a download event');

  await page.evaluate(() => { window.manualRetries = 0; window.BuiLoading.recover(Object.assign(new Error('TTS unavailable'), { status: 500 }), () => { window.manualRetries++; }, undefined, { automatic: false }); });
  await page.waitForTimeout(2200); assert.equal(await page.evaluate(() => window.manualRetries), 0);
  await page.locator('.buio-loading-panel').getByRole('button', { name: '再試一次' }).click();
  assert.equal(await page.evaluate(() => window.manualRetries), 1); pass('manual-only service retries wait for a user action');
  await page.evaluate(() => { window.manualRetries = 0; window.BuiLoading.recover(new Error('Failed to fetch'), () => { window.manualRetries++; }); });
  await page.waitForTimeout(2200); assert.equal(await page.evaluate(() => window.manualRetries), 0, 'an exhausted read must not restart an unlimited polling loop');
  await page.locator('.buio-loading-panel').getByRole('button', { name: '再試一次' }).click();
  assert.equal(await page.evaluate(() => window.manualRetries), 1);
  const hubContext = await browser.newContext(devices['iPad (gen 7) landscape']);
  await hubContext.addInitScript(() => localStorage.setItem('buiSettings', JSON.stringify({ language: 'en-US' })));
  const hub = await hubContext.newPage();
  await hub.clock.install();
  const sessionResponse = hub.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/me');
  await hub.goto(base + hubPath);
  await sessionResponse;
  assert.equal(await hub.locator('#buio-boot').isVisible(), true);
  await hub.clock.runFor(5200);
  const form = hub.locator('#loginForm');
  await form.waitFor();
  assert.equal(hubSessionChecks, 1);
  pass('hub shows the login form after one stalled session check');

  const submit = form.getByRole('button', { name: 'Enter Platform' });
  const id = form.locator('#userIdInput');
  const password = form.locator('#passwordInput');
  const loginResponse = hub.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/login');
  await id.fill('fixture');
  await password.fill('fixture-password');
  await submit.click();
  await loginResponse;
  const pending = form.getByRole('button', { name: 'Logging in...' });
  assert.equal(await pending.isDisabled(), true);
  await hub.clock.runFor(12100);
  await form.getByText('The sign-in request timed out.', { exact: false }).waitFor();
  const retryLogin = form.getByRole('button', { name: 'Try again' });
  assert.equal(await retryLogin.isEnabled(), true);
  assert.equal(await id.inputValue(), 'fixture');
  assert.equal(await password.inputValue(), 'fixture-password');
  assert.equal(await hub.locator('#buio-loading-status').isVisible(), false);
  assert.equal(hubSubmissions.length, 1);
  pass('hub login releases a stalled response and preserves the same form without replaying the request');

  await retryLogin.click();
  await form.getByText('密碼錯誤').waitFor();
  await retryLogin.click();
  await form.getByText('Sign-in is temporarily unavailable.', { exact: false }).waitFor();
  const interrupted = hub.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/login');
  await retryLogin.click();
  await interrupted;
  await hub.clock.runFor(12100);
  await form.getByText('The sign-in request timed out.', { exact: false }).waitFor();
  confirmOnRetry = true;
  await retryLogin.click();
  await hub.locator('.app-shell').waitFor();
  assert.deepEqual(hubSubmissions, Array.from({ length: 4 }, () => ({ studentId: 'FIXTURE', password: 'fixture-password' })));
  await hub.reload();
  await hub.locator('.app-shell').waitFor();
  assert.equal(hubSessionChecks, 2);
  assert.equal(await form.count(), 0);
  await hubContext.close();
  pass('Try again resumes only the matching signed-in attempt without a fifth password submission');
  const legacy = await context.newPage();
  await legacy.clock.install();
  await legacy.goto(base + '/login.html');
  await legacy.locator('#student-id').fill(hubStudent.id);
  await legacy.locator('#password').fill('fixture-password');
  const legacyReply = legacy.waitForResponse(r => new URL(r.url()).pathname === '/api/auth/login');
  await legacy.locator('#login-btn').click();
  await legacyReply;
  await legacy.clock.runFor(12100);
  await legacy.waitForFunction(() => document.getElementById('password')?.value === '' || location.pathname === '/quiz.html');
  assert.equal(legacyPosts, 1);
  await legacy.close();
  pass('math login automatically resumes from its HTTP-only cookie after a stalled reply without resubmitting the password');

  const recoveringContext = await browser.newContext(devices['iPad (gen 7) landscape']);
  const recoveringHub = await recoveringContext.newPage();
  await recoveringHub.clock.install();
  const stalledHubUrl = base + hubPath + '?stall-module=1';
  await recoveringHub.goto(stalledHubUrl, { waitUntil: 'commit' });
  const reloadHub = recoveringHub.locator('#hub-boot-retry');
  await reloadHub.waitFor({ state: 'attached' });
  assert.equal(await reloadHub.isVisible(), false);
  await recoveringHub.clock.runFor(7100);
  await reloadHub.click();
  await recoveringHub.locator('.app-shell').waitFor();
  assert.equal(recoveringHub.url(), stalledHubUrl);
  assert.equal(hubSessionChecks, 3);
  assert.ok([...counts.keys()].some(path => /^\/boot-recovery\/\d{13}\/src\/views\/Login.js$/.test(path)));
  await recoveringContext.close();
  pass('hub recovers with fresh URLs for the entire module graph when a dependency stalls');

  for (const [route, style, dependency, retry, ready] of [
    [hubPath, '/src/styles.css', '/shared/i18n/hub-shell.js', '#hub-boot-retry', '.app-shell'],
    [lobbyPath, '/games/css/game-hub.css', '/shared/i18n/game-hub.js', '#gameHubBootRetry', '#studentView.active'],
  ]) {
    const loading = await browser.newContext(devices['iPad (gen 7) landscape']);
    const stalledPage = await loading.newPage();
    await stalledPage.clock.install();
    const criticalRequests = [style, dependency].map(pathname =>
      stalledPage.waitForRequest(request => new URL(request.url()).pathname === pathname));
    await stalledPage.route(url => [style, dependency].includes(url.pathname) && !url.searchParams.has('retry'), () => {});
    await stalledPage.goto(base + route + '?role=student&lang=en', { waitUntil: 'commit' });
    await Promise.all(criticalRequests);
    await stalledPage.locator('#buio-boot-message').filter({ hasText: 'Loading BuiO…' }).waitFor();
    assert.equal(await stalledPage.locator(retry).isVisible(), false);
    await stalledPage.clock.runFor(7100);
    await stalledPage.locator('#buio-boot').screenshot({ path: path.join(output, route === hubPath ? 'portal-stalled-styles.png' : 'lobby-stalled-styles.png') });
    await stalledPage.locator(retry).click();
    await stalledPage.locator(ready).waitFor();
    await stalledPage.locator('#buio-boot').waitFor({ state: 'hidden' });
    const restored = new URL(stalledPage.url());
    assert.equal(restored.searchParams.get('role'), 'student');
    assert.equal(restored.searchParams.get('lang'), 'en');
    await loading.close();
    pass(route + ' paints usable recovery before a held stylesheet and translation script and keeps the launch parameters on retry');
  }

  const withoutStyle = await browser.newPage();
  await withoutStyle.route(url => url.pathname === '/games/css/game-hub.css', route => route.fulfill({ status: 503, body: '' }));
  await withoutStyle.goto(base + lobbyPath + '?role=student');
  await withoutStyle.locator('#studentView.active').waitFor();
  await withoutStyle.locator('#buio-boot').waitFor({ state: 'hidden' });
  assert.equal(new URL(withoutStyle.url()).searchParams.has('_reload'), false);
  await withoutStyle.close();
  pass('the student Game Hub becomes usable on first open with its stylesheet unavailable');

  healthHang = true;
  const bootContext = await browser.newContext(devices['iPad (gen 7) landscape']);
  const bootPage = await bootContext.newPage();
  await bootPage.clock.install();
  const held = ['/games/css/game-hub.css', '/shared/i18n/game-hub.js'];
  await bootPage.route(url => held.includes(url.pathname), () => {});
  await bootPage.goto(base + lobbyPath + '?role=student', { waitUntil: 'commit' });
  await bootPage.locator('#buio-boot-message').filter({ hasText: '正在載入 BuiO' }).waitFor();
  await bootPage.clock.runFor(7100);
  await bootPage.locator('#buio-boot-message').filter({ hasText: '這個頁面暫時未能載入' }).waitFor();
  await bootPage.clock.runFor(4100);
  await bootPage.locator('#buio-boot-message').filter({ hasText: '暫時未能連接 BuiO' }).waitFor();
  assert.equal(await bootPage.locator('#gameHubBootRetry').isVisible(), true);
  await bootPage.locator('#buio-boot').screenshot({ path: path.join(output, 'boot-site-unreachable.png') });
  const stored = await bootPage.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('buio:network:v1:')).map(key => JSON.parse(localStorage.getItem(key))));
  const bootIncident = stored.find(e => e.page === 'games' && e.phase === 'page');
  assert.equal(bootIncident.probe, 'timeout');
  await bootPage.close();
  healthHang = false;
  const afterwards = await bootContext.newPage();
  await afterwards.goto(base);
  await until(() => incidents.find(e => e.id === bootIncident.id && e.probe === 'timeout'), 'boot incident delivery');
  await bootContext.close();
  pass('a page that never starts records that the site did not answer and the next page reports it');

  console.log(JSON.stringify({ passed, artifacts: output }));
} finally {
  await browser.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
}
