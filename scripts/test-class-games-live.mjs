// A game goes from the teacher's AI chat to the pupils' page, in a real browser with a
// stand-in for Cloudflare. Add --safari to use Safari's engine.
import assert from 'node:assert/strict';
import { start, safari } from './lib-online-homework-live.mjs';

const game = (title, extra = '') => `<!doctype html><html><head><meta name="viewport" content="width=device-width"><title>${title}</title></head><body><h1>7 × 8 = ?</h1><button onclick="say.textContent='答對了！'">56</button><p id="say"></p>${extra}</body></html>`;
const block = code => `\`\`\`html\n${code}\n\`\`\``;
const { base, chat, errors, open, shot, wide, finish, shots } = await start('ai-class-games');
let failure;
try {
  const { context, page } = await open('T1', { viewport: { width: 1280, height: 860 } });
  page.on('dialog', dialog => dialog.accept());
  await page.goto(`${base}/ai-chat`);
  await page.waitForSelector('.starts');
  chat.pace = 1; chat.text = block(game('乘數 &lt;b&gt;挑戰'));
  await page.fill('#text', '為小三做一個乘數表遊戲');
  await page.click('#go');
  await page.frameLocator('.stage iframe').locator('text=7 × 8 = ?').waitFor();
  await shot(page, 'stage');

  // The class in the question is offered; cancelling gives it to nobody.
  await page.click('[data-stage="publish"]');
  await page.waitForSelector('dialog[open] [data-save]');
  await page.waitForTimeout(300);
  await shot(page, 'dialog');
  assert.match(await page.innerText('dialog'), /7 \/ 12 位學生/);
  assert.equal(await page.isChecked('dialog input[value="P3"]'), true);
  assert.equal(await page.locator('dialog [name="choice"]').count(), 0);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog'));
  assert.equal(await page.locator('.stage').count(), 1, 'Escape closes the question, not the game');
  await page.click('[data-stage="publish"]');
  await page.click('dialog [data-save]');
  await page.waitForSelector('.given:not([hidden])');
  assert.match(await page.innerText('.given'), /已發佈給P3（7 人）/);
  await shot(page, 'given');

  // Its pupils find and play it on a phone; another class sees nothing.
  const pupil = await open('S1000001', { viewport: { width: 390, height: 780 } });
  await pupil.page.goto(base);
  const card = pupil.page.locator('a,button,article').filter({ hasText: '老師的遊戲' }).last();
  await card.waitFor();
  await card.scrollIntoViewIfNeeded();
  await pupil.page.waitForTimeout(700);
  await shot(pupil.page, 'home');
  await card.click();
  await pupil.page.waitForURL('**/class-games');
  await pupil.page.waitForSelector('.games button');
  assert.match(await pupil.page.innerText('.games'), /乘數 <b>挑戰[\s\S]*陳老師/);
  await shot(pupil.page, 'pupil');
  assert.ok(await wide(pupil.page) <= 0);
  await pupil.page.click('.games button');
  const frame = pupil.page.frameLocator('.stage iframe');
  await frame.locator('button').click();
  await frame.locator('text=答對了！').waitFor();
  await shot(pupil.page, 'pupil-play');
  assert.ok(await wide(pupil.page) <= 0);
  await pupil.page.click('[data-stage="again"]');
  await frame.locator('#say:empty').waitFor({ state: 'attached' });
  assert.equal(await pupil.page.locator('.broken').isHidden(), true);
  await pupil.page.click('[data-stage="close"]');
  assert.equal(await pupil.page.locator('.stage').count(), 0);
  const fifth = await open('S1000011');
  await fifth.page.goto(`${base}/class-games`);
  await fifth.page.waitForSelector('.empty >> text=老師還未有給你的遊戲');

  // A better version takes the old one's place, and a broken one tells the pupil what to do.
  await page.click('[data-stage="close"]');
  chat.text = block(game('乘數二', '<script>setTimeout(() => missing.go(), 50)</script>'));
  await page.fill('#text', '改一改');
  await page.click('#go');
  await page.waitForSelector('.broken:not([hidden])');
  await page.click('[data-stage="publish"]');
  await page.waitForSelector('dialog [name="choice"]');
  assert.equal(await page.locator('dialog [name="choice"]').count(), 2);
  await shot(page, 'replace');
  await page.click('dialog [data-save]');
  await page.waitForSelector('.given:not([hidden])');
  await pupil.page.reload();
  await pupil.page.waitForSelector('.games button');
  assert.deepEqual(await pupil.page.locator('.games b').allInnerTexts(), ['乘數二']);
  await pupil.page.click('.games button');
  await pupil.page.waitForSelector('.broken:not([hidden])');
  assert.match(await pupil.page.innerText('.broken'), /告訴老師/);
  await pupil.page.click('[data-stage="close"]');

  // The teacher's page: change who, take back, open again, delete.
  await page.click('.given a');
  await page.waitForSelector('.mine li');
  await shot(page, 'teacher');
  await page.click('[data-do="who"]');
  await page.waitForSelector('dialog [data-save]');
  await page.click('dialog [data-cancel]');
  await page.click('[data-do="toggle"]');
  await page.waitForSelector('.mine .shut');
  await pupil.page.click('.games button');
  await pupil.page.waitForSelector('.toast >> text=老師已收回');
  await pupil.page.waitForSelector('.empty');
  await page.click('[data-do="toggle"]');
  await page.waitForSelector('.mine li:not(.shut)');
  await page.setViewportSize({ width: 390, height: 780 });
  await context.addCookies([{ name: 'buiLang', value: 'en-US', url: base }]);
  await page.reload();
  await page.waitForSelector('.mine li');
  assert.ok(await wide(page) <= 0);
  assert.ok(!/cg\./.test(await page.innerText('body')));
  assert.match(await page.innerText('.mine p'), /[A-Z][a-z]+ \d|\d [A-Z][a-z]+/, 'the date is English too');
  await shot(page, 'teacher-phone-english');
  await page.click('[data-do="remove"]');
  await page.waitForSelector('.empty a');
  assert.deepEqual(errors.filter(line => !/due to access control checks|Content Security Policy|sandbox|missing|404/i.test(line)), []);
  console.log(`Games reach pupils in the browser${safari ? ' (Safari engine)' : ''}. Pictures: ${shots}`);
} catch (error) { failure = error; }
await finish(failure);
if (failure) throw failure;
