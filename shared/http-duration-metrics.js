'use strict';

// OpenTelemetry's advisory HTTP duration boundaries, in milliseconds.
const boundariesMs = [5, 10, 25, 50, 75, 100, 250, 500, 750, 1000, 2500, 5000, 7500, 10000];
const apiModules = new Set([
  'ai-chat', 'auth', 'buzzer', 'chinese', 'class-games', 'classroom', 'classroom-audience', 'english', 'game', 'games', 'homework', 'multiplication-checklist', 'online-homework',
  'pet', 'phonics', 'pokemon-rpg', 'quiz', 'quiz-mode', 'report', 'room-type', 'science-inquiry', 'science-lab', 'stats', 'tower-defense', 'whiteboard',
]);
const pageModules = new Map([
  ['/', 'portal'], ['/math', 'math'], ['/quiz.html', 'math'], ['/dashboard.html', 'math'],
  ['/report.html', 'report'], ['/quiz-mode', 'quiz-mode'], ['/quiz-mode/host', 'quiz-mode'],
  ['/chinese/student', 'chinese'], ['/chinese/teacher', 'chinese'], ['/chinese/practice', 'chinese'],
  ['/english/student', 'english'], ['/english/teacher', 'english'], ['/english/practice', 'english'],
  ['/phonics/student', 'phonics'], ['/phonics/teacher', 'phonics'], ['/game/host', 'game'],
  ['/tower-defense/teacher', 'tower-defense'], ['/science-lab/material-changes', 'science-lab'],
  ['/science-lab/teacher', 'science-lab'],
  ...['class-teacher', 'class-student', 'teacher', 'student'].map(page => ['/whiteboard/' + page, 'whiteboard']),
  ...['ai-chat', 'buzzer', 'chinese', 'class-games', 'english', 'game', 'games', 'homework', 'multiplication-checklist', 'online-homework', 'pet',
    'phonics', 'pokemon-rpg', 'science-inquiry', 'science-lab', 'tower-defense', 'whiteboard']
    .map(module => ['/' + module, module]),
]);

function httpMetricGroup(path, quality) {
  if (path.startsWith('/api/')) {
    const module = path.slice(5).split('/', 1)[0];
    return apiModules.has(module) ? 'api:' + module : null;
  }
  const module = pageModules.get(path.replace(/\/$/, '') || '/');
  if (module) return 'page:' + module;
  if (path.startsWith('/quiz-mode/media/')) return 'asset:quiz-images';
  if (path.startsWith('/pet/assets/')) {
    if (!path.endsWith('.glb')) return 'asset:pet';
    return quality === 'compact-v1' ? 'asset:pet-glb-compact' : 'asset:pet-glb';
  }
  if (path.startsWith('/socket.io/')) return null; // Engine.IO bypasses the Express response pipeline.
  if (assetExtension.test(path)) return 'asset:' + assetGroup(path.split('/', 2)[1]);
  return null;
}

const assetExtension = /\.(?:js|mjs|css|json|wasm|glb|png|jpe?g|webp|avif|svg|ico|mp[34]|og[ag]|woff2?|webm|wav)$/i;
function assetGroup(segment) {
  if (segment === 'shared' || segment === 'src' || segment === 'portal-assets') return 'shared';
  if (segment === 'vendor') return 'vendor';
  if (segment === 'math-app') return 'math';
  return apiModules.has(segment) || ['pokemon-rpg', 'report-app'].includes(segment) ? segment : 'other';
}

// Installed before compression to count encoded bytes handed to Node, including partial bodies.
function countResponseBody(req, res) {
  if (req.method === 'HEAD') return () => 0;
  let bytes = 0;
  const write = res.write;
  const end = res.end;
  function count(chunk, encoding) {
    if (res.statusCode === 204 || res.statusCode === 304) return;
    if (typeof chunk === 'string') bytes += Buffer.byteLength(chunk, typeof encoding === 'string' ? encoding : undefined);
    else if (ArrayBuffer.isView(chunk)) bytes += chunk.byteLength;
  }
  res.write = function (chunk, encoding, callback) {
    count(chunk, encoding);
    return write.apply(this, arguments);
  };
  res.end = function (chunk, encoding, callback) {
    count(chunk, encoding);
    return end.apply(this, arguments);
  };
  return () => bytes;
}

function createHttpDurationMetrics() {
  const pending = new Map();
  function record(group, durationMs, status, bodyBytes = 0) {
    let summary = pending.get(group);
    if (!summary) {
      summary = { count: 0, serverErrors: 0, aborted: 0, bodyBytes: 0, buckets: Array(boundariesMs.length + 1).fill(0) };
      pending.set(group, summary);
    }
    summary.bodyBytes += bodyBytes;
    if (status === null) {
      summary.aborted++;
      return;
    }
    summary.count++;
    if (status >= 500) summary.serverErrors++;
    let bucket = 0;
    while (bucket < boundariesMs.length && durationMs > boundariesMs[bucket]) bucket++;
    summary.buckets[bucket]++;
  }
  function drain() {
    if (!pending.size) return null;
    const groups = Object.fromEntries(pending);
    pending.clear();
    return { boundariesMs, groups };
  }
  return { record, drain };
}

module.exports = { createHttpDurationMetrics, httpMetricGroup, countResponseBody };
