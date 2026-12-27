'use strict';
// The interactive web presentation: what is drawn from an outline, and that every game on it can
// be played in a browser that has no network. How the assistant makes one is in ai-agent.test.cjs.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

let makeWeb, STYLES, LAYOUTS, slides, browser;
const make = (list, more) => makeWeb({ title: '測試', style: 'daisy', slides: list, ...more });
before(async () => {
  ({ makeWeb, STYLES, LAYOUTS } = await import('../ai-chat-app/agent/deck.mjs'));
  ({ slides } = await import('./fixtures/web-deck.mjs'));
  try { browser = await require('playwright').chromium.launch(); } catch { /* no browser on this computer */ }
});
after(() => browser?.close());

test('one page holds everything: its typeface, its looks and its script, and nothing from outside', async () => {
  assert.deepEqual([...new Set(slides.map(slide => slide.layout))].sort(), LAYOUTS.filter(layout => layout !== 'picture').sort());
  for (const style of STYLES) {
    const { count, problems, advice, bytes } = await make(slides, { style }), html = bytes.toString();
    assert.deepEqual([count, problems, advice], [slides.length, [], []], style);
    assert.ok(bytes.length < 400000, `${style} ${bytes.length}`);
    assert.doesNotMatch(html.replace(/http:\/\/www\.w3\.org\S+/g, ''), /https?:|@import|\ssrc=/i);
    assert.match(html, /default-src 'none'/); assert.match(html, /font\/woff;base64,d09G/);
  }
});

test('words from the AI are only words', async () => {
  const bad = '<img src=x onerror=alert(1)>"\'</script>', { bytes } = await make([{ layout: 'cover', title: bad, text: bad, emoji: bad }, { layout: 'wheel', title: 'a', items: [bad, 'b'] }, { layout: 'quiz', title: bad, options: [bad, 'b'], answer: bad }, { layout: 'numbers', title: 'n', numbers: [{ value: bad, label: bad }] }]);
  assert.doesNotMatch(bytes.toString(), /<img|onerror=alert\(1\)>"|'<\/script>/);
});

test('what cannot be played is sent back to the AI', async () => {
  const wrong = async slide => (await make([{ title: 'T？', ...slide }])).problems.join('；');
  assert.match(await wrong({ layout: 'quiz', options: ['1', '2'], answer: '3' }), /answer 要和 options/);
  assert.match(await wrong({ layout: 'quiz', options: ['1', '1'], answer: '1' }), /重複/);
  assert.match(await wrong({ layout: 'match', pairs: [{ left: 'a', right: '水' }, { left: 'b', right: '水' }] }), /多過一個正確答案/);
  assert.match(await wrong({ layout: 'sort', groups: [{ name: 'A', items: ['貓'] }, { name: 'B', items: ['貓'] }] }), /兩組/);
  assert.match(await wrong({ layout: 'fill', sentences: ['沒有空格'] }), /方括號/);
  assert.match(await wrong({ layout: 'chart', labels: ['a', 'b'], series: [{ name: 'x', values: [1] }] }), /1 個數值，但有 2 個標籤/);
  assert.match(await wrong({ layout: 'table', columns: ['a'], rows: [['1', '2']] }), /格數/);
  assert.match(await wrong({ layout: 'order', items: ['a', 'b'] }), /至少 3/);
  assert.match(await wrong({ layout: 'timer' }), /minutes/);
  assert.match(await wrong({ layout: 'video' }), /沒有「video」這種版面/);
  assert.match(await wrong({ layout: 'points', points: ['長'.repeat(90)] }), /太長/);
  assert.equal(await wrong({ layout: 'points', points: ['長'.repeat(70)] }), '', 'a little over is made smaller');
  for (const title of ['小試身手 ①', '水循環小測', '選出正確答案']) assert.match(await wrong({ layout: 'quiz', title, options: ['甲', '乙'], answer: '甲' }), /沒有題目/, title);
  for (const title of ['哪一個是因數？', '3 × 4 =', '水的沸點是', '香港的首長叫做＿＿']) assert.equal(await wrong({ layout: 'quiz', title, options: ['甲', '乙'], answer: '甲' }), '', title);
  assert.equal(await wrong({ layout: 'quiz', title: '太陽從東方升起。', options: ['對', '錯'], answer: '對' }), '');
  assert.equal(await wrong({ layout: 'quiz', options: ['甲', '乙'], answer: 'B' }), '');
  await assert.rejects(make([]), /不可留空/);
});

test('every game can be played, by clicking, dragging and the keyboard, and everything fits', async t => {
  if (!browser) { t.skip('no browser'); return; }
  const { bytes } = await make(slides), page = await browser.newPage({ viewport: { width: 1024, height: 768 } }), faults = [];
  page.on('pageerror', error => faults.push(error.message)); page.on('console', message => { if (message.type() === 'error') faults.push(message.text()); });
  // As on the website: a frame without an address, which may only run its own script.
  await page.setContent('<iframe sandbox="allow-scripts" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>');
  await page.evaluate(html => { document.querySelector('iframe').srcdoc = html; }, bytes.toString());
  const frame = await (await page.waitForSelector('iframe')).contentFrame();
  await frame.waitForFunction(() => document.documentElement.dataset.ready);
  assert.deepEqual(await frame.evaluate(() => [...document.querySelectorAll('.slide')].filter(slide => slide.dataset.over || Number(slide.dataset.fit) < 0.8).map(slide => slide.dataset.kind)), []);
  assert.equal(await frame.evaluate(() => [...document.fonts].every(font => font.status === 'loaded')), true);
  const go = async kind => { await frame.click('#grid'); await frame.click(`#all button:nth-child(${slides.findIndex(slide => slide.layout === kind) + 1})`); await frame.waitForTimeout(120); }, on = what => `.slide.on ${what}`, count = what => frame.locator(on(what)).count();

  await frame.click('#next'); assert.equal(await frame.textContent('#count'), '2 / 17');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowLeft'); assert.equal(await frame.textContent('#count'), '2 / 17');
  await go('steps'); assert.equal(await count('.steps .shown'), 1); await page.keyboard.press(' '); assert.equal(await count('.steps .shown'), 2);
  await go('cards'); await frame.locator(on('.flip')).first().click(); assert.equal(await count('.flip.open'), 1);
  await go('quiz'); await frame.locator(on('.option')).nth(1).click(); assert.equal(await count('.option.right'), 0); await frame.locator(on('.option')).nth(0).click(); assert.equal(await count('.option.right'), 1);
  assert.equal(await frame.locator('.slide.on.done .why').innerText(), slides[4].explain);
  await frame.locator(on('.redo')).click(); assert.equal(await count('.option.right'), 0); await frame.locator(on('.option')).nth(0).click(); assert.equal(await count('.option.right'), 1);
  await go('match'); const chip = (side, n) => frame.locator(on(`.chip[data-side=${side}][data-pair="${n}"]`));
  await chip('l', 0).click(); await chip('r', 1).click(); assert.equal(await count('.chip.set'), 0);
  for (let n = 0; n < 4; n++) { await chip('l', n).click(); await chip('r', n).click(); } assert.equal(await count('.chip.set'), 8);
  await go('sort'); const first = frame.locator(on('.chips .chip')).first(), group = await first.getAttribute('data-g');
  const drag = async to => { const a = await first.boundingBox(), b = await frame.locator(on(`.group[data-g="${to}"]`)).boundingBox(); await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 }); await page.mouse.up(); };
  await drag(1 - group); assert.equal(await count('.group .chip'), 0); await drag(group); assert.equal(await count('.group .chip'), 1);
  const tapped = frame.locator(on('.chips .chip')).first(), its = await tapped.getAttribute('data-g'); await tapped.click(); await frame.locator(on(`.group[data-g="${its}"]`)).click({ position: { x: 30, y: 150 } }); assert.equal(await count('.group .chip'), 2);
  await go('order'); await frame.locator(on('.chip[data-n="2"]')).click(); assert.equal(await count('.slots .set'), 0); for (let n = 0; n < 4; n++) await frame.locator(on(`.chip[data-n="${n}"]`)).click(); assert.deepEqual(await frame.locator(on('.slots li > span:last-child')).allTextContents(), slides[7].items);
  await go('fill'); await frame.locator(on('.gap')).first().click(); assert.equal(await count('.gap.open'), 1);
  await go('timer'); await frame.locator(on('[data-act=more]')).click(); assert.equal(await frame.textContent(on('.dial b')), '4:00'); await frame.locator(on('[data-act=start]')).click(); await frame.waitForFunction(() => document.querySelector('.slide.on .dial b').textContent === '3:58', null, { timeout: 4000 });
  await go('wheel'); await frame.locator(on('[data-act=spin]')).click(); await frame.waitForFunction(() => document.querySelector('.slide.on .pick').textContent.startsWith('第'), null, { timeout: 7000 });
  // The name that is read out is the one at the pointer.
  const [pick, at] = await frame.evaluate(() => { const slide = document.querySelector('.slide.on'), turn = Number(/rotate\((.+)deg/.exec(slide.querySelector('.disc svg').style.transform)[1]), names = JSON.parse(slide.dataset.items); return [slide.querySelector('.pick').textContent, names[Math.floor(((360 - turn % 360) % 360) / (360 / names.length))]]; });
  assert.equal(pick, at);
  assert.deepEqual(faults, []);
});

test('faults that need no AI are mended, and 1.2 is not 12', async () => {
  const { repair } = require('../ai-chat-app/agent/repair'), one = slide => repair([slide]).slides[0];
  assert.equal(one({ layout: 'quiz', title: '1.2 是哪一個？', options: ['12', '1.2'], answer: '1.2' }).options.length, 2);
  assert.match((await make([{ layout: 'quiz', title: '1.2 是哪一個？', options: ['12', '1.2'], answer: '1.2' }])).bytes.toString(), /data-answer="1"/);
  assert.equal(one({ layout: 'quiz', title: '哪個？', options: ['A. 甲', 'B. 乙'], answer: 'B. 乙' }).answer, '乙'); assert.equal(one({ layout: 'quiz', title: '哪個？', options: ['甲', '甲', '乙'], answer: 'C' }).answer, '乙');
  assert.deepEqual(one({ layout: 'match', title: '配對', pairs: [{ left: 'a', right: '1' }, { left: 'a', right: '1' }, { left: 'b', right: '2' }] }).pairs.length, 2);
  assert.deepEqual(one({ layout: 'sort', title: '分', groups: [{ name: 'A', items: ['貓', '狗'] }, { name: 'B', items: ['貓', '魚'] }] }).groups.map(group => group.items), [['狗'], ['魚']]);
  assert.deepEqual(one({ layout: 'fill', title: '填', sentences: ['水在【100】度沸騰', '沒有空格'] }).sentences, ['水在[100]度沸騰']);
  const { slides: two, moved } = repair([{ layout: 'points', title: '多', points: ['1', '2', '3', '4', '5', '6', '7', '8'], picture: 'x' }]); assert.deepEqual([two.length, moved, two[1].title, two[1].picture], [2, true, '多（續）', undefined]);
});

test('figures show exactly what they say', async () => {
  const count = async (figure, what, title = '圖') => ((await make([{ layout: 'picture', title, figure }])).bytes.toString().match(what) || []).length, star = /<text[^>]*>⭐<\/text>/g;
  assert.equal(await count({ kind: 'array', rows: 3, columns: 4, emoji: '⭐' }, star), 12); assert.equal(await count({ kind: 'groups', groups: 5, each: 7, emoji: '⭐' }, star), 35); assert.equal(await count({ kind: 'count', number: 23, emoji: '⭐' }, star), 23);
  assert.equal(await count({ kind: 'fraction', parts: 8, shaded: 3 }, /<path[^>]*fill="var\(--c1\)"/g), 3); assert.equal(await count({ kind: 'line', from: 0, to: 2, step: 0.2, marks: [0.6] }, /font-size="48"/g), 11); assert.equal(await count({ kind: 'clock', hour: 3, minute: 40 }, /style="fill:#222"/g), 12);
  const wrong = async (figure, title = '圖') => (await make([{ layout: 'picture', title, figure }])).problems.join();
  assert.match(await wrong({ kind: 'array', rows: 3, columns: 3 }, '12 顆星，每排 4 顆'), /共 9 個/); assert.match(await wrong({ kind: 'fraction', parts: 4, shaded: 5 }), /shaded/); assert.match(await wrong({ kind: 'x' }), /kind/); assert.match(await wrong({ kind: 'line', from: 0, to: 100, step: 1 }), /最多 20 格/);
  assert.doesNotMatch((await make([{ layout: 'picture', title: 'a', figure: { kind: 'count', number: 2, emoji: '<script>alert(1)</script>' } }])).bytes.toString(), /alert\(1\)/);
});

test('a page shown in a frame that had no size at first is drawn to its size, one slide at a time', async t => {
  if (!browser) { t.skip('no browser'); return; }
  const { bytes } = await make(slides), page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  await page.setContent('<div style="width:0;height:0"><iframe sandbox="allow-scripts" style="width:100%;height:100%;border:0"></iframe></div>');
  await page.evaluate(html => { document.querySelector('iframe').srcdoc = html; }, bytes.toString());
  const frame = await (await page.waitForSelector('iframe', { state: 'attached' })).contentFrame();
  await frame.waitForFunction(() => document.documentElement.dataset.ready);
  // As in browsers that never tell a frame of its first size.
  await frame.evaluate(() => addEventListener('resize', event => event.stopImmediatePropagation(), true));
  await page.evaluate(() => { document.querySelector('div').style.cssText = 'width:960px;height:540px'; });
  await frame.waitForFunction(() => /scale\(0\.5\)/.test(document.getElementById('stage').style.transform), null, { timeout: 3000 });
  assert.equal(await frame.evaluate(() => [...document.querySelectorAll('.slide')].filter(slide => getComputedStyle(slide).display !== 'none').length), 1);
  await frame.click('#next'); await frame.waitForTimeout(700); assert.equal(await frame.evaluate(() => [...document.querySelectorAll('.slide')].filter(slide => getComputedStyle(slide).display !== 'none').length), 1); await page.close();
});

// ---------------------------------------------------------------- changed by hand
const edit = require('../ai-chat-app/deck-edit'), host = require('../ai-chat-app/agent/host');
after(() => host.stop());
const sharp = require('sharp');
const colour = (background, format = 'jpeg') => sharp({ create: { width: 600, height: 400, channels: 4, background } })[format]().toBuffer();
const messy = [{ layout: 'points', title: '重點', points: ['', '第一', null, '**第二**：好'] }, { layout: 'cards', title: '卡', cards: [null, { front: '甲', back: '乙' }, { front: '丙', back: '丁' }] }, { layout: 'sort', title: '分類', groups: [{ name: '一', items: ['', 'a', 'b'] }, { name: '二', items: ['c'] }] }, { layout: 'steps', title: '步驟', steps: ['', { title: '先', text: '做' }, { title: '後' }] }];

test('every word that can be pressed stands where the outline says, and only words can be changed', async t => {
  if (!browser) { t.skip('no browser'); return; }
  const all = [...slides, ...messy], source = { title: '測試', style: 'daisy', slides: all }, { html, slides: known } = await edit.open({ bytes: (await make(all)).bytes, source }), page = await browser.newPage({ viewport: { width: 1024, height: 768 } }), faults = [];
  page.on('pageerror', error => faults.push(error.message));
  await page.setContent('<iframe sandbox="allow-scripts" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>');
  await page.evaluate(text => { window.said = []; addEventListener('message', event => window.said.push(event.data)); document.querySelector('iframe').srcdoc = text; }, html);
  const frame = await (await page.waitForSelector('iframe')).contentFrame();
  await frame.waitForFunction(() => document.documentElement.dataset.ready);
  const marks = await frame.evaluate(() => [...document.querySelectorAll('.slide')].flatMap((slide, n) => [...slide.querySelectorAll('[data-e]')].map(node => [n, node.dataset.e, (node.matches('.points li') ? node.lastElementChild : node).textContent, node.dataset.count])));
  const bare = value => String(value).replace(/[*[\]\s：:%]|毫升/g, '');
  assert.ok(marks.length > 120, String(marks.length));
  for (const [n, at, shown, counted] of marks) {
    const value = at.split('.').reduce((now, key) => now?.[key], known[n]);
    if (at === 'explain' || at === 'minutes' || at === 'items') continue;
    assert.ok(value !== undefined, `${n} ${at}`); assert.equal(bare(counted ?? shown), bare(value), `${n} ${at}`);
    edit.change(source, [{ slide: n, at, value: String(value) }]);
  }
  // Pressing a word, typing and Enter.
  await page.evaluate(list => document.querySelector('iframe').contentWindow.postMessage({ deck: 'edit', slides: list }, '*'), known);
  await frame.waitForFunction(() => document.body.classList.contains('editing'));
  await frame.click('.slide.on h1'); await frame.fill('#type', '水的大冒險'); await page.keyboard.press('Enter');
  assert.equal(await frame.textContent('.slide.on h1'), '水的大冒險');
  await frame.click('.slide.on .lead'); await frame.fill('#type', '不要'); await page.keyboard.press('Escape');
  await frame.click('#grid'); await frame.click('#all button:nth-child(5)');
  await frame.click('.slide.on .option:nth-child(3) .no'); assert.equal(await frame.locator('.slide.on .option.right').count(), 0, 'the quiz is not played while it is changed');
  await frame.waitForTimeout(50);
  assert.deepEqual(await page.evaluate(() => window.said.filter(item => item.deck === 'change')), [{ deck: 'change', slide: 0, at: 'title', value: '水的大冒險' }, { deck: 'change', slide: 4, at: 'answer', value: '2' }]);
  assert.deepEqual(faults, []); await page.close();
});

test('changes keep a slide right: the answer follows its words, empty places go, anything but words is refused', () => {
  const source = { title: 't', slides: [{ layout: 'quiz', title: '3 + 4', options: ['7', '8'], answer: '7', explain: 'x' }, ...messy, { layout: 'timer', title: '時間', minutes: 3 }, { layout: 'wheel', title: '抽', items: ['一', '二'] }] }, now = (slide, at, value) => edit.change(source, [{ slide, at, value }]).slides[slide];
  assert.equal(now(0, 'options.0', '七').answer, '七'); assert.equal(now(0, 'answer', '1').answer, '8'); assert.equal(now(0, 'options.1', '九').answer, '7');
  assert.deepEqual(now(1, 'points.0', '').points, ['**第二**：好']); assert.equal(now(2, 'cards.1.back', '新').cards[1].back, '新');
  assert.equal(now(5, 'minutes', '5').minutes, 5); assert.deepEqual(now(6, 'items', '甲\n\n乙\n丙').items, ['甲', '乙', '丙']);
  for (const [slide, at, value] of [[0, 'layout', 'x'], [0, 'picture', 'x'], [0, '__proto__.x', 'x'], [0, 'options.9', 'x'], [0, 'answer', '7'], [1, 'points.constructor', 'x'], [5, 'minutes', '很久'], [0, 'title', { a: 1 }]]) assert.throws(() => now(slide, at, value), error => error.code === 'EDIT', at);
  assert.equal(source.slides[0].answer, '7', 'the file itself is untouched');
});

test('pictures live in the file, once each, and go when they are taken off', async () => {
  const photo = await colour('#3366cc'), badge = await colour({ r: 200, g: 0, b: 0, alpha: 0.5 }, 'png'), url = bytes => `data:image/png;base64,${bytes.toString('base64')}`;
  const source = { title: 't', style: 'block', slides: [{ layout: 'cover', title: '甲' }, { layout: 'points', title: '乙', points: ['一'] }, { layout: 'table', title: '表', columns: ['a'], rows: [['1']] }] };
  let file = { id: 'x', name: 'n', version: 1, problems: [], source, bytes: (await makeWeb(source)).bytes };
  const step = async body => { const { row, at } = await edit.revise(file, body); assert.deepEqual(row.problems, []); file = { ...file, ...row }; return at; };
  assert.equal(await step({ picture: { slide: 0, data: url(photo) }, logo: url(badge) }), 0);
  assert.equal(await step({ picture: { slide: 1, data: url(photo) } }), 1);
  let page = file.bytes.toString();
  assert.equal(page.match(/data:image\/jpeg;base64/g).length, 1); assert.equal(page.match(/data:image\/webp;base64/g).length, 1); assert.equal(page.match(/<figure/g).length, 2); assert.equal(page.match(/class="logo"/g).length, 3); assert.match(page, /img-src data:/);
  assert.equal(await step({ picture: { slide: 2, data: url(photo) } }), 3, 'a table has no room for one, so it gets a slide after it');
  assert.deepEqual(file.source.slides.map(slide => slide.layout), ['cover', 'points', 'table', 'picture']);
  await step({ style: 'night' }); assert.match(file.bytes.toString(), /<body class="night"/);
  assert.equal((await edit.looks(file)).match(/class="look /g).length, STYLES.length);
  await step({ picture: { slide: 3, data: '' }, logo: '' }); await step({ picture: { slide: 0, data: '' } }); await step({ picture: { slide: 1, data: '' } });
  assert.equal(file.source.slides.length, 3); assert.equal(file.source.pictures, undefined); assert.doesNotMatch(file.bytes.toString(), /data:image/);
  await assert.rejects(edit.revise(file, { logo: 'data:image/png;base64,bm90IGEgcGljdHVyZQ==' }), /不能讀取這張圖片/);
});
