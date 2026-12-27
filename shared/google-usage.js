'use strict';

// Free tier estimates, counted across teachers, never across unrelated Google projects.
const config = require('../config');
const store = require('../db/jsonStore');
const { getPool } = require('../math-app/db/database');
const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Los_Angeles' });
const day = () => date.format(new Date());
let ready;
async function query(sql, args) {
  const db = getPool();
  ready ||= db.query(`CREATE TABLE IF NOT EXISTS AiGoogleUsage (
    model TEXT PRIMARY KEY, day DATE NOT NULL, requests INTEGER NOT NULL, exhausted BOOLEAN NOT NULL);
    ALTER TABLE AiGoogleUsage ENABLE ROW LEVEL SECURITY`).catch(error => { ready = null; throw error; });
  await ready;
  return db.query(sql, args);
}

async function record(model, exhausted = false, today = day()) {
  try {
    if (config.db.mode === 'postgres') {
      await query(`INSERT INTO AiGoogleUsage VALUES ($1,$2,$3,$4)
        ON CONFLICT(model) DO UPDATE SET day = excluded.day,
        requests = CASE WHEN AiGoogleUsage.day = excluded.day THEN AiGoogleUsage.requests ELSE 0 END + excluded.requests,
        exhausted = excluded.exhausted WHERE AiGoogleUsage.day <= excluded.day`, [model, today, exhausted ? 0 : 1, exhausted]);
    } else {
      const data = store.load();
      const rows = data.googleAiUsage ||= {};
      const previous = rows[model];
      if (previous?.day > today) return;
      rows[model] = { day: today, requests: (previous?.day === today ? previous.requests : 0) + Number(!exhausted), exhausted };
      store.save();
    }
  } catch { console.warn('[google-usage] count unavailable'); }
}

async function today(models) {
  const current = day();
  let rows;
  try {
    rows = config.db.mode === 'postgres'
      ? new Map((await query('SELECT model,requests,exhausted FROM AiGoogleUsage WHERE day=$1', [current])).rows.map(row => [row.model, row]))
      : new Map(Object.entries(store.load().googleAiUsage || {}).filter(([, row]) => row.day === current));
  } catch { return []; }
  return models.map(({ id, name, model, limit }) => {
    const used = rows.get(model)?.requests || 0;
    return { id, name, limit, used, left: rows.get(model)?.exhausted ? 0 : limit ? Math.max(0, limit - used) : null };
  });
}

module.exports = { record, today, day };
