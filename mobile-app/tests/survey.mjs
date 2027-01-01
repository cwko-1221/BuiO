// node tests/survey.mjs <picture folder> [first part of an id, or several with commas] [--data] [--ipad]
// One look at every module as the App shows it on a phone: a picture of each page
// for each role, and what does not suit a phone (drop-down lists, sideways
// scrolling, boxes that scroll inside the page, small buttons, small text).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pages } from './pages.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const require = createRequire(path.join(root, 'package.json'));
const { chromium } = require('playwright'), bcrypt = require('bcryptjs');
const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const output = path.resolve(args[0]), only = args[1], ipad = process.argv.includes('--ipad');
await fs.mkdir(output, { recursive: true });
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'buio-survey-')), file = path.join(temporary, 'db.json');
const passwordhash = bcrypt.hashSync('pilot-fixture-only', 4);
const users = [...Array.from({ length: 12 }, (_, i) => ({ studentid: 'S' + (i + 1), name: '試用學生' + (i + 1), role: 'student', classname: i < 8 ? '4A' : '4B', classno: i + 1 })),
  { studentid: 'T1', name: '試用老師', role: 'teacher', classname: '' }].map(user => ({ ...user, passwordhash, language: 'zh-HK' }));
const real = process.argv.includes('--data') && JSON.parse(await fs.readFile(path.join(root, 'data/db.json'), 'utf8')); // this computer's own test records, copied
if (real) { real.users = [...real.users.map(user => ({ ...user, passwordhash })), ...users]; }
const account = { student: real ? real.users.filter(u => u.role === 'student').map(u => [u.studentid, (real.petInstances || []).filter(p => p.studentId === u.studentid).length]).sort((a, b) => b[1] - a[1])[0][0] : 'S1', teacher: 'T1' };
await fs.writeFile(file, JSON.stringify(real || { users, studentStats: [], questionLogs: [], _logId: 0,
  homeworkMonitors: [{ id: 1, academicYear: '2026-27', className: '4A', subject: 'chinese-a', studentId: 'S1', createdBy: 'T1' }] }));
const port = await new Promise(done => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });
const base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['server.js'], { cwd: root, windowsHide: true, stdio: 'ignore', env: { ...process.env, PORT: String(port), NODE_ENV: 'development', MOCK_AUTH: '0',
  BUIO_JSON_DB_FILE: file, SCIENCE_INQUIRY_MEDIA_DIR: path.join(temporary, 'media'), SUPABASE_DB_URL: '', SUPABASE_URL: '', SUPABASE_SECRET_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '',
  HIDDEN_MODULES: '', REQUEST_METRICS_SAMPLE_RATE: '0' } });
const jobs = pages.filter(j => !only || only.split(',').some(name => j.id.startsWith(name)));
const report = [];
let browser;
try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(base + '/health/live')).ok) break; } catch {}
    if (i > 150) throw Error('The test server did not start');
    await new Promise(r => setTimeout(r, 200));
  }
  browser = await chromium.launch({ headless: true });
  const contexts = {};
  for (const role of ['student', 'teacher']) {
    const context = contexts[role] = await browser.newContext({ baseURL: base, viewport: ipad ? { width: 1024, height: 768 } : { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, locale: 'zh-HK',
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 BuiOApp/0.3.0' });
    await context.addInitScript({ path: path.join(root, 'mobile-app/www/runtime.js') });
    const login = await context.request.post('/api/auth/login', { data: { studentId: account[role], password: 'pilot-fixture-only' } });
    if (!login.ok()) throw Error('Login failed: ' + role);
  }
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < jobs.length) {
      const job = jobs[next++], page = await contexts[job.role].newPage(), errors = [];
      page.on('pageerror', e => errors.push(e.message.slice(0, 120)));
      try {
        await page.goto(job.path, { waitUntil: 'load', timeout: 25000 });
        await page.waitForTimeout(job.step ? 1500 : 2000);
        if (job.step) { await page.evaluate(job.step); await page.waitForTimeout(1200); }
        const found = await page.evaluate(() => {
          const seen = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > .05; };
          const all = [...document.body.querySelectorAll('*')].filter(seen);
          const name = e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + String(e.className?.baseVal ?? e.className).trim().split(/\s+/)[0]).slice(0, 40);
          const scrolls = all.filter(e => { const s = getComputedStyle(e); return (/(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 4) || (/(auto|scroll)/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 4); });
          const small = all.filter(e => e.matches('button,a[href],select,input:not([type=hidden]),[role=button],[role=tab]')).filter(e => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height) < 40; });
          const tiny = all.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim().length > 1) && parseFloat(getComputedStyle(e).fontSize) < 12);
          return { url: location.pathname + location.hash, title: document.title, selects: all.filter(e => e.tagName === 'SELECT').map(name), tables: all.filter(e => e.tagName === 'TABLE').length,
            sideways: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth, height: document.documentElement.scrollHeight,
            innerScroll: scrolls.map(name), small: small.length, smallWhich: small.slice(0, 6).map(name), tiny: tiny.length };
        });
        await page.screenshot({ path: path.join(output, `${job.id}-${job.role}.png`), fullPage: false });
        report.push({ id: job.id, role: job.role, ...found, errors });
      } catch (error) { report.push({ id: job.id, role: job.role, failed: error.message.split('\n')[0] }); }
      await page.close();
    }
  }));
} finally {
  await browser?.close();
  server.kill();
  await new Promise(r => setTimeout(r, 300));
  if (path.basename(temporary).startsWith('buio-survey-')) await fs.rm(temporary, { recursive: true, force: true }).catch(() => {});
}
report.sort((a, b) => a.id.localeCompare(b.id));
await fs.writeFile(path.join(output, 'survey.json'), JSON.stringify(report, null, 1));
for (const r of report) console.log(r.failed ? `${r.id}/${r.role} FAILED ${r.failed}` : `${r.id}/${r.role} lists=${r.selects.length} tables=${r.tables} sideways=${r.sideways} inner=[${r.innerScroll}] small=${r.small} tiny=${r.tiny}${r.errors.length ? ' ERR ' + r.errors[0] : ''}`);
