'use strict';

// How much of Cloudflare's free daily allowance has gone today, for 網上功課 and
// AI 聊天助手 together, tracked per Cloudflare account. Cloudflare's own figure
// is used when the key may read it (Account Analytics: Read); otherwise the
// platform adds up its own requests.
const config = require('../config');
const store = require('../db/jsonStore');
const { getPool } = require('../math-app/db/database');
const workersAi = require('./workers-ai');

const LIMIT = 10000;        // Workers Free, for each day in UTC: it starts again at 8 a.m. in Hong Kong
// Neurons for a million tokens, in and out, and in when Cloudflare had read them just before: its price list, 2026-12-27.
const PRICES = [[/gemma-4-26b/, 9091, 27273], [/qwen3\.8-27b/, 40909, 290909, 4545]];
const DEAR = [40909, 290909];   // a model that is not listed: better too much than too little
const picture = (steps = 4) => 4 * 4.8 + steps * 9.6;  // flux-1-schnell, 1024 x 1024

const day = () => new Date().toISOString().slice(0, 10);
const resetsAt = () => { const now = new Date(); return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).toISOString(); };
const postgres = () => config.db.mode === 'postgres';
const empty = () => ({ neurons: 0, usedUp: false });

/** Rough, for an answer that did not say how long it was. */
function tokens(text) {
  const wide = (text.match(/[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/g) || []).length;
  return Math.ceil(wide * 0.9 + (text.length - wide) / 3.5);
}
function asked(body) {
  let sum = tokens(JSON.stringify(body.tools || ''));
  for (const { content } of body.messages || []) for (const part of Array.isArray(content) ? content : [{ text: content }]) sum += part.image_url ? 1000 : tokens(String(part.text || ''));
  return sum;
}
function neurons({ model, body = {}, cost, usage, text = '' }) {
  if (cost > 0) return cost;  // what Cloudflare itself said
  const follows = Boolean(body.has?.('input_image_0'));
  if (/flux-2-klein-4b/.test(model)) return 104.2 + (follows ? 21.5 : 0);
  if (/flux-2-klein-9b/.test(model)) return 1363.6 + (follows ? 181.8 : 0);
  if (body.prompt && !body.messages) return picture(body.steps);
  const [into, out, known = into] = PRICES.find(([name]) => name.test(model))?.slice(1) || DEAR;
  const all = usage?.prompt_tokens ?? asked(body), before = Math.min(all, Number(usage?.prompt_tokens_details?.cached_tokens) || 0);
  return ((all - before) * into + before * known + (usage?.completion_tokens ?? tokens(text)) * out) / 1e6;
}

let schemaPromise;
async function query(text, values) {
  if (!schemaPromise) schemaPromise = getPool().query(`
    CREATE TABLE IF NOT EXISTS AiAccountUsageDays (
      Day DATE NOT NULL,
      AccountTag TEXT NOT NULL,
      Neurons DOUBLE PRECISION NOT NULL DEFAULT 0,
      UsedUp BOOLEAN NOT NULL DEFAULT FALSE,
      PRIMARY KEY (Day, AccountTag)
    );
    DO $$
    BEGIN
      IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('aiaccountusagedays')) THEN
        ALTER TABLE AiAccountUsageDays ENABLE ROW LEVEL SECURITY;
      END IF;
    END $$;
  `).catch(error => { schemaPromise = null; throw error; });
  await schemaPromise;
  return getPool().query(text, values);
}

const refusedAt = new Map(); // accountTag -> when Cloudflare last said that account's allowance had gone
/** `add` neurons for `tag`; `usedUp` true or false when that is known, null to leave it. */
async function write(tag, add, usedUp) {
  const account = String(tag || 'default');
  if (postgres()) {
    await query(`INSERT INTO AiAccountUsageDays (Day, AccountTag, Neurons, UsedUp) VALUES ($1,$2,$3,COALESCE($4,FALSE))
      ON CONFLICT (Day, AccountTag) DO UPDATE SET Neurons = AiAccountUsageDays.Neurons + $3, UsedUp = COALESCE($4, AiAccountUsageDays.UsedUp)`, [day(), account, add, usedUp]);
    return;
  }
  const data = store.load(), current = day();
  const bucket = data.aiUsage?.day === current && data.aiUsage.accounts && typeof data.aiUsage.accounts === 'object'
    ? data.aiUsage
    : { day: current, accounts: data.aiUsage?.day === current && typeof data.aiUsage.neurons === 'number' ? { [account]: { neurons: data.aiUsage.neurons, usedUp: Boolean(data.aiUsage.usedUp) } } : {} };
  const row = bucket.accounts[account] || empty();
  bucket.accounts[account] = { neurons: row.neurons + add, usedUp: usedUp ?? row.usedUp };
  data.aiUsage = bucket;
  store.save();
}

async function ownAll(fallbackTag = 'default') {
  const map = new Map();
  if (postgres()) {
    const { rows } = await query('SELECT AccountTag AS account, Neurons AS neurons, UsedUp AS "usedUp" FROM AiAccountUsageDays WHERE Day=$1', [day()]);
    for (const row of rows) map.set(row.account, { neurons: Number(row.neurons) || 0, usedUp: Boolean(row.usedUp) });
    return map;
  }
  const saved = store.load().aiUsage;
  if (saved?.day !== day()) return map;
  if (saved.accounts && typeof saved.accounts === 'object') {
    for (const [account, row] of Object.entries(saved.accounts)) {
      map.set(account, { neurons: Number(row?.neurons) || 0, usedUp: Boolean(row?.usedUp) });
    }
  } else if (typeof saved.neurons === 'number') {
    map.set(fallbackTag, { neurons: saved.neurons, usedUp: Boolean(saved.usedUp) });
  }
  return map;
}

// Counting must never spoil an answer, so a failure is only noted.
workersAi.onUse(event => {
  const tag = event.account || workersAi.activeAccount?.()?.account || 'default';
  if (event.refused) refusedAt.set(tag, Date.now());
  // An answer asked for after a refusal shows that there is an allowance again (a paid plan).
  const lastRefused = refusedAt.get(tag) || 0;
  const work = event.refused ? write(tag, 0, true) : write(tag, neurons(event), event.startedAt > lastRefused ? false : null);
  work.catch(error => console.warn('[ai-usage] not counted', error.message));
});

// Cloudflare's figure for each account, asked for at most once a minute; hourly while the key may not read it.
const seen = new Map();
const asking = new Map();
async function official(slot) {
  if (!slot?.account || !slot?.token) return null;
  const key = `${slot.id}:${slot.account}`, today = day();
  const cached = seen.get(key);
  if (cached?.day === today && Date.now() < cached.until) return cached.used;
  if (asking.has(key)) return asking.get(key);
  const work = (async () => {
    const { base } = workersAi.settings(slot);
    let used = null, wait = 60000;
    try {
      const response = await fetch(`${base}/graphql`, { method: 'POST', signal: AbortSignal.timeout(6000),
        headers: { Authorization: `Bearer ${slot.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'query($account: String!, $day: Date!) { viewer { accounts(filter: { accountTag: $account }) { aiInferenceAdaptiveGroups(limit: 1000, filter: { date: $day }) { sum { totalNeurons } } } } }', variables: { account: slot.account, day: today } }) });
      const data = await response.json();
      const rows = data.data?.viewer?.accounts?.[0]?.aiInferenceAdaptiveGroups;
      if (Array.isArray(rows)) used = rows.reduce((sum, row) => sum + (Number(row.sum?.totalNeurons) || 0), 0);
      else wait = 3600000;
    } catch { /* the platform's own count is shown instead */ }
    seen.set(key, { day: today, used, until: Date.now() + wait });
    return used;
  })().finally(() => { asking.delete(key); });
  asking.set(key, work);
  return work;
}

/**
 * { limit, used, usedUp, exact, resetsAt, activeAccount, accounts }:
 * `exact` when the figure is Cloudflare's own. Top-level numbers mirror the active account.
 */
async function today({ fresh = false } = {}) {
  await workersAi.ready?.(fresh);
  const list = typeof workersAi.accounts === 'function' ? workersAi.accounts() : [];
  const active = typeof workersAi.activeAccount === 'function' ? workersAi.activeAccount(list) : (list[0] || null);
  const fallbackTag = active?.account || 'default';
  const [mineAll, theirsList] = await Promise.all([
    ownAll(fallbackTag),
    list.length ? Promise.all(list.map(slot => official(slot))) : [],
  ]);
  const accounts = list.map((slot, i) => {
    const mine = mineAll.get(slot.account) || empty();
    const theirs = theirsList[i] ?? null;
    return {
      id: slot.id,
      name: slot.name || '',
      active: slot.id === active?.id,
      limit: LIMIT,
      used: Math.round(theirs ?? mine.neurons),
      usedUp: mine.usedUp,
      exact: theirs !== null,
    };
  });
  // Multiple API tokens for one Cloudflare account share the same allowance.
  const unique = [...new Map(list.map((slot, i) => [slot.account, accounts[i]])).values()];
  const total = {
    count: unique.length, limit: unique.length * LIMIT,
    used: unique.reduce((sum, row) => sum + (row.usedUp ? LIMIT : Math.min(LIMIT, row.used)), 0),
    exact: unique.every(row => row.exact), usedUp: unique.every(row => row.usedUp || row.used >= LIMIT),
  };
  const current = accounts.find(item => item.active) || accounts[0];
  if (!current) {
    const mine = mineAll.get('default') || empty();
    return { limit: LIMIT, used: Math.round(mine.neurons), usedUp: mine.usedUp, exact: false, resetsAt: resetsAt(), activeAccount: null, accounts: [] };
  }
  return {
    total, limit: current.limit,
    used: current.used,
    usedUp: current.usedUp,
    exact: current.exact,
    resetsAt: resetsAt(),
    activeAccount: current.id,
    accounts,
  };
}

module.exports = { today, neurons, LIMIT };
