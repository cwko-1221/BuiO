'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const { PGlite } = require('@electric-sql/pglite');
const root = path.resolve(__dirname, '..');
const lab = file => import(pathToFileURL(path.join(root, 'science-lab-app/public/js', file)));
const DAY = 86400_000;

const enrolled = [
  { studentId: 'S002', name: '乙', role: 'student', className: 'P4', classNo: 2 },
  { studentId: 'S001', name: '甲', role: 'student', className: 'P4', classNo: 1 },
  { studentId: 'S003', name: '丙', role: 'student', className: 'P5', classNo: 1 },
  { studentId: 'T001', name: '老師', role: 'teacher', className: 'P4', classNo: null },
];
async function repository(t, mode) {
  const data = {};
  let db;
  if (mode === 'postgres') {
    db = new PGlite();
    t.after(() => db.close());
    await db.exec(`CREATE TABLE Users(StudentID VARCHAR(20) PRIMARY KEY);
      INSERT INTO Users VALUES('S001'),('S002'),('S003'),('T001'); CREATE ROLE anon; CREATE ROLE authenticated;`);
  }
  const query = async (text, values = []) => values.length ? db.query(text, values) : (await db.exec(text)).at(-1);
  const filename = path.join(root, 'science-lab-app/server/repository.cjs'), native = createRequire(filename), module = { exports: {} };
  vm.runInThisContext(`(function(module,require,__dirname){${fs.readFileSync(filename, 'utf8')}\n})`, { filename })(module, id =>
    id.endsWith('/config') ? { db: { mode } } : id.endsWith('/jsonStore') ? { load: () => data, save() {} }
      : id.endsWith('/db/database') ? { getPool: () => ({ query }) }
        : id.endsWith('academic-years.repo') ? { getCurrentAcademicYear: async () => '2026-27', listEnrollments: async () => enrolled } : native(id),
  path.dirname(filename));
  return { repo: module.exports, db };
}
const entry = (overrides = {}) => ({ experimentId: 'water-filter', completed: false, bestScore: 0, completedAgeMs: null,
  playedAgeMs: 0, sessionAgeMs: 0, stepsDone: 2, stepsTotal: 6, session: { version: 2, z: 1, a: { text: '沙' } }, ...overrides });

test('the server list of experiments matches the catalogue', async t => {
  const { repo } = await repository(t, 'json');
  assert.deepEqual([...repo.EXPERIMENT_IDS], (await lab('data/experiments.js')).experiments.map(item => item.id));
});

for (const mode of ['json', 'postgres']) {
  test(`${mode}: progress is kept per student and only ever adds up`, async t => {
    const { repo } = await repository(t, mode);
    assert.deepEqual(await repo.progress('S001'), []);
    await repo.save('S001', [entry()]);
    let [row] = await repo.progress('S001');
    assert.equal(JSON.stringify(row.session), JSON.stringify(entry().session), 'the session returns exactly as written');
    assert.ok(Math.abs(row.sessionAt - Date.now()) < 5000);
    assert.deepEqual(await repo.progress('S002'), []);

    await repo.save('S001', [entry({ completed: true, bestScore: 3, completedAgeMs: 0, stepsDone: 6, session: null })]);
    await repo.save('S001', [entry({ stepsDone: 1, sessionAgeMs: 3 * DAY, playedAgeMs: 3 * DAY, session: { old: true } })]);
    [row] = await repo.progress('S001');
    assert.equal(row.completed, true); assert.equal(row.bestScore, 3);
    assert.equal(row.stepsDone, 6); assert.equal(row.session, null, 'an older device cannot replace the newer session');

    await repo.save('S001', [entry({ completed: true, bestScore: 1, completedAgeMs: 0, session: { replay: 1 } })]);
    [row] = await repo.progress('S001');
    assert.equal(row.bestScore, 3, 'a poorer replay keeps the best stars'); assert.deepEqual({ ...row.session }, { replay: 1 });
  });

  test(`${mode}: bad input is refused, retired experiments ignored, duplicates harmless`, async t => {
    const { repo } = await repository(t, mode);
    const refused = error => error.status === 400;
    await assert.rejects(repo.save('S001', 'x'), refused);
    await assert.rejects(repo.save('S001', [entry({ session: 'text' })]), refused);
    await assert.rejects(repo.save('S001', [entry({ session: { big: 'x'.repeat(100_001) } })]), refused);
    assert.equal(await repo.save('S001', [entry({ experimentId: 'sound-vacuum' }), null]), 0);
    assert.equal(await repo.save('S001', [entry({ stepsDone: 1 }), entry({ stepsDone: 99, bestScore: 9, sessionAgeMs: -5 * DAY })]), 1);
    const [row] = await repo.progress('S001');
    assert.equal(row.stepsDone, 6); assert.equal(row.bestScore, 0, 'stars need a completion');
    assert.ok(row.sessionAt <= Date.now(), 'a time in the future is brought back to now');
    if (mode === 'postgres') await assert.rejects(repo.save('GONE', [entry()]), error => error.status === 401);
  });

  test(`${mode}: teachers see each class in order, without teachers or sessions`, async t => {
    const { repo } = await repository(t, mode);
    await repo.save('S001', [entry({ completed: true, bestScore: 2 })]);
    await repo.save('S003', [entry()]);
    await repo.save('T001', [entry()]);
    const first = await repo.classSummary('');
    assert.equal(first.className, 'P4'); assert.deepEqual([...first.classes], ['P4', 'P5']);
    assert.deepEqual(first.students.map(item => item.id), ['S001', 'S002']);
    assert.equal(first.students[0].progress[0].bestScore, 2); assert.equal('session' in first.students[0].progress[0], false);
    assert.equal(first.students[1].progress.length, 0);
    assert.deepEqual((await repo.classSummary('all')).students.map(item => item.id), ['S001', 'S002', 'S003']);
    assert.equal((await repo.classSummary('P9')).className, 'P4');
  });
}

test('postgres: browser roles have no access to the table', async t => {
  const { repo, db } = await repository(t, 'postgres');
  await repo.save('S001', [entry()]);
  const { rows } = await db.query(`SELECT relrowsecurity AS rls,has_table_privilege('anon','sciencelabprogress','SELECT') AS anon FROM pg_class WHERE relname='sciencelabprogress'`);
  assert.deepEqual(rows[0], { rls: true, anon: false });
});

async function device(saved) {
  const memory = new Map(saved ? [['buio-science-lab:v1:S001', JSON.stringify({ version: 1, experiments: saved })]] : []);
  globalThis.localStorage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
  return new (await lab('persistence/ProgressStore.js')).ProgressStore('S001');
}
const row = (overrides = {}) => ({ experimentId: 'water-filter', completed: false, bestScore: 0, completedAt: null, stepsDone: 4, stepsTotal: 6,
  lastPlayedAt: Date.now(), sessionAt: Date.now(), session: { currentStep: 4 }, ...overrides });

test('device: progress from before this change is uploaded once, then left alone', async () => {
  const store = await device({ 'water-filter': { completed: true, bestScore: 2, completedAt: Date.now() - DAY, lastPlayedAt: Date.now() - DAY,
    session: { currentStep: 6, complete: true, actionHistory: [], updatedAt: Date.now() - DAY } } });
  store.applyRemote([]);
  const batch = store.pending();
  assert.equal(batch.length, 1); assert.equal(batch[0].entry.bestScore, 2); assert.equal(batch[0].entry.session, null);
  assert.ok(Math.abs(batch[0].entry.completedAgeMs - DAY) < 5000);
  store.markSynced(batch);
  assert.equal(store.pending().length, 0);
});

test('device: a new device picks up the server; unsent newer play is kept; completions merge both ways', async () => {
  let store = await device();
  store.applyRemote([row()]);
  assert.equal(store.getSession('water-filter').currentStep, 4); assert.equal(store.pending().length, 0);

  store.saveSession('water-filter', { currentStep: 5 }, { done: 5, total: 6 });
  store.applyRemote([row({ sessionAt: Date.now() - DAY, completed: true, bestScore: 3, completedAt: Date.now() - DAY })]);
  assert.equal(store.getSession('water-filter').currentStep, 5); assert.equal(store.getExperiment('water-filter').completed, true);
  assert.equal(store.pending().length, 1);

  // This tablet's clock runs two days fast, so its idle older session must not win.
  store = await device({ 'water-filter': { session: { currentStep: 1 }, sessionAt: Date.now() - 1000, lastPlayedAt: Date.now(), dirty: true } });
  store.applyRemote([row({ sessionAt: Date.now() - 2 * DAY })], 2 * DAY);
  assert.equal(store.getSession('water-filter').currentStep, 4);
});

test('device: work done while a save is on its way stays unsent, and an unchanged session is not sent again', async () => {
  const store = await device();
  store.saveSession('water-filter', { currentStep: 1 }, { done: 1, total: 6 });
  const batch = store.pending();
  store.saveSession('water-filter', { currentStep: 2 }, { done: 2, total: 6 });
  store.markSynced(batch);
  assert.equal(store.pending()[0].entry.stepsDone, 2);
  store.markSynced(store.pending());
  store.saveSession('water-filter', { currentStep: 2 }, { done: 2, total: 6 });
  assert.equal(store.pending().length, 0);
});
