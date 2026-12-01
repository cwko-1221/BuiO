'use strict';
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const { requests } = require('./request-metrics');

// Keep expensive password checks off the HTTP and game event loop. Hold queued
// jobs here so a disconnected request can free its slot before the worker runs it.
function createPasswordPool({ maxPending = 64, timeoutMs = 60000 } = {}) {
  let worker, active, sequence = 0, closed = false;
  const queued = new Map();
  const unavailable = () => Object.assign(new Error('登入服務正忙，請稍候再試。'), { status: 503, retryable: true });

  function settle(job, error, result) {
    if (job.settled) return;
    job.settled = true;
    job.signal?.removeEventListener('abort', job.cancel);
    if (error) job.reject(error);
    else job.resolve(result);
  }

  function finish(job, error, result) {
    clearTimeout(job.timer);
    settle(job, error, result);
  }

  function retire(target) {
    if (worker !== target) return;
    worker = undefined;
    if (active) finish(active, unavailable());
    active = undefined;
    for (const job of queued.values()) finish(job, unavailable());
    queued.clear();
    return target.terminate();
  }

  function record(job, phase, began) {
    if (job.metrics) job.metrics.phases[phase] = performance.now() - began;
  }

  function startNext() {
    if (active) return;
    const next = queued.values().next().value;
    if (!next) {
      worker?.unref();
      return;
    }
    if (!worker) {
      try {
        const target = worker = new Worker(path.join(__dirname, 'password-worker.cjs'));
        target.on('message', ({ id, result, failed }) => {
          if (worker !== target || active?.id !== id) return;
          const done = active;
          active = undefined;
          record(done, 'passwordWork', done.startedAt);
          finish(done, failed ? unavailable() : null, result);
          startNext();
        });
        target.on('error', () => retire(target));
        target.on('exit', () => retire(target));
      } catch {
        for (const job of queued.values()) finish(job, unavailable());
        queued.clear();
        return;
      }
    }
    queued.delete(next.id);
    active = next;
    worker.ref();
    next.startedAt = performance.now();
    if (next.metrics) next.metrics.passwordStartedAt = next.startedAt;
    record(next, 'passwordQueue', next.queuedAt);
    try {
      const { id, operation, password, value } = next;
      worker.postMessage({ id, operation, password, value });
    } catch {
      void retire(worker);
    }
  }

  function run(operation, password, value, signal) {
    if (signal?.aborted) return Promise.reject(signal.reason);
    if (closed || queued.size + Number(Boolean(active)) >= maxPending) return Promise.reject(unavailable());
    return new Promise((resolve, reject) => {
      const job = { id: ++sequence, operation, password, value, signal, resolve, reject, queuedAt: performance.now(), metrics: requests.getStore() };
      if (job.metrics) { job.metrics.passwordQueuedAt = job.queuedAt; delete job.metrics.passwordStartedAt; }
      job.cancel = () => {
        if (queued.delete(job.id)) finish(job, signal.reason);
        else settle(job, signal.reason);
      };
      job.timer = setTimeout(() => {
        if (active === job) void retire(worker);
        else if (queued.delete(job.id)) finish(job, unavailable());
      }, timeoutMs);
      signal?.addEventListener('abort', job.cancel, { once: true });
      queued.set(job.id, job);
      startNext();
    });
  }

  async function close() {
    closed = true;
    if (worker) await retire(worker);
  }
  return { compare: (password, hash, { signal } = {}) => run('compare', password, hash, signal),
    hash: (password, rounds = 10) => run('hash', password, rounds), close };
}

module.exports = { ...createPasswordPool(), createPasswordPool };
