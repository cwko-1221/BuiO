'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('node:http');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const { Server } = require('socket.io');
const { io: connect } = require('../../whiteboard-app/client/node_modules/socket.io-client');
const { Race, COUNT_MS, LIMIT_MS, LAST_CALL_MS } = require('../server/coast-race');

const pupil = (id, name) => ({ id, name }), ming = pupil(1, 'Ming'), ying = pupil(2, 'Ying'), yan = pupil(3, 'Yan');
const racer = (race, player, now) => race.view(now).racers.find(r => r.id === player.id);

test('four seats, one pupil each, and only who sits may start', () => {
  const race = new Race();
  assert.deepEqual(race.sit(ming, 2), { ok: true, seat: 2 });
  assert.deepEqual(race.sit(ying, 2), { ok: true, seat: 0 }, 'a taken seat gives way to a free one');
  assert.deepEqual(race.sit(ming, 3), { ok: true, seat: 3 }, 'one may change seats');
  assert.deepEqual(race.view(0).seats, [{ id: 2, name: 'Ying' }, null, null, { id: 1, name: 'Ming' }]);
  race.sit(yan); race.sit(pupil(4, 'D'));
  assert.deepEqual(race.sit(pupil(5, 'E')), { ok: false, why: 'full' });
  assert.equal(race.start(pupil(5, 'E'), 0), false);
  assert.equal(race.leave(yan, 0), true);
  assert.equal(race.start(ming, 1000), true);
  assert.equal(race.start(ying, 1001), false, 'it starts once');
  assert.deepEqual(race.sit(yan), { ok: false, why: 'running' });
  assert.equal(race.view(1500).go, COUNT_MS - 500);
  assert.equal(race.view(1500).racers.length, 3, 'those who sat there when it started');
});

test('checkpoints, centre passes, combos, stars, jumps, places and time bring points', () => {
  const race = new Race(); race.sit(ming, 0); race.sit(ying, 1); race.start(ming, 0);
  assert.equal(race.reach(ming, { checkpoint: 0 }, 1000), null, 'nothing counts before the start');
  assert.equal(race.tick(COUNT_MS), true);
  assert.deepEqual(race.view(COUNT_MS).seats, [null, null, null, null]);
  const t = COUNT_MS;
  assert.deepEqual(race.reach(ming, { checkpoint: 0 }, t + 1500), { points: 100, score: 100, perfect: false, combo: 1 });
  assert.deepEqual(race.reach(ming, { checkpoint: 1, perfect: true }, t + 2500), { points: 160, score: 260, perfect: true, combo: 2 });
  assert.equal(race.reach(ming, { checkpoint: 1 }, t + 3500), null, 'each once');
  assert.equal(race.reach(ming, { checkpoint: 2 }, t + 2600), null, 'nobody is that quick');
  assert.equal(race.reach(ming, { checkpoint: 4 }, t + 4500).combo, 1, 'a missed one breaks the run');
  assert.equal(race.reach(ming, { star: 3 }, t + 4600).points, 20);
  assert.equal(race.reach(ming, { star: 3 }, t + 4700), null);
  assert.equal(race.reach(ming, { air: .8 }, t + 5000).points, 30);
  assert.equal(race.reach(ming, { air: .8 }, t + 5100), null);
  for (const bad of [null, {}, { checkpoint: 99 }, { star: -1 }, { air: NaN }, { finish: 1 }]) assert.equal(race.reach(ming, bad, t + 9000), null);
  assert.equal(race.reach(ming, { finish: true }, t + 2000), null);
  const home = race.reach(ming, { finish: true }, t + 25000);
  assert.deepEqual([home.place, home.points], [1, 300 + 550]);
  assert.equal(race.reach(ming, { star: 5 }, t + 25100), null, 'over is over');
  assert.equal(race.tick(t + 27000), false, 'the other is still on the way');
  assert.equal(race.reach(ying, { finish: true }, t + 30000).place, 2);
  assert.equal(race.tick(t + 33000), true);
  const { phase, racers } = race.view(t + 33000);
  assert.equal(phase, 'idle');
  assert.deepEqual(racers.map(r => [r.name, r.place, r.hits]), [['Ming', 1, 3], ['Ying', 2, 0]], 'the result stands until the next race');
  assert.equal(race.sit(yan).ok, true);
});

test('a race ends though somebody leaves, or never arrives', () => {
  const race = new Race(); race.sit(ming); race.sit(ying); race.start(ying, 0); race.tick(COUNT_MS);
  race.leave(ming, COUNT_MS + 3000);
  assert.equal(racer(race, ming, COUNT_MS + 3000).out, true);
  race.reach(ying, { finish: true }, COUNT_MS + 20000);
  assert.equal(race.tick(COUNT_MS + 22000), true);

  race.sit(ming); race.sit(ying); race.start(ying, 0); race.tick(COUNT_MS);
  race.reach(ying, { finish: true }, COUNT_MS + 20000);
  assert.equal(race.tick(COUNT_MS + 21000 + LAST_CALL_MS), false);
  assert.equal(race.tick(COUNT_MS + 24000 + LAST_CALL_MS), true, 'forty seconds after the first one home');

  race.sit(ming); race.start(ming, 0); race.tick(COUNT_MS);
  race.tick(COUNT_MS + LIMIT_MS + 1);
  assert.equal(race.tick(COUNT_MS + LIMIT_MS + 2000), true, 'or after two minutes');
  race.sit(ming); race.start(ming, 0); race.leave(ming, 100);
  race.tick(COUNT_MS); race.tick(COUNT_MS + 2000);
  assert.equal(race.phase, 'idle', 'all gone before the start');
});

test('a class races together over the wire; another class hears nothing', { timeout: 40000 }, async t => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'buio-race-'));
  t.after(() => fs.rm(temp, { recursive: true, force: true }));
  process.env.BUIO_JSON_DB_FILE = path.join(temp, 'fixture.json');
  process.env.SUPABASE_DB_URL = '';
  const users = [['A1', 'Ming', '5A'], ['A2', 'Ying', '5A'], ['B1', 'Yan', '5B']].map(([studentid, name, classname]) => ({ studentid, role: 'student', name, classname }));
  await fs.writeFile(process.env.BUIO_JSON_DB_FILE, JSON.stringify({ users }));
  const register = require('../server/coast'), pets = require('../repositories/pet.repo'), store = require('../../db/jsonStore');
  for (const user of users) await pets.ensureStudent(user.studentid);
  const state = store.load();
  for (const user of users) {
    const petId = randomUUID();
    state.petInstances.push({ petId, studentId: user.studentid, speciesId: 'starpatch-cat', equippedWearables: [] });
    state.petProfiles.find(p => p.studentId === user.studentid).activePetId = petId;
  }
  store.save();
  const http = createServer(), io = new Server(http);
  io.engine.use((req, _res, next) => { req.session = { studentId: req.headers['x-student'], role: 'student' }; next(); });
  register(io);
  await new Promise(resolve => http.listen(0, '127.0.0.1', resolve));
  const sockets = [];
  t.after(() => { for (const s of sockets) s.disconnect(); io.close(); http.close(); });
  const join = async id => {
    const socket = connect(`http://127.0.0.1:${http.address().port}/pet-coast`, { forceNew: true, transports: ['websocket'], extraHeaders: { 'x-student': id }, auth: { entry: randomUUID(), fresh: true } });
    sockets.push(socket); socket.races = []; socket.on('coast:race', view => socket.races.push(view));
    const [welcome] = await once(socket, 'coast:welcome', { signal: AbortSignal.timeout(8000) });
    socket.welcome = welcome;
    return socket;
  };
  const ask = (socket, event, value) => new Promise(resolve => socket.emit(event, value, resolve)), pause = ms => new Promise(r => setTimeout(r, ms));
  const until = async (check, label) => { for (const end = Date.now() + 8000; Date.now() < end; await pause(20)) if (check()) return; throw Error('Timed out waiting for ' + label); };
  const last = socket => socket.races.at(-1), mings = socket => last(socket)?.racers.find(r => r.name === 'Ming');
  const a = await join('A1'), b = await join('A2'), c = await join('B1');
  assert.equal(a.welcome.race.phase, 'idle');
  assert.equal((await ask(a, 'coast:race', { do: 'sit', seat: 1 })).ok, false, 'on foot there is no racing');
  for (const [s, id] of [[a, 'sled-red'], [b, 'sled-blue']]) { s.emit('coast:position', [450, 71, 108, 0]); assert.equal((await ask(s, 'coast:ride', { id, at: [450, 71, 108, 0] })).ok, true); }
  assert.deepEqual(await ask(a, 'coast:race', { do: 'sit', seat: 1 }), { ok: true, seat: 1 });
  assert.deepEqual(await ask(b, 'coast:race', { do: 'sit', seat: 1 }), { ok: true, seat: 0 });
  assert.equal((await ask(b, 'coast:race', { do: 'start' })).ok, true);
  await until(() => last(a)?.phase === 'run', 'the start');
  assert.equal(last(a).racers.length, 2);
  await pause(400);
  assert.equal((await ask(a, 'coast:race', { do: 'reach', checkpoint: 0, perfect: true })).points, 150);
  await until(() => mings(b).score === 150, 'the others to see the points');
  a.emit('coast:ride-leave', [440, 66, 120, 0]); await until(() => mings(b).out, 'getting off to be giving up');
  b.disconnect(); await until(() => last(a).phase === 'idle', 'the race to end with nobody left');
  assert.deepEqual(c.races, []);
});
