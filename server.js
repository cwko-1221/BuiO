'use strict';

const express = require('express');
const { assetStatic: privateStatic } = require('./shared/asset-static');
const { assetStatic, edgePolicy, publicFile } = require('./cdn-policy.cjs');
const { guardedDocument, recoveryDocument } = require('./shared/boot-recovery');
const session = require('cookie-session');
const cors = require('cors');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { createServer } = require('http');
const { Server } = require('socket.io');
const compression = require('compression');
const { version: APP_VERSION } = require('./package.json');

const config = require('./config');
const serverI18n = require('./shared/server-i18n');
const db = require('./db');                  // JSON seed-on-boot side effect (json mode only)
const { queryWithDeadline, close: closePool } = require('./math-app/db/database');
const { requests } = require('./shared/request-metrics');
const { createHttpDurationMetrics, httpMetricGroup, countResponseBody } = require('./shared/http-duration-metrics');
const { createNetworkIncidents, uuid: traceIdPattern } = require('./shared/network-incidents.cjs');
const { observeSocketHealth } = require('./shared/socket-health');

const app = express();
const PORT = config.port;
const httpMetrics = createHttpDurationMetrics();
const { createSiteRoute } = require('./shared/site-route.cjs');
const incidents = createNetworkIncidents();
const site = createSiteRoute(config.siteDomain);
const siteMove = require('./shared/site-move.cjs').createSiteMove({ domain: config.siteDomain, from: config.moveFromHosts });
setInterval(() => {
  const report = httpMetrics.drain();
  if (report) console.info('[http-duration]', JSON.stringify(report));
}, 60_000).unref();

// ----------------------------------------------------------------
// Middleware
// ----------------------------------------------------------------
// Start before body parsing so a stalled upload is included in request timing.
// Give every request a safe correlation id. Request bodies,
// query strings and cookies are intentionally excluded because they may contain
// student identifiers or credentials. Login requests are always logged; APIs and
// main documents are logged when slow, on server errors, or in the sample.
let shuttingDown = false;
// While a deploy drains this instance, finish the current response but stop
// keep-alive reuse so the browser's next request reaches the new instance.
app.use((_req, res, next) => { if (shuttingDown) res.setHeader('Connection', 'close'); next(); });

app.use(edgePolicy);

// A private endpoint can look like a static file to a CDN (photos, reports,
// exports). Keep this separate from browser caching and before session redirects.
function privateEdge(_req, res, next) {
  res.set('Cloudflare-CDN-Cache-Control', 'no-store');
  next();
}
app.use(['/api', '/health', '/whiteboard', '/report-app', '/report.html', '/science-inquiry'], privateEdge);

// Memory watchdog. The instance was once killed at its 512 MB limit and the
// logs had expired before anyone could see why. When resident memory crosses
// the threshold, log which kinds of request were in flight (coarse route only:
// identifiers are masked, no bodies or queries), at most once a minute.
const inflight = new Map();
let inflightSeq = 0;
const memoryAlertBytes = (Number(process.env.MEMORY_ALERT_MB) || 400) * 1024 * 1024;
let lastMemoryAlert = 0;
app.use((req, res, next) => {
  const id = ++inflightSeq;
  const route = req.path.split('/').slice(0, 4).join('/').replace(/[0-9a-f]{8}-[0-9a-f-]{27,}|\d{3,}/gi, ':id') || '/';
  inflight.set(id, { route: req.method + ' ' + route, started: Date.now() });
  const done = () => inflight.delete(id);
  res.once('finish', done); res.once('close', done);
  next();
});
setInterval(() => {
  const usage = process.memoryUsage();
  if (usage.rss < memoryAlertBytes || Date.now() - lastMemoryAlert < 60_000) return;
  lastMemoryAlert = Date.now();
  const routes = {};
  let oldestMs = 0;
  for (const { route, started } of inflight.values()) {
    routes[route] = (routes[route] || 0) + 1;
    oldestMs = Math.max(oldestMs, Date.now() - started);
  }
  const mb = bytes => Math.round(bytes / 1048576);
  console.warn('[memory]', JSON.stringify({
    rssMb: mb(usage.rss), heapUsedMb: mb(usage.heapUsed), externalMb: mb(usage.external), arrayBuffersMb: mb(usage.arrayBuffers),
    inflight: inflight.size, oldestMs, sockets: io.engine?.clientsCount ?? null,
    routes: Object.fromEntries(Object.entries(routes).sort((a, b) => b[1] - a[1]).slice(0, 10)),
  }));
}, 5_000).unref();

app.use((req, res, next) => {
  const isApiRequest = req.path.startsWith('/api/');
  const eventStream = req.path.startsWith('/api/buzzer/sessions/') && req.path.endsWith('/events');
  const traceId = isApiRequest && (req.get('X-BuiO-Request-ID') || (eventStream && req.query.trace));
  const traced = typeof traceId === 'string' && traceIdPattern.test(traceId);
  const requestId = traced ? traceId : crypto.randomUUID();
  const started = process.hrtime.bigint();
  req.requestId = requestId;
  const metrics = { requestId, sqlCount: 0, sqlMs: 0, poolWaitMs: 0, phases: {} };
  res.setHeader('X-Request-ID', requestId);
  const writeHead = res.writeHead;
  res.writeHead = function (...args) {
    if (record && !res.headersSent) {
      record.headersMs = Math.round(Number(process.hrtime.bigint() - started) / 1e6);
      record.state = 'headers-sent';
    }
    if (!res.headersSent) res.setHeader('Server-Timing', 'app;dur=' + (Number(process.hrtime.bigint() - started) / 1e6).toFixed(1) +
      (isNavigation ? ', requestid;desc="' + requestId + '"' : ''));
    return writeHead.apply(this, args);
  };

  const metricGroup = httpMetricGroup(req.path, req.path.startsWith('/pet/assets/') ? req.query.quality : undefined);
  const body = metricGroup && countResponseBody(req, res);
  const isNavigation = metricGroup?.startsWith('page:') || req.get('Sec-Fetch-Dest') === 'document' || req.get('Accept')?.includes('text/html');
  const isLoginRequest = req.path === '/api/auth/login';
  const safePath = req.path.startsWith('/api/room-type/') ? '/api/room-type/:roomId' : isLoginRequest
    ? req.path
    : req.path.split('/').slice(0, 4).join('/') || '/';
  req.logPath = safePath;
  const record = traced || isNavigation ? { receivedAt: Date.now(), state: 'received', group: metricGroup, method: req.method } : null;
  if (record) incidents.remember(requestId, record);
  function timings() {
    const phases = { ...metrics.phases };
    if (metrics.passwordQueuedAt !== undefined) phases.passwordQueue = (metrics.passwordStartedAt ?? performance.now()) - metrics.passwordQueuedAt;
    if (metrics.passwordStartedAt !== undefined && phases.passwordWork === undefined) phases.passwordWork = performance.now() - metrics.passwordStartedAt;
    return { sqlCount: metrics.sqlCount, sqlMs: Math.round(metrics.sqlMs), poolWaitMs: Math.round(metrics.poolWaitMs),
      phases: Object.fromEntries(Object.entries(phases).map(([key, value]) => [key, Math.round(value)])) };
  }

  res.on('finish', () => {
    if (!metricGroup && !isApiRequest && !isNavigation) return;
    const elapsedMs = Number(process.hrtime.bigint() - started) / 1e6;
    if (record) Object.assign(record, { state: 'finished', route: typeof req.route?.path === 'string' ? req.route.path : undefined,
      status: res.statusCode, durationMs: Math.round(elapsedMs), ...timings() });
    const workMs = Math.max(0, elapsedMs - (res.locals.expectedWaitMs || 0));
    if (metricGroup) httpMetrics.record(metricGroup, workMs, res.statusCode, body());
    if (!isApiRequest && !isNavigation) return;
    const durationMs = Math.round(elapsedMs);
    const rate = Number(process.env.REQUEST_METRICS_SAMPLE_RATE ?? '0.02');
    const homeworkRejected = safePath === '/api/homework/records' && ['POST', 'PUT'].includes(req.method) && res.statusCode >= 400;
    // Keep final submissions traceable even if the client reports the failure
    // after a deployment has replaced the in-memory correlation map.
    const submission = traced && ((safePath === '/api/homework/records' && ['POST', 'PUT'].includes(req.method))
      || (safePath === '/api/quiz/submit' && req.method === 'POST'));
    if (isLoginRequest || submission || homeworkRejected || res.statusCode >= 500 || workMs >= 1000 || Math.random() < Math.max(0, Math.min(1, rate || 0))) {
      console.log('[request]', JSON.stringify({
        requestId,
        method: req.method,
        path: safePath,
        status: res.statusCode,
        ...(homeworkRejected ? { failureCode: res.locals.homeworkFailure || 'HOMEWORK_REQUEST_REJECTED' } : {}),
        durationMs,
        responseBytes: Number(res.getHeader('Content-Length')) || null,
        ...timings(),
      }));
    }
  });

  res.on('close', () => {
    if (res.writableFinished) return;
    if (metricGroup) httpMetrics.record(metricGroup, 0, null, body());
    if (!isApiRequest && !isNavigation) return;
    const durationMs = Math.round(Number(process.hrtime.bigint() - started) / 1e6);
    if (record) Object.assign(record, { state: 'aborted', route: typeof req.route?.path === 'string' ? req.route.path : undefined, durationMs, ...timings() });
    console.warn('[request]', JSON.stringify({
      event: 'aborted',
      requestId,
      method: req.method,
      path: safePath,
      durationMs,
      ...timings(),
    }));
  });

  requests.run(metrics, next);
});

// Compress text assets on the way out; already-compressed WebP/audio are skipped by the middleware.
// Rapier's large physics WASM is served from its build-time Brotli sidecar below, with gzip as fallback.
app.use(compression());
app.use(require('./shared/app-client.cjs').layout); // the app's phone layout; the website is untouched
// Ahead of the diagnostics router, so a page whose own connection is stuck can
// still deliver its report through the paired hostname.
app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);                     // same-origin / curl
    if (!config.isProd) return cb(null, true);              // dev: anything
    if (config.cors.origins.includes(origin)) return cb(null, true);
    cb(new Error(`CORS: origin ${origin} not allowed`));
  },
  credentials: true,
  exposedHeaders: ['Retry-After', 'X-Request-ID'],
  maxAge: 600,
}));
app.use('/api/diagnostics/network', incidents.router);
app.use(express.json({ limit: '16mb' }));
app.use(express.urlencoded({ extended: true }));
app.set('trust proxy', 1);

const sessionOptions = {
  keys: [config.session.secret],
  maxAge: config.session.maxAge,
  secure: config.session.secure,
  httpOnly: true,
  sameSite: 'lax',
};
const hostSession = session({ name: 'session', ...sessionOptions });
// A separate name: a browser holding an older single-host "session" cookie would
// send both, and the stale one could win.
const siteSession = session({ name: 'buio_session', domain: config.siteDomain, ...sessionOptions });
const sessionMiddleware = (req, res, next) => (site.paired(req) ? siteSession : hostSession)(req, res, next);
app.use(sessionMiddleware);
app.use(siteMove.middleware);
app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });

// Closed modules: old links, bookmarks and queued background writes cannot reach
// them. An administrator opens and closes them on the Admin page.
const moduleAccess = require('./shared/module-access');
app.use(moduleAccess.middleware);
app.use('/api', (req, res, next) => {
  const expectedAccount = req.get('X-BuiO-Account');
  if (expectedAccount && !['GET','HEAD','OPTIONS'].includes(req.method) && req.session?.studentId !== expectedAccount) {
    return res.status(403).json({ success: false, code: 'ACCOUNT_CHANGED', message: '登入帳戶已變更，請重新載入。' });
  }
  next();
});

// Every route below answers in Chinese. When the reader has chosen English,
// swap the known message strings on the way out rather than at each call site.
app.use(require('./shared/server-i18n').middleware);

const { requireAuth, requireTeacher, requireAdminUnlocked } = require('./math-app/middleware/auth');
require('./legal/retention.cjs').mount(app);

// ----------------------------------------------------------------
// API routes (math app)
// ----------------------------------------------------------------
app.use('/api/auth', require('./math-app/routes/auth'));
app.use('/api/quiz', require('./math-app/routes/quiz'));
app.use('/api/stats', require('./math-app/routes/stats'));

// Open or close one module (unlocked Admin only)
app.put('/api/platform/modules/:id', requireTeacher, requireAdminUnlocked, async (req, res, next) => {
  try {
    if (!moduleAccess.IDS.includes(req.params.id) || typeof req.body?.hidden !== 'boolean') {
      return res.status(400).json({ success: false, message: '模組設定不正確。' });
    }
    await moduleAccess.setHidden(req.params.id, req.body.hidden);
    console.log('[modules]', JSON.stringify({ event: req.body.hidden ? 'closed' : 'opened', module: req.params.id }));
    res.json({ success: true, hiddenModules: moduleAccess.hiddenFor(req) });
  } catch (error) { next(error); }
});

// Multiplication table check list (teacher-only)
app.use('/api/multiplication-checklist', require('./multiplication-app/routes/checklist'));

// Missing-homework module
app.use('/api/homework', require('./homework-app/routes/homework'));

// Online homework: teachers set questions (optionally with Cloudflare AI), pupils answer at home
app.use('/api/online-homework', require('./online-homework-app/routes'));

// AI chat for teachers (Cloudflare Workers AI)
app.use('/api/ai-chat', require('./ai-chat-app/routes'));
app.use('/api/platform/ai-rules', require('./ai-chat-app/routes').admin);

// Games teachers made with the AI chat and gave to pupils
app.use('/api/class-games', require('./class-games-app/routes'));

// Assessment report data (teacher-only, server-persisted Excel imports)
app.use('/api/report', require('./report-app/routes/assessment'));

// Chinese module
app.use('/api/chinese/teacher', require('./chinese-app/routes/teacher'));
app.use('/api/chinese/student', require('./chinese-app/routes/student'));
app.use('/api/chinese', require('./chinese-app/routes/media'));

// English module
app.use('/api/english/teacher', require('./english-app/routes/teacher'));
app.use('/api/english/student', require('./english-app/routes/student'));

// Practice the App keeps for the time without a network
app.use('/api/offline-practice', require('./offline-app/routes'));

// Phonics Express (built-in curriculum, Google Cloud British/American English TTS)
app.use('/api/phonics', require('./phonics-app/routes/phonics'));

// Game module (唔好望落嚟)
app.use('/api/game/teacher', require('./game-app/routes/teacher'));
app.use('/api/games', require('./game-hub-app/routes/hub'));

// Crystal Bastion tower-defense question economy
app.use('/api/tower-defense', require('./tower-defense-app/routes/questions'));

// Persistent pet raising, room decoration and teacher-issued currency
app.use('/api/pet', require('./pet-app/routes/pet'));
app.use('/api/buzzer', require('./buzzer-app/routes'));
app.use('/api/science-inquiry', require('./science-inquiry-app/routes'));
app.use('/api/science-lab', require('./science-lab-app/server/routes.cjs'));
app.use('/api/pokemon-rpg', require('./pokemon-rpg-app/routes/rpg'));

// Whiteboard — HTTP + Socket.io. Build httpServer/io now so the whiteboard
// module can register its /api/whiteboard/* routes BEFORE the catch-all
// /api 404 handler at the bottom of this file matches them first.
const httpServer = createServer(app);
// Render's proxy reuses upstream connections for longer than Node's 5s default.
// If Node closes an idle socket just as the proxy sends the next request on it,
// the student receives a 502 although the service is healthy.
httpServer.keepAliveTimeout = 65_000;
httpServer.headersTimeout = 66_000;
const io = new Server(httpServer, {
  cors: {
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);                     // same-origin / curl
      if (!config.isProd) return cb(null, true);              // dev: anything
      if (config.cors.origins.includes(origin)) return cb(null, true);
      cb(new Error(`Socket.IO CORS: origin ${origin} not allowed`));
    },
    credentials: true,
    methods: ['GET', 'POST'],
  },
  maxHttpBufferSize: 10 * 1024 * 1024,
  // Socket.IO leaves this off by default, for servers holding thousands of connections where the
  // per-connection compression context would cost real memory. A classroom holds twenty-five, and
  // what they are sent is the same handful of JSON keys repeated once per climber, thirty times a
  // second — which is exactly what deflate is good at: about 80% off a single frame, and 91% off a
  // stream of them, since the context carries over between frames. The threshold leaves the small
  // control messages alone, where the header would cost more than the saving.
  perMessageDeflate: { threshold: 512 },
  // Keep short heartbeat intervals, but tolerate a brief school-network outage.
  // Explicit teacher end remains immediate; each room owns its reconnect policy.
  pingInterval: 4000,
  pingTimeout: 20000,
});
// Share the signed login session with Socket.IO so whiteboard classroom events
// can be tied to the same student account used by Pet Park rewards.
io.engine.use(sessionMiddleware);
observeSocketHealth(io);
require('./math-app/server/quiz-socket')(io);
const whiteboard = require('./whiteboard-app/server/socket')(io, app);
app.get('/api/classroom/sessions', requireAuth, async (req, res, next) => {
  try {
    await moduleAccess.ready();
    const results = await Promise.allSettled([
      moduleAccess.isHidden('whiteboard') ? [] : whiteboard.listSessions(req.session),
      moduleAccess.isHidden('buzzer') ? [] : require('./buzzer-app/repository').sessions(req.session),
    ]);
    const [whiteboards, buzzers] = results.map(result => result.status === 'fulfilled' ? result.value : null);
    // Whether a pupil's class may use the AI chat, or how many pupils' chats wait for a teacher.
    const aiChat = moduleAccess.isHidden('ai-chat') ? null : await require('./ai-chat-app/routes').home(req.session).catch(() => null);
    res.set('Cache-Control', 'no-store').json({ success: true, whiteboards, buzzers, aiChat, hiddenModules: moduleAccess.hiddenFor(req), partial: results.some(result => result.status === 'rejected') });
  } catch (error) { next(error); }
});
const climb = require('./game-app/server/socket')(io, app); // namespace /game
const towerDefense = require('./tower-defense-app/server/socket')(io, app); // namespace /tower-defense
const liveQuiz = require('./quiz-app/server/socket')(io, app, incidents); // namespace /quiz
const arcade = require('./arcade-app/server/socket')(io, app); // namespace /arcade
const { GAMES: arcadeGames } = require('./arcade-app/games');
require('./game-hub-app/routes/hub').registerRooms(app, {
  climb: climb.listSessions,
  'tower-defense': towerDefense.listSessions,
  quiz: liveQuiz.listSessions,
  ...Object.fromEntries(arcadeGames.map(({ id }) => [id, () => arcade.listSessions(id)])),
});
require('./pet-app/server/duel')(io); // student presence, invitations and authoritative duels
require('./pet-app/server/park')(io); // shared outdoor park and verified NPC interactions
require('./pet-app/server/coast')(io); // same-class presence for the 3D coast

// ----------------------------------------------------------------
// Health / debug
// ----------------------------------------------------------------
app.get('/health/live', (_req, res) => {
  res.set('Cache-Control', 'no-store').json({ status: 'ok' });
});
const healthHandler = async (req, res) => {
  const started = process.hrtime.bigint();
  try {
    let summary;
    if (config.db.mode === 'json') {
      summary = { connected: true, type: 'json-local', userCount: db._load().users.length };
    } else {
      const result = await queryWithDeadline('SELECT 1 AS ok', [], 3000);
      summary = {
        connected: result.rows?.[0]?.ok === 1 || result.rows?.[0]?.ok === '1',
        type: 'postgres',
        latencyMs: Math.round(Number(process.hrtime.bigint() - started) / 1e6),
      };
      if (!summary.connected) throw new Error('Database health query returned an unexpected result');
    }
    res.json({
      status: 'ok',
      service: 'bui-o-learning-platform',
      version: APP_VERSION,
      environment: config.env,
      uptimeSeconds: Math.floor(process.uptime()),
      database: summary,
      requestId: req.requestId,
      timestamp: new Date().toISOString(),
    });
  } catch (e) {
    console.error('[health]', JSON.stringify({
      requestId: req.requestId,
      durationMs: Math.round(Number(process.hrtime.bigint() - started) / 1e6),
      code: e?.code || null,
      retryable: Boolean(e?.retryable),
      message: String(e?.message || e).split('\n')[0].slice(0, 240),
    }));
    res.status(e?.retryable ? 503 : 500).json({
      status: 'error',
      service: 'bui-o-learning-platform',
      version: APP_VERSION,
      database: { connected: false, type: config.db.mode === 'postgres' ? 'postgres' : 'json-local' },
      requestId: req.requestId,
      timestamp: new Date().toISOString(),
    });
  }
};

app.get(['/health', '/api/health'], healthHandler);

if (!config.isProd) {
  app.get('/api/db-status', (req, res) => {
    if (config.db.mode !== 'json') {
      return res.json({ mode: 'postgres', message: 'not exposed in postgres mode' });
    }
    const data = db._load();
    res.json({
      users: data.users.map(u => ({ StudentID: u.studentid, Name: u.name })),
      statsCount: data.studentStats.length,
      statsSample: data.studentStats.slice(0, 10),
      questionLogCount: data.questionLogs.length,
    });
  });
}

// Network IP for iPad QR codes
app.get('/api/network/ip', (req, res) => {
  const interfaces = os.networkInterfaces();
  let localIp = '127.0.0.1';
  for (const list of Object.values(interfaces)) {
    for (const iface of list || []) {
      if (iface.family === 'IPv4' && !iface.internal) { localIp = iface.address; break; }
    }
    if (localIp !== '127.0.0.1') break;
  }
  res.json({ ip: localIp, port: PORT });
});

// ----------------------------------------------------------------
// Static
// ----------------------------------------------------------------
// ---------------------------------------------------------------- static cache ---
// Only four of the twenty-six static mounts set any cache policy, so nearly every CSS file,
// script, image and BOTH copies of Phaser (1.3MB each, for /game and /tower-defense) were
// served with max-age=0 and revalidated on every page load. With a class opening a game at
// once on a small instance, that is the difference between one download and thirty.
//
// VENDOR  libraries pinned by package.json — the file only changes when the dependency does
// MEDIA   images, sprites and audio — replaced by editing the file, rarely and deliberately
// APP     our own css/js — already cache-busted with ?v= in markup, but kept short so a
//         forgotten version bump cannot strand a class on stale code for a month
const CACHE_VENDOR = { maxAge: '30d', immutable: true };
const CACHE_MEDIA  = { maxAge: '30d' };
const CACHE_APP    = { maxAge: 0, setHeaders: res => res.setHeader('Cache-Control', 'public, no-cache') };

// One i18n runtime and one dictionary per module, shared by every page on the
// platform so the hub's language switch reaches all of them.
app.use('/shared/art/pokemon-rpg.webp', (req, res, next) => {
  moduleAccess.ready().then(() => (moduleAccess.isHiddenFor(req, 'pokemon-rpg') ? res.status(404).end() : next())).catch(next);
});
app.use('/shared/art', assetStatic(path.join(__dirname, 'shared', 'art'), CACHE_MEDIA));
app.use('/shared', assetStatic(path.join(__dirname, 'shared'), CACHE_APP));
app.use(['/src', /^\/boot-recovery\/[0-9]{13}\/src(?=\/)/], assetStatic(path.join(__dirname, 'src'), CACHE_APP));
const portalDist = process.env.BUIO_PORTAL_DIST || path.join(__dirname, 'tmp', 'portal-dist'); // tests build their own
app.use(['/portal-assets/assets', /^\/boot-recovery\/[0-9]{13}\/portal-assets\/assets(?=\/)/],
  assetStatic(path.join(portalDist, 'assets'), { maxAge: '1y', immutable: true }));
app.use('/vendor', assetStatic(path.join(__dirname, 'node_modules', 'exceljs', 'dist'), CACHE_VENDOR));
app.use('/vendor/html2canvas/1.4.1', assetStatic(path.join(__dirname, 'node_modules', 'html2canvas', 'dist'), CACHE_VENDOR));
app.use('/vendor/jszip/3.10.1', assetStatic(path.join(__dirname, 'node_modules', 'jszip', 'dist'), CACHE_VENDOR));
app.use('/vendor/chart.js/4.4.7', assetStatic(path.join(__dirname, 'node_modules', 'chart.js', 'dist'), CACHE_VENDOR));
app.use('/vendor/phaser/4.2.1', assetStatic(path.join(__dirname, 'node_modules', 'phaser', 'dist'), CACHE_VENDOR));

app.use('/math-app/css', assetStatic(path.join(__dirname, 'math-app', 'public', 'css'), CACHE_APP));
app.use('/math-app/js', assetStatic(path.join(__dirname, 'math-app', 'public', 'js'), CACHE_APP));
app.use('/math-app/images', assetStatic(path.join(__dirname, 'math-app', 'public', 'images'), CACHE_MEDIA));

// Multiplication table check list static assets
app.use('/multiplication-checklist/css', assetStatic(path.join(__dirname, 'multiplication-app', 'public', 'css'), CACHE_APP));
app.use('/multiplication-checklist/js', assetStatic(path.join(__dirname, 'multiplication-app', 'public', 'js'), CACHE_APP));

// Chinese module static + page routes
app.use('/chinese/css', assetStatic(path.join(__dirname, 'chinese-app', 'public', 'css'), CACHE_APP));
app.use('/chinese/js', assetStatic(path.join(__dirname, 'chinese-app', 'public', 'js'), CACHE_APP));

function requireSession(req, res, next) {
  res.set('Cloudflare-CDN-Cache-Control', 'no-store');
  if (!req.session || !req.session.studentId) return res.redirect('/');
  next();
}
function requireTeacherPage(req, res, next) {
  if (!req.session || !req.session.studentId) return res.redirect('/');
  if (req.session.role !== 'teacher') return res.redirect('/chinese/student');
  next();
}
app.get('/chinese', requireSession, (req, res) => res.sendFile(path.join('chinese-app', 'public', 'index.html'), { root: __dirname }));
app.get('/chinese/teacher', requireTeacherPage, (req, res) => res.sendFile(path.join('chinese-app', 'public', 'teacher.html'), { root: __dirname }));
app.get('/chinese/student', requireSession, (req, res) => res.sendFile(path.join('chinese-app', 'public', 'student.html'), { root: __dirname }));
app.get('/chinese/practice', requireSession, (req, res) => res.sendFile(path.join('chinese-app', 'public', 'practice.html'), { root: __dirname }));

// English module static + page routes
app.use('/english/css', assetStatic(path.join(__dirname, 'english-app', 'public', 'css'), CACHE_APP));
app.use('/english/js', assetStatic(path.join(__dirname, 'english-app', 'public', 'js'), CACHE_APP));

function requireTeacherPageEn(req, res, next) {
  if (!req.session || !req.session.studentId) return res.redirect('/');
  if (req.session.role !== 'teacher') return res.redirect('/english/student');
  next();
}
app.get('/english', requireSession, (req, res) => res.sendFile(path.join('english-app', 'public', 'index.html'), { root: __dirname }));
app.get('/english/teacher', requireTeacherPageEn, (req, res) => res.sendFile(path.join('english-app', 'public', 'teacher.html'), { root: __dirname }));
app.get('/english/student', requireSession, (req, res) => res.sendFile(path.join('english-app', 'public', 'student.html'), { root: __dirname }));
app.get('/english/practice', requireSession, (req, res) => res.sendFile(path.join('english-app', 'public', 'practice.html'), { root: __dirname }));

// Phonics Express static assets + role-aware pages
app.use('/phonics/css', assetStatic(path.join(__dirname, 'phonics-app', 'public', 'css'), CACHE_APP));
app.use('/phonics/words', assetStatic(path.join(__dirname, 'phonics-app', 'public', 'words'), CACHE_APP));
app.use('/phonics/js', assetStatic(path.join(__dirname, 'phonics-app', 'public', 'js'), CACHE_APP));
app.get('/phonics', requireSession, (req, res) => {
  const page = req.session.role === 'teacher' ? 'teacher.html' : 'index.html';
  res.sendFile(path.join('phonics-app', 'public', page), { root: __dirname });
});
app.get('/phonics/student', requireSession, (_req, res) => {
  res.sendFile(path.join('phonics-app', 'public', 'index.html'), { root: __dirname });
});
app.get('/phonics/teacher', requireSession, (req, res) => {
  if (req.session.role !== 'teacher') return res.redirect('/phonics');
  res.sendFile(path.join('phonics-app', 'public', 'teacher.html'), { root: __dirname });
});

// Online homework static assets + role-aware page
app.use('/online-homework/css', assetStatic(path.join(__dirname, 'online-homework-app', 'public', 'css'), CACHE_APP));
app.use('/online-homework/js', assetStatic(path.join(__dirname, 'online-homework-app', 'public', 'js'), CACHE_APP));
app.get('/online-homework', requireSession, (req, res) => {
  const page = req.session.role === 'teacher' ? 'teacher.html' : 'index.html';
  res.vary('Cookie').set({ 'Cache-Control': 'private, no-store', 'Cloudflare-CDN-Cache-Control': 'no-store' }).sendFile(path.join('online-homework-app', 'public', page), { root: __dirname });
});

// AI chat: teachers, and pupils of the classes an administrator has opened
app.use('/ai-chat/css', assetStatic(path.join(__dirname, 'ai-chat-app', 'public', 'css'), CACHE_APP));
app.use('/ai-chat/js', assetStatic(path.join(__dirname, 'ai-chat-app', 'public', 'js'), CACHE_APP));
app.get('/ai-chat', requireSession, async (req, res, next) => {
  // The same URL serves two different sets of controls on shared school devices.
  res.vary('Cookie').set({ 'Cache-Control': 'private, no-store', 'Cloudflare-CDN-Cache-Control': 'no-store' });
  if (req.session.role !== 'teacher') {
    try {
      if (!await require('./ai-chat-app/routes').isOpenFor(req.session.studentId)) return res.redirect('/');
      return res.sendFile(path.join('ai-chat-app', 'public', 'student.html'), { root: __dirname });
    } catch (error) { return next(error); }
  }
  // The games the AI writes run in a frame of their own that may not go to any address.
  res.set('Content-Security-Policy', "frame-src 'none'");
  return res.sendFile(path.join('ai-chat-app', 'public', 'index.html'), { root: __dirname });
});
// What pupils wrote, for teachers to read
app.get('/ai-chat/pupils', requireSession, (req, res) => {
  if (req.session.role !== 'teacher') return res.redirect('/');
  return res.set('Cache-Control', 'no-store').sendFile(path.join('ai-chat-app', 'public', 'pupils.html'), { root: __dirname });
});

// Games teachers gave to pupils: teachers manage them here, pupils play them
app.use('/class-games/css', assetStatic(path.join(__dirname, 'class-games-app', 'public', 'css'), CACHE_APP));
app.use('/class-games/js', assetStatic(path.join(__dirname, 'class-games-app', 'public', 'js'), CACHE_APP));
app.get('/class-games', requireSession, (_req, res) => {
  // As on the chat page: a game's frame may not go to any address.
  res.set('Content-Security-Policy', "frame-src 'none'");
  res.sendFile(path.join('class-games-app', 'public', 'index.html'), { root: __dirname });
});

// Its rules, set by an administrator. Not under /ai-chat, so it opens while the module is closed.
app.get('/admin/ai-rules', requireSession, (req, res) => {
  if (req.session.role !== 'teacher' || !require('./shared/admin-auth').unlocked(req.session)) return res.redirect('/');
  res.set('Cache-Control', 'no-store').sendFile(path.join('ai-chat-app', 'public', 'rules.html'), { root: __dirname });
});

// Game module static + page routes
app.use('/game/css', assetStatic(path.join(__dirname, 'game-app', 'public', 'css'), CACHE_APP));
app.use('/game/js', assetStatic(path.join(__dirname, 'game-app', 'public', 'js'), CACHE_APP));
app.use('/game/images', assetStatic(path.join(__dirname, 'game-app', 'public', 'images'), CACHE_MEDIA));
app.use('/game/vendor/phaser', assetStatic(path.join(__dirname, 'node_modules', 'phaser', 'dist'), CACHE_VENDOR));
app.get('/game/preview', (req, res, next) => {
  if (config.isProd) return next();
  res.sendFile(path.join('game-app', 'public', 'play.html'), { root: __dirname });
});
app.get('/game', requireSession, (req, res) => {
  if (req.session.role === 'teacher') {
    return res.sendFile(path.join('game-app', 'public', 'host.html'), { root: __dirname });
  }
  res.sendFile(path.join('game-app', 'public', 'play.html'), { root: __dirname });
});
app.get('/game/host', requireSession, (req, res) => {
  if (req.session.role !== 'teacher') return res.redirect('/game');
  res.sendFile(path.join('game-app', 'public', 'host.html'), { root: __dirname });
});
app.get('/game/host/preview', (req, res, next) => {
  if (config.isProd) return next();
  res.sendFile(path.join('game-app', 'public', 'host.html'), { root: __dirname });
});

// Unified quiz-game lobby
app.use('/games/css', assetStatic(path.join(__dirname, 'game-hub-app', 'public', 'css'), CACHE_APP));
app.use(['/games/js', /^\/boot-recovery\/[0-9]{13}\/games\/js(?=\/)/], assetStatic(path.join(__dirname, 'game-hub-app', 'public', 'js'), CACHE_APP));
// The hub draws the arcade games' cards, settings and rooms from the same list the server opens rooms with.
const gamesDocument = fs.readFileSync(path.join(__dirname, 'game-hub-app', 'public', 'index.html'), 'utf8')
  .replace('<!-- arcade-games -->', () => '<script type="application/json" id="arcadeGames">' + JSON.stringify(arcadeGames).replace(/</g, '\\u003c') + '</script>');
function sendGames(req, res, role) {
  const html = role
    ? gamesDocument.replace('<main class="hub-app"', '<main class="hub-app" data-auth-role="' + role + '"')
    : gamesDocument;
  res.set('Cache-Control', 'private, no-store').type('html').send(recoveryDocument(html, req.query._reload));
}
app.get('/games/preview', (req, res, next) => {
  if (config.isProd) return next();
  sendGames(req, res);
});
app.get('/games', requireSession, (req, res) => {
  sendGames(req, res, req.session.role === 'teacher' ? 'teacher' : 'student');
});

// Projector-led live quiz and student controllers
app.use('/quiz-mode/css', assetStatic(path.join(__dirname, 'quiz-app', 'public', 'css'), CACHE_APP));
app.use(['/quiz-mode/js', /^\/boot-recovery\/[0-9]{13}\/quiz-mode\/js(?=\/)/], assetStatic(path.join(__dirname, 'quiz-app', 'public', 'js'), CACHE_APP));
const quizDocument = fs.readFileSync(path.join(__dirname, 'quiz-app', 'public', 'index.html'), 'utf8');
function sendQuiz(req, res) {
  res.set('Cache-Control', 'no-store').type('html').send(recoveryDocument(quizDocument, req.query._reload));
}
app.use('/quiz-mode/assets', assetStatic(path.join(__dirname, 'quiz-app', 'public', 'assets'), CACHE_MEDIA));
app.get(['/quiz-mode/preview', '/quiz-mode/host/preview'], (req, res, next) => {
  if (config.isProd || !config.isExplicitDevelopment) return next();
  sendQuiz(req, res);
});
app.get('/quiz-mode/host', requireSession, (req, res) => {
  if (req.session.role !== 'teacher') return res.redirect('/quiz-mode');
  sendQuiz(req, res);
});
app.get('/quiz-mode', requireSession, (req, res) => {
  if (req.session.role === 'teacher') return res.redirect('/quiz-mode/host');
  sendQuiz(req, res);
});

// Arcade: many quiz games on one shared base (rooms, questions, time, results)
// Rules that the server and the browser both run: written once for Node, wrapped here as a browser module.
const arcadeRules = Object.fromEntries(['ink'].map(id => [id, 'const module = { exports: {} };\n' + fs.readFileSync(path.join(__dirname, 'arcade-app', 'server', 'games', id + '-rules.js'), 'utf8') + '\nexport default module.exports;\n']));
app.get('/arcade/rules/:id.js', (req, res, next) => (arcadeRules[req.params.id] ? res.type('text/javascript').set('Cache-Control', 'no-cache').send(arcadeRules[req.params.id]) : next()));
for (const folder of ['shell', 'games']) app.use('/arcade/' + folder, assetStatic(path.join(__dirname, 'arcade-app', 'public', folder), CACHE_APP));
const sendArcade = page => (req, res) => res.set('Cache-Control', 'private, no-store').sendFile(path.join('arcade-app', 'public', page), { root: __dirname });
const localOnly = (req, res, next) => (config.isProd ? next('route') : next());
app.get('/arcade/preview', localOnly, sendArcade('play.html'));
app.get('/arcade/host/preview', localOnly, sendArcade('host.html'));
app.get('/arcade/host', requireSession, (req, res) => (req.session.role === 'teacher' ? sendArcade('host.html')(req, res) : res.redirect('/games')));
app.get('/arcade', requireSession, sendArcade('play.html'));

// Tower defense module
app.use('/tower-defense/css', assetStatic(path.join(__dirname, 'tower-defense-app', 'public', 'css'), CACHE_APP));
app.use('/tower-defense/js', assetStatic(path.join(__dirname, 'tower-defense-app', 'public', 'js'), CACHE_APP));
app.use('/tower-defense/assets', assetStatic(path.join(__dirname, 'tower-defense-app', 'public', 'assets'), { maxAge: process.env.NODE_ENV === 'production' ? '30d' : 0 }));
app.use('/tower-defense/vendor/phaser', assetStatic(path.join(__dirname, 'node_modules', 'phaser', 'dist'), CACHE_VENDOR));
app.get('/tower-defense/preview', (req, res, next) => {
  if (config.isProd) return next();
  res.sendFile(path.join('tower-defense-app', 'public', 'index.html'), { root: __dirname });
});
app.get('/tower-defense/teacher/preview', (req, res, next) => {
  if (config.isProd) return next();
  res.sendFile(path.join('tower-defense-app', 'public', 'teacher.html'), { root: __dirname });
});
app.get('/tower-defense', requireSession, (req, res) => {
  if (req.session.role === 'teacher') {
    return res.sendFile(path.join('tower-defense-app', 'public', 'teacher.html'), { root: __dirname });
  }
  res.sendFile(path.join('tower-defense-app', 'public', 'index.html'), { root: __dirname });
});
app.get('/tower-defense/teacher', requireSession, (req, res) => {
  if (req.session.role !== 'teacher') return res.redirect('/tower-defense');
  res.sendFile(path.join('tower-defense-app', 'public', 'teacher.html'), { root: __dirname });
});

// Pet Paradise: hashed build assets are public; the application document is
// protected by the platform session and switches UI according to the role.
// A development-only override lets browser tests exercise an isolated production build
// without replacing the workspace's currently served artifact while it is in use.
const petDist = require('./pet-app/lib/published-dist.cjs').petDistDirectory();
const setPetHeaders = (res, { document = false, microphone = false } = {}) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'same-origin');
  // Quiet Room needs a browser permission prompt on the teacher document. A denied
  // policy rejects getUserMedia before the browser can ask the teacher for consent.
  res.set('Permissions-Policy', `camera=(), microphone=${document && microphone ? '(self)' : '()'}, geolocation=()`);
  if (document) {
    // Rapier compiles its bundled WebAssembly module for the 3D coin-pusher physics. Allow
    // WebAssembly compilation without enabling JavaScript eval or widening other directives.
    res.set('Content-Security-Policy', "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'" + site.connectSources(res.req) + "; media-src 'self' data:; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'");
  }
};
function sendPetDocument(req, res) {
  const { html, source } = guardedDocument(fs.readFileSync(path.join(petDist, 'index.html'), 'utf8'), 'pet');
  setPetHeaders(res, { document: true, microphone: req.session.role === 'teacher' });
  res.set('Content-Security-Policy', res.get('Content-Security-Policy').replace("script-src 'self'", "script-src 'self' " + source));
  res.set('Cache-Control', 'no-store').type('html').send(html);
}
const brandedPets = require('./pet-app/lib/branded-pets.cjs');
const petAssets = path.join(petDist, 'assets');
const petAssetOptions = {
  maxAge: config.isProd ? '1y' : 0,
  immutable: config.isProd,
  setHeaders: res => setPetHeaders(res),
};
const compactPetAssets = express.Router().use(assetStatic(path.join(petAssets, 'compact-v1'), petAssetOptions));
app.use('/pet/assets', (req, res, next) => {
  const isHashedBuildFile = /-[A-Za-z0-9_-]{8,}\.(?:js|css|webp|wasm|glb)$/i.test(req.path);
  if (!isHashedBuildFile && !/^\/seabed-[0-9a-f]{16}\.bin$/.test(req.path)) return res.status(404).end();
  const fileName = path.basename(req.path);
  if (brandedPets.originalPetsOnly() && brandedPets.isBrandedArt(fileName)) return res.status(404).end();
  const compact = req.query.quality === 'compact-v1' && /^\/[^/]+\.glb$/i.test(req.path)
    && fs.existsSync(path.join(petAssets, 'compact-v1', fileName));
  const serve = () => (compact ? compactPetAssets(req, res, next) : next());
  // Physics, models and sampled data were packed when the app was built.
  const packed = /rapier_wasm3d_bg.*-[A-Za-z0-9_-]{8,}\.wasm$/i.test(fileName) ? 'application/wasm'
    : /\.glb$/i.test(fileName) ? 'model/gltf-binary' : /\.bin$/i.test(fileName) ? 'application/octet-stream' : '';
  if (!packed || req.path !== '/' + fileName || req.headers.range
    || !['GET', 'HEAD'].includes(req.method)
    || req.acceptsEncodings('br') !== 'br') return serve();

  const brotliPath = path.join(petAssets, compact ? 'compact-v1' : '', `${fileName}.br`);
  let stat;
  try { stat = fs.statSync(brotliPath); }
  catch { return serve(); }

  setPetHeaders(res);
  publicFile(res);
  res.vary('Accept-Encoding');
  res.set({
    'Content-Type': packed,
    'Content-Encoding': 'br',
    'Content-Length': String(stat.size),
    'Cache-Control': config.isProd ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  if (req.method === 'HEAD') return res.status(200).end();

  const stream = fs.createReadStream(brotliPath);
  stream.once('error', (error) => {
    if (!res.headersSent) next(error);
    else res.destroy(error);
  });
  stream.pipe(res);
}, assetStatic(petAssets, petAssetOptions));
app.get('/pet/preview', async (req, res, next) => {
  if (config.isProd) return next();
  if (!req.session?.studentId) {
    req.session.studentId = 'S001';
    req.session.studentName = '預覽學生';
    req.session.role = 'student';
  }
  try {
    const petRepo = require('./pet-app/repositories/pet.repo');
    await petRepo.grantUnlimitedMoney(req.session.studentId, 999999);
  } catch (err) {
    // Ignore error if schema not initialized
  }
  sendPetDocument(req, res);
});
app.get(['/pet', '/pet/'], requireSession, (req, res) => {
  sendPetDocument(req, res);
});

// Starlight Pokémon Chronicles 2.5D Open-World RPG
const pokemonRpgDist = path.join(__dirname, 'pokemon-rpg-app', 'dist');
const setPokemonRpgHeaders = (res, { document = false } = {}) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'same-origin');
  res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (document) {
    res.set('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'" + site.connectSources(res.req) + "; media-src 'self' data:; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'");
  }
};
app.use('/pokemon-rpg/assets', (req, res, next) => {
  moduleAccess.ready().then(() => (moduleAccess.isHiddenFor(req, 'pokemon-rpg') ? res.status(404).end() : next())).catch(next);
}, assetStatic(path.join(pokemonRpgDist, 'assets'), {
  maxAge: config.isProd ? '1y' : 0,
  immutable: config.isProd,
  setHeaders: res => setPokemonRpgHeaders(res),
}));
app.get('/pokemon-rpg/preview', (req, res, next) => {
  if (config.isProd) return next();
  if (!req.session?.studentId) {
    req.session.studentId = 'S001';
    req.session.studentName = '王小明';
    req.session.role = 'student';
  }
  setPokemonRpgHeaders(res, { document: true });
  res.set('Cache-Control', 'no-store');
  res.sendFile('index.html', { root: pokemonRpgDist });
});
app.get(['/pokemon-rpg', '/pokemon-rpg/'], requireSession, (req, res) => {
  if (req.session.role !== 'teacher') return res.redirect('/');
  setPokemonRpgHeaders(res, { document: true });
  res.set('Cache-Control', 'no-store');
  res.sendFile('index.html', { root: pokemonRpgDist });
});

// Wonder Lab: only versioned build assets are public. The HTML entry remains
// behind the existing login session so /science-lab/index.html cannot bypass it.
const scienceLabDist = path.join(__dirname, 'science-lab-app', 'dist');
const setScienceLabHeaders = (res, { document = false } = {}) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'same-origin');
  res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (document) {
    // Rapier compiles its bundled WebAssembly module locally. The narrowly
    // scoped wasm token permits that without enabling JavaScript eval.
    res.set('Content-Security-Policy', "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'" + site.connectSources(res.req) + " blob:; media-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'");
  }
};
app.use('/science-lab/assets', assetStatic(path.join(scienceLabDist, 'assets'), {
  maxAge: config.isProd ? '1y' : 0,
  immutable: config.isProd,
  setHeaders: (res) => setScienceLabHeaders(res),
}));
// The catalogue of clips is published so the student page never has to probe
// for a file that has not been supplied yet.
const scienceLabMedia = path.join(__dirname, 'science-lab-app', 'public', 'media');
app.get('/science-lab/media/index.json', (_req, res) => {
  setScienceLabHeaders(res);
  res.set('Cache-Control', 'no-store');
  let clips = [];
  try {
    clips = fs.readdirSync(scienceLabMedia).filter((name) => /\.(mp4|webm)$/i.test(name));
  } catch { clips = []; }
  res.json({ clips });
});
// Observation clips are served straight from source, not through the bundler:
// they are large, they change independently of the code, and keeping them out
// of dist means a rebuild never re-commits a binary.
app.use('/science-lab/media', assetStatic(scienceLabMedia, {
  maxAge: config.isProd ? '30d' : 0,
  setHeaders: (res) => setScienceLabHeaders(res),
}));
app.get('/science-lab/preview', (req, res, next) => {
  if (config.isProd) return next();
  setScienceLabHeaders(res, { document: true });
  res.set('Cache-Control', 'no-store');
  res.sendFile('index.html', { root: scienceLabDist });
});
app.get(['/science-lab', '/science-lab/'], requireSession, (_req, res) => {
  setScienceLabHeaders(res, { document: true });
  res.set('Cache-Control', 'no-store');
  res.sendFile('index.html', { root: scienceLabDist });
});
app.get(['/science-lab/teacher', '/science-lab/teacher/'], requireSession, (req, res) => {
  if (req.session.role !== 'teacher') return res.redirect('/science-lab');
  setScienceLabHeaders(res, { document: true });
  res.set('Cache-Control', 'no-store');
  res.sendFile('teacher/index.html', { root: scienceLabDist });
});
app.get(['/science-lab/material-changes','/science-lab/material-changes/','/science-lab/material-changes/index.html'],requireSession,(_req,res)=>{
  setScienceLabHeaders(res,{document:true});res.set('Cache-Control','no-store');
  res.sendFile('material-changes/index.html',{root:scienceLabDist});
});

app.use('/science-inquiry', requireSession, privateStatic(path.join(__dirname, 'science-inquiry-app', 'public'), {
  setHeaders: (res, file) => res.set('Cache-Control', file.endsWith('.html') ? 'private, no-store' : 'private, no-cache'),
}));
app.get(['/science-inquiry', '/science-inquiry/'], requireSession, (_req, res) => {
  res.set('Cache-Control', 'private, no-store').sendFile('index.html', { root: path.join(__dirname, 'science-inquiry-app', 'public') });
});

// Public pages about privacy and support; the App Store asks for both addresses.
for (const name of ['privacy', 'support']) app.get('/' + name, require('./legal/pages.cjs').page(name));
app.get('/login.html',     (req, res) => res.sendFile(path.join('math-app', 'public', 'login.html'), { root: __dirname }));
app.get('/quiz.html',      (req, res) => res.sendFile(path.join('math-app', 'public', 'quiz.html'), { root: __dirname }));
app.get('/dashboard.html', (req, res) => res.sendFile(path.join('math-app', 'public', 'dashboard.html'), { root: __dirname }));
app.get('/teacher-topics.html', (req, res) => res.sendFile(path.join('math-app', 'public', 'teacher-topics.html'), { root: __dirname }));
app.get('/tag-picker.html',(req, res) => res.sendFile(path.join('math-app', 'public', 'tag-picker.html'), { root: __dirname }));
app.get('/math',           (req, res) => {
  // Students land on the hub with the daily-random gate; teachers go
  // straight to the dashboard.
  if (req.session?.role === 'teacher') {
    return res.sendFile(path.join('math-app', 'public', 'dashboard.html'), { root: __dirname });
  }
  res.sendFile(path.join('math-app', 'public', 'hub.html'), { root: __dirname });
});

// Multiplication table check list — teachers only.
app.get('/multiplication-checklist', requireSession, (req, res) => {
  if (req.session.role !== 'teacher') return res.redirect('/');
  res.sendFile(path.join('multiplication-app', 'public', 'index.html'), { root: __dirname });
});

// Missing-homework module (teachers and appointed subject monitors only).
app.use('/homework/css', assetStatic(path.join(__dirname, 'homework-app', 'public', 'css'), CACHE_APP));
app.use('/homework/js', assetStatic(path.join(__dirname, 'homework-app', 'public', 'js'), CACHE_APP));
app.get('/homework/art/reward-rabbit.webp', (_req, res) => {
  publicFile(res);
  res.sendFile('pet-app/public/assets/art/pets/crescent-rabbit-1-3683ff470a.webp', { root: __dirname, maxAge: '30d' });
});
app.get('/homework', requireSession, async (req, res, next) => {
  try {
    if (req.session.role !== 'teacher') {
      const homework = require('./homework-app/repositories/homework.repo');
      const academicYears = require('./math-app/repositories/academic-years.repo');
      const academicYear = await academicYears.getCurrentAcademicYear();
      const assignments = await homework.listMonitors({ studentId: req.session.studentId, academicYear });
      if (!assignments.length) {
        const message = '你未獲委任為科長，無權進入欠交功課模組。';
        return res.status(403).send(serverI18n.resolveLang(req) === 'en-US' ? serverI18n.translate(message) : message);
      }
    }
    res.sendFile(path.join('homework-app', 'public', 'index.html'), { root: __dirname });
  } catch (error) { next(error); }
});

// Report (teacher only)
const reportTeacherOnly = (req, res, next) => {
  if (!req.session?.studentId) return res.status(401).send('請先登入');
  if (req.session.role !== 'teacher') return res.status(403).send('只限老師使用');
  next();
};
app.use('/report-app', reportTeacherOnly);
app.get('/report-app/report.html', (_req, res) => res.redirect('/report.html'));
app.use('/report-app/js', privateStatic(path.join(__dirname, 'report-app', 'js')));
app.use('/report-app/css', privateStatic(path.join(__dirname, 'report-app', 'css')));
app.get('/report.html', (req, res) => {
  if (!req.session || !req.session.studentId) return res.redirect('/');
  if (req.session.role !== 'teacher') return res.redirect('/quiz.html');
  res.set('Cache-Control', 'no-store').sendFile('report-app/report.html', { root: __dirname });
});

app.use('/buzzer/assets', assetStatic(path.join(__dirname, 'buzzer-app', 'public')));
app.get('/buzzer', (req, res) => {
  if (!req.session?.studentId) return res.redirect('/');
  res.sendFile(path.join('buzzer-app', 'public', 'index.html'), { root: __dirname });
});

// Whiteboard SPA — only fall back to index.html for HTML navigation requests
const whiteboardDist = path.join(__dirname, 'whiteboard-app', 'client', 'dist');
app.use('/whiteboard', requireSession);
app.use('/whiteboard', privateStatic(whiteboardDist, {
  setHeaders(res, file) { res.set('Cache-Control', file.endsWith('.html') ? 'no-store' : 'private, max-age=3600'); },
}));
app.use('/whiteboard', (req, res, next) => {
  if (req.method === 'GET' && req.accepts('html')) {
    return res.set('Cache-Control', 'no-store').sendFile('index.html', { root: whiteboardDist });
  }
  next();
});

// Portal entry
const builtPortal = path.join(portalDist, 'index.html');
const portalDocument = fs.readFileSync(config.isProd || fs.existsSync(builtPortal) ? builtPortal : path.join(__dirname, 'index.html'), 'utf8');
app.get('/', async (req, res) => {
  await moduleAccess.ready();
  const hiddenModules = moduleAccess.hiddenFor(req);
  const base = hiddenModules.length ? portalDocument.replace('<html ', `<html data-hidden-modules="${hiddenModules.join(' ')}" `) : portalDocument;
  const html = req.session?.studentId || config.mockAuth ? base
    : base.replace('<html ', '<html data-session-state="anonymous" ');
  res.set('Cache-Control', 'no-store').type('html').send(recoveryDocument(html, req.query._reload));
});

// ----------------------------------------------------------------
// 404 + global error handler
// ----------------------------------------------------------------
app.use('/api', (req, res) => res.status(404).json({ success: false, message: 'Not found' }));

app.use((err, req, res, _next) => {
  const retryable = Boolean(err?.retryable);
  const status = retryable ? 503 : (Number.isInteger(err?.statusCode) ? err.statusCode : 500);
  console.error('[server]', JSON.stringify({
    requestId: req.requestId || null,
    method: req.method,
    path: req.logPath || req.path.split('/').slice(0, 4).join('/') || '/',
    status,
    retryable,
    code: err?.code || null,
    message: String(err?.message || err).split('\n')[0].slice(0, 240),
  }));
  if (err?.stack) console.error(err.stack);
  if (res.headersSent) return;
  res.status(status).json({
    success: false,
    message: retryable ? '服務暫時繁忙，請稍後再試' : 'Internal server error',
    requestId: req.requestId || null,
  });
});

// ----------------------------------------------------------------
// Start server
// ----------------------------------------------------------------
httpServer.listen(PORT, '0.0.0.0', () => {
  require('./homework-app/repositories/streak-rewards.repo').startSettlement();
  console.log('');
  console.log('🚀 =========================================');
  console.log(`🚀  杯澳個人化學習平台 (${config.env} • db=${config.db.mode})`);
  console.log(`🚀  http://127.0.0.1:${PORT}`);
  console.log('🚀  ├─ Portal:    /');
  console.log('🚀  ├─ 數學練習:  /quiz.html');
  console.log('🚀  ├─ 教師面板:  /dashboard.html');
  console.log('🚀  ├─ 考評報告:  /report.html  (老師限定)');
  console.log('🚀  ├─ 互動白板:  /whiteboard/');
  console.log('🚀  ├─ 粵語學習:  /chinese');
  console.log('🚀  ├─ 英文拼字:  /english');
  console.log('🚀  ├─ 音素列車:  /phonics');
  console.log('🚀  ├─ 網上功課:  /online-homework');
  console.log('🚀  ├─ AI 聊天:   /ai-chat');
  console.log('🚀  ├─ 老師的遊戲: /class-games');
  console.log('🚀  └─ API:       /api/*');
  console.log('🚀 =========================================');
  console.log('');
});

// Render sends SIGTERM once the new deploy is live. Exiting at once cut off
// in-flight submissions and saves (seen as 502s at each deploy switch). Drain
// instead: stop accepting, let current requests finish, then release the pool.
function shutdown(signal, exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log('[shutdown]', JSON.stringify({ signal, uptimeSeconds: Math.floor(process.uptime()) }));
  const force = setTimeout(() => {
    console.warn('[shutdown]', JSON.stringify({ event: 'forced', signal }));
    process.exit(exitCode);
  }, Number(process.env.SHUTDOWN_GRACE_MS) || 25_000);
  force.unref();
  // Closing the engine ends each socket with "transport close", so clients
  // reconnect on their own (to the new instance). io.close also closes httpServer.
  io.close(async () => {
    try { await closePool(); } catch (error) {
      console.warn('[shutdown]', JSON.stringify({ event: 'pool-close-failed', message: String(error?.message || error).slice(0, 200) }));
    }
    console.log('[shutdown]', JSON.stringify({ event: 'drained', signal }));
    process.exit(exitCode);
  });
  httpServer.closeIdleConnections?.();
}
process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));

// Node 24 terminates the process on an unhandled rejection, instantly dropping
// every student's request and socket with nothing in the logs but the trace.
// A stray rejection (a background refresh, a late socket callback) does not
// corrupt shared state, so record it and keep serving.
const crashLine = (event, error) => console.error('[process]', JSON.stringify({
  event,
  name: error?.name || typeof error,
  code: error?.code || null,
  message: String(error?.message ?? error).split('\n')[0].slice(0, 240),
  stack: String(error?.stack || '').split('\n').slice(1, 6).map(line => line.trim()),
}));
process.on('unhandledRejection', reason => crashLine('unhandledRejection', reason));
// A synchronous throw that escaped every handler can leave state half-updated,
// so stop taking traffic: drain what is in flight, then exit non-zero and let
// Render start a clean instance.
process.on('uncaughtException', error => {
  crashLine('uncaughtException', error);
  shutdown('uncaughtException', 1);
});

module.exports = app;
