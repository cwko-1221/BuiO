'use strict';

const { randomUUID } = require('node:crypto');
const setsRepo = require('../../game-app/repositories/questionSets.repo');
const demoSet = require('../../game-app/lib/demoSet');
const defaultSet = require('../lib/defaultQuestions');
const config = require('../../config');
const { startSession, sessions: questionSessions, issueQuestion, gradeAnswer } = require('../lib/questionSessions');
const {
  MAP_IDS,
  rooms,
  connectedPlayers,
  makeCode,
  playerKey,
  publicSessions,
  roster,
} = require('../lib/classrooms');

async function loadQuestionSet(setId, owner) {
  if (!setId || setId === defaultSet.id) return defaultSet;
  if (setId === demoSet.id) return demoSet;
  if (!setsRepo.pgAvailable()) {
    const error = new Error('目前只可使用內置題庫。');
    error.statusCode = 503;
    throw error;
  }
  const set = await setsRepo.getSetWithQuestions(setId);
  if (!set?.questions?.length || !owner || String(set.createdBy) !== owner) {
    const error = new Error('找不到所選題庫。');
    error.statusCode = 404;
    throw error;
  }
  if (set.questions.some(question => question.choices.length !== 4)) {
    const error = new Error('塔防題庫的每一題必須有四個選項。');
    error.statusCode = 400;
    throw error;
  }
  return set;
}

const HOST_GRACE_MS = 60_000;
const pageIdPattern = /^[a-f0-9-]{36}$/i;

function teacherAccount(socket) {
  const session = socket.request.session;
  return session?.role === 'teacher' && session.studentId ? String(session.studentId) : null;
}

function reply(ack, data) {
  if (typeof ack === 'function') ack(data);
}

function hostRoomState(room) {
  return {
    ok: true,
    code: room.code,
    setTitle: room.set.title,
    questionCount: room.set.questions.length,
    difficulty: room.difficulty,
    phase: room.phase,
    players: roster(room),
    resumeKey: room.hostResumeKey,
  };
}

module.exports = function registerTowerDefenseClassrooms(io, app, { hostGraceMs = HOST_GRACE_MS } = {}) {
  const nsp = io.of('/tower-defense');
  const pendingRoster = new Map();
  const pendingHostClose = new Map();
  const creationReceipts = new Map();

  function cancelRoster(room) {
    clearTimeout(pendingRoster.get(room));
    pendingRoster.delete(room);
  }

  function emitRoster(room) {
    cancelRoster(room);
    if (room.hostSocket) nsp.to(room.hostSocket).emit('classroom:roster', roster(room));
  }

  function scheduleRoster(room) {
    if (room.hostSocket && !pendingRoster.has(room)) {
      pendingRoster.set(room, setTimeout(() => emitRoster(room), 250).unref());
    }
  }

  function closeRoom(room, message) {
    if (!removeRoom(room)) return;
    nsp.to(room.code).emit('classroom:closed', { message });
    nsp.in(room.code).socketsLeave(room.code);
  }

  function cancelHostClose(room) {
    clearTimeout(pendingHostClose.get(room));
    pendingHostClose.delete(room);
  }

  function removeRoom(room) {
    if (rooms.get(room.code) !== room) return false;
    cancelRoster(room);
    cancelHostClose(room);
    rooms.delete(room.code);
    const creationKey = room.creationKey;
    if (creationKey) {
      creationReceipts.set(creationKey, null);
      setTimeout(() => {
        if (creationReceipts.get(creationKey) === null) creationReceipts.delete(creationKey);
      }, HOST_GRACE_MS).unref();
    }
    return true;
  }

  function hostDisconnected(room) {
    cancelRoster(room);
    room.hostSocket = null;
    room.hostOfflineUntil = performance.now() + hostGraceMs;
    pendingHostClose.set(room, setTimeout(() => {
      if (!room.hostSocket) closeRoom(room, '老師已離開，房間已關閉。');
    }, hostGraceMs).unref());
  }

  function attachHost(room, socket, pageId) {
    const previous = nsp.sockets.get(room.hostSocket);
    cancelHostClose(room);
    room.hostOfflineUntil = null;
    room.hostSocket = socket.id;
    room.hostPageId = pageId;
    socket.data.role = 'host';
    socket.data.code = room.code;
    delete socket.data.playerKey;
    socket.join(room.code);
    if (previous && previous !== socket) {
      previous.leave(room.code);
      delete previous.data.code;
      delete previous.data.role;
      previous.emit('host:replaced', { code: room.code });
    }
  }

  function recoverHostRoom(room, socket, pageId, ack) {
    if (!room || rooms.get(room.code) !== room) return reply(ack, { ok: false });
    if (room.hostOfflineUntil !== null && performance.now() >= room.hostOfflineUntil) {
      closeRoom(room, '老師已離開，房間已關閉。');
      return reply(ack, { ok: false, message: '老師離線時間已超過保留期限，課堂已關閉。' });
    }
    const current = rooms.get(socket.data.code);
    if ((current && current !== room) || socket.data.role === 'player') {
      return reply(ack, { ok: false, message: '房間狀態不正確。' });
    }
    if (room.hostSocket && room.hostSocket !== socket.id && room.hostPageId !== pageId) {
      return reply(ack, { ok: false, code: 'HOST_ACTIVE' });
    }
    attachHost(room, socket, pageId);
    reply(ack, hostRoomState(room));
  }

  function markPlayerDisconnected(room, socket) {
    const player = room.players.get(socket.data.playerKey);
    if (!player || player.socketId !== socket.id) return;
    player.connected = false;
    player.prepared = false;
    // Keep a disconnected pupil visible so Start cannot silently exclude them.
    emitRoster(room);
  }

  app.get('/api/tower-defense/sessions', (_req, res) => {
    res.json({ success: true, sessions: publicSessions() });
  });

  nsp.on('connection', socket => {
    let startSecond = 0, startCount = 0, diagnosticMinute = 0, diagnosticCount = 0;
    let quizSecond = 0, quizCount = 0;
    let creatingRoom = false;
    for (const [event, action] of [['question:next', issueQuestion], ['question:answer', gradeAnswer]]) {
      socket.on(event, (body, ack) => {
        if (typeof ack !== 'function') return;
        const owner = socket.request.session?.studentId;
        const preview = !config.isProd && socket.handshake.auth?.preview === true;
        if (!owner && !preview) return ack({ success: false, status: 401, message: '請先登入平台。' });
        const room = rooms.get(socket.data.code);
        if (socket.data.role !== 'player' || (room && room.players.get(socket.data.playerKey)?.socketId !== socket.id)) {
          return ack({ success: false, status: 403, message: '你尚未加入這個塔防房間。' });
        }
        const second = Math.floor(Date.now() / 1000);
        if (second !== quizSecond) { quizSecond = second; quizCount = 0; }
        if (++quizCount > 6) return ack({ success: false, status: 429, message: '請稍後再試。' });
        try { ack(action(owner || 'preview-player', body, socket.data.code)); }
        catch (error) {
          ack({ success: false, status: error.status || 500, message: error.status ? error.message : '暫時未能連接題庫。' });
        }
      });
    }
    socket.on('question:session', (body, ack) => {
      if (typeof ack !== 'function') return;
      const owner = socket.request.session?.studentId;
      const preview = !config.isProd && socket.handshake.auth?.preview === true;
      if (!owner && !preview) return ack({ success: false, status: 401, message: '請先登入平台。' });
      const second = Math.floor(Date.now() / 1000);
      if (second !== startSecond) { startSecond = second; startCount = 0; }
      if (++startCount > 4) return ack({ success: false, status: 429, message: '請稍後再試。' });
      const room = rooms.get(socket.data.code);
      if (!body || typeof body !== 'object' || body.roomCode !== socket.data.code || socket.data.role !== 'player'
        || (room && room.players.get(socket.data.playerKey)?.socketId !== socket.id)) {
        return ack({ success: false, status: 403, message: '你尚未加入這個塔防房間。' });
      }
      try {
        const result = startSession(owner || 'preview-player', body, { preview, prepare: true });
        console.log('[tower-start]', JSON.stringify({ stage: 'socket-session', attemptId: body.startRequestId, success: true }));
        ack(result);
      } catch (error) {
        ack({ success: false, status: error.status || 500, message: error.status ? error.message : '暫時未能建立答題連線。' });
      }
    });
    socket.on('client:diagnostic', data => {
      if (!socket.request.session?.studentId || !data || typeof data !== 'object') return;
      const minute = Math.floor(Date.now() / 60000);
      if (minute !== diagnosticMinute) { diagnosticMinute = minute; diagnosticCount = 0; }
      if (++diagnosticCount > 100) return;
      if (typeof data.traceId !== 'string' || !/^[\w-]{16,80}$/.test(data.traceId)) return;
      const stages = ['http-start', 'http-ok', 'http-failed', 'socket-start', 'socket-ok', 'socket-failed', 'assets-start', 'assets-progress', 'first-frame', 'battle-start', 'render-timeout', 'context-lost', 'context-restored', 'retry-scene', 'start-failed', 'quiz-socket-ok', 'quiz-socket-failed', 'quiz-http-ok', 'quiz-http-failed', 'slow-battle'];
      if (!stages.includes(data.stage)) return;
      const safe = { build: '20261120-battle-1', traceId: data.traceId, stage: data.stage,
        elapsedMs: Math.min(3600000, Math.max(0, Number(data.elapsedMs) || 0)), transport: socket.conn.transport.name };
      for (const key of ['durationMs', 'status', 'progress', 'inflight', 'processing', 'enemies', 'speed']) {
        if (Number.isFinite(data[key])) safe[key] = Math.max(0, Math.min(3600000, data[key]));
      }
      console.log('[tower-start]', JSON.stringify(safe));
    });
    socket.on('host:create', async (body, ack) => {
      const { setId, hostName } = body || {};
      const pageId = typeof body?.pageId === 'string' && pageIdPattern.test(body.pageId) ? body.pageId : null;
      const owner = teacherAccount(socket);
      if (!owner && config.isProd) return reply(ack, { ok: false, message: '請先以老師身份登入。' });
      const creationKey = owner && pageId && typeof body.requestId === 'string' && pageIdPattern.test(body.requestId)
        ? JSON.stringify([owner, body.requestId]) : null;
      if (creationReceipts.has(creationKey)) return recoverHostRoom(creationReceipts.get(creationKey), socket, pageId, ack);
      const current = rooms.get(socket.data.code);
      if (current?.hostSocket === socket.id) return reply(ack, hostRoomState(current));
      if (current) return reply(ack, { ok: false, message: '房間狀態不正確。' });
      if (creatingRoom) return reply(ack, { ok: false, code: 'CREATING' });
      creatingRoom = true;
      try {
        const set = await loadQuestionSet(String(setId || defaultSet.id), owner);
        if (!socket.connected) return;
        if (creationReceipts.has(creationKey)) return recoverHostRoom(creationReceipts.get(creationKey), socket, pageId, ack);
        if (rooms.has(socket.data.code)) return reply(ack, { ok: false, message: '房間狀態不正確。' });
        const code = makeCode();
        const room = {
          code,
          creationKey,
          hostOwner: owner,
          hostResumeKey: owner ? randomUUID() : undefined,
          hostSocket: null,
          hostOfflineUntil: null,
          hostName: String((owner && socket.request.session.studentName) || hostName || '老師').trim().slice(0, 30) || '老師',
          phase: 'lobby',
          set,
          difficulty: 'guardian',
          createdAt: Date.now(),
          startedAt: null,
          players: new Map(),
        };
        rooms.set(code, room);
        if (creationKey) creationReceipts.set(creationKey, room);
        attachHost(room, socket, pageId);
        reply(ack, hostRoomState(room));
      } catch (error) {
        console.error('[tower-defense] host:create', error);
        reply(ack, { ok: false, message: error.message || '建立房間失敗。' });
      } finally {
        creatingRoom = false;
      }
    });

    socket.on('host:resume', (body, ack) => {
      const owner = teacherAccount(socket);
      const room = rooms.get(String(body?.code || '').trim());
      if (!room || !owner || room.hostOwner !== owner || room.hostResumeKey !== body?.resumeKey) {
        return reply(ack, { ok: false, message: '找不到由你開啟的課堂。' });
      }
      const pageId = body.pageId;
      if (typeof pageId !== 'string' || !pageIdPattern.test(pageId)) return reply(ack, { ok: false });
      recoverHostRoom(room, socket, pageId, ack);
    });

    socket.on('host:start', ack => {
      const room = rooms.get(socket.data.code);
      if (room?.hostSocket === socket.id && room.phase === 'playing') {
        return reply(ack, { ok: true, startedAt: room.startedAt });
      }
      if (!room || room.hostSocket !== socket.id || room.phase !== 'lobby') {
        return reply(ack, { ok: false, message: '房間狀態不正確。' });
      }
      const players = connectedPlayers(room);
      if (!players.length) return reply(ack, { ok: false, message: '未有學生加入。' });
      const unready = [...room.players.values()].filter(player => !player.connected || !player.mapId || !player.prepared);
      if (unready.length) {
        return reply(ack, { ok: false, message: `仍有 ${unready.length} 位學生未完成戰場準備。` });
      }
      room.phase = 'playing';
      room.startedAt = Date.now() + 1500;
      for (const player of players) player.status = 'ready';
      nsp.to(room.code).emit('classroom:start', {
        startedAt: room.startedAt,
        difficulty: 'guardian',
        setTitle: room.set.title,
      });
      emitRoster(room);
      reply(ack, { ok: true, startedAt: room.startedAt });
    });

    socket.on('host:end', ack => {
      const room = rooms.get(socket.data.code);
      if (!room || room.hostSocket !== socket.id) return reply(ack, { ok: false });
      room.phase = 'ended';
      const results = roster(room).sort((a, b) => b.score - a.score);
      removeRoom(room);
      nsp.to(room.code).emit('classroom:ended', { results });
      nsp.in(room.code).socketsLeave(room.code);
      reply(ack, { ok: true, results });
    });

    socket.on('host:close', ack => {
      const room = rooms.get(socket.data.code);
      if (room?.hostSocket !== socket.id) return reply(ack, { ok: false });
      closeRoom(room, '老師已關閉房間。');
      reply(ack, { ok: true });
    });

    socket.on('player:join', (body, ack) => {
      const { code, name, studentId } = body || {};
      // An authenticated socket can join only as its signed-in account.
      const account = socket.request.session;
      if (!account?.studentId && config.isProd) return reply(ack, { ok: false, message: '請先登入平台。' });
      const room = rooms.get(String(code || '').trim());
      if (!room) return reply(ack, { ok: false, message: '找不到這個房間，請重新選擇。' });
      if (room.phase === 'ended') return reply(ack, { ok: false, message: '這個課堂已經結束。' });
      const current = rooms.get(socket.data.code);
      if (current?.hostSocket === socket.id) return reply(ack, { ok: false, message: '房間狀態不正確。' });
      if (current && current !== room) {
        markPlayerDisconnected(current, socket);
        socket.leave(current.code);
      }
      const signedName = account?.studentName || name;
      const owner = account?.studentId || studentId;
      const key = playerKey(owner, socket.id);
      let player = room.players.get(key);
      let changed = !player;
      if (!player) {
        player = {
          key,
          name: String(signedName || '學生').trim().slice(0, 30) || '學生',
          studentId: owner || null,
          socketId: socket.id,
          connected: true,
          joinedAt: Date.now(),
          mapId: null,
          prepared: false,
          status: 'choosing',
          wave: 0,
          score: 0,
          quizCorrect: 0,
          quizAnswered: 0,
        };
        room.players.set(key, player);
      } else {
        const displayName = String(signedName || player.name).trim().slice(0, 30) || player.name;
        changed = !player.connected || player.socketId !== socket.id || player.name !== displayName;
        if (player.socketId !== socket.id) {
          player.prepared = false;
          nsp.sockets.get(player.socketId)?.leave(room.code);
        }
        player.socketId = socket.id;
        player.connected = true;
        player.name = displayName;
      }
      socket.data.role = 'player';
      socket.data.code = room.code;
      socket.data.playerKey = key;
      socket.join(room.code);
      if (changed) emitRoster(room);
      reply(ack, {
        ok: true,
        code: room.code,
        playerKey: key,
        hostName: room.hostName,
        setTitle: room.set.title,
        phase: room.phase,
        mapId: player.mapId,
        difficulty: 'guardian',
        startedAt: room.startedAt,
        serverNow: Date.now(),
      });
    });

    socket.on('player:select-map', (body, ack) => {
      const mapId = body?.mapId;
      const room = rooms.get(socket.data.code);
      const player = room?.players.get(socket.data.playerKey);
      if (!room || !player || player.socketId !== socket.id || !MAP_IDS.has(mapId)) {
        return reply(ack, { ok: false, message: '無法選擇這個戰場。' });
      }
      if (player.mapId === mapId) return reply(ack, { ok: true, mapId, shouldStart: room.phase === 'playing' });
      if (!['lobby', 'playing'].includes(room.phase) || !['choosing', 'ready'].includes(player.status)) {
        return reply(ack, { ok: false, message: '戰役已經開始，不能更換戰場。' });
      }
      player.mapId = mapId;
      player.prepared = false;
      player.status = 'deploying';
      emitRoster(room);
      reply(ack, { ok: true, mapId, shouldStart: room.phase === 'playing' });
    });

    socket.on('player:prepared', ({ ready, mapId, sessionId } = {}, ack) => {
      const room = rooms.get(socket.data.code), player = room?.players.get(socket.data.playerKey);
      if (!room || !player || player.socketId !== socket.id || player.mapId !== mapId) return reply(ack, { ok: false });
      const questionSession = questionSessions.get(sessionId);
      const owner = socket.request.session?.studentId;
      const preview = !config.isProd && socket.handshake.auth?.preview === true;
      if (ready && (!questionSession || questionSession.roomCode !== room.code || (!preview && questionSession.owner !== owner))) return reply(ack, { ok: false });
      player.prepared = ready === true;
      player.status = player.prepared ? 'ready' : 'deploying';
      emitRoster(room); reply(ack, { ok: true, phase: room.phase, startedAt: room.startedAt, serverNow: Date.now() });
    });

    socket.on('player:state', raw => {
      const room = rooms.get(socket.data.code);
      const player = room?.players.get(socket.data.playerKey);
      if (!room || !player || player.socketId !== socket.id || room.phase !== 'playing') return;
      const status = ['playing', 'won', 'lost'].includes(raw?.status) ? raw.status : 'playing';
      const wave = Math.min(15, Math.max(0, Math.round(Number(raw?.wave) || 0)));
      const score = Math.max(0, Math.round(Number(raw?.score) || 0));
      const quizCorrect = Math.max(0, Math.round(Number(raw?.quizCorrect) || 0));
      const quizAnswered = Math.max(quizCorrect, Math.round(Number(raw?.quizAnswered) || 0));
      if (player.status === status && player.wave === wave && player.score === score
        && player.quizCorrect === quizCorrect && player.quizAnswered === quizAnswered) return;
      Object.assign(player, { status, wave, score, quizCorrect, quizAnswered });
      scheduleRoster(room);
    });

    socket.on('disconnect', () => {
      const room = rooms.get(socket.data.code);
      if (!room) return;
      if (socket.data.role === 'host' && room.hostSocket === socket.id) {
        if (room.hostOwner) hostDisconnected(room);
        else closeRoom(room, '老師已離開，房間已關閉。');
        return;
      }
      markPlayerDisconnected(room, socket);
    });
  });

  return { listSessions: publicSessions };
};

module.exports.loadQuestionSet = loadQuestionSet;
