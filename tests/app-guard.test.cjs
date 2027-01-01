'use strict';

// BuiOAppUI.guard() in a browser: work that is not saved is asked about before leaving, and nobody is ever kept in.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { chromium } = require('playwright');
const { layout } = require('../shared/app-client.cjs');

const PAGE = `<!doctype html><html lang="zh-HK"><head><meta name="viewport" content="width=device-width"><title>T</title><style>.bui-bar,.bui-back{display:flex}</style></head><body>
<header class="bui-bar"><a class="bui-back" href="/start">返回</a><strong class="bui-title">T</strong></header>
<nav id="nav"><button class="on" data-n="1">一</button><button data-n="2">二</button></nav>
<a id="link" href="/start">離開</a><a id="here" href="#part">同一頁</a><button id="saves">儲存</button><p id="now">1</p>
<script>document.querySelectorAll('#nav button').forEach(b=>b.onclick=()=>{document.querySelectorAll('#nav button').forEach(x=>x.classList.toggle('on',x===b));document.querySelector('#now').textContent=b.dataset.n;});
window.BuiOAppUI?.tabs({from:'#nav',items:'button'});</script></body></html>`;
// The portal as home.js finds it: a menu, and a panel drawn anew for each tab, its list a little late.
const HOME = `<!doctype html><html lang="zh-HK"><head><meta name="viewport" content="width=device-width"><title>H</title></head><body><div id="app"></div><script>
let view='dashboard';const app=document.querySelector('#app');
function draw(){app.innerHTML='<div class="app-shell"><nav class="side-nav">'+[['dashboard','主頁'],['modules','模組'],['settings','設定']].map(([v,n])=>'<button data-view="'+v+'"'+(v===view?' class="active"':'')+'>'+n+'</button>').join('')+'</nav><main class="main-panel"></main></div>';
app.querySelectorAll('.side-nav button').forEach(b=>b.addEventListener('click',()=>{view=b.dataset.appView;draw();}));const panel=app.querySelector('.main-panel');
if(view==='modules')setTimeout(()=>{(app.querySelector('.home-rest')||panel).hidden=false;panel.insertAdjacentHTML('beforeend',Array.from({length:30},(_,i)=>'<a class="card" href="/work" style="display:block;height:90px">模組 '+i+'</a>').join(''));},300);}
draw();</script></body></html>`;
let server, browser, base;
before(async () => {
  const site = express();
  site.use(layout);
  site.use('/shared', express.static(require('node:path').join(__dirname, '../shared')));
  site.use('/src', express.static(require('node:path').join(__dirname, '../src')));
  site.get('/api/auth/me', (req, res) => res.json({ success: true, student: { id: 'X1', name: '小明', role: /role=teacher/.test(req.headers.cookie) ? 'teacher' : 'student' } }));
  site.get('/api/classroom/sessions', (_req, res) => res.json({ success: true, whiteboards: [], buzzers: [], aiChat: { open: false, waiting: 3 }, hiddenModules: ['phonics'] }));
  site.get('/api/homework/pending', (_req, res) => res.json({ success: true, pending: [1, 1, 2].map(n => ({ date: '2026-12-01', subject: 'math-a', homework: 'P.' + n })) }));
  site.get('/api/online-homework/mine', (_req, res) => res.json({ success: true, homeworks: ['open', 'submitted'].map(state => ({ state })) }));
  site.get('/api/homework/meta', (_req, res) => res.json({ success: true, canAccess: false }));
  site.get('/homework', (_req, res) => res.type('html').send(PAGE));
  site.get('/pet', (_req, res) => res.type('html').send(`<!doctype html><html><head>
    <meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/life.css"></head>
    <body><div id="app"><div id="toasts"></div><div class="life-root"><div class="life-view"></div>
    <div class="life-hud"><div class="life-clock"><b>12:30</b></div><div class="pet-dock">
    <button class="life-round"><span>+</span><small>商店</small></button></div></div></div></div></body></html>`));
  site.get('/life.css', (_req, res) => res.sendFile(require('node:path').resolve(__dirname, '../pet-app/src/life/life.css')));
  site.get('/start', (_req, res) => res.type('html').send('<!doctype html><html><head></head><body><h1>start</h1><a id="go" href="/work">go</a></body></html>'));
  site.get('/', (_req, res) => res.type('html').send(HOME));
  site.get(['/work', '/other'], (_req, res) => res.type('html').send(PAGE));
  server = site.listen(0, '127.0.0.1');
  await new Promise(done => server.once('listening', done));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

async function work(app = true, before) {
  const context = await browser.newContext({ baseURL: base, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce', userAgent: app ? 'x BuiOApp/1.0.0' : 'Safari' });
  if (before) await context.addInitScript(before);
  const page = await context.newPage();
  page.faults = [];
  page.on('pageerror', error => page.faults.push(error.message));
  page.on('dialog', dialog => { page.faults.push('box ' + dialog.type()); void dialog.accept(); });
  await page.goto('/start'); await page.tap('#go'); await page.waitForURL('**/work'); await page.waitForTimeout(150);
  page.guard = (key, reason) => page.evaluate(([k, r]) => BuiOAppUI.guard(k, r), [key, reason]);
  page.stay = () => page.evaluate(() => document.documentElement.hasAttribute('data-app-stay'));
  page.sheets = () => page.locator('dialog[open]:not(.is-closing)').count();
  page.back = async () => { await page.evaluate(() => history.back()).catch(() => {}); await page.waitForTimeout(250); };
  page.press = async words => { await page.waitForTimeout(400); await page.locator('dialog[open] .app-ask button', { hasText: words }).last().tap(); await page.waitForTimeout(250); };
  return page;
}
const done = async page => { assert.deepEqual(page.faults, []); await page.context().close(); };

test('keys stand for themselves, and the attribute lasts as long as one of them', async () => {
  const page = await work();
  assert.equal(await page.stay(), false);
  await page.guard('quiz', '答案未提交。'); await page.guard('note', '筆記未儲存。');
  await page.guard('quiz', '');
  assert.equal(await page.stay(), true);
  await page.tap('.bui-back');
  assert.match(await page.locator('.app-ask-text').textContent(), /^筆記未儲存。$/);
  await page.press('留下');
  await page.guard('note', null);
  assert.equal(await page.stay(), false);
  await page.waitForTimeout(700);
  assert.ok(!await page.evaluate(() => history.state?.appLayer), 'its step is out of the history');
  await page.tap('.bui-back'); await page.waitForURL('**/start');
  await done(page);
});

test('the arrow, a link and the tab bar ask first; staying keeps everything, leaving goes on', async () => {
  const page = await work();
  await page.guard('quiz', '答案未提交。');
  for (const way of ['.bui-back', '#link']) {
    await page.tap(way); await page.waitForTimeout(100);
    assert.equal(await page.sheets(), 1, way); await page.press('留下');
    assert.match(page.url(), /work$/); assert.equal(await page.stay(), true);
  }
  await page.locator('.app-tab').nth(1).tap(); await page.waitForTimeout(100);
  assert.equal(await page.locator('#now').textContent(), '1'); await page.press('留下');
  assert.equal(await page.locator('#now').textContent(), '1');
  await page.tap('#here'); await page.tap('#saves'); await page.waitForTimeout(100);
  assert.equal(await page.sheets(), 0, 'nothing else on the page asks');
  await page.locator('.app-tab').nth(1).tap(); await page.press('離開'); await page.waitForTimeout(300);
  assert.equal(await page.locator('#now').textContent(), '2');
  await page.waitForTimeout(1600); await page.guard('quiz', '又未提交。');
  await page.tap('.bui-back'); await page.press('離開'); await page.waitForURL('**/start');
  await done(page);
});

test('back by the phone asks, twice in a row as well, and leaves to the page before', async () => {
  const page = await work();
  await page.guard('quiz', '答案未提交。');
  await page.back(); assert.equal(await page.sheets(), 1); assert.match(page.url(), /work$/);
  await page.back(); assert.equal(await page.sheets(), 0, 'back closes the question: stay'); assert.match(page.url(), /work$/);
  await page.back(); await page.press('離開'); await page.waitForURL('**/start');
  await done(page);
});

test('back closes an open sheet or full-screen part first, without a question', async () => {
  const page = await work();
  await page.evaluate(() => { window.shut = 0; BuiOAppUI.back(() => { shut++; }); BuiOAppUI.guard('quiz', '答案未提交。'); });
  await page.back();
  assert.deepEqual([await page.evaluate(() => shut), await page.sheets()], [1, 0]);
  await page.evaluate(() => { BuiOAppUI.back(() => { shut++; }); });
  await page.back();
  assert.deepEqual([await page.evaluate(() => shut), await page.sheets()], [2, 0]);
  await page.evaluate(() => { BuiOAppUI.openSheet('清單'); });
  await page.back();
  assert.equal(await page.sheets(), 0); assert.match(page.url(), /work$/);
  await page.back();
  assert.equal(await page.locator('.app-ask').count(), 1);
  await done(page);
});

test('a sheet with a key of its own asks when the person closes it, not when the page does', async () => {
  const page = await work();
  await page.evaluate(() => { window.sheet = BuiOAppUI.openSheet('表格', { done: '取消', guard: 'form' }); BuiOAppUI.guard('form', '輸入未儲存。'); });
  await page.waitForTimeout(400);
  await page.locator('.app-sheet-close').first().tap(); await page.press('留下');
  assert.equal(await page.sheets(), 1);
  await page.back(); await page.press('離開'); await page.waitForTimeout(200);
  assert.deepEqual([await page.sheets(), await page.stay()], [0, false]);
  await page.evaluate(() => { window.sheet = BuiOAppUI.openSheet('表格', { guard: 'form' }); BuiOAppUI.guard('form', '輸入未儲存。'); sheet.close(); });
  await page.waitForTimeout(200);
  assert.equal(await page.sheets(), 0);
  await done(page);
});

test('nobody is kept in: what the page does by itself is never held up', async () => {
  const page = await work();
  await page.guard('quiz', '答案未提交。');
  await page.evaluate(() => { location.href = '/start'; }); await page.waitForURL('**/start');
  await page.goto('/work'); await page.guard('quiz', '答案未提交。');
  await page.evaluate(() => document.querySelector('.bui-back').click()); await page.waitForURL('**/start');
  // The browser's own question does not come on top of the sheet.
  await page.goto('/work'); await page.evaluate(() => { addEventListener('beforeunload', event => { event.preventDefault(); event.returnValue = ''; }); });
  await page.guard('quiz', '答案未提交。'); await page.tap('.bui-back'); await page.press('離開'); await page.waitForURL('**/start');
  // Loaded anew while it was set: no step is left that asks for nothing, and guarding works again.
  await page.goto('/work'); await page.guard('quiz', '答案未提交。'); await page.waitForTimeout(100); await page.reload(); await page.waitForTimeout(150);
  assert.equal(await page.stay(), false);
  await page.guard('quiz', '答案未提交。'); await page.back();
  assert.equal(await page.sheets(), 1); await page.press('留下');
  // Set and taken away at every letter.
  for (let i = 0; i < 9; i++) await page.guard('quiz', i % 2 ? '答案未提交。' : '');
  await page.waitForTimeout(800);
  assert.equal(await page.stay(), false); assert.match(page.url(), /work$/);
  await done(page);
});

test('a page that sets data-app-stay itself keeps it, and the website knows nothing of this', async () => {
  const page = await work();
  await page.evaluate(() => document.documentElement.setAttribute('data-app-stay', ''));
  await page.guard('quiz', '答案未提交。'); await page.guard('quiz', '');
  assert.equal(await page.stay(), true);
  await done(page);
  const web = await work(false);
  assert.equal(await web.evaluate(() => typeof BuiOAppUI), 'undefined');
  await web.tap('.bui-back'); await web.waitForURL('**/start');
  await done(web);
});

test('no ring stays round the button that opened a sheet; a keyboard still gets one', async () => {
  const page = await work();
  await page.evaluate(() => { const button = document.querySelector('#saves'), style = document.createElement('style'); style.textContent = 'button:focus-visible { outline: 3px solid red; }'; document.head.append(style); button.onclick = () => { window.sheet = BuiOAppUI.openSheet('清單'); }; });
  const ring = () => page.evaluate(() => [document.activeElement.id, getComputedStyle(document.activeElement).outlineStyle]);
  await page.tap('#saves'); await page.waitForTimeout(400); await page.evaluate(() => sheet.close()); await page.waitForTimeout(300);
  assert.deepEqual(await ring(), ['saves', 'none']);
  // Opened and closed with keys.
  await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
  assert.deepEqual(await ring(), ['saves', 'solid']);
  await page.keyboard.press('Enter'); await page.waitForTimeout(400); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  assert.deepEqual(await ring(), ['saves', 'solid']);
  // A mouse is not a keyboard.
  await page.mouse.click(200, 700); await page.locator('#saves').click(); await page.waitForTimeout(400); await page.locator('.app-sheet-close').click(); await page.waitForTimeout(300);
  assert.deepEqual(await ring(), ['saves', 'none']);
  await done(page);
});

const open = (page, words = '清單') => page.evaluate(title => { window.sheet = BuiOAppUI.openSheet(title); }, words);
const layer = page => page.evaluate(() => history.state?.appLayer || 0);
const ways = [['with the Navigation API', undefined], ['without it (iOS before 26.2)', () => { Object.defineProperty(window, 'navigation', { value: undefined }); }]];
for (const [name, before] of ways) test('the phone\'s back closes any open sheet first, one at a time, ' + name, async () => {
  const page = await work(true, before);
  await open(page); await open(page, '上層');
  await page.back(); assert.equal(await page.sheets(), 1); assert.match(page.url(), /work$/);
  await page.back(); assert.equal(await page.sheets(), 0); assert.match(page.url(), /work$/);
  // A question answers itself with no, a list keeps its choice.
  await page.evaluate(() => { window.said = 'open'; void BuiOAppUI.ask({ title: '刪除？' }).then(answer => { said = answer; }); });
  await page.back(); assert.equal(await page.evaluate(() => said), false);
  await page.evaluate(() => { const list = document.createElement('select'); list.innerHTML = '<option>甲<option>乙'; document.body.append(list); BuiOAppUI.pick(list); });
  await page.back(); assert.deepEqual([await page.sheets(), await page.evaluate(() => document.querySelector('select').value)], [0, '甲']);
  await page.back(); await page.waitForURL('**/start');
  await done(page);
});
for (const [name, before] of ways) test('a sheet closed in another way leaves nothing to go back over, ' + name, async () => {
  const page = await work(true, before);
  const close = { button: () => page.locator('dialog[open] .app-sheet-close').last().tap(), shade: () => page.touchscreen.tap(195, 40), escape: () => page.keyboard.press('Escape') };
  for (const [way, act] of Object.entries(close)) {
    await open(page); await page.waitForTimeout(420); await act(); await page.waitForTimeout(250);
    assert.deepEqual([way, await page.sheets(), await layer(page)], [way, 0, 0]);
  }
  await open(page); await open(page); await page.waitForTimeout(420); await page.evaluate(() => sheet.close()); await close.button(); await page.waitForTimeout(700);
  assert.deepEqual([await page.sheets(), await layer(page)], [0, 0], 'two at once');
  // By the page itself, after a row was pressed.
  await open(page); await page.evaluate(() => sheet.close()); await page.waitForTimeout(700);
  await page.back(); await page.waitForURL('**/start');
  await done(page);
});
for (const [name, before] of ways) test('a row of a sheet may open another sheet, a step of the page, or another page, ' + name, async () => {
  const page = await work(true, before);
  await open(page); await page.evaluate(() => { sheet.close(); window.sheet = BuiOAppUI.openSheet('下一張'); }); await page.waitForTimeout(700);
  assert.deepEqual([await page.sheets(), await layer(page)], [1, 1]);
  await page.back(); assert.equal(await page.sheets(), 0);
  await page.evaluate(() => { window.popped = []; addEventListener('popstate', event => popped.push(event.state?.step || 0)); });
  await open(page); await page.evaluate(() => { sheet.close(); history.pushState({ step: 1 }, ''); }); await page.waitForTimeout(700);
  assert.equal(await page.evaluate(() => history.state.step), 1);
  await page.back(); assert.deepEqual(await page.evaluate(() => popped), [0], 'the page hears of its own step, once');
  await open(page); await page.evaluate(() => { sheet.close(); location.href = '/other'; }); await page.waitForURL('**/other'); await page.waitForTimeout(500);
  assert.match(page.url(), /other$/, 'nothing calls it back');
  await page.back(); await page.waitForURL('**/work'); await page.waitForTimeout(700);
  await page.back(); await page.waitForURL('**/start');
  await done(page);
});

test('a part that arms itself again (a running class) keeps its step under its own menu', async () => {
  const page = await work();
  await page.evaluate(() => { window.asked = 0; const arm = () => { window.shut = BuiOAppUI.back(() => { arm(); asked++; BuiOAppUI.openSheet('離開課堂？'); }); }; arm(); });
  for (const n of [1, 2]) { await page.back(); assert.deepEqual([await page.evaluate(() => asked), await page.sheets()], [n, 1]); await page.back(); assert.deepEqual([await page.evaluate(() => asked), await page.sheets()], [n, 0]); }
  await page.evaluate(() => shut()); await page.waitForTimeout(200);
  assert.equal(await layer(page), 0);
  await page.back(); await page.waitForURL('**/start');
  await done(page);
});

test('home comes back on the tab and at the place it was left, by the arrow and by the phone', async () => {
  const page = await work();
  await page.goto('/'); await page.waitForTimeout(500);
  await page.locator('.app-tab').nth(1).tap(); await page.waitForTimeout(500);
  const state = () => page.evaluate(() => [document.documentElement.dataset.homeView, Math.round(scrollY)]);
  for (const [i, top] of [0, 260, 924, 1500, 700].entries()) {
    await page.evaluate(top => scrollTo(0, top), top); await page.waitForTimeout(150);
    // By place on the screen: a tap by name would move the page first.
    await page.touchscreen.tap(195, 300 + i * 40); await page.waitForURL('**/work'); await page.waitForTimeout(200);
    if (i % 2) await page.goBack(); else await page.evaluate(() => { location.href = '/'; });
    await page.waitForURL(base + '/'); await page.waitForTimeout(1200);
    assert.deepEqual(await state(), ['modules', top]);
  }
  await page.locator('.app-tab').nth(0).tap(); await page.waitForTimeout(200);
  assert.equal((await state())[0], 'dashboard');
  await done(page);
});

// ---- the frame on an iPad (shared/app-ui/pad.js)
async function tablet(width = 1180, height = 820) {
  const context = await browser.newContext({ baseURL: base, viewport: { width, height }, hasTouch: true, isMobile: true, reducedMotion: 'reduce', userAgent: 'x BuiOApp/1.0.0' });
  const page = await context.newPage();
  page.faults = [];
  page.on('pageerror', error => page.faults.push(error.message));
  await page.goto('/'); await page.waitForTimeout(500);
  await page.evaluate(() => {
    BuiOAppUI.nav.set({ role: 'teacher', person: { id: 'T1', name: '老師' }, items: [{ id: 'dashboard', title: '首頁', icon: 'home', view: true, group: '' }, { id: 'homework', title: '欠交功課', group: '功課', badge: 3 }, { id: 'settings', title: '設定', icon: 'gear', view: true, group: '' }] });
    BuiOAppUI.nav.at('dashboard');
  });
  page.root = name => page.evaluate(n => document.documentElement.getAttribute(n), name);
  return page;
}

test('an iPad gets the sidebar: it folds and stays folded, and it goes for games and dark screens', async () => {
  const page = await tablet();
  assert.equal(await page.root('data-app-side'), 'full');
  assert.deepEqual(await page.evaluate(() => { const { active, items } = BuiOAppUI.nav.data(); return [active, items[1].path, items[1].badge, JSON.parse(sessionStorage.getItem('buio:app:nav')).items.length]; }), ['dashboard', '/homework', 3, 3]);
  assert.equal(await page.locator('.pad-item[data-id="dashboard"]').getAttribute('aria-current'), 'page');
  await page.tap('.pad-fold');
  assert.equal(await page.root('data-app-side'), 'rail');
  await page.reload(); await page.waitForTimeout(400);
  assert.equal(await page.root('data-app-side'), 'rail');
  for (const name of ['data-app-play', 'data-app-dark']) {
    await page.evaluate(n => document.documentElement.setAttribute(n, ''), name); await page.waitForTimeout(60);
    assert.equal(await page.locator('.pad-side').isVisible(), false, name);
    await page.evaluate(n => document.documentElement.removeAttribute(n), name); await page.waitForTimeout(60);
    assert.equal(await page.locator('.pad-side').isVisible(), true, name);
  }
  await done(page);
});

test('upright the sidebar slides over the page; Escape and the way back close it', async () => {
  const page = await tablet(820, 1180);
  for (const close of [() => page.keyboard.press('Escape'), () => page.evaluate(() => history.back())]) {
    await page.tap('.pad-fold'); await page.waitForTimeout(150);
    assert.equal(await page.root('data-app-side-over'), '');
    await close(); await page.waitForTimeout(300);
    assert.equal(await page.root('data-app-side-over'), null);
    assert.equal(new URL(page.url()).pathname, '/');
  }
  await done(page);
});

test('a list stands beside its detail, is pushed in a narrow window, and is nothing on a phone', async () => {
  const page = await tablet();
  const lay = () => page.evaluate(() => {
    document.querySelector('#box')?.remove();
    document.querySelector('.main-panel').insertAdjacentHTML('beforeend', '<div id="box"><div id="list">list</div><div id="detail">detail</div></div>');
    BuiOAppUI.rows(document.querySelector('#list'), [{ key: 'a', text: '甲', act() {} }], 'a');
    window.pane = BuiOAppUI.split(document.querySelector('#box'), document.querySelector('#list'));
    return window.pane.two;
  });
  assert.equal(await lay(), true);
  assert.deepEqual([await page.locator('#list').isVisible(), await page.locator('#detail').isVisible()], [true, true]);
  await page.setViewportSize({ width: 678, height: 820 }); await page.waitForTimeout(300);
  assert.equal(await lay(), false);
  assert.deepEqual([await page.locator('#list').isVisible(), await page.locator('#detail').isVisible()], [true, false]);
  await page.evaluate(() => window.pane.open()); await page.waitForTimeout(100);
  assert.deepEqual([await page.locator('#list').isVisible(), await page.locator('#detail').isVisible()], [false, true]);
  await page.evaluate(() => history.back()); await page.waitForTimeout(300);
  assert.deepEqual([await page.locator('#list').isVisible(), await page.locator('#detail').isVisible()], [true, false]);
  await page.setViewportSize({ width: 390, height: 820 }); await page.waitForTimeout(300);
  await lay();
  assert.deepEqual([await page.root('data-app-pad'), await page.locator('.pad-side').isVisible(), await page.locator('#detail').isVisible()], [null, false, true]);
  await done(page);
});

test('a menu opens at its button on an iPad, takes the arrow keys, and Escape gives the button back', async () => {
  const page = await tablet();
  await page.evaluate(() => {
    document.querySelector('.main-panel').insertAdjacentHTML('beforeend', '<button id="more" style="position:fixed;top:200px;left:700px;width:44px;height:44px">⋯</button>');
    document.querySelector('#more').onclick = () => BuiOAppUI.menu('更多', [{ text: '甲', act() {} }, { text: '乙', act() {} }]);
  });
  await page.locator('#more').focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  const box = await page.locator('dialog[open]').boundingBox();
  assert.ok(box.y >= 240 && box.y < 270 && box.width < 420 && box.x < 744 && box.x + box.width > 700, JSON.stringify(box));
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => Boolean(document.activeElement.closest('dialog'))), true);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  assert.equal(await page.locator('dialog[open]').count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'more');
  await done(page);
});

test('pet room clears the phone dock, shades the tablet clock and replaces old notices', async () => {
  for (const [width, height] of [[667, 375], [844, 390], [820, 1180]]) {
    const page = await browser.newPage({ baseURL: base, viewport: { width, height }, isMobile: true, hasTouch: true, userAgent: 'x BuiOApp/1.0.0' });
    try {
      await page.goto('/pet');
      await page.evaluate(() => document.documentElement.style.setProperty('--app-bottom', '20px'));
      if (width > height) {
        const room = await page.locator('.life-view').boundingBox(), dock = await page.locator('.pet-dock').boundingBox();
        assert.ok(room.y + room.height <= dock.y, 'overlap: ' + (room.y + room.height - dock.y));
      } else {
        assert.ok(await page.locator('html[data-app-pad] .life-clock').count());
        assert.notEqual(await page.locator('.life-clock').evaluate(node => getComputedStyle(node).backgroundColor), 'rgba(0, 0, 0, 0)');
      }
      await page.locator('#toasts').evaluate(node => { node.innerHTML = '<div>first</div><div>second</div>'; });
      assert.equal(await page.locator('#toasts').textContent(), 'second');
    } finally { await page.close(); }
  }
});

test('tower defense highlights Games only when it has no separate sidebar entry', async () => {
  const page = await tablet(1180, 820);
  const ids = await page.evaluate(() => {
    const { nav } = BuiOAppUI;
    nav.at('tower-defense');
    return [['game'], ['game', 'tower-defense'], ['game']].map(names => {
      nav.set({ role: 'student', items: names.map(id => ({ id, title: id })) });
      return [nav.at(), nav.data().active];
    });
  });
  assert.deepEqual(ids, ['game', 'tower-defense', 'game'].map(id => [id, id]));
  await page.context().close();
});

test('a page opened directly has the whole sidebar, with the present place marked', async () => {
  const listed = async (role, width) => {
    const context = await browser.newContext({ baseURL: base, viewport: { width, height: 820 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce', userAgent: 'x BuiOApp/1.0.0' });
    await context.addCookies([{ name: 'role', value: role, url: base }]);
    const page = await context.newPage();
    await page.goto('/homework');
    await page.waitForSelector('.pad-item[aria-current]');
    assert.equal(await page.locator('.pad-item[aria-current]').getAttribute('data-id'), 'homework');
    await page.waitForSelector('.pad-badge');
    await page.waitForTimeout(300);
    const data = await page.evaluate(() => BuiOAppUI.nav.data());
    await context.close();
    return data;
  };
  const teacher = await listed('teacher', 1180), ids = teacher.items.map(item => item.id);
  assert.equal(teacher.active, 'homework');
  for (const id of ['dashboard', 'students', 'modules', 'whiteboard', 'ai-chat', 'homework', 'report', 'pet', 'settings']) assert.ok(ids.includes(id), id);
  assert.ok(!ids.includes('phonics'), 'closed by the school');
  assert.ok(!ids.includes('pokemon-rpg'), 'not part of the app');
  assert.ok(teacher.items.every(item => item.title && !item.title.startsWith('module_')));
  assert.equal(teacher.items.find(item => item.id === 'ai-chat').badge, 3);
  const own = (await listed('student', 820)).items, pupil = own.map(item => item.id);
  assert.deepEqual(['homework', 'online-homework'].map(id => own.find(item => item.id === id).badge), [2, 1], 'the same work twice counts once');
  assert.ok(pupil.includes('math') && pupil.includes('homework'), 'the page one is on is listed');
  for (const id of ['students', 'whiteboard', 'ai-chat', 'report']) assert.ok(!pupil.includes(id), id);
});

test('the present place stays clear of the end of the sidebar, and no band stands behind a floating button', async () => {
  const page = await tablet(1180, 700);
  await page.evaluate(() => {
    const data = BuiOAppUI.nav.data();
    BuiOAppUI.nav.set({ ...data, items: [...data.items.filter(item => item.id !== 'settings'), ...Array.from({ length: 14 }, (_, i) => ({ id: 'm' + i, title: '模組 ' + i, group: '功課' })), data.items.at(-1)] });
    BuiOAppUI.nav.at('m9');
    document.querySelector('.main-panel').insertAdjacentHTML('beforeend', '<div id="dock" data-app-dock><button>儲存</button></div>');
  });
  const room = () => page.evaluate(() => document.querySelector('.pad-list').getBoundingClientRect().bottom - document.querySelector('.pad-item[aria-current]').getBoundingClientRect().bottom);
  assert.ok(await room() >= 24);
  await page.setViewportSize({ width: 1180, height: 560 }); await page.waitForTimeout(200);
  assert.ok(await room() >= 24, 'also when the list becomes shorter');
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#dock')).backgroundImage), 'none');
  await done(page);
});

test('a detail that was opened or worked in stays when the window changes its width', async () => {
  const page = await tablet(678, 820);
  await page.evaluate(() => {
    document.querySelector('.main-panel').insertAdjacentHTML('beforeend', '<div id="box"><div id="list"></div><div id="detail"><input id="tick" type="checkbox"></div></div>');
    window.lay = (key = 'one') => { BuiOAppUI.rows(document.querySelector('#list'), [{ key: 'a', text: '甲', act: () => window.pane.open() }], 'a'); window.pane = BuiOAppUI.split(document.querySelector('#box'), document.querySelector('#list'), key); };
    BuiOAppUI.each(() => window.lay(window.key));
    window.lay();
  });
  const width = async w => { await page.setViewportSize({ width: w, height: 820 }); await page.waitForTimeout(350); }, detail = () => page.locator('#detail').isVisible();
  assert.equal(await detail(), false);
  await page.evaluate(() => window.pane.open());
  await width(1180); await width(678);
  assert.equal(await detail(), true, 'opened');
  await page.evaluate(() => history.back()); await page.waitForTimeout(300);
  await width(1180); await width(678);
  assert.equal(await detail(), false, 'the person went back to the list');
  await width(1180); await page.locator('#tick').check(); await width(678);
  assert.equal(await detail(), true, 'something is ticked');
  await page.evaluate(() => { window.key = 'two'; window.lay('two'); }); await page.waitForTimeout(200);
  assert.equal(await detail(), false, 'another screen starts with its list');
  await done(page);
});
