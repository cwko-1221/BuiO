const serverI18n = require('../../shared/server-i18n');
const { randomUUID } = require('crypto');
const { createStore, createCheckpoints } = require('./checkpoints');
const { packStrokes, pointCount } = require('./board-vectors');
const audience = require('../../shared/classroom-audience');
const { requireAuth, requireTeacher } = require('../../math-app/middleware/auth');

const MAX_BUZZER_DISPLAY_COUNT = 12;
const MIN_BUZZER_DURATION_SECONDS = 10;
const MAX_BUZZER_DURATION_SECONDS = 300;
const TEACHER_RECONNECT_GRACE_MS = 2 * 60 * 1000;

module.exports = function(io, app, {
  teacherReconnectGraceMs = TEACHER_RECONNECT_GRACE_MS,
  rosterProvider = audience.roster,
  enrollmentProvider = audience.currentStudentEnrollment,
  checkpointStore = createStore(), checkpointIntervalMs = 10000, repairIntervalMs = 8000,
} = {}) {
  // A room holds students who may have chosen different languages, so the
  // notice is rendered per socket rather than broadcast as one string.
  const notifyRoom = (roomId, message) => {
    for (const socket of io.sockets.adapter.rooms.get(roomId) || []) {
      const client = io.sockets.sockets.get(socket);
      if (!client) continue;
      const lang = serverI18n.resolveLang({ headers: client.handshake.headers });
      client.emit('error', lang === 'en-US' ? serverI18n.translate(message) : message);
    }
  };

  const rooms = new Map();
  const liveEpoch = randomUUID(); let liveClock = 0;
  const orders = (room,key) => { if (!room.liveOrders.has(key)) room.liveOrders.set(key,{student:0,teacher:0}); return room.liveOrders.get(key); };
  const checkpointOrder = snapshot => snapshot.liveOrder?.epoch === liveEpoch ? snapshot.liveOrder : {epoch:liveEpoch,student:0,teacher:0};
  const checkpoints = createCheckpoints(checkpointStore, { intervalMs: checkpointIntervalMs });
  const repairs = new Map();
  const generation = (room, key) => room.boardEpochs.get(key) || room.boardGeneration;
  function save(roomId, key) {
    const room = rooms.get(roomId); if (!room || !room.ownerId) return;
    checkpoints.put(roomId, 'room', { sessionId: room.sessionId, ownerId: room.ownerId,
      audienceRules: room.audienceRules, type: room.type, startTime: room.startTime,
      image: room.image, locked: room.locked, boardGeneration: room.boardGeneration,
      boardEpochs: [...room.boardEpochs] });
    if (key) checkpoints.put(roomId, key, { sessionId: room.sessionId, board: room.studentBoards.get(key) || null });
  }
  let loading;
  function ready() {
    if (!loading) loading = checkpoints.load().then(rows => {
      for (const row of rows.filter(r => r.part === 'room' && !r.payload.ended)) {
        const meta = row.payload;
        if (!meta.ownerId || !meta.sessionId || !meta.boardGeneration) continue;
        const room = getRoom(row.room);
        Object.assign(room, meta, { boardEpochs: new Map(meta.boardEpochs || []), teacherDisconnectedAt: Date.now() });
        for (const part of rows) if (part.room === row.room && part.part !== 'room' && part.payload.sessionId === meta.sessionId && part.payload.board) {
          const board = part.payload.board;
          if (board.protocol === 2) board.strokes = packStrokes(board.strokes);
          for (const key of ['imageData','baseImageData']) if (board[key]?.type === 'Buffer') board[key] = Buffer.from(board[key].data);
          room.studentBoards.set(part.part, board);
        }
        room.teacherReconnectTimer = setTimeout(() => endRoom(row.room, '老師連線中斷超過保留時間，課堂已關閉，請重新加入新課堂'), teacherReconnectGraceMs);
        room.teacherReconnectTimer.unref?.();
      }
    }).catch(error => { loading = null; throw error; });
    return loading;
  }
  io.httpServer?.once('close', () => {
    for (const timer of repairs.values()) clearTimeout(timer);
    for (const room of rooms.values()) { clearTimeout(room.teacherReconnectTimer); clearTimeout(room.buzzerTimer); }
    void checkpoints.close().catch(error => console.error('[WB] checkpoint close:', error.message));
  });
  app.use('/api/whiteboard', requireAuth);
  const fail = (message, status = 403) => { throw Object.assign(new Error(message), { status }); };
  const wrap = handler => async (req, res) => {
    try { await handler(req, res); }
    catch (error) { res.status(error.status || 503).json({ success: false, message: error.status ? error.message : '未能讀取課堂設定，請稍後重試。' }); }
  };

  function canSee(room, session, student) {
    if (!session?.studentId || !['teacher', 'student'].includes(session.role)) return false;
    if (!room.audienceRules.length || session?.role === 'teacher') return true;
    return session.role === 'student' && audience.matchesRules(student, room.audienceRules);
  }

  function requireOwner(room, session) {
    if (!room) fail('課堂已關閉，請重新開啟。', 404);
    if (session?.role !== 'teacher' || room.ownerId !== String(session.studentId)) fail('只可設定自己的課堂。');
  }

  function getRoom(roomId) {
    if (!rooms.has(roomId)) {
      rooms.set(roomId, {
        sessionId: randomUUID(), boardGeneration: randomUUID(), boardEpochs: new Map(), liveOrders: new Map(),
        teacherSocket: null,
        ownerId: null,
        audienceRules: [],
        teacherReconnectTimer: null,
        teacherDisconnectedAt: null,
        students: new Map(), // stable participant key -> { name, studentId, sockets: Set }
        studentSocketKeys: new Map(), // socket id -> stable participant key
        studentBoards: new Map(), // stable participant key -> last saved board snapshot
        image: null,
        type: 'whiteboard',
        locked: false,
        startTime: Date.now(),
        buzzer: null,
        buzzerTimer: null,
      });
    }
    return rooms.get(roomId);
  }

  function emitTeacherConnection(roomId, target = roomId, exclude = []) {
    const room = rooms.get(roomId);
    if (!room) return;
    const key = room.studentSocketKeys.get(target);
    io.to(target).except(exclude).emit('teacher-connection', {
      transportProbe: true,
      locked: room.locked,
      ...(key ? { boardGeneration: generation(room, key) } : {}),
      connected: !!room.teacherSocket,
      reconnecting: !!room.teacherReconnectTimer,
      reconnectUntil: room.teacherDisconnectedAt === null
        ? null
        : room.teacherDisconnectedAt + teacherReconnectGraceMs,
    });
  }

  function endRoom(roomId, message) {
    const room = rooms.get(roomId);
    if (!room) return;
    clearTimeout(room.teacherReconnectTimer);
    clearTimeout(room.buzzerTimer);
    rooms.delete(roomId);
    checkpoints.put(roomId, 'room', { ended: true, sessionId: room.sessionId });
    for (const key of room.studentBoards.keys()) checkpoints.put(roomId, key, { sessionId: room.sessionId, board: null });
    for (const [key,timer] of repairs) if (key.startsWith(JSON.stringify(roomId) + ':')) { clearTimeout(timer); repairs.delete(key); }
    io.to(roomId).emit('clear-board');
    notifyRoom(roomId, message);
  }

  /** Sets who may join and shows out connected pupils who no longer belong. */
  function applyAudience(roomId, room, rules, students) {
    room.audienceRules = rules;
    // Enforce the new scope for connected students too, while keeping saved
    // boards available if their accounts become eligible again later.
    const enrollments = new Map(students.map(student => [student.studentId, student]));
    for (const [key, participant] of room.students) {
      if (canSee(room, { role: 'student', studentId: participant.studentId }, enrollments.get(participant.studentId))) continue;
      for (const id of participant.sockets) {
        const client = io.sockets.sockets.get(id);
        if (client) {
          const lang = serverI18n.resolveLang({ headers: client.handshake.headers });
          client.emit('error', lang === 'en-US' ? serverI18n.translate('你不屬於這個課堂。') : '你不屬於這個課堂。');
          client.leave(roomId);
          room.studentSocketKeys.delete(id);
        }
      }
      room.students.delete(key);
    }
  }

  function emitStudentList(roomId) {
    const room = rooms.get(roomId);
    if (!room || !room.teacherSocket) return;
    const studentList = [];
    for (const [participantKey, participant] of room.students) {
      studentList.push({ socketId: participantKey, name: participant.name, studentId: participant.studentId || null, ...(participant.surface ? { surface: participant.surface } : {}) });
    }
    io.to(room.teacherSocket).emit('student-list', studentList);
  }

  function emitBoardSnapshot(roomId, participantKey, studentSocketId = null) {
    const room = rooms.get(roomId);
    const snapshot = room?.studentBoards.get(participantKey);
    if (!room || !snapshot) return;
    // Teachers render the finished PNG; only a returning student needs the
    // editable vector history and base image. PNG is already compressed.
    if (room.teacherSocket) io.to(room.teacherSocket).compress(false).emit('student-board-snapshot', {
      studentId: participantKey, ...teacherBoard(snapshot), boardGeneration: generation(room, participantKey),
    });
    if (studentSocketId) io.to(studentSocketId).compress(false).emit('student-board-snapshot', {
      studentId: participantKey, ...snapshot, liveOrder: checkpointOrder(snapshot), boardGeneration: generation(room, participantKey),
    });
  }

  function emitBoardSnapshotToSocket(roomId, participantKey, socketId) {
    const room=rooms.get(roomId);
    const snapshot = room?.studentBoards.get(participantKey);
    if (snapshot) io.to(socketId).compress(false).emit('student-board-snapshot', {
      studentId: participantKey, ...teacherBoard(snapshot), boardGeneration: generation(room, participantKey),
    });
  }


  function teacherBoard(snapshot) {
    return snapshot.protocol === 2
      ? { baseImageData: snapshot.baseImageData, strokes: snapshot.strokes, shapes: snapshot.shapes, liveOrder: checkpointOrder(snapshot) }
      : { imageData: snapshot.imageData, shapes: snapshot.shapes, liveOrder: checkpointOrder(snapshot) };
  }
  function repair(roomId, key, immediate) {
    const id = JSON.stringify(roomId) + ':' + key;
    if (immediate) { clearTimeout(repairs.get(id)); repairs.delete(id); emitBoardSnapshot(roomId, key); return; }
    if (repairs.has(id)) return;
    const timer = setTimeout(() => { repairs.delete(id); emitBoardSnapshot(roomId, key); }, repairIntervalMs);
    timer.unref?.(); repairs.set(id, timer);
  }

  function normalizeBoardShapes(shapes) {
    if (!Array.isArray(shapes)) return [];
    return shapes.slice(0, 500).filter((shape) => shape && typeof shape === 'object'
      && ['triangle', 'square', 'circle', 'parallelogram', 'diamond'].includes(shape.shape)
      && typeof shape.id === 'string' && shape.id.length <= 100
      && ['startX', 'startY', 'endX', 'endY'].every((key) => Number.isFinite(shape[key]) && Math.abs(shape[key]) <= 10)
      && typeof shape.color === 'string' && /^#[\da-f]{3,8}$/i.test(shape.color)
      && Number.isFinite(shape.size) && shape.size >= 0 && shape.size <= 100)
      .map(({ id, shape, startX, startY, endX, endY, color, size }) => ({ id, shape, startX, startY, endX, endY, color, size }));
  }

  function isPngSnapshot(value) {
    if (typeof value === 'string') return value.startsWith('data:image/png;base64,') && value.length <= 5_000_000;
    return Buffer.isBuffer(value) && value.length >= 8 && value.length <= 3_750_000
      && value.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  }

  function normalizeBoardStrokes(strokes) {
    if (!Array.isArray(strokes)) return [];
    let remainingPoints = 60_000;
    const normalized = [];
    for (const stroke of strokes.slice(-2_000)) {
      if (!stroke || typeof stroke !== 'object' || !Array.isArray(stroke.points) || remainingPoints <= 0) continue;
      const points = [];
      for (const point of stroke.points) {
        if (remainingPoints <= 0) break;
        if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)
          || Math.abs(point.x) > 10 || Math.abs(point.y) > 10) continue;
        points.push({ x: point.x, y: point.y });
        remainingPoints -= 1;
      }
      if (!points.length) continue;
      normalized.push({
        ...(typeof stroke.id === 'string' && stroke.id.length <= 100 ? {id:stroke.id} : {}),
        ...(Number.isFinite(stroke.surfaceWidth) && stroke.surfaceWidth > 0 && stroke.surfaceWidth <= 10000
          && Number.isFinite(stroke.surfaceHeight) && stroke.surfaceHeight > 0 && stroke.surfaceHeight <= 10000
          ? {surfaceWidth:stroke.surfaceWidth,surfaceHeight:stroke.surfaceHeight} : {}),
        color: typeof stroke.color === 'string' && /^#[\da-f]{3,8}$/i.test(stroke.color) ? stroke.color : '#111827',
        size: Number.isFinite(stroke.size) && stroke.size > 0 && stroke.size <= 100 ? stroke.size : 3,
        isEraser: stroke.isEraser === true,
        points,
      });
    }
    return normalized;
  }

  function buzzerSummary(round) {
    if (!round) return { roundId: null, active: false, endsAt: null, displayCount: null, responseCount: 0, serverNow: Date.now() };
    return {
      roundId: round.id,
      active: round.active,
      endsAt: round.endsAt,
      durationSeconds: round.durationSeconds,
      displayCount: round.displayCount,
      responseCount: round.responses.length,
      dismissed: round.dismissed,
      serverNow: Date.now(),
    };
  }

  function emitBuzzerState(roomId) {
    const room = rooms.get(roomId);
    if (!room) return;
    const summary = buzzerSummary(room.buzzer);
    io.to(roomId).emit('buzzer-update', summary);
    save(roomId);

    if (room.teacherSocket) {
      const teacher = io.sockets.sockets.get(room.teacherSocket);
      if (teacher) {
        const responses = room.buzzer?.responses.slice(0, room.buzzer.displayCount).map(response => ({
          ...response,
          verdict: room.buzzer.grades[response.socketId]?.verdict || null,
          coins: room.buzzer.grades[response.socketId]?.coins || 0,
        })) || [];
        teacher.emit('buzzer-teacher-state', {
          ...summary,
          showResults: !!room.buzzer && !room.buzzer.active && !room.buzzer.dismissed,
          submittedSocketIds: room.buzzer?.responses.map(response => response.socketId) || [],
          submittedStudentIds: room.buzzer?.responses.map(response => response.studentId).filter(Boolean) || [],
          responses,
        });
      }
    }

    for (const [participantKey, participant] of room.students) {
      const response = room.buzzer?.responses.find(item => item.socketId === participantKey);
      const grade = response ? room.buzzer.grades[response.socketId] : null;
      const submitted = !!response;
      const locked = !!room.buzzer && !room.buzzer.dismissed
        && (!room.buzzer.active || submitted);
      for (const socketId of participant.sockets) {
        io.to(socketId).emit('buzzer-player-state', {
          ...summary,
          submitted,
          locked,
          verdict: grade?.verdict || null,
          coins: grade?.coins || 0,
        });
      }
    }
  }

  function closeBuzzerRound(roomId, roundId) {
    const room = rooms.get(roomId);
    if (!room?.buzzer || room.buzzer.id !== roundId || !room.buzzer.active) return;
    room.buzzer.active = false;
    clearTimeout(room.buzzerTimer);
    room.buzzerTimer = null;
    emitBuzzerState(roomId);
  }

  // Room type lookup endpoint (used by whiteboard client)
  app.get('/api/classroom-audience/options', requireTeacher, wrap(async (_req, res) => {
    res.json({ success: true, ...await rosterProvider() });
  }));

  app.get('/api/whiteboard/sessions/:roomId/audience', requireTeacher, wrap(async (req, res) => {
    const room = rooms.get(req.params.roomId);
    requireOwner(room, req.session);
    res.json({ success: true, audienceRules: room.audienceRules, audienceLabel: audience.describeRules(room.audienceRules) });
  }));

  app.put('/api/whiteboard/sessions/:roomId/audience', requireTeacher, wrap(async (req, res) => {
    const roomId = req.params.roomId;
    const room = rooms.get(roomId);
    requireOwner(room, req.session);
    const rules = audience.normalizeRules(req.body?.audienceRules);
    const { students } = await rosterProvider();
    if (rules.length && !students.some(student => audience.matchesRules(student, rules))) fail('所選班級或組別沒有學生。', 400);
    if (rooms.get(roomId) !== room) fail('課堂已關閉，請重新開啟。', 404);
    applyAudience(roomId, room, rules, students);
    emitStudentList(roomId);
    const payload = { audienceRules: rules, audienceLabel: audience.describeRules(rules) };
    save(req.params.roomId);
    if (room.teacherSocket) io.to(room.teacherSocket).emit('room-audience', payload);
    res.json({ success: true, ...payload });
  }));

  app.get('/api/room-type/:roomId', requireAuth, wrap(async (req, res) => {
    await ready();
    const room = rooms.get(req.params.roomId);
    const student = room?.audienceRules.length && req.session?.role === 'student'
      ? await enrollmentProvider(req.session.studentId) : null;
    res.json(room && canSee(room, req.session, student) ? { exists: true, type: room.type } : { exists: false, type: null });
  }));

  // ========================================
  // 白板課堂 API (供 Portal 查詢)
  // ========================================
  async function listSessions(session) {
    await ready();
    const activeSessions = [];
    const restricted = session?.role === 'student' && [...rooms.values()].some(room => room.audienceRules.length);
    const student = restricted ? await enrollmentProvider(session.studentId) : null;
    for (const [roomId, room] of rooms.entries()) {
      if (!canSee(room, session, student)) continue;
      activeSessions.push({
        teacherId: roomId,
        teacherName: roomId,
        roomCode: roomId,
        startTime: room.startTime,
        active: !!room.teacherSocket || !!room.teacherReconnectTimer,
        teacherConnected: !!room.teacherSocket,
        audienceLabel: audience.describeRules(room.audienceRules),
      });
    }
    return activeSessions;
  }
  app.get('/api/whiteboard/sessions', wrap(async (req, res) => {
    res.json({ success: true, sessions: await listSessions(req.session) });
  }));

  app.post('/api/whiteboard/sessions/end', requireTeacher, wrap(async (req, res) => {
    await ready();
    const { roomId } = req.body || {};
    if (roomId) {
      const room = rooms.get(roomId);
      if (room) requireOwner(room, req.session);
      endRoom(roomId, '老師已結束課堂');
      await checkpoints.flush();
    }
    res.json({ success: true });
  }));

  io.use((socket, next) => {
    const session = socket.request.session;
    next(session?.studentId && ['teacher', 'student'].includes(session.role)
      ? undefined : new Error('請先登入'));
  });
  io.on('connection', (socket) => {
    console.log(`[WB] User connected: ${socket.id}`);

    socket.on('room:probe', ack => {
      if (typeof ack === 'function') ack({ ok: true });
    });

    socket.on('join-room', async ({ roomId, name, isTeacher, roomType, audienceRules, audienceChosen } = {}) => {
      try {
        await ready();
        if (!socket.connected) return;
        const session = socket.request.session || {};
        if (!session.studentId || !['teacher', 'student'].includes(session.role)) fail('請先登入。', 401);
        if (typeof roomId !== 'string' || !roomId.trim() || roomId.length > 100 || /[\x00-\x1f]/.test(roomId)) fail('課堂編號不正確。', 400);
        isTeacher = isTeacher === true;
        name = String(session.studentName || session.studentId).slice(0, 120);
        const existingRoom = rooms.get(roomId);
        if (isTeacher) {
          if (session.role !== 'teacher') fail('只可設定自己的課堂。');
          if (existingRoom?.ownerId && (session.role !== 'teacher' || existingRoom.ownerId !== String(session.studentId))) fail('只可設定自己的課堂。');
          if (!existingRoom && audienceRules !== undefined && audience.normalizeRules(audienceRules).length && session.role !== 'teacher') fail('請先以老師帳戶登入。');
        } else if (existingRoom?.audienceRules.length) {
          const student = session.role === 'student' ? await enrollmentProvider(session.studentId) : null;
          if (!socket.connected) return;
          if (rooms.get(roomId) !== existingRoom) fail('課堂已關閉，請重新開啟。', 404);
          if (!canSee(existingRoom, session, student)) fail('你不屬於這個課堂。');
        }
        // Classes chosen for a new lesson also count for a board that was never ended.
        let resumed = false;
        if (isTeacher && existingRoom && audienceChosen === true) {
          const rules = audience.normalizeRules(audienceRules);
          resumed = true;
          if (JSON.stringify(rules) !== JSON.stringify(existingRoom.audienceRules)) {
            const { students } = await rosterProvider();
            if (!socket.connected) return;
            if (rooms.get(roomId) !== existingRoom) fail('課堂已關閉，請重新開啟。', 404);
            applyAudience(roomId, existingRoom, rules, students);
          }
        }
        // Only teachers create rooms. A student reconnecting after an actual
        // end/expiry must not silently create an empty replacement classroom.
        if (!isTeacher && !rooms.has(roomId)) {
          const lang = serverI18n.resolveLang({ headers: socket.handshake.headers });
          const message = '老師尚未開啟課堂，或課堂已關閉';
          socket.emit('error', lang === 'en-US' ? serverI18n.translate(message) : message);
          return;
        }
        socket.join(roomId);
        socket.data.roomId = roomId;
        socket.data.name = name;
        socket.data.isTeacher = isTeacher;
        socket.data.role = socket.request.session?.role || null;
        socket.data.studentId = socket.data.role === 'student' && socket.request.session?.studentId
          ? String(socket.request.session.studentId)
          : null;
        console.log('[WB] Participant joined', { role: isTeacher ? 'teacher' : 'student' });
        const room = getRoom(roomId);
        const earlyRoomState = socket.handshake.auth?.transportRevision === 1;
        if (isTeacher) {
          if (!existingRoom) room.audienceRules = audience.normalizeRules(audienceRules);
          if (session.role === 'teacher') room.ownerId = String(session.studentId);
          clearTimeout(room.teacherReconnectTimer);
          room.teacherReconnectTimer = null;
          room.teacherDisconnectedAt = null;
          room.teacherSocket = socket.id;
          if (roomType) room.type = roomType;
          if (earlyRoomState) emitTeacherConnection(roomId, socket.id);
          if (room.image) socket.emit('room-image', room.image);
          emitStudentList(roomId);
          emitBuzzerState(roomId);
          for (const participantKey of room.studentBoards.keys()) emitBoardSnapshotToSocket(roomId, participantKey, socket.id);
          emitTeacherConnection(roomId, roomId, earlyRoomState ? [socket.id] : []);
          socket.emit('room-audience', { audienceRules: room.audienceRules, audienceLabel: audience.describeRules(room.audienceRules), ...(resumed ? { resumed } : {}) });
        } else {
          const participantKey = socket.data.studentId ? `student:${socket.data.studentId}` : `guest:${socket.id}`;
          socket.data.studentKey = participantKey;
          let participant = room.students.get(participantKey);
          if (!participant) {
            participant = { name, studentId: socket.data.studentId, sockets: new Set() };
            room.students.set(participantKey, participant);
          } else if (name) {
            participant.name = name;
          }
          participant.sockets.add(socket.id);
          room.studentSocketKeys.set(socket.id, participantKey);
          if (earlyRoomState) emitTeacherConnection(roomId, socket.id);
          emitStudentList(roomId);
          if (room.image) socket.emit('room-image', room.image);
          emitBuzzerState(roomId);
          emitBoardSnapshot(roomId, participantKey, socket.id);
          if (!earlyRoomState) emitTeacherConnection(roomId, socket.id);
        }
        save(roomId);
        if (isTeacher && !existingRoom) await checkpoints.flush();
        socket.emit(room.locked ? 'lock-board' : 'unlock-board');
        socket.to(roomId).emit('user-joined', { name, isTeacher });
      } catch (error) {
        const lang = serverI18n.resolveLang({ headers: socket.handshake.headers });
        const message = error.status ? error.message : '未能讀取課堂設定，請稍後重試。';
        socket.emit('error', lang === 'en-US' ? serverI18n.translate(message) : message);
      }
    });

    socket.on('buzzer-start', ({ displayCount, durationSeconds } = {}) => {
      const roomId = socket.data.roomId;
      const room = roomId ? rooms.get(roomId) : null;
      if (!socket.data.isTeacher || socket.data.role !== 'teacher' || room?.teacherSocket !== socket.id) {
        socket.emit('buzzer-error', '請以老師帳戶登入後使用搶答。');
        return;
      }
      const count = Number(displayCount);
      const duration = Number(durationSeconds);
      if (!Number.isInteger(count) || count < 1 || count > MAX_BUZZER_DISPLAY_COUNT
        || !Number.isInteger(duration) || duration < MIN_BUZZER_DURATION_SECONDS || duration > MAX_BUZZER_DURATION_SECONDS) {
        socket.emit('buzzer-error', '顯示人數須為 1–12 人，時間須為 10–300 秒。');
        return;
      }
      if (room.buzzer?.active) {
        socket.emit('buzzer-error', '目前已有一場搶答進行中。');
        return;
      }
      const now = Date.now();
      const round = {
        id: randomUUID(),
        active: true,
        startedAt: now,
        endsAt: now + duration * 1000,
        durationSeconds: duration,
        displayCount: count,
        responses: [],
        grades: {},
        dismissed: false,
      };
      room.buzzer = round;
      room.buzzerTimer = setTimeout(() => closeBuzzerRound(roomId, round.id), duration * 1000);
      emitBuzzerState(roomId);
    });

    socket.on('buzzer-press', () => {
      const roomId = socket.data.roomId;
      const room = roomId ? rooms.get(roomId) : null;
      const participantKey = room?.studentSocketKeys.get(socket.id);
      if (!room || socket.data.isTeacher || !participantKey) return;
      const round = room.buzzer;
      if (!round?.active || Date.now() >= round.endsAt) {
        if (round?.active) closeBuzzerRound(roomId, round.id);
        socket.emit('buzzer-error', '搶答時間已結束。');
        return;
      }
      const participant = room.students.get(participantKey);
      let response = round.responses.find(item => item.socketId === participantKey);
      if (!response) {
        response = {
          identity: participantKey,
          socketId: participantKey,
          studentId: participant?.studentId || null,
          name: participant?.name || '學生',
          rank: round.responses.length + 1,
          buzzedAt: Date.now(),
        };
        round.responses.push(response);
      }
      emitBuzzerState(roomId);
    });

    socket.on('buzzer-judge', ({ roundId, responseId, verdict, coins } = {}) => {
      const roomId = socket.data.roomId;
      const room = roomId ? rooms.get(roomId) : null;
      const round = room?.buzzer;
      if (!socket.data.isTeacher || socket.data.role !== 'teacher' || room?.teacherSocket !== socket.id
        || !round || round.id !== roundId || round.active) return;
      const response = round.responses.find(item => item.socketId === responseId
        && item.rank <= round.displayCount);
      if (!response || !['correct', 'wrong'].includes(verdict)) return;
      const amount = verdict === 'correct' ? Number(coins) : 0;
      if (!Number.isInteger(amount) || amount < 0 || amount > 10000) return;
      round.grades[response.socketId] = { verdict, coins: amount };
      const participant = room.students.get(response.socketId);
      for (const socketId of participant?.sockets || []) io.to(socketId).emit('buzzer-player-state', {
        ...buzzerSummary(round), submitted: true, locked: !round.dismissed, verdict, coins: amount,
      });
      emitBuzzerState(roomId);
    });

    socket.on('buzzer-dismiss', ({ roundId } = {}) => {
      const roomId = socket.data.roomId;
      const room = roomId ? rooms.get(roomId) : null;
      if (!socket.data.isTeacher || socket.data.role !== 'teacher' || room?.teacherSocket !== socket.id
        || !room.buzzer || room.buzzer.id !== roundId || room.buzzer.active) return;
      room.buzzer.dismissed = true;
      emitBuzzerState(roomId);
    });

    // The proportions of a pupil's board, so that the teacher sees it in the same shape.
    socket.on('board-surface', (data) => {
      const room = rooms.get(socket.data.roomId), participantKey = room?.studentSocketKeys.get(socket.id), participant = room?.students.get(participantKey);
      const width = data?.width, height = data?.height;
      if (!participant || ![width, height].every(n => Number.isFinite(n) && n > 0 && n <= 10000) || Math.max(width / height, height / width) > 10) return;
      participant.surface = { width, height };
      if (room.teacherSocket) io.to(room.teacherSocket).emit('board-surface', { studentId: participantKey, width, height });
    });

    socket.on('draw', (data) => {
      const roomId = socket.data.roomId;
      const room = roomId ? rooms.get(roomId) : null;
      const participantKey = room?.studentSocketKeys.get(socket.id);
      if (room?.teacherSocket && !socket.data.isTeacher && participantKey) {
        if (data.boardGeneration && data.boardGeneration !== generation(room, participantKey)) return;
        const order=++liveClock; orders(room,participantKey).student=order;
        // Students display their own board only. Broadcasting each pointer
        // movement to every classmate multiplied the live traffic by class size.
        io.to(room.teacherSocket).compress(false).emit('draw', {
          ...data, origin:'student', liveOrder:{epoch:liveEpoch,order},
          studentId: participantKey,
          studentName: room.students.get(participantKey)?.name || socket.data.name,
        });
      }
    });

    socket.on('teacher-draw', (data) => {
      const roomId = socket.data.roomId;
      const room = roomId ? rooms.get(roomId) : null;
      const participant = room?.students.get(data?.studentId);
      if (!socket.data.isTeacher || room?.teacherSocket !== socket.id || !participant) return;
      if (data.boardGeneration && data.boardGeneration !== generation(room, data.studentId)) return;
      const order=++liveClock; orders(room,data.studentId).teacher=order;
      const event={...data,origin:'teacher',liveOrder:{epoch:liveEpoch,order}};
      // Updated teachers match this acknowledgement to their optimistic edit.
      if(typeof data.eventId==='string')io.to(room.teacherSocket).emit('draw',event);
      for (const socketId of participant.sockets) io.to(socketId).emit('teacher-draw', event);
    });

    socket.on('teacher-board-sync', (data) => {
      const roomId = socket.data.roomId;
      const room = roomId ? rooms.get(roomId) : null;
      const isPngSnapshot = typeof data?.imageData === 'string'
        && data.imageData.startsWith('data:image/png;base64,')
        && data.imageData.length <= 5_000_000;
      const canSyncStudent = socket.data.isTeacher
        && room?.teacherSocket === socket.id
        && room.students.has(data?.studentId);

      if (canSyncStudent && isPngSnapshot) {
        room.studentBoards.set(data.studentId, {
          imageData: data.imageData,
          baseImageData: data.imageData,
          strokes: [],
          shapes: [],
        });
        room.boardEpochs.set(data.studentId, randomUUID());
        save(roomId, data.studentId);
        const participant = room.students.get(data.studentId);
        for (const socketId of participant.sockets) io.to(socketId).emit('teacher-board-sync', {
          version: data.version, boardGeneration: generation(room, data.studentId),
          imageData: data.imageData
        });
      }
    });

    socket.on('student-board-snapshot', (data, ack) => {
      const roomId = socket.data.roomId;
      const room = roomId ? rooms.get(roomId) : null;
      const participantKey = room?.studentSocketKeys.get(socket.id);
      if (room && !socket.data.isTeacher && participantKey && data?.protocol === 2) {
        const respond = value => { if (typeof ack === 'function') ack(value); };
        const previous = room.studentBoards.get(participantKey);
        if (data.boardGeneration !== generation(room, participantKey)) return respond({ success: false, needsReset: true, boardGeneration: generation(room, participantKey) });
        if (typeof data.epoch !== 'string' || data.epoch.length > 80 || !Number.isSafeInteger(data.seq) || data.seq < 1
          || !Number.isInteger(data.start) || data.start < 0 || !Array.isArray(data.strokes) || data.strokes.length > 2000) return respond({ success: false });
        if (previous?.epoch === data.epoch && data.seq <= previous.seq) return respond({ success: true });
        if (!data.replace && (previous?.epoch !== data.epoch || data.start > previous.strokes.length)) return respond({ success: false, needsReset: true });
        if (data.replace && (data.start !== 0 || !(data.baseImageData === null || isPngSnapshot(data.baseImageData)))) return respond({ success: false });
        const tail = packStrokes(normalizeBoardStrokes(data.strokes));
        if (tail.length !== data.strokes.length) return respond({ success: false });
        const strokes = [...(data.replace ? [] : previous.strokes.slice(0,data.start)), ...tail];
        if (strokes.length > 2000 || pointCount(strokes) > 60000) return respond({ success: false, needsReset: true });
        room.studentBoards.set(participantKey, { protocol: 2, epoch: data.epoch, seq: data.seq,
          imageData: null, baseImageData: data.replace ? data.baseImageData : previous.baseImageData,
          strokes, shapes: normalizeBoardShapes(data.shapes), liveOrder:{epoch:liveEpoch,
            student:orders(room,participantKey).student,
            teacher:data.teacherEpoch===liveEpoch && Number.isSafeInteger(data.teacherOrder) ? Math.max(0,Math.min(data.teacherOrder,orders(room,participantKey).teacher)) : 0} });
        save(roomId, participantKey); repair(roomId, participantKey, data.replace);
        return respond({ success: true });
      }
      if (!room || socket.data.isTeacher || !participantKey || !isPngSnapshot(data?.imageData)) {
        if (typeof ack === 'function') ack({ success: false });
        return;
      }

      const hasVectorState = Array.isArray(data.strokes)
        && (data.baseImageData === null
          || isPngSnapshot(data.baseImageData));
      room.studentBoards.set(participantKey, {
        imageData: data.imageData,
        baseImageData: hasVectorState ? data.baseImageData : data.imageData,
        strokes: hasVectorState ? normalizeBoardStrokes(data.strokes) : [],
        shapes: normalizeBoardShapes(data.shapes),
      });
      // Keep the teacher's offscreen board aligned with the last completed
      // student edit; other tabs restore the snapshot when they join.
      save(roomId, participantKey);
      emitBoardSnapshot(roomId, participantKey);
      if (typeof ack === 'function') ack({ success: true });
    });

    socket.on('student-clear', () => {
      const roomId = socket.data.roomId;
      const room = roomId ? rooms.get(roomId) : null;
      const participantKey = room?.studentSocketKeys.get(socket.id);
      if (roomId && !socket.data.isTeacher && participantKey) {
        room.studentBoards.delete(participantKey);
        room.liveOrders.delete(participantKey);
        save(roomId, participantKey);
        if (room.teacherSocket) io.to(room.teacherSocket).emit('student-clear', {
          studentId: participantKey, studentName: socket.data.name,
        });
      }
    });

    socket.on('clear-board', () => {
      const roomId = socket.data.roomId;
      const room = roomId ? rooms.get(roomId) : null;
      if (roomId && socket.data.isTeacher && room?.teacherSocket === socket.id) {
        const keys = [...room.studentBoards.keys()];
        room.studentBoards.clear();
        room.liveOrders.clear();
        room.boardGeneration = randomUUID(); room.boardEpochs.clear();
        save(roomId); for (const key of keys) save(roomId, key);
        io.to(roomId).emit('clear-board', { boardGeneration: room.boardGeneration });
      }
    });

    socket.on('lock-board', () => {
      const roomId = socket.data.roomId;
      const room = rooms.get(roomId);
      if (!socket.data.isTeacher || room?.teacherSocket !== socket.id) return;
      room.locked = true;
      save(roomId);
      io.to(roomId).emit('lock-board');
    });

    socket.on('unlock-board', () => {
      const roomId = socket.data.roomId;
      const room = rooms.get(roomId);
      if (!socket.data.isTeacher || room?.teacherSocket !== socket.id) return;
      room.locked = false;
      save(roomId);
      io.to(roomId).emit('unlock-board');
    });

    socket.on('upload-image', (imageData) => {
      const roomId = socket.data.roomId;
      const room = rooms.get(roomId);
      if (!socket.data.isTeacher || room?.teacherSocket !== socket.id) return;
      if (typeof imageData !== 'string' || !/^data:image\/(png|jpeg|webp);base64,/.test(imageData) || imageData.length > 5000000) return;
      room.image = imageData;
      save(roomId);
      socket.to(roomId).emit('room-image', imageData);
      socket.emit('image-uploaded', true);
    });

    socket.on('disconnect', (reason) => {
      const roomId = socket.data.roomId;
      if (!roomId) return;
      const room = rooms.get(roomId);
      if (!room) return;

      if (socket.data.isTeacher && room.teacherSocket === socket.id) {
        // A transport timeout is not an instruction to end the lesson. Keep
        // the same room and board state while the teacher reconnects.
        room.teacherSocket = null;
        room.teacherDisconnectedAt = Date.now();
        room.teacherReconnectTimer = setTimeout(() => {
          // A replaced room or a newer teacher connection must not be expired
          // by an old socket's timer.
          if (rooms.get(roomId) !== room || room.teacherSocket) return;
          endRoom(roomId, '老師連線中斷超過保留時間，課堂已關閉，請重新加入新課堂');
        }, teacherReconnectGraceMs);
        room.teacherReconnectTimer.unref?.();
        emitTeacherConnection(roomId);
        console.log(`[WB] Teacher disconnected (${reason}); retaining room for reconnect: ${roomId}`);
        return;
      }

      const participantKey = room.studentSocketKeys.get(socket.id);
      room.studentSocketKeys.delete(socket.id);
      const participant = participantKey ? room.students.get(participantKey) : null;
      participant?.sockets.delete(socket.id);
      if (participantKey && participant && participant.sockets.size === 0) room.students.delete(participantKey);
      emitStudentList(roomId);
      if (!room.teacherSocket && !room.teacherReconnectTimer && room.students.size === 0) rooms.delete(roomId);
      socket.to(roomId).emit('user-left', { name: socket.data.name });
    });
  });
  return { listSessions, ready, flush: () => checkpoints.flush(), rooms };
};
