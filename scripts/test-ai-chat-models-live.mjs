// Choosing the AI model on the chat page, in a real browser. Add --safari for Safari's engine.
import assert from 'node:assert/strict';
import path from 'node:path';
import sharp from 'sharp';
import { start, safari } from './lib-online-homework-live.mjs';

const { base, chat, errors, open, shot, wide, finish, shots, folder } = await start('ai-chat-models');
const GEMMA = 'gemma-4-26b-a4b-it', QWEN = 'qwen3.8-27b';
let failure;
try {
  const { context, page } = await open('T1', { viewport: { width: 1280, height: 800 } });
  const button = page.locator('#model'), panel = page.locator('#modelPanel');
  const send = async text => {
    const before = await page.locator('.answer .tools').count();
    await page.fill('#text', text);
    await page.click('#go');
    await page.waitForFunction(n => !document.querySelector('#live') && document.querySelectorAll('.answer .tools').length > n, before);
  };
  await page.goto(`${base}/ai-chat`);
  await button.waitFor();
  assert.match(await button.innerText(), /自動\s*用量低/);
  await shot(page, 'closed');
  chat.pace = 1;
  await send('第一題');
  assert.equal(chat.models.at(-1), GEMMA);
  assert.match(await page.locator('.by').innerText(), /由 Gemma 4 回答/);

  // Each card says when to use the model and how much it takes.
  await button.click();
  await panel.waitFor();
  assert.equal(await panel.locator('.pick').count(), 3);
  assert.match(await panel.locator('.pick').nth(0).innerText(), /自動[\s\S]*用量低[\s\S]*有圖片時用量高[\s\S]*推薦[\s\S]*Gemma 4[\s\S]*Qwen 3\.8/);
  assert.match(await panel.locator('.pick').nth(1).innerText(), /Gemma 4[\s\S]*用量低[\s\S]*推薦[\s\S]*留意[\s\S]*約 \d+ Neurons/);
  assert.match(await panel.locator('.pick').nth(2).innerText(), /Qwen 3\.8[\s\S]*用量高[\s\S]*推薦[\s\S]*留意[\s\S]*約 \d+ Neurons/);
  await shot(page, 'open');
  await panel.locator('.pick').nth(2).click();
  assert.equal(await panel.isHidden(), true, 'a tap chooses and closes');
  assert.match(await button.innerText(), /Qwen 3\.8\s*用量高/);
  await send('第二題');
  assert.equal(chat.models.at(-1), QWEN);
  await shot(page, 'answered');

  // The keyboard: arrows go through the choices, Enter closes without sending anything.
  await button.focus();
  await page.keyboard.press('Enter');
  await panel.waitFor();
  await page.keyboard.press('ArrowUp');
  assert.equal(await panel.isHidden(), false);
  const asked = chat.models.length;
  await page.keyboard.press('Enter');
  assert.equal(await panel.isHidden(), true);
  assert.match(await button.innerText(), /Gemma 4/);
  assert.equal(chat.models.length, asked);
  await button.click();
  await page.keyboard.press('Escape');
  assert.equal(await panel.isHidden(), true);
  await button.click();
  await page.mouse.click(700, 200);
  assert.equal(await panel.isHidden(), true, 'a click elsewhere closes it');

  // The choice and each answer's model are still there afterwards.
  await page.reload();
  await page.waitForSelector('.by');
  assert.match(await button.innerText(), /Gemma 4/);
  assert.deepEqual(await page.locator('.by').allInnerTexts(), ['由 Gemma 4 回答', '由 Qwen 3.8 回答']);

  // With a picture: a warning beside Gemma, and the platform's own choice becomes the dear one.
  const file = path.join(folder, 'work.jpg');
  await sharp({ create: { width: 600, height: 400, channels: 3, background: '#e8efe9' } }).jpeg().toFile(file);
  await page.click('#newChat');
  await page.setInputFiles('#file', file);
  await page.waitForSelector('.tray .warn');
  await shot(page, 'picture-warning');
  await button.click();
  await panel.locator('.pick').nth(0).click();
  assert.equal(await page.locator('.tray .warn').count(), 0);
  assert.match(await button.innerText(), /自動\s*用量高/);
  await page.fill('#text', '這是甚麼？');
  await page.click('#go');
  await page.waitForSelector('.by');
  assert.equal(chat.models.at(-1), QWEN);

  for (const [name, width, height] of [['phone', 360, 640], ['tablet', 1024, 768]]) {
    const small = await open('T1', { viewport: { width, height }, hasTouch: true });
    await small.page.goto(`${base}/ai-chat`);
    await small.page.locator('#model').waitFor();
    await shot(small.page, `${name}-closed`);
    await small.page.click('#model');
    await small.page.locator('#modelPanel').waitFor();
    await shot(small.page, `${name}-open`);
    assert.ok(await wide(small.page) <= 0, `nothing sticks out on a ${name}`);
    const box = await small.page.locator('#modelPanel').boundingBox();
    assert.ok(box.y >= 50 && box.x >= 0 && box.x + box.width <= width, `the cards are on the screen: ${JSON.stringify(box)}`);
    await small.context.close();
  }
  await context.addCookies([{ name: 'buiLang', value: 'en-US', url: base }]);
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(`${base}/ai-chat`);
  await button.click();
  await panel.waitFor();
  assert.ok(!/ac\.|model\.|[\u4e00-\u9fff]/.test(await panel.innerText() + await button.innerText()));
  assert.ok(await wide(page) <= 0);
  await shot(page, 'phone-english');
  assert.deepEqual(errors.filter(line => !/due to access control checks/.test(line)), []);
  console.log(`Choosing a model works in the browser${safari ? ' (Safari engine)' : ''}. Pictures: ${shots}`);
} catch (error) { failure = error; }
await finish(failure);
if (failure) throw failure;
