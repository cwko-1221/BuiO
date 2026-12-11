'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { runSchema, splitStatements, analyse, guardPool } = require('../shared/schema-guard');

// A fake pg query: answers the catalog probe from fixture sets, records scripts.
function fakeQuery({ indexes = [], columns = [], failCatalog = false } = {}) {
  const sent = [];
  const query = async (text, params) => {
    if (params && /to_regclass/.test(text)) {
      if (failCatalog) throw new Error('catalog unavailable');
      const [names, tables, cols] = params;
      return { rows: [{
        indexes: names.map(name => indexes.includes(name)),
        columns: tables.map((table, i) => columns.includes(`${table}.${cols[i]}`)),
      }] };
    }
    sent.push(text);
    return { command: 'OK', rows: [] };
  };
  return { query, sent };
}

test('existing indexes and columns are skipped; everything else still runs in order', async () => {
  const script = `
    CREATE TABLE IF NOT EXISTS PetWallets (StudentID TEXT PRIMARY KEY);
    CREATE INDEX IF NOT EXISTS idx_wallet_student ON PetWallets(StudentID);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_new_one ON PetWallets(StudentID);
    ALTER TABLE PetCoinPusherPlays ADD COLUMN IF NOT EXISTS RewardPerCoin INTEGER NOT NULL DEFAULT 1 CHECK (RewardPerCoin BETWEEN 1 AND 100);
    ALTER TABLE PetWallets ADD COLUMN IF NOT EXISTS Balance NUMERIC(10,2) DEFAULT 0, ADD COLUMN IF NOT EXISTS Note TEXT;`;
  const { query, sent } = fakeQuery({
    indexes: ['idx_wallet_student'],
    columns: ['PetCoinPusherPlays.rewardpercoin', 'PetWallets.balance'],
  });
  await runSchema(query, script);
  assert.equal(sent.length, 1);
  assert.match(sent[0], /CREATE TABLE IF NOT EXISTS PetWallets/);
  assert.doesNotMatch(sent[0], /idx_wallet_student/, 'existing index must not take a table lock');
  assert.match(sent[0], /idx_new_one/, 'a missing index must still be created');
  assert.doesNotMatch(sent[0], /RewardPerCoin/, 'existing column must not take ACCESS EXCLUSIVE');
  assert.match(sent[0], /ADD COLUMN IF NOT EXISTS Note/, 'one missing column keeps the whole ALTER');
});

test('statements the guard cannot prove are left untouched', async () => {
  const script = `
    ALTER TABLE PetWallets ADD COLUMN IF NOT EXISTS Balance INT, ADD CONSTRAINT positive CHECK (Balance >= 0);
    DO $$ BEGIN CREATE INDEX IF NOT EXISTS idx_inside_do ON PetWallets(StudentID); END $$;
    CREATE INDEX idx_plain ON PetWallets(StudentID);`;
  const { query, sent } = fakeQuery({ indexes: ['idx_inside_do', 'idx_plain'], columns: ['PetWallets.balance'] });
  await runSchema(query, script);
  assert.deepEqual(sent, [script], 'mixed ALTER, DO blocks and plain CREATE INDEX run exactly as written');
});

test('all-satisfied scripts send nothing; catalog failure falls back to the original', async () => {
  const script = `CREATE INDEX IF NOT EXISTS idx_a ON T(a);\n-- trailing comment\nALTER TABLE T ADD COLUMN IF NOT EXISTS b INT;`;
  const done = fakeQuery({ indexes: ['idx_a'], columns: ['T.b'] });
  const result = await runSchema(done.query, script);
  assert.deepEqual(done.sent, []);
  assert.equal(result.command, 'SKIP');
  const broken = fakeQuery({ failCatalog: true });
  await runSchema(broken.query, script);
  assert.deepEqual(broken.sent, [script]);
});

test('identifier handling follows Postgres folding and schema qualification', () => {
  assert.deepEqual(analyse('ALTER TABLE public."Mixed" ADD COLUMN IF NOT EXISTS "CamelCol" INT;').columns, [['public."Mixed"', 'CamelCol']]);
  assert.deepEqual(analyse('CREATE INDEX IF NOT EXISTS idx_x ON app.items (id);').indexes, ['app.idx_x']);
  assert.deepEqual(splitStatements("SELECT ';' AS a; SELECT $tag$ ; $tag$; SELECT 1").length, 3);
});

test('guardPool only intercepts parameterless schema scripts', async () => {
  const calls = [];
  const pool = { query: async (text, params) => { calls.push([text, params]); return { rows: [{ indexes: [], columns: [] }] }; } };
  guardPool(pool);
  await pool.query('SELECT $1::int', [1]);
  await pool.query('SELECT 1');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_q ON T(a);');
  assert.deepEqual(calls[0], ['SELECT $1::int', [1]]);
  assert.deepEqual(calls[1], ['SELECT 1', undefined]);
  assert.match(calls[2][0], /to_regclass/, 'schema scripts consult the catalog first');
});

test('every runtime schema statement in the repository is recognised', () => {
  const root = path.join(__dirname, '..');
  const skip = new Set(['node_modules', 'dist', 'artifacts', 'scripts', 'tests', 'public', 'client', 'src', 'exports', 'tools', 'art-source', 'mobile-app', '.git', 'tmp', '.codex', 'data', 'db']);
  const missed = [];
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (skip.has(entry.name)) continue;
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) { walk(file); continue; }
      if (!/\.c?js$/.test(entry.name) || file.endsWith('schema-guard.js')) continue;
      const source = fs.readFileSync(file, 'utf8');
      for (const literal of source.match(/`[^`]*`/g) || []) {
        for (const statement of splitStatements(literal.slice(1, -1).replace(/\$\{[^}]*\}/g, 'x'))) {
          if (/CREATE\s+(UNIQUE\s+)?INDEX\s+IF\s+NOT\s+EXISTS|ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS/i.test(statement)
            && !/^\s*DO\s/i.test(statement) && !analyse(statement)) missed.push(`${path.relative(root, file)}: ${statement.trim().slice(0, 120)}`);
        }
      }
    }
  })(root);
  assert.deepEqual(missed, [], 'these statements would still lock their table on every boot');
});
