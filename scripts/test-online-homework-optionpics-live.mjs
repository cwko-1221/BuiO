// Pictures in a real browser. One press in the AI helper draws the passage and every
// question that suits pictures; it can be taken back; one choice can be drawn again.
// Also the words for a word bank, and the readings set right in the recordings.
// Cloudflare and Azure are stand-ins. Run: node scripts/test-online-homework-optionpics-live.mjs [--safari]
import assert from 'node:assert/strict';
import { start } from './lib-online-homework-live.mjs';

const { base, asked, spoken, errors, open, shot, wide, finish, shots } = await start('online-homework-optionpics');
let failure;
try {
  const { page } = await open('T1', { viewport: { width: 1280, height: 900 } });
  await page.goto(`${base}/online-homework`);
  await page.click('[data-do="new"]');
  await page.fill('[data-c="title"]', '皮皮和大樹');
  const card = page.locator('.qcard').last(), box = page.locator('#picsbox'), press = box.locator('[data-do="allPics"]');
  const add = async type => { if (await page.locator('#adders details:not([open])').count()) await page.click('#adders summary'); await page.click(`[data-add="${type}"]`); };
  const question = async (prompt, options) => {
    await add('choice');
    await card.locator('[data-f="prompt"]').fill(prompt);
    for (const [i, text] of options.entries()) await card.locator(`[data-option="${i}"]`).fill(text);
  };
  const forms = () => asked.filter(body => body.includes('name="prompt"')), plans = () => asked.filter(body => body.includes('pictures for the homework'));
  const saved = () => page.waitForFunction(() => document.querySelector('.saved').textContent === '已儲存');

  // Nothing to draw yet, and no button on each question any more.
  assert.ok(await press.isDisabled());
  assert.match(await box.innerText(), /沒有地方需要配圖/);
  await page.fill('[data-p="text"]', '小松鼠皮皮每天都會在樹林裏收集橡果。牠點了一份薯片，又去種樹，回家背書。');
  assert.match(await box.innerText(), /可以配圖的地方：課文。/);
  await question('皮皮每天都會做甚麼？', ['照顧大樹', '唱歌', '找小兔子', '收集橡果']);
  await question('皮皮為甚麼照顧大樹？', ['善良', '勇敢', '誠實', '節儉']);
  await question('皮皮有多少個橡果？', ['12', '15', '1/2', '30']);
  await question('大樹康復後，皮皮得到甚麼？', ['蘋果', '帽子', '信件', '花朵']);
  assert.equal(await page.locator('[data-do="allImages"]').count(), 0);
  assert.match(await box.innerText(), /課文、3 題的選項。約用 416 Neurons/, 'numbers are never drawn');
  await box.scrollIntoViewIfNeeded();
  await shot(page, 'before');

  // Everything at one press.
  await press.click();
  await page.waitForSelector('#picsbox .aiprogress');
  assert.ok(await page.locator('[data-do="aiQuestions"]').isDisabled(), 'one piece of work at a time');
  await page.waitForFunction(() => document.querySelectorAll('.optionrows img').length === 8);
  assert.match(await page.locator('.toast').innerText(), /配圖完成：課文、2 題的選項[\s\S]*另有 1 題的選項不適合/);
  assert.equal(await page.locator('#passage .thumb img').count(), 1);
  assert.deepEqual([plans().length, forms().length], [1, 3], 'read once, then one drawing for each place');
  assert.ok(!forms()[0].includes('input_image_0') && forms().slice(1).every(body => body.includes('input_image_0')), 'the questions follow the character of the first picture');
  await page.locator('.optionrows img, #passage .thumb img').evaluateAll(nodes => Promise.all(nodes.map(node => node.decode())));
  await page.locator('#passage').scrollIntoViewIfNeeded();
  await shot(page, 'drawn');
  assert.equal(await page.locator('.qcard').nth(1).locator('.optionrows img').count(), 0);
  await saved(); await page.reload(); await page.waitForSelector('.optionrows img');
  assert.equal(await page.locator('.optionrows img').count(), 8, 'kept');
  assert.match(await box.innerText(), /1 題的選項/, 'only what has no picture is left');

  // One choice again, and the new picture follows the others.
  const second = page.locator('.qcard').first(), sheet = page.locator('dialog.sheet');
  await second.locator('[data-do="dropOptionImage"][data-i="2"]').click();
  await second.locator('[data-do="aiOptionImage"]').click();
  assert.equal(await sheet.locator('.picset figure').count(), 1);
  assert.match(await sheet.locator('#look').inputValue(), /紅色圍巾/);
  await sheet.locator('#make').click();
  await page.waitForSelector('#use:not([disabled])');
  assert.ok(forms().at(-1).includes('input_image_0'));
  await sheet.locator('#use').click();
  assert.equal(await second.locator('.optionrows img').count(), 4);

  // A reason is drawn only when the teacher insists.
  await page.locator('.qcard').nth(1).locator('[data-do="aiOptionImage"][data-i="0"]').click();
  const before = forms().length;
  await sheet.locator('#make').click();
  await page.waitForSelector('#unfit:not([hidden])');
  assert.equal(forms().length, before);
  assert.match(await sheet.locator('#make').innerText(), /仍然畫圖/);
  await sheet.locator('[data-close]').first().click();

  // Taken back: only what this press added goes.
  await question('皮皮在哪裏？', ['樹林', '海邊', '課室', '公園']);
  await page.locator('.qcard').nth(1).locator('[data-do="drop"]').click();
  await page.locator('dialog .actions button').last().click();
  await press.click();
  await page.waitForFunction(() => document.querySelectorAll('.optionrows img').length === 12);
  await box.locator('[data-do="undoPics"]').click();
  assert.equal(await page.locator('.optionrows img').count(), 8);
  assert.equal(await page.locator('#passage .thumb img').count(), 1);
  assert.ok(await box.locator('[data-do="undoPics"]').isHidden());

  // A word bank is there from the start; the AI's wrong words are ticked or left.
  await add('fill');
  assert.ok(await card.locator('[data-check-field="bank"]').isChecked());
  await card.locator('[data-f="text"]').fill('皮皮收集[橡果]。');
  assert.match(await card.locator('.problems').innerText(), /詞語庫只有答案/);
  await card.locator('[data-do="moreWords"]').click();
  await page.waitForSelector('.sparewords');
  assert.deepEqual(await card.locator('[data-spare]').evaluateAll(nodes => nodes.map(node => node.checked)), [true, true, true, false]);
  await card.locator('[data-spare="3"]').check();
  await card.locator('[data-spare="0"]').uncheck();
  assert.equal(await card.locator('[data-f="extras"]').inputValue(), '水壺、書本、帽子');
  await card.locator('[data-f="extras"]').fill('雨傘、松果');
  assert.deepEqual(await card.locator('[data-spare]').evaluateAll(nodes => nodes.map(node => node.checked)), [true, false, false, false], 'typing and ticking agree');
  assert.equal(await card.locator('.problems li').count(), 0);
  await card.scrollIntoViewIfNeeded();
  await shot(page, 'words');

  // The recordings: readings the voice gets wrong are given to it, and shown.
  await saved(); await page.reload(); await page.waitForSelector('#speech .readingstate');
  assert.equal(await card.locator('[data-spare]').count(), 4, 'the words not ticked are kept for later');
  assert.match(await page.locator('#speech').innerText(), /已自動校正讀音[\s\S]*薯片[\s\S]*syu4 pin2/);
  await page.click('[data-do="makeReading"]');
  await page.waitForSelector('.readingstate[data-icon="check"]');
  assert.match(spoken().join('\n'), /ph="syu 4 pin 2">薯片<[\s\S]*ph="bui 6 syu 1">背書</);
  await page.locator('#speech').scrollIntoViewIfNeeded();
  await shot(page, 'readings');
  for (const [name, width] of [['tablet', 780], ['phone', 390]]) {
    await page.setViewportSize({ width, height: 844 });
    assert.ok(await wide(page) <= 0, `nothing runs over the side at ${width}`);
    await box.scrollIntoViewIfNeeded(); await shot(page, name);
    await card.scrollIntoViewIfNeeded(); await shot(page, `${name}-words`);
  }
  assert.deepEqual(errors, []);
  console.log(`Pictures, bank words and readings passed. Screenshots: ${shots}`);
} catch (error) { failure = error; }
await finish(failure);
if (failure) throw failure;
