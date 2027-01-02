import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import cookieSession from 'cookie-session';
import express from 'express';
import { chromium, webkit } from 'playwright';
import { Server } from 'socket.io';

const root = resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const clientRequire = createRequire(resolve(root, 'whiteboard-app/client/package.json'));
const { io: connect } = clientRequire('socket.io-client');
const builtIn = require('../tower-defense-app/lib/defaultQuestions');
for (const [file, stub] of [
  ['../config', { isProd: true }],
  ['../game-app/repositories/questionSets.repo', {
    pgAvailable: () => true,
    listSets: async () => [],
    getSetWithQuestions: async id => ({ ...builtIn, id, createdBy: 'teacher-1' }),
  }],
]) {
  const filename = require.resolve(file);
  require.cache[filename] = { id: filename, filename, loaded: true, exports: stub };
}
const register = require('../tower-defense-app/server/socket');
const { rooms } = require('../tower-defense-app/lib/classrooms');
const app = express();
const session = cookieSession({ name: 'tower-fixture', keys: ['local-fixture-key'] });
const accounts = {
  'teacher-1': { role: 'teacher', studentName: 'Fixture Teacher' },
  'teacher-2': { role: 'teacher', studentName: 'Second Teacher' },
  'student-1': { role: 'student', studentName: 'Signed Student' },
};
let identityCalls = 0;
app.use(session);
app.post('/fixture/login/:id', (req, res) => {
  const account = accounts[req.params.id];
  assert.ok(account);
  req.session = { ...account, studentId: req.params.id };
  res.sendStatus(204);
});
app.get('/api/auth/me', (_req, res) => {
  ++identityCalls;
  res.sendStatus(503);
});
app.use(express.json());
app.use('/api/tower-defense', require('../tower-defense-app/routes/questions'));
const publicDir = resolve(root, 'tower-defense-app/public');
app.get('/tower-defense', (_req, res) => res.sendFile(resolve(publicDir, 'index.html'), { dotfiles: 'allow' }));
app.get('/tower-defense/teacher', (_req, res) => res.sendFile(resolve(publicDir, 'teacher.html'), { dotfiles: 'allow' }));
app.use('/tower-defense', express.static(publicDir));
app.use('/shared', express.static(resolve(root, 'shared')));
app.get('/vendor/phaser/4.2.1/phaser.min.js', (_req, res) => res.sendFile(
  resolve(root, 'node_modules/phaser/dist/phaser.min.js'), { dotfiles: 'allow' },
));

const server = createServer(app);
const io = new Server(server, { pingInterval: 4000, pingTimeout: 20000 });
io.engine.use(session);
register(io, app, { hostGraceMs: 3500 });
const namespace = io.of('/tower-defense');
const drops = new Map([['player:join', 1], ['player:select-map', 1]]);
let joinedWithPolling = false;
let dropOpeningReply = false;
namespace.on('connection', socket => {
  if (socket.request.session?.studentId === 'teacher-1') socket.use((payload, next) => {
    if (dropOpeningReply && payload[0] === 'host:create' && typeof payload.at(-1) === 'function') {
      dropOpeningReply = false;
      payload[payload.length - 1] = () => {};
    }
    next();
  });
  if (socket.request.session?.studentId !== 'student-1') return;
  joinedWithPolling ||= socket.conn.transport.name === 'polling';
  socket.use((payload, next) => {
    const event = payload[0];
    const remaining = drops.get(event) || 0;
    if (remaining && typeof payload.at(-1) === 'function') {
      drops.set(event, remaining - 1);
      payload[payload.length - 1] = () => {};
    }
    next();
  });
});

async function until(check, description, timeout = 7000) {
  const end = performance.now() + timeout;
  while (!check()) {
    assert.ok(performance.now() < end, description);
    await sleep(20);
  }
}

const actors = [];
const emit = (actor, event, ...args) => actor.timeout(1500).emitWithAck(event, ...args);
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
async function signedCookie(account) {
  if (!account) return null;
  const reply = await fetch(base + '/fixture/login/' + account, { method: 'POST' });
  return reply.headers.getSetCookie().map(value => value.split(';', 1)[0]).join('; ');
}
async function actor(account) {
  const cookie = await signedCookie(account);
  const socket = connect(base + '/tower-defense', {
    transports: ['websocket'], reconnection: false, extraHeaders: cookie ? { cookie } : {},
  });
  actors.push(socket);
  await new Promise((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('connect_error', reject);
  });
  return socket;
}
const useChrome = process.env.BUIO_TOWER_ENGINE === 'chromium';
let browser;
try {
  const amTeacher = await actor('teacher-1');
  const otherTeacher = await actor('teacher-2');
  const anonymous = await actor();
  const pageId = randomUUID();
  assert.equal((await emit(anonymous, 'host:create', { pageId })).ok, false);
  assert.equal((await emit(otherTeacher, 'host:create', { pageId, setId: 'other-teacher-bank' })).ok, false);
  const opened = await emit(amTeacher, 'host:create', { pageId, setId: 'own-bank' });
  assert.ok(opened.ok && opened.resumeKey);
  const publicRooms = await (await fetch(base + '/api/tower-defense/sessions', {
    headers: { cookie: await signedCookie('student-1') },
  })).json();
  assert.equal(publicRooms.sessions[0].code, opened.code);
  assert.ok(!JSON.stringify(publicRooms).includes(opened.resumeKey));
  const sameAccount = await actor('teacher-1');
  const request = { code: opened.code, resumeKey: opened.resumeKey, pageId };
  assert.equal((await emit(otherTeacher, 'host:resume', request)).ok, false);
  assert.equal((await emit(sameAccount, 'host:resume', { ...request, resumeKey: null })).ok, false);
  assert.equal((await emit(sameAccount, 'host:resume', { ...request, pageId: randomUUID() })).code, 'HOST_ACTIVE');
  assert.ok((await emit(sameAccount, 'host:resume', request)).ok);
  assert.equal((await emit(amTeacher, 'host:end')).ok, false, 'superseded teacher cannot end the current room');
  amTeacher.disconnect();
  assert.equal(rooms.get(opened.code)?.hostSocket, sameAccount.id);
  assert.ok((await emit(sameAccount, 'host:close')).ok);
  assert.ok(!rooms.has(opened.code));

  const expiring = await actor('teacher-1');
  const expired = await emit(expiring, 'host:create', { pageId });
  expiring.disconnect();
  await until(() => rooms.get(expired.code)?.hostSocket === null, 'the offline room is retained');
  await until(() => !rooms.has(expired.code), 'offline room is removed at the grace deadline');
  assert.equal((await emit(sameAccount, 'host:resume', { ...expired, pageId })).ok, false);

  browser = await (useChrome ? chromium.launch({ channel: 'chrome' }) : webkit.launch());
  const [teacherContext, studentContext] = await Promise.all([
    browser.newContext({ viewport: { width: 1180, height: 800 } }),
    browser.newContext({ viewport: { width: 1024, height: 720 }, hasTouch: true }),
  ]);
  assert.equal((await teacherContext.request.post(base + '/fixture/login/teacher-1')).status(), 204);
  assert.equal((await studentContext.request.post(base + '/fixture/login/student-1')).status(), 204);
  const teacher = await teacherContext.newPage();
  await studentContext.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { configurable: true, get() {
      throw new DOMException('Browser storage unavailable', 'SecurityError');
    } });
  });
  const student = await studentContext.newPage();
  teacher.on('dialog', dialog => dialog.accept());
  let firstHandshakeWasHeld = false;
  await teacher.route('**/socket.io/**', async route => {
    const url = new URL(route.request().url());
    if (!firstHandshakeWasHeld && url.searchParams.get('transport') === 'polling' && !url.searchParams.has('sid')) {
      firstHandshakeWasHeld = true;
      await sleep(9100);
    }
    await route.continue();
  });
  let heldUpgrades = 0;
  await student.routeWebSocket('**/socket.io/**', () => { ++heldUpgrades; });
  let vendorRequests = 0;
  let releaseVendor;
  const heldVendor = new Promise(resolve => { releaseVendor = resolve; });
  await student.route('**/vendor/phaser/**', async route => {
    ++vendorRequests;
    await heldVendor;
    await route.continue();
  });
  const launch = base + '/tower-defense/teacher?hub=1&autocreate=1&setId=' + encodeURIComponent(builtIn.id);
  dropOpeningReply = true;
  await teacher.goto(launch);
  await until(() => firstHandshakeWasHeld, 'the first browser handshake is held in the transport');
  assert.equal(await teacher.locator('#closeClassroomBtn').isDisabled(), true);
  await until(() => rooms.size === 1, 'the Hub opener waits for the 9.1-second first handshake', 15000);
  assert.equal(dropOpeningReply, false);
  const room = [...rooms.values()][0];
  await teacher.reload();
  await teacher.locator('#teacherLobby.active').waitFor();
  await teacher.waitForFunction(code => window.__towerDefenseTeacher?.room?.code === code, room.code);
  assert.equal(rooms.size, 1, 'an opening still awaiting its first ACK survives same-tab reload without a second room');
  assert.equal(room.hostName, 'Fixture Teacher');
  await student.goto(base + '/tower-defense?autojoin=1&room=' + room.code);
  await student.locator('#menuScreen.active').waitFor({ timeout: 12000 });
  assert.equal(drops.get('player:join'), 0);
  assert.equal(room.players.size, 1);
  const pupil = room.players.get('s:student-1');
  assert.equal(pupil.name, 'Signed Student');
  assert.ok(heldUpgrades >= 1 && joinedWithPolling, 'silent WebSocket upgrade still leaves the student on polling');
  assert.equal(vendorRequests, 0, 'no Phaser request is needed to admit a pupil or show the map');
  await student.locator('[data-map="starport"]').click();
  await until(() => vendorRequests === 1, 'selected battlefield starts one request for Phaser', 12000);
  assert.equal(await student.locator('#menuScreen.active').count(), 1);
  assert.equal(pupil.prepared, false);
  assert.equal(await teacher.locator('#startClassroomBtn').isDisabled(), true);
  releaseVendor();
  await until(() => pupil.prepared, 'a lost map acknowledgement gets the same committed field and prepares the player', 20000);
  assert.equal(vendorRequests, 1);
  assert.equal(drops.get('player:select-map'), 0);
  assert.equal(pupil.mapId, 'starport');
  await teacher.locator('#startClassroomBtn').click();
  await teacher.locator('#teacherLive.active').waitFor();
  await student.waitForFunction(() => !!window.__towerDefense.scene && !window.__towerDefense.simulation.state.paused);
  assert.equal(room.phase, 'playing');
  const startTime = room.startedAt;
  const firstHost = room.hostSocket;
  namespace.sockets.get(firstHost).conn.transport.close();
  await until(() => room.hostSocket === null, 'teacher transport is disconnected during play');
  assert.equal(rooms.get(room.code), room);
  assert.equal(room.startedAt, startTime);
  await until(() => room.hostSocket && room.hostSocket !== firstHost, 'the same teacher tab resumes automatically');
  await teacher.waitForFunction(() => !document.getElementById('endClassroomBtn').disabled);
  assert.equal(room.players.get('s:student-1'), pupil);

  const resumedHost = room.hostSocket;
  await teacher.reload();
  await teacher.locator('#teacherLive.active').waitFor();
  await until(() => room.hostSocket && room.hostSocket !== resumedHost, 'same-tab Hub reload resumes the previous room');
  await teacher.waitForFunction(() => !document.getElementById('endClassroomBtn').disabled);
  assert.equal(rooms.size, 1);
  assert.equal(room.startedAt, startTime);

  await student.close();
  const signedPupil = await actor('student-1');
  const recovered = await emit(signedPupil, 'player:join', { code: room.code });
  assert.equal(recovered.phase, 'playing');
  assert.equal(recovered.mapId, 'starport');
  assert.equal((await emit(signedPupil, 'player:select-map', { mapId: 'starport' })).ok, true);
  signedPupil.emit('player:state', { wave: 5, score: 784, status: 'playing', quizCorrect: 3, quizAnswered: 4 });
  await until(() => pupil.score === 784, 'the signed student score reaches the original row');
  const end = new Promise(resolve => signedPupil.once('classroom:ended', resolve));
  await teacher.locator('#endClassroomBtn').click();
  await teacher.locator('#teacherResults.active').waitFor();
  const { results } = await end;
  assert.deepEqual(results.map(({ name, score, quizCorrect, quizAnswered }) => [name, score, quizCorrect, quizAnswered]),
    [['Signed Student', 784, 3, 4]]);
  assert.equal(rooms.size, 0);

  await teacher.goto(base + '/tower-defense/teacher');
  await teacher.locator('.teacher-set').first().click();
  await teacher.locator('#createClassroomBtn').click();
  await teacher.locator('#teacherLobby.active').waitFor();
  await teacher.reload();
  await teacher.locator('#teacherLobby.active').waitFor();
  await teacher.locator('#closeClassroomBtn').click();
  await teacher.locator('#teacherSetup.active .teacher-set').first().click();
  assert.equal(await teacher.locator('#createClassroomBtn').isEnabled(), true);
  assert.equal(rooms.size, 0);
  assert.equal(identityCalls, 0, 'teacher and student join without a separate identity request');
  console.log(`${useChrome ? 'Chromium' : 'WebKit'}: signed takeover and expiry, delayed first handshake, lost create/join/map ACK, same-tab Hub reload, in-play disconnect, silent WebSocket upgrade, admission before Phaser with storage denied, restored setup, and final score passed.`);
} finally {
  for (const socket of actors) socket.disconnect();
  await browser?.close();
  await io.close();
}
