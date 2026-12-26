'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
const configPath = require.resolve('../../config'), config = require(configPath);
const postgres = process.env.LIFE_JSON !== '1';
const db = postgres ? new PGlite() : null; let active;
const query = async (target, sql, params = []) => { const result = params.length ? await target.query(sql, params) : await target.exec(sql), value = Array.isArray(result) ? result[result.length - 1] : result; return { ...value, rows: value?.rows || [], rowCount: value?.affectedRows ?? value?.rows?.length ?? 0 }; };
require.cache[configPath].exports = { ...config, db: { mode: postgres ? 'postgres' : 'json' } };
const databasePath = require.resolve('../../math-app/db/database');
require.cache[databasePath] = { id: databasePath, filename: databasePath, loaded: true, exports: {
  getPool: () => ({ query: (sql, params) => query(active || db, sql, params) }),
  withTransaction: fn => db.transaction(async tx => { active = tx; try { return await fn({ query: (sql, params) => query(tx, sql, params) }); } finally { active = null; } }),
} };
const json = { users: [], academicYears: [], studentAcademicYears: [] }; const storePath = require.resolve('../../db/jsonStore');
require.cache[storePath] = { id: storePath, filename: storePath, loaded: true, exports: { load: () => json, save: () => {} } };
const life = require('../repositories/life.repo'), pets = require('../repositories/pet.repo');
const now = Date.parse('2026-12-26T12:00:00+08:00');
test(`a daily life is kept for each pupil (${postgres ? 'PostgreSQL' : 'JSON'})`, async t => {
  if (postgres) { t.after(() => db.close()); await db.exec(`CREATE TABLE Users (StudentID varchar(20) PRIMARY KEY); INSERT INTO Users VALUES ('S001'),('S002');`); }
  const owned = async id => (postgres ? (await db.query('SELECT Quantity AS n FROM PetInventory WHERE StudentID=$1 AND ItemID=$2', ['S001', id])).rows[0]?.n ?? 0 : json.petInventory.find(r => r.studentId === 'S001' && r.itemId === id)?.quantity ?? 0);
  const first = await life.read('S001', now); assert.ok(first.state.seed); assert.equal((await life.read('S001', now)).state.seed, first.state.seed); assert.notEqual((await life.read('S002', now)).state.seed, first.state.seed);
  const batch = { id: 'batch-0001', actions: [{ kind: 'begin', at: now }, { kind: 'letter', id: 'welcome', at: now }, { kind: 'craft', id: 'life-logstool', at: now }, { kind: 'dig', i: 77, at: now }] };
  const r = await life.act('S001', batch, now); assert.deepEqual(r.furniture, ['life-logstool']); assert.deepEqual(r.refused, [{ index: 3, kind: 'dig', why: 'unknown' }]); assert.equal(r.state.shells, 1500); assert.equal(r.state.batches, undefined); assert.equal(await owned('life-logstool'), 1);
  const again = await life.act('S001', batch, now); assert.ok(again.replayed); assert.equal(again.state.shells, 1500); assert.equal(await owned('life-logstool'), 1, 'a repeated batch gives nothing twice');
  await assert.rejects(life.act('S001', { id: 'x', actions: [] }, now)); await assert.rejects(life.act('S001', { id: 'batch-0002', actions: [] }, now));
  const styled = await life.act('S001', { id: 'batch-0003', actions: [{ kind: 'style', wall: 'sunny-oak' }, { kind: 'style', floor: 'lava-den' }] }, now); assert.equal(styled.state.styles.wall, 'sunny-oak'); assert.equal(styled.refused.length, 1, 'a wall not owned cannot be used');
  const far = { id: 'p', itemId: 'life-logstool', x: 15, y: 11, rotation: 0, layer: 'furniture' }; await assert.rejects(pets.saveRoom('S001', { themeId: 'sunny-oak', visibility: 'class', placements: [far] }), /outside/);
  if (postgres) await db.query(`UPDATE PetLifeState SET State=jsonb_set(State,'{shells}','99999') WHERE StudentID='S001'`); else json.petLifeStates.find(x => x.studentId === 'S001').state.shells = 99999;
  assert.equal((await life.act('S001', { id: 'batch-0004', actions: [{ kind: 'build' }, { kind: 'pay', n: 18000 }, { kind: 'home' }] }, now)).state.house.size, 1);
  assert.equal((await pets.saveRoom('S001', { themeId: 'sunny-oak', visibility: 'class', placements: [far] })).placements.length, 1, 'the bigger house has room for it');
  const [visit] = await pets.listVisitableRooms(['S001']); assert.deepEqual(visit.house, { size: 1, wall: 'sunny-oak', floor: null, name: '' });
  if (postgres) { await db.query(`DELETE FROM Users WHERE StudentID='S001'`); assert.equal((await db.query('SELECT * FROM PetLifeState')).rows.length, 1); } else { pets.purgeJsonStudent('S001'); assert.equal(json.petLifeStates.length, 1); }
});
