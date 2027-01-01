'use strict';

// Conversations with the AI. A teacher's own can be opened by nobody else. A pupil's can be
// read by the teachers, and one that may be a call for help waits until a teacher has seen to it.
const { randomUUID } = require('crypto');
const config = require('../config');
const store = require('../db/jsonStore');
const { getPool } = require('../math-app/db/database');

const KEEP = 100;           // the oldest conversation goes when a person has more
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
    CREATE TABLE IF NOT EXISTS AiChatFiles (
      ID UUID PRIMARY KEY,
      ChatID UUID NOT NULL REFERENCES AiChats(ID) ON DELETE CASCADE,
      Name TEXT NOT NULL,
      Kind VARCHAR(10) NOT NULL,
      Pages INT NOT NULL DEFAULT 1,
      Version INT NOT NULL DEFAULT 1,
      Problems JSONB NOT NULL DEFAULT '[]'::jsonb,
      Source JSONB NOT NULL,
      Preview TEXT NOT NULL,
      Bytes BYTEA NOT NULL,
      CreatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UpdatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_ai_chat_files_chat ON AiChatFiles(ChatID);
    CREATE TABLE IF NOT EXISTS AiChatPapers (
      ID UUID PRIMARY KEY,
      ChatID UUID NOT NULL REFERENCES AiChats(ID) ON DELETE CASCADE,
      Words TEXT NOT NULL,
      CreatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_ai_chat_papers_chat ON AiChatPapers(ChatID);
    CREATE TABLE IF NOT EXISTS AiChatNotes (
      OwnerID VARCHAR(20) PRIMARY KEY REFERENCES Users(StudentID) ON DELETE CASCADE,
      Notes JSONB NOT NULL DEFAULT '[]'::jsonb
    );
    CREATE TABLE IF NOT EXISTS AiChatDays (
      OwnerID VARCHAR(20) NOT NULL REFERENCES Users(StudentID) ON DELETE CASCADE,
      Day DATE NOT NULL,
      Answers INT NOT NULL DEFAULT 0,
      PRIMARY KEY (OwnerID, Day)
    );
    CREATE TABLE IF NOT EXISTS AiChatAlerts (
      ChatID UUID PRIMARY KEY REFERENCES AiChats(ID) ON DELETE CASCADE,
      Reason VARCHAR(10) NOT NULL,
      RaisedAt TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      HandledAt TIMESTAMPTZ,
      HandledBy TEXT NOT NULL DEFAULT ''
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
      IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('aichatfiles')) THEN
        ALTER TABLE AiChatFiles ENABLE ROW LEVEL SECURITY;
      END IF;
      IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('aichatpapers')) THEN
        ALTER TABLE AiChatPapers ENABLE ROW LEVEL SECURITY;
      END IF;
      IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('aichatnotes')) THEN
        ALTER TABLE AiChatNotes ENABLE ROW LEVEL SECURITY;
      END IF;
      IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('aichatdays')) THEN
        ALTER TABLE AiChatDays ENABLE ROW LEVEL SECURITY;
      END IF;
      IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('aichatalerts')) THEN
        ALTER TABLE AiChatAlerts ENABLE ROW LEVEL SECURITY;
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
    await query('DELETE FROM AiChats WHERE OwnerID=$1 AND ID NOT IN (SELECT ID FROM AiChats WHERE OwnerID=$1 ORDER BY UpdatedAt DESC, ID LIMIT $2) AND ID NOT IN (SELECT ChatID FROM AiChatAlerts WHERE HandledAt IS NULL)', [ownerId, KEEP]);
  } else {
    const rows = local();
    rows.push({ id, ownerId, title, messages: structuredClone(messages), createdAt: now, updatedAt: now });
    const old = rows.filter(row => row.ownerId === ownerId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(KEEP).filter(row => !row.alert || row.alert.handledAt);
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
function dropPictures(chatId) { const data = store.load(); for (const key of ['aiChatPictures', 'aiChatFiles', 'aiChatPapers']) if (data[key]) data[key] = data[key].filter(row => row.chatId !== chatId); }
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

// Files the agent made. They hold pupils' names, belong to a conversation and go with it, or
// half a year after they were last changed. `source` is the outline a file can be changed from.
const FILE_DAYS = 180;
const localFiles = () => (store.load().aiChatFiles ||= []);
const FILE = 'f.ID AS id, f.Name AS name, f.Kind AS kind, f.Pages AS count, f.Version AS version, f.Problems AS problems';
/** Adds a file, or puts a new version in its place. */
async function saveFile(chatId, { id, name, kind, count, version, problems, source, html, bytes }) {
  if (postgres()) {
    // Nothing is kept when the conversation was deleted in the meantime.
    await query(`INSERT INTO AiChatFiles (ID, ChatID, Name, Kind, Pages, Version, Problems, Source, Preview, Bytes) SELECT $1,c.ID,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10 FROM AiChats c WHERE c.ID=$2
      ON CONFLICT (ID) DO UPDATE SET Name=EXCLUDED.Name, Pages=EXCLUDED.Pages, Version=EXCLUDED.Version, Problems=EXCLUDED.Problems, Source=EXCLUDED.Source, Preview=EXCLUDED.Preview, Bytes=EXCLUDED.Bytes, UpdatedAt=NOW() WHERE AiChatFiles.ChatID=EXCLUDED.ChatID`,
    [id, chatId, name, kind, count, version, JSON.stringify(problems), JSON.stringify(source), html, bytes]);
    await query(`DELETE FROM AiChatFiles WHERE UpdatedAt < NOW() - INTERVAL '${FILE_DAYS} days'`, []);
    return;
  }
  if (!local().some(chat => chat.id === chatId)) return;
  const row = { id, chatId, name, kind, count, version, problems, source, html, bytes: bytes.toString('base64') }, rows = localFiles(), at = rows.findIndex(item => item.id === id);
  if (at < 0) rows.push(structuredClone(row)); else if (rows[at].chatId === chatId) rows[at] = structuredClone(row);
  store.save();
}
/** A conversation's files, oldest first, without what is in them. */
async function files(chatId) {
  if (postgres()) return (await query(`SELECT ${FILE} FROM AiChatFiles f WHERE f.ChatID=$1 ORDER BY f.CreatedAt, f.ID`, [chatId])).rows;
  return localFiles().filter(row => row.chatId === chatId).map(({ id, name, kind, count, version, problems }) => ({ id, name, kind, count, version, problems }));
}
/** One file whole, or null when it has gone or belongs to somebody else. */
async function file(id, ownerId) {
  if (!isId(id)) return null;
  if (postgres()) { const row = (await query(`SELECT ${FILE}, f.ChatID AS "chatId", f.Source AS source, f.Preview AS html, f.Bytes AS bytes FROM AiChatFiles f JOIN AiChats c ON c.ID=f.ChatID WHERE f.ID=$1 AND c.OwnerID=$2`, [id, ownerId])).rows[0]; return row ? { ...row, bytes: Buffer.from(row.bytes) } : null; }
  const row = localFiles().find(item => item.id === id);
  return row && local().some(chat => chat.id === row.chatId && chat.ownerId === ownerId) ? { ...structuredClone(row), bytes: Buffer.from(row.bytes, 'base64') } : null;
}
async function dropFiles(chatId, ids) {
  if (!ids.length) return;
  if (postgres()) { await query('DELETE FROM AiChatFiles WHERE ChatID=$1 AND ID=ANY($2::uuid[])', [chatId, ids]); return; }
  const data = store.load();
  data.aiChatFiles = localFiles().filter(row => row.chatId !== chatId || !ids.includes(row.id));
  store.save();
}

// The words of files a teacher added. The files themselves are not kept.
/** Keeps { name, kind, count, text } with a conversation; returns what goes in the message. */
async function addPapers(chatId, list) {
  const made = list.map(({ text, ...about }) => ({ id: randomUUID(), about, text }));
  if (!made.length) return [];
  if (postgres()) {
    for (const { id, text } of made) await query('INSERT INTO AiChatPapers (ID, ChatID, Words) VALUES ($1,$2,$3)', [id, chatId, text]);
    await query(`DELETE FROM AiChatPapers WHERE CreatedAt < NOW() - INTERVAL '${FILE_DAYS} days'`, []);
  } else {
    const data = store.load(), now = Date.now();
    data.aiChatPapers = [...(data.aiChatPapers || []).filter(row => now - Date.parse(row.createdAt) < FILE_DAYS * 86400000), ...made.map(({ id, text }) => ({ id, chatId, text, createdAt: new Date(now).toISOString() }))];
    store.save();
  }
  return made.map(({ id, about, text }) => ({ id, ...about, size: text.length }));
}
/** [{ id, text }] of a conversation the caller has already been allowed to open. */
async function papers(chatId) {
  if (!isId(chatId)) return [];
  if (postgres()) return (await query(`SELECT ID AS id, Words AS text FROM AiChatPapers WHERE ChatID=$1 AND CreatedAt > NOW() - INTERVAL '${FILE_DAYS} days'`, [chatId])).rows;
  return (store.load().aiChatPapers || []).filter(row => row.chatId === chatId).map(({ id, text }) => ({ id, text }));
}

// What a teacher wants remembered from one conversation to the next. Only they see it.
const NOTES = 30;
async function notes(ownerId) {
  if (postgres()) return (await query('SELECT Notes AS notes FROM AiChatNotes WHERE OwnerID=$1', [ownerId])).rows[0]?.notes || [];
  return [...(store.load().aiChatNotes?.[ownerId] || [])];
}
async function setNotes(ownerId, list) {
  if (postgres()) { await query('INSERT INTO AiChatNotes (OwnerID, Notes) VALUES ($1,$2::jsonb) ON CONFLICT (OwnerID) DO UPDATE SET Notes=EXCLUDED.Notes', [ownerId, JSON.stringify(list)]); return; }
  const data = store.load();
  data.aiChatNotes = { ...data.aiChatNotes, [ownerId]: list };
  store.save();
}
async function addNote(ownerId, text) {
  const note = String(text).replace(/\s+/g, ' ').trim().slice(0, 200), list = await notes(ownerId);
  if (note && !list.includes(note)) await setNotes(ownerId, [...list, note].slice(-NOTES));
}
/** By its words, so that two open pages cannot remove the wrong one. */
async function removeNote(ownerId, text) { const list = await notes(ownerId), left = list.filter(note => note !== text); if (left.length !== list.length) await setNotes(ownerId, left); return left; }

/** Marks a pupil's conversation for the teachers. A graver reason is not covered by a lighter one, and 'reported' (an answer the pupil complains of) covers none. */
async function raise(id, reason) {
  if (postgres()) {
    await query(`INSERT INTO AiChatAlerts (ChatID, Reason, RaisedAt) VALUES ($1,$2,$3) ON CONFLICT (ChatID) DO UPDATE SET
      Reason = CASE WHEN AiChatAlerts.HandledAt IS NULL AND (AiChatAlerts.Reason = 'harm' OR (AiChatAlerts.Reason = 'hurt' AND EXCLUDED.Reason <> 'harm') OR EXCLUDED.Reason = 'reported') THEN AiChatAlerts.Reason ELSE EXCLUDED.Reason END,
      RaisedAt = EXCLUDED.RaisedAt, HandledAt = NULL, HandledBy = ''`, [id, reason, new Date().toISOString()]);
    return;
  }
  const row = local().find(item => item.id === id);
  if (!row) return;
  const old = row.alert && !row.alert.handledAt ? row.alert.reason : '';
  row.alert = { reason: old === 'harm' || (old === 'hurt' && reason !== 'harm') || (old && reason === 'reported') ? old : reason, raisedAt: new Date().toISOString(), handledAt: null, handledBy: '' };
  store.save();
}
async function waiting() {
  if (postgres()) return (await query('SELECT COUNT(*)::int AS n FROM AiChatAlerts WHERE HandledAt IS NULL', [])).rows[0].n;
  return local().filter(row => row.alert && !row.alert.handledAt).length;
}
/** Nothing changes when something new was said since the teacher opened it (`seen`: its raisedAt). */
async function handle(id, seen, name) {
  if (!isId(id) || !/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(seen || '')) return false;
  if (postgres()) return (await query("UPDATE AiChatAlerts SET HandledAt=NOW(), HandledBy=$3 WHERE ChatID=$1 AND HandledAt IS NULL AND RaisedAt=$2::timestamptz RETURNING ChatID", [id, seen, name])).rows.length > 0;
  const alert = local().find(row => row.id === id)?.alert;
  if (!alert || alert.handledAt || alert.raisedAt !== seen) return false;
  Object.assign(alert, { handledAt: new Date().toISOString(), handledBy: name });
  store.save();
  return true;
}
const isPupil = id => store.load().users?.some(user => user.studentid === id && user.role !== 'teacher');
const alertOf = row => (row.reason ? { reason: row.reason, raisedAt: new Date(row.raisedAt).toISOString(), handledAt: row.handledAt ? new Date(row.handledAt).toISOString() : null, handledBy: row.handledBy } : null);
const ALERT = 'a.Reason AS reason, a.RaisedAt AS "raisedAt", a.HandledAt AS "handledAt", a.HandledBy AS "handledBy"';
/** Pupils' conversations for the teachers, those waiting first. `owners`: only these pupils. */
async function ofPupils(owners = null, most = 300) {
  if (postgres()) return (await query(`SELECT c.ID AS id, c.OwnerID AS "ownerId", u.Name AS name, c.Title AS title, c.UpdatedAt AS "updatedAt", ${ALERT}
    FROM AiChats c JOIN Users u ON u.StudentID=c.OwnerID LEFT JOIN AiChatAlerts a ON a.ChatID=c.ID
    WHERE u.Role IS DISTINCT FROM 'teacher' AND ($1::text[] IS NULL OR c.OwnerID=ANY($1::text[]))
    ORDER BY (a.ChatID IS NOT NULL AND a.HandledAt IS NULL) DESC, c.UpdatedAt DESC, c.ID LIMIT $2`, [owners, most])).rows.map(({ id, ownerId, name, title, updatedAt, ...alert }) => ({ id, ownerId, name, title, updatedAt, alert: alertOf(alert) }));
  const open = row => Number(Boolean(row.alert && !row.alert.handledAt));
  return local().filter(row => isPupil(row.ownerId) && (!owners || owners.includes(row.ownerId))).sort((a, b) => open(b) - open(a) || b.updatedAt.localeCompare(a.updatedAt)).slice(0, most)
    .map(({ id, ownerId, title, updatedAt, alert }) => ({ id, ownerId, name: store.load().users.find(user => user.studentid === ownerId).name, title, updatedAt, alert: alert ? { ...alert } : null }));
}
/** One pupil's conversation. A teacher's is never given. */
async function ofPupil(id) {
  if (!isId(id)) return null;
  if (postgres()) {
    const row = (await query(`SELECT c.ID AS id, c.OwnerID AS "ownerId", u.Name AS name, c.Title AS title, c.Messages AS messages, ${ALERT}
      FROM AiChats c JOIN Users u ON u.StudentID=c.OwnerID LEFT JOIN AiChatAlerts a ON a.ChatID=c.ID WHERE c.ID=$1 AND u.Role IS DISTINCT FROM 'teacher'`, [id])).rows[0];
    return row ? { id: row.id, ownerId: row.ownerId, name: row.name, title: row.title, messages: row.messages, alert: alertOf(row) } : null;
  }
  const row = local().find(item => item.id === id && isPupil(item.ownerId));
  return row ? structuredClone({ id, ownerId: row.ownerId, name: store.load().users.find(user => user.studentid === row.ownerId).name, title: row.title, messages: row.messages, alert: row.alert || null }) : null;
}

/** For the daily limit in the pupils' rules: how many answers a person has had today, Hong Kong time. Deleting a conversation does not give any back. */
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

module.exports = { list, get, create, save, remove, raise, waiting, handle, ofPupils, ofPupil, addPictures, picture, addPapers, papers, saveFile, files, file, dropFiles, notes, addNote, removeNote, answersToday, countAnswer, MAX_MESSAGES, KEEP };
