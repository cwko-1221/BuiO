import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import bcrypt from 'bcryptjs';
import { chromium, webkit } from 'playwright';

const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const { io } = createRequire(path.join(root, 'whiteboard-app/client/package.json'))('socket.io-client');
const { gradeQuizAnswer } = require('../math-app/engine/quiz-grading');
const useWebKit = process.env.BUIO_QUIZ_NAV_ENGINE === 'webkit';
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'buio-quiz-nav-'));
const file = path.join(temp, 'db.json');
const out = path.join(root, useWebKit ? 'tmp/quiz-navigation-qa-webkit' : 'tmp/quiz-navigation-qa');
await fs.mkdir(out, { recursive: true });
const passwordhash = bcrypt.hashSync('test', 4);
await fs.writeFile(file, JSON.stringify({ users: ['S001', 'S002', 'T001'].map(studentid => ({ studentid, name: studentid, role: studentid === 'T001' ? 'teacher' : 'student', classname: 'P1', language: 'zh-HK', passwordhash })), studentStats: [], questionLogs: [], _logId: 0 }));
const port = useWebKit ? 3192 : 3191, baseURL = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(port), BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', NODE_ENV: 'test', SESSION_SECRET: 'quiz-fixture-only', GOOGLE_API_KEY: '', GOOGLE_CREDENTIALS_JSON: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '', browser;
child.stdout.on('data', chunk => serverLog += chunk); child.stderr.on('data', chunk => serverLog += chunk);
const checks = [], timings = {}, errors = [], dialogs = [];
const pass = name => { checks.push(name); console.log('PASS', name); };
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const until = async (condition, timeout = 5000) => { const end = Date.now() + timeout; while (!condition()) { if (Date.now() > end) throw Error('Fixture condition timed out'); await pause(30); } };
const saved = async () => JSON.parse(await fs.readFile(file, 'utf8'));
const login = async (context, id = 'S001') => { const r = await context.request.post('/api/auth/login', { data: { studentId: id, password: 'test' } }); assert.equal(r.status(), 200); };
const answer = text => { assert.match(text, /^[\d\s()+\-×÷]+$/); return String(Function('return ' + text.replaceAll('×', '*').replaceAll('÷', '/'))()); };
try {
  for (let n = 0; n < 80; n++) { try { if ((await fetch(baseURL + '/health/live')).ok) break; } catch {} if (child.exitCode !== null) throw Error(serverLog); await pause(100); }
  assert.match((await fetch(baseURL + '/health/live')).headers.get('server-timing'), /app;dur=/);
  browser = useWebKit ? await webkit.launch() : await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ baseURL, viewport: { width: 1280, height: 900 } });
  const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
  const externalFonts = [];
  await page.route('https://fonts.googleapis.com/**', route => externalFonts.push(route));
  const recordDialog = dialog => { dialogs.push(dialog.message()); return dialog.dismiss(); };
  page.on('dialog', recordDialog);
  await login(context);

  const heldHomework = [];
  await page.route('**/api/homework/{meta,pending}', route => heldHomework.push(route));
  const opened = performance.now();
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.locator('#openMathBtn').waitFor({ timeout: 3000 });
  timings.homeReadyWithHomeworkUnavailableMs = Math.round(performance.now() - opened);
  await until(() => heldHomework.length === 2);
  assert.match(await page.locator('.homework-reminder').innerText(), /載入/);
  assert.ok(!await page.locator('.homework-reminder.clear').count());
  await page.screenshot({ path: path.join(out, '01-home-usable-while-homework-pending.png') });
  // A late background read must not erase a settings form the user has opened.
  await page.locator('[data-view="settings"]').click();
  await page.locator('#settingsForm [name="language"]').selectOption('en-US');
  for (const route of heldHomework.splice(0)) await route.fulfill({ json: new URL(route.request().url()).pathname.endsWith('/meta') ? { success: true, canAccess: true } : { success: true, pending: [{ date: '2026-10-18', subjectName: '中文', homework: 'Fixture homework' }], history: [] } });
  await pause(250);
  assert.equal(await page.locator('#settingsForm [name="language"]').inputValue(), 'en-US');
  await page.locator('[data-view="dashboard"]').click();
  assert.match(await page.locator('.homework-reminders').innerText(), /Fixture homework/);
  // Returning to the dashboard initiates the next pair of reads. Finish them
  // before the interception records the next login generation.
  await until(() => heldHomework.length === 2);
  for (const route of heldHomework.splice(0)) {
    await route.fulfill({ json: { success: true, canAccess: true, pending: [], history: [] } });
  }
  await page.unroute('**/api/homework/{meta,pending}');
  pass('portal is usable while both homework requests are stalled; it does not invent an empty record or erase an open form');

  // Verify stale homework responses cannot contaminate a new login.
  await page.route('**/api/homework/{meta,pending}', route => heldHomework.push(route));
  await page.reload({ waitUntil: 'domcontentloaded' }); await page.locator('#openMathBtn').waitFor();
  await until(() => heldHomework.length === 2);
  const oldHomework = heldHomework.splice(0);
  await page.locator('#logoutBtn').click();
  await page.locator('#userIdInput').fill('S002'); await page.locator('#passwordInput').fill('test');
  await page.locator('#loginForm button[type="submit"]').click(); await page.locator('#openMathBtn').waitFor();
  await until(() => heldHomework.length === 2);
  for (const route of heldHomework.splice(0)) await route.fulfill({ json: { success: true, canAccess: false, pending: [], history: [] } });
  await page.locator('.homework-reminder.clear').waitFor();
  for (const route of oldHomework) await route.fulfill({ json: { success: true, canAccess: true, pending: [{ homework: 'Wrong old account' }], history: [] } });
  await pause(200);
  assert.ok(!(await page.locator('#app').innerText()).includes('Wrong old account'));
  assert.equal(await page.locator('[data-open-module="homework"]').count(), 0);
  await page.unroute('**/api/homework/{meta,pending}');
  pass('logout/login isolates late homework replies from the previous account');

  await login(context);
  // After the questions arrive a set needs nothing from the network until its
  // marks are saved. Stall or break everything else and work through it.
  let submits = 'pass', cutOff = false;
  const contacts = [], submissionKeys = [], submissionTraces = [], heldSubmits = [];
  await page.route(url => /^\/(api|socket\.io)\//.test(url.pathname), async route => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/diagnostics')) return route.continue();
    contacts.push(url.pathname);
    if (url.pathname === '/api/quiz/submit') {
      submissionKeys.push(route.request().headers()['idempotency-key']);
      submissionTraces.push(route.request().headers()['x-buio-request-id']);
      if (submits === 'stall') { heldSubmits.push(route); return; }
      if (submits === 'fail') return route.abort('failed');
      if (submits === 'lose-reply') { submits = 'pass'; assert.equal((await route.fetch()).status(), 200); return route.abort('failed'); }
    } else if (cutOff) return; // sent, and nothing ever comes back
    return route.continue();
  });
  const questionsFor = target => target.waitForResponse(r => new URL(r.url()).pathname === '/api/quiz/questions' && r.ok()).then(r => r.json());
  const typeAnswer = async (target, value) => { for (const digit of value) await target.locator(`[data-key="${digit}"]`).click(); };
  const finishSet = async (target, quiz, wrong = -1) => {
    const waits = [];
    for (let i = 0; i < quiz.questions.length; i++) {
      await target.waitForFunction(n => document.querySelector('#question-number').textContent.includes(String(n)) && !document.querySelector('#submit-answer-btn').disabled, i + 1);
      await typeAnswer(target, i === wrong ? '999' : answer(quiz.questions[i].questionText));
      const at = performance.now();
      await target.locator('#submit-answer-btn').click();
      if (i + 1 < quiz.questions.length) await target.waitForFunction(n => document.querySelector('#question-number').textContent.includes(String(n)), i + 2);
      else await target.locator('#results-state').waitFor({ state: 'visible' });
      waits.push(Math.round(performance.now() - at));
    }
    return waits;
  };
  const saveState = state => page.locator(`#save-status[data-state="${state}"]`).waitFor({ timeout: 8000 });

  let loading = questionsFor(page);
  await page.goto('/quiz.html'); let quizData = await loading;
  await page.locator('#quiz-state').waitFor({ state: 'visible' });
  contacts.length = 0; cutOff = true; submits = 'stall';
  timings.answerToNextQuestionWithDeadNetworkMs = await finishSet(page, quizData, 5);
  assert.ok(Math.max(...timings.answerToNextQuestionWithDeadNetworkMs) < 1500, 'only the tick or cross animation is waited for');
  assert.deepEqual(contacts.filter(p => p.includes('grade') || p.includes('socket')), [], 'no question contacts the server');
  assert.equal(await page.locator('#results-score').isVisible(), true);
  await page.waitForFunction(() => document.querySelector('#results-score').textContent === '83%');
  assert.match(await page.locator('#save-status').innerText(), /正在儲存成績/);
  assert.equal((await saved()).questionLogs.length, 0);
  await until(() => heldSubmits.length === 1);
  await page.screenshot({ path: path.join(out, '02-results-while-saving.png') });
  pass('with a dead network all six questions are marked at once and the results appear');

  // The server saves the marks, but Safari never receives the first receipt.
  submits = 'lose-reply';
  await heldSubmits.shift().abort('failed');
  await saveState('waiting');
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('buio:quiz-synced', { detail: { quizId: 'other-quiz', result: { success: true, results: [] } } })));
  assert.match(await page.locator('#save-status').innerText(), /保留在這部裝置/);
  await page.screenshot({ path: path.join(out, '05-marks-kept-on-device.png') });
  cutOff = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await until(() => submissionKeys.length === 2);
  await pause(300);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await saveState('saved');
  assert.deepEqual([...new Set(submissionKeys)], [quizData.quizId]);
  assert.equal(new Set(submissionTraces).size, submissionTraces.length);
  assert.deepEqual(dialogs, []);
  assert.equal((await saved()).questionLogs.length, 6);
  assert.equal((await saved()).questionLogs.filter(q => q.iscorrect).length, 5);
  assert.equal((await saved()).operationReceipts.length, 1);
  pass('a lost reply is sent again by itself and the set is stored exactly once');

  // Two sets finished with saving down. Neither blocks the other.
  submits = 'fail';
  const pendingKeys = [];
  for (let n = 0; n < 2; n++) {
    loading = questionsFor(page);
    await page.locator('#retry-btn').click(); quizData = await loading;
    pendingKeys.push(quizData.quizId);
    await page.locator('#quiz-state').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#buio-pending-notice').isVisible(), false, 'nothing floats over the keypad');
    await finishSet(page, quizData);
    await saveState('waiting');
  }
  assert.equal((await saved()).questionLogs.length, 6);
  // The tab is closed, another pupil uses the device, then the first returns.
  await page.evaluate(() => window.BuiReliable.clear());
  await login(context, 'S002');
  await page.goto('/quiz.html'); await page.locator('#quiz-state').waitFor({ state: 'visible' });
  submits = 'pass';
  await page.evaluate(() => window.BuiReliable.resume());
  assert.equal((await saved()).questionLogs.length, 6, 'nothing is sent under another account');
  await login(context);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  for (let n = 0; n < 60 && (await saved()).questionLogs.length < 18; n++) await pause(150);
  const all = await saved();
  assert.equal(all.questionLogs.length, 18, 'both waiting sets are sent from the home page without being asked');
  assert.ok(all.questionLogs.every(row => row.studentid === 'S001'));
  assert.ok(pendingKeys.every(key => all.operationReceipts.some(row => row.key === key)));
  pass('two unsent sets survive signing out, another pupil and a closed page, and reach the right account');

  // A session that ended while the pupil was working.
  loading = questionsFor(page);
  await page.goto('/quiz.html?count=2'); quizData = await loading;
  await page.locator('#quiz-state').waitFor({ state: 'visible' });
  const cookies = await context.cookies(); await context.clearCookies();
  await finishSet(page, quizData);
  await page.locator('#save-status').filter({ hasText: '登入已到期' }).waitFor({ timeout: 8000 });
  await context.addCookies(cookies);
  await page.evaluate(() => window.BuiReliable.resume());
  await saveState('saved');
  assert.equal((await saved()).questionLogs.length, 20);
  pass('marks finished after the sign-in expired are sent once the pupil signs in again');

  // Safari can refuse storage altogether: the page itself then offers a retry.
  const bare = await context.newPage(); bare.on('pageerror', e => errors.push(e.message)); bare.on('dialog', recordDialog);
  await bare.addInitScript(() => { IDBFactory.prototype.open = () => { throw new Error('Storage refused'); }; });
  let refuse = true;
  await bare.route('**/api/quiz/submit', route => refuse ? route.abort('failed') : route.continue());
  const bareQuestions = questionsFor(bare);
  await bare.goto('/quiz.html?count=2'); const bareQuiz = await bareQuestions;
  await bare.locator('#quiz-state').waitFor({ state: 'visible' });
  await finishSet(bare, bareQuiz);
  await bare.locator('#save-retry-btn').waitFor({ state: 'visible', timeout: 8000 });
  assert.match(await bare.locator('#save-status').innerText(), /未能儲存/);
  await bare.screenshot({ path: path.join(out, '06-save-failed-retry.png') });
  refuse = false;
  await bare.locator('#save-retry-btn').click();
  await bare.locator('#save-status[data-state="saved"]').waitFor({ timeout: 8000 });
  assert.equal(await bare.locator('#save-retry-btn').isVisible(), false);
  assert.equal((await saved()).questionLogs.length, 22);
  await bare.close();
  pass('without device storage nothing is promised, and one tap saves the marks');

  let heldChart;
  await page.route('**/vendor/chart.js/4.4.7/chart.umd.js', route => { heldChart = route; });
  const dashOpened = performance.now();
  const dashResponse = await page.goto('/dashboard.html', { waitUntil: 'commit' });
  timings.dashboardCommitMs = Math.round(performance.now() - dashOpened);
  await page.waitForLoadState('domcontentloaded');
  timings.dashboardDomMs = Math.round(performance.now() - dashOpened);
  timings.dashboardServerTiming = dashResponse.headers()['server-timing'];
  await page.locator('#dashboard-content').waitFor({ state: 'visible', timeout: 3000 });
  timings.dashboardReadyWithChartStalledMs = Math.round(performance.now() - dashOpened);
  timings.dashboardNavigation = await page.evaluate(() => performance.getEntriesByType('navigation').map(e => ({ duration: e.duration, requestStart: e.requestStart, responseStart: e.responseStart, responseEnd: e.responseEnd, domInteractive: e.domInteractive, domContentLoadedEventEnd: e.domContentLoadedEventEnd })));
  assert.equal(await page.locator('#total-questions').innerText(), '22');
  assert.equal(await page.locator('#total-correct').innerText(), '21');
  assert.ok(await page.locator('#back-home-link').isVisible());
  assert.ok(timings.dashboardReadyWithChartStalledMs < 3000, 'stalled external assets cannot delay the dashboard');
  await until(() => heldChart);
  await page.screenshot({ path: path.join(out, '03-dashboard-usable-before-chart.png') });
  await heldChart.continue(); await page.unroute('**/vendor/chart.js/4.4.7/chart.umd.js');
  await page.waitForFunction(() => typeof Chart !== 'undefined' && document.querySelector('#radar-tier-grid canvas'));
  await page.screenshot({ path: path.join(out, '04-dashboard-charts-loaded.png') });
  await page.locator('#back-home-link').click(); await page.locator('#greeting').waitFor();
  pass('dashboard totals/navigation do not wait for charts; the pinned local chart renders and Home works');
  assert.equal(externalFonts.length, 0, 'math pages never request a blocking external font');
  pass('quiz, dashboard and math Home initialize without any external font dependency');

  // Pages opened before marking moved to the device still use these.
  // Auth and quiz identity are checked on the real Socket.IO namespace.
  const socket = io(baseURL + '/math-quiz', { transports: ['websocket'], auth: { quizId: 'wrong-quiz' }, reconnection: false });
  const rejected = await new Promise((resolve, reject) => { const t = setTimeout(() => reject(Error('Anonymous socket accepted or stalled')), 3000); socket.on('connect_error', e => { clearTimeout(t); resolve(e.data.status); }); });
  socket.disconnect(); assert.equal(rejected, 401);
  const freshQuiz = await (await context.request.get('/api/quiz/questions?count=6')).json();
  const signedCookie = (await context.cookies()).map(c => `${c.name}=${c.value}`).join('; ');
  const signedSocket = io(baseURL + '/math-quiz', { transports: ['websocket'], auth: { quizId: freshQuiz.quizId }, extraHeaders: { Cookie: signedCookie }, reconnection: false });
  await new Promise((resolve, reject) => { signedSocket.once('connect', resolve); signedSocket.once('connect_error', reject); });
  const malformed = await signedSocket.timeout(2000).emitWithAck('quiz:grade', { quizId: freshQuiz.quizId, index: 1, userAnswer: { toString: 'invalid' } });
  assert.equal(malformed.status, 400);
  const changed = await signedSocket.timeout(2000).emitWithAck('quiz:grade', { quizId: 'wrong', index: 1, userAnswer: 0 });
  assert.equal(changed.status, 409);
  const realFeedback = await signedSocket.timeout(2000).emitWithAck('quiz:grade', { quizId: freshQuiz.quizId, index: 1, userAnswer: answer(freshQuiz.questions[0].questionText), isCorrect: false, correctAnswer: 123456 });
  assert.equal(realFeedback.result.isCorrect, true); signedSocket.disconnect();
  assert.equal((await saved()).questionLogs.length, 22);
  const question = { index: 1, tag: 'frac_add', answerType: 'fraction', answerNumerator: 1, answerDenominator: 2, questionText: '1/4 + 1/4' };
  const session = { studentId: 'fixture', currentQuizId: 'fixture-quiz', currentQuiz: [question] };
  assert.equal(gradeQuizAnswer(session, { quizId: 'other', index: 1 }, true).status, 409);
  assert.equal(gradeQuizAnswer(session, { quizId: 'fixture-quiz', index: 1, userNumerator: 1, userDenominator: 2, correctAnswer: 99 }, true).result.isCorrect, true);
  assert.equal(gradeQuizAnswer(session, { quizId: 'fixture-quiz', index: 1, userNumerator: 2, userDenominator: 4 }, true).result.isCorrect, true);
  assert.equal(gradeQuizAnswer(session, { quizId: 'fixture-quiz', index: 1, userNumerator: 2, userDenominator: 8, isCorrect: true }, true).result.isCorrect, false);
  session.currentQuiz = [{ index: 1, tag: 'add_up_to_3n', questionText: '0.1 + 0.2', correctAnswer: 0.3 }];
  assert.equal(gradeQuizAnswer(session, { quizId: 'fixture-quiz', index: 1, userAnswer: '0.3' }, true).result.isCorrect, true);
  assert.equal(gradeQuizAnswer(session, { quizId: 'fixture-quiz', index: 1, userAnswer: '0.3evil', isCorrect: true }, true).result.isCorrect, false);
  pass('anonymous sockets, changed quiz ids and forged grade fields are rejected; equivalent fractions count and wrong ones do not');
  assert.deepEqual(dialogs, []);
  assert.deepEqual(errors, []);
  await fs.writeFile(path.join(out, 'results.json'), JSON.stringify({ pass: true, checks, timings, errors, dialogs, fixture: 'isolated local JSON; not production classroom timings' }, null, 2));
  console.log(JSON.stringify(timings, null, 2));
} catch (error) {
  await fs.writeFile(path.join(out, 'failure.json'), JSON.stringify({ error: error.stack, checks, timings, errors, serverLog: serverLog.slice(-5000) }, null, 2));
  throw error;
} finally {
  await browser?.close(); child.kill('SIGTERM'); await Promise.race([once(child, 'exit'), pause(3000)]);
  const resolved = path.resolve(temp);
  assert.equal(path.dirname(resolved), path.resolve(os.tmpdir())); assert.ok(path.basename(resolved).startsWith('buio-quiz-nav-'));
  await fs.rm(resolved, { recursive: true, force: true });
}
