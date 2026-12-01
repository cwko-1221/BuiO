'use strict';

// OpenTelemetry's advisory HTTP duration boundaries, in milliseconds.
const boundariesMs = [5, 10, 25, 50, 75, 100, 250, 500, 750, 1000, 2500, 5000, 7500, 10000];
const apiModules = new Set([
  'auth', 'buzzer', 'chinese', 'classroom', 'classroom-audience', 'english', 'game', 'games', 'homework', 'multiplication-checklist',
  'pet', 'phonics', 'pokemon-rpg', 'quiz', 'quiz-mode', 'report', 'room-type', 'science-inquiry', 'stats', 'tower-defense', 'whiteboard',
]);
const pageModules = new Map([
  ['/', 'portal'], ['/math', 'math'], ['/quiz.html', 'math'], ['/dashboard.html', 'math'],
  ['/report.html', 'report'], ['/quiz-mode', 'quiz-mode'], ['/quiz-mode/host', 'quiz-mode'],
  ['/chinese/student', 'chinese'], ['/chinese/teacher', 'chinese'], ['/chinese/practice', 'chinese'],
  ['/english/student', 'english'], ['/english/teacher', 'english'], ['/english/practice', 'english'],
  ['/phonics/student', 'phonics'], ['/phonics/teacher', 'phonics'], ['/game/host', 'game'],
  ['/tower-defense/teacher', 'tower-defense'], ['/science-lab/material-changes', 'science-lab'],
  ...['class-teacher', 'class-student', 'teacher', 'student'].map(page => ['/whiteboard/' + page, 'whiteboard']),
  ...['buzzer', 'chinese', 'english', 'game', 'games', 'homework', 'multiplication-checklist', 'pet',
    'phonics', 'pokemon-rpg', 'science-inquiry', 'science-lab', 'tower-defense', 'whiteboard']
    .map(module => ['/' + module, module]),
]);

function httpMetricGroup(path) {
  if (path.startsWith('/api/')) {
    const module = path.slice(5).split('/', 1)[0];
    return apiModules.has(module) ? 'api:' + module : null;
  }
  const module = pageModules.get(path.replace(/\/$/, '') || '/');
  return module ? 'page:' + module : null;
}

function createHttpDurationMetrics() {
  const pending = new Map();
  function record(group, durationMs, status) {
    let summary = pending.get(group);
    if (!summary) {
      summary = { count: 0, serverErrors: 0, aborted: 0, buckets: Array(boundariesMs.length + 1).fill(0) };
      pending.set(group, summary);
    }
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

module.exports = { createHttpDurationMetrics, httpMetricGroup };
