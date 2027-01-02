'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
const configPath = require.resolve('../../config');
const config = require(configPath);
require.cache[configPath].exports = { ...config, db: { mode: 'postgres' } };
const db = new PGlite();
const query = async (target, sql, params = []) => {
  const result = params.length ? await target.query(sql, params) : await target.exec(sql);
  const value = Array.isArray(result) ? result[result.length - 1] : result;
  return { ...value, rows: value?.rows || [], rowCount: value?.affectedRows ?? value?.rows?.length ?? 0 };
};
let active = null;
const databasePath = require.resolve('../../math-app/db/database');
require.cache[databasePath] = { id: databasePath, filename: databasePath, loaded: true, exports: {
  getPool: () => ({ query: (sql, params) => query(active || db, sql, params) }),
  withTransaction: fn => db.transaction(async tx => { active = tx; try { return await fn({ query: (sql, params) => query(tx, sql, params) }); } finally { active = null; } }),
} };
const access = require('../repositories/access-lock.repo');
access.classmateIds = async () => ['S1', 'S2'];
const pets = require('../repositories/pet.repo');
const quests = require('../repositories/coast-quest.repo');

test('PostgreSQL: a table from before the hands-on quests gains them, and the class shares what was done', async t => {
  t.after(() => db.close());
  await db.exec(`CREATE TABLE Users (StudentID varchar(20) PRIMARY KEY); INSERT INTO Users VALUES ('S1'),('S2');
    CREATE TABLE PetCoastDailyRewards (StudentID VARCHAR(20) NOT NULL REFERENCES Users(StudentID) ON DELETE CASCADE, RewardDay DATE NOT NULL,
      CompletedCount INTEGER NOT NULL DEFAULT 0, BakeryCount INTEGER NOT NULL DEFAULT 0, PostmanCount INTEGER NOT NULL DEFAULT 0, UpdatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (StudentID, RewardDay));
    INSERT INTO PetCoastDailyRewards (StudentID, RewardDay, CompletedCount, BakeryCount) VALUES ('S1', '${pets.hkDay()}', 4, 4);`);
  const before = await quests.getDailyStatus('S1'); assert.equal(before.bakery, 4); assert.deepEqual(before.deeds, {});
  const run = (id, questType, n) => quests.completeQuest(id, { questType, difficulty: 'mid', idempotencyKey: `${questType}-${n}` });
  assert.equal((await run('S1', 'paint', 1)).rewarded, true); assert.equal((await run('S1', 'paint', 2)).rewarded, true);
  const late = await run('S1', 'cargo', 3); assert.equal(late.rewarded, false); assert.deepEqual(late.daily.deeds, { paint: 2, cargo: 1 });
  assert.deepEqual((await run('S1', 'cargo', 3)).daily.deeds, late.daily.deeds);
  await quests.getDailyStatus('S2'); await run('S2', 'cargo', 1);
  assert.deepEqual(await quests.classDeeds('S2'), { paint: 2, cargo: 2 });
});
