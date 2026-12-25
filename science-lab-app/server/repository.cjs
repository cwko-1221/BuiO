'use strict';

const fs = require('fs');
const path = require('path');
const config = require('../../config');
const store = require('../../db/jsonStore');
const { getPool } = require('../../math-app/db/database');
const academicYears = require('../../math-app/repositories/academic-years.repo');

// The browser catalogue is an ES module, so the ids are repeated here;
// tests/science-lab-progress.test.cjs fails if the two lists ever differ.
const EXPERIMENT_IDS = ['density-column', 'water-filter', 'electric-crane', 'light-reflection', 'heat-conduction',
  'force-coaster', 'air-expansion', 'respiratory-system', 'material-changes'];
const known = new Set(EXPERIMENT_IDS);
const MAX_SESSION_CHARS = 100_000;
const MAX_AGE_MS = 5 * 366 * 86400_000;
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };

let schema;
async function ensureSchema() {
  if (config.db.mode !== 'postgres') { store.load().scienceLabProgress ||= []; return; }
  schema ||= getPool().query(fs.readFileSync(path.join(__dirname, '../../db/migrations/20261225_science_lab_progress.sql'), 'utf8'))
    .catch(error => { schema = null; throw error; });
  await schema;
}

const whole = (value, max) => Math.min(max, Math.max(0, Math.trunc(Number(value)) || 0));

// Devices send how long ago something happened rather than their own clock, so
// a tablet with a wrong date can neither win nor lose against another device.
function moment(ageMs, now) {
  if (ageMs == null || !Number.isFinite(Number(ageMs))) return null;
  return new Date(now - Math.min(MAX_AGE_MS, Math.max(0, Number(ageMs)))).toISOString();
}

function normalize(entries, now = Date.now()) {
  if (!Array.isArray(entries) || entries.length > 50) fail('實驗進度資料不正確。');
  const rows = new Map();
  for (const entry of entries) {
    // Experiments retired from the island may still be on an old device.
    if (!entry || !known.has(entry.experimentId)) continue;
    const session = entry.session ?? null;
    if (session !== null && (typeof session !== 'object' || Array.isArray(session) || JSON.stringify(session).length > MAX_SESSION_CHARS)) {
      fail('實驗進度資料不正確。');
    }
    const completed = entry.completed === true;
    const stepsTotal = whole(entry.stepsTotal, 100);
    rows.set(entry.experimentId, {
      experimentId: entry.experimentId, completed,
      bestScore: completed ? Math.max(1, whole(entry.bestScore, 3)) : 0,
      completedAt: completed ? moment(entry.completedAgeMs ?? 0, now) : null,
      stepsDone: Math.min(stepsTotal, whole(entry.stepsDone, 100)), stepsTotal,
      session, sessionAt: moment(entry.sessionAgeMs, now), lastPlayedAt: moment(entry.playedAgeMs, now),
    });
  }
  return [...rows.values()];
}

const latest = (a, b) => (!a ? b : !b ? a : a > b ? a : b) || null;

// Merging never takes anything away: a completion or a better score stays, and
// only a newer session replaces the resumable one. Repeating a save is harmless.
async function save(studentId, entries) {
  await ensureSchema();
  const rows = normalize(entries);
  if (!rows.length) return 0;
  if (config.db.mode === 'postgres') {
    const newer = '(t.SessionAt IS NULL OR EXCLUDED.SessionAt >= t.SessionAt)';
    try {
      await getPool().query(`INSERT INTO ScienceLabProgress AS t
        (StudentID,ExperimentID,Completed,BestScore,CompletedAt,StepsDone,StepsTotal,Session,SessionAt,LastPlayedAt)
        SELECT $1,x."experimentId",x.completed,x."bestScore",x."completedAt",x."stepsDone",x."stepsTotal",
          CASE WHEN json_typeof(x.session)='object' THEN x.session END,x."sessionAt",x."lastPlayedAt"
        FROM json_to_recordset($2::json) AS x("experimentId" TEXT,completed BOOLEAN,"bestScore" SMALLINT,"completedAt" TIMESTAMPTZ,
          "stepsDone" SMALLINT,"stepsTotal" SMALLINT,session JSON,"sessionAt" TIMESTAMPTZ,"lastPlayedAt" TIMESTAMPTZ)
        ON CONFLICT (StudentID,ExperimentID) DO UPDATE SET
          Completed=t.Completed OR EXCLUDED.Completed,
          BestScore=GREATEST(t.BestScore,EXCLUDED.BestScore),
          CompletedAt=GREATEST(t.CompletedAt,EXCLUDED.CompletedAt),
          LastPlayedAt=GREATEST(t.LastPlayedAt,EXCLUDED.LastPlayedAt),
          StepsDone=CASE WHEN ${newer} THEN EXCLUDED.StepsDone ELSE t.StepsDone END,
          StepsTotal=CASE WHEN ${newer} THEN EXCLUDED.StepsTotal ELSE t.StepsTotal END,
          Session=CASE WHEN ${newer} THEN EXCLUDED.Session ELSE t.Session END,
          SessionAt=CASE WHEN ${newer} THEN EXCLUDED.SessionAt ELSE t.SessionAt END,
          UpdatedAt=NOW()`, [studentId, JSON.stringify(rows)]);
    } catch (error) {
      // The account was removed while its sign-in was still open.
      if (error.code === '23503') fail('請先登入。', 401);
      throw error;
    }
    return rows.length;
  }
  const saved = store.load().scienceLabProgress;
  for (const row of rows) {
    const old = saved.find(item => item.studentId === studentId && item.experimentId === row.experimentId);
    if (!old) { saved.push({ studentId, ...row, updatedAt: new Date().toISOString() }); continue; }
    if (!old.sessionAt || (row.sessionAt && row.sessionAt >= old.sessionAt)) {
      Object.assign(old, { session: row.session, sessionAt: row.sessionAt, stepsDone: row.stepsDone, stepsTotal: row.stepsTotal });
    }
    Object.assign(old, {
      completed: old.completed || row.completed, bestScore: Math.max(old.bestScore, row.bestScore),
      completedAt: latest(old.completedAt, row.completedAt), lastPlayedAt: latest(old.lastPlayedAt, row.lastPlayedAt),
      updatedAt: new Date().toISOString(),
    });
  }
  store.save();
  return rows.length;
}

const columns = `ExperimentID AS "experimentId",Completed AS completed,BestScore AS "bestScore",CompletedAt AS "completedAt",
  StepsDone AS "stepsDone",StepsTotal AS "stepsTotal",LastPlayedAt AS "lastPlayedAt"`;
const millis = value => value ? new Date(value).getTime() : null;
const summary = row => ({
  experimentId: row.experimentId, completed: row.completed, bestScore: row.bestScore, completedAt: millis(row.completedAt),
  stepsDone: row.stepsDone, stepsTotal: row.stepsTotal, lastPlayedAt: millis(row.lastPlayedAt),
});

async function progress(studentId) {
  await ensureSchema();
  const rows = config.db.mode === 'postgres'
    ? (await getPool().query(`SELECT ${columns},Session AS session,SessionAt AS "sessionAt" FROM ScienceLabProgress WHERE StudentID=$1`, [studentId])).rows
    : store.load().scienceLabProgress.filter(row => row.studentId === studentId);
  return rows.filter(row => known.has(row.experimentId))
    .map(row => ({ ...summary(row), session: row.session, sessionAt: millis(row.sessionAt) }));
}

// Teachers see outcomes for the current year's class lists. The resumable
// sessions are large and of no use here, so they never leave the database.
async function classSummary(requestedClass) {
  await ensureSchema();
  const academicYear = await academicYears.getCurrentAcademicYear();
  const enrolled = (await academicYears.listEnrollments(academicYear)).filter(row => row.role !== 'teacher');
  const classes = [...new Set(enrolled.map(row => row.className).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const className = requestedClass === 'all' || classes.includes(requestedClass) ? requestedClass : classes[0] || 'all';
  const members = enrolled.filter(row => className === 'all' || row.className === className);
  const ids = members.map(row => row.studentId);
  const wanted = new Set(ids);
  const rows = config.db.mode === 'postgres'
    ? (await getPool().query(`SELECT StudentID AS "studentId",${columns} FROM ScienceLabProgress WHERE StudentID=ANY($1::text[])`, [ids])).rows
    : store.load().scienceLabProgress.filter(row => wanted.has(row.studentId));
  const byStudent = new Map(ids.map(id => [id, []]));
  for (const row of rows) if (known.has(row.experimentId)) byStudent.get(row.studentId).push(summary(row));
  const students = members.map(row => ({ id: row.studentId, name: row.name, className: row.className || '', classNo: row.classNo ?? null,
    progress: byStudent.get(row.studentId) }))
    .sort((a, b) => a.className.localeCompare(b.className, 'en', { numeric: true }) || (a.classNo ?? 999) - (b.classNo ?? 999) || a.id.localeCompare(b.id));
  return { academicYear, classes, className, students };
}

module.exports = { EXPERIMENT_IDS, save, progress, classSummary };
