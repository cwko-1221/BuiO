'use strict';

// Starts the agent's own process (pi.mjs, packed into dist) when there is work for it, and
// ends it a few minutes after the last, so that its memory is given back. The process can read
// its own folders only, is given no keys and no database, and asks for everything over the
// message line: an answer from the AI, a look-up, a file kept.
const { fork } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DIST = path.join(__dirname, 'dist'), ENTRY = path.join(DIST, 'pi.mjs');
const DECK = path.join(__dirname, 'deck');  // typefaces, looks and player of the web presentations
const IDLE = 4 * 60000;     // it takes a moment to start, so it waits for the next change to a file
const START = 60000;
const [major, minor] = process.versions.node.split('.').map(Number);
const able = (major > 22 || (major === 22 && minor >= 19)) && fs.existsSync(ENTRY);
const lost = () => Object.assign(new Error('The agent process ended'), { code: 'AGENT_LOST', status: 502, expected: true });

let live = null;
function start() {
  if (live) return live;
  const child = fork(ENTRY, [], { cwd: DIST, serialization: 'advanced', stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    execArgv: ['--permission', `--allow-fs-read=${DIST}`, `--allow-fs-read=${DECK}`, '--allow-worker', '--disable-warning=SecurityWarning', '--max-old-space-size=192', '--max-semi-space-size=2'],
    env: { NODE_ENV: 'production', PI_PACKAGE_DIR: DIST, DECK_DIR: DECK, ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}) } });
  // Pages for the rest of the school come first.
  try { os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* not allowed here */ }
  const self = live = { child, jobs: new Map(), waiting: new Map(), models: new Map(), count: 0, timer: null, ready: null };
  self.ready = new Promise((resolve, reject) => {
    const slow = setTimeout(() => { child.kill(); reject(lost()); }, START);
    self.begun = () => { clearTimeout(slow); resolve(); };
    self.over = () => {
      clearTimeout(slow); clearTimeout(self.timer);
      if (live === self) live = null;
      reject(lost());
      for (const { reject: refuse } of self.waiting.values()) refuse(lost());
      for (const stop of self.models.values()) stop.abort();
      self.waiting.clear(); self.models.clear();
    };
  });
  self.ready.catch(() => {});
  child.once('exit', (code, signal) => { if (!self.closing) console.error('[ai-agent] ended', JSON.stringify({ code, signal })); self.over(); });
  child.once('error', error => { console.error('[ai-agent]', error.message); self.over(); });
  child.on('message', message => { void hear(self, message); });
  return self;
}
const send = (self, message) => { if (self.child.connected) self.child.send(message, () => {}); };
async function hear(self, message) {
  if (message.kind === 'ready') { self.begun(); return; }
  if (message.done) { const open = self.waiting.get(message.done); self.waiting.delete(message.done); if (message.error !== undefined) open?.reject(new Error(message.error)); else open?.resolve(message.value); return; }
  if (message.kind === 'cancel') { self.models.get(message.id)?.abort(); return; }
  const on = self.jobs.get(message.job);
  if (message.kind === 'tool') {
    try { send(self, { answer: message.id, value: await (on || { tool() { throw lost(); } }).tool(message.name, message.args) }); } catch (error) { send(self, { answer: message.id, error: String(error?.message || error) }); }
    return;
  }
  if (message.kind === 'model') {
    const stop = new AbortController();
    self.models.set(message.id, stop);
    try {
      if (!on) throw lost();
      for await (const value of on.model(message.body, stop.signal)) send(self, { stream: message.id, kind: 'data', value: JSON.stringify(value) });
      send(self, { stream: message.id, kind: 'data', value: '[DONE]' });
      send(self, { stream: message.id, kind: 'end' });
    } catch (error) { send(self, { stream: message.id, kind: 'refused', value: String(error?.code || error?.message || error) }); }
    self.models.delete(message.id);
    return;
  }
  on?.[message.kind]?.(message);
}
async function request(what, body) {
  const self = start();
  clearTimeout(self.timer);
  await self.ready;
  const id = ++self.count;
  try { return await new Promise((resolve, reject) => { self.waiting.set(id, { resolve, reject }); send(self, { ...body, do: what, id }); if (!self.child.connected) reject(lost()); }); } finally { rest(self); }
}
function rest(self) {
  clearTimeout(self.timer);
  if (self.jobs.size || self.waiting.size) return;
  self.timer = setTimeout(() => { self.closing = true; if (live === self) live = null; self.child.disconnect(); setTimeout(() => self.child.kill(), 5000).unref(); }, IDLE);
  self.timer.unref();
}

/**
 * One job with an agent of its own. `on` has what it asks for, tool(name, args) and
 * model(body, signal), and what it reports: script, begin, text, reply.
 */
async function open({ brief, tools, history }, on) {
  const job = randomUUID(), self = start();
  self.jobs.set(job, on);
  const close = async () => { if (self.jobs.delete(job) && live === self) await request('close', { job }).catch(() => {}); };
  try { await request('start', { job, brief, tools, history }); } catch (error) { await close(); throw error; }
  return { prompt: (text, images) => request('prompt', { job, text, images }), abort: () => request('abort', { job }).catch(() => {}), close };
}
/** A finished file from its outline: { count, problems, html, bytes }. */
const make = (what, input) => request('make', { what, input });

module.exports = { able, open, make, running: () => live?.child.pid || 0, stop: () => { if (live) { live.closing = true; live.child.kill(); } } };
