// End-to-end browser verification of Chinese/English/Maths A/B group assignment
// in 網上功課: editor group selector, publish dialog pre-fill & split-class notice,
// student visibility enforcement across subjects/groups, and teacher results.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcrypt';
import { chromium, webkit } from 'playwright';

const safari = process.argv.includes('--safari');
const root = path.resolve(import.meta.dirname, '..');
const shots = path.join(root, 'tmp', `online-homework-groups${safari ? '-safari' : ''}`);
fs.mkdirSync(shots, { recursive: true });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-oh-groups-'));
const file = path.join(dir, 'db.json');
const passwordhash = bcrypt.hashSync('fixture-password', 4);

const users = [
  { studentid: 'T1', name: '陳老師', role: 'teacher', classname: '', classno: null, chinesegroup: '', englishgroup: '', mathgroup: '', language: 'zh-HK', passwordhash },
  { studentid: 'S1', name: '小明', role: 'student', classname: 'P4', classno: 1, chinesegroup: 'A組', englishgroup: 'B組', mathgroup: 'A組', language: 'zh-HK', passwordhash },
  { studentid: 'S2', name: '小美', role: 'student', classname: 'P4', classno: 2, chinesegroup: 'B組', englishgroup: 'A組', mathgroup: 'B組', language: 'zh-HK', passwordhash },
  { studentid: 'S3', name: '小強', role: 'student', classname: 'P4', classno: 3, chinesegroup: '', englishgroup: '', mathgroup: '', language: 'zh-HK', passwordhash },
  { studentid: 'S4', name: '小華', role: 'student', classname: 'P1', classno: 1, chinesegroup: '', englishgroup: '', mathgroup: '', language: 'zh-HK', passwordhash },
];
fs.writeFileSync(file, JSON.stringify({ users }));

const port = 4700 + Math.floor(Math.random() * 200);
const base = `http://127.0.0.1:${port}`;
const noExtraAccounts = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [[`CLOUDFLARE_ACCOUNT_ID${i + 2}`, ''], [`CLOUDFLARE_AI_TOKEN${i + 2}`, ''], [`CLOUDFLARE_ACCOUNT_NAME${i + 2}`, ''], [`OPENROUTER_API_KEY${i + 2}`, ''], [`OPENROUTER_ACCOUNT_NAME${i + 2}`, ''], [`GEMINI_API_KEY${i + 2}`, ''], [`GEMINI_ACCOUNT_NAME${i + 2}`, '']]).flat().concat([['CLOUDFLARE_ACCOUNT_NAME', ''], ['OPENROUTER_ACCOUNT_NAME', ''], ['GEMINI_ACCOUNT_NAME', '']]));
const server = spawn(process.execPath, ['server.js'], {
  cwd: root,
  env: {
    ...process.env, PORT: String(port), BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '',
    NODE_ENV: 'test', SESSION_SECRET: 'oh-groups-live', ADMIN_PASSWORD: '246810',
    GOOGLE_CREDENTIALS_JSON: '', ...noExtraAccounts, GEMINI_API_KEY: '', OPENROUTER_API_KEY: '', CLOUDFLARE_ACCOUNT_ID: '', CLOUDFLARE_AI_TOKEN: '',
  },
});
const log = [], errors = [];
for (const stream of [server.stdout, server.stderr]) stream.on('data', part => log.push(String(part)));

let browser, failure;
const wide = page => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const shot = (page, name) => page.screenshot({ path: path.join(shots, `${name}.png`) });

async function open(id, options = {}) {
  const context = await browser.newContext({ locale: 'zh-HK', ...options });
  const login = await context.request.post(`${base}/api/auth/login`, { data: { studentId: id, password: 'fixture-password' } });
  assert.equal(login.status(), 200, `login ${id}`);
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(`${id}: ${error.message}`));
  page.setDefaultTimeout(12000);
  return { context, page };
}

async function addSimpleChoice(page, prompt) {
  await page.click('[data-add="choice"]');
  const card = page.locator('.qcard').last();
  await card.locator('[data-f="prompt"]').fill(prompt);
  await card.locator('[data-option="0"]').fill('甲');
  await card.locator('[data-option="1"]').fill('乙');
  await card.locator('[data-option="2"]').fill('丙');
  await card.locator('[data-option="3"]').fill('丁');
}

try {
  for (let i = 0; i < 150; i++) {
    try { if ((await fetch(`${base}/health/live`)).ok) break; } catch { /* starting */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  browser = await (safari ? webkit.launch() : chromium.launch());

  const { page: teacher } = await open('T1', { viewport: { width: 1280, height: 860 } });
  await teacher.goto(`${base}/online-homework`);

  // 1. Editor group selector appears for P4 Chinese (split A/B), hides for P1 Chinese (ungrouped) and Science.
  await teacher.click('[data-do="new"]');
  await teacher.waitForSelector('[data-c="subject"]');
  // Default grade is P3 (no P3 students in roster -> hidden)
  assert.equal(await teacher.locator('#groupField').isVisible(), false, 'P3 has no groups so group selector is hidden');

  await teacher.selectOption('[data-c="grade"]', 'P4');
  await teacher.waitForSelector('#groupField:not([hidden])');
  assert.deepEqual(
    await teacher.locator('[data-c="group"] option').allInnerTexts(),
    ['全班', 'A組', 'B組'],
    'P4 Chinese shows Whole class, A組, B組',
  );

  // Switch to Science -> group hides and clears.
  await teacher.selectOption('[data-c="group"]', 'A組');
  await teacher.selectOption('[data-c="subject"]', 'science');
  assert.equal(await teacher.locator('#groupField').isVisible(), false, 'Science has no subject groups');

  // Back to Chinese -> group was cleared when switching through Science; re-select P1 (ungrouped class) -> hidden.
  await teacher.selectOption('[data-c="subject"]', 'chinese');
  assert.equal(await teacher.locator('#groupField').isVisible(), true);
  assert.equal(await teacher.inputValue('[data-c="group"]'), '', 'group cleared after switching through non-grouped subject');
  await teacher.selectOption('[data-c="grade"]', 'P1');
  assert.equal(await teacher.locator('#groupField').isVisible(), false, 'P1 has no groups so group selector hides');

  // 2. Create and publish P4 Chinese A組 homework directly via editor group dropdown.
  await teacher.selectOption('[data-c="grade"]', 'P4');
  await teacher.selectOption('[data-c="group"]', 'A組');
  await teacher.fill('[data-c="title"]', 'P4中文A組練習');
  assert.match(await teacher.locator('#ai .aifor').innerText(), /中文 · 閱讀理解 · P4 · A組/);
  await shot(teacher, 'editor-p4-group-a');
  await addSimpleChoice(teacher, '哪一個是甲？');
  assert.ok(await wide(teacher) <= 0, 'desktop editor has no overflow with 5 setup fields');

  // Reload to verify content.group persisted in autosave.
  await teacher.waitForFunction(() => document.querySelector('.saved')?.textContent === '已儲存');
  await teacher.reload();
  await teacher.waitForSelector('#groupField:not([hidden])');
  assert.equal(await teacher.inputValue('[data-c="group"]'), 'A組', 'selected group survives reload');

  // Check worksheet preview includes the group.
  await teacher.click('a[href^="#print/"]');
  await teacher.waitForSelector('.paper .facts');
  assert.match(await teacher.locator('.paper .facts').innerText(), /P4 · A組/);
  await teacher.click('a[href^="#edit/"]');
  await teacher.waitForSelector('[data-do="publish"]');

  // Open publish dialog: P4 + 中文 + A組 already pre-selected, matched 1 / 4, no split-group warning.
  await teacher.click('[data-do="publish"]');
  await teacher.waitForSelector('#go');
  assert.equal(await teacher.locator('#groupNote').isVisible(), false, 'no warning when A組 already selected');
  assert.equal(await teacher.locator('[data-audience-control="subject"]').inputValue(), 'chineseGroup');
  assert.equal(await teacher.locator('[data-audience-control="group"][value="A組"]').isChecked(), true);
  assert.equal(await teacher.locator('[data-audience-control="group"][value="B組"]').isChecked(), false);
  assert.match(await teacher.locator('.classroom-audience__count').innerText(), /1 \/ 4/);
  await shot(teacher, 'publish-preselected-a');
  await teacher.click('#go');
  await teacher.waitForSelector('.stats');
  assert.match(await teacher.locator('.stats').innerText(), /0 \/ 1/, 'only 1 P4 Chinese A組 student expected');
  assert.match(await teacher.locator('tbody').innerText(), /小明/);
  assert.match(await teacher.locator('tbody .grouptag').innerText(), /A組/);
  assert.doesNotMatch(await teacher.locator('tbody').innerText(), /小美|小強|小華/);
  await shot(teacher, 'results-group-a');
  const zhAId = new URL(teacher.url()).hash.split('/')[1];

  // 3. Create P4 English A組 homework WITHOUT picking group in editor:
  // publish dialog pre-selects English so A組/B組 checkboxes are immediately visible,
  // shows the split-group reminder until A組 is ticked!
  await teacher.goto(`${base}/online-homework`);
  await teacher.click('[data-do="new"]');
  await teacher.waitForSelector('[data-c="subject"]');
  await teacher.selectOption('[data-c="subject"]', 'english');
  await teacher.selectOption('[data-c="grade"]', 'P4');
  await teacher.fill('[data-c="title"]', 'P4 English Group A');
  await addSimpleChoice(teacher, 'Pick A');
  await teacher.click('[data-do="publish"]');
  await teacher.waitForSelector('#go');
  assert.equal(await teacher.locator('[data-audience-control="subject"]').inputValue(), 'englishGroup', 'English is pre-selected in publish dialog');
  assert.equal(await teacher.locator('#groupNote').isVisible(), true, 'split-group reminder shows when no group is ticked');
  assert.match(await teacher.locator('#groupNote').innerText(), /P4 英文有分組（A組、B組）/);
  await shot(teacher, 'publish-split-notice');
  await teacher.locator('[data-audience-control="group"][value="A組"]').check();
  assert.equal(await teacher.locator('#groupNote').isVisible(), false, 'reminder hides once A組 is ticked');
  assert.match(await teacher.locator('.classroom-audience__count').innerText(), /1 \/ 4/);
  await teacher.click('#go');
  await teacher.waitForSelector('.stats');
  assert.match(await teacher.locator('.stats').innerText(), /0 \/ 1/);
  assert.match(await teacher.locator('tbody').innerText(), /小美/);
  assert.doesNotMatch(await teacher.locator('tbody').innerText(), /小明/);
  const enAId = new URL(teacher.url()).hash.split('/')[1];

  // 4. Create P4 Math B組 homework and check mobile editor layout (360x700).
  await teacher.setViewportSize({ width: 360, height: 700 });
  await teacher.goto(`${base}/online-homework`);
  await teacher.click('[data-do="new"]');
  await teacher.waitForSelector('[data-c="subject"]');
  await teacher.selectOption('[data-c="subject"]', 'math');
  await teacher.selectOption('[data-c="grade"]', 'P4');
  await teacher.selectOption('[data-c="group"]', 'B組');
  await teacher.fill('[data-c="title"]', 'P4數學B組練習');
  assert.ok(await wide(teacher) <= 0, 'mobile editor has no horizontal overflow with group selector');
  assert.ok((await teacher.locator('[data-c="group"]').boundingBox()).width >= 120, 'mobile group select sits in 2-column grid');
  await shot(teacher, 'editor-mobile-group');
  await addSimpleChoice(teacher, '1+1=?');
  await teacher.click('[data-do="publish"]');
  await teacher.waitForSelector('#go');
  assert.equal(await teacher.locator('[data-audience-control="subject"]').inputValue(), 'mathGroup');
  assert.equal(await teacher.locator('[data-audience-control="group"][value="B組"]').isChecked(), true);
  await teacher.click('#go');
  await teacher.waitForSelector('.stats');
  assert.match(await teacher.locator('tbody').innerText(), /小美/);
  const maBId = new URL(teacher.url()).hash.split('/')[1];

  // 5. Verify real student views across all 4 students!
  const checkStudent = async (sid, expectedTitles, forbiddenId) => {
    const { context, page } = await open(sid, { viewport: { width: 820, height: 1000 } });
    await page.goto(`${base}/online-homework`);
    await page.waitForSelector('.hws');
    const titles = await page.locator('.hw strong').allInnerTexts();
    assert.deepEqual(titles.sort(), [...expectedTitles].sort(), `${sid} sees only their group homework`);
    if (forbiddenId) {
      const direct = await context.request.get(`${base}/api/online-homework/mine/${forbiddenId}`);
      assert.equal(direct.status(), 404, `${sid} cannot open another group's homework`);
    }
    await context.close();
  };

  await checkStudent('S1', ['P4中文A組練習'], enAId);
  await checkStudent('S2', ['P4 English Group A', 'P4數學B組練習'], zhAId);
  await checkStudent('S3', [], zhAId);
  await checkStudent('S4', [], maBId);

  assert.deepEqual(errors, []);
  console.log(`Online homework A/B groups live test passed. Screenshots: ${path.relative(root, shots)}`);
} catch (error) {
  failure = error;
} finally {
  if (failure) {
    console.error(log.join('').slice(-1500), errors);
    for (const ctx of browser?.contexts() || []) {
      for (const [i, p] of ctx.pages().entries()) {
        await p.screenshot({ path: path.join(shots, `failed-${i}.png`) }).catch(() => {});
      }
    }
  }
  await browser?.close();
  server.kill();
  fs.rmSync(dir, { recursive: true, force: true });
}
if (failure) throw failure;
