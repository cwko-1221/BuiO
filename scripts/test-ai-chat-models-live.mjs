// Choosing the AI model on the chat page, in a real browser. Add --safari for Safari's engine.
import assert from 'node:assert/strict';
import path from 'node:path';
import sharp from 'sharp';
import { start, safari } from './lib-online-homework-live.mjs';

const { base, chat, free, errors, open, shot, wide, finish, shots, folder } = await start('ai-chat-models', {
  extraEnv: { OPENROUTER_API_KEY: 'openrouter-stand-in', OPENROUTER_BASE_URL: '', GOOGLE_AI: '', NODE_OPTIONS: '--require=./tests/fixtures/openrouter-stand-in.cjs' },
});
const GEMMA = 'gemma-4-26b-a4b-it', QWEN = 'qwen3.8-27b', GLM = 'z-ai/glm-5.3:free', NEMOTRON = 'nvidia/nemotron-3.5-super-vl:free';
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
  assert.match(await button.innerText(), /自動\s*OpenRouter/);
  await page.locator('#freeUsage').waitFor();
  assert.match(await page.locator('#freeUsage').innerText(), /剩 47 次/);
  await button.click();
  await panel.locator('input[value="gemma"]').click();
  await shot(page, 'closed');
  chat.pace = 1;
  await send('第一題');
  assert.equal(chat.models.at(-1), GEMMA);
  assert.match(await page.locator('.by').innerText(), /由 Gemma 4 回答/);

  // Each card says when to use the model and how much it takes.
  await button.click();
  await panel.waitFor();
  assert.equal(await panel.locator('.pick').count(), 5);
  assert.match(await panel.locator('.pick').nth(2).innerText(), /Nemotron 3\.5 Super[\s\S]*OpenRouter 免費[\s\S]*NVIDIA/);
  assert.doesNotMatch(await panel.innerText(), /Gemini|Gemma 4 31B|Google/);
  assert.doesNotMatch(await panel.locator('.pick').nth(2).innerText(), /Neurons|undefined/);
  assert.match(await panel.locator('.pick').nth(0).innerText(), /自動[\s\S]*OpenRouter[\s\S]*GLM 5\.3[\s\S]*Cloudflare/);
  assert.match(await panel.locator('.pick').nth(3).innerText(), /Gemma 4[\s\S]*用量低[\s\S]*推薦[\s\S]*留意[\s\S]*約 \d+ Neurons/);
  assert.match(await panel.locator('.pick').nth(4).innerText(), /Qwen 3\.8[\s\S]*用量高[\s\S]*推薦[\s\S]*留意[\s\S]*約 \d+ Neurons/);
  await shot(page, 'open');
  await panel.locator('.pick').nth(4).click();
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
  await page.locator('h1').click();
  assert.equal(await panel.isHidden(), true, 'a click elsewhere closes it');

  // The choice and each answer's model are still there afterwards.
  await page.reload();
  await page.waitForSelector('.by');
  assert.match(await button.innerText(), /Gemma 4/);
  assert.deepEqual(await page.locator('.by').allInnerTexts(), ['由 Gemma 4 回答', '由 Qwen 3.8 回答']);

  // With a picture: a warning beside Gemma, and the platform's own choice is Cloudflare's model that sees.
  const file = path.join(folder, 'work.jpg');
  await sharp({ create: { width: 600, height: 400, channels: 3, background: '#e8efe9' } }).jpeg().toFile(file);
  await page.click('#newChat');
  await page.setInputFiles('#file', file);
  await page.waitForSelector('.tray .warn');
  await shot(page, 'picture-warning');
  await button.click();
  await panel.locator('.pick').nth(0).click();
  assert.equal(await page.locator('.tray .warn').count(), 0);
  assert.match(await button.innerText(), /自動\s*OpenRouter/);
  await send('請批改手寫答案');
  assert.equal(chat.models.at(-1), QWEN, 'work to be marked is read by Qwen');

  // GLM answers first, with the same tools, and is there for 工作 as well.
  await page.click('#newChat');
  const before = chat.models.length;
  assert.equal(await page.locator('#modelCare').isHidden(), true);
  assert.ok(await page.locator('#modes').isVisible());
  await send('請寫一個故事');
  assert.match(await page.locator('.by').last().innerText(), /GLM 5\.3/);
  assert.equal(await page.locator('.answer .words').last().innerText(), '第一句。');
  const first = free().at(-1);
  assert.deepEqual([first.url, first.hasKey, first.body.model, first.body.reasoning], ['https://openrouter.ai/api/v1/chat/completions', true, GLM, { effort: 'low' }]);
  assert.ok(first.body.tools.some(tool => tool.function.name === 'exam_results'));
  await page.click('#thinking');
  await send('再加一段');
  assert.deepEqual(free().at(-1).body.reasoning, { effort: 'high' });
  assert.match(await page.locator('.by').last().innerText(), /GLM 5\.3.*Thinking 開/);

  // Nemotron sees pictures, and says beside the question box what its maker does with them.
  await button.click();
  await panel.locator('input[value="nemotron"]').click();
  assert.match(await page.locator('#modelCare').innerText(), /NVIDIA/);
  assert.equal(await page.locator('#chatNote').isHidden(), true);
  await page.setInputFiles('#file', file);
  await page.waitForSelector('.tray img');
  await send('看圖續寫');
  const seen = free().at(-1).body;
  assert.equal(seen.model, NEMOTRON);
  assert.match(seen.messages.at(-1).content[1].image_url.url, /^data:image\/jpeg/);
  await shot(page, 'nemotron');
  await page.reload();
  await page.waitForSelector('.by');
  assert.equal(await page.locator('#thinking').getAttribute('aria-pressed'), 'true');
  assert.ok(await page.locator('#modelCare').isVisible());

  // The count is OpenRouter's own. Google stands grey beside it and does nothing.
  await page.click('#freeUsage');
  await page.waitForFunction(() => /44\s*\/\s*50/.test(document.querySelector('#freePanel').innerText));
  assert.match(await page.locator('#freeUsage').innerText(), /OpenRouter\s*剩 44 次/);
  assert.match(await page.locator('#freePanel').innerText(), /10 credits/);
  await shot(page, 'free-quota');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#freePanel').isHidden(), true);
  assert.match(await page.locator('#googleUsage').innerText(), /Google\s*暫停使用/);
  assert.equal(await page.locator('#googleUsage').isDisabled(), true);
  assert.equal(chat.models.length, before, 'the free models never consume Workers AI');

  // A model chosen by the teacher says what is wrong; 自動 goes on to Cloudflare.
  const request = async data => (await context.request.post(base + '/api/ai-chat/send', { data: { model: 'glm', ...data } })).text();
  assert.doesNotMatch(await (await context.request.get(base + '/api/ai-chat')).text(), /openrouter-stand-in/);
  assert.match(await request({ text: '備課', work: true }), /"model":"glm"/);
  for (const [text, code] of [['測試金鑰', 'OPENROUTER_KEY'], ['測試額度', 'OPENROUTER_QUOTA']]) {
    const result = await request({ text });
    assert.ok(result.includes(code), result);
    assert.doesNotMatch(result, /openrouter-stand-in/);
  }
  assert.equal(chat.models.length, before);
  await button.click();
  await panel.locator('input[value="auto"]').click();
  await page.click('#newChat');
  await send('再試一次');
  assert.equal(chat.models.at(-1), GEMMA);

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
