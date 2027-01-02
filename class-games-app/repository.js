'use strict';

// Games a teacher made with the AI assistant and gave to pupils. The game is a copy: changing
// or deleting the conversation it came from does not touch what pupils play.
const { randomUUID } = require('crypto');
const config = require('../config');
const store = require('../db/jsonStore');
const { getPool } = require('../math-app/db/database');
const academicYears = require('../math-app/repositories/academic-years.repo');
const { normalizeRules, matchesRules, describeRules, roster, currentStudentEnrollment } = require('../shared/classroom-audience');

const MAX_CODE = 200000;    // characters; a long game is about a tenth of this
const MAX_GAMES = 100;      // for each teacher in a school year
const postgres = () => config.db.mode === 'postgres';
const isId = value => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value || '');
function fail(message, status, code) { throw Object.assign(new Error(message), { status, code, expected: true }); }
const missing = () => fail('找不到這個遊戲，可能已收回。', 404, 'NO_GAME');

let schemaPromise;
async function query(text, values) {
  if (!schemaPromise) schemaPromise = getPool().query(`
    CREATE TABLE IF NOT EXISTS ClassGames (
      ID UUID PRIMARY KEY,
      AcademicYear VARCHAR(10) NOT NULL,
      OwnerID VARCHAR(20) NOT NULL REFERENCES Users(StudentID) ON DELETE CASCADE,
      OwnerName TEXT NOT NULL DEFAULT '',
      ChatID UUID,
      Title TEXT NOT NULL,
      Code TEXT NOT NULL,
      Audience JSONB NOT NULL DEFAULT '[]'::jsonb,
      IsOpen BOOLEAN NOT NULL DEFAULT TRUE,
      PublishedAt TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_class_games_year ON ClassGames(AcademicYear, PublishedAt DESC);
    DO $$
    BEGIN
      -- Only this server reads the table. ALTER TABLE takes a lock, so skip it once done.
      IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('classgames')) THEN
        ALTER TABLE ClassGames ENABLE ROW LEVEL SECURITY;
      END IF;
    END $$;
  `).catch(error => { schemaPromise = null; throw error; });
  await schemaPromise;
  return getPool().query(text, values);
}
function local() {
  const data = store.load();
  if (!Array.isArray(data.classGames)) data.classGames = [];
  return data.classGames;
}
const FIELDS = `ID AS id, AcademicYear AS "academicYear", OwnerID AS "ownerId", OwnerName AS "ownerName", ChatID AS "chatId", Title AS title,
  Audience AS audience, IsOpen AS open, PublishedAt AS "publishedAt"`;

/** This year's games, newest first, without their code. */
async function ofYear(year) {
  if (postgres()) return (await query(`SELECT ${FIELDS} FROM ClassGames WHERE AcademicYear=$1 ORDER BY PublishedAt DESC, ID`, [year])).rows;
  return local().filter(row => row.academicYear === year).map(({ code, ...row }) => structuredClone(row)).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}
async function find(id) {
  if (!isId(id)) return null;
  if (postgres()) return (await query(`SELECT ${FIELDS}, Code AS code FROM ClassGames WHERE ID=$1`, [id])).rows[0] || null;
  const row = local().find(item => item.id === id);
  return row ? structuredClone(row) : null;
}
async function own(id, teacherId) {
  const game = await find(id);
  return game?.ownerId === teacherId ? game : missing();
}
async function write(game) {
  if (postgres()) {
    await query(`INSERT INTO ClassGames (ID, AcademicYear, OwnerID, OwnerName, ChatID, Title, Code, Audience, IsOpen, PublishedAt)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10)
      ON CONFLICT (ID) DO UPDATE SET Title=$6, Code=$7, Audience=$8::jsonb, IsOpen=$9, PublishedAt=$10`,
    [game.id, game.academicYear, game.ownerId, game.ownerName, game.chatId, game.title, game.code, JSON.stringify(game.audience), game.open, game.publishedAt]);
    return;
  }
  const rows = local(), at = rows.findIndex(row => row.id === game.id);
  if (at < 0) rows.push(structuredClone(game)); else rows[at] = structuredClone(game);
  store.save();
}

const forTeacher = (game, students) => ({ id: game.id, title: game.title, chatId: game.chatId, open: game.open, publishedAt: game.publishedAt,
  audience: game.audience, audienceText: describeRules(game.audience), pupils: students.filter(student => matchesRules(student, game.audience)).length });

async function listForTeacher(teacherId, chatId) {
  const { academicYear, students } = await roster();
  return (await ofYear(academicYear)).filter(game => game.ownerId === teacherId && (!chatId || game.chatId === chatId)).map(game => forTeacher(game, students));
}
/** Puts a game out. `replaces`: a game of this teacher's that takes the new version. */
async function publish(teacher, { code, title, audience, chat, replaces } = {}) {
  const text = String(code ?? '').replace(/\u0000/g, ''), name = String(title ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 80);
  if (!/<\w/.test(text) || !name) fail('遊戲內容不完整，請重新製作。', 400, 'BAD_GAME');
  if (text.length > MAX_CODE) fail('遊戲太大，未能發佈。', 400, 'TOO_BIG');
  const rules = normalizeRules(audience), { academicYear, students } = await roster(), old = replaces ? await own(replaces, teacher.id) : null;
  if (!old && (await ofYear(academicYear)).filter(game => game.ownerId === teacher.id).length >= MAX_GAMES) fail(`每位老師最多發佈 ${MAX_GAMES} 個遊戲，請先刪除舊的。`, 400, 'TOO_MANY');
  const game = { id: old?.id || randomUUID(), academicYear: old?.academicYear || academicYear, ownerId: teacher.id, ownerName: teacher.name, chatId: old ? old.chatId : isId(chat) ? chat : null,
    title: name, code: text, audience: rules, open: true, publishedAt: new Date().toISOString() };
  await write(game);
  return forTeacher(game, students);
}
/** Who may play it, or whether anybody may. */
async function change(id, teacherId, { audience, open } = {}) {
  const game = await own(id, teacherId);
  if (audience !== undefined) game.audience = normalizeRules(audience);
  if (typeof open === 'boolean') game.open = open;
  await write(game);
  return forTeacher(game, (await roster()).students);
}
async function remove(id, teacherId) {
  await own(id, teacherId);
  if (postgres()) { await query('DELETE FROM ClassGames WHERE ID=$1', [id]); return; }
  const rows = local();
  rows.splice(rows.findIndex(row => row.id === id), 1);
  store.save();
}

async function listForStudent(studentId) {
  const [year, student] = await Promise.all([academicYears.getCurrentAcademicYear(), currentStudentEnrollment(studentId)]);
  return (await ofYear(year)).filter(game => game.open && matchesRules(student, game.audience)).map(({ id, title, ownerName, publishedAt }) => ({ id, title, ownerName, publishedAt }));
}
/** The game itself: for its teacher, or a pupil it was given to. */
async function open(id, person) {
  const game = await find(id);
  if (!game) missing();
  if (person.role === 'teacher') { if (game.ownerId !== person.id) missing(); } else {
    const [year, student] = await Promise.all([academicYears.getCurrentAcademicYear(), currentStudentEnrollment(person.id)]);
    if (!game.open || game.academicYear !== year || !matchesRules(student, game.audience)) missing();
  }
  return { id: game.id, title: game.title, code: game.code };
}

module.exports = { listForTeacher, listForStudent, publish, change, remove, open, MAX_CODE };
