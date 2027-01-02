// Speaking, writing, photos, marking in a text, corrections, punctuation and the maths
// tools of 網上功課 in a real browser, and the teacher's marking screen. Add --safari
// to use Safari's engine.
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { start, safari } from './lib-online-homework-live.mjs';

const paper = async (color, width = 2400, height = 3200) => ({ name: 'paper.jpg', mimeType: 'image/jpeg', buffer: await sharp({ create: { width, height, channels: 3, background: color } }).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><g stroke="#8ab" stroke-width="6">${Array.from({ length: 12 }, (_, i) => `<path d="M150 ${400 + i * 200}H${width - 150}"/>`).join('')}</g><text x="200" y="370" font-size="200">My work</text></svg>`) }]).jpeg().toBuffer() });
const { base, errors, open, shot, wide, finish, shots } = await start('online-homework-work');
let failure;
try {
  // ---------------------------------------------------------------- teacher
  const { page: teacher } = await open('T1', { viewport: { width: 1280, height: 900 } });
  await teacher.goto(`${base}/online-homework`);
  await teacher.click('[data-do="new"]');
  await teacher.fill('[data-c="title"]', '綜合練習');
  await teacher.selectOption('[data-c="category"]', 'mixed');
  await teacher.click('#adders summary');
  const last = teacher.locator('.qcard').last();
  const clear = async () => assert.equal(await last.locator('.problems .stop').count(), 0, await last.locator('.problems').innerText());
  assert.equal(await teacher.locator('[data-count="tool"], [data-count="photo"]').count(), 0, 'AI does not make maths tools or photo work');
  assert.equal(await teacher.locator('[data-count="fix"], [data-count="mark"], [data-count="punct"], [data-count="speak"], [data-count="write"]').count(), 5);

  await teacher.click('[data-add="mark"]');
  await last.locator('[data-f="prompt"]').fill('圈出文中所有形容詞。');
  assert.match(await last.locator('.problems').innerText(), /方括號/);
  await last.locator('[data-f="text"]').fill('小明高興地跳起來，手裏拿着美麗的花。');
  await last.locator('[data-f="text"]').evaluate(node => node.setSelectionRange(2, 4));
  await last.locator('[data-do="wrapText"]').click();
  assert.equal(await last.locator('[data-f="text"]').inputValue(), '小明[高興]地跳起來，手裏拿着美麗的花。');
  await last.locator('[data-f="text"]').evaluate(node => { const at = node.value.indexOf('美麗'); node.setSelectionRange(at, at + 2); });
  await last.locator('[data-do="wrapText"]').click();
  await last.locator('[data-do="cutText"]').click();
  assert.match(await last.locator('[data-f="text"]').inputValue(), /^小明\/\[高興\]/);
  assert.equal(await last.locator('.preview .piece.right').count(), 2);
  await clear();
  await last.scrollIntoViewIfNeeded(); await shot(teacher, 'teacher-mark');

  await teacher.click('[data-add="fix"]');
  await last.locator('[data-f="text"]').fill('我[己經>已經]做完功課，心情很[高與>高興]。');
  assert.match(await last.locator('.preview').innerText(), /已經/);
  await clear();
  await teacher.click('[data-add="punct"]');
  await last.locator('[data-f="text"]').fill('小明問：「你要去哪裏？」');
  await clear();

  const tool = async (kind, fill) => {
    await teacher.click('[data-add="tool"]');
    if (kind !== 'clock') await last.locator('[data-f="tool"]').selectOption(kind);
    await fill();
    await clear();
    await last.locator('.preview').scrollIntoViewIfNeeded(); await shot(teacher, `teacher-${kind}`);
  };
  await tool('clock', () => last.locator('[data-time]').fill('7:20'));
  assert.equal(await last.locator('[data-f="prompt"]').inputValue(), '把時鐘撥到 7 時 20 分。', 'the wording follows the time');
  await tool('line', async () => { await last.locator('[data-f="to"]').fill('1'); await last.locator('[data-f="parts"]').fill('4'); await last.locator('[data-f="answer"]').fill('3/4'); });
  await tool('fraction', () => last.locator('[data-f="answer"]').fill('1/4'));
  await tool('chart', async () => {
    await last.locator('[data-f="mode"]').selectOption('draw');
    for (const [i, [name, value]] of [['蘋果', 6], ['橙', 4], ['香蕉', 8]].entries()) { await last.locator(`[data-bar="${i}-name"]`).fill(name); await last.locator(`[data-bar="${i}-value"]`).fill(String(value)); }
    await last.locator('[data-f="step"]').fill('2');
    await last.locator('[data-f="title"]').fill('最喜愛的水果');
  });
  await teacher.click('[data-add="speak"]');
  await last.locator('[data-f="text"]').fill('春天來了，花兒開了。小鳥在樹上唱歌。');
  assert.match(await last.locator('[data-f="prompt"]').inputValue(), /朗讀/);
  await clear();
  await teacher.click('[data-add="write"]');
  await last.locator('[data-f="prompt"]').fill('寫一寫你最喜愛的季節。');
  await last.locator('[data-f="hand"]').selectOption('both');
  await last.locator('[data-f="min"]').fill('20');
  await last.locator('[data-f="words"]').fill('溫暖、郊遊');
  await clear();
  await teacher.click('[data-add="photo"]');
  await last.locator('[data-f="prompt"]').fill('拍下你完成的工作紙。');
  await clear();
  await teacher.waitForFunction(() => document.querySelector('.saved').textContent === '已儲存');
  await teacher.reload();
  await teacher.waitForSelector('.qcard:nth-child(10)');
  assert.ok(await wide(teacher) <= 0);
  await teacher.locator('.adders').scrollIntoViewIfNeeded(); await shot(teacher, 'teacher-types');
  await teacher.click('[data-do="publish"]');
  await teacher.click('#go');
  await teacher.waitForSelector('.stats');

  // ---------------------------------------------------------------- pupil, by touch
  const { page: pupil } = await open('S1', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await pupil.goto(`${base}/online-homework`);
  await pupil.tap('.hw');
  const piece = text => pupil.locator('[data-piece]', { hasText: new RegExp(`^${text}$`) }).first();
  const next = async () => { assert.ok(await wide(pupil) <= 0); await pupil.tap('[data-forward]'); };
  const feedback = () => pupil.locator('.feedback').innerText();

  await piece('高興').tap(); await piece('小明').tap();
  await shot(pupil, 'pupil-mark');
  assert.ok(!(await pupil.locator('.marktext').innerHTML()).includes('missed'));
  await pupil.tap('[data-check]');
  assert.match(await feedback(), /再試一次/);
  assert.equal(await piece('高興').isDisabled(), true, 'what was found stays');
  await piece('美麗').tap();
  await pupil.tap('[data-check]');
  assert.match(await feedback(), /改正/);
  await next();

  await piece('己經').tap();
  await pupil.fill('[data-fix]', '已經');
  await pupil.tap('[data-fixdone]');
  await piece('高與').tap();
  await pupil.fill('[data-fix]', '高興');
  await shot(pupil, 'pupil-fix');
  await pupil.keyboard.press('Enter');
  await pupil.tap('[data-check]');
  assert.match(await feedback(), /答對/);
  await shot(pupil, 'pupil-fix-done');
  await next();

  for (const sign of ['：', '「', '。', '」']) await pupil.tap(`[data-sign="${sign}"]`);
  await shot(pupil, 'pupil-punct');
  await pupil.tap('[data-check]');
  assert.equal(await pupil.locator('.punct .right').count(), 3);
  await pupil.tap('[data-sign="？"]');
  await pupil.tap('[data-check]');
  assert.match(await feedback(), /改正/);
  await next();

  // The minute hand by dragging, then the hour by button.
  const box = await pupil.locator('.toolbox svg').boundingBox(), centre = [box.x + box.width / 2, box.y + box.height / 2], unit = box.width / 240;
  const hand = (minutes, length) => { const angle = minutes * 6 * Math.PI / 180; return [centre[0] + Math.sin(angle) * length * unit, centre[1] - Math.cos(angle) * length * unit]; };
  assert.equal(await pupil.locator('[data-check]').isDisabled(), true);
  await pupil.mouse.move(...hand(0, 78)); await pupil.mouse.down(); for (const minutes of [5, 10, 15, 20]) await pupil.mouse.move(...hand(minutes, 78), { steps: 3 }); await pupil.mouse.up();
  for (let i = 0; i < 7; i++) await pupil.tap('[data-adjust="hour"][data-by="1"]');
  await shot(pupil, 'pupil-clock');
  await pupil.tap('[data-check]');
  assert.match(await feedback(), /答對/);
  await next();

  const line = await pupil.locator('.toolbox svg').boundingBox();
  await pupil.touchscreen.tap(line.x + line.width * (26 + 388 * 0.5) / 440, line.y + line.height * 0.55);
  await pupil.tap('[data-adjust="line"][data-by="1"]');
  await shot(pupil, 'pupil-line');
  await pupil.tap('[data-check]');
  assert.match(await feedback(), /答對/);
  await next();

  for (const i of [0, 5]) await pupil.tap(`[data-part="${i}"]`);
  await shot(pupil, 'pupil-fraction');
  await pupil.tap('[data-check]');
  assert.match(await feedback(), /答對/);
  await next();

  const chart = await pupil.locator('.toolbox svg').boundingBox(), up = (i, value) => [chart.x + chart.width * (48 + 380 / 3 * (i + 0.5)) / 440, chart.y + chart.height * (34 + 190 * (1 - value / 8)) / 268];
  await pupil.mouse.move(...up(0, 0)); await pupil.mouse.down(); await pupil.mouse.move(...up(0, 6), { steps: 6 }); await pupil.mouse.up();
  await pupil.touchscreen.tap(...up(1, 4));
  await pupil.touchscreen.tap(...up(2, 6));
  await shot(pupil, 'pupil-chart');
  await pupil.tap('[data-check]');
  assert.match(await feedback(), /再試一次/);
  await pupil.tap('[data-adjust="2"][data-by="1"]'); await pupil.tap('[data-adjust="2"][data-by="1"]');
  await pupil.tap('[data-check]');
  const drawn = await feedback();
  assert.match(drawn, /改正/, drawn);
  await next();

  // Speaking: hear it first, then record. Safari's test engine has no microphone.
  assert.match(await pupil.locator('[data-read^="s:"]').innerText(), /示範/);
  await shot(pupil, 'pupil-speak');
  if (safari) await pupil.tap(await pupil.locator('[data-cannot]').count() ? '[data-cannot]' : '[data-rec]');
  else {
    await pupil.tap('[data-rec]'); await pupil.waitForTimeout(1500); await pupil.tap('[data-recstop]');
    await pupil.waitForSelector('.voice audio');
    // Leaving without saving keeps the recording.
    await pupil.tap('[data-go="8"]'); await pupil.tap('[data-go="7"]');
    await pupil.waitForSelector('.voice audio');
    await pupil.tap('[data-check]');
  }
  if (safari && !await pupil.locator('[data-forward]').count()) { await pupil.waitForSelector('[data-cannot]'); await pupil.tap('[data-cannot]'); }
  await next();

  await pupil.fill('textarea', '我最喜愛春天，因為天氣溫暖。');
  assert.match(await pupil.locator('.wordcount').innerText(), /已寫 12 字，目標 20 字/);
  assert.equal(await pupil.locator('.usewords .used').count(), 1);
  await pupil.reload();
  await pupil.waitForSelector('textarea.writing');
  assert.match(await pupil.inputValue('textarea'), /春天/, 'unfinished writing survives closing the page');
  await pupil.fill('textarea', '我最喜愛春天，因為天氣溫暖，可以和家人去郊遊。\n<b>看花</b>');
  await shot(pupil, 'pupil-write');
  await pupil.tap('[data-check]');
  await pupil.tap('[data-redo]');
  await pupil.locator('textarea').press('End');
  await pupil.fill('textarea', `${await pupil.inputValue('textarea')}真開心！`);
  await pupil.tap('[data-check]');
  await next();

  const pick = async files => { const waiting = pupil.waitForEvent('filechooser'); await pupil.locator('[data-photos]').click(); await (await waiting).setFiles(files); };
  await pick([await paper('#fffbe8')]);
  await pupil.waitForSelector('.photos figure');
  await pick([await paper('#e8f4ff', 3200, 2400)]);
  await pupil.waitForSelector('.photos figure:nth-child(2)');
  assert.equal(await pupil.locator('[data-photos]').count(), 0, 'no more than asked for');
  await pupil.waitForFunction(() => [...document.querySelectorAll('[data-photo]')].every(node => node.naturalWidth));
  assert.ok(await pupil.locator('[data-photo]').first().evaluate(node => Math.max(node.naturalWidth, node.naturalHeight)) <= 1600, 'made smaller on the device');
  await pupil.locator('[data-check]').scrollIntoViewIfNeeded(); await shot(pupil, 'pupil-photo');
  await pupil.tap('[data-check]');
  await pupil.tap('[data-forward]');
  await pupil.tap('[data-send]');
  await pupil.waitForSelector('.score', { timeout: 30000 });
  assert.match(await pupil.locator('.score').innerText(), /3 題等老師批改/);
  assert.equal(await pupil.locator('.review .mathtool').count(), 4);
  assert.ok(await wide(pupil) <= 0);
  await pupil.screenshot({ path: `${shots}/pupil-result.png`, fullPage: true });

  // Another pupil hands in work of the simplest kind through the same rules.
  const { page: second } = await open('S2', { viewport: { width: 1180, height: 820 } });
  const { homework } = await teacher.evaluate(async () => (await fetch(`/api/online-homework/${location.hash.split('/')[1]}`)).json());
  const answers = Object.fromEntries(homework.content.questions.map(question => [question.id, ['speak', 'write', 'photo'].includes(question.type) ? [`${question.type}：我的作答`] : [[0], [1]]]));
  const sent = await second.context().request.post(`${base}/api/online-homework/mine/${homework.id}/submit`, { data: { answers } });
  assert.equal(sent.status(), 200, await sent.text());
  // Photos and voices are for that pupil and the teachers only.
  const photo = await pupil.locator('.review .photos img').first().getAttribute('src');
  assert.deepEqual([(await second.context().request.get(base + photo)).status(), (await teacher.context().request.get(base + photo)).status()], [404, 200]);

  // ---------------------------------------------------------------- marking
  await teacher.click('[data-do="refresh"]');
  await teacher.waitForSelector('.markcall');
  await shot(teacher, 'teacher-results');
  await teacher.click('.markcall button');
  await teacher.waitForSelector('.marking');
  assert.match(await teacher.locator('.work h2').innerText(), /小明/);
  if (!safari) assert.equal(await teacher.locator('.handedwork audio').count(), 1);
  await teacher.keyboard.press('2');
  await teacher.waitForFunction(() => /小美/.test(document.querySelector('.work h2').innerText));
  await teacher.click('[data-say]:nth-of-type(1)');
  const said = await teacher.inputValue('[data-m="note"]');
  await teacher.keyboard.press('Escape');
  await teacher.click('[data-level="0.25"]');
  await teacher.waitForFunction(() => /全部改好/.test(document.querySelector('.saved').textContent));
  await teacher.selectOption('[data-m="question"]', { index: 1 });
  assert.equal(await teacher.locator('.handedwork b').count(), 0, 'what a pupil types is only ever text');
  assert.match(await teacher.locator('.handedwork').innerText(), /<b>看花<\/b>真開心/);
  await teacher.fill('[data-m="note"]', '寫得很用心！');
  await teacher.click('[data-m="keep"]');
  await shot(teacher, 'teacher-marking-writing');
  await teacher.click('[data-level="1"]');
  await teacher.waitForFunction(() => /小美/.test(document.querySelector('.work h2').innerText));
  await teacher.locator('.stock .ownword button').first().click();
  await teacher.click('[data-level="0.5"]');
  await teacher.selectOption('[data-m="question"]', { index: 2 });
  await teacher.waitForFunction(() => [...document.querySelectorAll('.handedwork img')].length === 2 && [...document.querySelectorAll('.handedwork img')].every(node => node.naturalWidth));
  await teacher.screenshot({ path: `${shots}/teacher-marking-photo.png`, fullPage: true });
  await teacher.setViewportSize({ width: 390, height: 844 });
  assert.ok(await wide(teacher) <= 0);
  await teacher.screenshot({ path: `${shots}/teacher-marking-phone.png`, fullPage: true });
  await teacher.setViewportSize({ width: 1280, height: 900 });
  await teacher.click('[data-level="1"]');
  await teacher.waitForFunction(() => /小美/.test(document.querySelector('.work h2').innerText));
  await teacher.click('[data-m="back"]');
  await teacher.waitForSelector('.stats');
  assert.match(await teacher.locator('.markcall').innerText(), /1/);
  await teacher.locator('.qstats details', { hasText: '形容詞' }).locator('summary').click();
  assert.match(await teacher.locator('.qstats details[open]').innerText(), /多圈了「小明」[\s\S]*漏了「美麗」|漏了「美麗」[\s\S]*多圈了「小明」/);
  await teacher.locator('.qstats details', { hasText: '季節' }).locator('summary').click();
  assert.match(await teacher.locator('.qstats details', { hasText: '季節' }).innerText(), /寫得很用心/);
  await teacher.screenshot({ path: `${shots}/teacher-results-open.png`, fullPage: true });

  // The pupil sees the grade and the comment.
  await pupil.reload();
  await pupil.waitForSelector('.review .comment');
  assert.match(await pupil.locator('.review .comment').first().innerText(), /寫得很用心/);
  assert.match(await pupil.locator('.review', { hasText: '季節' }).innerText(), /很好/);
  await second.goto(`${base}/online-homework#${homework.id}`);
  await second.waitForSelector('.review .comment');
  assert.ok((await second.locator('.review .comment').first().innerText()).includes(said));
  await second.context().addCookies([{ name: 'buiLang', value: 'en-US', url: base }]);
  await second.reload();
  await second.waitForSelector('.review');
  assert.ok(!/oh\./.test(await second.locator('#app').innerText()), 'every word has its English');
  assert.deepEqual(errors, []);
  console.log(`Speaking, writing, photos, texts, maths tools and marking work in the browser${safari ? ' (Safari engine)' : ''}. Pictures: ${shots}`);
} catch (error) { failure = error; }
await finish(failure);
if (failure) throw failure;
