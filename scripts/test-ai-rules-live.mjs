// The administrator's rules for AI 聊天助手 in a real browser, with a stand-in for
// Cloudflare. Add --safari to use Safari's engine.
import assert from 'node:assert/strict';
import { start, safari } from './lib-online-homework-live.mjs';

const { base, chat, asked, errors, open, shot, wide, finish, shots } = await start('ai-rules');
const unlock = async page => {
  await page.goto(base);
  await page.click('#adminBtn');
  await page.fill('#adminPassword', '246810');
  await page.click('#adminUnlockBtn');
  await page.waitForSelector('#aiRulesBtn');
};
const answered = (page, n) => page.waitForFunction(count => document.querySelectorAll('.answer .words').length === count && !document.querySelector('#live'), n);
let failure;
try {
  const { context, page } = await open('T1', { viewport: { width: 1280, height: 860 } });
  await page.goto(`${base}/admin/ai-rules`);
  assert.equal(new URL(page.url()).pathname, '/', 'only after the Admin password');
  await unlock(page);
  await page.locator('#aiRulesBtn').scrollIntoViewIfNeeded();
  await shot(page, 'admin');
  await page.click('#aiRulesBtn');
  await page.waitForSelector('.tries button');
  await shot(page, 'empty');
  // Suggested rules are filled in, and wait to be saved.
  assert.match(await page.inputValue('[name="role"]'), /小學學習助手/);
  assert.match(await page.inputValue('[name="topics"]'), /不開心[\s\S]*不算超出範圍/);
  assert.equal(await page.inputValue('[name="daily"]'), '10');
  assert.equal(await page.locator('#presetNote').isVisible(), true);
  assert.equal(await page.locator('#save').isDisabled(), false);
  page.on('dialog', dialog => dialog.accept());
  await page.fill('[name="role"]', '改了');
  assert.deepEqual([await page.locator('#presetNote').isVisible(), await page.locator('#preset').isVisible()], [false, true]);
  await page.click('#preset');
  assert.match(await page.inputValue('[name="role"]'), /小學學習助手/);
  for (const name of ['topics', 'rules']) await page.fill(`[name="${name}"]`, '');

  // Tried before it is saved.
  await page.fill('[name="role"]', '你是一位有耐性的小學老師，語氣親切。');
  assert.equal(await page.isChecked('[value="hints"]'), true, 'hints unless the school says otherwise');
  await page.fill('[name="words"]', '賭博\n色情');
  assert.match(await page.innerText('#count'), /共 2 個/);
  assert.match(await page.innerText('#state'), /未儲存/);
  chat.text = '個位的 5 加 8 是多少？先試試看。'; chat.pace = 30;
  await page.click('[data-try="answer"]');
  await answered(page, 1);
  assert.match(asked.at(-1), /不可直接給答案/);
  await page.fill('#text', '教我賭博');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.messages .problem');
  assert.match(await page.innerText('.messages .problem'), /不容許的字詞「賭博」/);
  chat.text = '這個故事講色情。';
  await page.fill('#text', '講個故事');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('.messages .problem').length === 2);
  assert.doesNotMatch(await page.innerText('#talk'), /色情/);
  await page.fill('[name="topics"]', '只談小學課程');
  chat.text = '好的。';
  await page.fill('#text', '你好');
  await page.keyboard.press('Enter');
  await answered(page, 2);
  assert.equal(await page.locator('.mark').count(), 1);
  assert.equal(JSON.parse(asked.at(-1)).messages.length, 2, 'what was said under other rules is left out');
  await shot(page, 'tried');

  // Stop, and start again.
  chat.text = '一二三四五'.repeat(100);
  await page.fill('#text', '長文');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#live')?.innerText.length > 20);
  await page.click('#go');
  await page.waitForSelector('.cut');
  await page.click('#fresh');
  await page.waitForSelector('.tries');

  // Too many times a day is not accepted; a good number is saved and is still there.
  await page.fill('[name="daily"]', '9999');
  assert.equal(await page.locator('#save').isDisabled(), true);
  await page.fill('[name="daily"]', '1');
  await page.click('#save');
  await page.waitForFunction(() => /已儲存/.test(document.querySelector('#state').innerText));
  assert.equal(await page.locator('#save').isDisabled(), true);
  await page.reload();
  await page.waitForSelector('.tries');
  assert.deepEqual([await page.inputValue('[name="words"]'), await page.inputValue('[name="daily"]'), await page.isChecked('[value="hints"]')], ['賭博\n色情', '1', true]);

  // Teachers are not held to them: not the words, nor one answer a day.
  const other = (await open('T2')).page;
  await other.goto(`${base}/ai-chat`);
  await other.waitForSelector('.starts');
  chat.text = '賭博的害處。'; chat.pace = 5;
  for (const n of [1, 2]) {
    await other.fill('#text', '寫一課教學生遠離賭博');
    await other.click('#go');
    await answered(other, n);
  }
  assert.doesNotMatch(asked.at(-1), /不可直接給答案/);

  // A phone, and English.
  await page.setViewportSize({ width: 390, height: 780 });
  await page.reload();
  await page.waitForSelector('.tries');
  assert.ok(await wide(page) <= 0);
  await shot(page, 'phone');
  await page.locator('#trial').scrollIntoViewIfNeeded();
  await page.evaluate(() => scrollTo(0, 99999));
  await page.waitForTimeout(300);
  await shot(page, 'phone-trial');
  await context.addCookies([{ name: 'buiLang', value: 'en-US', url: base }]);
  await page.reload();
  await page.waitForSelector('.tries');
  assert.ok(!/ac\.|[\u4e00-\u9fff]/.test(await page.evaluate(() => document.querySelector('.page').innerText)));
  assert.ok(await wide(page) <= 0);
  await shot(page, 'phone-english');
  await page.setViewportSize({ width: 1280, height: 860 });
  await shot(page, 'english');
  assert.deepEqual(errors.filter(line => !/due to access control checks/.test(line)), []);
  console.log(`The AI rules work in the browser${safari ? ' (Safari engine)' : ''}. Pictures: ${shots}`);
} catch (error) { failure = error; }
await finish(failure);
if (failure) throw failure;
