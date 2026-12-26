// 為全部選項配圖 in a real browser: one press draws matching pictures for every option, one
// can be drawn again, and the next question follows the same character.
// Cloudflare is a stand-in. Run: node scripts/test-online-homework-optionpics-live.mjs [--safari]
import assert from 'node:assert/strict';
import { start } from './lib-online-homework-live.mjs';

const { base, asked, errors, open, shot, wide, finish, shots } = await start('online-homework-optionpics');
let failure;
try {
  const { page } = await open('T1', { viewport: { width: 1280, height: 900 } });
  await page.goto(`${base}/online-homework`);
  await page.click('[data-do="new"]');
  await page.fill('[data-c="title"]', '皮皮和大樹');
  await page.selectOption('[data-c="category"]', 'listening');
  const card = page.locator('.qcard').last();
  const question = async (prompt, options) => {
    await page.click('[data-add="listen"]');
    await card.locator('[data-f="prompt"]').fill(prompt);
    await card.locator('[data-f="script"]').fill('小松鼠皮皮每天都會在樹林裏收集橡果。');
    while (await card.locator('[data-option]').count() < options.length) await card.locator('[data-do="addOption"]').click();
    for (const [i, text] of options.entries()) await card.locator(`[data-option="${i}"]`).fill(text);
  };
  const forms = () => asked.filter(body => body.includes('name="prompt"')), plans = () => asked.filter(body => body.includes('plan matching pictures'));
  const sheet = page.locator('dialog.sheet');
  const drawn = many => page.waitForFunction(n => document.querySelectorAll('.picset img').length === n && !document.querySelector('#use').disabled, many);

  // Nothing to draw yet.
  await page.click('[data-add="listen"]');
  await card.locator('[data-do="allImages"]').click();
  assert.equal(await sheet.count(), 0, 'options come first');
  await card.locator('[data-do="drop"]').click();
  await page.locator('dialog .actions button').last().click();

  // Four at once, from one drawing.
  await question('皮皮每天都會做甚麼？', ['照顧大樹', '唱歌', '找小兔子', '收集橡果']);
  await card.locator('[data-do="allImages"]').click();
  assert.match(await sheet.locator('#make').innerText(), /畫 4 張圖/);
  assert.ok(await sheet.locator('#use').isDisabled());
  await shot(page, 'before');
  await sheet.locator('#make').click();
  await drawn(4);
  assert.deepEqual([forms().length, plans().length], [1, 1], 'one drawing for four options');
  assert.match(plans()[0], /每天都會在樹林裏收集橡果/);
  assert.match(await sheet.locator('#look').inputValue(), /紅色圍巾/);
  assert.deepEqual(await sheet.locator('[data-scene]').evaluateAll(nodes => nodes.map(node => node.value)), ['用水壺為大樹澆水', '站在樹枝上唱歌', '在草叢後找小兔子', '把橡果放進籃子']);
  await sheet.locator('img').evaluateAll(nodes => Promise.all(nodes.map(node => node.decode())));
  await shot(page, 'drawn');

  // One again, in the teacher's words; the others stay.
  const pictures = () => sheet.locator('img').evaluateAll(nodes => nodes.map(node => node.src));
  const first = await pictures();
  await sheet.locator('[data-scene="1"]').fill('皮皮拿着樂譜唱歌');
  await sheet.locator('[data-again="1"]').click();
  await page.waitForFunction(old => document.querySelectorAll('.picset img')[1].src !== old && !document.querySelector('#use').disabled, first[1]);
  const second = await pictures();
  assert.deepEqual([0, 2, 3].map(i => second[i]), [0, 2, 3].map(i => first[i]));
  assert.ok(plans()[1].includes('皮皮拿着樂譜唱歌') && forms()[1].includes('input_image_0'), 'it follows the others');
  assert.equal(await sheet.locator('[data-scene="1"]').inputValue(), '皮皮拿着樂譜唱歌');
  await sheet.locator('#use').click();
  assert.equal(await card.locator('.optionrows img').count(), 4);

  // The next question keeps the character, also after the page is opened again.
  await question('大樹康復後，皮皮得到甚麼？', ['蘋果', '帽子', '信', '花']);
  await page.waitForFunction(() => /已儲存/.test(document.body.innerText));
  await page.reload();
  await card.locator('[data-do="allImages"]').click();
  assert.match(await sheet.locator('#look').inputValue(), /紅色圍巾/);
  await sheet.locator('#make').click();
  await drawn(4);
  assert.ok(forms()[2].includes('input_image_0'), 'the same character is shown to the picture maker');
  await sheet.locator('[data-close]').first().click();
  assert.equal(await card.locator('.optionrows img').count(), 0, 'cancelled pictures are not used');

  // A single option uses the same way, and only its own picture changes.
  await card.locator('[data-do="aiOptionImage"][data-i="2"]').click();
  assert.equal(await sheet.locator('.picset figure').count(), 1);
  await sheet.locator('#make').click();
  await drawn(1);
  await sheet.locator('#use').click();
  assert.equal(await card.locator('.optionrows img').count(), 1);

  // Reasons cannot be told apart in pictures: nothing is drawn unless the teacher insists.
  await question('皮皮為甚麼照顧大樹？', ['善良', '勇敢', '誠實', '節儉']);
  const before = forms().length;
  await card.locator('[data-do="allImages"]').click();
  await sheet.locator('#make').click();
  await page.waitForSelector('#unfit:not([hidden])');
  assert.equal(forms().length, before);
  assert.match(await sheet.locator('#make').innerText(), /仍然畫圖/);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await wide(page) <= 0, 'nothing runs over the side of a phone');
  await sheet.locator('#make').click();
  await drawn(4);
  assert.ok(await sheet.evaluate(node => node.scrollWidth <= node.clientWidth));
  await shot(page, 'phone');
  assert.deepEqual(errors, []);
  console.log(`Option pictures passed. Screenshots: ${shots}`);
} catch (error) { failure = error; }
await finish(failure);
