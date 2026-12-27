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
  assert.deepEqual([...new Set(slides.map(slide => slide.layout))].sort(), [...LAYOUTS].sort());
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
  const wrong = async slide => (await make([{ title: 'T', ...slide }])).problems.join('；');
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
  assert.match(await wrong({ layout: 'points', points: ['長'.repeat(80)] }), /太長/);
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
