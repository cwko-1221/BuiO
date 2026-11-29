import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const { QUESTION_SET_GRADES, QUESTION_SET_SUBJECTS, parseGrade, parseSubject } = require('../game-app/lib/questionSetMetadata');

assert.equal(parseGrade(null), null);
assert.equal(parseGrade(''), null);
assert.equal(parseGrade('general'), null);
assert.equal(parseGrade('P4'), 'P4');
assert.throws(() => parseGrade('P7'), err => err.statusCode === 400);

assert.equal(parseSubject(null), null);
assert.equal(parseSubject(''), null);
assert.equal(parseSubject('general'), null);
assert.equal(parseSubject('math'), 'math');
assert.throws(() => parseSubject('astrology'), err => err.statusCode === 400);

const configPath = require.resolve('../config');
const dbPath = require.resolve('../math-app/db/database');
const originalConfig = require.cache[configPath];
const originalDb = require.cache[dbPath];

const db = new PGlite();
const query = async (target, sql, args = []) => {
  const value = args.length ? await target.query(sql, args) : await target.exec(sql);
  const result = Array.isArray(value) ? value[value.length - 1] : value;
  return { ...result, rows: result?.rows || [], rowCount: result?.affectedRows ?? result?.rows?.length ?? 0 };
};
const pool = {
  query: (sql, args) => query(db, sql, args),
  connect: async () => ({ query: (sql, args) => query(db, sql, args), release() {} }),
};

// Start from a legacy schema without grade/subject to verify automatic migration on PGlite.
await db.exec(`
  CREATE TABLE users (studentid text PRIMARY KEY);
  INSERT INTO users VALUES ('T001');
  CREATE TABLE game_question_sets (
    id text PRIMARY KEY DEFAULT ('set-' || md5(random()::text)),
    title text NOT NULL,
    created_by text NOT NULL REFERENCES users(studentid) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE game_questions (
    id text PRIMARY KEY DEFAULT ('q-' || md5(random()::text)),
    set_id text NOT NULL REFERENCES game_question_sets(id) ON DELETE CASCADE,
    question text NOT NULL,
    choices jsonb NOT NULL,
    correct_index integer NOT NULL,
    order_index integer NOT NULL DEFAULT 0,
    image_data text
  );
`);

require.cache[configPath] = { id: configPath, filename: configPath, loaded: true, exports: { isProd: false, db: { mode: 'postgres' } } };
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: { getPool: () => pool } };

const express = require('express');
const app = express();
app.use(express.json({ limit: '4mb' }));
app.use((req, _res, next) => {
  req.session = { studentId: 'T001', role: 'teacher' };
  next();
});
app.get('/api/auth/me', (req, res) => res.json({ student: { studentId: req.session.studentId, name: 'Teacher', role: 'teacher' } }));
app.use('/api/games', require('../game-hub-app/routes/hub'));
app.use('/api/game/teacher', require('../game-app/routes/teacher'));
app.use('/shared', express.static(resolve('shared')));
app.use('/games/js', express.static(resolve('game-hub-app/public/js')));
app.use('/games/css', express.static(resolve('game-hub-app/public/css')));
app.get('/games', (_req, res) => res.sendFile(resolve('game-hub-app/public/index.html')));

const output = resolve('artifacts/quiz-mode-20261116');
mkdirSync(output, { recursive: true });
const server = await new Promise(resolveServer => {
  const listening = app.listen(0, '127.0.0.1', () => resolveServer(listening));
});
const base = `http://127.0.0.1:${server.address().port}`;
const executablePath = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean).find(existsSync);
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
const errors = [];
page.on('pageerror', err => errors.push(err.message));

async function fillNewBank(title, { grade = '', subject = '' } = {}) {
  await page.locator('#newSetBtn').click();
  await page.locator('#questionBankModal:not([hidden])').waitFor();
  assert.equal(await page.locator('#editorSetGrade').inputValue(), '');
  assert.equal(await page.locator('#editorSetSubject').inputValue(), '');
  await page.locator('#editorSetTitle').fill(title);
  if (grade) await page.locator('#editorSetGrade').selectOption(grade);
  if (subject) await page.locator('#editorSetSubject').selectOption(subject);
  const first = page.locator('.editor-question').first();
  await first.locator('.q-question').fill(`${title} Q1`);
  const inputs = first.locator('.q-choice-input');
  for (let i = 0; i < 4; i++) await inputs.nth(i).fill(`Choice ${i + 1}`);
  await first.locator('input[type="radio"]').first().check();
  await page.locator('.editor-question').nth(2).locator('.remove-question').click();
  await page.locator('.editor-question').nth(1).locator('.remove-question').click();
}

try {
  await page.goto(`${base}/games`);
  await page.waitForSelector('#teacherView.active [data-select-set="demo"]');

  assert.deepEqual(await page.locator('#filterGrade option').evaluateAll(opts => opts.map(o => o.value)),
    ['all', 'general', ...QUESTION_SET_GRADES]);
  assert.deepEqual(await page.locator('#filterSubject option').evaluateAll(opts => opts.map(o => o.value)),
    ['all', 'general', ...QUESTION_SET_SUBJECTS]);

  for (const selector of ['#filterGrade option', '#filterSubject option']) {
    const style = await page.locator(selector).first().evaluate(opt => {
      const s = getComputedStyle(opt);
      return { color: s.color, backgroundColor: s.backgroundColor };
    });
    assert.deepEqual(style, { color: 'rgb(246, 247, 255)', backgroundColor: 'rgb(23, 27, 53)' });
  }

  // 1. Create a bank without setting grade or subject -> categorized as 通用 (General)
  await fillNewBank('General Bank');
  const modalOptionStyle = await page.locator('#editorSetGrade option').first().evaluate(opt => {
    const s = getComputedStyle(opt);
    return { color: s.color, backgroundColor: s.backgroundColor };
  });
  assert.deepEqual(modalOptionStyle, { color: 'rgb(246, 247, 255)', backgroundColor: 'rgb(23, 27, 53)' });
  await page.locator('#saveSetBtn').click();
  await page.locator('#questionBankModal[hidden]').waitFor({ state: 'attached' });
  await page.waitForFunction(() => [...document.querySelectorAll('.hub-set b')].some(b => b.textContent === 'General Bank'));

  // 2. Create a P4 Maths bank
  await fillNewBank('P4 Fractions', { grade: 'P4', subject: 'math' });
  await page.screenshot({ path: resolve(output, 'hub-editor-metadata.png') });
  await page.locator('#saveSetBtn').click();
  await page.locator('#questionBankModal[hidden]').waitFor({ state: 'attached' });
  await page.waitForFunction(() => [...document.querySelectorAll('.hub-set b')].some(b => b.textContent === 'P4 Fractions'));

  // 3. Create a P2 bank with unset subject -> P2 + 科目：通用
  await fillNewBank('P2 Mixed', { grade: 'P2' });
  await page.locator('#saveSetBtn').click();
  await page.locator('#questionBankModal[hidden]').waitFor({ state: 'attached' });
  await page.waitForFunction(() => [...document.querySelectorAll('.hub-set b')].some(b => b.textContent === 'P2 Mixed'));

  const allTitles = ['示範題庫（常識問答）', '晶核學院綜合題庫', 'P2 Mixed', 'P4 Fractions', 'General Bank'];
  const visibleTitles = () => page.locator('#hubSetList .hub-set b').allTextContents();
  assert.deepEqual(await visibleTitles(), allTitles);

  // Filter by Grade = P4
  await page.locator('#filterGrade').selectOption('P4');
  assert.deepEqual(await visibleTitles(), ['P4 Fractions']);
  assert.equal(await page.locator('#gameStep').evaluate(el => el.classList.contains('locked')), true, 'filtering out selected bank clears stale game selection');

  // Select P4 Fractions, verify tags, then filter to empty -> clear filters
  await page.locator('#hubSetList [data-select-set]').first().click();
  assert.equal(await page.locator('#gameStep').evaluate(el => el.classList.contains('locked')), false);
  await page.locator('#filterSubject').selectOption('pe');
  await page.waitForSelector('#clearBankFiltersBtn');
  assert.equal(await page.locator('#gameStep').evaluate(el => el.classList.contains('locked')), true);
  await page.locator('#clearBankFiltersBtn').click();
  assert.deepEqual(await visibleTitles(), allTitles);

  // Filter by Grade = general & Subject = general -> includes General Bank + builtins, excludes P4 & P2
  await page.locator('#filterGrade').selectOption('general');
  await page.locator('#filterSubject').selectOption('general');
  assert.deepEqual(await visibleTitles(), ['示範題庫（常識問答）', '晶核學院綜合題庫', 'General Bank']);

  // Filter by Grade = P2 & Subject = general -> matches P2 Mixed
  await page.locator('#filterGrade').selectOption('P2');
  assert.deepEqual(await visibleTitles(), ['P2 Mixed']);

  // Edit P2 Mixed -> verify persisted grade P2 and subject '', change to P5 + science -> filters auto-clear so edited set stays visible
  await page.locator('#hubSetList [data-edit-set]').first().click();
  await page.locator('#questionBankModal:not([hidden])').waitFor();
  assert.equal(await page.locator('#editorSetGrade').inputValue(), 'P2');
  assert.equal(await page.locator('#editorSetSubject').inputValue(), '');
  await page.locator('#editorSetGrade').selectOption('P5');
  await page.locator('#editorSetSubject').selectOption('science');
  await page.locator('#saveSetBtn').click();
  await page.locator('#questionBankModal[hidden]').waitFor({ state: 'attached' });
  await page.waitForFunction(() => document.querySelector('#hubSetList .hub-set.selected b')?.textContent === 'P2 Mixed');
  assert.equal(await page.locator('#filterGrade').inputValue(), 'all');
  assert.equal(await page.locator('#filterSubject').inputValue(), 'all');

  await page.screenshot({ path: resolve(output, 'hub-bank-filters.png'), fullPage: true });

  // Verify clicking backdrop or pressing Escape does NOT close editor, and inserting between questions persists order
  await page.locator('#newSetBtn').click();
  await page.locator('#questionBankModal:not([hidden])').waitFor();
  await page.locator('#editorSetTitle').fill('Insert Order Test');
  const qBlocks = page.locator('.editor-question');
  for (let q = 0; q < 3; q++) {
    const block = qBlocks.nth(q);
    await block.locator('.q-question').fill(`Orig ${q + 1}`);
    const choices = block.locator('.q-choice-input');
    for (let i = 0; i < 4; i++) await choices.nth(i).fill(`O${q + 1}-${i + 1}`);
    await block.locator('input[type="radio"]').first().check();
  }
  await page.mouse.click(8, 8);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#questionBankModal').isVisible(), true, 'backdrop click and Escape never close the question bank editor');

  // Insert between Orig 1 and Orig 2 (the 2nd .insert-question-button)
  await page.locator('.insert-question-button').nth(1).click();
  assert.equal(await qBlocks.count(), 4);
  assert.deepEqual(await qBlocks.locator('.question-number').allTextContents(), ['第 1 題', '第 2 題', '第 3 題', '第 4 題']);
  const inserted = qBlocks.nth(1);
  await inserted.locator('.q-question').fill('Inserted Middle');
  for (let i = 0; i < 4; i++) await inserted.locator('.q-choice-input').nth(i).fill(`Mid-${i + 1}`);
  await inserted.locator('input[type="radio"]').nth(2).check();
  await page.screenshot({ path: resolve(output, 'hub-editor-insert.png') });
  await page.locator('#saveSetBtn').click();
  await page.locator('#questionBankModal[hidden]').waitFor({ state: 'attached' });
  await page.waitForFunction(() => document.querySelector('#hubSetList .hub-set.selected b')?.textContent === 'Insert Order Test');

  // Reopen via Edit and verify saved order, then close strictly with X (#closeEditorBtn)
  await page.locator('#hubSetList .hub-set-row', { hasText: 'Insert Order Test' }).locator('[data-edit-set]').click();
  await page.locator('#questionBankModal:not([hidden])').waitFor();
  assert.deepEqual(await page.locator('.editor-question .q-question').evaluateAll(inputs => inputs.map(i => i.value)),
    ['Orig 1', 'Inserted Middle', 'Orig 2', 'Orig 3']);
  await page.locator('#closeEditorBtn').click();
  await page.locator('#questionBankModal[hidden]').waitFor({ state: 'attached' });

  assert.deepEqual(errors, []);

  // Verify invalid grade/subject returns 400
  const badRes = await page.evaluate(async () => {
    const res = await fetch('/api/game/teacher/sets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Bad', grade: 'P9', questions: [{ question: 'Q', choices: ['A', 'B'], correctIndex: 0 }] }),
    });
    return { status: res.status, body: await res.json() };
  });
  assert.equal(badRes.status, 400);
  assert.match(badRes.body.message, /年級/);

  console.log(JSON.stringify({ checks: ['metadata validation', 'PGlite legacy schema migration', 'default 通用 when unset', 'grade and subject filters', 'clear empty filters', 'edit metadata round-trip', 'dark dropdown contrast', 'backdrop and Escape keep editor open', 'insert question between questions'], output }, null, 2));
} finally {
  await browser.close();
  await new Promise(resolveServer => server.close(resolveServer));
  await db.close();
  if (originalConfig) require.cache[configPath] = originalConfig; else delete require.cache[configPath];
  if (originalDb) require.cache[dbPath] = originalDb; else delete require.cache[dbPath];
}
