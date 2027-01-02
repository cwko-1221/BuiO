// The picture, several-answer and listening questions of 網上功課 in a real browser: a
// teacher frames places, names parts and uploads sounds, a pupil answers by touch,
// and the teacher sees where everyone tapped. Add --safari to use Safari's engine.
import assert from 'node:assert/strict';
import path from 'node:path';
import sharp from 'sharp';
import { start, safari } from './lib-online-homework-live.mjs';

const plant = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="700"><rect width="900" height="700" fill="#dff1fb"/><rect y="470" width="900" height="230" fill="#9a6b43"/>
  <circle cx="780" cy="110" r="60" fill="#ffd34d"/><path d="M450 200V500" stroke="#3d8b40" stroke-width="22"/><path d="M450 380Q300 300 250 360Q330 430 450 380M450 330Q600 250 650 310Q570 380 450 330" fill="#57ad5a"/>
  <g fill="#e8618c"><circle cx="450" cy="120" r="42"/><circle cx="400" cy="165" r="42"/><circle cx="500" cy="165" r="42"/><circle cx="420" cy="215" r="42"/><circle cx="480" cy="215" r="42"/></g><circle cx="450" cy="172" r="34" fill="#ffcf4a"/>
  <path d="M450 495Q440 580 360 640M450 495Q460 590 540 650M450 495V660" stroke="#f1dfc4" stroke-width="12" fill="none"/>
  <g fill="#d3362c"><circle cx="150" cy="430" r="30"/><circle cx="720" cy="430" r="30"/></g><g fill="#222"><circle cx="122" cy="430" r="14"/><circle cx="748" cy="430" r="14"/></g></svg>`);
const flower = { name: 'plant.png', mimeType: 'image/png', buffer: await sharp(plant).png().toBuffer() };
const tile = async color => ({ name: 'tile.png', mimeType: 'image/png', buffer: await sharp({ create: { width: 300, height: 220, channels: 3, background: color } }).png().toBuffer() });
// A second of sound, as a teacher would upload it.
const wav = Buffer.alloc(44 + 32000);
wav.write('RIFF'); wav.writeUInt32LE(32036, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(32000, 40);
for (let i = 0; i < 16000; i++) wav.writeInt16LE(Math.round(Math.sin(i / 6) * 7000), 44 + i * 2);

const { base, sounds, spoken, errors, open, shot, wide, finish, shots } = await start('online-homework-pictures');
let failure;
try {
  // ---------------------------------------------------------------- teacher
  const { page: teacher } = await open('T1', { viewport: { width: 1280, height: 900 } });
  await teacher.goto(`${base}/online-homework`);
  await teacher.click('[data-do="new"]');
  await teacher.fill('[data-c="title"]', '認識植物');
  await teacher.selectOption('[data-c="subject"]', 'science');
  await teacher.selectOption('[data-c="category"]', 'mixed');
  assert.equal(await teacher.locator('[data-count="spot"]').count(), 0, 'AI does not make picture questions');
  assert.equal(await teacher.locator('[data-count="multi"]').count(), 1);
  assert.equal(await teacher.locator('[data-count="listen"]').count(), 0, 'science offers no listening questions of its own; they can still be added by hand');
  const last = teacher.locator('.qcard').last();
  const choose = async (click, file) => { const waiting = teacher.waitForEvent('filechooser'); await click(); await (await waiting).setFiles(file); };
  const at = async (board, x, y) => { const box = await board.boundingBox(); return [box.x + box.width * x / 100, box.y + box.height * y / 100]; };
  const drag = async (board, from, to) => { await teacher.mouse.move(...await at(board, ...from)); await teacher.mouse.down(); await teacher.mouse.move(...await at(board, ...to), { steps: 5 }); await teacher.mouse.up(); };

  // Tapping: two ladybirds, one frame drawn, one put down by a tap and then moved.
  await teacher.click('[data-add="spot"]');
  await last.locator('[data-f="prompt"]').fill('點出圖中所有瓢蟲。');
  assert.match(await last.locator('.problems').innerText(), /請加入圖片/);
  await choose(() => last.locator('[data-do="image"]').click(), flower);
  const board = last.locator('[data-edit="spot"]');
  await board.locator('img').evaluate(node => node.decode());
  await board.scrollIntoViewIfNeeded();
  await drag(board, [10, 54], [22, 68]);
  assert.equal(await last.locator('.area.edit').count(), 1);
  await teacher.mouse.click(...await at(board, 60, 30));
  assert.equal(await last.locator('.area.edit').count(), 2);
  await drag(board, [60, 30], [80.5, 61]);
  await last.locator('[data-area="1"]').focus();
  await teacher.keyboard.press('Shift+ArrowRight');
  await teacher.keyboard.press('ArrowLeft');
  assert.match(await last.locator('[data-area="1"]').getAttribute('style'), /left:72\.\d*%;top:5\d(\.\d)?%;width:15%/);
  assert.equal(await last.locator('.problems li').count(), 0);
  await shot(teacher, 'teacher-spot');

  // Naming the parts.
  await teacher.click('[data-add="label"]');
  await last.locator('[data-f="prompt"]').fill('把名稱放在植物正確的部分。');
  await choose(() => last.locator('[data-do="image"]').click(), flower);
  const names = last.locator('[data-edit="label"]');
  await names.locator('img').evaluate(node => node.decode());
  await names.scrollIntoViewIfNeeded();
  for (const [i, [name, x, y]] of [['花', 50, 24], ['葉', 32, 52], ['莖', 50, 60], ['根', 50, 90]].entries()) {
    await names.scrollIntoViewIfNeeded();
    await teacher.mouse.click(...await at(names, x, y));
    await last.locator(`[data-label="${i}"]`).fill(name);
  }
  await last.locator('[data-f="extras"]').fill('果實');
  assert.equal(await last.locator('.problems li').count(), 0);
  await names.scrollIntoViewIfNeeded();
  await shot(teacher, 'teacher-label');

  // Several answers, two of them pictures.
  await teacher.click('[data-add="multi"]');
  await last.locator('[data-f="prompt"]').fill('植物生長需要甚麼？選出所有正確答案。');
  for (const [i, text] of ['陽光', '', '糖果', ''].entries()) await last.locator(`[data-option="${i}"]`).fill(text);
  await choose(() => last.locator('[data-do="optionImage"][data-i="1"]').click(), await tile('#4d9ee0'));
  await choose(() => last.locator('[data-do="optionImage"][data-i="2"]').click(), await tile('#e36fa0'));
  await choose(() => last.locator('[data-do="optionImage"][data-i="3"]').click(), await tile('#555555'));
  await last.locator('[data-answer="0"]').check();
  await last.locator('[data-answer="1"]').check();
  await last.locator('[data-do="dropOption"][data-i="2"]').click();
  assert.equal(await last.locator('.optionrows img').count(), 2, 'a deleted option takes its picture with it');
  assert.equal(await last.locator('.problems li').count(), 0);

  // Listening: one from a script, one from the teacher's own sound.
  await teacher.locator('#adders details').evaluate(node => { node.open = true; });
  await teacher.click('[data-add="listen"]');
  await last.locator('[data-f="prompt"]').fill('甚麼時候澆水？');
  await last.locator('[data-f="script"]').fill('請每天早上澆水。中午太熱，不要澆水。');
  await last.locator('[data-f="plays"]').selectOption('1');
  for (const [i, text] of ['早上', '中午', '晚上'].entries()) await last.locator(`[data-option="${i}"]`).fill(text);
  await teacher.locator('#adders details').evaluate(node => { node.open = true; });
  await teacher.click('[data-add="listen"]');
  await last.locator('[data-f="prompt"]').fill('你聽到甚麼？');
  await choose(() => last.locator('[data-do="uploadSound"]').click(), { name: 'bell.wav', mimeType: 'audio/wav', buffer: wav });
  await last.locator('audio.sound').waitFor({ state: 'attached' });
  for (const [i, text] of ['鈴聲', '雨聲', '狗吠'].entries()) await last.locator(`[data-option="${i}"]`).fill(text);
  await shot(teacher, 'teacher-listen');

  // A passage pupils only hear.
  await teacher.selectOption('[data-p="mode"]', 'listen');
  await teacher.fill('[data-p="text"]', '植物的根吸收水分。葉子利用陽光製造養分。');
  await teacher.selectOption('[data-p="plays"]', '2');
  await teacher.locator('#passage').scrollIntoViewIfNeeded();
  await shot(teacher, 'teacher-listening-passage');
  await teacher.waitForFunction(() => document.querySelector('.saved').textContent === '已儲存');
  await teacher.reload();
  await teacher.waitForSelector('.qcard:nth-child(5)');
  assert.deepEqual([await teacher.locator('.area.edit').count(), await teacher.locator('.dot.edit').count(), await teacher.locator('.optionrows img').count(), await teacher.inputValue('[data-p="mode"]')], [2, 4, 2, 'listen'], 'everything survives a reload');
  assert.ok(await wide(teacher) <= 0);
  await teacher.click('[data-do="publish"]');
  await teacher.click('#go');
  await teacher.waitForSelector('.stats');
  assert.match(spoken().join('\n'), /請每天早上澆水/);
  assert.match(spoken().join('\n'), /植物的根吸收水分/);
  const made = spoken().length;

  // ---------------------------------------------------------------- pupil, by touch
  const { page: pupil } = await open('S1', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await pupil.goto(`${base}/online-homework`);
  await pupil.tap('.hw');
  await pupil.waitForSelector('[data-board] img');
  const picture = async () => { await pupil.locator('.board img').evaluate(node => node.decode()); await pupil.locator('.board').scrollIntoViewIfNeeded(); };
  const tapAt = async (x, y) => { await picture(); const box = await pupil.locator('.board').boundingBox(); await pupil.touchscreen.tap(box.x + box.width * x / 100, box.y + box.height * y / 100); };
  assert.ok(!(await pupil.locator('#app').innerText()).includes('吸收水分'), 'the words of a listening passage are not shown');
  await pupil.tap('[data-hear="passage"]');
  await pupil.waitForSelector('[data-hear="passage"][data-icon="stop"]');
  await shot(pupil, 'pupil-listening');
  // Tapping goes on while it plays.
  await tapAt(16.5, 61);
  await pupil.waitForSelector('.pin');
  await tapAt(50, 25);
  assert.equal(await pupil.locator('.pin').count(), 2);
  await tapAt(30, 80);
  assert.match(await pupil.locator('.toast').innerText(), /標記已用完/);
  await shot(pupil, 'pupil-spot');
  assert.equal(await pupil.locator('.area').count(), 0, 'the right places are not in the page yet');
  await pupil.tap('[data-check]');
  assert.equal(await pupil.locator('.pin.right').count(), 1, 'the right mark stays');
  assert.equal(await pupil.locator('.pin').count(), 1);
  await tapAt(81, 61);
  await pupil.tap('[data-check]');
  assert.match(await pupil.locator('.feedback').innerText(), /改正/);
  assert.equal(await pupil.locator('.area').count(), 2);
  await shot(pupil, 'pupil-spot-done');
  await pupil.waitForSelector('[data-hear="passage"][data-icon="sound"]', { timeout: 20000 });
  assert.match(await pupil.locator('.passage').innerText(), /已聽 1 \/ 2 次/);
  await pupil.tap('[data-forward]');

  // Names: tapped, and one dragged with the finger or pointer.
  await picture();
  for (const [name, slot] of [['花', 0], ['果實', 1], ['莖', 2]]) { await pupil.tap(`.tray .chip:has-text("${name}")`); await pupil.tap(`[data-drop="${slot}"]`); }
  const chip = await pupil.locator('.tray .chip:has-text("根")').boundingBox();
  await pupil.locator('[data-drop="3"]').evaluate(() => {});
  const slot = await pupil.locator('[data-drop="3"]').boundingBox();
  await pupil.mouse.move(chip.x + 10, chip.y + 10); await pupil.mouse.down(); await pupil.mouse.move(slot.x + slot.width / 2, slot.y + slot.height / 2, { steps: 6 }); await pupil.mouse.up();
  await pupil.waitForSelector('[data-drop="3"] .chip');
  await shot(pupil, 'pupil-label');
  assert.equal(await pupil.locator('.names.listed').count(), 1, 'names that would cover each other are listed under the picture');
  assert.ok(await wide(pupil) <= 0);
  await pupil.tap('[data-check]');
  assert.equal(await pupil.locator('.onpicture .chip.right').count(), 3);
  await pupil.tap('.tray .chip:has-text("葉")');
  await pupil.tap('[data-drop="1"]');
  await pupil.tap('[data-check]');
  await pupil.tap('[data-forward]');

  // Several answers: choosing everything earns nothing.
  await pupil.waitForSelector('.pictures .option img');
  for (const i of [0, 1, 2]) await pupil.tap(`[data-option="${i}"]`);
  await shot(pupil, 'pupil-multi');
  await pupil.tap('[data-check]');
  assert.match(await pupil.locator('.feedback').innerText(), /再試一次/);
  assert.equal(await pupil.locator('[data-check]').isDisabled(), true, 'the same answer cannot be tried twice');
  await pupil.tap('[data-option="1"]');
  await pupil.tap('[data-check]');
  assert.equal(await pupil.locator('.option.missed').count(), 1);
  assert.match(await pupil.locator('.feedback').innerText(), /陽光、B/);
  await shot(pupil, 'pupil-multi-done');
  assert.ok(await wide(pupil) <= 0);
  await pupil.tap('[data-forward]');

  // Listening once only. Stopping and going on is still one time.
  const hear = pupil.locator('.qbody [data-hear]');
  await hear.tap();
  await pupil.waitForSelector('.qbody [data-hear][data-icon="stop"]');
  await pupil.waitForTimeout(700);
  await hear.tap();
  assert.match(await hear.innerText(), /繼續播放/);
  await hear.tap();
  await pupil.waitForSelector('.qbody [data-hear]:disabled', { timeout: 20000 });
  assert.match(await hear.innerText(), /播放次數已用完/);
  assert.ok(!(await pupil.locator('.qbody').innerText()).includes('澆水'));
  await shot(pupil, 'pupil-listen');
  // Leaving and coming back does not give another turn.
  await pupil.tap('[data-exit]');
  await pupil.tap('.hw');
  await pupil.waitForSelector('.qbody [data-hear]:disabled');
  await pupil.tap('.option:has-text("早上")');
  await pupil.tap('[data-check]');
  assert.match(await pupil.locator('.script').innerText(), /每天早上澆水/);
  assert.equal(await hear.isDisabled(), false, 'once answered, it may be heard again');
  await pupil.tap('[data-forward]');
  // The teacher's own sound; when it cannot play, that does not use up a turn.
  sounds.off = true;
  await hear.tap();
  await pupil.waitForFunction(() => /未能播放/.test(document.querySelector('.toast')?.textContent));
  assert.match(await pupil.locator('.qbody').innerText(), /已聽 0 \/ 2 次/);
  sounds.off = false;
  await hear.tap();
  await pupil.waitForFunction(() => /已聽 1 \/ 2 次/.test(document.querySelector('.qbody').innerText), null, { timeout: 15000 });
  await pupil.tap('.option:has-text("鈴聲")');
  await pupil.tap('[data-check]');
  await pupil.tap('[data-forward]');
  await pupil.tap('[data-send]');
  await pupil.waitForSelector('.score');
  assert.match(await pupil.locator('.score').innerText(), /73/, 'three quarters, seven eighths, nothing and two full marks');
  assert.equal(await pupil.locator('.review .board').count(), 2);
  await pupil.locator('.review .board').first().scrollIntoViewIfNeeded();
  await shot(pupil, 'pupil-result');
  assert.ok(await wide(pupil) <= 0);

  // A small phone in English, and the keyboard instead of a finger.
  const { page: desk } = await open('S2', { viewport: { width: 1180, height: 820 } });
  await desk.context().addCookies([{ name: 'buiLang', value: 'en-US', url: base }]);
  await desk.goto(`${base}/online-homework`);
  await desk.click('.hw');
  await desk.waitForSelector('[data-board] img');
  await desk.focus('[data-board]');
  for (let i = 0; i < 8; i++) await desk.keyboard.press('ArrowLeft');
  for (let i = 0; i < 3; i++) await desk.keyboard.press('ArrowDown');
  await desk.keyboard.press('Enter');
  assert.equal(await desk.locator('.pin').count(), 1);
  await desk.mouse.click(...await at(desk.locator('.board'), 40, 20));
  await desk.click('[data-check]');
  assert.equal(await desk.locator('.pin.right').count(), 1);
  await shot(desk, 'desktop-spot');
  await desk.click('[data-go="1"]');
  await desk.locator('.board img').evaluate(node => node.decode());
  await shot(desk, 'desktop-label');
  assert.equal(await desk.locator('.names.listed').count(), 0);
  await desk.setViewportSize({ width: 360, height: 700 });
  for (let i = 0; i < 5; i++) { await desk.click(`[data-go="${i}"]`); await desk.waitForTimeout(80); assert.ok(await wide(desk) <= 0, `question ${i + 1} fits a phone`); }

  // ---------------------------------------------------------------- results
  await teacher.click('[data-do="refresh"]');
  await teacher.waitForFunction(() => /1 \/ 2/.test(document.querySelector('.stats')?.innerText));
  await teacher.locator('.qstats details', { hasText: '瓢蟲' }).locator('summary').click();
  assert.deepEqual([await teacher.locator('.qstats .pin.right').count(), await teacher.locator('.qstats .pin.wrong').count()], [1, 1], 'first taps are shown on the picture');
  await teacher.locator('.qstats details', { hasText: '瓢蟲' }).scrollIntoViewIfNeeded();
  await shot(teacher, 'teacher-results');
  await teacher.click('[data-do="see"]');
  assert.equal(await teacher.locator('.sheet .review .board').count(), 2);
  assert.match(await teacher.locator('.sheet .reviews').innerText(), /錄音內容/);
  assert.equal(spoken().length, made, 'pupils never cause a request to Azure');
  assert.deepEqual(errors, []);
  console.log(`Picture and listening questions work in the browser${safari ? ' (Safari engine)' : ''}. Pictures: ${shots}`);
} catch (error) { failure = error; }
await finish(failure);
if (failure) throw failure;
