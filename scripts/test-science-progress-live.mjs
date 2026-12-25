#!/usr/bin/env node
// Two devices, one student and a teacher, against a throwaway database.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { experimentById } from '../science-lab-app/public/js/data/experiments.js';

const passwordhash = createRequire(import.meta.url)('bcryptjs').hashSync('123456', 4);
const folder = await mkdtemp(path.join(tmpdir(), 'buio-science-progress-'));
const database = path.join(folder, 'fixture.json');
const port = Number(process.env.SCIENCE_PROGRESS_PORT || 3193), base = `http://127.0.0.1:${port}`;
const evidence = path.resolve('tmp/science-progress'); await mkdir(evidence, { recursive: true });
const user = (studentid, name, role, classname, classno) => ({ studentid, name, role, passwordhash, classname, classno, language: 'zh-HK' });
await writeFile(database, JSON.stringify({ users: [user('S301', '陳小明', 'student', 'P4', 1), user('S302', '李<b>美</b>', 'student', 'P4', 2),
  user('S303', '王大文', 'student', 'P5', 1), user('T301', '科學老師', 'teacher', '', null)], studentStats: [], questionLogs: [], _logId: 0 }));
const server = spawn(process.execPath, ['server.js'], { cwd: path.resolve('.'), stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, PORT: String(port), BUIO_JSON_DB_FILE: database, SUPABASE_DB_URL: '', NODE_ENV: 'development', GOOGLE_API_KEY: '', GOOGLE_CREDENTIALS_JSON: '', GOOGLE_APPLICATION_CREDENTIALS: '' } });
let output = ''; server.stdout.on('data', data => output += data); server.stderr.on('data', data => output += data);
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const errors = [];

async function device(id, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 }, ...options });
  const response = await context.request.post(`${base}/api/auth/login`, { data: { studentId: id, password: '123456' } });
  assert.equal((await response.json()).success, true);
  const page = await context.newPage(); page.setDefaultTimeout(15000);
  page.on('pageerror', error => errors.push(error.message));
  return { context, page };
}
const saved = async id => (JSON.parse(await readFile(database, 'utf8')).scienceLabProgress || []).filter(row => row.studentId === id);
async function until(check, label) {
  for (let i = 0; i < 80; i++) { if (await check()) return; await new Promise(resolve => setTimeout(resolve, 125)); }
  throw new Error(`Timed out: ${label}`);
}
const catalogue = async page => { await page.goto(`${base}/science-lab`); await page.locator('#progressCount').waitFor(); };
async function begin(page, id) {
  await page.locator(`[data-experiment="${id}"]`).click();
  for (let i = 0; i < 20 && await page.locator('#stageScreen').getAttribute('data-slide') !== 'hypothesis'; i++) {
    if (await page.locator('#stageNext:not([hidden]):not([disabled])').count()) await page.locator('#stageNext').click();
    await page.waitForTimeout(300);
  }
  await page.locator(`[data-prediction="${experimentById.get(id).prediction.answer}"]`).click();
  await page.locator('#stageNext').click(); await page.locator('#stageScreen').waitFor({ state: 'hidden' });
}
async function step(page, number) {
  await page.waitForFunction(n => document.querySelector('#stepLabel').textContent.includes(`${n} /`), number);
  if (await page.locator('#missionPanel.collapsed').count()) await page.locator('#missionPanelToggle').click();
  // Input is locked while the apparatus moves back, so press until it is taken.
  for (let i = 0; i < 40; i++) {
    const moved = await page.evaluate(n => !document.querySelector('#phenomenonStage').hidden || !document.querySelector('#stepLabel').textContent.includes(`${n} /`), number);
    if (moved) return;
    await page.evaluate(() => document.querySelector('#accessibleActionButton').click());
    await page.waitForTimeout(250);
  }
  throw new Error(`Step ${number} was never accepted`);
}

try {
  await until(async () => { try { return (await fetch(`${base}/health`)).ok; } catch { return false; } }, `server start\n${output}`);
  assert.equal((await fetch(`${base}/api/science-lab/progress`)).status, 401);
  const id = 'water-filter', total = experimentById.get(id).steps.length;

  // Device one: progress from before this change, then part of an experiment.
  const one = await device('S301');
  await one.context.addInitScript(() => { const key = 'buio-science-lab:v1:S301'; if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ version: 1, updatedAt: 1,
    experiments: { 'density-column': { completed: true, bestScore: 2, completedAt: Date.now() - 86400000, lastPlayedAt: Date.now() - 86400000, attempts: 1 }, 'sound-vacuum': { completed: true, bestScore: 1 } } })); });
  await catalogue(one.page);
  assert.equal(await one.page.locator('#progressCount').innerText(), '1 / 9');
  await until(async () => (await saved('S301')).some(row => row.experimentId === 'density-column' && row.completed), 'older device progress uploaded');
  assert.equal(await one.page.locator('.teacher-link').count(), 0);
  await one.page.locator('#notebookButton').click();
  await one.page.locator('#notebookSync').waitFor();
  await one.page.screenshot({ path: path.join(evidence, '1-notebook.png') });
  await one.page.keyboard.press('Escape');
  await begin(one.page, id);
  await step(one.page, 1);
  await one.page.waitForFunction(() => document.querySelector('#stepLabel').textContent.includes('2 /'));
  // Leaving is what sends it: the routine save is still seconds away.
  await one.page.goto(`${base}/`);
  await until(async () => (await saved('S301')).some(row => row.experimentId === id && row.stepsDone === 1), 'progress sent on leaving');

  // Device two: carries on from there and finishes.
  const two = await device('S301');
  await catalogue(two.page);
  assert.equal(await two.page.locator('#progressCount').innerText(), '1 / 9', 'a new device shows the earlier completion');
  await two.page.locator(`[data-experiment="${id}"]`).click();
  await two.page.waitForFunction(() => document.querySelector('#stepLabel').textContent.includes('2 /'));

  const teacher = await device('T301');
  await catalogue(teacher.page);
  await teacher.page.locator('.teacher-link').click();
  await teacher.page.locator('tbody tr').first().waitFor();
  const row = teacher.page.locator('tbody tr').first();
  assert.match(await row.innerText(), /陳小明/);
  assert.match(await row.innerText(), new RegExp(`1/${total}`), 'the teacher sees the step reached');
  assert.match(await row.innerText(), /★★☆/);
  assert.equal(await teacher.page.locator('tbody tr').count(), 2);
  assert.match(await teacher.page.locator('tbody tr').nth(1).innerText(), /李<b>美<\/b>/, 'names are shown as text');

  // A lost connection keeps the work on the device and sends it afterwards.
  await two.page.route('**/api/science-lab/progress', route => route.abort());
  for (let number = 2; number <= total; number++) await step(two.page, number);
  await two.page.locator('#phenomenonStage').waitFor();
  await two.page.waitForTimeout(1500);
  assert.equal((await saved('S301')).find(item => item.experimentId === id).completed, false);
  await two.page.unroute('**/api/science-lab/progress');
  await two.page.evaluate(() => dispatchEvent(new Event('online')));
  await until(async () => (await saved('S301')).find(item => item.experimentId === id).completed, 'completion sent after reconnecting');

  await teacher.page.locator('#refreshButton').click();
  await teacher.page.waitForFunction(() => document.querySelector('tbody .total').textContent === '2 / 9');
  await teacher.page.screenshot({ path: path.join(evidence, '2-teacher.png') });
  await row.locator('.student-button').click();
  await teacher.page.locator('#studentDialog[open]').waitFor();
  await teacher.page.screenshot({ path: path.join(evidence, '3-student.png') });
  await teacher.page.locator('#closeDialog').click();
  await teacher.page.locator('#classSelect').selectOption('P5');
  await teacher.page.locator('tbody', { hasText: '王大文' }).waitFor();
  await teacher.page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await teacher.page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await teacher.page.screenshot({ path: path.join(evidence, '4-teacher-phone.png') });
  await teacher.page.goto(`${base}/science-lab?lang=en-US`); await teacher.page.locator('#catalogTitle').waitFor();
  assert.equal(await teacher.page.locator('.teacher-link').isVisible(), true, 'the link stays on a phone');
  await teacher.page.screenshot({ path: path.join(evidence, '5-catalogue-phone.png') });

  // Students can neither open the page nor read the class.
  assert.equal((await one.context.request.get(`${base}/api/science-lab/teacher/summary`)).status(), 403);
  assert.equal(new URL((await one.context.request.get(`${base}/science-lab/teacher`)).url()).pathname, '/science-lab');
  const wrong = await one.context.request.put(`${base}/api/science-lab/progress`, { headers: { 'X-BuiO-Account': 'S302' }, data: { entries: [] } });
  assert.equal(wrong.status(), 403);

  // The free-exploration experiment shares the same record.
  const three = await device('S302');
  await three.context.addInitScript(() => { window.__CHANGE_LAB_QA__ = true; });
  await three.page.goto(`${base}/science-lab/material-changes/`);
  await three.page.waitForFunction(() => window.__changeLabTest && window.__changeLabTest.state().phase !== 'loading');
  assert.equal(await three.page.locator('#completionCount').innerText(), '0 / 9');
  await three.page.waitForTimeout(1300);
  await three.page.goto(`${base}/`);
  await until(async () => (await saved('S302')).some(item => item.experimentId === 'material-changes' && item.stepsTotal === 4 && item.session), 'material changes saved');
  assert.deepEqual(errors, []);
  console.log('Science progress passed: older data uploaded, second device resumes, offline finish sent, teacher view, account isolation.');
} catch (error) { console.error(output.slice(-3000), errors); throw error; }
finally { await browser.close(); server.kill(); await rm(folder, { recursive: true, force: true }).catch(() => {}); }
