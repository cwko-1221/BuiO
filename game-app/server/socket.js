'use strict';

// "唔好望落嚟" (Don't Look Down) — live game socket server.
// Runs on its own namespace (/game) so its events never collide with the
// whiteboard module on the default namespace.
//
// Server responsibilities:
//   - rooms keyed by 6-digit join code, hosted by a teacher socket
//   - serving questions (choices shuffled per player) and validating answers,
//     so the correct answer never reaches the client before answering
//   - awarding energy for correct answers (with streak bonus)
//   - relaying player positions to the host board
//   - recording summit finishes and building the final leaderboard

const setsRepo = require('../repositories/questionSets.repo');
const { randomUUID } = require('node:crypto');
const petRepo = require('../../pet-app/repositories/pet.repo');
const demoSet = require('../lib/demoSet');
const crystalSet = require('../../tower-defense-app/lib/defaultQuestions');
const GameQuestionPenalty = require('../../shared/game-question-penalty');
const config = require('../../config');

const DEFAULT_GAME_SETTINGS = Object.freeze({
  maxEnergy: 100,
  energyPerCorrect: 25,
  infiniteEnergy: false,
});
const CHARACTER_IDS = new Set(['blue', 'mint', 'coral', 'violet']);
const ACCESSORY_IDS = new Set(['none', 'cap', 'crown', 'star']);
const POSITION_BROADCAST_MS = 100;
const HOST_REJOIN_MS = 60_000;
const AVATAR_LOOKUP_BUDGET_MS = 650;
const AVATAR_PENDING = Symbol('avatar pending');
const ANIMATIONS = ['idle', 'run', 'jump', 'fall', 'land', 'celebrate'];
function realtimePosition(p) {
  return {
    id: p.key,
    x: Math.round((p.x || 0) * 10) / 10,
    y: Math.round((p.y || 0) * 10) / 10,
    vx: Math.round((p.vx || 0) * 100) / 100,
    vy: Math.round((p.vy || 0) * 100) / 100,
    facing: p.facing || 1, animation: p.animation || 'idle',
    seq: p.stateSeq || 0, f: !!p.finishedAt,
  };
}

function clampInteger(value, min, max, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(Math.round(parsed), min), max);
}

function normaliseSettings(raw = {}) {
  const maxEnergy = clampInteger(raw.maxEnergy, 20, 500, DEFAULT_GAME_SETTINGS.maxEnergy);
  const energyPerCorrect = clampInteger(
    raw.energyPerCorrect,
    1,
    maxEnergy,
    Math.min(DEFAULT_GAME_SETTINGS.energyPerCorrect, maxEnergy),
  );
  return {
    maxEnergy,
    energyPerCorrect,
    infiniteEnergy: raw.infiniteEnergy === true,
  };
}

/**
 * A player's look. The character and trinket are the child's own choice and come from the client;
 * the pet does not. A pet is worked out here from the student's own account, so nobody can climb
 * the mountain wearing somebody else's creature.
 */
function normaliseAvatar(raw = {}, pet = null) {
  const character = CHARACTER_IDS.has(raw.character) ? raw.character : 'blue';
  const accessory = ACCESSORY_IDS.has(raw.accessory) ? raw.accessory : 'none';
  return pet ? { character, accessory, pet } : { character, accessory };
}

/**
 * The student's pet, or nothing.
 *
 * Joining a room must not fail because the pet module is slow or unhappy, and a child who has never
 * opened it has no pet to find — both end the same way, with the climber they picked instead.
 */
async function petLookFor(studentId) {
  if (!studentId) return null;
  try {
    const looks = await petRepo.activePetLooks([studentId]);
    return looks.get(studentId) || null;
  } catch (error) {
    console.warn('[game] could not read pet for', studentId, error.message);
    return null;
  }
}

function initialEnergy(settings) {
  return settings.infiniteEnergy ? settings.maxEnergy : Math.min(40, settings.maxEnergy);
}

function makeCode(existing) {
  for (let i = 0; i < 100; i++) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    if (!existing.has(code)) return code;
  }
  throw new Error('無法產生房間代碼');
}

function shuffled(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

module.exports = function (io, app, { hostRejoinMs = HOST_REJOIN_MS, allowPreview = config.isExplicitDevelopment } = {}) {
  const nsp = io.of('/game');
  const rooms = new Map(); // code -> room
  const hostCreations = new Map();
  const petLookups = new Map();

  function petLookup(studentId) {
    if (!studentId) return Promise.resolve(null);
    const pending = petLookups.get(studentId);
    if (pending) return pending;
    const read = petLookFor(studentId).finally(() => petLookups.delete(studentId));
    petLookups.set(studentId,read);
    return read;
  }

  async function petLookWithBudget(read, onDeadline = null) {
    let timer;
    try {
      return await Promise.race([read,new Promise(resolve => {
        timer = setTimeout(() => resolve(onDeadline),AVATAR_LOOKUP_BUDGET_MS);
      })]);
    } finally { clearTimeout(timer); }
  }

  function buildLeaderboard(room) {
    const players = [...room.players.values()];
    players.sort((a, b) => {
      // Summit finishers first (by finish order), then by best height.
      if (a.finishedAt && b.finishedAt) return a.finishedAt - b.finishedAt;
      if (a.finishedAt) return -1;
      if (b.finishedAt) return 1;
      return (b.bestProgress ?? b.bestHeight) - (a.bestProgress ?? a.bestHeight);
    });
    // Equal climbs share a place, as the pupils see the same figure.
    const climb = p => Math.round((p.bestProgress ?? p.bestHeight) * 1000) / 1000;
    const place = p => p.finishedAt ? players.indexOf(p) + 1 : players.findIndex(q => !q.finishedAt && climb(q) === climb(p)) + 1;
    return players.map(p => ({
      rank: place(p),
      name: p.name,
      studentId: p.studentId,
      bestProgress: Math.round((p.bestProgress ?? p.bestHeight) * 1000) / 1000,
      bestHeight: Math.round((p.bestProgress ?? p.bestHeight) * 1000) / 1000,
      altitude: Math.round((p.altitude || 0) * 10) / 10,
      finished: !!p.finishedAt,
      correct: p.correct,
      wrong: p.wrong,
      connected: p.connected,
    }));
  }

  function roster(room) {
    return [...room.players.values()]
      .filter(p => p.connected)
      .map(p => ({ name: p.name, studentId: p.studentId, avatar: p.avatar }));
  }

  function endGame(room, reason) {
    if (room.phase === 'ended') return;
    room.phase = 'ended';
    clearInterval(room.posTimer);
    clearTimeout(room.endTimer);
    room.result = { reason, leaderboard: buildLeaderboard(room) };
    nsp.to(room.code).emit('game:over', room.result);
  }

  function destroyRoom(room, message) {
    if (rooms.get(room.code) !== room) return;
    clearInterval(room.posTimer);
    clearTimeout(room.endTimer);
    clearTimeout(room.hostTimer);
    rooms.delete(room.code);
    if (room.creationKey) hostCreations.delete(room.creationKey);
    nsp.to(room.code).emit('room:closed', { message });
    nsp.in(room.code).socketsLeave(room.code);
  }

  function hostSnapshot(room) {
    return { ok: true, code: room.code, phase: room.phase, setTitle: room.setTitle,
      questionCount: room.questions.length, durationSec: room.durationSec,
      startedAt: room.startedAt, settings: room.settings, roster: roster(room), result: room.result };
  }

  function bindHost(room, socket) {
    clearTimeout(room.hostTimer);
    room.hostTimer = null;
    room.hostUntil = null;
    room.hostSocket = socket.id;
    socket.data.role = 'host';
    socket.data.code = room.code;
    socket.join(room.code);
  }

  function resumeHostRoom(room, socket) {
    const current = rooms.get(socket.data.code);
    if (socket.data.creating || (room.hostSocket && room.hostSocket !== socket.id)
      || (current !== room && current?.hostSocket === socket.id)) {
      return { ok: false, reason: 'host-active' };
    }
    if (room.hostUntil && Date.now() >= room.hostUntil) {
      destroyRoom(room, '老師未能恢復連線，課堂已關閉。');
      return { ok: false, reason: 'room-unavailable' };
    }
    if (room.hostSocket !== socket.id) {
      bindHost(room, socket);
      startHostPositions(room);
    }
    return hostSnapshot(room);
  }

  function emitRoster(room) {
    if (room.hostSocket) nsp.to(room.hostSocket).emit('lobby:roster', roster(room));
  }

  function ownedPlayer(room, socket) {
    const player = room?.players.get(socket.data.playerKey);
    return player?.socketId === socket.id ? player : null;
  }

  function detachPlayer(room, socket) {
    const player = ownedPlayer(room,socket);
    if (!player) return;
    player.connected = false;
    if (room.phase === 'lobby') room.players.delete(player.key);
    socket.leave(room.code);
    emitRoster(room);
  }

  function startHostPositions(room) {
    clearInterval(room.posTimer);
    if (room.phase !== 'playing' || !room.hostSocket) return;
    // The teacher's board alone reads world positions. Pause this work while the
    // teacher is away, keeping student progress and the round deadline intact.
    room.posTimer = setInterval(() => {
      const hostPositions=[];
      for (const p of room.players.values()) {
        if (!p.connected || !p.stateSeq) continue;
        const h = Math.round((p.bestProgress ?? p.bestHeight) * 1000) / 1000;
        hostPositions.push({ ...realtimePosition(p), name: p.name,
          progress: h, h, altitude: Math.round((p.altitude || 0) * 10) / 10 });
      }
      nsp.to(room.hostSocket).volatile.emit('game:positions',hostPositions);
    }, POSITION_BROADCAST_MS);
    room.posTimer.unref();
  }

  // The signed-in child's own pet, for the lobby to show them who they will be climbing as before
  // they join a room. The climb itself does not use this — it reads the pet on join, server-side,
  // so what a child sees here can never be what another child is made to wear.
  app.get('/api/game/my-pet', async (req, res) => {
    const studentId = req.session?.studentId;
    if (!studentId) return res.status(401).json({ success: false });
    const pet = await petLookWithBudget(petLookup(studentId));
    return res.json({ success: true, pet });
  });

  function listSessions() {
    const sessions = [];
    for (const room of rooms.values()) {
      sessions.push({
        code: room.code,
        hostName: room.hostName,
        phase: room.phase,
        players: room.players.size,
        setTitle: room.setTitle,
        settings: room.settings,
      });
    }
    return sessions;
  }

  // Active game sessions (for portal / debugging)
  app.get('/api/game/sessions', (_req, res) => {
    res.json({ success: true, sessions: listSessions() });
  });

  nsp.on('connection', (socket) => {
    const session = socket.request.session;
    const account = session?.studentId;
    const teacher = session?.role === 'teacher' && account ? account : null;
    const preview = allowPreview && !account;

    // ---------------- Teacher: host a game ----------------
    socket.on('host:create', async (payload, ack) => {
      if (!teacher && !preview || socket.data.role === 'player') {
        return ack?.({ ok: false, message: '只有老師可以建立課堂。' });
      }
      const current = rooms.get(socket.data.code);
      if (current?.hostSocket === socket.id) return ack?.(hostSnapshot(current));
      const createId = payload?.createId;
      const creationKey = teacher && typeof createId === 'string' && /^[a-f0-9]{32}$/i.test(createId)
        ? teacher + ':' + createId : null;
      const existing = creationKey && hostCreations.get(creationKey);
      if (existing?.room) return ack?.(resumeHostRoom(existing.room,socket));
      if (existing || socket.data.creating) return ack?.({ ok: false, reason: 'create-pending' });
      const creation = { room: null };
      if (creationKey) hostCreations.set(creationKey,creation);
      socket.data.creating = true;
      try {
        const { setId, durationSec, hostName, settings } = payload || {};
        let set;
        if (!setId || setId === demoSet.id) {
          set = demoSet;
        } else if (setId === crystalSet.id) {
          set = crystalSet;
        } else {
          set = await setsRepo.getSetWithQuestions(setId);
          if (!set || !set.questions.length || teacher && set.createdBy !== teacher) {
            return ack?.({ ok: false, message: '題庫不存在或沒有題目。' });
          }
        }
        if (!socket.connected || socket.data.role === 'player') return;
        const bound = rooms.get(socket.data.code);
        if (bound?.hostSocket === socket.id) return ack?.(hostSnapshot(bound));
        const code = makeCode(rooms);
        const duration = Math.min(Math.max(Number(durationSec) || 480, 120), 1800);
        const gameSettings = normaliseSettings(settings);
        const room = {
          code,
          creationKey,
          hostAccount: teacher,
          hostName: String(session?.studentName || hostName || '老師').slice(0, 30),
          phase: 'lobby',                       // lobby -> playing -> ended
          seed: Math.floor(Math.random() * 2 ** 31),
          durationSec: duration,
          startedAt: null,
          endTimer: null,
          posTimer: null,
          setTitle: set.title,
          questions: set.questions,
          settings: gameSettings,
          players: new Map(),                   // playerKey -> player state
          crumbles: new Map(),                  // object id -> next allowed trigger time
        };
        rooms.set(code, room);
        bindHost(room, socket);
        creation.room = room;
        ack?.(hostSnapshot(room));
      } catch (e) {
        console.error('[game] host:create', e);
        ack?.({ ok: false, message: e.message || '建立房間失敗' });
      } finally {
        socket.data.creating = false;
        if (creationKey && !creation.room) hostCreations.delete(creationKey);
      }
    });

    socket.on('host:resume', (payload, ack) => {
      const room = rooms.get(String(payload?.code || '').trim());
      if (!teacher || room?.hostAccount !== teacher || socket.data.role === 'player') {
        return ack?.({ ok: false, reason: 'room-unavailable' });
      }
      ack?.(resumeHostRoom(room,socket));
    });

    socket.on('host:start', (ack) => {
      const room = rooms.get(socket.data.code);
      if (!room || room.hostSocket !== socket.id || room.phase !== 'lobby') return ack?.({ ok: false });
      if (room.players.size === 0) return ack?.({ ok: false, message: '未有學生加入。' });
      room.phase = 'playing';
      room.startedAt = Date.now();
      nsp.to(room.code).emit('game:start', {
        seed: room.seed,
        durationSec: room.durationSec,
        startedAt: room.startedAt,
        settings: room.settings,
      });
      startHostPositions(room);
      room.endTimer = setTimeout(() => endGame(room, 'time'), room.durationSec * 1000);
      room.endTimer.unref();
      ack?.({ ok: true });
    });

    socket.on('host:end', (ack) => {
      const room = rooms.get(socket.data.code);
      if (!room || room.hostSocket !== socket.id) return ack?.({ ok: false });
      endGame(room, 'host');
      ack?.({ ok: true, result: room.result });
    });

    socket.on('host:close', (ack) => {
      const room = rooms.get(socket.data.code);
      if (!room || room.hostSocket !== socket.id) return ack?.({ ok: false });
      destroyRoom(room, '老師已關閉房間');
      ack?.({ ok: true });
    });

    // ---------------- Student: join & play ----------------
    socket.on('player:join', async (payload, ack) => {
      const { code, name, studentId: previewId, avatar } = payload || {};
      if (socket.data.role === 'host' || !preview && (session?.role !== 'student' || !account)) {
        return ack?.({ ok: false, message: '請先以學生身份登入。' });
      }
      const studentId = account || (typeof previewId === 'string' ? previewId.slice(0,80) : null);
      const room = rooms.get(String(code || '').trim());
      if (!room) return ack?.({ ok: false, message: '搵唔到呢個房間，請檢查代碼。' });
      if (room.phase === 'ended') return ack?.({ ok: false, message: '遊戲已經結束。' });

      const cleanName = String(session?.studentName || name || '').trim().slice(0, 20) || '玩家';
      // Key players by studentId when available so a page refresh reconnects
      // to the same in-game progress instead of duplicating the player.
      const key = studentId ? `s:${studentId}` : `a:${socket.id}`;
      let player = room.players.get(key);
      const attempt = Symbol();
      socket.data.joinAttempt = attempt;
      const petRead = player?.socketId === socket.id ? null : petLookup(studentId);
      const lookedUpPet = petRead ? await petLookWithBudget(petRead,AVATAR_PENDING) : player?.avatar?.pet;
      if (!socket.connected || socket.data.role === 'host' || rooms.get(room.code) !== room || room.phase === 'ended') {
        return ack?.({ ok: false, message: '房間已關閉。' });
      }
      if (socket.data.joinAttempt !== attempt) return ack?.({ ok: false });
      // A concurrent retry may have completed while looking up the pet.
      player = room.players.get(key);
      const pet = lookedUpPet === AVATAR_PENDING ? player?.avatar?.pet : lookedUpPet;
      const previousRoom = rooms.get(socket.data.code);
      if (previousRoom && previousRoom !== room) detachPlayer(previousRoom,socket);
      const isNewPlayer = !player;
      if (!player) {
        player = {
          key,
          name: cleanName,
          studentId: studentId || null,
          x: 0, y: 0,
          bestHeight: 0,
          bestProgress: 0,
          altitude: 0,
          vx: 0,
          vy: 0,
          facing: 1,
          animation: 'idle',
          checkpoint: null,
          energy: initialEnergy(room.settings),
          correct: 0,
          wrong: 0,
          streak: 0,
          questionPenalty: new GameQuestionPenalty(),
          finishedAt: null,
          pendingQuestion: null,
          avatar: normaliseAvatar(avatar, pet),
          connected: true,
          socketId: socket.id,
          stateAt: Date.now(),
          stateSeq: 0,
        };
        room.players.set(key, player);
      } else {
        if (player.socketId !== socket.id) nsp.sockets.get(player.socketId)?.leave(room.code);
        player.connected = true;
        player.socketId = socket.id;
        player.name = cleanName;
        player.avatar = normaliseAvatar(avatar || player.avatar, pet);
      }

      socket.data.role = 'player';
      socket.data.code = room.code;
      socket.data.playerKey = key;
      socket.join(room.code);

      emitRoster(room);
      ack?.({
        ok: true,
        playerKey: key,
        playerName: player.name,
        phase: room.phase,
        hostName: room.hostName,
        setTitle: room.setTitle,
        seed: room.seed,
        durationSec: room.durationSec,
        startedAt: room.startedAt,
        settings: room.settings,
        avatar: player.avatar,
        // Only a genuine reconnect resumes saved coordinates. A student who
        // joins an already-running room must let the client use course.start.
        resume: room.phase === 'playing' && !isNewPlayer
          ? {
              x: player.x, y: player.y, energy: player.energy,
              stateSeq: player.stateSeq,
              bestProgress: player.bestProgress ?? player.bestHeight,
              bestHeight: player.bestProgress ?? player.bestHeight,
              altitude: player.altitude || 0,
              checkpoint: player.checkpoint,
              answerPenalty: player.questionPenalty.snapshot(),
              finished: !!player.finishedAt
            }
          : null,
      });
      if (lookedUpPet === AVATAR_PENDING && petRead) {
        void petRead.then(look => {
          if (rooms.get(room.code) !== room || room.phase !== 'lobby' || ownedPlayer(room,socket) !== player) return;
          player.avatar = normaliseAvatar(player.avatar,look);
          socket.emit('player:appearance',player.avatar);
          emitRoster(room);
        });
      }
    });

    socket.on('player:avatar', (avatar, ack) => {
      const room = rooms.get(socket.data.code);
      const player = ownedPlayer(room,socket);
      if (!room || !player || room.phase === 'ended') return ack?.({ ok: false });
      // The picker only offers the climber and the trinket. Whatever pet was found at join is kept,
      // since it is not the client's to change.
      player.avatar = normaliseAvatar(avatar, player.avatar?.pet || null);
      emitRoster(room);
      ack?.({ ok: true, avatar: player.avatar });
    });

    // A retried request gets the same question and order. Keep the callback-only
    // protocol for older open pages; new pages supply a request ID.
    socket.on('player:question', (body, ack) => {
      if (typeof body === 'function') { ack = body; body = {}; }
      const room = rooms.get(socket.data.code);
      const player = ownedPlayer(room,socket);
      if (!room || !player || room.phase !== 'playing') return ack?.({ ok: false });
      const penalty = player.questionPenalty.snapshot();
      if (penalty.cooldownMs) return ack?.({ ok: false, reason: 'answer-cooldown', ...penalty });
      const requestId = typeof body?.requestId === 'string' ? body.requestId.slice(0, 80) : null;
      if (!requestId || player.pendingQuestion?.requestId !== requestId) {
        const q = room.questions[Math.floor(Math.random() * room.questions.length)];
        player.pendingQuestion = { qRef: q, order: shuffled(q.choices.map((_, i) => i)), requestId, id: randomUUID() };
      }
      const { qRef: q, order, id } = player.pendingQuestion;
      ack?.({
        ok: true,
        questionId: id,
        question: q.question,
        image: q.image || null,
        choices: order.map(i => q.choices[i]),
      });
    });

    socket.on('player:answer', ({ choice, questionId } = {}, ack) => {
      const room = rooms.get(socket.data.code);
      const player = ownedPlayer(room,socket);
      if (!room || !player || room.phase !== 'playing') return ack?.({ ok: false });
      const previous = questionId && player.answerReceipts?.get(questionId);
      if (previous) return ack?.(previous.choice === Number(choice)
        ? { ...previous.result, energy: player.energy, ...player.questionPenalty.snapshot() }
        : { ok: false, reason: 'question-answered' });
      const penalty = player.questionPenalty.snapshot();
      if (penalty.cooldownMs) return ack?.({ ok: false, reason: 'answer-cooldown', ...penalty });
      const pending = player.pendingQuestion;
      if (!pending || (questionId && questionId !== pending.id)) return ack?.({ ok: false });
      const selected = Number(choice);
      if (!Number.isInteger(selected) || selected < 0 || selected >= pending.order.length) return ack?.({ ok: false });
      player.pendingQuestion = null;

      const picked = pending.order[selected];
      const correct = picked === pending.qRef.correctIndex;
      let gain = 0;
      if (correct) {
        player.correct++;
        player.streak++;
        gain = room.settings.infiniteEnergy ? 0 : room.settings.energyPerCorrect;
        player.energy = room.settings.infiniteEnergy
          ? room.settings.maxEnergy
          : Math.min(player.energy + gain, room.settings.maxEnergy);
      } else {
        player.wrong++;
        player.streak = 0;
      }
      const result = {
        ok: true,
        questionId: pending.id,
        correct,
        gain,
        energy: player.energy,
        streak: player.streak,
        maxEnergy: room.settings.maxEnergy,
        infiniteEnergy: room.settings.infiniteEnergy,
        correctChoice: pending.order.indexOf(pending.qRef.correctIndex),
        ...player.questionPenalty.recordAnswer(correct),
      };
      player.answerReceipts ||= new Map();
      player.answerReceipts.set(pending.id, { choice: selected, result });
      if (player.answerReceipts.size > 32) player.answerReceipts.delete(player.answerReceipts.keys().next().value);
      ack?.(result);
    });

    // Client physics is authoritative for position (fine for a classroom);
    // the server just clamps energy to what it has granted and tracks the
    // best height for the leaderboard.
    socket.on('player:state', ({ x, y, velocityX, velocityY, energy, progress, altitude, animation, facing, height, checkpoint }) => {
      const room = rooms.get(socket.data.code);
      const player = ownedPlayer(room,socket);
      if (!room || !player || room.phase !== 'playing') return;
      player.x = Number(x) || 0;
      player.y = Number(y) || 0;
      player.vx = Number(velocityX) || 0;
      player.vy = Number(velocityY) || 0;
      player.facing = Number(facing) < 0 ? -1 : 1;
      player.animation = ANIMATIONS.includes(animation) ? animation : 'idle';
      player.altitude = Math.max(0, Number(altitude) || 0);
      player.stateAt = Date.now();
      player.stateSeq=(player.stateSeq||0)+1;
      if (checkpoint && typeof checkpoint === 'object') player.checkpoint = checkpoint;
      const h = Math.min(Math.max(Number(progress ?? height) || 0, 0), 1);
      if (h > player.bestProgress) player.bestProgress = h;
      if (h > player.bestHeight) player.bestHeight = h;
      const e = Number(energy);
      if (room.settings.infiniteEnergy) {
        player.energy = room.settings.maxEnergy;
      } else if (Number.isFinite(e)) {
        player.energy = Math.min(Math.max(e, 0), room.settings.maxEnergy);
      }
    });

    // Crumbling supports are shared room state: when one player steps on one,
    // every client sees the same fall/disappear/restore cycle. The fixed map
    // uses stable `fixed-###` ids, and the cooldown rejects duplicate contact
    // events from the same landing.
    socket.on('game:crumble', ({ id } = {}) => {
      const room = rooms.get(socket.data.code);
      if (!room || room.phase !== 'playing' || !ownedPlayer(room,socket)) return;
      const objectId = String(id || '');
      if (!/^fixed-\d{3}$/.test(objectId)) return;
      const now = Date.now();
      if ((room.crumbles.get(objectId) || 0) > now) return;
      room.crumbles.set(objectId, now + 4790);
      nsp.to(room.code).emit('game:crumble', { id: objectId });
      setTimeout(() => {
        if ((room.crumbles.get(objectId) || 0) <= Date.now()) room.crumbles.delete(objectId);
      }, 4900);
    });

    socket.on('player:summit', (ack) => {
      const room = rooms.get(socket.data.code);
      const player = ownedPlayer(room,socket);
      if (!room || !player || room.phase !== 'playing') return ack?.({ ok: false });
      if (player.finishedAt) {
        const finished=[...room.players.values()].filter(p=>p.finishedAt).sort((a,b)=>a.finishedAt-b.finishedAt);
        return ack?.({ok:true,place:finished.indexOf(player)+1,leaderboard:buildLeaderboard(room)});
      }
      player.finishedAt = Date.now();
      player.bestHeight = 1;
      player.bestProgress = 1;
      const place = [...room.players.values()].filter(p => p.finishedAt).length;
      nsp.to(room.code).emit('game:summit', { name: player.name, place });
      // Finishing is individual. The room remains playable until the teacher
      // ends it or the timer expires, even if all connected students finish.
      ack?.({ok:true,place,leaderboard:buildLeaderboard(room)});
    });

    // ---------------- Disconnects ----------------
    socket.on('disconnect', () => {
      const room = rooms.get(socket.data.code);
      if (!room) return;

      if (socket.data.role === 'host' && room.hostSocket === socket.id) {
        if (!room.hostAccount) {
          destroyRoom(room, '老師已離開，遊戲結束');
          return;
        }
        clearInterval(room.posTimer);
        room.hostSocket = null;
        room.hostUntil = Date.now() + hostRejoinMs;
        room.hostTimer = setTimeout(() => {
          if (!room.hostSocket) destroyRoom(room, '老師未能恢復連線，課堂已關閉。');
        }, hostRejoinMs);
        room.hostTimer.unref();
        return;
      }

      detachPlayer(room,socket);
    });
  });

  return { listSessions };
};
