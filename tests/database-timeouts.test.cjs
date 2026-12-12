'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { PGlite } = require('@electric-sql/pglite');

test('SQL deadlines stay local, rollback is safe, and a transport timeout discards the client', async t => {
  const engine = new PGlite();
  t.after(() => engine.close());
  process.env.SUPABASE_DB_URL = 'postgres://isolated-fixture';
  Object.assign(process.env, { DB_READ_TIMEOUT_MS: '8000', DB_STATEMENT_TIMEOUT_MS: '15000',
    DB_LOCK_TIMEOUT_MS: '3000', DB_REPORT_TIMEOUT_MS: '30000', DB_QUERY_TIMEOUT_MS: '25000' });
  const releases = [], deadlines = [];
  const client = {
    release(discard) { releases.push(discard); },
    async query(sql) {
      if (typeof sql !== 'string') {
        deadlines.push(sql.query_timeout);
        return engine.query(sql.text, sql.values);
      }
      return (await engine.exec(sql)).at(-1);
    },
  };
  const pg = require('pg');
  const original = pg.Pool;
  pg.Pool = class extends EventEmitter {
    async connect() { return client; }
    query(text) { return client.query(text); }
    async end() {}
  };
  const db = require('../math-app/db/database');
  t.after(async () => { pg.Pool = original; await db.close(); });
  const settings = "SELECT current_setting('statement_timeout') AS statement, current_setting('lock_timeout') AS lock";
  const originalSettings = (await engine.query(settings)).rows[0];
  await db.withTransaction(async tx => {
    assert.deepEqual((await tx.query(settings)).rows[0], { statement: '15s', lock: '3s' });
  });
  assert.deepEqual((await db.reportQuery(settings, [])).rows[0], { statement: '30s', lock: '3s' });
  assert.deepEqual((await db.queryWithRetry(settings)).rows[0], originalSettings);
  assert.deepEqual(deadlines, [32000, 8000]);
  for (const code of ['55P03', '57014']) {
    await assert.rejects(db.withTransaction(async tx => {
      await tx.query('CREATE TABLE temporary_attempt (i integer)');
      throw Object.assign(Error('canceling statement due to statement timeout'), { code });
    }), e => e.code === code && e.retryable);
    assert.equal((await engine.query("SELECT to_regclass('temporary_attempt') AS name")).rows[0].name, null);
    assert.deepEqual((await engine.query(settings)).rows[0], originalSettings);
  }
  await assert.rejects(db.withTransaction(async () => { throw Error('Query read timeout'); }), /Query read timeout/);
  assert.deepEqual(releases, [false, false, false, false, true]);
  await engine.exec('ROLLBACK');
});
