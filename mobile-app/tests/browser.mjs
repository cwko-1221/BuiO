// node tests/browser.mjs: what the app adds to the pages, with a stand-in for the phone's side.
// Browser engines on this computer only; WKWebView, rotation and the status bar need a Mac or a device.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile, mkdir, writeFile, mkdtemp } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../', import.meta.url));
const require = createRequire(path.join(root, 'package.json'));
const { chromium, webkit } = require('playwright'), bcrypt = require('bcryptjs');
const output = path.join(root, 'mobile-app/test-results/browser');
await mkdir(output, { recursive: true });
const temporary = await mkdtemp(path.join(os.tmpdir(), 'buio-app-test-')), fixture = path.join(temporary, 'db.json');
const word = 'app-test-only', passwordhash = bcrypt.hashSync(word, 4);
await writeFile(fixture, JSON.stringify({ platformSettings: { aiChatRules: { pupil: { classes: ['P4'], updatedAt: new Date().toISOString() } } }, studentStats: [], questionLogs: [], _logId: 0, users: [
  { studentid: 'APPSTUDENT', name: '試用學生', role: 'student', classname: '4A', classno: 1, passwordhash, language: 'zh-HK' },
  { studentid: 'APPPHOTO', name: 'Test Photo', role: 'student', classname: 'P4', classno: 3, passwordhash, language: 'zh-HK' },
  { studentid: 'APPOTHER', name: '另一位', role: 'student', classname: '5A', classno: 2, passwordhash, language: 'zh-HK' },
  { studentid: 'APPTEACHER', name: 'Test Teacher', role: 'teacher', classname: '', passwordhash, language: 'en-US' }] }));
const freePort = async () => { const s = createServer().listen(0, '127.0.0.1'); await once(s, 'listening'); const { port } = s.address(); await new Promise(done => s.close(done)); return port; };
const port = await freePort(), backend = `http://127.0.0.1:${port}`, { version } = JSON.parse(await readFile(new URL('../mobile.config.json', import.meta.url)));
let logs = '';
const child = spawn(process.execPath, ['server.js'], { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, PORT: String(port), NODE_ENV: 'development', BUIO_JSON_DB_FILE: fixture, SCIENCE_INQUIRY_MEDIA_DIR: path.join(temporary, 'media'),
    SUPABASE_DB_URL: '', SUPABASE_URL: '', SUPABASE_SECRET_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '', HIDDEN_MODULES: '', MOCK_AUTH: '0', REQUEST_METRICS_SAMPLE_RATE: '0' } });
for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { logs += data; });

// Pages of our own, on their own address: the page for no connection, safe areas and the joystick.
const www = new URL('../www/', import.meta.url);
const PAGES = {
  '/insets': '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><style>.probe{padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}</style><div class="probe">safe areas</div><input style="font-size:12px">',
  '/late.css': '.late{padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}',
  '/pet': `<!doctype html><body><div class="pet-shell"><div data-stick style="position:fixed;left:40px;bottom:60px;width:110px;height:110px;border-radius:50%;background:#0002"></div></div>
    <script>const s=document.querySelector('[data-stick]');window.moves=[];s.addEventListener('pointerdown',e=>{s.setPointerCapture(e.pointerId);const b=s.getBoundingClientRect();window.centre=[b.x+b.width/2,b.y+b.height/2]});s.addEventListener('pointermove',e=>window.moves.push([e.clientX,e.clientY]));s.addEventListener('pointerup',()=>{window.ended=true})</script>`
};
let awakeBackend = false;
const own = createServer(async (request, response) => {
  const name = new URL(request.url, 'http://x').pathname;
  if (name === '/health/live') { if (awakeBackend) response.end('ok'); else response.destroy(); return; }
  if (name === '/settings.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(`window.BuiOAppSettings={backendUrl:'http://127.0.0.1:1',backupUrl:'http://127.0.0.1:${own.address().port}',reviewUrl:'http://localhost:${own.address().port}'}`); return; }
  response.setHeader('Content-Type', name.endsWith('.css') ? 'text/css' : name.endsWith('.js') ? 'text/javascript' : name.endsWith('.png') ? 'image/png' : 'text/html; charset=utf-8');
  if (PAGES[name]) { response.end(PAGES[name]); return; }
  try { response.end(await readFile(new URL('.' + name, www))); } catch { response.writeHead(name.includes('.') ? 404 : 200).end('<h1>' + name + '</h1>'); }
}).listen(0, '127.0.0.1');
await once(own, 'listening');
const local = `http://127.0.0.1:${own.address().port}`;

// The phone's side: it keeps what the page posts and answers as BuiONative.swift does.
const phone = ({ android }) => {
  window.posts = [];
  const agreed = () => JSON.parse(localStorage.getItem('test-consents') || '[]');
  const native = body => {
    window.posts.push({ channel: 'native', ...body });
    if (body.consent === 'give') localStorage.setItem('test-consents', JSON.stringify([...agreed(), body.key]));
    // Two files that every page of the app sees, on the platform and on the app's own page.
    if (body.store === 'write') window.testStore(body.name, body.text).then(() => window.BuiOStored(body.id, true), () => window.BuiOStored(body.id, false));
    if (body.store === 'read' && window.testStore) window.testStore(body.name).then(text => window.BuiOStored(body.id, text));
    if (body.consent === 'read') setTimeout(() => window.BuiOAnswer(body.id, agreed().includes(body.key)), 20);
  };
  const layout = body => window.posts.push({ channel: 'layout', ...body });
  if (android) { window.buioLayout = { postMessage: text => layout(JSON.parse(text)) }; window.buioNative = { postMessage: text => native(JSON.parse(text)) }; }
  else Object.defineProperty(window, 'webkit', { configurable: true, value: { messageHandlers: { buioLayout: { postMessage: layout }, buioNative: { postMessage: native } } } });
};
const layout = page => page.evaluate(() => { const { channel, ...last } = window.posts.filter(post => post.channel === 'layout').at(-1) || {}; return last; });
const wait = (page, test, argument) => page.waitForFunction(test, argument, { timeout: 15000 });
const PLAIN = { landscape: false, immersive: false, lightStatus: false, background: '#fffdf8', awake: false, swipeBack: true };
const until = async (test, what) => { for (let i = 0; !test(); i++) { if (i > 150) throw Error('waited for ' + what); await new Promise(done => setTimeout(done, 100)); } };
const checks = [];
const check = async (name, work) => { await work(); checks.push(name); console.log('ok  ' + name); };
const browsers = [];

try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(backend + '/health/live')).ok) break; } catch { /* starting */ }
    if (i > 200 || child.exitCode !== null) throw Error('The test server did not start: ' + logs.slice(-1500));
    await new Promise(done => setTimeout(done, 200));
  }
  await check('privacy and support open without signing in', async () => {
    for (const address of ['/privacy', '/support', '/privacy?lang=en', '/support?lang=en']) {
      const answer = await fetch(backend + address, { redirect: 'manual' }); assert.equal(answer.status, 200, address); assert.match(await answer.text(), /<main>/);
    }
  });
  for (const [engine, type] of [['webkit', webkit], ['chromium', chromium]]) {
    const browser = await type.launch({ headless: true }); browsers.push(browser);
    const open = async ({ who, android = false, viewport = { width: 390, height: 844 }, locale = 'zh-HK', files } = {}) => {
      const context = await browser.newContext({ baseURL: backend, viewport, hasTouch: true, locale, userAgent: `Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 BuiOApp/${version}` });
      if (files) await context.exposeFunction('testStore', (name, text) => { if (typeof text === 'string') { if (files.full) throw Error('disk full'); if (text) files[name] = text; else delete files[name]; } return files[name] || ''; });
      await context.addInitScript(phone, { android });
      await context.addInitScript({ path: fileURLToPath(new URL('runtime.js', www)) });
      if (who) assert.equal((await context.request.post('/api/auth/login', { data: { studentId: who, password: word } })).status(), 200);
      const page = await context.newPage(); page.faults = []; page.on('pageerror', error => page.faults.push(error.message));
      return page;
    };

    await check(engine + ': both date pickers stay within their grid fields and stack on phones', async () => {
      const page = await open();
      await page.route('**/homework', route => route.fulfill({contentType:'text/html',body:`<!doctype html>
        <style>body{margin:28px} .filters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
        .field{display:grid;min-width:0} input{width:100%;padding:10px 12px;border:1px solid;box-sizing:content-box;font-size:12px}</style>
        <div class="filters"><div class="field"><input type="date" value="2026-09-01"></div>
        <div class="field"><input type="date" value="2026-11-01"></div></div>`}));
      await page.goto('/homework');
      await page.waitForSelector('html[data-buio-app]');
      for (const width of [320,402,699,700,820,1032]) {
        await page.setViewportSize({width,height:844});
        const dates = await page.locator('input').evaluateAll(inputs => inputs.map(input=>{
          const box=input.getBoundingClientRect(),field=input.parentElement.getBoundingClientRect();
          return {width:box.width,top:box.top,inside:box.left>=field.left-1 && box.right<=field.right+1,
            font:parseFloat(getComputedStyle(input).fontSize),value:input.value};
        }));
        assert.deepEqual(dates.map(d=>d.value),['2026-09-01','2026-11-01']);
        assert.ok(dates.every(d=>d.inside && d.font>=16 && (width>=700 || d.width>=width-60)),String(width));
        assert.equal(dates[0].top===dates[1].top,width>=700);
      }
      await page.context().close();
    });

    await check(engine + ': warm web login and home stay visible in the app with native demo-school switch', async () => {
      const page = await open();
      await page.goto('/');
      await page.locator('#loginForm').waitFor({ state: 'visible' });
      const demoBtn = page.locator('[data-buio-demo-switch]');
      await demoBtn.waitFor({ state: 'visible' });
      await demoBtn.click();
      await wait(page, () => window.posts.some(p => p.demo === 'open'));
      // Typing a review account ID on the school login wakes the demo school without leaking password.
      await page.locator('#userIdInput').fill('REVIEW-TEACHER');
      await page.locator('#passwordInput').fill('secret-review');
      await page.locator('#loginForm button[type="submit"]').click();
      assert.equal(await page.locator('#passwordInput').inputValue(), '');
      assert.equal(await page.evaluate(() => window.posts.filter(p => p.demo === 'open').length), 2);
      assert.equal(await page.evaluate(() => JSON.stringify(window.posts).includes('secret-review')), false);
      // Normal student login stays on the authentic warm web home screen (no native overlay hijacking).
      await page.locator('#userIdInput').fill('APPSTUDENT');
      await page.locator('#passwordInput').fill(word);
      await page.locator('#loginForm button[type="submit"]').click();
      await page.locator('.home-hello').waitFor({ state: 'visible' });
      assert.equal(await page.evaluate(() => window.posts.some(p => 'shell' in p)), false);
      await page.close();
    });

    await check(engine + ': a page is upright with dark status text on the cream bar', async () => {
      const page = await open({ who: 'APPSTUDENT' });
      for (const address of ['/', '/math', '/games', '/homework']) {
        await page.goto(address); await wait(page, () => window.posts.some(post => post.channel === 'layout'));
        const bar = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--app-bar-color').trim()); // a page may name its own bar
        assert.deepEqual(await layout(page), { ...PLAIN, background: bar || PLAIN.background }, address);
        assert.equal(await page.evaluate(() => window.BuiOMobile.version), version);
      }
      await page.goto('/'); await page.evaluate(() => window.BuiOApplyInsets({ top: 59, right: 0, bottom: 34, left: 0 }));
      assert.equal(await page.evaluate(() => Math.round(document.querySelector('[data-buio-status-shield]').getBoundingClientRect().height)), 59);
      await page.screenshot({ path: path.join(output, engine + '-home.png') });
      await page.evaluate(() => window.BuiOMobile.openSettings());
      assert.deepEqual(await page.evaluate(() => window.posts.at(-1)), { channel: 'native', open: 'settings' });
      await page.context().close();
    });

    await check(engine + ': data-app-stay only switches the swipe back off, until it goes or a new page opens', async () => {
      const page = await open({ who: 'APPTEACHER' }); await page.goto('/homework'); await wait(page, () => window.posts.some(post => post.channel === 'layout'));
      const before = await layout(page), looks = () => page.evaluate(() => [document.documentElement.dataset.buioLayout, document.documentElement.dataset.buioImmersive]); assert.equal(before.swipeBack, true); const shown = await looks();
      const stay = on => page.evaluate(on => document.documentElement.toggleAttribute('data-app-stay', on), on);
      await stay(true); await wait(page, () => window.posts.at(-1).swipeBack === false); assert.deepEqual(await layout(page), { ...before, swipeBack: false }); assert.deepEqual(await looks(), shown);
      await stay(false); await wait(page, () => window.posts.at(-1).swipeBack === true); assert.deepEqual(await layout(page), before);
      await stay(true); await wait(page, () => window.posts.at(-1).swipeBack === false);
      await page.goto('/math'); await wait(page, () => window.posts.some(post => post.channel === 'layout')); assert.equal((await layout(page)).swipeBack, true);
      await page.context().close();
    });

    await check(engine + ': only the play attribute turns the phone, and taking it away turns it back', async () => {
      const page = await open({ who: 'APPSTUDENT' });
      for (const address of ['/game/', '/tower-defense/', '/arcade/']) {
        const answer = await page.goto(address); if (answer.status() !== 200) throw Error(address + ' ' + answer.status());
        await wait(page, () => window.posts.some(post => post.channel === 'layout'));
        const lobby = await layout(page); assert.equal(lobby.landscape, false, address + ' join screen stays upright'); assert.equal(lobby.immersive, false, address);
        const set = value => page.evaluate(value => value === null ? document.documentElement.removeAttribute('data-app-play') : document.documentElement.setAttribute('data-app-play', value), value);
        await set('landscape'); await wait(page, () => window.posts.at(-1).landscape === true);
        assert.deepEqual(((await layout(page)).immersive), true); assert.equal((await layout(page)).awake, true);
        await set('any'); await wait(page, () => window.posts.at(-1).landscape === false); assert.equal((await layout(page)).immersive, true);
        await set(null); await wait(page, () => window.posts.at(-1).immersive === false); assert.equal((await layout(page)).landscape, false);
      }
      await page.evaluate(() => document.documentElement.setAttribute('data-app-dark', '#2a2142')); await wait(page, () => window.posts.at(-1).lightStatus === true);
      assert.equal((await layout(page)).background, '#2a2142');
      await page.context().close();
    });

    await check(engine + ': the question about AI services comes once for each account, and "no" leads home', async () => {
      const page = await open({ who: 'APPSTUDENT' }), dialog = page.locator('[data-buio-consent=""]');
      await page.goto('/online-homework'); await dialog.waitFor(); await page.waitForTimeout(700);
      assert.match(await dialog.innerText(), /Cloudflare[\s\S]*Microsoft Azure/);
      await page.screenshot({ path: path.join(output, engine + '-consent-zh.png') });
      await dialog.locator('.buio-consent-no').click(); await page.waitForURL(backend + '/');
      await page.goto('/online-homework'); await dialog.locator('.buio-consent-yes').click(); await dialog.waitFor({ state: 'detached' });
      await page.reload(); await wait(page, () => window.posts.some(post => post.consent === 'read')); await page.waitForTimeout(600);
      assert.equal(await page.locator('[data-buio-consent]').count(), 0, 'not asked again');
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('test-consents'))), ['v3:online-homework:APPSTUDENT']); await page.context().close();
      const teacher = await open({ who: 'APPTEACHER', viewport: { width: 320, height: 568 } });
      await teacher.goto('/ai-chat'); const english = teacher.locator('[data-buio-consent=""]'); await english.waitFor(); await teacher.waitForTimeout(700);
      assert.match(await english.innerText(), /OpenRouter[\s\S]*Google[\s\S]*Exa/);
      await teacher.screenshot({ path: path.join(output, engine + '-consent-en-320.png') });
      const box = await english.boundingBox(); assert.ok(box.x >= 0 && box.x + box.width <= 320 && box.y >= 0 && box.y + box.height <= 568, 'fits the smallest phone ' + JSON.stringify(box));
      await teacher.screenshot({ path: path.join(output, engine + '-consent-en-320.png') }); await teacher.context().close();
    });

    await check(engine + ': the page is covered until the account is known, and asked when the check fails', async () => {
      const page = await open({ who: 'APPTEACHER' }); let answer, mode = 'slow';
      await page.route('**/api/auth/me', async route => {
        if (mode === 'slow') { await new Promise(done => { answer = done; }); await route.continue(); } else if (mode === 'broken') await route.fulfill({ status: 500, body: 'no' }); else await route.abort();
      });
      await page.goto('/online-homework/teacher.html', { waitUntil: 'domcontentloaded' }); await page.locator('[data-buio-consent="checking"][open]').waitFor();
      await page.waitForTimeout(700);
      const top = () => page.evaluate(() => Boolean(document.elementFromPoint(innerWidth / 2, innerHeight / 3)?.closest('[data-buio-consent]')));
      assert.equal(await top(), true, 'nothing under it can be touched');
      for (let i = 0; i < 5; i++) await page.keyboard.press('Escape');
      await page.locator('[data-buio-consent="checking"][open]').waitFor(); assert.equal(await top(), true, 'Escape does not open the page');
      for (const how of ['broken', 'lost']) {
        mode = how; answer?.(); await page.goto('/online-homework/teacher.html', { waitUntil: 'domcontentloaded' });
        const dialog = page.locator('[data-buio-consent=""]'); await dialog.waitFor();
        assert.match(await dialog.innerText(), /Pupils: [\s\S]*Cloudflare[\s\S]*Teachers: [\s\S]*OpenRouter[\s\S]*Z\.ai[\s\S]*NVIDIA/, how);
        for (let i = 0; i < 5; i++) await page.keyboard.press('Escape');
        await page.waitForTimeout(100); assert.equal(await dialog.evaluate(node => node.open), true, 'still asked after Escape');
        await dialog.locator('.buio-consent-yes').click(); await dialog.waitFor({ state: 'detached' });
        assert.equal(await page.evaluate(() => window.posts.some(post => post.consent === 'give')), false, 'an answer without an account is not kept');
      }
      await page.context().close();
    });

    await check(engine + ': the script stops inside a frame of a page', async () => {
      const page = await open({ who: 'APPSTUDENT' }); await page.goto('/math');
      const inside = await page.evaluate(async () => {
        const frames = [['srcdoc', '<!doctype html><p>game</p>'], ['src', '/support']].map(([name, value]) => { const frame = document.createElement('iframe'); if (name === 'srcdoc') frame.setAttribute('sandbox', 'allow-scripts allow-same-origin'); frame[name] = value; document.body.append(frame); return frame; });
        await Promise.all(frames.map(frame => new Promise(done => { frame.onload = done; })));
        return frames.map(frame => [typeof frame.contentWindow.BuiOMobile, frame.contentDocument.documentElement.hasAttribute('data-buio-app')]);
      });
      assert.deepEqual(inside, [['undefined', false], ['undefined', false]]); assert.deepEqual(page.faults, []);
      await page.context().close();
    });

    await check(engine + ': printing goes to the shell with the title of the page, and paper has no margin for a status bar', async () => {
      const page = await open({ who: 'APPTEACHER' }); await page.goto('/math'); await wait(page, () => window.posts.length);
      await page.evaluate(() => { document.title = '工作紙 1'; window.BuiOApplyInsets({ top: 59, right: 0, bottom: 34, left: 0 }); window.print(); });
      assert.deepEqual(await page.evaluate(() => window.posts.filter(post => 'print' in post)), [{ channel: 'native', print: '工作紙 1' }]);
      await page.emulateMedia({ media: 'print' });
      assert.equal(await page.evaluate(() => getComputedStyle(document.body).paddingTop), '0px');
      assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('[data-buio-status-shield]')).display), 'none');
      await page.context().close();
    });

    await check(engine + ': "AI Help" asks before the first press reaches the page, and only then', async () => {
      const page = await open({ who: 'APPSTUDENT' }); await page.goto('/math');
      await page.evaluate(() => localStorage.setItem('test-consents', JSON.stringify(['v4:rescue:APPSTUDENT'])));
      const dialog = page.locator('[data-buio-consent=""]'); await page.waitForTimeout(600); assert.equal(await page.locator('[data-buio-consent]').count(), 0, 'the page itself asks nothing');
      // The same parts as shared/rescue.js makes; the real one needs an exercise on the screen.
      await page.evaluate(() => { document.getElementById('buio-rescue')?.remove(); const host = document.createElement('div'); host.id = 'buio-rescue'; host.innerHTML = '<button type="button" class="launch" aria-expanded="false" style="position:fixed;left:20px;top:200px;z-index:999">AI</button>'; document.body.append(host); window.presses = 0; host.firstChild.onclick = () => { window.presses++; }; });
      const press = () => page.locator('#buio-rescue .launch').click(), presses = () => page.evaluate(() => window.presses);
      await press(); await dialog.waitFor(); assert.match(await dialog.innerText(), /AI救救我[\s\S]*Cloudflare/); assert.equal(await presses(), 0);
      await dialog.locator('.buio-consent-no').click(); await dialog.waitFor({ state: 'detached' }); assert.equal(await presses(), 0); assert.match(page.url(), /math/, 'a "no" stays on the page');
      await press(); await dialog.waitFor(); await dialog.locator('.buio-consent-yes').click(); await wait(page, () => window.presses === 1);
      await press(); assert.equal(await presses(), 2);
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('test-consents'))), ['v4:rescue:APPSTUDENT','v5:rescue:APPSTUDENT']);
      await page.context().close();
    });

    await check(engine + ': safe areas reach early and late styles, fields are 16px, zoom stays possible', async () => {
      const page = await open(); await page.goto(local + '/insets');
      await page.evaluate(() => window.BuiOApplyInsets({ top: 9, right: 8, bottom: 7, left: 6 }));
      const padding = selector => page.evaluate(selector => { const css = getComputedStyle(document.querySelector(selector)); return [css.paddingTop, css.paddingRight, css.paddingBottom, css.paddingLeft].join(' '); }, selector);
      assert.equal(await padding('.probe'), '9px 8px 7px 6px');
      await page.evaluate(() => new Promise(done => { const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = '/late.css'; link.onload = () => setTimeout(done, 50); document.head.append(link); const node = document.createElement('div'); node.className = 'late'; document.body.append(node); }));
      assert.equal(await padding('.late'), '9px 8px 7px 6px');
      assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('input')).fontSize), '16px');
      assert.doesNotMatch(await page.evaluate(() => document.querySelector('meta[name=viewport]').content), /maximum-scale|user-scalable/);
      await page.context().close();
    });

    await check(engine + ': the joystick comes to the finger and goes back', async () => {
      const page = await open(); await page.goto(local + '/pet'); await wait(page, () => document.querySelector('[data-buio-status-shield]'));
      const stick = page.locator('[data-stick]'), before = await stick.boundingBox(), x = before.x + 75, y = before.y + 40;
      await page.mouse.move(x, y); await page.mouse.down();
      const centre = await page.evaluate(() => window.centre); assert.ok(Math.abs(centre[0] - x) < 1 && Math.abs(centre[1] - y) < 1, String(centre));
      await page.mouse.move(x + 30, y - 20); await page.mouse.up();
      assert.equal(await page.evaluate(() => window.ended && window.moves.length > 0), true);
      assert.deepEqual(await stick.boundingBox(), before); await page.context().close();
    });

    // Playwright's WebKit has window.webkit itself; only Chromium stands for Android.
    if (engine === 'chromium') await check(engine + ': Android gets text messages, and no row for settings it does not have', async () => {
      const page = await open({ who: 'APPSTUDENT', android: true });
      await page.goto('/math'); await wait(page, () => window.posts.length);
      assert.equal((await layout(page)).landscape, false); assert.equal(await page.evaluate(() => window.BuiOMobile.openSettings), undefined);
      await page.context().close();
    });

    await check(engine + ': AI Help sends only the declared fields after consent on a real exercise', async () => {
      const page = await open({ who: 'APPSTUDENT', viewport: { width: 1180, height: 820 } });
      const requests = [];
      await page.route('**/api/ai-chat/screen-hints', route => {
        requests.push(route.request().postDataJSON());
        return route.fulfill({ json: { success: true, steps: [] } });
      });
      await page.route('**/api/online-homework/mine/demo', route => route.fulfill({ json: { success:true, homework: { id:'demo',
        content:{ title:'閱讀', subject:'chinese', passage:{ text:'小鳥在樹上唱歌。' }, questions:[{ id:'q1', type:'short', prompt:'小鳥在做甚麼？' }] } } } }));
      await page.goto('/online-homework#edit/demo');
      await page.locator('.buio-consent-yes').click();
      await page.locator('textarea[data-value]').fill('唱歌');
      assert.equal(new URL(page.url()).hash, '#demo');
      const help = page.locator('#buio-rescue .launch');
      await help.click();
      await page.locator('.buio-consent-no').click();
      assert.equal(requests.length, 0);
      await help.click();
      await page.locator('.buio-consent-yes').click();
      await until(() => requests.length, 'vision request');
      assert.deepEqual(Object.keys(requests[0]).sort(), ['english','snapshot','subject']);
      assert.equal(requests[0].subject, 'homework');
      assert.match(requests[0].snapshot, /^data:image\/jpeg;base64,/);
      await writeFile(path.join(output, engine + '-rescue-request.jpg'), Buffer.from(requests[0].snapshot.split(',')[1], 'base64'));
      await page.context().close();
    });

    await check(engine + ': the tablet keeps square ruling and handwriting across rotation', async () => {
      const page = await open({ who: 'APPSTUDENT', viewport: { width: 1024, height: 768 } });
      await page.goto('/quiz.html');
      await page.locator('.ml-paper').click();
      await page.locator('#grid-toggle-btn').click();
      const paper = await page.locator('#scratchpad').boundingBox();
      await page.mouse.move(paper.x + 48, paper.y + 32);
      await page.mouse.down();
      await page.mouse.move(paper.x + 98, paper.y + 80, { steps: 6 });
      await page.mouse.up();
      for (const [width, height] of [[820, 1180], [390, 844], [1180, 820]]) {
        await page.setViewportSize({ width, height });
        await wait(page, () => [...document.querySelectorAll('.sketchpad-surface canvas')].every(c =>
          c.width === c.clientWidth && c.height === c.clientHeight && c.width > 0 && c.height > 0));
        assert.deepEqual(await page.locator('.sketchpad-surface canvas').evaluateAll(layers => layers.map(c =>
          c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(v => v))), [true, true]);
      }
      await page.locator('#clear-canvas-btn').click();
      await page.setViewportSize({ width: 820, height: 1180 });
      await wait(page, () => document.getElementById('scratchpad').width === 820);
      assert.equal(await page.locator('#scratchpad').evaluate(c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(v => v)), false);
      await page.context().close();
    });

    await check(engine + ': guided maths hint opens without colliding with the question or keypad on phone and iPad', async () => {
      const page = await open({ who: 'APPSTUDENT', viewport: { width: 320, height: 568 } });
      await page.goto('/quiz.html');
      await page.evaluate(() => localStorage.setItem('test-consents', JSON.stringify(['v5:rescue:APPSTUDENT'])));
      await page.locator('#buio-rescue .launch').click();
      await page.locator('.rg-panel').waitFor({ state: 'visible' });
      const overlap = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
      for (const [width, height] of [[320, 568], [390, 844], [820, 1180], [1180, 820]]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(150);
        const boxes = await page.evaluate(() => {
          const rect = sel => { const r = document.querySelector(sel).getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, height: r.height }; };
          return { text: rect('#question-text'), prompt: rect('.quiz-prompt'), hint: rect('.rg-panel'), keys: rect('.answer-entry'), wide: document.documentElement.scrollWidth - innerWidth };
        });
        assert.ok(boxes.wide <= 1, `${width}x${height} scrolls sideways by ${boxes.wide}`);
        assert.ok(boxes.prompt.height >= 120, `${width}x${height} prompt crushed: ${boxes.prompt.height}`);
        assert.equal(overlap(boxes.text, boxes.hint), false, `${width}x${height} prompt overlaps hint`);
        assert.equal(overlap(boxes.prompt, boxes.keys), false, `${width}x${height} prompt overlaps keypad`);
        assert.equal(overlap(boxes.hint, boxes.keys), false, `${width}x${height} hint overlaps keypad`);
      }
      await page.context().close();
    });

    await check(engine + ': pupil photo is optional and is sent only with the intended question', async () => {
      const page = await open({ who: 'APPPHOTO' });
      const requests = [];
      await page.route('**/api/ai-chat/', route => route.fulfill({ json: { success:true, role:'student', account:'APPPHOTO', ready:true, chats:[], most:1000, left:5 } }));
      await page.route('**/api/ai-chat/send', route => {
        requests.push(route.request().postDataJSON());
        return route.fulfill({contentType:'text/event-stream',body:'data: {"chat":{"id":"mock","title":"Test"}}\n\ndata: {"text":"OK"}\n\ndata: {"done":true}\n\n'});
      });
      await page.goto('/ai-chat');
      await page.locator('.buio-consent-yes').click();
      const file = path.join(output, engine + '-rescue-request.jpg');
      const ideas = page.locator('.starts [data-start]');
      assert.deepEqual(await ideas.evaluateAll(nodes => nodes.map(n => n.dataset.start)), ['hint','picture','why','word','write','practice']);
      for (const [id, sample] of Object.entries({ hint:'24', why:'四季', word:'because', write:'難忘的一天', practice:'乘數表' })) {
        await page.locator('[data-start="' + id + '"]').click();
        const draft = await page.locator('#text').inputValue();
        assert.ok(draft.includes(sample));
        assert.doesNotMatch(draft, /成績|姓名|查閱|欠交|全班/);
      }
      await page.locator('#text').fill('');
      const chooser = page.waitForEvent('filechooser');
      await page.locator('[data-start="picture"]').click();
      await (await chooser).setFiles(file);
      await page.locator('#dropPhoto').click();
      assert.equal(requests.length, 0);
      await page.locator('#choosePhoto').setInputFiles(file);
      await page.locator('#coverPhoto').click();
      await page.locator('[data-do="cancel"]').click();
      await page.locator('#go').click();
      await page.locator('.answer').first().waitFor();
      assert.equal(requests[0].pictures.length, 1);
      assert.ok(requests[0].pictures[0].startsWith('data:image/jpeg;base64,'));
      await page.locator('#text').fill('再給我一個提示');
      await page.locator('#go').click();
      await until(() => requests.length === 2, 'second question');
      assert.equal(requests[1].pictures, undefined);
      assert.deepEqual(page.faults, []);
      await page.context().close();
    });

    await check(engine + ': pupil chat list stays reachable across the tablet breakpoint', async () => {
      const page = await open({ who: 'APPTEACHER', viewport: { width: 820, height: 1180 } });
      const chats = ['one', 'two'].map(id => ({ id, title: id, name: id, updatedAt: new Date().toISOString(), messages: [] }));
      await page.route('**/api/ai-chat/pupils**', route => {
        const chat = chats.find(row => route.request().url().endsWith('/' + row.id));
        return route.fulfill({ json: { success: true, account: 'APPTEACHER', classes: [], open: [], chats, chat } });
      });
      await page.goto('/ai-chat/pupils#one');
      await page.locator('.buio-consent-yes').click();
      await page.locator('#list .now').waitFor({ state: 'attached' });
      await page.locator('#openChats').click();
      await page.locator('#list a[href="#two"]').click();
      await page.waitForURL('**/pupils#two');
      await page.setViewportSize({ width: 880, height: 1024 });
      await page.locator('#list a[href="#one"]').click();
      await page.waitForURL('**/pupils#one');
      assert.deepEqual(page.faults, []);
      await page.context().close();
    });

    await check(engine + ': without a connection the app offers practice and returns to the same page', async () => {
      awakeBackend = false; const page = await open(); await page.goto(local + '/offline.html#/math?topic=3');
      await page.getByText('平台暫時未有回應').waitFor(); await page.getByRole('button', { name: '等候時練習乘法' }).click();
      const answer = await page.evaluate(() => { const [a, b] = document.getElementById('question').textContent.match(/\d+/g).map(Number); return a * b; });
      await page.locator('#choices button', { hasText: new RegExp(`^${answer}$`) }).click(); await page.getByText('答對了！').waitFor();
      awakeBackend = true; await page.evaluate(() => dispatchEvent(new Event('online')));
      await page.getByRole('button', { name: '已連線，返回平台' }).click(); await page.waitForURL(local + '/math?topic=3');
      // Two returns within a minute would go round in circles; after the minute it returns by itself.
      await page.goto(local + '/offline.html#/math?topic=3'); await page.waitForURL(local + '/math?topic=3');
      await page.evaluate(() => sessionStorage.setItem('buio-offline-returned', String(Date.now() - 57000)));
      await page.goto(local + '/offline.html#//example.com/x'); await page.getByText('平台暫時未有回應').waitFor(); await page.waitForURL(local + '/', { timeout: 8000 });
      await page.context().close();
    });

    await check(engine + ': maths kept at home is done without a network and comes back marked, once, for that pupil only', async () => {
      const files = {}, lists = () => JSON.parse(files.lists || 'null'), results = () => JSON.parse(files.results || '{}');
      const db = async () => JSON.parse(await readFile(fixture, 'utf8')).questionLogs.length;
      awakeBackend = false;
      const page = await open({ who: 'APPSTUDENT', files, android: engine === 'chromium' }); await page.goto('/'); await until(() => lists(), 'lists');
      const kept = lists(); assert.equal(kept.owner.name, '試用學生'); assert.equal(kept.sets.length, 5); assert.equal(kept.sets[0].questions.length, 6);
      assert.deepEqual(Object.keys(kept.sets[0].questions[0]).sort(), ['form', 'text'], 'no answer on the device');
      // Offline: all but the last answer, then the app is closed and opened again.
      const offline = async () => { await page.goto('about:blank'); await page.goto(local + '/offline.html#/'); await page.getByRole('button', { name: '做離線練習' }).click(); };
      const solve = async long => {
        for (let box = 0; box < await page.locator('#maths .box').count(); box++) { await page.locator('#maths .box').nth(box).click(); for (let i = 0; i < (long ? 12 : 1); i++) await page.locator('#maths .keys button', { hasText: '7' }).click(); }
        await page.locator('#maths > .main').click();
      };
      await offline(); await page.getByText('試用學生的練習').waitFor(); await page.screenshot({ path: path.join(output, engine + '-offline-choose.png') });
      await page.locator('#choose .row').first().click(); await page.screenshot({ path: path.join(output, engine + '-offline-maths.png') });
      assert.equal(await page.locator('#maths > .main').isDisabled(), true);
      for (let i = 0; i < 5; i++) await solve(i === 0); // the longest answer the keypad takes
      await offline(); await page.getByText('已做 5 題，按此繼續').click(); await solve();
      await page.getByText('下次連線時會自動批改').waitFor(); await page.getByRole('button', { name: '選擇其他練習' }).click(); await page.getByText('已完成，連線後批改').waitFor();
      const typed = results().APPSTUDENT.sets[0].answers[0]; assert.equal(Math.max(...Object.values(typed).filter(value => typeof value === 'string').map(value => value.length)), typed.value ? 9 : 4);
      const own = results().APPSTUDENT; assert.equal(own.sets.length, 1); assert.equal(own.sets[0].answers.length, 6); assert.deepEqual(own.drafts, {});
      // Another pupil signs in on the same iPad: sees neither lists nor results, and nothing is sent.
      const before = await db(), swap = who => page.context().request.post(backend + '/api/auth/login', { data: { studentId: who, password: word } });
      await swap('APPOTHER'); await page.goto('/'); await until(() => lists()?.owner.id === 'APPOTHER', 'the other lists');
      assert.equal(results().APPSTUDENT.sets.length, 1); assert.equal(await db(), before);
      // The first pupil again: sent, marked, shown once.
      await swap('APPSTUDENT'); await page.goto('/'); await page.getByRole('heading', { name: '離線練習批改好了' }).waitFor();
      assert.equal(await page.locator('.buio-marked li').count(), 6); await page.screenshot({ path: path.join(output, engine + '-offline-marked.png') });
      await page.getByRole('button', { name: '知道了' }).click();
      await until(() => lists()?.owner.id === 'APPSTUDENT' && !lists().sets.some(set => set.set === own.sets[0].set), 'new sets');
      assert.equal(await db(), before + 6); assert.equal(results().APPSTUDENT, undefined, 'nothing is left when it was sent and shown');
      const twice = await page.context().request.post(backend + '/api/offline-practice', { data: { owner: 'APPSTUDENT', sets: own.sets } });
      assert.equal((await twice.json()).marked.length, 1); assert.equal(await db(), before + 6, 'a second delivery adds nothing');
      // Signing out takes the lists away.
      await page.evaluate(() => fetch('/api/auth/logout', { method: 'POST' })); await until(() => !files.lists, 'the lists to go');
      assert.deepEqual(page.faults, []); await page.context().close();
    });

    await check(engine + ': a full device never says "saved", and sets begun before the lists were renewed stay', async () => {
      const set = (name, count) => ({ set: name, sealed: 'x', questions: Array.from({ length: count }, (_, i) => ({ text: `${i} + 1`, form: 'number' })) }), files = { lists: JSON.stringify({ owner: { id: 'APPSTUDENT', name: '試用學生' }, at: Date.now(), sets: [set('new', 2)], words: [] }),
        results: JSON.stringify({ APPSTUDENT: { sets: [], words: [], drafts: { one: { ...set('one', 3), answers: [{ value: '1', seconds: 1 }] }, two: { ...set('two', 6), answers: [{ value: '1', seconds: 1 }, { value: '2', seconds: 1 }] } } } }) };
      awakeBackend = false;
      const page = await open({ files }); await page.goto(local + '/offline.html#/'); await page.getByRole('button', { name: '做離線練習' }).click();
      assert.equal(await page.locator('#choose .row').count(), 4); await page.getByText('已做 2 題，按此繼續').waitFor(); await page.getByText('已做 1 題，按此繼續').click();
      const answer = async () => { await page.locator('#maths .keys button', { hasText: '7' }).click(); await page.locator('#maths > .main').click(); };
      files.full = true; await answer(); await page.locator('#maths').getByText('答案還未保存').waitFor(); await page.screenshot({ path: path.join(output, engine + '-offline-full.png') });
      await answer(); await page.getByRole('heading', { name: '未能保存' }).waitFor(); assert.equal(await page.getByText('已經保存').count(), 0);
      await page.getByRole('button', { name: '再試一次' }).click(); await page.waitForTimeout(300); await page.getByRole('heading', { name: '未能保存' }).waitFor();
      files.full = false; await page.getByRole('button', { name: '再試一次' }).click(); await page.getByText('3 題已經保存').waitFor();
      const mine = JSON.parse(files.results).APPSTUDENT; assert.deepEqual(mine.sets.map(one => [one.set, one.answers.length]), [['one', 3]]); assert.deepEqual(Object.keys(mine.drafts), ['two'], 'the other half-done set is still there');
      files.lists = JSON.stringify({ ...JSON.parse(files.lists), sets: [], words: [] });
      await page.reload(); await page.getByRole('button', { name: '做離線練習' }).click();
      await page.getByText('已做 2 題，按此繼續').click();
      await page.locator('#maths .keys').waitFor();
      assert.deepEqual(page.faults, []); await page.context().close();
    });

    await check(engine + ': spelling without a network marks itself, is kept for the teacher, and an app without the files is as before', async () => {
      const item = (n, word, hint, done = false) => ({ item: '00000000-0000-4000-8000-00000000000' + n, word, hint, done, picture: '' });
      const files = { lists: JSON.stringify({ owner: { id: 'APPSTUDENT', name: '試用學生' }, at: Date.now(), sets: [], words: [{ list: '00000000-0000-4000-8000-0000000000aa', title: 'Unit 1 Animals', items: [item(1, 'banana', '香蕉'), item(2, 'cat', '貓'), item(3, 'dog', '狗', true)] }] }) };
      awakeBackend = false;
      const page = await open({ files, viewport: { width: 375, height: 667 } }); await page.goto(local + '/offline.html#/'); await page.getByRole('button', { name: '做離線練習' }).click();
      await page.getByText('2 個生字').click();
      for (const letter of 'banana') await page.locator('#spell .tiles button:enabled', { hasText: letter }).first().click();
      await page.getByText('答對了！').waitFor();
      await page.locator('#spell > .main:enabled').waitFor();
      await page.screenshot({ path: path.join(output, engine + '-offline-spell.png') });
      assert.equal(await page.locator('#spell .slots').innerText().then(text => text.replace(/\s/g, '')), 'banana');
      await page.locator('#spell > .main').click();
      const wrong = await page.locator('#spell .tiles button').evaluateAll(tiles => tiles.findIndex(tile => !'cat'.includes(tile.textContent)));
      files.full = true;
      for (let i = 0; i < 3; i++) await page.locator('#spell .tiles button').nth(wrong).click();
      await page.getByText('記住這個字，下次再試。').waitFor(); await page.locator('#spell > .main').click();
      await page.getByRole('heading', { name: '未能保存' }).waitFor();
      assert.equal(JSON.parse(files.results).APPSTUDENT.words.length, 1);
      files.full = false;
      await page.getByRole('button', { name: '再試一次' }).click();
      await page.getByText('2 個生字答對 1 個').waitFor();
      const words = JSON.parse(files.results).APPSTUDENT.words; assert.deepEqual(words.map(row => row.presses.length), [6, 3]); assert.equal(words[0].presses, 'banana');
      await page.getByRole('button', { name: '選擇其他練習' }).click(); await page.getByText('已完成，可以溫習').waitFor();
      // Everything fits a small phone, upright and sideways, and can be pressed.
      for (const size of [{ width: 320, height: 568 }, { width: 375, height: 667 }, { width: 667, height: 375 }]) {
        await page.setViewportSize(size); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, JSON.stringify(size));
        const small = await page.locator('main:not([hidden]) button:visible').evaluateAll(all => all.map(node => node.getBoundingClientRect()).filter(box => box.width < 44 || box.height < 44).length); assert.equal(small, 0);
      }
      assert.deepEqual(page.faults, []); await page.context().close();
      const old = await open(); await old.goto(local + '/offline.html#/'); await old.waitForTimeout(3000);
      assert.equal(await old.getByRole('button', { name: '做離線練習' }).isVisible(), false); await old.getByRole('button', { name: '等候時練習乘法' }).waitFor(); await old.context().close();
      // Practice from the demonstration school goes back there.
      const shown = await open({ files: { lists: JSON.stringify({ ...JSON.parse(files.lists), demo: true }) } }); await shown.goto(local + '/offline.html#/'); await shown.getByRole('button', { name: '做離線練習' }).waitFor();
      awakeBackend = true; await shown.evaluate(() => dispatchEvent(new Event('online'))); await shown.waitForURL(local.replace('127.0.0.1', 'localhost') + '/'); await shown.context().close();
    });
  }
  console.log(`${checks.length} checks passed`);
} catch (error) { process.exitCode = 1; console.error(error); await writeFile(path.join(output, 'server.log'), logs); } finally {
  setTimeout(() => process.exit(process.exitCode ?? 0), 10000).unref();
  await Promise.all(browsers.map(browser => browser.close().catch(() => {})));
  own.closeAllConnections(); own.close(); child.kill();
}
