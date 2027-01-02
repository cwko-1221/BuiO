// The teacher's screen fades a student's name as soon as that student leaves the page.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'node:http';
import { chromium } from 'playwright';
import recovery from '../shared/boot-recovery.js';

process.env.NODE_ENV = 'development';
const require = createRequire(import.meta.url);
const express = require('express');
const { Server } = require('socket.io');
const output = resolve('tmp/quiz-presence');
mkdirSync(output, { recursive: true });
const stub = (path, exports) => {
  const file = require.resolve(path);
  require.cache[file] = { id: file, filename: file, loaded: true, exports };
};
const image = `data:image/webp;base64,${readFileSync('game-app/public/images/game/sky-panorama.webp').toString('base64')}`;
stub('../game-app/repositories/questionSets.repo', { getSetWithQuestions: async () => ({ id: 'set', title: '名單測試', createdBy: 'teacher', questions: [
  { question: '圖中天空的主要顏色是甚麼？', image, choices: ['紅色', '藍色', '黃色', '綠色'], correctIndex: 1 },
  { question: '7 × 8 等於多少？', image: null, choices: ['48', '54', '56', '64'], correctIndex: 2 },
] }) });
stub('../pet-app/repositories/pet.repo', { grantCoins: async () => ({}) });
const app = express();
const session = (req, _res, next) => {
  const [role, studentId, name] = String(req.headers['x-quiz-test'] || new URL(req.url, 'http://local').searchParams.get('test') || '').split(':');
  req.session = role ? { role, studentId, studentName: decodeURIComponent(name) } : {};
  next();
};
app.use(session);
app.use('/shared', express.static('shared'));
for (const folder of ['css', 'js', 'assets']) app.use(`/quiz-mode/${folder}`, express.static(`quiz-app/public/${folder}`));
const html = readFileSync('quiz-app/public/index.html', 'utf8');
app.get('/class', (_req, res) => res.send('<script src="/socket.io/socket.io.js"></script>'));
app.get(['/quiz-mode/host', '/quiz-mode'], (req, res) => res.type('html').send(recovery.recoveryDocument(html, req.query._reload)));
const http = createServer(app), io = new Server(http);
io.engine.use(session);
require('../quiz-app/server/socket')(io, app);
await new Promise(done => http.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${http.address().port}`;
const header = (role, id, name) => ({ 'x-quiz-test': `${role}:${id}:${encodeURIComponent(name)}` });
const executablePath = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe'].filter(Boolean).find(existsSync);
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const errors = [];
const open = async (role, id, name, viewport) => {
  const page = await (await browser.newContext({ viewport, extraHTTPHeaders: header(role, id, name) })).newPage();
  page.on('pageerror', e => errors.push(`${id}: ${e.message}`));
  page.on('dialog', dialog => void dialog.accept());
  // Automated pages always claim to be visible and focused, so the test states both.
  await page.addInitScript(() => {
    window.__hidden = false; window.__focused = true;
    Object.defineProperty(document, 'hidden', { get: () => window.__hidden });
    document.hasFocus = () => window.__focused;
  });
  return page;
};
const tab = (page, hidden) => page.evaluate(value => { window.__hidden = value; document.dispatchEvent(new Event('visibilitychange')); }, hidden);
const focus = (page, focused) => page.evaluate(value => { window.__focused = value; window.dispatchEvent(new Event(value ? 'focus' : 'blur')); }, focused);
try {
  const teacher = await open('teacher', 'teacher', '老師', { width: 1366, height: 768 });
  await teacher.goto(`${base}/quiz-mode/host?autocreate=1&setId=set&seconds=120`);
  await teacher.waitForSelector('#nextBtn');
  const code = (await teacher.locator('#pinValue').textContent()).trim();
  const student = await open('student', 'real', '心怡', { width: 820, height: 1180 });
  await student.goto(`${base}/quiz-mode?room=${code}&autojoin=1`);
  await student.waitForSelector('.student-waiting');
  const faded = (want, root = '#liveRoster') => teacher.waitForFunction(([value, scope]) =>
    document.querySelector(`${scope} [data-player-key="student:real"]`)?.classList.contains('offline') === value, [want, root], { timeout: 2500 });

  await faded(false, '#roster');
  assert.equal(await teacher.locator('#liveRoster').isVisible(), false, 'the lobby keeps its own list');
  await tab(student, true); await faded(true, '#roster');
  await tab(student, false); await faded(false, '#roster');

  const classroom = await (await browser.newContext()).newPage();
  await classroom.goto(`${base}/class`);
  await classroom.evaluate(async code => {
    window.classmates = await Promise.all(Array.from({ length: 31 }, (_, i) => new Promise((done, fail) => {
      const name = i === 4 ? 'Christopher Alexander Wong' : '陳李張黃何梁林吳鄭郭'[i % 10] + '子心俊'[i % 3] + '朗怡軒晴'[i % 4];
      const socket = io('/quiz', { transports: ['websocket'], forceNew: true, auth: { compactQuiz: true },
        query: { test: `student:c${i}:${encodeURIComponent(name)}` } });
      socket.on('connect', () => socket.emit('player:join', { code }, r => r.ok ? done(socket) : fail(new Error(r.message))));
    })));
  }, code);
  await teacher.waitForFunction(() => document.querySelectorAll('#roster li').length === 32);
  await teacher.locator('#nextBtn').click();
  await teacher.waitForSelector('.question-stage');
  await teacher.waitForSelector('#questionIntro', { state: 'hidden', timeout: 6000 });
  assert.equal(await teacher.locator('#liveRoster li').count(), 32);
  assert.equal(await teacher.locator('#liveRosterCount').textContent(), '32/32');
  await teacher.evaluate(() => { document.querySelector('#questionText').dataset.kept = 'yes'; });

  await tab(student, true); await faded(true);
  assert.equal(await teacher.locator('#liveRosterCount').textContent(), '31/32');
  await tab(student, false); await faded(false);
  await focus(student, false); await faded(true);
  await focus(student, true); await faded(false);
  // A focus change shorter than the grace period never reaches the teacher.
  await student.evaluate(() => { window.__focused = false; window.dispatchEvent(new Event('blur')); window.__focused = true; });
  await student.waitForTimeout(400); await faded(false);
  // Leaving survives a lost connection and a rejoin from the background.
  await tab(student, true); await faded(true);
  await student.evaluate(() => { dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })); });
  await faded(true);
  await tab(student, false); await faded(false);
  await classroom.evaluate(() => { for (const i of [4, 7]) classmates[i].emit('player:away', { away: true }); classmates[9].disconnect(); });
  await teacher.waitForFunction(() => document.querySelector('#liveRosterCount').textContent === '29/32');
  assert.equal(await teacher.locator('#questionText').getAttribute('data-kept'), 'yes', 'the question is not redrawn');
  assert.equal(await student.locator('#liveRoster').isVisible(), false, 'students never see the list');

  const layout = {};
  for (const [name, width, height] of [['projector', 1920, 1080], ['laptop', 1366, 768], ['ipad', 1180, 820], ['portrait', 820, 1180]]) {
    await teacher.setViewportSize({ width, height });
    layout[name] = await teacher.evaluate(() => {
      const box = s => document.querySelector(s).getBoundingClientRect();
      const roster = box('#liveRoster'), stage = box('.question-stage'), list = document.querySelector('#liveRoster');
      const choices = box('.host-choices'), controls = box('#controls');
      return { x: roster.left, y: roster.top, overlap: roster.right > stage.left && roster.bottom > stage.top,
        sideways: document.documentElement.scrollWidth > innerWidth, pageScroll: document.documentElement.scrollHeight - innerHeight,
        listScroll: list.scrollHeight - list.clientHeight, choicesCovered: choices.bottom > controls.top + 1 };
    });
    await teacher.screenshot({ path: resolve(output, `question-${name}.png`) });
    assert.equal(layout[name].overlap, false, name); assert.equal(layout[name].sideways, false, name);
  }
  console.log(layout);
  await teacher.setViewportSize({ width: 1366, height: 768 });
  await teacher.locator('#revealBtn').click(); await teacher.waitForSelector('#distributionChart');
  await tab(student, true); await faded(true);
  await teacher.waitForTimeout(900); await teacher.screenshot({ path: resolve(output, 'results.png') });
  await teacher.locator('#scoresBtn').click(); await teacher.waitForSelector('#scoreTable');
  assert.equal(await teacher.locator('#liveRoster').isVisible(), true);
  await tab(student, false); await faded(false);
  await teacher.locator('#nextBtn').click(); await teacher.waitForSelector('#questionIntro', { state: 'hidden', timeout: 6000 });
  await teacher.screenshot({ path: resolve(output, 'question-text.png') });
  await teacher.reload(); await teacher.waitForSelector('.question-stage');
  assert.equal(await teacher.locator('#liveRosterCount').textContent(), '29/32', 'a reloaded teacher page restores the same state');
  await teacher.locator('#endBtn').click(); await teacher.waitForSelector('.final-title');
  assert.equal(await teacher.locator('#liveRoster').isVisible(), false);
  assert.deepEqual(errors, []);
  console.log('quiz presence ok');
} finally {
  await browser.close(); io.close(); http.close();
}
