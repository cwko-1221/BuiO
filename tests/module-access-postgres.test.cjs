'use strict';

// The live site keeps the open and closed modules in PostgreSQL.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');

const configPath = require.resolve('../config');
const config = require(configPath);
require.cache[configPath].exports = { ...config, db: { mode: 'postgres' }, hiddenModules: ['phonics'] };
const db = new PGlite();
let down = false;
const databasePath = require.resolve('../math-app/db/database');
require.cache[databasePath] = { id: databasePath, filename: databasePath, loaded: true, exports: {
  getPool: () => ({ query: async (sql, params) => {
    if (down) throw Object.assign(new Error('connection lost'), { code: 'ECONNRESET' });
    return db.query(sql, params);
  } }),
} };
const load = () => { delete require.cache[require.resolve('../shared/module-access')]; return require('../shared/module-access'); };

test('PostgreSQL keeps each choice, merges two administrators and survives a lost connection', async t => {
  t.after(() => db.close());
  const first = load();
  await first.ready(); // no settings table yet
  assert.deepEqual(first.hidden(), ['phonics']);

  const second = load(); // another server process that has read nothing yet
  assert.deepEqual(await first.setHidden('pet', true), ['pet', 'phonics']);
  assert.deepEqual(await second.setHidden('phonics', false), ['pet'], 'the first change is kept');
  assert.deepEqual(JSON.parse((await db.query("SELECT SettingValue AS value FROM PlatformSettings WHERE SettingKey='moduleAccess'")).rows[0].value),
    { pet: true, phonics: false });

  const restarted = load();
  await restarted.ready();
  assert.deepEqual(restarted.hidden(), ['pet']);

  down = true;
  await assert.rejects(restarted.setHidden('pet', false), /connection lost/);
  assert.deepEqual(restarted.hidden(), ['pet'], 'a failed save changes nothing');
  const errors = t.mock.method(console, 'error', () => {});
  const offline = load();
  await offline.ready();
  assert.deepEqual(offline.hidden(), ['phonics'], 'without the database the starting list applies');
  assert.equal(errors.mock.callCount(), 1);
});
