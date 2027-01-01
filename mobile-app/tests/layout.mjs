// node tests/layout.mjs [first part of an id, or several with commas] [--part 1/3] [--small] [--list]
// The rules of docs/app-release-standard.md that a computer can judge, for every page and role of
// pages.mjs on a phone (390x844; --small: 320x568): no script error, no sideways scrolling, a bar with a
// way back and a title, every drop-down list opens the app's own sheet, nothing to press smaller than 44x44.
// Ends with 1 when a page breaks a rule. Each of three parts takes well under a minute.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pages } from './pages.mjs';

// The platform's first page has tabs instead of a way back; the room fills the screen and has its own arrow.
const NO_BAR = { home: 'the start page', 'pet/student': 'a full-screen room with .pet-exit' };

const root = fileURLToPath(new URL('../../', import.meta.url)), require = createRequire(path.join(root, 'package.json'));
const { chromium } = require('playwright'), bcrypt = require('bcryptjs'), { version } = JSON.parse(await fs.readFile(new URL('../mobile.config.json', import.meta.url)));
const args = process.argv.slice(2), option = name => args[args.indexOf(name) + 1], only = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--part');
const [part, parts] = args.includes('--part') ? option('--part').split('/').map(Number) : [1, 1];
if (!(part >= 1 && part <= parts)) throw Error('Use --part 1/3');
const jobs = pages.filter(j => !only || only.split(',').some(name => j.id.startsWith(name))).filter((_, i) => i % parts === part - 1);
const screen = args.includes('--small') ? { width: 320, height: 568 } : { width: 390, height: 844 };

const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'buio-layout-')), file = path.join(temporary, 'db.json'), passwordhash = bcrypt.hashSync('layout-only', 4);
const users = [...Array.from({ length: 6 }, (_, i) => ({ studentid: 'S' + (i + 1), name: '試用學生' + (i + 1), role: 'student', classname: 'P4', classno: i + 1 })), { studentid: 'T1', name: '試用老師', role: 'teacher', classname: '' }];
await fs.writeFile(file, JSON.stringify({ users: users.map(user => ({ ...user, passwordhash, language: 'zh-HK' })), studentStats: [], questionLogs: [], _logId: 0,
  platformSettings: { aiChatRules: { pupil: { classes: ['P4'], updatedAt: '2026-12-01T00:00:00.000Z' } } } })); // so that the pupil's AI page opens
const port = await new Promise(done => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); }), base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['--require','./mobile-app/tests/language-fixture.cjs','server.js'], { cwd: root, windowsHide: true, stdio: ['ignore','ignore','inherit'], env: { ...process.env, PORT: String(port), NODE_ENV: 'development', MOCK_AUTH: '0', BUIO_JSON_DB_FILE: file,
  SCIENCE_INQUIRY_MEDIA_DIR: path.join(temporary, 'media'), SUPABASE_DB_URL: '', SUPABASE_URL: '', SUPABASE_SECRET_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '', HIDDEN_MODULES: '', ADMIN_PASSWORD: 'layout-only', REQUEST_METRICS_SAMPLE_RATE: '0' } });

/** Runs in the page: what breaks a rule, in words. */
function judge(needsBar) {
  const faults = [], shown = e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }); };
  const name = e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.classList[0] ? '.' + e.classList[0] : '') + (e.classList[0] ? '' : `“${(e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 12)}”`)).slice(0, 46);
  const wide = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth;
  if (wide > 1) faults.push(`scrolls ${wide}px sideways`);
  const inert = e => Boolean(e.closest('[inert], [aria-hidden="true"]'));
  // The core file lets presses pass through its own lists and opens a sheet; any other opens the system's list.
  const lists = [...document.querySelectorAll('select')].filter(e => shown(e) && !inert(e)), own = e => getComputedStyle(e).pointerEvents === 'none' && !e.multiple && e.size <= 1;
  const native = lists.filter(e => !own(e));
  if (native.length) faults.push('native list: ' + native.map(name).join(', '));
  lists.find(e => own(e) && !e.disabled && e.options.length)?.setAttribute('data-layout-try', '');
  if (needsBar) {
    const bar = [...document.querySelectorAll('[data-app-bar], .bui-bar, .teacher-header')].filter(shown).find(e => e.getBoundingClientRect().top < 120);
    if (!bar) faults.push('no bar on ' + location.pathname + ': ' + document.body.innerText.trim().replace(/\s+/g, ' ').slice(0, 70));
    else {
      const press = [...bar.querySelectorAll('a[href], button')].filter(shown), edge = bar.getBoundingClientRect().left;
      if (!press.some(e => e.getBoundingClientRect().left - edge < 24)) faults.push('no way back at the start of the bar');
      const title = [...bar.querySelectorAll('[data-app-title], .bui-title, h1, h2, strong, b')].find(e => shown(e) && e.textContent.trim());
      if (!title) faults.push('no title in the bar');
    }
  }
  const small = [...document.querySelectorAll('a[href], button, [role="button"], [role="tab"], [role="switch"], input:not([type="hidden"]), textarea, summary')].filter(e => {
    if (!shown(e) || inert(e) || e.disabled) return false;
    if (e.matches('a') && getComputedStyle(e).display === 'inline') return false; // a word in a sentence
    // A box or a slider is pressed on its label or along its track; an enlarged ::before or ::after counts too.
    const area = e.matches('input') && e.closest('label') || e, r = area.getBoundingClientRect(), extra = [0, 0];
    for (const part of ['::before', '::after']) { const more = getComputedStyle(e, part); if (more.position === 'absolute' && more.content !== 'none') { extra[0] = Math.max(extra[0], parseFloat(more.width) || 0); extra[1] = Math.max(extra[1], parseFloat(more.height) || 0); } }
    if (e.matches('input[type="range"]')) return Math.max(r.height, extra[1]) < 24;
    return Math.max(r.width, extra[0]) < 43.5 || Math.max(r.height, extra[1]) < 43.5;
  });
  if (small.length) faults.push(`${small.length} too small to press: ` + small.slice(0, 5).map(e => { const r = e.getBoundingClientRect(); return `${name(e)} ${Math.round(r.width)}x${Math.round(r.height)}`; }).join(', '));
  return faults;
}

const failed = [], started = Date.now();
let browser;
try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(base + '/health/live')).ok) break; } catch { /* starting */ }
    if (i > 150) throw Error('The test server did not start');
    await new Promise(done => setTimeout(done, 200));
  }
  browser = await chromium.launch({ headless: true });
  const contexts = {};
  for (const [role, studentId] of [['student', 'S1'], ['teacher', 'T1']]) {
    const context = contexts[role] = await browser.newContext({ baseURL: base, viewport: screen, hasTouch: true, isMobile: true, deviceScaleFactor: 1, locale: 'zh-HK',
      userAgent: `Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 BuiOApp/${version}` });
    await context.addInitScript({ path: path.join(root, 'mobile-app/www/runtime.js') });
    if (!(await context.request.post('/api/auth/login', { data: { studentId, password: 'layout-only' } })).ok()) throw Error('Login failed: ' + role);
    if (role === 'teacher') await context.request.post('/api/auth/unlock-admin', { data: { password: 'layout-only' } });
  }
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < jobs.length) {
      const job = jobs[next++], label = `${job.id}/${job.role}`, page = await contexts[job.role].newPage(), errors = [];
      page.on('pageerror', error => errors.push('script error: ' + error.message.slice(0, 140)));
      if (['chinese','english'].includes(job.id)) page.on('response', res => {
        if (res.status() >= 400 && new URL(res.url()).pathname.startsWith('/api/'+job.id+'/')) errors.push('language API returned '+res.status());
      });
      let faults;
      try {
        await page.goto(job.path, { waitUntil: 'load', timeout: 25000 });
        await page.waitForTimeout(1500);
        await page.waitForFunction(() => !/^正在載入[….]*$/.test(document.body.innerText.trim()), null, { timeout: 8000 }).catch(() => errors.push('still says it is loading after 9 s'));
        if (job.step) { await page.evaluate(job.step); await page.waitForTimeout(900); }
        faults = await page.evaluate(judge, !Object.keys(NO_BAR).some(id => label === id || job.id === id || (id === 'home' && job.id.startsWith('home-'))));
        const list = page.locator('[data-layout-try]').first();
        if (await list.count()) {
          await list.evaluate(node => node.scrollIntoView({ block: 'center' })); // clear of the tabs at the bottom
          const box = await list.boundingBox();
          await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
          await page.locator('.app-sheet .app-option').first().waitFor({ timeout: 2500 }).catch(() => faults.push('a list does not open the sheet'));
        }
      } catch (error) { faults = ['did not open: ' + error.message.split('\n')[0]]; }
      faults = [...errors, ...faults];
      if (faults.length) { failed.push(label); console.log(`FAULT ${label}\n      ${faults.join('\n      ')}`); }
      else if (args.includes('--list')) console.log('ok    ' + label);
      await page.close();
    }
  }));
} finally {
  await browser?.close();
  server.kill();
  await new Promise(done => setTimeout(done, 300));
  await fs.rm(temporary, { recursive: true, force: true }).catch(() => {});
}
console.log(`${jobs.length - failed.length} of ${jobs.length} pages follow the rules at ${screen.width}x${screen.height}, ${Math.round((Date.now() - started) / 1000)} s`);
process.exit(failed.length ? 1 : 0);
