'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { setTimeout: pause } = require('node:timers/promises');
const { test } = require('node:test');
const { createAccessWatch } = require('../lib/access-watch.cjs');

const status = { academicYear: 'test', className: '5A', locked: false, note: '', endsAt: null, nextChangeAt: null };
const reply = () => Object.assign(new EventEmitter(), { destroyed: false });

test('only a changed access state wakes a whole class and unrelated classes keep waiting', async () => {
  const events = new EventEmitter();
  let change = false;
  const read = createAccessWatch({
    events,
    async studentStatus(student) {
      const locked = change && student.startsWith('A');
      return { ...status, locked, className: student.startsWith('A') ? '5A' : '5B', serverNow: Date.now() };
    },
  });
  const first = await read('A0', undefined, reply());
  const check = await read('B0', undefined, reply());
  let bResolved = false;
  const b = reply();
  const waitingB = read('B0', check.accessVersion, b).then(value => { bResolved = true; return value; });
  const responses = Array.from({ length: 30 }, (_, index) => read('A' + index, first.accessVersion, reply()));
  await pause(20);
  assert.equal(events.listenerCount('changed'), 1);
  change = true;
  events.emit('changed');
  const locked = await Promise.all(responses);
  assert.ok(locked.every(result => result.access.locked && result.watchedMs > 0));
  assert.equal(bResolved, false);
  b.destroyed = true;
  b.emit('close');
  await waitingB;
  assert.equal(b.listenerCount('close'), 0);
});

test('known timetable boundaries wake the request without a change event', async () => {
  const events = new EventEmitter();
  const boundary = Date.now() + 100;
  const read = createAccessWatch({
    events,
    async studentStatus() {
      const serverNow = Date.now();
      const locked = serverNow >= boundary;
      return { ...status, serverNow, locked, nextChangeAt: locked ? null : new Date(boundary).toISOString() };
    },
  });
  const open = await read('A0', undefined, reply());
  const result = await read('A0', open.accessVersion, reply());
  assert.ok(result.access.locked);
  assert.ok(result.watchedMs > 0 && result.watchedMs < 1000);
  assert.notEqual(result.accessVersion, open.accessVersion);
});
