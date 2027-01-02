'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Snowmen, readSnowman } = require('../server/coast-snowmen');
const { Rides } = require('../server/coast-rides');

const at = [352, 6, 207, 1.2], ming = { studentId: 'A1', name: 'Ming' }, ying = { studentId: 'A2', name: 'Ying' };
const build = (men, player, x = 352, now = 0) => {
  for (const stage of [1, 2, 3]) men.put('5A', player, { at: [x, 6, 207, 0], stage, look: [0, 0, 0] }, now);
  return men.put('5A', player, { at: [x, 6, 207, .5], stage: 4, look: [2, 1, 0] }, now);
};

test('only a snowman that could be built is accepted', () => {
  assert.ok(readSnowman({ at, stage: 1, look: [0, 0, 0] }));
  for (const bad of [null, {}, { at, stage: 5, look: [0, 0, 0] }, { at, stage: 1.5, look: [0, 0, 0] }, { at, stage: 1, look: [5, 0, 0] }, { at, stage: 1, look: [0, 0] },
    { at: [121, 4, 117, 0], stage: 1, look: [0, 0, 0] }, { at: [352, 6, NaN, 0], stage: 1, look: [0, 0, 0] }]) assert.equal(readSnowman(bad), null);
});

test('a class sees each stage, keeps the finished ones, and hears nothing of who built them but the name', () => {
  const men = new Snowmen(), first = men.put('5A', ming, { at, stage: 1, look: [0, 0, 0] }, 0);
  assert.deepEqual(first, { row: { id: 1, name: 'Ming', at, stage: 1, look: [0, 0, 0] }, gone: [] });
  assert.equal(men.put('5A', ming, { at, stage: 2, look: [0, 0, 0] }, 1).row.id, 1, 'the next ball goes on the same one');
  assert.equal(men.put('5A', ying, { at: [360, 6, 207, 0], stage: 1, look: [0, 0, 0] }, 1).row.id, 2);
  men.put('5A', ming, { at, stage: 4, look: [2, 3, 1] }, 2);
  assert.deepEqual(men.rows('5A', 3).map(s => [s.name, s.stage]), [['Ming', 4], ['Ying', 1]]);
  assert.deepEqual(men.rows('5B', 3), [], 'other classes have snowmen of their own');
  assert.deepEqual(men.put('5A', ying, { at, stage: 0, look: [0, 0, 0] }, 4), { row: null, gone: [2] }, 'one given up is taken away');
  assert.deepEqual(men.put('5A', ming, { at, stage: 0, look: [0, 0, 0] }, 5), { row: null, gone: [] }, 'a finished one cannot be');
});

test('the oldest melts when a pupil builds a fourth, and all of them after a day', () => {
  const men = new Snowmen();
  for (const x of [340, 345, 350]) build(men, ming, x);
  assert.equal(men.rows('5A', 1).length, 3);
  assert.deepEqual(men.put('5A', ming, { at, stage: 1, look: [0, 0, 0] }, 1).gone, [1]);
  for (let i = 0; i < 60; i++) build(men, { studentId: 'S' + i, name: 'S' + i }, 330 + i, 2);
  assert.equal(men.rows('5A', 3).length, 40, 'and the class has room for forty');
  assert.deepEqual(men.rows('5A', 25 * 60 * 60 * 1000), []);
});

test('a snowmobile stays where it was left, even by a pupil whose connection broke', () => {
  const rides = new Rides(), rider = { id: 1, name: 'Ming' };
  assert.equal(rides.take('sled-blue', rider, [314, 5, 170, 0], 0).ok, true);
  rides.move(rider, [440, 69, 115, 1], 10);
  rides.leave(rider, null, 20);
  assert.deepEqual(rides.row('sled-blue').at, [440, 69, 115, 1]);
});
