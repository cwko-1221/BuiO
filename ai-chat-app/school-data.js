'use strict';

// Reads for the AI assistant that no module's own repository offers. Nothing here writes.
const config = require('../config');
const store = require('../db/jsonStore');
const { getPool } = require('../math-app/db/database');
const academicYears = require('../math-app/repositories/academic-years.repo');
const reports = require('../report-app/repositories/assessment.repo');
const { hanOf, shortName } = require('./privacy');

const postgres = () => config.db.mode === 'postgres';
const rows = async (text, values) => (await getPool().query(text, values)).rows;
const remember = (ms, read) => {
  let at = 0, value = null;
  return async () => { if (!value || Date.now() - at > ms) { value = read().catch(error => { value = null; throw error; }); at = Date.now(); } return value; };
};

/** This year's pupils: { key, id, name, className, classNo, chineseGroup, englishGroup, mathGroup } */
async function pupils() {
  const year = await academicYears.getCurrentAcademicYear();
  return (await academicYears.listEnrollments(year)).filter(row => row.role !== 'teacher').map(row => ({
    key: row.studentId, id: row.studentId, name: row.name, className: row.className || '', classNo: row.classNo ?? null,
    chineseGroup: row.chineseGroup || '', englishGroup: row.englishGroup || '', mathGroup: row.mathGroup || '' }))
    .sort((a, b) => a.className.localeCompare(b.className) || (a.classNo ?? 999) - (b.classNo ?? 999) || a.id.localeCompare(b.id));
}

/** The same list, at most a minute old, for questions asked very often. */
const roster = remember(60000, pupils);

/** The school's own examination results, one record for each class and term. */
const examRecords = remember(60000, async () => (await reports.listImports()).flatMap(item => item.records)
  .filter(record => Array.isArray(record?.students) && Array.isArray(record?.subjects))
  .map(({ schoolYear, termCode, grade, className, subjects, students, classAverage }) => ({ schoolYear, termCode, grade, className, classAverage: classAverage || {},
    subjects: subjects.map(({ name, maxScore, isGrade }) => ({ name, maxScore, isGrade })),
    students: students.map(({ classNo, name, scores }) => ({ classNo, name, scores })) })));

/** Everybody whose name must be kept from the AI: pupils of every year, and names found only in the results. */
const everybody = remember(60000, async () => {
  const [current, all, records] = await Promise.all([pupils(),
    postgres() ? rows("SELECT StudentID AS id, Name AS name, ClassName AS \"className\" FROM Users WHERE Role IS DISTINCT FROM 'teacher'")
      : (store.load().users || []).filter(user => user.role !== 'teacher').map(user => ({ id: user.studentid, name: user.name, className: user.classname || '' })),
    examRecords().catch(() => [])]);
  const byId = new Map(all.map(row => [row.id, { ...row, key: row.id }]));
  for (const pupil of current) byId.set(pupil.id, pupil);
  const people = [...byId.values()].filter(person => String(person.name || '').trim());
  const known = new Set(people.map(person => shortName(person.name)));
  // The results name pupils in Chinese only, and include those who have left.
  for (const record of records) for (const { name } of record.students) if (name && !known.has(shortName(name))) { known.add(shortName(name)); people.push({ key: `exam:${name}`, id: '', name, className: '' }); }
  return people;
});

/** One pupil's rows in the results. They carry a name but no account number. */
async function examsOf(person, twins) {
  const name = shortName(person.name), year = Number((await academicYears.getCurrentAcademicYear()).slice(0, 4)), grade = Number(/^P(\d)$/.exec(person.className)?.[1]);
  return (await examRecords()).flatMap(record => {
    const student = record.students.find(item => shortName(item.name) === name);
    if (!student) return [];
    // Two pupils with one Chinese name: only the class each must have been in that year counts.
    if (twins && grade && Number(record.grade.slice(1)) !== grade - (year - Number(record.schoolYear.slice(0, 4)))) return [];
    return [{ record, student }];
  });
}

async function mathStats(ids) {
  if (postgres()) return (await rows('SELECT StudentID AS id, Tag AS tag, TotalAttempted::int AS done, TotalCorrect::int AS correct FROM StudentStats WHERE StudentID=ANY($1::text[]) AND TotalAttempted > 0', [ids]));
  return (store.load().studentStats || []).filter(row => ids.includes(row.studentid) && row.totalattempted > 0).map(row => ({ id: row.studentid, tag: row.tag, done: row.totalattempted, correct: row.totalcorrect }));
}
const day = value => new Date(new Date(value).getTime() + 8 * 3600000).toISOString().slice(0, 10);
const month = value => day(value).slice(0, 7);
/** Answers by pupil and month since a day, with the last time each pupil practised. */
async function mathMonths(ids, since) {
  if (postgres()) return rows(`SELECT StudentID AS id, to_char(Timestamp AT TIME ZONE 'Asia/Hong_Kong', 'YYYY-MM') AS month, COUNT(*)::int AS done,
    COUNT(*) FILTER (WHERE IsCorrect)::int AS correct, to_char(MAX(Timestamp) AT TIME ZONE 'Asia/Hong_Kong', 'YYYY-MM-DD') AS last
    FROM QuestionLogs WHERE StudentID=ANY($1::text[]) AND Timestamp >= $2 GROUP BY 1, 2 ORDER BY 2`, [ids, `${since}T00:00:00+08:00`]);
  const found = new Map();
  for (const row of store.load().questionLogs || []) {
    if (!ids.includes(row.studentid) || !row.timestamp || Date.parse(row.timestamp) < Date.parse(`${since}T00:00:00+08:00`)) continue;
    const key = `${row.studentid} ${month(row.timestamp)}`, item = found.get(key) || { id: row.studentid, month: month(row.timestamp), done: 0, correct: 0, last: '' };
    item.done++; if (row.iscorrect) item.correct++;
    if (day(row.timestamp) > item.last) item.last = day(row.timestamp);
    found.set(key, item);
  }
  return [...found.values()].sort((a, b) => a.month.localeCompare(b.month));
}
async function mathMistakes(id, tags, limit) {
  if (postgres()) return rows(`SELECT Tag AS tag, Question AS question, UserAnswer AS given, CorrectAnswer AS correct, to_char(Timestamp AT TIME ZONE 'Asia/Hong_Kong', 'YYYY-MM-DD') AS date
    FROM QuestionLogs WHERE StudentID=$1 AND IsCorrect=FALSE AND Tag=ANY($2::text[]) ORDER BY Timestamp DESC LIMIT $3`, [id, tags, limit]);
  return (store.load().questionLogs || []).filter(row => row.studentid === id && !row.iscorrect && tags.includes(row.tag))
    .sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp))).slice(0, limit)
    .map(row => ({ tag: row.tag, question: row.question, given: row.useranswer, correct: row.correctanswer, date: row.timestamp ? day(row.timestamp) : '' }));
}

/** 中文識字 / English words. As in those modules, a teacher sees only what they set themselves. */
async function wordWork(prefix, teacherId) {
  if (!['ncs', 'eng'].includes(prefix)) throw new Error('Unknown word module');
  return rows(`SELECT a.id::text AS id, a.title, a.target_classname AS "className", a.target_group AS "group", to_char(a.created_at AT TIME ZONE 'Asia/Hong_Kong', 'YYYY-MM-DD') AS date,
      (SELECT COUNT(*)::int FROM ${prefix}_assignment_items i WHERE i.assignment_id=a.id) AS words, at.student_id AS "studentId", at.status::text AS status, at.score
    FROM (SELECT * FROM ${prefix}_assignments WHERE created_by=$1 ORDER BY created_at DESC LIMIT 30) a
    LEFT JOIN ${prefix}_attempts at ON at.assignment_id=a.id ORDER BY a.created_at DESC`, [teacherId]);
}

module.exports = { postgres, pupils, roster, everybody, examRecords, examsOf, mathStats, mathMonths, mathMistakes, wordWork, hanOf };
