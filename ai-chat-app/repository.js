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
    CREATE TABLE IF NOT EXISTS AiChatPictures (
      ID UUID PRIMARY KEY,
      ChatID UUID NOT NULL REFERENCES AiChats(ID) ON DELETE CASCADE,
      Bytes BYTEA NOT NULL,
      CreatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_ai_chat_pictures_chat ON AiChatPictures(ChatID);
    CREATE TABLE IF NOT EXISTS AiChatDays (
      OwnerID VARCHAR(20) NOT NULL REFERENCES Users(StudentID) ON DELETE CASCADE,
      Day DATE NOT NULL,
      Answers INT NOT NULL DEFAULT 0,
      PRIMARY KEY (OwnerID, Day)
    );
    DO $$
    BEGIN
      -- Only this server reads the table. ALTER TABLE takes a lock, so skip it once done.
      IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('aichats')) THEN
        ALTER TABLE AiChats ENABLE ROW LEVEL SECURITY;
      END IF;
      IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('aichatpictures')) THEN
        ALTER TABLE AiChatPictures ENABLE ROW LEVEL SECURITY;
      END IF;
      IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('aichatdays')) THEN
        ALTER TABLE AiChatDays ENABLE ROW LEVEL SECURITY;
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
    for (const row of old) { rows.splice(rows.indexOf(row), 1); dropPictures(row.id); }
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
  if (at >= 0) { rows.splice(at, 1); dropPictures(id); store.save(); }
}

// Pictures belong to a conversation and go with it, or after two weeks: they may show
// pupils' work, and they are large.
const PICTURE_DAYS = 14;
function dropPictures(chatId) { const data = store.load(); if (data.aiChatPictures) data.aiChatPictures = data.aiChatPictures.filter(row => row.chatId !== chatId); }
/** Keeps JPEGs with a conversation and returns their ids. */
async function addPictures(chatId, list) {
  const made = list.map(bytes => ({ id: randomUUID(), bytes }));
  if (!made.length) return [];
  if (postgres()) {
    for (const { id, bytes } of made) await query('INSERT INTO AiChatPictures (ID, ChatID, Bytes) VALUES ($1,$2,$3)', [id, chatId, bytes]);
    await query(`DELETE FROM AiChatPictures WHERE CreatedAt < NOW() - INTERVAL '${PICTURE_DAYS} days'`, []);
  } else {
    const data = store.load(), now = Date.now();
    data.aiChatPictures = [...(data.aiChatPictures || []).filter(row => now - Date.parse(row.createdAt) < PICTURE_DAYS * 86400000),
      ...made.map(({ id, bytes }) => ({ id, chatId, bytes: bytes.toString('base64'), createdAt: new Date(now).toISOString() }))];
    store.save();
  }
  return made.map(row => row.id);
}
/** One picture's bytes, or null when it has gone or belongs to somebody else. */
async function picture(id, ownerId) {
  if (!isId(id)) return null;
  if (postgres()) { const row = (await query(`SELECT p.Bytes AS bytes FROM AiChatPictures p JOIN AiChats c ON c.ID=p.ChatID WHERE p.ID=$1 AND c.OwnerID=$2 AND p.CreatedAt > NOW() - INTERVAL '${PICTURE_DAYS} days'`, [id, ownerId])).rows[0]; return row ? Buffer.from(row.bytes) : null; }
  const row = store.load().aiChatPictures?.find(item => item.id === id);
  return row && local().some(chat => chat.id === row.chatId && chat.ownerId === ownerId) ? Buffer.from(row.bytes, 'base64') : null;
}

/** For the pupils' page to come, whose rules set a daily limit: how many answers a person has had today, Hong Kong time. Deleting a conversation does not give any back. */
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
async function answersToday(ownerId) {
  if (postgres()) return (await query('SELECT Answers AS n FROM AiChatDays WHERE OwnerID=$1 AND Day=$2', [ownerId, today()])).rows[0]?.n || 0;
  return store.load().aiChatDays?.[ownerId]?.[today()] || 0;
}
async function countAnswer(ownerId) {
  if (postgres()) {
    await query('INSERT INTO AiChatDays (OwnerID, Day, Answers) VALUES ($1,$2,1) ON CONFLICT (OwnerID, Day) DO UPDATE SET Answers = AiChatDays.Answers + 1', [ownerId, today()]);
    await query("DELETE FROM AiChatDays WHERE OwnerID=$1 AND Day < $2::date - 30", [ownerId, today()]);
    return;
  }
  const data = store.load();
  data.aiChatDays = { ...data.aiChatDays, [ownerId]: { [today()]: (data.aiChatDays?.[ownerId]?.[today()] || 0) + 1 } };
  store.save();
}

module.exports = { list, get, create, save, remove, addPictures, picture, answersToday, countAnswer, MAX_MESSAGES, KEEP };
