'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const access = require('../shared/module-access');
const { APP_EXCLUDED_FEATURES, isApp } = require('../shared/app-client.cjs');

const visitor = agent => ({ method: 'GET', path: '/pokemon-rpg', headers: { 'user-agent': agent }, get: name => name === 'User-Agent' ? agent : undefined });
const app = visitor('Mozilla/5.0 (iPad) AppleWebKit/605.1.15 BuiOApp/0.3.0'), web = visitor('Mozilla/5.0 (iPad) AppleWebKit/605.1.15 Safari/604.1');
const open = req => new Promise(resolve => access.middleware(req, { set() {}, status: () => ({ json: resolve }), redirect: (_code, to) => resolve(to) }, () => resolve('open')));

test('the app leaves out the Pokemon module; the website keeps the Admin page choice', async () => {
  assert.ok(isApp(app) && !isApp(web) && !isApp({}));
  assert.ok(access.hiddenFor(app).includes('pokemon-rpg'));
  assert.deepEqual(access.hiddenFor(web), access.hidden());
  assert.equal(await open(web), access.isHidden('pokemon-rpg') ? '/' : 'open');
  assert.equal(await open(app), '/');
  assert.equal(await open({ ...app, path: '/pet' }), await open({ ...web, path: '/pet' }));
});

test('the coin game is left out of the app only: its routes refuse and the page is told', async () => {
  assert.deepEqual(APP_EXCLUDED_FEATURES, ['coin-pusher']);
  const express = require('express'), { layout } = require('../shared/app-client.cjs'), site = express();
  site.use(layout, (req, _res, done) => { req.session = { studentId: 'T', role: 'teacher' }; done(); });
  site.get('/pet', (_req, res) => res.type('html').send('<!doctype html><html lang="zh-HK"><head></head><body>pet</body></html>'));
  site.use('/api/pet', require('../pet-app/routes/pet'));
  const server = site.listen(0, '127.0.0.1');
  await new Promise(done => server.once('listening', done));
  const ask = (page, agent, method = 'GET') => fetch(`http://127.0.0.1:${server.address().port}${page}`, { method, headers: { Accept: 'text/html', 'User-Agent': agent } });
  try {
    for (const [method, page] of [['GET', '/teacher/coin-pusher/settings'], ['PUT', '/teacher/coin-pusher/settings'], ['POST', '/coin-pusher/play'], ['POST', '/coin-pusher/payout'], ['POST', '/coin-pusher/prizes'], ['POST', '/coin-pusher/prizes/1/claim'], ['POST', '/coin-pusher/prizes/1/redeem'], ['POST', '/COIN-PUSHER/play']]) {
      const answer = await ask('/api/pet' + page, 'x BuiOApp/1.0.0', method);
      assert.equal(answer.status, 403, page); assert.equal((await answer.json()).code, 'NOT_IN_APP', page);
    }
    // The same teacher on the website: the pupil's routes refuse a teacher as before, with their own words.
    assert.notEqual((await (await ask('/api/pet/coin-pusher/play', 'Safari', 'POST')).json()).code, 'NOT_IN_APP');
    assert.match(await (await ask('/pet', 'x BuiOApp/1.0.0')).text(), /<html data-app-without="coin-pusher" lang="zh-HK">/);
    assert.ok(!(await (await ask('/pet', 'Safari')).text()).includes('data-app-without'));
  } finally { server.close(); }
});

test('only the app gets the phone layout, on pages and with the right length', async () => {
  const express = require('express'), compression = require('compression');
  const { layout, sectionOf } = require('../shared/app-client.cjs');
  const site = express();
  site.use(compression(), layout);
  site.get('/homework', (_req, res) => res.sendFile(require('node:path').join(__dirname, '../homework-app/public/index.html')));
  site.get('/plain', (_req, res) => res.type('html').send('<html><head><title>字</title></head><body>好</body></html>'));
  site.get(['/', '/pet'], (_req, res) => res.type('html').send('<html><head></head><body>home</body></html>'));
  site.get('/refused', (_req, res) => res.status(403).send('只限老師使用'));
  site.use('/science-inquiry', express.Router().get('/', (_req, res) => res.type('html').send('<html><head></head><body>mounted</body></html>')));
  site.get('/data', (_req, res) => res.json({ html: '</head>' }));
  site.get('/again', (_req, res) => res.redirect('/plain'));
  const server = site.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const get = async (page, agent, headers = {}) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${page}`, { headers: { Accept: 'text/html', 'User-Agent': agent, ...headers }, redirect: 'manual' });
    return { response, text: await response.text() };
  };
  try {
    const inApp = await get('/homework', 'x BuiOApp/0.3.0', { 'If-None-Match': 'W/"old"' }), onWeb = await get('/homework', 'Safari');
    assert.equal(inApp.response.status, 200);
    assert.match(inApp.text, /app-ui\.js\?v=[0-9a-f]{10}" data-section="homework"/);
    assert.match(inApp.text, /modules\/homework\.js/);
    assert.match(inApp.text, /<\/html>\s*$/);
    assert.equal(inApp.response.headers.get('etag'), null);
    assert.ok(!onWeb.text.includes('app-ui') && onWeb.response.headers.get('etag'));
    const plain = await get('/plain', 'x BuiOApp/0.3.0');
    assert.ok(plain.text.includes('app-ui.css') && plain.text.includes('好'));
    const home = await get('/', 'x BuiOApp/0.3.0'), pet = await get('/pet', 'x BuiOApp/0.3.0');
    assert.match(home.text, /modules\/home\.css/);
    assert.match(home.text, /modules\/home\.js/);
    assert.ok(home.text.includes('@view-transition') && !pet.text.includes('@view-transition'), 'canvas pages do not slide');
    assert.match((await get('/science-inquiry', 'x BuiOApp/0.3.0')).text, /data-section="science-inquiry"/);
    const refused = await get('/refused', 'x BuiOApp/0.3.0'), refusedWeb = await get('/refused', 'Safari');
    assert.equal(refused.response.status, 403);
    assert.match(refused.text, /<!doctype html>[\s\S]*app-ui\.css[\s\S]*只限老師使用[\s\S]*href="\/"/);
    assert.equal(refusedWeb.text, '只限老師使用');
    const lost = await get('/lost', 'x BuiOApp/0.3.0'), lostWeb = await get('/lost', 'Safari');
    assert.equal(lost.response.status, 404);
    assert.ok(lost.text.includes('找不到這個頁面') && !lost.response.headers.get('content-security-policy'));
    assert.ok(lostWeb.text.includes('Cannot GET /lost') && lostWeb.response.headers.get('content-security-policy'));
    assert.equal((await get('/data', 'x BuiOApp/0.3.0')).text, '{"html":"</head>"}');
    assert.equal((await get('/again', 'x BuiOApp/0.3.0')).response.status, 302);
    assert.equal(sectionOf('/constructor'), 'constructor');
    assert.deepEqual(['/', '/dashboard.html', '/report.html', '/pet', '/quiz-mode', '/admin/ai-rules'].map(sectionOf), ['home', 'math', 'report', 'pet', 'quiz-mode', 'ai-chat']);
  } finally { server.close(); }
});

test('the iPad frame goes only to the sections that are ready for it', () => {
  const { withLayout } = require('../shared/app-client.cjs');
  const page = '<!doctype html><html><head></head><body></body></html>';
  for (const section of ['home', 'homework', 'math', 'chinese', 'english', 'online-homework', 'ai-chat']) {
    const html = withLayout(page, section);
    assert.match(html, /app-ui\/pad\.css\?v=/);
    assert.match(html, /app-ui\.js\?v=[^>]* data-pad>/);
    assert.ok(html.indexOf('app-ui/app-ui.js') < html.indexOf('app-ui/pad.js'), 'pad.js needs the core');
  }
  for (const section of ['a-module-not-ready']) assert.doesNotMatch(withLayout(page, section), /pad\.(?:css|js)|data-pad/);
});
