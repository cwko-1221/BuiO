'use strict';

// Each teacher's own conversations with the AI. Nobody else can open them.
const { randomUUID } = require('crypto');
const config = require('../config');
const store = require('../db/jsonStore');
const { getPool } = require('../math-app/db/database');

const KEEP = 100;           // the oldest conversation goes when a teacher has more
const MAX_MESSAGES = 80;
const postgres = () => config.db.mode === 'postgres';
const isId = value => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value || '');

let schemaPromise;
async function ensureSchema() {
  if (!schemaPromise) schemaPromise = getPool().query(`
    CREATE TABLE IF NOT EXISTS AiChats (
      ID UUID PRIMARY KEY,
      OwnerID VARCHAR(20) NOT NULL REFERENCES Users(StudentID) ON DELETE CASCADE,
      Title TEXT NOT NULL DEFAULT '',
      Messages JSONB NOT NULL DEFAULT '[]'::jsonb,
      CreatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UpdatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_ai_chats_owner ON AiChats(OwnerID, UpdatedAt DESC);
    DO $$
    BEGIN
      -- Only this server reads the table. ALTER TABLE takes a lock, so skip it once done.
      IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('aichats')) THEN
        ALTER TABLE AiChats ENABLE ROW LEVEL SECURITY;
      END IF;
    END $$;
  `).catch(error => { schemaPromise = null; throw error; });
  await schemaPromise;
}
async function query(text, values) { await ensureSchema(); return getPool().query(text, values); }
function local() {
  const data = store.load();
  if (!Array.isArray(data.aiChats)) data.aiChats = [];
  return data.aiChats;
}

async function list(ownerId) {
  if (postgres()) return (await query('SELECT ID AS id, Title AS title, UpdatedAt AS "updatedAt" FROM AiChats WHERE OwnerID=$1 ORDER BY UpdatedAt DESC, ID LIMIT $2', [ownerId, KEEP])).rows;
  return local().filter(row => row.ownerId === ownerId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, KEEP).map(({ id, title, updatedAt }) => ({ id, title, updatedAt }));
}
async function get(id, ownerId) {
  if (!isId(id)) return null;
  if (postgres()) return (await query('SELECT ID AS id, Title AS title, Messages AS messages FROM AiChats WHERE ID=$1 AND OwnerID=$2', [id, ownerId])).rows[0] || null;
  const row = local().find(item => item.id === id && item.ownerId === ownerId);
  return row ? structuredClone({ id: row.id, title: row.title, messages: row.messages }) : null;
}
async function create(ownerId, title, messages) {
  const id = randomUUID(), now = new Date().toISOString();
  if (postgres()) {
    await query('INSERT INTO AiChats (ID, OwnerID, Title, Messages, CreatedAt, UpdatedAt) VALUES ($1,$2,$3,$4::jsonb,$5,$5)', [id, ownerId, title, JSON.stringify(messages), now]);
    await query('DELETE FROM AiChats WHERE OwnerID=$1 AND ID NOT IN (SELECT ID FROM AiChats WHERE OwnerID=$1 ORDER BY UpdatedAt DESC, ID LIMIT $2)', [ownerId, KEEP]);
  } else {
    const rows = local();
    rows.push({ id, ownerId, title, messages: structuredClone(messages), createdAt: now, updatedAt: now });
    const old = rows.filter(row => row.ownerId === ownerId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(KEEP);
    for (const row of old) rows.splice(rows.indexOf(row), 1);
    store.save();
  }
  return { id, title, messages };
}
/** Nothing is written when the conversation was deleted in the meantime. */
async function save(id, ownerId, messages) {
  const now = new Date().toISOString();
  if (postgres()) { await query('UPDATE AiChats SET Messages=$3::jsonb, UpdatedAt=$4 WHERE ID=$1 AND OwnerID=$2', [id, ownerId, JSON.stringify(messages), now]); return; }
  const row = local().find(item => item.id === id && item.ownerId === ownerId);
  if (row) { Object.assign(row, { messages: structuredClone(messages), updatedAt: now }); store.save(); }
}
async function remove(id, ownerId) {
  if (!isId(id)) return;
  if (postgres()) { await query('DELETE FROM AiChats WHERE ID=$1 AND OwnerID=$2', [id, ownerId]); return; }
  const rows = local(), at = rows.findIndex(row => row.id === id && row.ownerId === ownerId);
  if (at >= 0) { rows.splice(at, 1); store.save(); }
}

let names = { at: 0, list: [] };
/** Pupils' names, so that they can be kept out of what is sent to the AI. */
async function pupilNames() {
  if (Date.now() - names.at < 5 * 60000) return names.list;
  const rows = postgres() ? (await getPool().query("SELECT Name AS name FROM Users WHERE Role <> 'teacher'")).rows
    : (store.load().users || []).filter(user => user.role !== 'teacher');
  names = { at: Date.now(), list: [...new Set(rows.map(row => String(row.name || '').trim()).filter(Boolean))] };
  return names.list;
}

module.exports = { list, get, create, save, remove, pupilNames, MAX_MESSAGES, KEEP };
