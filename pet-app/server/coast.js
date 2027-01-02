'use strict';

const config = require('../../config');
const access = require('../repositories/access-lock.repo');
const pets = require('../repositories/pet.repo');
const { events } = require('./coast-events');
const { Rides } = require('./coast-rides');
const { Snowmen } = require('./coast-snowmen');
const { Race } = require('./coast-race');

const MAX_CLASS_SIZE = 150;
const FRAME_MS = 100;
const RESYNC_MS = 2000;
const IDLE_TIMEOUT_MS = 45000;

const roomFor = status => {
  const name = status?.className?.trim();
  return name && name !== '\u0000' && name.toLowerCase() !== 'graduated'
    ? JSON.stringify([status.academicYear, name])
    : null;
};

/** Where a pupil is; with a fourth number, which way the robot, car or balloon they ride is facing; with a fifth, how they go: 1 their robot is in the air, 2 on skis, 3 on the chair lift. */
function readPosition(value) {
  if (!Array.isArray(value) || value.length < 3 || value.length > 5 || !value.every(Number.isFinite)) return null;
  const [x, y, z, heading = 0, aloft = 0] = value;
  // The town with the sea round and below it, the Snow Kingdom to the east and the Sky City above (WORLD in realms/realm.ts).
  if (x < -172 || x > 716 || y < -30 || y > 240 || z < -66 || z > 326 || Math.abs(heading) > 7 || ![0, 1, 2, 3].includes(aloft)) return null;
  return value.map(n => Math.round(n * 100) / 100);
}

module.exports = function registerCoast(io) {
  const ns = io.of('/pet-coast');
  const students = new Map(), rooms = new Map(), pendingProfiles = new Map();
  // One account, one coast: the latest entry (a visit to the coast on one device) of each student. Opening the coast
  // again elsewhere replaces it; the replaced device is told and leaves, and its reconnections are refused.
  const entries = new Map();
  /** Built in the Snow Kingdom, by class; they stay when everybody has gone home. */
  const snowmen = new Snowmen();
  let nextPeerId = 0, profileTimer, disposed = false, checking = false, permissionsDirty = false, permissionFailures = 0;

  function scheduleProfiles() {
    if (profileTimer || disposed || !pendingProfiles.size) return;
    profileTimer = setTimeout(async () => {
      const batch = [...pendingProfiles.entries()];
      pendingProfiles.clear();
      try {
        const profiles = await pets.coastProfiles(batch.map(([id]) => id));
        for (const [id, entry] of batch) entry.resolve(profiles.get(id));
      } catch (error) {
        for (const [, entry] of batch) entry.reject(error);
      } finally {
        profileTimer = undefined;
        scheduleProfiles();
      }
    }, 45);
    profileTimer.unref();
  }

  function profileFor(id) {
    const pending = pendingProfiles.get(id);
    if (pending) return pending.promise;
    if (pendingProfiles.size >= MAX_CLASS_SIZE || disposed) return Promise.reject(new Error('Coast is busy'));
    let resolve, reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    pendingProfiles.set(id, { promise, resolve, reject });
    scheduleProfiles();
    return promise;
  }

  function appearance(player) {
    return { id: player.id, name: player.name, speciesId: player.speciesId, position: player.position,
      ...(player.outfit.length ? { outfit: player.outfit } : {}) };
  }

  function welcomePayload(room, player) {
    return {
      id: player.id,
      positioned: Boolean(player.position),
      peers: [...room.players.values()].filter(peer => peer !== player && peer.position).map(appearance),
      rides: room.rides.rows(),
      snowmen: snowmen.rows(room.key),
      race: room.race.view(),
    };
  }

  const tellRides = (room, ids) => { if (ids.length) ns.to(room.key).emit('coast:rides', ids.map(id => room.rides.row(id))); };

  const tellRace = room => ns.to(room.key).emit('coast:race', room.race.view());

  function remove(player) {
    if (students.get(player.studentId) === player) students.delete(player.studentId);
    const { room, socket } = player;
    // Whoever leaves the coast leaves the ride where it stands, for the next pupil.
    const left = room.rides.leave(player), raced = room.race.leave(player);
    room.players.delete(player.id);
    room.changed.delete(player.id);
    if (!room.players.size) rooms.delete(room.key);
    else if (player.position) ns.to(room.key).except(socket.id).emit('coast:leave', player.id);
    if (left && room.players.size) tellRides(room, [left]);
    if (raced && room.players.size) tellRace(room);
  }

  async function checkPermissions() {
    if (!students.size || disposed || checking) return;
    checking = true;
    try {
      do {
        permissionsDirty = false;
        const players = [...students.values()];
        const statuses = await access.studentStatuses(players.map(p => p.studentId));
        if (permissionsDirty) continue;
        for (const player of players) {
          if (students.get(player.studentId) !== player) continue;
          const status = statuses.get(player.studentId);
          if (status?.locked || roomFor(status) !== player.room.key) {
            player.socket.emit('coast:unavailable', status?.locked ? status : null);
            player.socket.disconnect();
          }
        }
        permissionFailures = 0;
      } while (permissionsDirty && !disposed);
    } catch (error) {
      permissionFailures += 1;
      console.warn('[pet-coast] access check failed:', error.message);
      // Tolerate a single transient DB glitch instead of evicting the entire classroom;
      // only disconnect if consecutive checks fail.
      if (permissionFailures >= 2) {
        for (const player of students.values()) {
          player.socket.emit('coast:unavailable');
          player.socket.disconnect();
        }
      }
    } finally {
      checking = false;
    }
  }
  const accessChanged = () => { permissionsDirty = true; void checkPermissions(); };
  access.events.on('changed', accessChanged);
  const classLit = ({ studentId, count, goal }) => {
    const player = students.get(studentId);
    if (player) player.socket.to(player.room.key).emit('coast:lights', { count, goal, by: player.name });
  };
  events.on('lights', classLit);
  const classDeed = ({ studentId, deed, deeds }) => {
    const player = students.get(studentId);
    if (player) player.socket.to(player.room.key).emit('coast:deed', { deed, deeds, by: player.name });
  };
  events.on('deed', classDeed);

  ns.use(async (socket, next) => {
    try {
      const session = socket.request.session;
      const origin = socket.request.headers.origin;
      if (origin && new URL(origin).host !== socket.request.headers.host && !config.cors.origins.includes(origin)) {
        return next(new Error('Forbidden origin'));
      }
      if (!session?.studentId || session.role !== 'student') return next(new Error('Student login required'));
      const studentId = session.studentId;
      const initial = await access.assertAllowed(studentId);
      if (!roomFor(initial)) return next(new Error('No current class'));
      const profile = await profileFor(studentId);
      const latest = await access.assertAllowed(studentId);
      const key = roomFor(latest);
      if (!key || !profile) return next(new Error('Class or pet unavailable'));
      const auth = socket.handshake.auth || {};
      const entry = typeof auth.entry === 'string' && /^[\w-]{8,64}$/.test(auth.entry) ? auth.entry : null;
      socket.data.coast = { studentId, key, name: String(profile.name || '').trim().slice(0, 64), speciesId: profile.speciesId, outfit: profile.outfit ?? [],
        entry, fresh: auth.fresh === true };
      next();
    } catch (error) {
      const rejected = new Error('Classmates unavailable');
      if (error.access) rejected.data = { access: error.access };
      next(rejected);
    }
  });

  ns.on('connection', socket => {
    const { studentId, key, name, speciesId, outfit, entry, fresh } = socket.data.coast;
    const owner = entries.get(studentId);
    // A reconnection from a visit that has since been replaced (or a page from before entries) is turned away; it
    // must not take the account back from the device that opened the coast last.
    if (owner && entry !== owner && !(fresh && entry)) {
      socket.emit(entry ? 'coast:replaced' : 'coast:unavailable');
      socket.disconnect();
      return;
    }
    if (entry) entries.set(studentId, entry);
    const previous = students.get(studentId);
    if (previous) {
      // Another device opened the coast: that one leaves. The same visit reconnecting just drops its stale socket.
      if (previous.entry !== entry) previous.socket.emit('coast:replaced');
      previous.socket.disconnect();
    }
    let room = rooms.get(key);
    if (!room) {
      room = { key, players: new Map(), changed: new Set(), lastFullFrame: 0, rides: new Rides(), race: new Race() };
      rooms.set(key, room);
    }
    if (room.players.size >= MAX_CLASS_SIZE) {
      socket.disconnect();
      return;
    }
    const player = { id: ++nextPeerId, studentId, entry, name, speciesId, outfit, room, socket, position: null,
      seenAt: Date.now(), expiresAt: Date.now() + config.session.maxAge, sampledAt: 0 };
    students.set(studentId, player);
    room.players.set(player.id, player);
    socket.join(key);
    // Immediately send current room roster so the joining student sees classmates at once
    // instead of waiting for their first coast:position to survive permission-check windows.
    socket.emit('coast:welcome', welcomePayload(room, player));
    if (permissionsDirty) void checkPermissions();
    socket.on('disconnect', () => remove(player));
    socket.on('coast:resync', () => {
      player.seenAt = Date.now();
      socket.emit('coast:welcome', welcomePayload(room, player));
    });
    // Get in: refused while somebody else has it. The answer says who, or that it is this pupil's now.
    socket.on('coast:ride', (value, answer) => {
      const reply = typeof answer === 'function' ? answer : () => {};
      const now = Date.now();
      if (now - (player.rodeAt ?? 0) < 150) return reply({ ok: false });
      player.rodeAt = now;
      const result = room.rides.take(String(value?.id ?? ''), player, value?.at ? readPosition(value.at) : null, now);
      reply(result);
      if (result.ok) tellRides(room, [String(value.id), ...(result.left ? [result.left] : [])]);
    });
    socket.on('coast:ride-leave', value => {
      const left = room.rides.leave(player, readPosition(value));
      if (left) tellRides(room, [left]);
      if (left && room.race.leave(player)) tellRace(room);
    });
    // The snowmobile race: take a seat, leave it, start, or say what has been reached. The answer says what came of it.
    socket.on('coast:race', (value, answer) => {
      const reply = typeof answer === 'function' ? answer : () => {};
      const { race } = room;
      if (value?.do === 'leave') { const changed = race.leave(player); reply({ ok: true }); if (changed) tellRace(room); return; }
      if (!room.rides.of(player)?.startsWith('sled-')) return reply({ ok: false, why: 'foot' });
      const result = value?.do === 'sit' ? race.sit(player, value.seat) : value?.do === 'start' ? { ok: race.start(player) }
        : value?.do === 'reach' ? race.reach(player, value) : null;
      reply(result ?? { ok: false });
      if (result && result.ok !== false) tellRace(room);
    });
    // A snowball set down, a hat changed, or given up (stage 0). The answer is the snowman's number.
    socket.on('coast:snowman', (value, answer) => {
      const reply = typeof answer === 'function' ? answer : () => {};
      const now = Date.now();
      if (now - (player.builtAt ?? 0) < 250) return reply({});
      player.builtAt = now;
      const told = snowmen.put(key, player, value, now);
      if (!told) return reply({});
      reply({ id: told.row?.id });
      if (told.row) socket.to(key).emit('coast:snowman', told.row);
      for (const id of told.gone) ns.to(key).emit('coast:snowman', { id, stage: 0 });
    });
    socket.on('coast:position', value => {
      const now = Date.now();
      // Never drop the initial position packet (or packets during a read-only permission check);
      // otherwise the student stays invisible until the next heartbeat.
      if (player.position && now - player.sampledAt < 65) return;
      player.sampledAt = now;
      const position = readPosition(value);
      if (!position) return;
      player.seenAt = now;
      if (!player.position) {
        player.position = position;
        socket.emit('coast:welcome', welcomePayload(room, player));
        socket.to(key).emit('coast:join', appearance(player));
      } else if (position.length !== player.position.length || position.some((n, i) => n !== player.position[i])) {
        player.position = position;
        room.changed.add(player.id);
        if (position.length >= 4) room.rides.move(player, position, now);
      }
    });
  });

  const frames = setInterval(() => {
    const time = Date.now();
    for (const player of students.values()) {
      if (time > player.expiresAt || time - player.seenAt > IDLE_TIMEOUT_MS) player.socket.disconnect();
    }
    if (permissionsDirty || checking) return;
    for (const room of rooms.values()) {
      if (room.players.size < 2) continue;
      const full = time - room.lastFullFrame >= RESYNC_MS;
      if (!full && !room.changed.size) continue;
      const frame = [];
      const players = full ? room.players.values() : Array.from(room.changed, id => room.players.get(id));
      for (const player of players) if (player?.position) frame.push([player.id, ...player.position]);
      if (!frame.length) continue;
      ns.to(room.key).volatile.compress(false).emit('coast:frame', frame);
      if (full) room.lastFullFrame = time;
      room.changed.clear();
    }
  }, FRAME_MS);
  const permissions = setInterval(() => void checkPermissions(), 3000);
  const racing = setInterval(() => { for (const room of rooms.values()) if (room.race.tick()) tellRace(room); }, 50);
  const resting = setInterval(() => {
    for (const room of rooms.values()) {
      const home = room.rides.rest();
      for (const [, rider] of home) if (rider) { rider.socket.emit('coast:ride-end'); if (room.race.leave(rider)) tellRace(room); }
      tellRides(room, home.map(([id]) => id));
    }
  }, 1000);
  frames.unref();
  permissions.unref();
  resting.unref();
  racing.unref();
  io.httpServer?.once('close', () => {
    disposed = true;
    clearTimeout(profileTimer);
    clearInterval(frames);
    clearInterval(permissions);
    clearInterval(resting);
    clearInterval(racing);
    access.events.off('changed', accessChanged);
    events.off('lights', classLit);
    events.off('deed', classDeed);
    for (const entry of pendingProfiles.values()) entry.resolve(undefined);
    pendingProfiles.clear();
  });
};
