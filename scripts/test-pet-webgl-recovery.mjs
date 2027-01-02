import { tabsInView } from './lib/tabs-in-view.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { chromium, webkit } from 'playwright';

const useWebKit = process.argv.includes('--webkit');
const engine = useWebKit ? 'webkit' : 'chromium';
const fixture = await mkdtemp(path.join(os.tmpdir(), 'buio-pet-webgl-'));
const database = path.join(fixture, 'db.json');
const screenshotDir = process.env.PET_WEBGL_SCREENSHOTS;
if (screenshotDir) await mkdir(screenshotDir, { recursive: true });
await writeFile(database, JSON.stringify({
  users: [{
    studentid: 'WEBGL', name: '圖像測試', classname: '5A', role: 'student', language: 'zh-HK',
    passwordhash: bcrypt.hashSync('pet-webgl-fixture', 4),
  }],
  petWallets: [{ studentId: 'WEBGL', balance: 20, updatedAt: new Date().toISOString() }],
}));
const socket = createServer().listen(0, '127.0.0.1');
await once(socket, 'listening');
const { port } = socket.address();
await new Promise(resolve => socket.close(resolve));
const baseURL = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['server.js'], {
  windowsHide: true,
  env: { ...process.env, NODE_ENV: 'development', PORT: String(port), BUIO_JSON_DB_FILE: database, MOCK_AUTH: '0', SUPABASE_DB_URL: '' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let logs = '', browser;
server.stdout.on('data', data => { logs += data; });
server.stderr.on('data', data => { logs += data; });

try {
  for (let i = 0; ; i++) {
    if (await fetch(`${baseURL}/health/live`).then(res => res.ok, () => false)) break;
    assert.ok(i < 119 && server.exitCode === null, `Fixture server did not start\n${logs}`);
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  browser = tabsInView(useWebKit ? await webkit.launch() : await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  }));
  const context = await browser.newContext({
    baseURL, viewport: { width: 1024, height: 768 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
  });
  assert.equal((await context.request.post('/api/auth/login', {
    data: { studentId: 'WEBGL', password: 'pet-webgl-fixture' },
  })).status(), 200);
  assert.equal((await context.request.post('/api/pet/starter-egg/hatch', {
    headers: { 'Idempotency-Key': 'webgl-fixture-hatch' }, data: {},
  })).status(), 201);
  await context.request.post('/api/pet/life', { data: { id: 'town-guide-heard', actions: [{ kind: 'begin' }] } }); // the guide's welcome has been heard

  const page = await context.newPage();
  await page.addInitScript(() => {
    window.petWebGLTest = { available: false, requests: [] };
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, options) {
      if (type === 'webgl' || type === 'experimental-webgl') {
        // Phaser's feature probe checks truthiness; its renderer will make a second request.
        if (!options) return {};
        return null;
      }
      if (type === 'webgl2') {
        window.petWebGLTest.requests.push(options?.powerPreference);
        if (!window.petWebGLTest.available || (options && options.powerPreference !== 'low-power')) return null;
      }
      return getContext.call(this, type, options);
    };
  });
  const pageErrors = [];
  let drops = 0, navigations = 0;
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('request', request => { if (request.url().endsWith('/api/pet/coin-pusher/play')) drops++; });
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations++; });
  const capture = state => screenshotDir && page.screenshot({ path: path.join(screenshotDir, `${engine}-${state}.png`) });
  const park = page.locator('[data-tab="park"]');
  const pusher = page.locator('[data-tab="coinPusher"]');
  const coastError = page.locator('.coast3d-status-text').filter({ hasText: '這部裝置暫時無法開啟海岸小鎮的 3D 畫面。' });
  const pusherError = page.locator('.coin-pusher-fallback');
  const dropButton = page.locator('[data-action="coin-pusher-drop"]');
  const exitCoast = page.locator('[data-coast="home"]');
  const exitPusher = page.locator('[data-action="coin-pusher-exit"]');
  const waitForRoom = async (canvas = false) => {
    await page.locator(canvas ? '#life-root canvas' : '.life-sorry').waitFor({ timeout: 45000 });
    await page.locator('.pet-access-overlay').waitFor({ state: 'hidden' });
    assert.equal(await page.locator('.pet-nav').isVisible(), true, 'every other tab stays within reach');
  };

  await page.goto('/pet');
  await waitForRoom();
  assert.ok(await page.evaluate(() => window.petWebGLTest.requests.length >= 2), 'the room must try twice for WebGL 2');
  await capture('room');
  await park.tap();
  await coastError.waitFor();
  await capture('coast-unavailable');
  await page.reload();
  await coastError.waitFor();
  assert.equal(await page.locator('.pet-access-overlay').isVisible(), false);
  assert.equal(await page.locator('#life-root > *').count(), 0, 'restore the coast without first allocating a room renderer');
  await exitCoast.tap();
  await waitForRoom();

  await pusher.tap();
  await pusherError.waitFor();
  assert.match(await pusherError.innerText(), /今次沒有扣幣/);
  await page.evaluate(() => sessionStorage.setItem('pet-coin-pusher-retry', '1'));
  await page.reload();
  await pusherError.waitFor();
  assert.equal(await page.locator('#life-root > *').count(), 0, 'restore the pusher without first allocating a room renderer');
  const currentNavigation = navigations;
  const attempts = await page.evaluate(() => window.petWebGLTest.requests.length);
  await pusherError.getByRole('button', { name: '重試載入' }).tap();
  await page.waitForFunction(count => window.petWebGLTest.requests.length >= count + 2, attempts);
  await pusherError.waitFor();
  assert.equal(navigations, currentNavigation);
  assert.equal(await dropButton.isDisabled(), true);
  assert.equal(drops, 0);
  await capture('pusher-unavailable');

  if (!useWebKit) {
    await page.evaluate(() => { window.petWebGLTest.available = true; });
    await pusherError.getByRole('button', { name: '重試載入' }).tap();
    const board = page.locator('#coin-pusher-root[data-renderer-ready-at][aria-busy="false"]');
    await board.waitFor({ timeout: 30000 });
    const physicsSession = await board.getAttribute('data-physics-session');
    assert.ok(physicsSession);
    await capture('pusher-recovered');
    assert.equal(await board.locator('canvas').evaluate(canvas => {
      const extension = canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
      extension?.loseContext();
      return !!extension;
    }), true);
    const paused = page.locator('.coin-pusher-webgl-overlay');
    await paused.waitFor();
    assert.equal(await dropButton.isDisabled(), true);
    await paused.getByRole('button', { name: '重試載入' }).tap();
    await board.waitFor({ timeout: 30000 });
    assert.equal(await board.getAttribute('data-physics-session'), physicsSession);
    assert.equal(navigations, currentNavigation);
    assert.equal(drops, 0);
    const payment = page.waitForResponse(response => response.url().endsWith('/api/pet/coin-pusher/play'));
    await dropButton.tap();
    const receipt = await payment;
    assert.equal(receipt.status(), 200);
    assert.equal((await receipt.json()).balance, 19);
    assert.equal(drops, 1);
    await exitPusher.tap();
    await park.tap();
    await page.locator('.moonbay[data-ready="true"]').waitFor({ timeout: 90000 });
    await capture('coast-recovered');
    await exitCoast.tap();
  } else {
    await exitPusher.tap();
  }

  await waitForRoom(!useWebKit);
  assert.deepEqual(pageErrors, []);
  console.log(`${engine}: room fallback, continued navigation and 3D failure recovery passed`);
} finally {
  await browser?.close();
  if (server.exitCode === null && server.signalCode === null) {
    const exited = once(server, 'exit');
    server.kill();
    await exited;
  }
  await rm(fixture, { recursive: true, force: true });
}
