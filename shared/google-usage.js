'use strict';

// Free tier estimates per Google API key (project), counted across teachers,
// never across unrelated Google projects. Raw API keys are hashed before storage.
const { createHash } = require('node:crypto');
const config = require('../config');
const store = require('../db/jsonStore');
const { getPool } = require('../math-app/db/database');
const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Los_Angeles' });
const day = () => date.format(new Date());
const tagOf = key => createHash('sha256').update(String(key || 'default')).digest('hex').slice(0, 16);

let ready;
async function query(sql, args) {
  const db = getPool();
  ready ||= db.query(`
    CREATE TABLE IF NOT EXISTS AiGoogleAccountUsage (
      AccountTag TEXT NOT NULL,
      Model TEXT NOT NULL,
      Day DATE NOT NULL,
      Requests INTEGER NOT NULL DEFAULT 0,
      Exhausted BOOLEAN NOT NULL DEFAULT FALSE,
      PRIMARY KEY (AccountTag, Model)
    );
    DO $$
    BEGIN
      IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('aigoogleaccountusage')) THEN
        ALTER TABLE AiGoogleAccountUsage ENABLE ROW LEVEL SECURITY;
      END IF;
    END $$;
  `).catch(error => { ready = null; throw error; });
  await ready;
  return db.query(sql, args);
}

async function record(accountKey, model, exhausted = false, today = day()) {
  const tag = tagOf(accountKey);
  try {
    if (config.db.mode === 'postgres') {
      await query(`INSERT INTO AiGoogleAccountUsage (AccountTag, Model, Day, Requests, Exhausted) VALUES ($1,$2,$3,$4,$5)
        ON CONFLICT (AccountTag, Model) DO UPDATE SET Day = EXCLUDED.Day,
        Requests = CASE WHEN AiGoogleAccountUsage.Day = EXCLUDED.Day THEN AiGoogleAccountUsage.Requests ELSE 0 END + EXCLUDED.Requests,
        Exhausted = EXCLUDED.Exhausted WHERE AiGoogleAccountUsage.Day <= EXCLUDED.Day`, [tag, model, today, exhausted ? 0 : 1, Boolean(exhausted)]);
    } else {
      const data = store.load();
      const all = data.googleAiAccountUsage ||= {};
      const rows = all[tag] ||= {};
      const previous = rows[model];
      if (previous?.day > today) return;
      rows[model] = { day: today, requests: (previous?.day === today ? previous.requests : 0) + Number(!exhausted), exhausted: Boolean(exhausted) };
      store.save();
    }
  } catch { console.warn('[google-usage] count unavailable'); }
}

async function readAll(current = day()) {
  const map = new Map();
  try {
    if (config.db.mode === 'postgres') {
      const { rows } = await query('SELECT AccountTag AS account, Model AS model, Requests AS requests, Exhausted AS exhausted FROM AiGoogleAccountUsage WHERE Day=$1', [current]);
      for (const row of rows) {
        let acct = map.get(row.account);
        if (!acct) { acct = new Map(); map.set(row.account, acct); }
        acct.set(row.model, { requests: Number(row.requests) || 0, exhausted: Boolean(row.exhausted) });
      }
      return map;
    }
    const all = store.load().googleAiAccountUsage || {};
    for (const [account, models] of Object.entries(all)) {
      if (!models || typeof models !== 'object') continue;
      const acct = new Map();
      for (const [model, row] of Object.entries(models)) {
        if (row?.day === current) acct.set(model, { requests: Number(row.requests) || 0, exhausted: Boolean(row.exhausted) });
      }
      if (acct.size) map.set(account, acct);
    }
  } catch { return new Map(); }
  return map;
}

async function exhaustedAccounts(accountsList, modelName, current = day()) {
  const all = await readAll(current);
  const spent = new Set();
  for (const slot of accountsList) {
    if (all.get(tagOf(slot.key))?.get(modelName)?.exhausted) spent.add(slot.key);
  }
  return spent;
}

async function today(models, accountsList = [], activeId = '') {
  const list = accountsList.length ? accountsList : [{ id: '1', key: 'default', name: '' }];
  const active = activeId || list[0]?.id || null;
  const all = await readAll(day());
  const accountRows = list.map(slot => {
    const acctMap = all.get(tagOf(slot.key)) || new Map();
    const modelRows = models.map(({ id, name, model, limit }) => {
      const row = acctMap.get(model);
      const used = Number(row?.requests) || 0;
      const exhausted = Boolean(row?.exhausted);
      const known = Number.isFinite(limit) && limit > 0;
      const left = exhausted ? 0 : known ? Math.max(0, limit - used) : null;
      const usedUp = exhausted || (known && left === 0);
      return { id, name, limit: known ? limit : null, used, left, usedUp };
    });
    const knownModels = modelRows.filter(item => Number.isFinite(item.limit) && Number.isFinite(item.left));
    const acctLimit = knownModels.length ? knownModels.reduce((sum, item) => sum + item.limit, 0) : null;
    const acctLeft = knownModels.length ? knownModels.reduce((sum, item) => sum + item.left, 0) : null;
    const acctUsed = knownModels.length ? knownModels.reduce((sum, item) => sum + (item.usedUp ? item.limit : Math.min(item.limit, item.used)), 0) : 0;
    const acctUsedUp = knownModels.length ? acctLeft === 0 : modelRows.every(item => item.usedUp);
    return {
      id: slot.id,
      name: slot.name || '',
      active: slot.id === active,
      limit: acctLimit,
      used: acctUsed,
      left: acctLeft,
      usedUp: acctUsedUp,
      models: modelRows,
    };
  });
  const combinedModels = models.map(({ id, name, limit: perAccountLimit }, i) => {
    const perModel = accountRows.map(acct => acct.models[i]);
    const known = Number.isFinite(perAccountLimit) && perAccountLimit > 0;
    const limit = known ? perAccountLimit * accountRows.length : null;
    const used = perModel.reduce((sum, item) => sum + (item.used || 0), 0);
    const left = known ? perModel.reduce((sum, item) => sum + (item.left || 0), 0) : null;
    const usedUp = known ? left === 0 : perModel.every(item => item.usedUp);
    return { id, name, limit, used, left, usedUp };
  });
  const knownCombined = combinedModels.filter(item => Number.isFinite(item.limit) && Number.isFinite(item.left));
  const totalLimit = knownCombined.length ? knownCombined.reduce((sum, item) => sum + item.limit, 0) : null;
  const totalLeft = knownCombined.length ? knownCombined.reduce((sum, item) => sum + item.left, 0) : null;
  const totalUsed = knownCombined.length ? Math.max(0, totalLimit - totalLeft) : 0;
  const totalUsedUp = knownCombined.length ? totalLeft === 0 : combinedModels.every(item => item.usedUp);
  return {
    models: combinedModels,
    limit: totalLimit,
    used: totalUsed,
    left: totalLeft,
    usedUp: totalUsedUp,
    total: { count: accountRows.length, limit: totalLimit, used: totalUsed, left: totalLeft, usedUp: totalUsedUp },
    activeAccount: active,
    accounts: accountRows,
  };
}

module.exports = { record, today, exhaustedAccounts, day, tagOf };
