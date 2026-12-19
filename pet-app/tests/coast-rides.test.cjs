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
const { Rides } = require('../server/coast-rides');

const MINUTES = 60000, wait = (socket, event) => once(socket, event, { signal: AbortSignal.timeout(6000) }).then(([value]) => value);

test('a ride has one rider at a time and goes home five minutes after its last use', () => {
  const rides = new Rides(), ming = { id: 1, name: 'Ming' }, ying = { id: 2, name: 'Ying' };
  assert.deepEqual(rides.rows(), [], 'everything starts at home');
  assert.equal(rides.take('rocket', ming, null, 0).ok, false, 'only the known rides can be had');
  assert.equal(rides.take('robot-red', ming, [1, 4, 2, 0], 0).ok, true);
  assert.deepEqual(rides.take('robot-red', ying, null, 0), { ok: false, by: 'Ming' });
  rides.move(ming, [30, 4, 40, 1], 1000);
  assert.deepEqual(rides.row('robot-red'), { id: 'robot-red', rider: 1, name: 'Ming', at: [30, 4, 40, 1] });

  assert.equal(rides.leave(ming, [31, 4, 41, 1], 2000), 'robot-red');
  assert.deepEqual(rides.rest(2000 + 5 * MINUTES - 1), [], 'it waits where it was left');
  assert.deepEqual(rides.row('robot-red').at, [31, 4, 41, 1]);
  assert.equal(rides.take('robot-red', ying, null, 3000).ok, true, 'and anybody may take it from there');
  assert.deepEqual(rides.row('robot-red').at, [31, 4, 41, 1]);
  rides.leave(ying, null, 4000);
  assert.deepEqual(rides.rest(4000 + 5 * MINUTES), [['robot-red', null]]);
  assert.deepEqual(rides.rows(), []);

  rides.take('balloon-town', ming, null, 0);
  rides.move(ming, [10, 50, 10, 0], 4 * MINUTES);
  assert.deepEqual(rides.rest(6 * MINUTES), [], 'a rider who moves keeps it');
  assert.deepEqual(rides.rest(9 * MINUTES), [['balloon-town', ming]], 'one who has not moved for five minutes does not');

  rides.take('robot-blue', ming, null, 0);
  rides.move(ming, [50, 20, 60, 0, 1], 10);
  assert.deepEqual(rides.row('robot-blue').at, [50, 20, 60, 0, 1], 'the class is told that a robot is in the air');
  rides.leave(ming, null, 20);
  assert.equal(rides.row('robot-blue').at, null, 'a robot whose rider vanishes in mid-air goes home instead of hanging there');

  rides.take('car-blue', ming, [5, 4, 5, 0], 0);
  assert.equal(rides.take('car-race', ming, [9, 4, 9, 0], 10).left, 'car-blue', 'one pupil, one ride');
  assert.equal(rides.row('car-blue').rider, null);
});

test('classmates see who rides what; other classes have rides of their own', { timeout: 30000 }, async t => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'buio-rides-'));
  t.after(() => fs.rm(temp, { recursive: true, force: true }));
  process.env.BUIO_JSON_DB_FILE = path.join(temp, 'fixture.json');
  process.env.SUPABASE_DB_URL = '';
  const users = [['A1', 'Ming', '5A'], ['A2', 'Ying', '5A'], ['B1', 'Yan', '5B']].map(([studentid, name, classname]) => ({ studentid, role: 'student', name, classname }));
  await fs.writeFile(process.env.BUIO_JSON_DB_FILE, JSON.stringify({ users }));
  const register = require('../server/coast'), pets = require('../repositories/pet.repo'), store = require('../../db/jsonStore');
  for (const user of users) await pets.ensureStudent(user.studentid);
  const state = store.load();
  for (const user of users) {
    const id = randomUUID();
    state.petInstances.push({ petId: id, studentId: user.studentid, speciesId: 'starpatch-cat', equippedWearables: [] });
    state.petProfiles.find(p => p.studentId === user.studentid).activePetId = id;
  }
  store.save();
  const http = createServer(), io = new Server(http), opened = [];
  io.engine.use((req, _res, next) => {
    const user = users.find(row => row.studentid === req.headers['x-fixture-user']);
    if (user) req.session = { studentId: user.studentid, role: user.role };
    next();
  });
  register(io);
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  t.after(async () => { for (const socket of opened) socket.disconnect(); await io.close(); });
  const join = async id => {
    const socket = connect('http://127.0.0.1:' + http.address().port + '/pet-coast', { forceNew: true, transports: ['websocket'], autoConnect: false, reconnection: false, extraHeaders: { 'x-fixture-user': id } });
    opened.push(socket);
    const first = wait(socket, 'coast:welcome');
    socket.connect();
    await first;
    const placed = wait(socket, 'coast:welcome');
    socket.emit('coast:position', [22, 4, 238]);
    return { socket, welcome: await placed };
  };
  const ask = (socket, id, at) => new Promise(resolve => socket.emit('coast:ride', { id, at }, resolve));

  const ming = (await join('A1')).socket, ying = (await join('A2')).socket, yan = (await join('B1')).socket;
  let told = wait(ying, 'coast:rides');
  assert.equal((await ask(ming, 'balloon-town', [197.5, 13, 45, .5])).ok, true);
  const [taken] = await told;
  assert.equal(taken.name, 'Ming');
  assert.deepEqual(taken.at, [197.5, 13, 45, .5]);
  assert.deepEqual(await ask(ying, 'balloon-town'), { ok: false, by: 'Ming' });
  assert.equal((await ask(yan, 'balloon-town')).ok, true, 'another class has a balloon of its own');

  // Where it is and which way it faces: the first picture after the move that has the balloon off the ground.
  const moved = new Promise(resolve => ying.on('coast:frame', rows => { const row = rows.find(r => r[0] === taken.rider && r[2] === 20); if (row) resolve(row.slice(1)); }));
  await delay(80);
  ming.emit('coast:position', [198, 20, 46, 1.25]);
  assert.deepEqual(await moved, [198, 20, 46, 1.25]);

  // Somebody who comes later is told at once, and a lost connection leaves the ride where it was.
  told = wait(ying, 'coast:rides');
  ming.disconnect();
  assert.deepEqual(await told, [{ id: 'balloon-town', rider: null, name: null, at: [198, 20, 46, 1.25] }]);
  const late = await join('A1');
  assert.deepEqual(late.welcome.rides, [{ id: 'balloon-town', rider: null, name: null, at: [198, 20, 46, 1.25] }]);

  // Numbers out of this world are not a place to leave a ride.
  await delay(160);
  assert.equal((await ask(late.socket, 'balloon-town')).ok, true);
  told = wait(ying, 'coast:rides');
  late.socket.emit('coast:ride-leave', [1e9, 0, 0, 0]);
  assert.deepEqual((await told)[0].at, [198, 20, 46, 1.25]);
});
