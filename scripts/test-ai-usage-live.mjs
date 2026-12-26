// The daily allowance on the AI chat page, in a real browser. Add --safari for Safari's engine.
import assert from 'node:assert/strict';
import { start } from './lib-online-homework-live.mjs';

const { base, chat, errors, open, shot, wide, finish, shots } = await start('ai-usage');
let failure;
try {
  const { page } = await open('T1', { viewport: { width: 1280, height: 800 } });
  await page.goto(`${base}/ai-chat`);
  const button = page.locator('#usage'), panel = page.locator('#usagePanel');
  await button.waitFor();
  assert.match(await button.innerText(), /今日 AI\s*剩餘 約 10,000/);
  chat.text = '這是一段較長的回答。'.repeat(120); chat.pace = 1;
  await page.fill('#text', '請寫一段文字');
  await page.click('#go');
  // The figure follows by itself once the answer is finished.
  await page.waitForFunction(() => /9,9\d\d/.test(document.querySelector('#usage').innerText));
  await button.click();
  await panel.waitFor();
  assert.match(await panel.innerText(), /剩餘，每日共 10,000[\s\S]*已用 約 \d+[\s\S]*(上午)?8:00 重設[\s\S]*全校老師共用[\s\S]*估算/);
  await shot(page, 'open');
  await page.keyboard.press('Escape');
  assert.equal(await panel.isHidden(), true);
  chat.broken = true;
  await page.fill('#text', '再寫一段');
  await page.click('#go');
  await page.waitForFunction(() => /已用完/.test(document.querySelector('#usage').innerText));
  await button.click();
  assert.match(await panel.innerText(), /Cloudflare 表示今日的免費額度已用完/);
  await shot(page, 'used-up');
  await page.mouse.click(300, 700);
  assert.equal(await panel.isHidden(), true, 'a click elsewhere closes it');

  const phone = await open('T1', { viewport: { width: 360, height: 700 }, hasTouch: true });
  await phone.page.goto(`${base}/ai-chat`);
  await phone.page.locator('#usage').waitFor();
  await shot(phone.page, 'phone');
  await phone.page.click('#usage');
  await shot(phone.page, 'phone-open');
  assert.ok(await wide(phone.page) <= 0, 'nothing sticks out on a phone');
  const title = await phone.page.locator('.bui-title').evaluate(node => [node.getBoundingClientRect().height, node.scrollWidth - node.clientWidth]);
  assert.ok(title[0] < 60 && title[1] <= 0, `the title still fits: ${title}`);
  assert.deepEqual(errors, []);
  console.log(`The daily AI allowance works in the browser. Pictures: ${shots}`);
} catch (error) { failure = error; } finally { await finish(failure); }
if (failure) { console.error(failure); process.exitCode = 1; }
