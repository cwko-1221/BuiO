import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const executablePath = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(file => file && existsSync(file));
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const page = await browser.newPage();
const currentTime = new Date('2026-12-01T02:00:00Z');
await page.clock.install({ time: currentTime });
await page.clock.pauseAt(new Date(currentTime.getTime() + 1000));
await page.addInitScript(() => {
  window.testHidden = false;
  Object.defineProperty(document, 'hidden', { get: () => window.testHidden });
});

const sessions = {
  '/api/game/sessions': [{ code: '111111', hostName: 'Climb', players: 1, phase: 'lobby' }],
  '/api/tower-defense/sessions': [{ code: '222222', hostName: 'Tower', players: 1, phase: 'lobby' }],
  '/api/quiz-mode/sessions': [{ code: '333333', hostName: 'Quiz', players: 2, phase: 'lobby' }],
};
const hits = [];
const errors = [];
let releaseInitialClimb;
const initialClimb = new Promise(resolve => { releaseInitialClimb = resolve; });
let failTower = false;
page.on('pageerror', error => errors.push(error.message));
await page.route('http://game-hub.test/**', async route => {
  const { pathname } = new URL(route.request().url());
  if (Object.hasOwn(sessions, pathname)) {
    const firstClimb = pathname === '/api/game/sessions' && !hits.includes(pathname);
    hits.push(pathname);
    if (firstClimb) await initialClimb;
    if (failTower && pathname === '/api/tower-defense/sessions') {
      return route.fulfill({ status: 503, json: { success: false } });
    }
    return route.fulfill({ json: { success: true, sessions: sessions[pathname] } });
  }
  if (pathname === '/games/preview') {
    return route.fulfill({ path: resolve(root, 'game-hub-app/public/index.html') });
  }
  const source = pathname.replace(/^\/games\//, '/game-hub-app/public/');
  if (source.startsWith('/shared/') || source.startsWith('/game-hub-app/public/')) {
    return route.fulfill({ path: resolve(root, `.${source}`) });
  }
  return route.fulfill({ status: 404 });
});

async function waitFor(check, message) {
  for (let attempts = 0; attempts < 250; attempts++) {
    if (await check()) return;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.fail(message);
}

try {
  await page.goto('http://game-hub.test/games/preview?role=student', { waitUntil: 'domcontentloaded' });
  await waitFor(() => hits.length === 3, 'initial poll did not request all three games');
  await page.clock.runFor(4000);
  assert.equal(hits.length, 3, 'a slow response must never overlap a second poll');
  releaseInitialClimb();
  await waitFor(() => page.locator('[data-room-code]').count().then(count => count === 3), 'initial rooms did not render');
  await page.locator('[data-room-code="111111"]').evaluate(node => { window.firstClimbButton = node; });

  failTower = true;
  await page.clock.runFor(3100);
  await waitFor(() => page.locator('#roomRefreshStatus').isVisible(), 'partial refresh failure should display retry status');
  assert.equal(hits.length, 6);
  assert.equal(await page.locator('[data-room-code]').count(), 3, 'a transient failure must preserve the last room list');
  assert.equal(await page.locator('[data-room-code="111111"]').evaluate(node => window.firstClimbButton === node), true,
    'an unchanged list must keep its existing controls');
  await page.clock.runFor(4000);
  assert.equal(hits.length, 6, 'transient failures should back off beyond the usual interval');

  failTower = false;
  sessions['/api/tower-defense/sessions'] = [{ code: '444444', hostName: 'New tower', players: 3, phase: 'lobby' }];
  await page.locator('#retryRoomsBtn').evaluate(button => button.click());
  await waitFor(() => page.locator('[data-room-code="444444"]').isVisible(), 'manual retry did not run immediately');
  assert.equal(hits.length, 9);
  assert.equal(await page.locator('#roomRefreshStatus').isVisible(), false);

  await page.evaluate(() => { window.testHidden = true; document.dispatchEvent(new Event('visibilitychange')); });
  await page.clock.runFor(12000);
  assert.equal(hits.length, 9, 'a hidden tab should issue no background discovery requests');
  await page.evaluate(() => { window.testHidden = false; document.dispatchEvent(new Event('visibilitychange')); });
  await waitFor(() => hits.length === 12, 'returning to the lobby should refresh immediately');
  assert.deepEqual(errors, []);
  console.log('✓ Game Hub polling: one batch at a time, stable room controls, partial failure recovery and backoff, zero hidden requests, immediate return refresh');
} finally {
  releaseInitialClimb();
  await browser.close();
}
