'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const { PGlite } = require('@electric-sql/pglite');

const root = path.resolve(__dirname, '..');

function loadRepository(relativePath, { pool, json } = {}) {
  const filename = path.join(root, relativePath);
  const nativeRequire = createRequire(filename);
  const module = { exports: {} };
  const require = id => id.endsWith('/config') ? { db: { mode: json ? 'json' : 'postgres' } }
    : id.endsWith('/db/database') ? { getPool: () => pool }
      : id.endsWith('/db/jsonStore') && json ? { load: () => json } : nativeRequire(id);
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), { require, module, Date }, { filename });
  return module.exports;
}

test('teacher question-bank compatibility uses one warm SQL query for every bank', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec("CREATE TABLE Users(StudentID text PRIMARY KEY); INSERT INTO Users VALUES ('teacher'), ('other');");
  await db.exec(fs.readFileSync(path.join(root, 'game-app/db/schema.sql'), 'utf8')
    .replace('create extension if not exists "pgcrypto";', ''));
  const statements = [];
  const repo = loadRepository('game-app/repositories/questionSets.repo.js', { pool: {
    query(sql, params) {
      statements.push(sql);
      return db.query(sql, params);
    },
  } });

  for (let index = 0; index < 20; index++) {
    const owner = index === 19 ? 'other' : 'teacher';
    const { rows: [set] } = await db.query(`
      INSERT INTO game_question_sets (title, grade, subject, created_by)
      VALUES ($1, 'P4', 'math', $2) RETURNING id`, [`Bank ${index}`, owner]);
    const fourChoices = ['A', 'B', 'C', 'D'];
    const questions = index === 0 ? []
      : index === 1 ? [fourChoices, ['A', 'B', 'C']]
      : index === 2 ? [JSON.stringify(fourChoices)]
      : [fourChoices];
    for (const choices of questions) {
      await db.query(`
        INSERT INTO game_questions(set_id, question, choices, correct_index, image_data)
        VALUES ($1, 'fixture prompt', $2, 0, 'fixture image')`, [set.id, JSON.stringify(choices)]);
    }
  }

  const plain = await repo.listSets('teacher');
  assert.equal(plain.length, 19);
  assert.ok(plain.every(row => !Object.hasOwn(row, 'supportsFourChoiceGames')));
  statements.length = 0;

  const rows = await repo.listSets('teacher', { includeCompatibility: true });
  assert.equal(statements.length, 1);
  assert.doesNotMatch(statements[0], /image_data|correct_index|q\.question\b/);
  assert.equal(rows.length, 19);
  const byTitle = new Map(rows.map(row => [row.title, row]));
  assert.equal(byTitle.get('Bank 0').supportsFourChoiceGames, false);
  assert.equal(byTitle.get('Bank 1').supportsFourChoiceGames, false);
  assert.equal(byTitle.get('Bank 1').questionCount, 2);
  assert.equal(byTitle.get('Bank 2').supportsFourChoiceGames, true);
  assert.equal(byTitle.get('Bank 3').supportsFourChoiceGames, true);
  assert.equal(byTitle.get('Bank 3').grade, 'P4');
  assert.equal(byTitle.get('Bank 3').subject, 'math');
  assert.ok(!byTitle.has('Bank 19'));
});

test('assessment import returns the saved metadata without replaying the report list', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  const poolReads = [];
  const repo = loadRepository('report-app/repositories/assessment.repo.js', { pool: {
    async query(sql, params) {
      poolReads.push(sql);
      return params ? db.query(sql, params) : (await db.exec(sql)).at(-1);
    },
    async connect() {
      return { query: (sql, params) => db.query(sql, params), release() {} };
    },
  } });

  await repo.listImports();
  poolReads.length = 0;
  const records = [{ schoolYear: '2026', grade: 'P4', className: '4A', termCode: 'T1A1' }];
  const initial = await repo.replaceImport({ filename: 'Initial.xlsx', fileBuffer: Buffer.from('original'), records });
  const updated = await repo.replaceImport({ filename: 'Updated.xlsx', records, source: 'browser-migration' });
  assert.equal(poolReads.length, 0);
  assert.equal(initial.originalAvailable, true);
  assert.equal(updated.originalAvailable, false);
  assert.equal(updated.filename, 'Updated.xlsx');
  const saved = await repo.listImports();
  assert.equal(saved.length, 1);
  assert.equal(saved[0].id, updated.id);
  assert.deepEqual(saved[0].records, records);
  assert.equal(poolReads.length, 1);
});

test('homework reminders project matching statuses with identical JSON and PostgreSQL results', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec('CREATE TABLE Users(StudentID VARCHAR(20) PRIMARY KEY)');
  let statements = 0;
  const postgres = loadRepository('homework-app/repositories/homework.repo.js', { pool: {
    async query(sql, params) {
      statements++;
      return params ? db.query(sql, params) : (await db.exec(sql)).at(-1);
    },
  } });
  await postgres.ensureSchema();
  const academicYear = '2026-27';
  const className = 'P4';
  const studentId = '1001';
  const dateFrom = '2026-10-01';
  const dateTo = '2026-10-31';
  const own = { studentId, status: 'missing' };
  const peer = { studentId: '1002', status: 'missing' };
  const record = (date, subject, homeworks, override = {}) => ({
    academicYear, className, date, subject, homeworks, ...override,
  });
  const homework = (title, statuses) => ({ title, statuses });
  const records = [
    record(dateTo, 'chinese-a', [
      homework('First missing', [peer, own]),
      homework('Sparse data', [peer]),
      homework('Legacy made up', [{ ...own, status: 'made_up' }]),
      homework('Present made up', [{ ...own, madeUp: true }]),
      homework('Default complete', [{ ...own, status: 'complete' }]),
      homework('Default absent', [{ ...own, status: 'absent' }]),
      homework('First match complete', [{ ...own, status: 'complete' }, own]),
      homework('Mismatched ID type', [{ ...own, studentId: 1001 }]),
      homework('Missing statuses', undefined),
    ]),
    record(dateTo, 'math', [homework('Math missing', [own])]),
    record(dateFrom, 'science', [homework('Opening day missing', [own])]),
    record('2026-09-30', 'science', [homework('Outside selected term', [own])]),
    record('2026-11-01', 'science', [homework('Next term', [own])]),
    record(dateTo, 'science', [homework('Other class', [own])], { className: 'P5' }),
    record(dateTo, 'science', [homework('Other year', [own])], { academicYear: '2025-26' }),
  ];
  for (const row of records) {
    await db.query(`INSERT INTO HomeworkRecords(AcademicYear,ClassName,Subject,RecordDate,Homeworks)
      VALUES ($1,$2,$3,$4,$5::jsonb)`, [row.academicYear, row.className, row.subject, row.date, JSON.stringify(row.homeworks)]);
  }
  const json = loadRepository('homework-app/repositories/homework.repo.js', { json: { homeworkRecords: records } });
  const makePlain = rows => JSON.parse(JSON.stringify(rows));
  const inputs = { academicYear, className, studentId, dateFrom, dateTo };
  for (const repo of [postgres, json]) {
    const missing = await repo.listStudentReminders(inputs);
    assert.deepEqual(makePlain(missing), [
      { date: dateTo, subject: 'chinese-a', homework: 'First missing', madeUp: false },
      { date: dateTo, subject: 'chinese-a', homework: 'Legacy made up', madeUp: true },
      { date: dateTo, subject: 'chinese-a', homework: 'Present made up', madeUp: true },
      { date: dateTo, subject: 'math', homework: 'Math missing', madeUp: false },
      { date: dateFrom, subject: 'science', homework: 'Opening day missing', madeUp: false },
    ]);
    assert.equal((await repo.listStudentReminders({ academicYear, className, studentId })).length, 7);
    const before = statements;
    assert.equal((await repo.listStudentReminders({ ...inputs, className: '' })).length, 0);
    assert.equal(statements, before);
  }
});
