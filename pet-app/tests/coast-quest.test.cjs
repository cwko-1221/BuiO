'use strict';
// The harbour's shared lighthouse on real PostgreSQL, upgrading a table made before it existed.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
const configPath = require.resolve('../../config');
const config = require(configPath);
require.cache[configPath].exports = { ...config, db: { mode: 'postgres' } };
const db = new PGlite(); let active;
const query = async (target, sql, params = []) => {
  const result = params.length ? await target.query(sql, params) : await target.exec(sql);
  const value = Array.isArray(result) ? result[result.length - 1] : result;
  return { ...value, rows: value?.rows || [] };
};
const databasePath = require.resolve('../../math-app/db/database');
require.cache[databasePath] = { id: databasePath, filename: databasePath, loaded: true, exports: {
  getPool: () => ({ query: (sql, params) => query(active || db, sql, params) }),
  withTransaction: fn => db.transaction(async tx => { active = tx; try { return await fn({ query: (sql, params) => query(tx, sql, params) }); } finally { active = null; } }),
} };
const accessPath = require.resolve('../repositories/access-lock.repo');
const classes = { S1: '5A', S2: '5A', S3: '5B' };
require.cache[accessPath] = { id: accessPath, filename: accessPath, loaded: true, exports: {
  classmateIds: async id => Object.keys(classes).filter(other => classes[other] === classes[id]),
} };
const coast = require('../repositories/coast-quest.repo');

test('lighthouse lights add up per class, once per word, beyond the daily reward cap', async t => {
  t.after(() => db.close());
  await db.exec(`CREATE TABLE Users (StudentID varchar(20) PRIMARY KEY); INSERT INTO Users VALUES ('S1'),('S2'),('S3');
    CREATE TABLE PetCoastDailyRewards (StudentID VARCHAR(20) NOT NULL REFERENCES Users(StudentID) ON DELETE CASCADE, RewardDay VARCHAR(10) NOT NULL,
      CompletedCount INTEGER NOT NULL DEFAULT 0, BakeryCount INTEGER NOT NULL DEFAULT 0, PostmanCount INTEGER NOT NULL DEFAULT 0,
      UpdatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (StudentID, RewardDay));
    INSERT INTO PetCoastDailyRewards (StudentID, RewardDay, CompletedCount, BakeryCount) VALUES ('S1', '2026-01-01', 3, 3);`);
  assert.deepEqual(await coast.classLights('S1'), { count: 0, goal: 20 });
  assert.equal((await db.query(`SELECT BakeryCount AS n, LanternCount AS l FROM PetCoastDailyRewards WHERE RewardDay='2026-01-01'`)).rows[0].n, 3);

  const spell = (id, key, questType = 'lantern') => coast.completeQuest(id, { questType, difficulty: 'mid', idempotencyKey: key });
  const first = await spell('S1', 'lantern:a');
  assert.equal(first.rewarded, true); assert.equal(first.coins, 12); assert.equal(first.daily.lantern, 1);
  assert.deepEqual(await spell('S1', 'lantern:a'), first);
  await spell('S2', 'lantern:a'); await spell('S3', 'lantern:a'); await spell('S1', 'bakery:b', 'bakery');
  assert.equal((await coast.classLights('S1')).count, 2);
  assert.equal((await coast.classLights('S3')).count, 1);

  for (let i = 0; i < 6; i++) await spell('S1', 'lantern:more-' + i);
  const status = await coast.getDailyStatus('S1');
  assert.equal(status.completed, 6); assert.equal(status.remaining, 0); assert.equal(status.lantern, 7); assert.equal(status.bakery, 1);
  const late = await spell('S1', 'lantern:late');
  assert.equal(late.rewarded, false); assert.equal(late.coins, 0);
  assert.equal((await coast.classLights('S2')).count, 9);
  // Deeds for the town add up for the class in the same way, each under its own name.
  await spell('S1', 'paint:1', 'paint'); await spell('S1', 'paint:1', 'paint'); await spell('S2', 'paint:1', 'paint'); await spell('S3', 'cargo:1', 'cargo');
  assert.deepEqual(await coast.classDeeds('S2'), { paint: 2 });
  assert.deepEqual(await coast.classDeeds('S3'), { cargo: 1 });
  assert.deepEqual((await coast.getDailyStatus('S1')).deeds, { paint: 1 });
  assert.equal((await coast.classLights('S2')).count, 9);
  await assert.rejects(spell('S1', 'x', 'anything-else'), { status: 400 });
});
