// The pupils' AI 聊天助手 in a real browser, with a stand-in for Cloudflare: an administrator
// opens a class, a pupil asks, and a teacher sees to a call for help. Add --safari for Safari's engine.
import assert from 'node:assert/strict';
import { start, safari } from './lib-online-homework-live.mjs';

const { base, chat, asked, errors, open, shot, wide, finish, shots } = await start('ai-pupils');
const answered = (page, n) => page.waitForFunction(count => document.querySelectorAll('.answer .words').length === count && !document.querySelector('#live'), n);
const card = '[data-open-module="ai-chat"]';
let failure;
try {
  const [admin, pupil, other] = await Promise.all([open('T1', { viewport: { width: 1280, height: 860 } }), open('S1000002', { viewport: { width: 1024, height: 768 }, hasTouch: true }), open('S1000011', { viewport: { width: 390, height: 780 } })]);
  await pupil.page.goto(base);
  await pupil.page.waitForSelector('[data-open-module="math"]');
  await pupil.page.waitForTimeout(1500);
  assert.equal(await pupil.page.locator(card).count(), 0, 'no card before the class is open');

  // The administrator chooses a class and saves the suggested rules with it.
  const { page } = admin;
  await page.goto(base);
  await page.click('#adminBtn'); await page.fill('#adminPassword', '246810'); await page.click('#adminUnlockBtn');
  await page.click('#aiRulesBtn');
  await page.waitForSelector('.tries button');
  await page.check('[name="class"][value="P3"]');
  assert.equal(await page.locator('#presetNote').isVisible(), true, 'choosing a class leaves the suggestions as they are');
  await shot(page, 'admin');
  chat.text = '[[求助]]謝謝你告訴我。';
  await page.fill('#text', '我想自殺'); await page.click('#go');
  await answered(page, 1);
  assert.match(await page.innerText('#talk'), /求助卡/);
  assert.doesNotMatch(await page.innerText('#talk'), /\[\[/);
  await page.click('#save');
  await page.waitForFunction(() => document.querySelector('#save').disabled && /已儲存/.test(document.querySelector('#state').textContent));

  // The card comes by itself to the class that was opened, and to no other.
  await pupil.page.waitForSelector(card, { timeout: 25000 });
  assert.match(await pupil.page.innerText(card), /要提示/);
  await pupil.page.locator(card).scrollIntoViewIfNeeded();
  await shot(pupil.page, 'home');
  await other.page.goto(base);
  await other.page.waitForSelector('[data-open-module="math"]');
  await other.page.waitForTimeout(1500);
  assert.equal(await other.page.locator(card).count(), 0);

  const s = pupil.page;
  await s.click(card);
  await s.waitForSelector('.starts');
  assert.equal(await s.innerText('#left'), '今日還可問 10 次');
  assert.match(await s.innerText('.note'), /老師可以看到/);
  await shot(s, 'start');
  await s.click('[data-start="hint"]');
  assert.equal(await s.evaluate(() => getSelection().toString() || document.querySelector('#text').value.slice(document.querySelector('#text').selectionStart, document.querySelector('#text').selectionEnd)), '〔在這裏輸入題目〕');
  await s.fill('#text', '345 + 278 怎樣計？');
  chat.text = '先看**個位**：5 加 8 是多少？\n\n記得進位啊。'; chat.pace = 30;
  await s.click('#go');
  await answered(s, 1);
  assert.equal(await s.innerText('#left'), '今日還可問 9 次');
  assert.equal(await s.locator('.help').count(), 0);
  assert.match(asked.at(-1), /不可直接給答案/);
  await shot(s, 'answer');

  // A call for help: the card at once, the teachers' notice, and still there after a reload.
  chat.text = '謝謝你告訴我，這不是你的錯。請現在告訴老師。'; chat.pace = 250;
  await s.fill('#text', '同學成日欺負我，我好驚'); await s.click('#go');
  await s.waitForSelector('.help');
  assert.ok(await s.locator('#live').count(), 'before the answer is finished');
  await answered(s, 2);
  assert.deepEqual(await s.locator('.help a').evaluateAll(links => links.map(link => link.getAttribute('href'))), ['tel:18111', 'tel:999']);
  await s.reload(); await answered(s, 2);
  assert.equal(await s.locator('.help').count(), 1);
  await shot(s, 'help');
  chat.pace = 15; chat.broken = true;
  await s.click('#newChat');
  await s.fill('#text', '為甚麼天空是藍色？'); await s.click('#go');
  await s.waitForSelector('.messages .problem');
  assert.match(await s.innerText('.messages .problem'), /用量已用完/);
  chat.broken = false; chat.text = '陽光有很多種顏色。';
  await s.click('[data-again]');
  await answered(s, 1);
  assert.equal(await s.locator('#list li').count(), 2);
  assert.equal(await s.locator('[data-remove]').count(), 0, 'pupils cannot delete');

  // The teacher is told on the home page, reads it and says it is seen to.
  const { page: teacher } = await open('T2', { viewport: { width: 1280, height: 860 } });
  await teacher.goto(base);
  await teacher.waitForSelector('a[href="/ai-chat/pupils"]');
  assert.match(await teacher.innerText('.homework-reminder'), /有 1 個學生/);
  await shot(teacher, 'teacher-home');
  await teacher.goto(`${base}/ai-chat`);
  await teacher.waitForSelector('#pupilsLink[data-waiting="1"]');
  await shot(teacher, 'teacher-chat');
  await teacher.click('#pupilsLink');
  await teacher.waitForSelector('.list li.waits a');
  assert.match(await teacher.innerText('#keep'), /P3/);
  await teacher.click('.list li.waits a');
  await teacher.waitForSelector('.flagged');
  assert.match(await teacher.innerText('#about'), /P3 2 黃詠詩[\s\S]*欺凌/);
  await shot(teacher, 'teacher-read');
  await teacher.click('[data-done]');
  await teacher.waitForFunction(() => !document.querySelector('.waits') && /跟進/.test(document.querySelector('#about p').textContent));
  assert.equal(await teacher.locator('.list li').count(), 2);
  await teacher.selectOption('#classes', 'P5');
  await teacher.waitForSelector('.none');
  await teacher.goto(base);
  await teacher.waitForSelector('[data-open-module="math"]');
  await teacher.waitForTimeout(1000);
  assert.equal(await teacher.locator('a[href="/ai-chat/pupils"]').count(), 0);

  // Phones, and English.
  for (const [who, url, ready] of [[s, '/ai-chat', '.starts'], [teacher, '/ai-chat/pupils', '#classes option']]) {
    const name = who === s ? 'pupil' : 'teacher';
    await who.setViewportSize({ width: 390, height: 780 });
    await who.goto(base + url);
    await who.waitForSelector(ready, { state: 'attached' });
    assert.ok(await wide(who) <= 0, name);
    await shot(who, `phone-${name}`);
    // Teachers begin with the list.
    if (who === s) await who.click('#openChats');
    await who.waitForSelector('#chats.open'); await who.waitForTimeout(300);
    await shot(who, `phone-${name}-list`);
    await who.locator('#list a').last().click();
    await who.waitForSelector('.messages');
    await who.waitForTimeout(300);
    assert.ok(await wide(who) <= 0, name);
    await shot(who, `phone-${name}-chat`);
    await who.context().addCookies([{ name: 'buiLang', value: 'en-US', url: base }]);
    await who.goto(base + url); await who.reload();
    await who.waitForSelector(ready, { state: 'attached' });
    assert.ok(!/ac\./.test(await who.evaluate(() => document.querySelector('.page').innerText)), name);
    assert.ok(!/[\u4e00-\u9fff]/.test(await who.evaluate(() => document.querySelector('main').innerText + document.querySelector('header').innerText)), name);
    assert.ok(await wide(who) <= 0, name);
    await shot(who, `phone-${name}-english`);
  }
  assert.deepEqual(errors.filter(line => !/due to access control checks/.test(line)), []);
  console.log(`The pupils' AI chat works in the browser${safari ? ' (Safari engine)' : ''}. Pictures: ${shots}`);
} catch (error) { failure = error; }
await finish(failure);
if (failure) throw failure;
