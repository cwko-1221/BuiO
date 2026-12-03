import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, webkit } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const executablePath = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(file => file && existsSync(file));
const browser = process.env.BROWSER === 'webkit' ? await webkit.launch()
  : await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const page = await browser.newPage({ viewport: { width: 1024, height: 768 }, hasTouch: true });
const currentTime = new Date('2026-12-01T02:00:00Z');
await page.clock.install({ time: currentTime });
await page.clock.pauseAt(new Date(currentTime.getTime() + 1000));
await page.addInitScript(() => {
  window.testHidden = false;
  Object.defineProperty(document, 'hidden', { get: () => window.testHidden });
  const fetchNormally = window.fetch.bind(window);
  window.fetch = (input, options) => {
    if (input === '/api/games/rooms' && window.holdRoomBody) {
      window.holdRoomBody = false;
      window.testRoomBodyStarted = true;
      const response = new Response(null, { headers: { 'Content-Type': 'application/json' } });
      // Simulate a transport that returns headers but never acknowledges cancel.
      response.arrayBuffer = () => new Promise(resolve => { window.releaseRoomBody = resolve; });
      return Promise.resolve(response);
    }
    return fetchNormally(input, options);
  };
});

const sessions = {
  climb: [{ code: '111111', hostName: 'Climb', players: 1, phase: 'lobby' }],
  'tower-defense': [{ code: '222222', hostName: 'Tower', players: 1, phase: 'lobby' }],
  quiz: [{ code: '333333', hostName: 'Quiz', players: 2, phase: 'lobby' }],
};
let hits = 0;
const errors = [];
const initial = Promise.withResolvers();
const overdue = Promise.withResolvers();
const retry = Promise.withResolvers();
let partial = false;
let unauthorized = false;
page.on('pageerror', error => errors.push(error.message));
await page.route('http://game-hub.test/**', async route => {
  const { pathname } = new URL(route.request().url());
  if (pathname === '/api/games/rooms') {
    const attempt = ++hits;
    if (attempt === 1) await initial.promise;
    if (attempt === 3) {
      await overdue.promise;
      try { await route.fulfill({ json: { success: true, sessions: { climb: [], 'tower-defense': [], quiz: [] } } }); }
      catch { /* The explicitly superseded request can already be canceled. */ }
      return;
    }
    if (attempt === 4) await retry.promise;
    if (unauthorized) return route.fulfill({ status: 401, json: { success: false } });
    return route.fulfill({ json: { success: true, sessions: partial ? { ...sessions, 'tower-defense': null } : sessions } });
  }
  if (pathname === '/api/diagnostics/network') {
    return route.fulfill({ status: 204 });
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
  await waitFor(() => hits === 1, 'the room list should start with one combined request');
  await page.clock.runFor(4000);
  assert.equal(hits, 1, 'a slow response must never overlap a second poll');
  initial.resolve();
  await waitFor(() => page.locator('[data-room-code]').count().then(count => count === 3), 'initial rooms did not render');
  await page.locator('[data-room-code="111111"]').evaluate(node => { window.firstClimbButton = node; });

  partial = true;
  await page.clock.runFor(3500);
  await waitFor(() => page.locator('#roomRefreshStatus').isVisible(), 'partial refresh failure should display retry status');
  assert.equal(hits, 2);
  assert.equal(await page.locator('[data-room-code]').count(), 3, 'a transient failure must preserve the last room list');
  assert.equal(await page.locator('[data-room-code="111111"]').evaluate(node => window.firstClimbButton === node), true,
    'an unchanged list must keep its existing controls');
  await page.clock.runFor(4000);
  assert.equal(hits, 2, 'transient failures should back off beyond the usual interval');
  await page.clock.runFor(2500);
  await waitFor(() => hits === 3, 'background retry did not start');

  partial = false;
  sessions['tower-defense'] = [{ code: '444444', hostName: 'New tower', players: 3, phase: 'lobby' }];
  await page.locator('#retryRoomsBtn').evaluate(button => button.click());
  await waitFor(() => hits === 4, 'manual retry did not replace the stuck background request');
  assert.equal(await page.locator('#retryRoomsBtn').isDisabled(), true, 'manual retry should acknowledge the tap immediately');
  assert.match(await page.locator('#roomRefreshMessage').textContent(), /正在重新搜尋房間/);
  retry.resolve();
  await waitFor(() => page.locator('[data-room-code="444444"]').isVisible(), 'manual retry did not run immediately');
  overdue.resolve();
  assert.equal(await page.locator('#roomRefreshStatus').isVisible(), false);

  await page.evaluate(() => { window.holdRoomBody = true; });
  await page.clock.runFor(3500);
  await waitFor(() => page.evaluate(() => window.testRoomBodyStarted), 'response body did not start');
  await page.clock.runFor(8100);
  await waitFor(() => page.locator('#roomRefreshStatus').isVisible(), 'the room fetch must time out after headers too');
  assert.equal(await page.locator('[data-room-code="444444"]').isVisible(), true, 'a late old response erased the recovered room');
  assert.equal(await page.locator('#retryRoomsBtn').isEnabled(), true);

  await page.evaluate(() => { window.testHidden = true; document.dispatchEvent(new Event('visibilitychange')); });
  await page.clock.runFor(12000);
  assert.equal(hits, 4, 'a hidden tab should issue no background discovery requests');
  await page.evaluate(() => { window.testHidden = false; document.dispatchEvent(new Event('visibilitychange')); });
  await waitFor(() => hits === 5, 'returning to the lobby should refresh immediately');
  await waitFor(() => page.locator('#roomRefreshStatus').isHidden(), 'focus recovery did not clear the failure');
  await page.evaluate(() => window.releaseRoomBody(new TextEncoder().encode('{"success":true,"sessions":{}}').buffer));

  unauthorized = true;
  await page.clock.runFor(3500);
  await waitFor(() => page.locator('#retryRoomsBtn').textContent().then(text => text === '返回登入'), 'expired sign-in should have a distinct action');
  assert.equal(await page.locator('[data-room-code]').count(), 0, 'an expired sign-in must not show cached rooms');
  assert.doesNotMatch(await page.locator('#unifiedRoomList').textContent(), /目前未有老師/);
  await page.clock.runFor(12000);
  assert.equal(hits, 6, 'expired sign-in must stop polling until the student signs in again');
  assert.deepEqual(errors, []);
  console.log('✓ Game Hub polling: combined request, bounded body, partial failure, superseding manual retry, late-response safety, hidden-tab and sign-in recovery');
} finally {
  initial.resolve();
  overdue.resolve();
  retry.resolve();
  await browser.close();
}
