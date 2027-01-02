import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium, webkit } from 'playwright';
import { Server } from 'socket.io';
import { encodeDuelFrame } from '../pet-app/lib/brawl/duel-frame-wire.mjs';

const require = createRequire(new URL('../pet-app/package.json', import.meta.url));
const ts = require('typescript');
function browserModule(filename) {
  const file = new URL('../pet-app/src/brawl/' + filename, import.meta.url);
  return ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
  }).outputText.replace(/^import ['"].+\.css['"];\r?\n/m, '');
}

const modules = new Map([
  ['/src/brawl/pvp-client.js', browserModule('pvp-client.ts')],
  ['/src/brawl/app', browserModule('app.ts')],
  ['/src/access-socket', browserModule('../access-socket.ts')],
  ['/src/brawl/rank-display', browserModule('rank-display.ts')],
  ['/lib/brawl/catalog.mjs', 'export const FIGHTERS = [], STAGES = [];'],
  ['/lib/brawl/duel-frame-wire.mjs', readFileSync(new URL('../pet-app/lib/brawl/duel-frame-wire.mjs', import.meta.url), 'utf8')],
]);
const fixture = `<!doctype html><script type="module">
  import { PvPClient } from '/src/brawl/pvp-client.js';
  let hidden = new URLSearchParams(location.search).has('hidden');
  Object.defineProperty(document, 'hidden', { get: () => hidden });
  Object.defineProperty(window, 'sessionStorage', {
    get() { throw new DOMException('Storage is unavailable in this context', 'SecurityError'); },
  });
  window.markHidden = value => { hidden = value; document.dispatchEvent(new Event('visibilitychange')); };
  window.cachePage = type => dispatchEvent(new PageTransitionEvent(type, { persisted: true }));
  window.pvp = new PvPClient({ id: 'fixture-1', language: 'en-US' });
  window.delivered = [];
  for (const name of ['match', 'result']) pvp.addEventListener(name, event => delivered.push(event.detail.match.id + ':' + name));
  await pvp.start();
  window.started = true;
</script>`;

const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (modules.has(path)) {
    res.setHeader('Content-Type', 'text/javascript');
    res.end(modules.get(path));
    return;
  }
  res.setHeader('Content-Type', 'text/html');
  res.end(fixture);
});
const io = new Server(server, { pingInterval: 4000, pingTimeout: 20000 });
const namespace = io.of('/pet-brawl');
const disconnects = [];
let attempts = 0;
let connections = 0;
let unavailable;
let invitation = null;
let session = null;
let heldAck;
let holdPresence = false;
const presences = [];
namespace.use((socket, next) => {
  ++attempts;
  const code = unavailable;
  if (code) next(Object.assign(new Error('Fixture handshake rejected'), { data: { code } }));
  else next();
});
namespace.on('connection', socket => {
  ++connections;
  socket.on('disconnect', reason => disconnects.push(reason));
  socket.on('duel:presence', (request, ack) => {
    presences.push({ id: socket.id, ...request });
    const response = { success: true, peers: [], self: { balance: 100, pets: [] }, invitation, session };
    if (holdPresence) {
      holdPresence = false;
      heldAck = () => ack({ ...response, peers: ['stale'] });
    } else ack(response);
  });
});

async function until(check, label) {
  const end = Date.now() + 6000;
  while (!check()) {
    assert.ok(Date.now() < end, label);
    await wait(20);
  }
}

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
const useChromium = process.env.BUIO_PVP_ENGINE === 'chromium';
let browser;
try {
  browser = await (useChromium ? chromium.launch({ channel: 'chrome' }) : webkit.launch());
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto(base + '/?hidden');
  await page.waitForFunction(() => window.started === true);
  assert.equal(connections, 0, 'an initially hidden tab does not open a socket');

  unavailable = 'DUEL_TEMPORARILY_UNAVAILABLE';
  await page.evaluate(() => markHidden(false));
  await until(() => attempts === 1, 'first handshake reaches the server');
  await page.evaluate(() => markHidden(true));
  await wait(1150);
  assert.equal(attempts, 1, 'hiding a tab cancels the classified startup retry');
  await page.evaluate(() => markHidden(false));
  await until(() => attempts === 2, 'first foreground handshake reaches the server');
  unavailable = undefined;
  await until(() => presences.length === 1, 'foreground retry connects without a user action');
  assert.equal(connections, 1);
  assert.deepEqual(presences.map(({ active, refresh, matchId }) => ({ active, refresh, matchId })), [
    { active: true, refresh: false, matchId: null },
  ], 'presence succeeds when Safari denies sessionStorage and does not reread the profile');
  await until(() => [...namespace.sockets.values()][0]?.conn.transport.name === 'websocket',
    'the healthy initial connection upgrades from HTTP polling');

  holdPresence = true;
  await page.evaluate(() => { void pvp.ping().catch(() => {}); });
  await until(() => heldAck, 'fixture captured the first socket ACK');
  await page.evaluate(() => { cachePage('pagehide'); markHidden(false); });
  await until(() => namespace.sockets.size === 0 && !io.engine.clientsCount, 'pagehide closes the idle namespace and transport');
  // Wait through the deployed 4s + 20s Engine.IO heartbeat window. The idle
  // connection is closed deliberately and never opens again while in cache.
  await wait(24500);
  assert.equal(connections, 1);
  assert.deepEqual(disconnects, ['client namespace disconnect']);
  await page.evaluate(() => { markHidden(true); cachePage('pageshow'); markHidden(false); markHidden(false); });
  await until(() => namespace.sockets.size === 1 && presences.length === 3, 'foreground opens exactly one connection');
  assert.equal(connections, 2);
  assert.notEqual(presences[2].id, presences[1].id);
  heldAck();
  assert.deepEqual(await page.evaluate(() => pvp.peers), [], 'a stale ACK cannot modify the next connection');

  const currentSocket = [...namespace.sockets.values()][0];
  assert.equal(currentSocket.handshake.auth.duelFrameVersion, 1);
  invitation = {
    id: 'invite-fixture', status: 'pending', to: { id: 'fixture-1', name: 'Fixture' },
    from: { id: 'other-fixture', name: 'Other', className: 'A', fighterId: 'fixture' },
    stageId: 'fixture-stage', fee: 0, expiresAt: Date.now() + 60000,
  };
  currentSocket.emit('duel:invitation', invitation);
  await page.locator('.pvp-invite-card').waitFor();
  await page.evaluate(() => markHidden(true));
  await until(() => presences.at(-1).active === false, 'an outstanding invitation reports inactive presence');
  assert.equal(namespace.sockets.size, 1, 'an outstanding invitation keeps the transport until resolved');
  await page.evaluate(() => markHidden(false));
  await until(() => presences.at(-1).active, 'returning to an invitation does not reopen the transport');
  const match = { id: 'match-fixture', status: 'preparing', players: [] };
  session = { match, playerIndex: 0, phase: 'preparing', startAt: 0, state: { tick: 0 } };
  currentSocket.emit('duel:invitation', { ...invitation, status: 'accepted', matchId: match.id });
  invitation = null;
  await page.waitForFunction(() => pvp.invitation?.status === 'accepted');
  await page.evaluate(() => markHidden(true));
  await until(() => presences.at(-1).matchId === match.id && !presences.at(-1).active, 'the accepted invitation supplies the match id before the match event arrives');
  await page.waitForFunction(() => delivered.includes('match-fixture:match'));
  assert.equal(namespace.sockets.size, 1, 'preparation keeps the same transport even in the background');
  const firstFrame = {
    matchId: match.id, frameSeq: 0, phase: 'playing', startAt: 0,
    reconnectUntil: 0, state: { tick: 1, actors: [{ kind: 'player', maxHp: 100 }] },
    events: [{ type: 'hit', damage: 21, '~1': 'future-field' }],
  };
  await page.evaluate(() => pvp.addEventListener('frame', event => { window.testFrame = event.detail; }, { once: true }));
  currentSocket.emit('duel:frame:v1', encodeDuelFrame(firstFrame));
  await page.waitForFunction(() => pvp.session?.state.tick === 1);
  assert.deepEqual(await page.evaluate(() => window.testFrame), firstFrame);
  currentSocket.emit('duel:frame', { ...firstFrame, frameSeq: 1, state: { tick: 2 } });
  await page.waitForFunction(() => pvp.session?.state.tick === 2);
  await page.evaluate(() => markHidden(false));
  await until(() => presences.at(-1).active, 'resumed battle signals active presence');
  assert.equal(connections, 2, 'foreground keeps the same live match connection');
  await page.evaluate(() => markHidden(true));
  await until(() => !presences.at(-1).active, 'hidden battle signals inactive presence');
  session = null;
  currentSocket.emit('duel:result', { match: { ...match, status: 'finished' } });
  await page.waitForFunction(() => delivered.includes('match-fixture:result'));
  await until(() => namespace.sockets.size === 0, 'terminal result releases the now-idle transport');
  await page.evaluate(() => pvp.clearResult());
  assert.deepEqual(pageErrors, []);

  // A permanent denial gets one failed namespace handshake and no retry.
  unavailable = 'AUTH_REQUIRED';
  const priorAttempts = attempts;
  await page.evaluate(() => markHidden(false));
  await until(() => attempts === priorAttempts + 1, 'permanent error reaches the client');
  await wait(1150);
  assert.equal(attempts, priorAttempts + 1);
  assert.equal(connections, 2);
  await page.close();

  // A client script completing after the tab was hidden must not start a connection.
  unavailable = undefined;
  const delayed = await browser.newPage();
  let sdkStarted;
  let release;
  const seen = new Promise(resolve => { sdkStarted = resolve; });
  const held = new Promise(resolve => { release = resolve; });
  await delayed.route('**/socket.io/socket.io.js', async route => {
    sdkStarted();
    await held;
    await route.continue();
  });
  await delayed.goto(base, { waitUntil: 'commit' });
  await seen;
  await delayed.evaluate(() => markHidden(true));
  release();
  await delayed.waitForFunction(() => window.started === true);
  assert.equal(connections, 2);
  await delayed.evaluate(() => markHidden(false));
  await until(() => connections === 3 && namespace.sockets.size === 1, 'foreground starts once after a deferred SDK load');
  await until(() => [...namespace.sockets.values()][0]?.conn.transport.name === 'websocket',
    'healthy polling handshake upgrades to WebSocket');
  await delayed.close();
  await until(() => namespace.sockets.size === 0, 'closing the page releases its socket');

  const stalled = await browser.newPage();
  let pendingWebSocket = false;
  await stalled.routeWebSocket('**/socket.io/**', () => { pendingWebSocket = true; });
  await stalled.goto(base);
  await until(() => pendingWebSocket && namespace.sockets.size === 1 && presences.at(-1)?.id === [...namespace.sockets.keys()][0],
    'Brawl is online even when the WebSocket opens without an Engine.IO reply');
  assert.equal([...namespace.sockets.values()][0].conn.transport.name, 'polling');
  await stalled.evaluate(() => cachePage('pagehide'));
  await until(() => namespace.sockets.size === 0, 'hiding during a stalled upgrade releases the idle Brawl namespace');
  assert.equal(disconnects.at(-1), 'client namespace disconnect');
  await stalled.close();

  console.log(`${useChromium ? 'Chromium' : 'WebKit'}: idle hidden and BFCache close before heartbeat timeout, the active duel and compact frames survive, and first presence succeeds even when the WebSocket upgrade stalls.`);
} finally {
  await browser?.close();
  await io.close();
}
