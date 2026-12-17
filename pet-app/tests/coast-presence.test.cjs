'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('node:http');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const { Server } = require('socket.io');
const { io: connect } = require('../../whiteboard-app/client/node_modules/socket.io-client');

const wait = (socket, event) => once(socket, event, { signal: AbortSignal.timeout(4500) }).then(([value]) => value);

test('coast shares live positions only with currently enrolled classmates', { timeout: 15000 }, async t => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'buio-coast-'));
  t.after(() => fs.rm(temp, { recursive: true, force: true }));
  process.env.BUIO_JSON_DB_FILE = path.join(temp, 'fixture.json');
  process.env.SUPABASE_DB_URL = '';
  const users = [
    { studentid: 'A001', role: 'student', name: 'Ming', classname: '5A' },
    { studentid: 'A002', role: 'student', name: 'Ying', classname: '5A' },
    { studentid: 'B001', role: 'student', name: 'Yan', classname: '5B' },
    { studentid: 'T001', role: 'teacher', name: 'Teacher', classname: '5A' },
  ];
  await fs.writeFile(process.env.BUIO_JSON_DB_FILE, JSON.stringify({ users }));
  const register = require('../server/coast');
  const pets = require('../repositories/pet.repo');
  const access = require('../repositories/access-lock.repo');
  const years = require('../../math-app/repositories/academic-years.repo');
  const store = require('../../db/jsonStore');
  const species = ['starpatch-cat', 'cloud-ear-dog', 'pudding-pig'];
  for (const user of users.slice(0, 3)) await pets.ensureStudent(user.studentid);
  const state = store.load();
  for (const [i, user] of users.slice(0, 3).entries()) {
    const id = randomUUID();
    state.petInstances.push({ petId: id, studentId: user.studentid, speciesId: species[i],
      // Ying wears one piece on sale and one that has been retired; Yan's is not for sale at all.
      equippedWearables: [[], ['gear-01', 'head-03'], ['head-03']][i] });
    state.petProfiles.find(p => p.studentId === user.studentid).activePetId = id;
  }
  store.save();

  const http = createServer();
  const io = new Server(http);
  io.engine.use((req, _res, next) => {
    const user = users.find(row => row.studentid === req.headers['x-fixture-user']);
    if (user) req.session = { studentId: user.studentid, role: user.role };
    next();
  });
  register(io);
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  const opened = [];
  t.after(async () => {
    for (const socket of opened) socket.disconnect();
    await io.close();
  });
  function socketFor(id) {
    const socket = connect('http://127.0.0.1:' + http.address().port + '/pet-coast', {
      forceNew: true, transports: ['websocket'], autoConnect: false, reconnection: false,
      extraHeaders: { 'x-fixture-user': id },
    });
    opened.push(socket);
    return socket;
  }
  async function join(id) {
    const socket = socketFor(id);
    const connected = wait(socket, 'connect');
    socket.connect();
    await connected;
    const welcome = wait(socket, 'coast:welcome');
    socket.emit('coast:position', [121, 4, 117]);
    return { socket, welcome: await welcome };
  }
  for (const id of ['T001', 'no-session']) {
    const blocked = socketFor(id);
    const rejected = wait(blocked, 'connect_error');
    blocked.connect();
    assert.match((await rejected).message, /Student login required/);
  }

  const { socket: ming, welcome: m } = await join('A001');
  const firstFull = wait(ming, 'coast:frame');
  const mingSeesYing = wait(ming, 'coast:join');
  const { socket: ying, welcome: y } = await join('A002');
  assert.deepEqual(y.peers.map(p => [p.name, p.speciesId]), [['Ming', 'starpatch-cat']]);
  assert.deepEqual(await mingSeesYing, { id: y.id, name: 'Ying', speciesId: 'cloud-ear-dog', position: [121, 4, 117], outfit: ['gear-01'] });
  assert.deepEqual((await firstFull).map(row => row[0]).sort((a, b) => a - b), [m.id, y.id]);

  const { socket: yan, welcome: z } = await join('B001');
  assert.deepEqual(z.peers, []);
  let leaked = false;
  for (const event of ['coast:frame', 'coast:join', 'coast:leave']) yan.on(event, () => { leaked = true; });

  await delay(140);
  ying.emit('coast:position', [9000, 4, 117]);
  await delay(145);
  const frame = wait(ming, 'coast:frame');
  ying.emit('coast:position', [122.234, 4.444, 115.811]);
  assert.deepEqual(await frame, [[y.id, 122.23, 4.44, 115.81]], 'moving frame omits stationary classmates');
  const resync = await wait(ming, 'coast:frame');
  assert.deepEqual(resync, [[m.id, 121, 4, 117], [y.id, 122.23, 4.44, 115.81]]);
  assert.equal(leaked, false);

  const leave = wait(ming, 'coast:leave');
  ying.disconnect();
  assert.equal(await leave, y.id);
  const again = await join('A002');
  assert.notEqual(again.welcome.id, y.id);
  const moved = wait(again.socket, 'disconnect');
  const removed = wait(ming, 'coast:leave');
  await years.updateCurrentEnrollment('A002', 'className', '5B');
  await moved;
  assert.equal(await removed, again.welcome.id);
  const changed = await join('A002');
  assert.deepEqual(changed.welcome.peers.map(p => p.name), ['Yan']);

  const locked = wait(ming, 'coast:unavailable');
  await access.update('T001', { action: 'lock', classes: ['5A'] });
  assert.equal((await locked).locked, true);
  assert.equal(changed.socket.connected, true);

  // One account, one coast: opening it on a second device sends the first away, and the first cannot take it back.
  async function visit(id, entry, fresh) {
    const socket = connect('http://127.0.0.1:' + http.address().port + '/pet-coast', {
      forceNew: true, transports: ['websocket'], autoConnect: false, reconnection: false,
      extraHeaders: { 'x-fixture-user': id }, auth: { entry, fresh },
    });
    opened.push(socket);
    const welcome = wait(socket, 'coast:welcome');
    socket.connect();
    await welcome;
    return socket;
  }
  const ipad = await visit('A002', 'entry-ipad-0001', true);
  const sent = wait(ipad, 'coast:replaced'), dropped = wait(ipad, 'disconnect');
  const laptop = await visit('A002', 'entry-laptop-001', true);
  await sent; await dropped;
  assert.equal(laptop.connected, true, 'the newer device keeps the coast');
  const back = connect('http://127.0.0.1:' + http.address().port + '/pet-coast', {
    forceNew: true, transports: ['websocket'], autoConnect: false, reconnection: false,
    extraHeaders: { 'x-fixture-user': 'A002' }, auth: { entry: 'entry-ipad-0001', fresh: false },
  });
  opened.push(back);
  const refused = wait(back, 'coast:replaced');
  back.connect();
  await refused;
  await delay(60);
  assert.equal(laptop.connected, true, 'a replaced device reconnecting does not take the coast back');
  const stale = wait(laptop, 'disconnect');
  let laptopReplaced = false; laptop.on('coast:replaced', () => { laptopReplaced = true; });
  const again2 = await visit('A002', 'entry-laptop-001', false);
  await stale;
  assert.equal(laptopReplaced, false, 'the same visit reconnecting is not told it was replaced');
  assert.equal(again2.connected, true);
  const old = socketFor('A002');
  const oldTurned = wait(old, 'coast:unavailable');
  old.connect();
  await oldTurned;
  await delay(60);
  assert.equal(again2.connected, true, 'a page from before entries cannot take the coast either');
});
