'use strict';

const { randomBytes, timingSafeEqual } = require('crypto');
const config = require('../../config');
const setsRepo = require('../../game-app/repositories/questionSets.repo');
const demoSet = require('../../game-app/lib/demoSet');
const towerSet = require('../../tower-defense-app/lib/defaultQuestions');
const { QuizRoom } = require('../lib/QuizRoom');
const petRepo = require('../../pet-app/repositories/pet.repo');

const { uuid: traceIdPattern } = require('../../shared/network-incidents.cjs');
module.exports = function registerQuiz(io, app, incidents) {
  const nsp = io.of('/quiz');
  const rooms = new Map();
  const isPreview = socket => !config.isProd && config.isExplicitDevelopment && socket.handshake.auth?.preview === true;
  const session = socket => socket.request.session;
  const teacher = socket => session(socket)?.role === 'teacher' || isPreview(socket);
  const compact = socket => socket?.handshake.auth?.compactQuiz === true;
  const sameSecret = (a, b) => {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    const first = Buffer.from(a), second = Buffer.from(b);
    return first.length === second.length && timingSafeEqual(first, second);
  };

  nsp.use((socket, next) => {
    if (session(socket)?.studentId || isPreview(socket)) return next();
    next(Object.assign(new Error('請先登入平台。'), { data: { code: 'AUTH_REQUIRED' } }));
  });

  function listSessions() {
    return [...rooms.values()]
      .filter(room => room.phase !== 'ended' && room.hostConnected)
      .map(room => ({ code: room.code, hostName: room.hostName, phase: room.phase, setTitle: room.setTitle,
        players: [...room.players.values()].filter(p => p.connected).length }));
  }

  app.get('/api/quiz-mode/sessions', (req, res) => {
    if (!req.session?.studentId && !(!config.isProd && config.isExplicitDevelopment && req.get('x-buio-preview') === '1')) {
      return res.status(401).json({ success: false, message: '請先登入平台。' });
    }
    res.set('Cache-Control', 'no-store').json({ success: true, sessions: listSessions() });
  });

  app.get('/quiz-mode/media/:code/:roundId', (req, res) => {
    const room = rooms.get(req.params.code);
    const studentId = req.session?.studentId;
    const member = studentId && (room?.owner === studentId || room?.players.has(`student:${studentId}`));
    const localPreview = !config.isProd && config.isExplicitDevelopment && room?.rewardPreview;
    const media = room?.roundId === req.params.roundId && room.questionMedia;
    if (!media || (!member && !localPreview)) {
      return res.set('Cache-Control', 'no-store').status(404).end();
    }
    res.set({
      'Cache-Control': 'private, max-age=7200, immutable',
      'Content-Type': media.type,
      'Content-Length': String(media.bytes.length),
      'X-Content-Type-Options': 'nosniff',
    }).end(media.bytes);
  });

  function prepareQuestionMedia(room) {
    room.questionMedia = undefined;
    const image = room.questions[room.index].image;
    if (typeof image !== 'string') return;
    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(image);
    if (!match) return;
    room.questionMedia = { type: match[1], bytes: Buffer.from(match[2], 'base64'),
      url: `/quiz-mode/media/${room.code}/${room.roundId}` };
  }

  function stateFor(room, socketId, playerKey, rankings, now = Date.now()) {
    const smaller = compact(nsp.sockets.get(socketId));
    const state = playerKey
      ? room.playerView(playerKey, now, { rankings, includeResultsTable: !smaller })
      : room.hostView(now, rankings);
    if (smaller && state.question && room.questionMedia) state.question.image = room.questionMedia.url;
    return state;
  }

  function sendHost(room) {
    if (room.hostConnected) nsp.to(room.hostSocket).emit('quiz:state', stateFor(room, room.hostSocket));
  }

  function broadcast(room) {
    const rows = room.phase === 'question' ? null : room.leaderboard();
    const rankings = rows && { rows, ranks: new Map(rows.map(p => [p.key, p.rank])) };
    const now = Date.now();
    if (room.hostConnected) nsp.to(room.hostSocket).emit('quiz:state', stateFor(room, room.hostSocket, null, rankings, now));
    for (const player of room.players.values()) if (player.connected) {
      nsp.to(player.socketId).emit('quiz:state', stateFor(room, player.socketId, player.key, rankings, now));
    }
  }

  function broadcastPresence(room, targetPlayer = null) {
    if (['leaderboard', 'ended'].includes(room.phase)) return broadcast(room);
    sendHost(room);
    // The lobby UI on students' devices does not display changes to the roster.
    for (const player of room.phase === 'lobby' ? room.players.values() : targetPlayer ? [targetPlayer] : []) {
      if (player.connected && !compact(nsp.sockets.get(player.socketId))) {
        nsp.to(player.socketId).emit('quiz:state', stateFor(room, player.socketId, player.key));
      }
    }
  }

  function broadcastConnection(room) {
    const update = { code: room.code, roundId: room.roundId, hostConnected: room.hostConnected, serverNow: Date.now() };
    for (const player of room.players.values()) {
      if (!player.connected) continue;
      const target = nsp.to(player.socketId);
      if (compact(nsp.sockets.get(player.socketId))) target.emit('quiz:host-status', update);
      else target.emit('quiz:state', stateFor(room, player.socketId, player.key));
    }
  }

  function close(room, message = '老師已關閉房間。') {
    clearTimeout(room.questionTimer); clearTimeout(room.hostTimer); clearTimeout(room.expiryTimer);
    rooms.delete(room.code);
    nsp.to(room.code).emit('quiz:closed', { message });
    nsp.in(room.code).socketsLeave(room.code);
  }

  function endQuestion(room, broadcastResult = true) {
    clearTimeout(room.questionTimer);
    if (!room.endQuestion()) return;
    if (room.coinRewards.enabled) {
      const winners = [...room.participants].filter(key => room.answers.get(key)?.correct)
        .map(key => room.players.get(key)).filter(player => room.rewardPreview || player.studentId);
      const job = { roundId: room.roundId, questionNumber: room.index + 1, amount: room.coinRewards.perCorrect,
        playerKeys: winners.map(player => player.key), studentIds: winners.map(player => player.studentId).filter(Boolean),
        status: room.rewardPreview ? 'preview' : winners.length ? 'pending' : 'paid', promise: null };
      room.rewardJobs.set(room.roundId, job);
      if (job.status === 'pending') void payRewards(room, job);
    }
    if (broadcastResult) broadcast(room);
  }

  function payRewards(room, job) {
    if (job.promise || job.status === 'paid' || job.status === 'preview') return job.promise;
    job.status = 'pending';
    job.promise = (async () => {
      try {
        await petRepo.grantCoins(room.owner, job.studentIds, job.amount, {
          idempotencyKey: `quiz:${job.roundId}`,
          note: `問答獎勵：${room.setTitle} · 第 ${job.questionNumber} 題`,
        });
        job.status = 'paid';
      } catch (error) {
        job.status = 'failed';
        console.warn('[quiz] coin delivery failed', { code: error.code || 'DELIVERY_FAILED' });
      } finally {
        job.promise = null;
        if (rooms.get(room.code) === room) broadcast(room);
      }
    })();
    return job.promise;
  }

  function unsettledRewards(room) {
    return [...room.rewardJobs.values()].some(job => job.status === 'pending' || job.status === 'failed');
  }

  function expire(room) {
    clearTimeout(room.expiryTimer);
    room.expiryTimer = setTimeout(() => close(room, '課堂房間已到期。'), 2 * 60 * 60 * 1000);
    room.expiryTimer.unref?.();
  }

  function owned(socket) {
    const room = rooms.get(socket.data.code);
    if (!room || socket.data.role !== 'host' || room.hostSocket !== socket.id) throw new Error('只有老師可以操作此課堂。');
    return room;
  }

  nsp.on('connection', socket => {
    socket.emit('quiz:identity', { name: session(socket)?.studentName || null });
    function handle(event, fn) {
      socket.on(event, async (payload, ack) => {
        if (typeof payload === 'function') { ack = payload; payload = {}; }
        if (typeof ack !== 'function') ack = () => {};
        const record = incidents && typeof payload?.traceId === 'string' && traceIdPattern.test(payload.traceId)
          ? { receivedAt: Date.now(), group: 'socket:quiz-mode', operation: event, state: 'received' } : null;
        if (record) incidents.remember(payload.traceId, record);
        try { ack({ ok: true, ...await fn(payload || {}) }); }
        catch (error) { ack({ ok: false, message: error.message || '操作失敗，請重試。' }); }
        finally { if (record) Object.assign(record, { state: 'handled', durationMs: Date.now() - record.receivedAt }); }
      });
    }

    handle('host:create', async ({ setId = 'demo', hostName, seconds, limit, startFrom, coinRewardEnabled, coinsPerCorrect }) => {
      if (!teacher(socket)) throw new Error('只有老師可以建立課堂。');
      if (socket.data.creating) throw new Error('正在建立課堂，請稍候。');
      if (socket.data.code && rooms.has(socket.data.code)) throw new Error('請先關閉目前的房間。');
      socket.data.creating = true;
      try {
        let set = setId === demoSet.id ? demoSet : setId === towerSet.id ? towerSet : null;
        if (!set) {
          set = await setsRepo.getSetWithQuestions(String(setId));
          if (!set || set.createdBy !== session(socket)?.studentId) throw new Error('找不到所選題庫。');
        }
        if (!set.questions.length || set.questions.some(q => q.choices.length !== 4)) throw new Error('問答模式的每題需要四個選項。');
        if (!socket.connected) throw new Error('連線已中斷。');
        let code;
        do { code = String(100000 + Math.floor(Math.random() * 900000)); } while (rooms.has(code));
        const questionLimit = Math.min(200, Math.max(0, Math.round(Number(limit) || 0)));
        const room = new QuizRoom({ code, set, hostName: String(session(socket)?.studentName || hostName || '老師').trim().slice(0, 30), seconds, limit: questionLimit,
          startFrom, coinRewardEnabled, coinsPerCorrect });
        room.hostToken = randomBytes(24).toString('hex');
        room.owner = session(socket)?.studentId || null;
        room.rewardPreview = isPreview(socket);
        room.hostSocket = socket.id;
        rooms.set(code, room);
        socket.data = { role: 'host', code };
        socket.join(code);
        expire(room);
        return { code, hostToken: room.hostToken, state: stateFor(room, socket.id) };
      } finally { socket.data.creating = false; }
    });

    handle('host:resume', ({ code, hostToken }) => {
      const room = rooms.get(String(code));
      if (!teacher(socket) || !room || !sameSecret(hostToken, room.hostToken)
        || (room.owner && room.owner !== session(socket)?.studentId)) throw new Error('無法恢復這個課堂。');
      if (room.hostSocket !== socket.id) {
        const previous = nsp.sockets.get(room.hostSocket);
        previous?.leave(room.code);
        previous?.emit('quiz:replaced');
      }
      clearTimeout(room.hostTimer);
      room.hostSocket = socket.id; room.hostConnected = true;
      socket.data = { role: 'host', code: room.code }; socket.join(room.code);
      if (room.phase === 'question' && Date.now() >= room.closesAt) endQuestion(room);
      for (const job of room.rewardJobs.values()) if (job.status === 'failed') void payRewards(room, job);
      broadcastConnection(room);
      return { code: room.code, state: stateFor(room, socket.id) };
    });

    handle('host:next', () => {
      const room = owned(socket);
      if (unsettledRewards(room)) throw new Error('金幣尚未派發完成，請稍候或重試派發。');
      room.startQuestion();
      prepareQuestionMedia(room);
      expire(room);
      room.questionTimer = setTimeout(() => endQuestion(room), room.closesAt - Date.now());
      broadcast(room);
      return {};
    });
    handle('host:reveal', () => { const room = owned(socket); endQuestion(room); return {}; });
    handle('host:leaderboard', () => { const room = owned(socket); room.showLeaderboard(); broadcast(room); return {}; });
    handle('host:end', () => {
      const room = owned(socket); endQuestion(room, false); room.finish(); broadcast(room); return {};
    });
    handle('host:retryRewards', () => {
      const room = owned(socket);
      for (const job of room.rewardJobs.values()) if (job.status === 'failed') void payRewards(room, job);
      broadcast(room); return {};
    });
    handle('host:close', () => {
      const room = owned(socket);
      if (unsettledRewards(room)) throw new Error('金幣尚未派發完成，請稍候或重試派發。');
      close(room); return {};
    });

    handle('player:join', ({ code, name, playerToken, away }) => {
      if (socket.data.role === 'host') throw new Error('老師不能使用同一連線作答。');
      const room = rooms.get(String(code || '').trim());
      if (!room) throw new Error('找不到這個課堂，請檢查房間號碼。');
      const studentId = session(socket)?.studentId;
      if (!studentId && !/^[a-zA-Z0-9-]{20,80}$/.test(String(playerToken))) throw new Error('玩家識別碼無效。');
      const key = studentId ? `student:${studentId}` : `preview:${playerToken}`;
      if (socket.data.code && socket.data.code !== room.code) {
        const old = rooms.get(socket.data.code), player = old?.players.get(socket.data.playerKey);
        if (player?.socketId === socket.id) { player.connected = false; broadcastPresence(old); }
        socket.leave(socket.data.code);
      }
      const existing = room.players.get(key);
      const player = room.join(key, String(name || session(socket)?.studentName || studentId || '學生').trim().slice(0, 30) || '學生');
      player.studentId = session(socket)?.role === 'student' && !isPreview(socket) ? studentId : null;
      if (existing?.socketId && existing.socketId !== socket.id) {
        const previous = nsp.sockets.get(existing.socketId);
        previous?.leave(room.code); previous?.emit('quiz:replaced');
      }
      player.socketId = socket.id;
      player.away = away === true;
      socket.data = { role: 'player', code: room.code, playerKey: key }; socket.join(room.code);
      if (room.phase === 'question' && Date.now() >= room.closesAt) endQuestion(room);
      broadcastPresence(room, player);
      return { state: stateFor(room, socket.id, key) };
    });

    // Switching tabs keeps the socket open, so the student's page reports it.
    handle('player:away', ({ away }) => {
      const room = rooms.get(socket.data.code);
      const player = room?.players.get(socket.data.playerKey);
      if (socket.data.role !== 'player' || player?.socketId !== socket.id) throw new Error('請先加入課堂。');
      if (player.away === (away === true)) return {};
      player.away = away === true;
      if (room.hostConnected) nsp.to(room.hostSocket).emit('quiz:presence', { code: room.code, key: player.key, away: player.away });
      return {};
    });

    handle('quiz:sync', () => {
      const room = rooms.get(socket.data.code);
      const key = socket.data.playerKey;
      const isHost = socket.data.role === 'host' && room?.hostSocket === socket.id;
      const isPlayer = socket.data.role === 'player' && room?.players.get(key)?.socketId === socket.id;
      if (!isHost && !isPlayer) throw new Error('請先加入課堂。');
      if (room.phase === 'question' && Date.now() >= room.closesAt) endQuestion(room);
      return { state: stateFor(room, socket.id, key) };
    });

    handle('player:answer', ({ roundId, choice }) => {
      const room = rooms.get(socket.data.code);
      const player = room?.players.get(socket.data.playerKey);
      if (socket.data.role !== 'player' || !room || player?.socketId !== socket.id) throw new Error('請先加入課堂。');
      if (room.phase === 'question' && Date.now() >= room.closesAt) endQuestion(room);
      const complete = room.answer(player.key, roundId, choice);
      const progress = { roundId, answered: room.answers.size, total: room.participants.size };
      const confirmation = { ...progress, choice, serverNow: Date.now() };
      if (complete) endQuestion(room);
      else {
        nsp.to(room.hostSocket).emit('quiz:progress', progress);
        if (compact(socket)) nsp.to(player.socketId).emit('quiz:answer-confirmed', confirmation);
        else nsp.to(player.socketId).emit('quiz:state', stateFor(room, socket.id, player.key));
      }
      return { accepted: true, confirmation };
    });

    socket.on('disconnect', () => {
      const room = rooms.get(socket.data.code);
      if (!room) return;
      if (socket.data.role === 'host' && room.hostSocket === socket.id) {
        room.hostConnected = false;
        broadcastConnection(room);
        room.hostTimer = setTimeout(() => close(room, '老師離線超時，課堂已關閉。'), 120000);
        room.hostTimer.unref?.();
      } else {
        const player = room.players.get(socket.data.playerKey);
        if (player?.socketId === socket.id) { player.connected = false; broadcastPresence(room); }
      }
    });
  });

  io.httpServer?.once('close', () => { for (const room of rooms.values()) close(room); });
  return { listSessions };
};
