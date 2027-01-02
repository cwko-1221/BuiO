// Pass a temporary @electric-sql/pglite installation directory to test the real PostgreSQL SQL engine.
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { PGlite } = require(process.argv[2] ? path.resolve(process.argv[2]) : '@electric-sql/pglite');
const engine = new PGlite();
process.env.NODE_ENV = 'development';
process.env.SUPABASE_DB_URL = 'postgres://isolated-test-only';
const statements = [];
async function query(db, text, values = []) {
  if (text.includes('BuzzerSessions')) statements.push({ text, values });
  const result = !values.length && text.includes(';') ? (await db.exec(text)).at(-1) : await db.query(text, values);
  return { ...result, rowCount: result.affectedRows || result.rows.length };
}
const dbPath = require.resolve('../math-app/db/database');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: {
  getPool: () => ({ query: (text, values) => query(engine, text, values) }),
  queryWithRetry: (text, values) => query(engine, text, values),
  withTransaction: fn => engine.transaction(tx => fn({ query: (text, values) => query(tx, text, values) })),
} };
await engine.exec(`CREATE TABLE Users(StudentID VARCHAR(20) PRIMARY KEY, Name VARCHAR(120), Role VARCHAR(20),
  ClassName VARCHAR(20), ClassNo INTEGER, ChineseGroup VARCHAR(20), EnglishGroup VARCHAR(20), MathGroup VARCHAR(20), Language VARCHAR(20));
  INSERT INTO Users(StudentID,Name,Role,ClassName,ClassNo) VALUES
    ('T001','老師','teacher',NULL,NULL),('S001','學生一','student','5A',1),('S002','學生二','student','5A',2),('S003','別班學生','student','5B',1);`);
const repo = require('../buzzer-app/repository');
const teacher = { studentId: 'T001', role: 'teacher' };
const first = { studentId: 'S001', role: 'student' };
const second = { studentId: 'S002', role: 'student' };
try {
  const room = await repo.create(teacher, { className: '5A', points: 10 });
  const id = room.id;
  await repo.action(id, first, { action: 'join' }); await repo.action(id, second, { action: 'join' });
  await repo.action(id, teacher, { action: 'start', round: 0 });
  await repo.action(id, first, { action: 'ready', round: 1, visible: true, clockReady: true, rtt: 20 });
  assert.equal((await repo.get(id, teacher)).phase, 'preparing');
  await assert.rejects(repo.action(id, first, { action: 'buzz', round: 1 }), error => error.status === 409);
  await repo.action(id, second, { action: 'ready', round: 1, visible: true, clockReady: true, rtt: 250 });
  const schedule = await repo.get(id, teacher);
  assert.equal(schedule.phase, 'scheduled'); assert.equal(schedule.opensAt - schedule.countdownAt, 3000);
  await repo.action(id, first, { action: 'armed', round: 1 });
  assert.equal((await repo.get(id, teacher)).phase, 'scheduled');
  await repo.action(id, second, { action: 'armed', round: 1 });
  assert.equal((await repo.get(id, teacher)).phase, 'countdown');
  await assert.rejects(repo.action(id, first, { action: 'buzz', round: 1 }), error => error.status === 409);
  await engine.query(`UPDATE BuzzerSessions SET State=State || jsonb_build_object('opensAt',$2::bigint) WHERE SessionID=$1::uuid`, [id, Date.now() - 100]);
  const buzzes = await Promise.allSettled(Array.from({ length: 30 }, (_, i) => repo.action(id, i % 2 ? first : second, { action: 'buzz', round: 1 })));
  assert.equal(buzzes.filter(row => row.status === 'fulfilled').length, 1);
  const winner = (await repo.get(id, teacher)).winner.studentId;
  await repo.action(id, teacher, { action: 'judge', round: 1, correct: true });
  await repo.action(id, teacher, { action: 'judge', round: 1, correct: true });
  assert.equal((await engine.query('SELECT Balance FROM PetWallets WHERE StudentID=$1', [winner])).rows[0].balance, 10);
  assert.equal((await engine.query('SELECT COUNT(*)::integer AS count FROM PetCurrencyLedger')).rows[0].count, 1);
  await repo.action(id, teacher, { action: 'start', round: 1 });
  await assert.rejects(repo.action(id, first, { action: 'ready', round: 1, visible: true, clockReady: true, rtt: 20 }), error => error.status === 409);
  await assert.rejects(repo.action(id, { studentId: 'S003', role: 'student' }, { action: 'ready', round: 2, visible: true, clockReady: true, rtt: 20 }), error => error.status === 403);
  await repo.interrupt(id, first, 2);
  assert.equal((await repo.get(id, teacher)).phase, 'waiting');
  await repo.action(id, teacher, { action: 'start', round: 2 });
  for (const student of [first, second]) await repo.action(id, student, { action: 'ready', round: 3, visible: true, clockReady: true, rtt: 20 });
  for (const student of [first, second]) await repo.action(id, student, { action: 'armed', round: 3 });
  await repo.action(id, first, { action: 'join' });
  assert.equal((await repo.get(id, teacher)).phase, 'waiting', 'reconnect invalidates readiness from the previous connection');
  await repo.action(id, teacher, { action: 'start', round: 3 });
  for (const student of [first, second]) await repo.action(id, student, { action: 'ready', round: 4, visible: true, clockReady: true, rtt: 20 });
  await engine.query(`UPDATE BuzzerSessions SET State=State || jsonb_build_object('countdownAt',$2::bigint) WHERE SessionID=$1::uuid`, [id, Date.now() - 100]);
  await repo.interrupt(id, teacher, 4, true);
  assert.equal((await repo.get(id, teacher)).phase, 'waiting', 'missing final confirmation cannot start a countdown');
  for (const missingId of ['bad-id', id.toUpperCase(), '00000000-0000-0000-0000-000000000000']) {
    assert.equal(await repo.raw(missingId), undefined);
    await assert.rejects(repo.action(missingId, teacher, { action: 'start', round: 4 }), { status: 404 });
    await assert.rejects(repo.action(missingId, first, { action: 'buzz', round: 4 }), { status: 404 });
  }

  await engine.exec(`INSERT INTO BuzzerSessions(SessionID, TeacherID, State)
    SELECT md5(i::text)::uuid, 'T001', jsonb_build_object('phase', 'ended', 'history', repeat('x', 2048))
    FROM generate_series(1, 10000) AS history(i);
    ANALYZE BuzzerSessions;`);
  assert.deepEqual(await repo.sessions(teacher), [{
    id, teacherId: id, teacherName: '老師', roomCode: room.targetLabel,
    startTime: room.createdAt, type: 'buzzer', active: true,
  }]);
  assert.equal((await repo.sessions(first))[0].id, id);
  assert.deepEqual(await repo.sessions({ studentId: 'S003', role: 'student' }), []);

  const explain = async statement => {
    const result = await engine.query(`EXPLAIN (FORMAT JSON) ${statement.text}`, statement.values);
    return JSON.stringify(result.rows[0]['QUERY PLAN']);
  };
  const legacyPlan = await explain({ text: 'SELECT State FROM BuzzerSessions WHERE SessionID::text=$1', values: [id] });
  assert.match(legacyPlan, /Seq Scan/);
  for (const operation of ['SELECT State AS state FROM BuzzerSessions WHERE', 'FOR UPDATE', 'UPDATE BuzzerSessions SET State=State']) {
    const statement = statements.find(entry => entry.text.includes(operation) && entry.values[0] === id);
    assert.ok(statement, `captured repository statement for ${operation}`);
    assert.match(await explain(statement), /Index Scan.*buzzersessions_pkey/);
  }
  console.log('✓ PostgreSQL engine: schema/NOTIFY SQL; ready/armed barriers; 30 atomic racing buzzes; transactional/idempotent pet payout; stale-round and class authorization; interruption');
  console.log('✓ Buzzer performance: 10,000 historical classes hidden from discovery; raw/lock/buzz indexed by UUID; invalid and unknown IDs keep 404 semantics');
} finally { await engine.close(); }
