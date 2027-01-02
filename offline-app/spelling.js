'use strict';

// English spelling lists for the time without a network. Uses the lists and attempts of english-app as they are.
const config = require('../config');
const { getPool, withTransaction } = require('../math-app/db/database');
const { protectImageUrl } = require('../chinese-app/lib/storage');

/** The newest lists given to this pupil. `done`: that word already has an answer, so doing it again is revision. */
async function lists(studentId) {
  if (config.db.mode !== 'postgres') return [];
  const { rows } = await getPool().query(`
    WITH mine AS (
      SELECT a.id, a.title, a.created_at FROM users u
        JOIN eng_assignments a ON a.target_classname = u.classname AND a.target_group = u.chinesegroup
       WHERE u.studentid = $1 AND u.role = 'student' AND a.status = 'published'
       ORDER BY a.created_at DESC, a.id LIMIT 6)
    SELECT mine.id AS list, mine.title, i.id, i.word, i.hint, i.image_url,
           COALESCE(at.status = 'completed' OR ai.correct OR ai.hearts_left < 3, false) AS done
      FROM mine JOIN eng_assignment_items i ON i.assignment_id = mine.id
      LEFT JOIN eng_attempts at ON at.assignment_id = mine.id AND at.student_id = $1
      LEFT JOIN eng_attempt_items ai ON ai.attempt_id = at.id AND ai.assignment_item_id = i.id
     ORDER BY mine.created_at DESC, mine.id, i.order_index`, [studentId]);
  const found = new Map();
  for (const row of rows) {
    if (!found.has(row.list)) found.set(row.list, { list: row.list, title: row.title, items: [] });
    found.get(row.list).items.push({ item: row.id, word: row.word.toLowerCase(), hint: row.hint || '', picture: protectImageUrl(row.image_url), done: row.done });
  }
  return [...found.values()];
}

/** The rule of the online page (english-app/public/practice.html): a letter fills the first empty place it fits, else a heart is lost. */
function mark(word, presses) {
  const open = [...String(word).toLowerCase()].filter(letter => letter !== ' ' && letter !== '-');
  let hearts = 3;
  for (const letter of presses) {
    const at = open.indexOf(letter);
    if (at >= 0) open.splice(at, 1); else hearts--;
    if (!open.length) return { correct: true, hearts };
    if (!hearts) return { correct: false, hearts: 0 };
  }
  return null; // not finished: nothing to save
}

/**
 * One word, written only where it has no answer yet: a second delivery, or an answer given online meanwhile,
 * changes nothing. 'saved' (also when it is there already), 'kept' (there was another answer) or 'gone' (the list was taken back).
 */
async function save(studentId, { list, item, presses }) {
  if (config.db.mode !== 'postgres') return 'gone';
  return withTransaction(async client => {
    const { rows: [word] } = await client.query(`SELECT i.word FROM users u
        JOIN eng_assignments a ON a.target_classname = u.classname AND a.target_group = u.chinesegroup AND a.status = 'published'
        JOIN eng_assignment_items i ON i.assignment_id = a.id
       WHERE u.studentid = $1 AND u.role = 'student' AND a.id = $2 AND i.id = $3`, [studentId, list, item]);
    const marked = word && mark(word.word, presses);
    if (!marked) return 'gone';
    const { rows: [attempt] } = await client.query(`INSERT INTO eng_attempts (assignment_id, student_id) VALUES ($1, $2)
      ON CONFLICT (assignment_id, student_id) DO UPDATE SET assignment_id = EXCLUDED.assignment_id RETURNING id, status`, [list, studentId]);
    const there = async () => {
      const { rows: [row] } = await client.query('SELECT correct, hearts_left FROM eng_attempt_items WHERE attempt_id = $1 AND assignment_item_id = $2', [attempt.id, item]);
      return row?.correct === marked.correct && row.hearts_left === marked.hearts ? 'saved' : 'kept';
    };
    if (attempt.status === 'completed') return there();
    await client.query(`INSERT INTO eng_attempt_items (attempt_id, assignment_item_id)
      SELECT $1, id FROM eng_assignment_items WHERE assignment_id = $2 ORDER BY order_index ON CONFLICT (attempt_id, assignment_item_id) DO NOTHING`, [attempt.id, list]);
    const { rowCount } = await client.query(`UPDATE eng_attempt_items SET correct = $3, hearts_left = $4
      WHERE attempt_id = $1 AND assignment_item_id = $2 AND NOT correct AND hearts_left = 3`, [attempt.id, item, marked.correct, marked.hearts]);
    // The last word closes the attempt, as the online page does.
    await client.query(`UPDATE eng_attempts SET status = 'completed', completed_at = now(),
        score = (SELECT COUNT(*) FROM eng_attempt_items WHERE attempt_id = $1 AND correct)
      WHERE id = $1 AND status = 'in_progress' AND NOT EXISTS (SELECT 1 FROM eng_attempt_items WHERE attempt_id = $1 AND NOT correct AND hearts_left > 0)`, [attempt.id]);
    return rowCount ? 'saved' : there();
  });
}

module.exports = { lists, mark, save };
