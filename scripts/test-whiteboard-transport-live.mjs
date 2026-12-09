import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as pause } from 'node:timers/promises';
import cookieSession from 'cookie-session';
import express from 'express';
import { chromium, webkit } from 'playwright';
import { Server } from 'socket.io';
import registerWhiteboard from '../whiteboard-app/server/socket.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = path.resolve(root, process.env.WHITEBOARD_TRANSPORT_DIST || 'whiteboard-app/client/dist');
const app = express();
const session = cookieSession({ name: 'qa', keys: ['local-whiteboard-transport-fixture'] });
app.use(session);
app.get('/fixture/sign-in/:id', (req, res) => {
    const id = req.params.id;
    req.session = { studentId: id, studentName: id, role: id.startsWith('T') ? 'teacher' : 'student' };
    res.status(204).end();
});
app.get('/api/pet/teacher/roster', (_req, res) => res.json({ students: [] }));
app.use('/shared', express.static(path.join(root, 'shared'), { dotfiles: 'allow' }));
app.use('/whiteboard', express.static(dist, { dotfiles: 'allow' }));
app.use('/whiteboard', (_req, res) => res.sendFile(path.join(dist, 'index.html'), { dotfiles: 'allow' }));
const server = createServer(app);
const io = new Server(server, { pingInterval: 4000, pingTimeout: 20000 });
io.engine.use(session);
const whiteboard = registerWhiteboard(io, app, {
    checkpointStore: null, teacherReconnectGraceMs: 18000, rosterProvider: async () => ({ students: [], classes: [] }),
});
const wireEvents = [];
const deferredJoin = new Map();
io.on('connection', socket => {
    const account = socket.request.session.studentId;
    wireEvents.push({ account, event: 'connect', transport: socket.conn.transport.name, auth: socket.handshake.auth.transportRevision });
    socket.use(([event], next) => {
        if (event === 'join-room' && deferredJoin.has(account)) {
            deferredJoin.get(account).then(() => next());
        } else next();
    });
    socket.onAny(event => wireEvents.push({ account, event, transport: socket.conn.transport.name }));
});

const waitUntil = async (predicate, title, timeout = 10000) => {
    const start = Date.now();
    while (!await predicate()) {
        assert.ok(Date.now() - start < timeout, title);
        await pause(25);
    }
};
const ink = async (page, row) => {
    await page.evaluate(y => {
        const canvas = document.querySelector('canvas[class*="_canvas_"]');
        const rect = canvas.getBoundingClientRect();
        for (const [type, x, buttons] of [['pointerdown', .15, 1], ['pointermove', .5, 1], ['pointerup', .75, 0]]) {
            canvas.dispatchEvent(new PointerEvent(type, {
                bubbles: true, cancelable: true, pointerId: 8, pointerType: 'pen', isPrimary: true,
                buttons, clientX: rect.left + x * rect.width, clientY: rect.top + y * rect.height,
            }));
        }
    }, row);
};

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
try {
    for (const [engine, type] of [['WebKit', webkit], ['Chromium', chromium]]) {
        if (process.env.WHITEBOARD_TRANSPORT_ENGINE && engine.toLowerCase() !== process.env.WHITEBOARD_TRANSPORT_ENGINE) continue;
        const browser = await type.launch();
        try {
            const roomId = engine.toLowerCase();
            const teacherId = 'T-' + roomId, pupilId = 'S-' + roomId, pupilKey = 'student:' + pupilId;
            const teacherContext = await browser.newContext({ baseURL: base, viewport: { width: 1280, height: 900 } });
            const pupilContext = await browser.newContext({ baseURL: base, viewport: { width: 1024, height: 768 }, hasTouch: true });
            for (const [context, account] of [[teacherContext, teacherId], [pupilContext, pupilId]]) {
                assert.equal((await context.request.get('/fixture/sign-in/' + account)).status(), 204);
                await context.addInitScript(() => {
                    let hidden = false;
                    Object.defineProperty(document, 'visibilityState', { get: () => hidden ? 'hidden' : 'visible' });
                    window.fixtureVisibility = value => { hidden = value; document.dispatchEvent(new Event('visibilitychange')); };
                    window.fixturePageCache = type => window.dispatchEvent(new PageTransitionEvent(type, { persisted: true }));
                });
            }
            const teacher = await teacherContext.newPage(), pupil = await pupilContext.newPage();
            const browserErrors = [];
            for (const page of [teacher, pupil]) page.on('pageerror', error => browserErrors.push(error.message));
            let blockTeacherWrites = false, teacherWebSockets = 0;
            await teacher.routeWebSocket('**/socket.io/**', socket => {
                teacherWebSockets++;
                const remote = socket.connectToServer();
                socket.onMessage(message => {
                    if (!blockTeacherWrites) remote.send(message);
                });
            });
            let pupilWebSockets = 0, firstPupilSocket, dropPupilPings = false;
            await pupil.routeWebSocket('**/socket.io/**', socket => {
                pupilWebSockets++;
                // First upgrade completes in the browser but never returns OPEN.
                if (pupilWebSockets === 1) firstPupilSocket = socket;
                else {
                    const remote = socket.connectToServer();
                    remote.onMessage(message => {
                        if (!dropPupilPings || message !== '2') socket.send(message);
                    });
                }
            });

            const room = () => whiteboard.rooms.get(roomId);
            const recorded = (account, event) => wireEvents.filter(row => row.account === account && row.event === event);
            await teacher.goto('/whiteboard/class-teacher?room=' + roomId);
            await teacher.getByRole('button', { name: '🔒 Lock', exact: true }).waitFor();
            await waitUntil(() => room()?.teacherSocket &&
                io.sockets.sockets.get(room().teacherSocket).conn.transport.name === 'websocket'
                && recorded(teacherId, 'join-room').length === 1, 'teacher enters over WebSocket');
            const initialTeacherSocket = room().teacherSocket;
            const originalSession = room().sessionId;
            await pupil.goto('/whiteboard/class-student?room=' + roomId + '&name=' + pupilId);
            await pupil.locator('canvas[class*="_canvas_"]').waitFor({ state: 'visible' });
            await waitUntil(() => room().students.has(pupilKey), 'student enters even though WebSocket never sends OPEN');
            assert.equal(pupilWebSockets, 1, 'switches transport instead of repeating the stalled WebSocket');
            assert.ok(firstPupilSocket);
            assert.equal(recorded(pupilId, 'join-room')[0]?.transport, 'polling');
            await ink(pupil, .30);
            await waitUntil(() => room().studentBoards.get(pupilKey)?.strokes?.length === 1, 'initial ink checkpoint');

            // Hold outgoing frames only; incoming server PINGs still reach
            // WebKit, so probing the application round-trip matters here.
            let releaseTeacherJoin;
            deferredJoin.set(teacherId, new Promise(done => { releaseTeacherJoin = done; }));
            blockTeacherWrites = true;
            await teacher.evaluate(() => { fixtureVisibility(true); fixtureVisibility(false); });
            await waitUntil(() => recorded(teacherId, 'join-room').length === 2, 'a foreground probe detects the half-open connection');
            const lock = teacher.getByRole('button', { name: '🔒 Lock', exact: true });
            assert.equal(await lock.isEnabled(), false, 'room controls remain disabled until the server confirms rejoin');
            await lock.evaluate(button => button.dispatchEvent(new MouseEvent('click', { bubbles: true })));
            assert.equal(recorded(teacherId, 'lock-board').length, 0, 'stale controls are never buffered into the new connection');
            deferredJoin.delete(teacherId);
            blockTeacherWrites = false;
            releaseTeacherJoin();
            await waitUntil(() => room().teacherSocket && room().teacherSocket !== initialTeacherSocket && lock.isEnabled(),
                'teacher automatically restores the original classroom');
            assert.equal(room().sessionId, originalSession);
            assert.equal(recorded(teacherId, 'join-room')[1]?.transport, 'polling');
            assert.equal(teacherWebSockets, 1);
            await lock.click();
            await teacher.getByRole('button', { name: '🔓 Unlock', exact: true }).waitFor();
            assert.equal(room().locked, true, 'lock button updates after server confirmation');
            await pupil.getByText('Board Locked by Teacher', { exact: true }).waitFor();
            await teacher.getByRole('button', { name: '🔓 Unlock', exact: true }).click();
            await waitUntil(() => !room().locked, 'room unlocked');
            await pupil.getByText('Board Locked by Teacher', { exact: true }).waitFor({ state: 'hidden' });

            await pupil.evaluate(() => fixturePageCache('pagehide'));
            await waitUntil(() => !room().students.has(pupilKey), 'BFCache releases the polling namespace');
            await ink(pupil, .65);
            await pupil.evaluate(() => fixturePageCache('pageshow'));
            await waitUntil(() => room().studentBoards.get(pupilKey)?.strokes?.length === 2,
                'student rejoins and uploads the local ink without erasing the first stroke');
            assert.equal(recorded(pupilId, 'join-room')[1]?.transport, 'websocket');
            assert.equal(room().sessionId, originalSession);
            // The native transport remains open, without any incoming PING.
            // Active classroom clients should change transport before the
            // production Engine.IO heartbeat deadline, even without tab events.
            dropPupilPings = true;
            await waitUntil(() => recorded(pupilId, 'join-room').length === 3,
                'visible heartbeat watchdog reopens the socket before it times out', 18000);
            assert.equal(recorded(pupilId, 'join-room')[2]?.transport, 'polling');
            assert.equal(room().studentBoards.get(pupilKey).strokes.length, 2);
            assert.ok(wireEvents.filter(row => row.event === 'connect').every(row => row.auth === 1));
            assert.deepEqual(browserErrors, []);
            console.log(`${engine}: direct WS, absent OPEN → polling, half-open foreground recovery, authoritative controls, BFCache/rejoin, two ink checkpoints and visible heartbeat recovery.`);
        } finally {
            deferredJoin.clear();
            await browser.close();
        }
    }
} finally {
    await io.close();
}
