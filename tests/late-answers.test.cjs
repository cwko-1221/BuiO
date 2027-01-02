'use strict';

// A slow or failed answer must never put one pupil's or class's figures under the name of another.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const express = require('express');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..'), file = name => path.join(root, name);
const SLOW = 900;
let server, browser, base, slow = '', broken = '';
const teacher = { success: true, student: { id: 'T1', name: '老師', role: 'teacher' } };
/** Answers with what `who` asks for: late when it is `slow`, not at all when it is `broken`. */
const answer = (res, who, body) => setTimeout(() => who && who === broken ? res.status(400).json({ success: false, message: '未能讀取' }) : res.json({ success: true, ...body }), who && who === slow ? SLOW : 0);
const figure = id => Number(id.slice(1));

before(async () => {
  const site = express();
  site.use('/shared', express.static(file('shared')));
  for (const [url, app] of [['math-app', 'math-app'], ['phonics', 'phonics-app'], ['multiplication-checklist', 'multiplication-app'], ['chinese', 'chinese-app'], ['english', 'english-app']]) site.use('/' + url, express.static(file(app + '/public'), { index: false }));
  site.get('/progress', (_req, res) => res.sendFile(file('math-app/public/dashboard.html')));
  site.get('/checklist', (_req, res) => res.sendFile(file('multiplication-app/public/index.html')));
  site.get('/vendor/chart.js/4.4.7/chart.umd.js', (_req, res) => res.type('js').send('window.Chart=class{constructor(c,o){this.data=o.data;this.options=o.options}destroy(){}update(){}resize(){}};Chart.register=()=>{};Chart.defaults={font:{}};Chart.getChart=()=>null;'));
  site.get('/api/auth/me', (_req, res) => res.json(teacher));

  site.get('/api/stats/teacher/students', (_req, res) => res.json({ success: true, students: ['S902', 'S905'].map(id => ({ id, name: '學生' + id, totalQuestions: 1, overallAccuracy: 50 })) }));
  site.get('/api/stats/teacher/tier-policy', (_req, res) => res.json({ success: true, rows: [], policies: [] }));
  site.get('/api/stats/tiers', (_req, res) => res.json({ success: true, tiers: [] }));
  site.get('/api/stats/overview', ({ query: { studentId: id } }, res) => answer(res, id, { overview: { totalQuestions: figure(id), overallAccuracy: 50, totalCorrect: figure(id), today: { avgTime: 5 } } }));
  site.get('/api/stats/tags', ({ query: { studentId: id } }, res) => answer(res, id, { stats: [{ tag: 'a', tagName: '題型' + id, tier: 'bronze', category: '加法', accuracyRate: 50, totalAttempted: 2, totalCorrect: 1 }] }));
  site.get('/api/stats/weaknesses', ({ query: { studentId: id } }, res) => answer(res, id, { weaknesses: [{ tagName: '弱點' + id, suggestion: '', totalAttempted: 3, accuracyRate: 40 }] }));
  site.get('/api/stats/time-analysis', ({ query: { studentId: id } }, res) => answer(res, id, { timeAnalysis: [] }));

  site.get('/api/phonics/teacher/summary', ({ query: { className = '' } }, res) => answer(res, className, { academicYear: '2026', academicYears: ['2026'], classes: ['P4', 'P5'], classAccents: { P4: 'en-us', P5: 'en-gb' }, defaultAccent: 'en-gb',
    students: Array.from({ length: className === 'P4' ? 4 : 5 }, (_, i) => ({ id: `${className}-${i}`, name: `${className}學生${i}`, className, classNo: i, attempts: 1, masteredWords: 1, totalWords: 9, totalStars: 1, lastAttemptAt: null })) }));

  site.get('/api/multiplication-checklist', ({ query: { group } }, res) => answer(res, group, { groups: ['A', 'B'], grades: ['4'], tableNumbers: [2], recent: [{ studentName: group + '最近', tableNumber: 2, isSuccess: true, createdAt: new Date().toISOString() }],
    students: [{ id: group + '1', name: group + '學生', mathGroup: group, counts: {}, successCounts: {}, totalScore: 0, totalSuccesses: 0 }] }));

  for (const app of ['chinese', 'english']) {
    const api = `/api/${app}/teacher`, work = id => ({ id, title: '作業' + id, status: 'published', targetLabel: '4A', className: '4A', groupName: '4A', targetGroup: '4A', createdAt: new Date().toISOString(), items: [] });
    site.get(api + '/groups', (_req, res) => res.json({ groups: ['4A'] }));
    site.get(api + '/bank/categories', (_req, res) => res.json({ categories: [] }));
    site.get(api + '/bank/items', ({ query: { category } }, res) => answer(res, category, { items: [] }));
    site.get(api + '/assignments', (_req, res) => res.json({ assignments: [work('A'), work('B')] }));
    site.get(api + '/assignments/:id', (req, res) => answer(res, req.params.id, { assignment: work(req.params.id) }));
    site.get(api + '/assignments/:id/attempts', (req, res) => answer(res, req.params.id, { attempts: [] }));
    site.get(api + '/attempts/:id', (req, res) => answer(res, req.params.id, { attempt: { id: req.params.id, studentName: '學生' + req.params.id, studentId: req.params.id, score: 1, items: [] } }));
  }
  server = site.listen(0, '127.0.0.1');
  await new Promise(done => server.once('listening', done));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

async function open(url, late, fails = '') {
  slow = late; broken = fails;
  const context = await browser.newContext({ baseURL: base, locale: 'zh-HK' });
  await context.addCookies([{ name: 'buiLang', value: 'zh-HK', url: base }]);
  const page = await context.newPage();
  page.faults = [];
  page.on('pageerror', error => page.faults.push(error.message));
  await page.goto(url);
  page.pick = (selector, value) => page.evaluate(([find, wanted]) => { const field = document.querySelector(find); field.value = wanted; field.dispatchEvent(new Event('change', { bubbles: true })); }, [selector, value]);
  page.words = selector => page.locator(selector).innerText();
  return page;
}
const done = async page => { assert.deepEqual(page.faults, []); await page.context().close(); };

test('maths progress: the late figures of the pupil before are dropped', async () => {
  const page = await open('/progress', 'S902');
  await page.waitForSelector('#student-selector option[value="S902"]', { state: 'attached' });
  await page.pick('#student-selector', 'S902');
  await page.waitForTimeout(100);
  await page.pick('#student-selector', 'S905');
  await page.waitForFunction(() => document.querySelector('#total-questions').textContent === '905');
  assert.equal(await page.locator('#dashboard-content').evaluate(node => node.style.opacity), '1');
  await page.waitForTimeout(SLOW + 300);
  assert.equal(await page.words('#total-questions'), '905');
  const all = await page.words('#dashboard-content');
  assert.match(all, /弱點S905/); assert.match(all, /題型S905/); assert.doesNotMatch(all, /S902/);
  await done(page);
});

test('maths progress: when the next pupil cannot be read, nothing of the one before stays', async () => {
  const page = await open('/progress', '', 'S905');
  await page.waitForSelector('#student-selector option[value="S902"]', { state: 'attached' });
  await page.pick('#student-selector', 'S902');
  await page.waitForFunction(() => document.querySelector('#total-questions').textContent === '902');
  await page.pick('#student-selector', 'S905');
  await page.waitForSelector('#weakness-list .buio-loading-panel');
  assert.equal(await page.words('#total-questions'), '—');
  assert.doesNotMatch(await page.words('#dashboard-content'), /S902|902/);
  broken = '';
  await page.click('#weakness-list .buio-loading-panel button');
  await page.waitForFunction(() => /弱點S905/.test(document.querySelector('#weakness-list').textContent));
  await done(page);
});

test('phonics: list, totals and accent note belong to the class chosen last', async () => {
  const page = await open('/phonics/teacher.html', 'P4');
  await page.waitForSelector('#className option[value="P4"]', { state: 'attached' });
  await page.pick('#className', 'P4');
  await page.waitForTimeout(100);
  await page.pick('#className', 'P5');
  await page.waitForFunction(() => /P5學生/.test(document.querySelector('#studentRows').textContent));
  await page.waitForTimeout(SLOW + 300);
  assert.doesNotMatch(await page.words('#studentRows'), /P4/);
  assert.match(await page.words('#teacherTotals'), /^\s*5/);
  assert.match(await page.words('#accentHelp'), /P5/);
  assert.equal(await page.inputValue('#className'), 'P5');
  // A class that cannot be read shows neither the rows nor the totals of the one before.
  slow = ''; broken = 'P4';
  await page.pick('#className', 'P4');
  await page.waitForSelector('#studentRows .buio-loading-panel');
  assert.equal((await page.words('#teacherTotals')).trim(), '');
  await done(page);
});

test('times tables: records belong to the group chosen last', async () => {
  const page = await open('/checklist#records', 'A');
  await page.waitForSelector('#groupSelect option[value="A"]', { state: 'attached' });
  await page.pick('#groupSelect', 'A');
  await page.waitForTimeout(100);
  await page.pick('#groupSelect', 'B');
  await page.waitForFunction(() => /B學生/.test(document.querySelector('#app').textContent));
  await page.waitForTimeout(SLOW + 300);
  assert.doesNotMatch(await page.words('#app'), /A學生|A最近/);
  assert.equal(await page.inputValue('#groupSelect'), 'B');
  assert.equal(await page.isEnabled('#groupSelect'), true);
  await done(page);
});

for (const app of ['chinese', 'english']) test(`${app}: a late assignment, pupil or category does not open over the one chosen since`, async () => {
  const page = await open(`/${app}/teacher.html`, 'A');
  await page.waitForFunction(() => typeof state === 'object' && state.assignments?.length === 2);
  await page.evaluate(() => { void openDetail({ id: 'A' }); void openDetail({ id: 'B' }); });
  await page.waitForFunction(() => state.selected?.id === 'B');
  await page.waitForTimeout(SLOW + 200);
  assert.match(await page.words('#root'), /作業B/); assert.doesNotMatch(await page.words('#root'), /作業A/);
  slow = 'P1';
  await page.evaluate(() => { void openAttemptDetail('P1'); void openAttemptDetail('P2'); });
  await page.waitForTimeout(SLOW + 200);
  assert.match(await page.words('#root'), /學生P2/); assert.doesNotMatch(await page.words('#root'), /學生P1/);
  // Back to the list while a pupil's answers are still coming.
  await page.evaluate(() => { void openAttemptDetail('P1'); state.selected = null; state.attemptDetail = null; render(); });
  await page.waitForTimeout(SLOW + 200);
  assert.equal(await page.evaluate(() => state.attemptDetail), null);
  slow = 'late';
  await page.evaluate(() => { void openCategoryAdmin('late'); void openCategoryAdmin('soon'); });
  await page.waitForTimeout(SLOW + 200);
  assert.equal(await page.evaluate(() => state.bankAdmin.category), 'soon');
  await done(page);
});
