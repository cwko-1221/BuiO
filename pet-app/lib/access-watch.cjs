'use strict';

const { createHash } = require('node:crypto');

// Leave room for school-network delays before the browser's 12 s slow
// warning and 15 s deadline. Teacher changes still wake waiters immediately.
const maxWaitMs = 8_000;

function accessVersion({ academicYear, className, locked, note, endsAt, nextChangeAt }) {
  const status = JSON.stringify([academicYear, className, locked, note, endsAt, nextChangeAt]);
  return createHash('sha256').update(status).digest('hex').slice(0, 24);
}

function createAccessWatch(repository) {
  const waiting = new Set();
  let revision = 0;
  repository.events.on('changed', () => {
    revision++;
    for (const wake of waiting) wake();
  });

  function wait(res, since, duration) {
    if (since !== revision || res.destroyed || duration <= 0) return;
    return new Promise(resolve => {
      const wake = () => {
        clearTimeout(timer);
        res.removeListener('close', wake);
        waiting.delete(wake);
        resolve();
      };
      const timer = setTimeout(wake, duration);
      waiting.add(wake);
      res.once('close', wake);
    });
  }

  return async (studentId, knownVersion, res) => {
    const started = Date.now();
    let watchedMs = 0;
    let result;
    do {
      const since = revision;
      const access = await repository.studentStatus(studentId);
      result = { access, accessVersion: accessVersion(access) };
      if (res.destroyed || result.accessVersion !== knownVersion) break;
      const left = started + maxWaitMs - Date.now();
      if (left <= 0) break;
      const boundary = Date.parse(access.nextChangeAt);
      const delay = Number.isFinite(boundary) ? Math.max(0, boundary - Date.now()) : left;
      if (delay > 0) {
        const parkedAt = performance.now();
        await wait(res, since, Math.min(left, delay));
        watchedMs += performance.now() - parkedAt;
      }
    } while (!res.destroyed);
    return { ...result, watchedMs: Math.round(watchedMs) };
  };
}

module.exports = { createAccessWatch };
