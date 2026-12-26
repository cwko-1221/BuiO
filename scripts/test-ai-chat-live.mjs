// AI 聊天助手 in a real browser, with a stand-in for Cloudflare. Add --safari to use
// Safari's engine.
import assert from 'node:assert/strict';
import { start, safari } from './lib-online-homework-live.mjs';

const PLAN = `## 標點符號教案

**對象**：小三　**時間**：35 分鐘

1. 引入（5 分鐘）
   - 讀一段沒有標點的句子
   - 問學生哪裏要停頓
2. 發展（20 分鐘）

| 時間 | 教學活動 | 物資 |
|---|---|---|
| 5 分鐘 | 看圖說出句子，再加上句號和問號 | 圖卡 |
| 15 分鐘 | 分組比賽：為句子選標點 | 標點卡、磁石 |

3. 總結（10 分鐘）

> 提示：句子不要太長。

算式：$\\frac{3}{4} \\times 2$ <img src=x onerror="window.hacked=1">`;
const { base, chat, asked, errors, open, shot, wide, finish, shots } = await start('ai-chat');
let failure;
try {
  const { context, page } = await open('T1', { viewport: { width: 1280, height: 860 } });
  if (!safari) await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  page.on('dialog', dialog => dialog.accept());
  await page.goto(base);
  await page.click('[data-open-module="ai-chat"]').catch(async () => { await page.click('[data-view="modules"]'); await page.click('[data-open-module="ai-chat"]'); });
  await page.waitForSelector('.starts button');
  await shot(page, 'start');
  assert.equal(await page.locator('#go').isDisabled(), true);

  // A starting point is changed by typing over its marked parts.
  await page.click('[data-start="plan"]');
  assert.equal(await page.evaluate(() => { const box = document.querySelector('#text'); return box.value.slice(box.selectionStart, box.selectionEnd); }), '〔三〕');
  await page.keyboard.type('五');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => { const box = document.querySelector('#text'); return box.value.slice(box.selectionStart, box.selectionEnd); }), '〔標點符號〕');
  await shot(page, 'template');
  chat.text = PLAN; chat.pace = 60;
  await page.keyboard.press('Enter');
  await page.waitForSelector('#live h3');
  assert.equal(await page.locator('#go').getAttribute('data-icon'), 'stop');
  await shot(page, 'writing');
  await page.waitForSelector('.answer [data-do="copy"]', { timeout: 20000 });
  assert.match(asked.at(-1), /為小五中文科設計一節 35 分鐘的教案，課題是標點符號。/);
  assert.deepEqual([await page.locator('.words table tr').count(), await page.locator('.words img').count(), await page.evaluate(() => window.hacked)], [3, 0, undefined]);
  assert.match(await page.locator('.words').innerText(), /3\/4 × 2 <img/);
  await shot(page, 'answer');
  if (!safari) {
    await page.click('[data-do="copy"]');
    await page.waitForSelector('.toast');
    const kinds = await page.evaluate(async () => { const [item] = await navigator.clipboard.read(); return [[...item.types].sort(), await (await item.getType('text/html')).text()]; });
    assert.deepEqual(kinds[0], ['text/html', 'text/plain']);
    assert.match(kinds[1], /<table/);
  }

  // A pupil's results: what is being read is shown, then the answer with the name back
  // in it. The name itself never leaves.
  const sent = asked.length;
  await page.click('#newChat');
  await page.click('[data-start="pupil"]');
  assert.match(await page.evaluate(() => { const box = document.querySelector('#text'); return box.value.slice(box.selectionStart, box.selectionEnd); }), /^〔.+〕$/);
  await page.fill('#text', '黃詠詩的數學成績怎樣？');
  chat.look = [[['exam_results', { pupil: 'X001', subject: '數學' }], ['math_practice', { pupil: 'X001' }]]];
  chat.text = 'X001 今次數學考獲 230 分，在全級 7 人中排第 2。\n\n| 學生 | 考績 | 練習答對率 |\n|---|---|---|\n| X001 | 230/300 | 68.9% |\n\n較弱的是三位數減法，建議先重溫退位。'; chat.pace = 60;
  await page.keyboard.press('Enter');
  await page.waitForSelector('#liveSteps .steps b');
  await shot(page, 'looking');
  await page.waitForSelector('.answer .tools', { timeout: 20000 });
  assert.match(await page.locator('.words').innerText(), /^黃詠詩今次數學考獲 230 分/);
  assert.match(await page.locator('.steps').innerText(), /黃詠詩/);
  assert.deepEqual([await page.locator('.steps b').count(), await page.locator('.steps em').count()], [2, 1]);
  assert.equal(asked.length, sent + 2);
  assert.doesNotMatch(asked.join(''), /黃詠詩|WONG|s1000002/i);
  await shot(page, 'looked');
  await page.reload();
  await page.waitForSelector('.steps b');
  assert.deepEqual([await page.locator('.steps b').count(), await page.locator('.steps em').count()], [2, 1], 'still there after opening it again');

  // Figures out of nowhere are never shown.
  chat.text = 'X001 欠交 3 次。'; chat.pace = 5;
  await page.fill('#text', '黃詠詩欠交幾多次功課？');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.problem');
  assert.doesNotMatch(await page.locator('.talk').innerText(), /3 次|AI_UNCHECKED|error\./);
  await shot(page, 'unchecked');
  await page.click('#newChat');
  await page.waitForSelector('.starts');

  // Stop, keep writing, and another try.
  chat.text = '一二三四五六'.repeat(200); chat.pace = 40;
  await page.fill('#text', '長文');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#live')?.innerText.length > 40);
  await page.click('#go');
  await page.waitForSelector('.cut');
  assert.match(await page.locator('.cut').innerText(), /已停止/);
  chat.text = '續寫完成'; chat.pace = 5;
  await page.click('[data-do="more"]');
  await page.waitForFunction(() => /續寫完成/.test([...document.querySelectorAll('.answer')].pop()?.innerText) && !document.querySelector('#live'));
  chat.text = '另一個回答';
  await page.click('[data-do="again"]');
  await page.waitForFunction(() => /另一個回答/.test([...document.querySelectorAll('.answer')].pop()?.innerText) && !document.querySelector('#live'));

  // Leaving while it writes, and coming back to the finished answer.
  chat.text = '慢慢寫。'.repeat(60); chat.pace = 60;
  await page.fill('#text', '離開再回來');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#live')?.innerText.length > 20);
  await page.reload();
  await page.waitForSelector('#live');
  await page.waitForFunction(() => !document.querySelector('#live') && [...document.querySelectorAll('.answer')].pop()?.innerText.split('慢慢寫').length === 61, null, { timeout: 20000 });

  // The allowance is used up: said plainly, the question stays.
  chat.broken = true;
  await page.click('#newChat');
  await page.waitForSelector('.starts');
  await page.fill('#text', '還有額度嗎？');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.problem');
  assert.match(await page.locator('.problem').innerText(), /免費 AI 用量已用完/);
  chat.broken = false; chat.text = '有。'; chat.pace = 5;
  await page.click('[data-do="again"]');
  await page.waitForSelector('.answer .tools');
  assert.equal(await page.locator('.list li').count(), 4);
  await page.locator('.list li').nth(3).locator('a').click();
  await page.waitForSelector('.words table');
  await page.goBack();
  await page.waitForFunction(() => document.querySelectorAll('.question').length === 1);
  await page.locator('.list li').nth(0).locator('[data-remove]').click();
  await page.waitForSelector('.starts');
  assert.equal(await page.locator('.list li').count(), 3);

  // A phone: the list slides over, the box stays on screen, nothing is too wide.
  const phone = await context.newPage();
  phone.on('pageerror', error => errors.push(error.message));
  await phone.setViewportSize({ width: 390, height: 780 });
  await phone.goto(`${base}/ai-chat`);
  await phone.waitForSelector('.starts');
  await shot(phone, 'phone-start');
  assert.ok(await wide(phone) <= 0);
  await phone.click('#openChats');
  await phone.waitForTimeout(350);
  await shot(phone, 'phone-list');
  await phone.locator('.list a').nth(1).click();
  await phone.waitForSelector('.steps b');
  await phone.evaluate(() => { document.querySelector('#talk').scrollTop = 0; });
  await phone.waitForTimeout(350);
  await shot(phone, 'phone-answer');
  assert.ok(await wide(phone) <= 0);
  assert.ok((await phone.locator('.ask').boundingBox()).y < 780 - 80);
  await context.addCookies([{ name: 'buiLang', value: 'en-US', url: base }]);
  await phone.goto(`${base}/ai-chat`);
  await phone.waitForSelector('.starts');
  assert.ok(!/ac\.|[\u4e00-\u9fff]/.test(await phone.locator('.talk').innerText()));
  await shot(phone, 'phone-english');
  assert.ok(await wide(phone) <= 0);

  const pupil = await open('S1000001');
  await pupil.page.goto(`${base}/ai-chat`);
  assert.equal(new URL(pupil.page.url()).pathname, '/');
  assert.equal(await pupil.page.locator('[data-open-module="ai-chat"]').count(), 0);
  // Safari's engine reports a request that a reload cut short as an error.
  assert.deepEqual(errors.filter(line => !/due to access control checks/.test(line)), []);
  console.log(`The AI chat works in the browser${safari ? ' (Safari engine)' : ''}. Pictures: ${shots}`);
} catch (error) { failure = error; }
await finish(failure);
if (failure) throw failure;
