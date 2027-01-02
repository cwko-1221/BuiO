// 粵語詞語 in 網上功課: a teacher makes the questions from a list of words, a pupil
// listens, writes the strokes and says them, and the teacher listens and marks. The
// scores come from a stand-in, never from Azure. Add --safari for Safari's engine.
import assert from 'node:assert/strict';
import { start, safari } from './lib-online-homework-live.mjs';

const { base, errors, spoken, open, shot, wide, finish, shots } = await start('online-homework-words');
let failure;
try {
  // ---------------------------------------------------------------- teacher
  const { page: teacher } = await open('T1', { viewport: { width: 1280, height: 900 }, permissions: safari ? [] : ['microphone'] });
  await teacher.goto(`${base}/online-homework`);
  await teacher.click('[data-do="new"]');
  await teacher.fill('[data-c="title"]', '粵語詞語');
  await teacher.selectOption('[data-c="category"]', 'speaking');
  assert.equal(await teacher.locator('[data-c="category"] option', { hasText: '粵語讀寫' }).count(), 0);
  await teacher.fill('#wordlist', '人口：population\n大難\nhello');
  await teacher.click('[data-do="addWords"]');
  await teacher.waitForSelector('.qcard:nth-child(2)');
  assert.deepEqual(await teacher.$$eval('[data-f="jyutping"]', nodes => nodes.map(node => node.value)), ['jan4 hau2', 'daai6 naan4']);
  assert.equal(await teacher.inputValue('#wordlist'), 'hello', 'what cannot be used stays in the box');
  // A word typed by hand: its usual reading, then another picked.
  await teacher.click('[data-add="word"]');
  const last = teacher.locator('.qcard').last();
  await last.locator('[data-f="word"]').fill('行');
  await teacher.waitForFunction(() => [...document.querySelectorAll('[data-f="jyutping"]')].at(-1).value);
  await last.locator('[data-reading="hong4"]').click();
  assert.equal(await last.locator('[data-f="jyutping"]').inputValue(), 'hong4');
  await last.locator('[data-check-field="write"]').uncheck();
  await last.locator('[data-check-field="say"]').uncheck();
  assert.match(await last.locator('.problems').innerText(), /最少選/);
  await last.locator('[data-check-field="say"]').check();
  assert.equal(await last.locator('.problems .stop').count(), 0);
  await last.locator('[data-do="hear"]').click();
  await teacher.waitForFunction(() => !document.querySelector('.qcard:last-child .spin'));
  assert.ok(spoken().some(line => /ph="hong 4"/.test(line)), 'heard with the reading chosen');
  await last.scrollIntoViewIfNeeded(); await shot(teacher, 'teacher-word');
  await teacher.waitForFunction(() => document.querySelector('.saved').textContent === '已儲存');
  await teacher.reload();
  await teacher.waitForSelector('.qcard:nth-child(3)');
  assert.ok(await wide(teacher) <= 0);

  await teacher.click('a[href^="#print/"]');
  await teacher.waitForSelector('.paper .wordline');
  assert.match(await teacher.locator('.paper .wordline').first().innerText(), /人口[\s\S]*jan4 hau2[\s\S]*population/);
  await shot(teacher, 'teacher-print');
  await teacher.goBack();
  await teacher.waitForSelector('.qcard:nth-child(3)');

  // Writes a character the way a finger would, along the middle of each stroke.
  const write = async (page, char) => {
    const { medians } = await (await fetch(`https://cdn.jsdelivr.net/npm/hanzi-writer-data@2/${encodeURIComponent(char)}.json`)).json();
    await page.waitForSelector('#pad svg');
    await page.locator('#pad').scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    const box = await page.locator('#pad svg').boundingBox(), size = (260 - 32) / 1024;
    const spot = ([x, y]) => [box.x + 16 + x * size, box.y + 260 - 16 - (y + 124) * size];
    for (const line of medians) {
      await page.mouse.move(...spot(line[0])); await page.mouse.down();
      for (const point of line.slice(1)) await page.mouse.move(...spot(point), { steps: 4 });
      await page.mouse.up(); await page.waitForTimeout(350);
    }
  };
  const say = async page => { await page.click('[data-rec]'); await page.waitForTimeout(1600); await page.click('[data-recstop]'); await page.waitForSelector('[data-recstop]', { state: 'detached' }); await page.waitForSelector('.scoring', { state: 'detached' }); };

  // The teacher tries it: scored, and nothing kept.
  if (!safari) {
    await teacher.click('[data-do="try"]');
    await write(teacher, '人'); await teacher.waitForTimeout(700); await write(teacher, '口');
    await teacher.waitForSelector('.trialroot [data-rec]');
    await say(teacher);
    assert.match(await teacher.locator('.trialroot .sayscore').innerText(), /55/);
    await shot(teacher, 'teacher-trial');
    await teacher.click('.trialroot [data-exit]');
  }
  await teacher.click('[data-do="publish"]');
  assert.match(await teacher.locator('dialog').innerText(), /讀音由平台評分/);
  await teacher.click('#go');
  await teacher.waitForSelector('.stats', { timeout: 30000 });
  assert.ok(spoken().some(line => /ph="jan 4 hau 2"/.test(line) && /ph="hong 4"/.test(line)), 'the recordings use the readings of the questions');

  // ---------------------------------------------------------------- pupil
  const { page: pupil } = await open('S1', { viewport: { width: 390, height: 844 }, hasTouch: true, permissions: safari ? [] : ['microphone'] });
  await pupil.goto(`${base}/online-homework`);
  await pupil.click('.hw');
  await pupil.waitForSelector('#pad svg');
  assert.match(await pupil.locator('.wordhead').innerText(), /jan4[\s\S]*人[\s\S]*hau2[\s\S]*口[\s\S]*population/);
  assert.equal(await pupil.locator('[data-rec]').count(), 0, 'writing comes first');
  // The heading, the writing pad and its button stand one above the other, inside the page.
  const tidy = async (...selectors) => {
    const boxes = [];
    for (const selector of selectors) boxes.push(await pupil.locator(selector).first().boundingBox());
    boxes.forEach((box, i) => { assert.ok(box.x >= 0 && box.x + box.width <= 390, `${selectors[i]} is inside the page`); if (i) assert.ok(box.y >= boxes[i - 1].y + boxes[i - 1].height - 2, `${selectors[i]} is below ${selectors[i - 1]}`); });
  };
  await tidy('.wordhead', '.wordstep h3', '#pad', '[data-demo]');
  await pupil.click('[data-play]');
  await pupil.click('[data-demo]');
  await pupil.waitForTimeout(2500);
  await shot(pupil, 'pupil-write');
  await write(pupil, '人'); await pupil.waitForTimeout(700); await write(pupil, '口');
  await pupil.waitForSelector(safari ? '.stepdone' : '[data-rec]');
  await shot(pupil, 'pupil-written');
  assert.ok(await wide(pupil) <= 0);
  if (safari) {
    if (!await pupil.locator('[data-cannot]').count()) await pupil.click('[data-rec]');
    await pupil.click('[data-cannot]');
  } else {
    await say(pupil);
    const { fresh } = await pupil.evaluate(() => ({ fresh: document.querySelector('.sayscore b').textContent }));
    // The trial had the weak first go of this word, so this one is good.
    assert.equal(fresh, '92');
    await tidy('.wordstep:last-child h3', '.sayscore', '.sounds', '.wordstep .sound', '[data-rec]', '[data-check]');
    await shot(pupil, 'pupil-scored');
    // Leaving the page keeps the writing and the score.
    await pupil.reload();
    await pupil.waitForSelector('.sayscore');
    assert.equal(await pupil.locator('.stepdone').count(), 1);
    await pupil.click('[data-check]');
    assert.match(await pupil.locator('.feedback').innerText(), /做得好/);
    await pupil.click('[data-forward]');
    // No score: the recording still counts and nothing is stuck.
    await write(pupil, '大'); await pupil.waitForTimeout(700); await write(pupil, '難');
    await pupil.waitForSelector('[data-rec]');
    await say(pupil);
    assert.match(await pupil.locator('.qbody .notice').innerText(), /未能評分/);
    await shot(pupil, 'pupil-noscore');
    await pupil.click('[data-check]');
    assert.match(await pupil.locator('.feedback').innerText(), /老師會聽/);
    await pupil.click('[data-forward]');
    // Only to be said: weak at first, better the second time.
    assert.equal(await pupil.locator('#pad').count(), 0);
    await say(pupil);
    assert.match(await pupil.locator('.sayscore').innerText(), /55[\s\S]*差一點/);
    await shot(pupil, 'pupil-near');
    await say(pupil);
    assert.match(await pupil.locator('.sayscore').innerText(), /92/);
    await pupil.click('[data-check]');
    await pupil.click('[data-forward]');
    await pupil.click('[data-send]');
    await pupil.waitForSelector('.score', { timeout: 30000 });
    assert.match(await pupil.locator('.score').innerText(), /1 題等老師批改/);
    assert.ok(await wide(pupil) <= 0);
    await pupil.screenshot({ path: `${shots}/pupil-result.png`, fullPage: true });

    // -------------------------------------------------------------- marking
    await teacher.click('[data-do="refresh"]');
    await teacher.waitForSelector('.markcall');
    await teacher.locator('.qstats details').first().evaluate(node => { node.open = true; });
    await teacher.screenshot({ path: `${shots}/teacher-results.png`, fullPage: true });
    await teacher.click('.markcall button');
    await teacher.waitForSelector('.marking');
    assert.match(await teacher.locator('.panel .wordhead').innerText(), /大[\s\S]*難/, 'it opens at the one without a score');
    assert.equal(await teacher.locator('.handedwork audio').count(), 1);
    await shot(teacher, 'teacher-marking');
    await teacher.click('[data-level="0.5"]');
    await teacher.waitForFunction(() => /全部改好/.test(document.querySelector('.saved').textContent));
    await teacher.waitForFunction(() => document.querySelector('[data-level="0.5"]').classList.contains('on'));
    await teacher.click('[data-m="back"]');
    await teacher.waitForSelector('.stats');
    assert.equal(await teacher.locator('.markcall').count(), 0);
    assert.match(await teacher.locator('tbody tr', { hasText: '小明' }).innerText(), /92%/);
    await teacher.click('tbody [data-do="see"]');
    await teacher.waitForSelector('dialog .review');
    await teacher.locator('dialog').screenshot({ path: `${shots}/teacher-review.png` });
  }
  assert.deepEqual(errors, []);
  console.log(`ok: words are heard, written, said and marked${safari ? ' (Safari, no microphone in the test engine)' : ''}. Pictures in ${shots}`);
} catch (error) { failure = error; }
await finish(failure);
if (failure) throw failure;
