'use strict';

const config = require('../../config');
const { getPool } = require('../../math-app/db/database');

function requirePg() {
  if (config.db.mode !== 'postgres') {
    const err = new Error('遊戲題庫需要 Postgres 資料庫（開發模式可使用示範題庫）。');
    err.statusCode = 503;
    throw err;
  }
  return getPool();
}

function pgAvailable() {
  return config.db.mode === 'postgres';
}

let imageSchemaPromise;
async function ensureQuestionImages(pool) {
  if (!imageSchemaPromise) imageSchemaPromise = (async () => {
    const { rows } = await pool.query(`
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'game_questions'
         AND column_name = 'image_data'`);
    if (!rows.length) {
      await pool.query('ALTER TABLE public.game_questions ADD COLUMN IF NOT EXISTS image_data text');
    }
  })().catch(error => { imageSchemaPromise = null; throw error; });
  await imageSchemaPromise;
}

let setMetadataSchemaPromise;
async function ensureSetMetadata(pool) {
  if (!setMetadataSchemaPromise) setMetadataSchemaPromise = (async () => {
    const { rows } = await pool.query(`
      SELECT column_name
        FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'game_question_sets'
         AND column_name IN ('grade', 'subject')`);
    const existing = new Set(rows.map(r => r.column_name));
    if (!existing.has('grade') || !existing.has('subject')) {
      await pool.query(`
        ALTER TABLE public.game_question_sets
          ADD COLUMN IF NOT EXISTS grade text,
          ADD COLUMN IF NOT EXISTS subject text`);
    }
  })().catch(error => { setMetadataSchemaPromise = null; throw error; });
  await setMetadataSchemaPromise;
}

async function listSets(teacherId, { includeCompatibility = false } = {}) {
  const pool = requirePg();
  await ensureSetMetadata(pool);
  const compatibilityColumns = includeCompatibility ? `,
    BOOL_AND(CASE jsonb_typeof(q.choices)
      WHEN 'array' THEN jsonb_array_length(q.choices) = 4
      WHEN 'string' THEN true
      ELSE false
    END) AS four_choices,
    JSONB_AGG(q.choices) FILTER (WHERE jsonb_typeof(q.choices) = 'string') AS serialized_choices` : '';
  const { rows } = await pool.query(`
    SELECT s.id, s.title, s.grade, s.subject, s.created_at, COUNT(q.id)::int AS question_count${compatibilityColumns}
      FROM game_question_sets s
      LEFT JOIN game_questions q ON q.set_id = s.id
     WHERE s.created_by = $1
     GROUP BY s.id
     ORDER BY s.created_at DESC`, [teacherId]);
  return rows.map(r => ({
    id: r.id,
    title: r.title,
    grade: r.grade || null,
    subject: r.subject || null,
    createdAt: r.created_at,
    questionCount: r.question_count,
    ...(includeCompatibility ? {
      // Older choices stored as JSON strings are interpreted as in getSetWithQuestions.
      supportsFourChoiceGames: r.question_count > 0 && r.four_choices
        && (r.serialized_choices || []).every(choices => JSON.parse(choices)?.length === 4),
    } : {}),
  }));
}

async function getSetWithQuestions(setId, { includeImages = true } = {}) {
  const pool = requirePg();
  if (includeImages) await ensureSetMetadata(pool);
  const { rows: sets } = await pool.query(
    `SELECT id, title, created_by${includeImages ? ', grade, subject' : ''} FROM game_question_sets WHERE id = $1`, [setId]);
  if (!sets[0]) return null;
  if (includeImages) await ensureQuestionImages(pool);
  const { rows } = await pool.query(`
    SELECT id, question, choices, correct_index${includeImages ? ', image_data' : ''}
      FROM game_questions
     WHERE set_id = $1
     ORDER BY order_index, id`, [setId]);
  return {
    id: sets[0].id,
    title: sets[0].title,
    grade: sets[0].grade || null,
    subject: sets[0].subject || null,
    createdBy: sets[0].created_by,
    questions: rows.map(mapQuestion),
  };
}

async function createSet({ teacherId, title, grade = null, subject = null, questions }) {
  const pool = requirePg();
  await ensureSetMetadata(pool);
  if (questions.length) await ensureQuestionImages(pool);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(`
      INSERT INTO game_question_sets (title, created_by, grade, subject)
      VALUES ($1, $2, $3, $4) RETURNING id`, [title, teacherId, grade || null, subject || null]);
    const setId = rows[0].id;
    if (questions.length) {
      await client.query(
        `INSERT INTO game_questions (set_id, question, choices, correct_index, order_index, image_data)
         SELECT $1, q, c::jsonb, i, ord, img
         FROM unnest($2::text[], $3::text[], $4::int[], $5::int[], $6::text[]) AS t(q, c, i, ord, img)`,
        [
          setId,
          questions.map(q => q.question),
          questions.map(q => JSON.stringify(q.choices)),
          questions.map(q => q.correctIndex),
          questions.map((_, index) => index),
          questions.map(q => q.image || null),
        ],
      );
    }
    await client.query('COMMIT');
    return setId;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

async function replaceSetQuestions({ setId, teacherId, title, grade = null, subject = null, questions }) {
  const pool = requirePg();
  await ensureSetMetadata(pool);
  if (questions.length) await ensureQuestionImages(pool);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rowCount } = await client.query(`
      UPDATE game_question_sets SET title = $1, grade = $4, subject = $5
       WHERE id = $2 AND created_by = $3`, [title, setId, teacherId, grade || null, subject || null]);
    if (!rowCount) {
      const err = new Error('題庫不存在或無權限。');
      err.statusCode = 404;
      throw err;
    }
    await client.query('DELETE FROM game_questions WHERE set_id = $1', [setId]);
    if (questions.length) {
      await client.query(
        `INSERT INTO game_questions (set_id, question, choices, correct_index, order_index, image_data)
         SELECT $1, q, c::jsonb, i, ord, img
         FROM unnest($2::text[], $3::text[], $4::int[], $5::int[], $6::text[]) AS t(q, c, i, ord, img)`,
        [
          setId,
          questions.map(q => q.question),
          questions.map(q => JSON.stringify(q.choices)),
          questions.map(q => q.correctIndex),
          questions.map((_, index) => index),
          questions.map(q => q.image || null),
        ],
      );
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

async function deleteSet(setId, teacherId) {
  const pool = requirePg();
  const { rowCount } = await pool.query(
    'DELETE FROM game_question_sets WHERE id = $1 AND created_by = $2',
    [setId, teacherId]);
  return rowCount > 0;
}

function mapQuestion(r) {
  return {
    id: r.id,
    question: r.question,
    choices: Array.isArray(r.choices) ? r.choices : JSON.parse(r.choices),
    correctIndex: r.correct_index,
    image: r.image_data || null,
  };
}

module.exports = { pgAvailable, listSets, getSetWithQuestions, createSet, replaceSetQuestions, deleteSet };
