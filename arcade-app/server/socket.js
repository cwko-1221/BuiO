'use strict';

// Classrooms for every arcade game: opening, joining, questions, time, coming back after a lost connection and results.
// What a game adds (its scores, its shared goals) is in server/games/<id>.js.
const { randomUUID } = require('node:crypto');
const express = require('express');
const config = require('../../config');
const { loadQuestionSet } = require('../../tower-defense-app/server/socket');
const { byId, cleanSettings } = require('../games');
const { QuestionRun, fail } = require('./questions');
const fields = require('./fields');

const COUNTDOWN_MS = 4000, LAST_WORD_MS = 1500;     // devices send their final score in this time
const PAGE_ID = /^[a-f0-9-]{36}$/i, PREVIEW_ID = /^[\w-]{4,40}$/;
const number = (value, max = 1e7) => Math.max(0, Math.min(max, Math.round(Number(value) || 0)));

module.exports = function registerArcade(io, app, { hostGraceMs = 60_000, now = Date.now } = {}) {
  const nsp = io.of('/arcade'), rooms = new Map(), receipts = new Map();
  const isPreview = socket => !config.isProd && socket.handshake.auth?.preview === true;
  const teacherOf = socket => (socket.request.session?.role === 'teacher' && socket.request.session.studentId ? String(socket.request.session.studentId) : null);

  function makeCode() {
    for (let i = 0; i < 100; i++) { const code = String(Math.floor(100000 + Math.random() * 900000)); if (!rooms.has(code)) return code; }
    fail(503, '暫時無法建立房間代碼，請再試一次。');
  }
  const online = room => [...room.players.values()].filter(player => player.connected);
  const row = (room, player) => ({ key: player.key, name: player.name, connected: player.connected, ready: player.ready, score: player.score, correct: player.run.correct, answered: player.run.answered, ...(room.fields ? { field: player.field || 0, team: player.team ?? null } : {}), ...room.rules.row(player.state, player, room) });
  const ranked = room => [...room.players.values()].sort((a, b) => b.score - a.score || b.run.correct - a.run.correct || a.joinedAt - b.joinedAt);
  const roster = room => (room.phase === 'lobby' ? [...room.players.values()] : ranked(room)).map(player => row(room, player));
  const timing = room => ({ phase: room.phase, startedAt: room.startedAt, endsAt: room.endsAt, serverNow: now() });
  const shared = room => room.rules.view(room.shared, room);

  function toHost(room) {
    clearTimeout(room.rosterTimer); room.rosterTimer = null;
    if (room.hostSocket) nsp.to(room.hostSocket).emit('room:roster', { players: roster(room), shared: shared(room), fields: fields.view(room), points: room.fields && fields.scores(room) });
  }
  const hostSoon = room => { if (room.hostSocket && !room.rosterTimer) room.rosterTimer = setTimeout(() => toHost(room), 400).unref(); };
  /** Who is in which arena, to everybody: joining one shows at once on every waiting page. */
  function tellFields(room) { if (room.fields) nsp.to(room.code).emit('room:fields', fields.view(room)); }
  function news(room, item) {
    const entry = { id: ++room.newsId, at: now(), ...item };
    room.news.push(entry); if (room.news.length > 30) room.news.shift();
    nsp.to(room.code).emit('room:news', { item: entry, shared: shared(room) });
  }
  const api = room => ({ news: item => news(room, item), now: now(), players: () => [...room.players.values()], left: () => (room.endsAt - now()) / 1000, host: () => hostSoon(room),
    all: (event, data) => (event === 'game:frame' ? nsp.to(room.code).volatile : nsp.to(room.code)).emit(event, data),
    /** To one arena: its pupils, and the teacher's screen while it shows that arena. */
    field: (id, event, data) => { const to = [...room.players.values()].filter(player => player.field === id && player.socketId).map(player => player.socketId); if (room.hostSocket && room.hostField === id) to.push(room.hostSocket); if (to.length) (event === 'game:frame' ? nsp.to(to).volatile : nsp.to(to)).emit(event, data); },
    send: (player, event, data) => player.socketId && nsp.to(player.socketId).emit(event, data) });

  function drop(room) {
    if (rooms.get(room.code) !== room) return false;
    rooms.delete(room.code);
    clearTimeout(room.rosterTimer); clearTimeout(room.endTimer); clearTimeout(room.graceTimer); clearInterval(room.beat);
    if (room.receipt) { receipts.set(room.receipt, null); setTimeout(() => receipts.get(room.receipt) === null && receipts.delete(room.receipt), hostGraceMs).unref(); }
    return true;
  }
  function close(room, message) {
    if (!drop(room)) return;
    nsp.to(room.code).emit('room:closed', { message }); nsp.in(room.code).socketsLeave(room.code);
  }

  function results(room) {
    const players = ranked(room), asked = new Map();
    for (const player of players) for (const [index, miss] of player.run.missed) { const all = asked.get(index) || { pupils: 0, times: 0 }; all.pupils++; all.times += miss.times; asked.set(index, all); }
    return {
      players: players.map(player => ({ ...row(room, player), place: players.findIndex(other => other.score === player.score) + 1, bestStreak: player.run.bestStreak })),
      shared: shared(room), ...(room.fields ? { points: fields.scores(room), fields: fields.view(room) } : {}),
      hard: [...asked].sort((a, b) => b[1].pupils - a[1].pupils || b[1].times - a[1].times).slice(0, 6).map(([index, miss]) => {
        const question = room.set.questions[index];
        return { prompt: question.question, answer: question.choices[question.correctIndex], pupils: miss.pupils, of: room.rushed.get(index)?.size || miss.pupils };
      }),
    };
  }
  function end(room) {
    if (room.phase === 'ended') return null;
    room.phase = 'ended'; try { room.rules.close?.(room.shared, [...room.players.values()]); } catch (error) { console.error('[arcade] close', room.game.id, error); }
    const all = results(room);
    for (const player of room.players.values()) if (player.socketId) {
      nsp.to(player.socketId).emit('room:ended', { place: all.players.find(item => item.key === player.key)?.place, players: all.players.slice(0, 40), shared: all.shared, points: all.points?.[player.field], team: player.team, review: player.run.review() });
    }
    if (room.hostSocket) nsp.to(room.hostSocket).emit('room:ended', all);
    drop(room); nsp.in(room.code).socketsLeave(room.code);
    return all;
  }
  /** Asks every device for its last score, then closes the books. */
  function finish(room) {
    if (room.phase !== 'playing') return;
    room.phase = 'closing'; nsp.to(room.code).emit('room:closing');
    room.endTimer = setTimeout(() => end(room), LAST_WORD_MS).unref();
  }
  function planEnd(room) {
    clearTimeout(room.endTimer);
    room.endTimer = setTimeout(() => finish(room), Math.max(0, room.endsAt - now())).unref();
  }

  // ------------------------------------------------------------------ teacher
  function hostState(room) {
    return { ok: true, code: room.code, game: room.game.id, settings: room.settings, setTitle: room.set.title, questionCount: room.set.questions.length, resumeKey: room.resumeKey, players: roster(room), shared: shared(room), fields: fields.view(room), points: room.fields && fields.scores(room), news: room.news.slice(-12), ...timing(room) };
  }
  function attach(room, socket, pageId) {
    const before = nsp.sockets.get(room.hostSocket);
    clearTimeout(room.graceTimer); room.hostSocket = socket.id; room.hostPage = pageId;
    Object.assign(socket.data, { role: 'host', code: room.code }); socket.join(room.code);
    if (before && before !== socket) { before.leave(room.code); before.data = {}; before.emit('host:replaced'); }
  }
  function resume(room, socket, pageId) {
    if (!room || rooms.get(room.code) !== room) fail(404, '找不到由你開啟的課堂。');
    if (room.hostSocket && room.hostSocket !== socket.id && room.hostPage !== pageId) fail(409, '課堂正由另一個分頁控制。', { code: 'HOST_ACTIVE' });
    attach(room, socket, pageId);
    return hostState(room);
  }
  const ofHost = socket => { const room = rooms.get(socket.data.code); return room && socket.data.role === 'host' && room.hostSocket === socket.id ? room : fail(409, '房間狀態不正確。'); };

  const hostActions = {
    async 'host:create'(socket, body) {
      const owner = teacherOf(socket), pageId = PAGE_ID.test(body.pageId) ? body.pageId : null;
      if (!owner && !isPreview(socket)) fail(403, '請先以老師身份登入。');
      const game = byId.get(body.game); if (!game) fail(404, '找不到這個遊戲。');
      const receipt = pageId && PAGE_ID.test(body.requestId) ? `${owner}:${body.requestId}` : null;
      if (receipts.has(receipt)) return resume(receipts.get(receipt), socket, pageId);
      if (rooms.has(socket.data.code)) return hostState(ofHost(socket));
      if (socket.data.opening) fail(409, '正在建立房間。', { code: 'CREATING' });
      socket.data.opening = true;
      try {
        const set = await loadQuestionSet(String(body.setId || ''), owner);
        if (!socket.connected) return { ok: false };
        if (receipts.has(receipt)) return resume(receipts.get(receipt), socket, pageId);
        const rules = require(`./games/${game.id}`), settings = cleanSettings(game, body.settings);
        const room = { code: makeCode(), game, rules, set, settings, shared: rules.open(settings), fields: fields.open(rules, settings), phase: 'lobby', players: new Map(), news: [], newsId: 0, rushed: new Map(), createdAt: now(), startedAt: null, endsAt: null,
          owner, resumeKey: randomUUID(), receipt, hostSocket: null, hostName: String((owner && socket.request.session.studentName) || '老師').trim().slice(0, 30) || '老師' };
        rooms.set(room.code, room); if (receipt) receipts.set(receipt, room);
        attach(room, socket, pageId);
        return hostState(room);
      } finally { socket.data.opening = false; }
    },
    'host:resume'(socket, body) {
      const room = rooms.get(String(body.code || '')), owner = teacherOf(socket);
      if (!room || room.resumeKey !== body.resumeKey || (room.owner !== owner && !isPreview(socket))) fail(404, '找不到由你開啟的課堂。');
      return resume(room, socket, PAGE_ID.test(body.pageId) ? body.pageId : null);
    },
    'host:start'(socket) {
      const room = ofHost(socket);
      if (room.phase === 'playing') return { ok: true, ...timing(room) };
      if (room.phase !== 'lobby') fail(409, '房間狀態不正確。');
      if (!online(room).length) fail(409, '未有學生加入。');
      if (room.fields) { fields.seatAll(room, online(room)); fields.level(room); }       // while it still counts as waiting: arenas may still open
      room.phase = 'playing'; room.startedAt = now() + COUNTDOWN_MS; room.endsAt = room.startedAt + room.settings.minutes * 60_000;
      planEnd(room);
      tellFields(room);
      room.rules.start?.(room.shared, api(room), room);
      room.beat = setInterval(() => {
        const players = online(room);
        try { room.rules.tick?.(room.shared, api(room), room); } catch (error) { console.error('[arcade] tick', room.game.id, error); }
        // Classmates' positions are decoration: a late one is not worth sending again.
        if (!room.rules.peer) return; const rows = new Map(players.map(player => [player, room.rules.peer(player.state, player)]));
        if (!room.fields) return void (players.length > 1 && nsp.to(room.code).volatile.emit('room:peers', [...rows.values()]));
        // Each arena hears only about itself; the teacher's screen hears about all of them.
        for (const { id } of room.fields.list) { const here = players.filter(player => player.field === id); if (here.length) nsp.to(here.map(player => player.socketId)).volatile.emit('room:peers', here.map(player => rows.get(player))); }
        if (room.hostSocket) nsp.to(room.hostSocket).volatile.emit('room:peers', [...rows.values()]);
      }, room.rules.beat || 1000).unref();
      nsp.to(room.code).emit('room:start', timing(room)); toHost(room);
      return { ok: true, ...timing(room) };
    },
    'host:extend'(socket) {
      const room = ofHost(socket); if (room.phase !== 'playing' || room.endsAt - room.startedAt > 40 * 60_000) fail(409, '房間狀態不正確。');
      room.endsAt += 120_000; planEnd(room); nsp.to(room.code).emit('room:time', timing(room));
      return { ok: true, ...timing(room) };
    },
    'host:end'(socket) { const room = ofHost(socket); if (room.phase === 'lobby') fail(409, '房間狀態不正確。'); clearTimeout(room.endTimer); finish(room); return { ok: true }; },
    /** The whole picture for the classroom screen, when it starts and after it missed something. */
    'host:look'(socket, body) { const room = ofHost(socket), look = room.rules.look?.(room.shared, Number(body.field)) ?? null; room.hostField = look?.field; return { ok: true, look }; },
    'host:field'(socket, body) { const room = ofHost(socket); if (!room.fields || room.phase !== 'lobby') fail(409, '房間狀態不正確。'); fields.add(room, body.place); tellFields(room); return { ok: true, fields: fields.view(room) }; },
    'host:arrange'(socket, body) { const room = ofHost(socket); if (room.phase !== 'lobby') fail(409, '房間狀態不正確。'); fields.arrange(room, body); tellFields(room); toHost(room); return { ok: true, fields: fields.view(room) }; },
    'host:close'(socket) { close(ofHost(socket), '老師已關閉房間。'); return { ok: true }; },
  };

  // ------------------------------------------------------------------ pupils
  function seat(socket) {
    const room = rooms.get(socket.data.code), player = room?.players.get(socket.data.key);
    if (!player || player.socketId !== socket.id) fail(409, '你尚未加入這個房間。', { code: 'NOT_JOINED' });
    return { room, player };
  }
  const playing = room => { if (room.phase !== 'playing') fail(410, '老師尚未開始，或課堂已經結束。'); };
  function nextQuestion({ room, player }, body) {
    playing(room); const question = player.run.next(body.requestId, now());
    const index = player.run.active.index; if (!room.rushed.has(index)) room.rushed.set(index, new Set()); room.rushed.get(index).add(player.key);
    return { ok: true, question };
  }
  function answerQuestion({ room, player }, body) {
    if (room.phase !== 'closing') playing(room);
    const { index, repeated, ...result } = player.run.answer(String(body.token || ''), Number(body.choice), now());
    if (!repeated) { room.rules.answered?.(room.shared, player, result, api(room), room); hostSoon(room); }
    return { ok: true, ...result, correctCount: player.run.correct, answered: player.run.answered };
  }

  const playerActions = {
    'player:join'(socket, body) {
      const account = socket.request.session, preview = isPreview(socket) && !account?.studentId;
      if (!account?.studentId && !preview) fail(401, '請先登入平台。');
      const room = rooms.get(String(body.code || '').trim());
      if (!room || room.phase === 'ended') fail(404, '找不到這個房間，請重新選擇。', { code: 'NO_ROOM' });
      if (socket.data.role === 'host') fail(409, '房間狀態不正確。');
      const key = preview ? `p:${PREVIEW_ID.test(body.previewId) ? body.previewId : socket.id}` : `s:${account.studentId}`;
      const name = String((!preview && account.studentName) || body.name || '學生').trim().slice(0, 30) || '學生';
      if (socket.data.code && socket.data.code !== room.code) leave(socket);
      let player = room.players.get(key);
      if (!player) {
        if (room.players.size >= 60) fail(409, '房間已滿。');
        player = { key, name, joinedAt: now(), run: new QuestionRun(room.set, room.settings.seconds), score: 0, state: null, ready: false };
        player.state = room.rules.join(room.shared, room, player); room.players.set(key, player);
      } else if (player.socketId && player.socketId !== socket.id) {
        const other = nsp.sockets.get(player.socketId);
        if (other) { other.leave(room.code); other.data = {}; other.emit('player:replaced'); }
      }
      Object.assign(player, { socketId: socket.id, connected: true, ready: false, name });
      Object.assign(socket.data, { role: 'player', code: room.code, key }); socket.join(room.code);
      if (room.fields) { fields.back(room, player); if (player.field) tellFields(room); }
      toHost(room);
      return { ok: true, fields: fields.view(room), code: room.code, game: room.game.id, settings: room.settings, key, name, hostName: room.hostName, setTitle: room.set.title, shared: shared(room), mine: player.state, correct: player.run.correct, answered: player.run.answered, streak: player.run.streak, ...timing(room) };
    },
    'player:ready'(socket) { const { room, player } = seat(socket); player.ready = true; hostSoon(room); return { ok: true, ...timing(room) }; },
    /** Picks an arena and a team, opens a new arena (`add`), or takes any free seat (`any`). Nobody changes side once the game runs. */
    'player:field'(socket, body) {
      const { room, player } = seat(socket); if (!room.fields || !['lobby', 'playing'].includes(room.phase)) fail(409, '房間狀態不正確。');
      if (body.any) { if (!player.field) fields.seatAll(room, [player]); }
      else { if (room.phase === 'playing' && (player.field || body.add)) fail(409, '現在不能轉場。'); fields.join(room, player, body.add ? (fields.view(room).more || fail(409, '不能再加場了。'), fields.add(room, body.place).id) : body.id, body.team); }
      tellFields(room); hostSoon(room); return { ok: true, fields: fields.view(room) };
    },
    'player:leave'(socket) { leave(socket, true); return { ok: true }; },
    'question:next': (socket, body) => nextQuestion(seat(socket), body),
    'question:answer': (socket, body) => answerQuestion(seat(socket), body),
    'player:state'(socket, body) {
      const { room, player } = seat(socket); if (!['playing', 'closing'].includes(room.phase)) return { ok: false };
      const { score, ...state } = room.rules.clean(body, player.state, player, room);
      player.state = state; player.score = number(score); hostSoon(room);
      return { ok: true, ...(player.field ? { points: fields.points(room, player.field) } : {}) };
    },
    'game:act'(socket, body) {
      const seated = seat(socket); playing(seated.room);
      const out = seated.room.rules.act(seated.room.shared, seated.player, body, api(seated.room), seated.room); hostSoon(seated.room);
      return { ok: true, ...out };
    },
  };
  function leave(socket, forGood = false) {
    const room = rooms.get(socket.data.code), player = room?.players.get(socket.data.key);
    socket.data = {};
    if (!player || player.socketId !== socket.id) return;
    socket.leave(room.code); player.connected = false; player.ready = false; player.socketId = null;
    // Someone who only looked into the waiting room leaves no empty seat behind.
    if (forGood && room.phase === 'lobby') { room.players.delete(player.key); room.rules.forget?.(room.shared, player); }
    if (player.field) tellFields(room);
    toHost(room);
  }

  const LIMITS = { 'question:next': 6, 'question:answer': 6, 'player:state': 6, 'game:act': 10, 'player:field': 4 };
  nsp.on('connection', socket => {
    let second = 0; const counts = new Map();
    for (const [event, action] of Object.entries({ ...hostActions, ...playerActions })) socket.on(event, async (body, ack) => {
      const reply = typeof body === 'function' ? body : typeof ack === 'function' ? ack : () => {};
      try {
        const tick = Math.floor(Date.now() / 1000); if (tick !== second) { second = tick; counts.clear(); }
        const count = (counts.get(event) || 0) + 1; counts.set(event, count);
        if (count > (LIMITS[event] || 5)) fail(429, '請稍後再試。', { waitMs: 1000 });
        reply(await action(socket, body && typeof body === 'object' ? body : {}));
      } catch (error) {
        if (!error.expected && !error.statusCode) console.error('[arcade]', event, error);
        reply({ ok: false, status: error.status || error.statusCode || 500, code: error.code, waitMs: error.waitMs, message: error.expected || error.statusCode ? error.message : '暫時未能完成，請再試。' });
      }
    });
    // Steering in the games that run on the server: many small messages that need no reply.
    let heard = 0, inputs = 0;
    socket.on('game:input', body => {
      const room = rooms.get(socket.data.code), player = room?.players.get(socket.data.key), at = Date.now(); if (room?.phase !== 'playing' || !room.rules.input || player?.socketId !== socket.id) return;
      if (at - heard > 1000) { heard = at; inputs = 0; } if (++inputs > 16) return;
      try { room.rules.input(room.shared, player, body, api(room), room); } catch (error) { console.error('[arcade] input', error); }
    });
    socket.on('disconnect', () => {
      const room = rooms.get(socket.data.code);
      if (!room) return;
      if (socket.data.role !== 'host') return leave(socket);
      if (room.hostSocket !== socket.id) return;
      room.hostSocket = null;
      // Once a game is running it finishes by itself, so a dropped teacher does not end it for the class.
      room.graceTimer = setTimeout(() => { if (!room.hostSocket && room.phase === 'lobby') close(room, '老師已離開，房間已關閉。'); }, hostGraceMs).unref();
    });
  });

  // The same two question actions over plain requests, for a school network that lets a socket open and then stalls it.
  const router = express.Router();
  for (const [path, action] of [['/question', nextQuestion], ['/answer', answerQuestion]]) router.post(path, (req, res) => {
    try {
      const room = rooms.get(String(req.body?.code || '')), player = room?.players.get(`s:${req.session?.studentId}`);
      if (!req.session?.studentId) fail(401, '請先登入平台。');
      if (!player) fail(404, '找不到這個房間，請重新選擇。');
      res.set('Cache-Control', 'no-store').json(action({ room, player }, req.body));
    } catch (error) {
      if (!error.expected) console.error('[arcade]', path, error);
      res.status(error.status || 500).json({ ok: false, status: error.status || 500, code: error.code, waitMs: error.waitMs, message: error.expected ? error.message : '暫時未能完成，請再試。' });
    }
  });
  app.use('/api/arcade', router);

  const listSessions = id => [...rooms.values()].filter(room => room.game.id === id && ['lobby', 'playing'].includes(room.phase))
    .map(room => ({ code: room.code, hostName: room.hostName, phase: room.phase, players: online(room).length, setTitle: room.set.title }));
  return { listSessions, rooms };
};
