'use strict';

// How much of Cloudflare's free daily allowance has gone today, for 網上功課 and
// AI 聊天助手 together. Cloudflare's own figure is used when the key may read it
// (Account Analytics: Read); otherwise the platform adds up its own requests.
const config = require('../config');
const store = require('../db/jsonStore');
const { getPool } = require('../math-app/db/database');
const workersAi = require('./workers-ai');

const LIMIT = 10000;        // Workers Free, for each day in UTC: it starts again at 8 a.m. in Hong Kong
// Neurons for a million tokens, in and out: Cloudflare's price list, 2026-12-26.
const PRICES = [[/gemma-4-26b/, 9091, 27273], [/qwen3\.8-27b/, 40909, 290909]];
const DEAR = [40909, 290909];   // a model that is not listed: better too much than too little
const PICTURE = 4 * 4.8 + 4 * 9.6;  // flux-1-schnell, 1024 x 1024 in 4 steps

const day = () => new Date().toISOString().slice(0, 10);
const resetsAt = () => { const now = new Date(); return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).toISOString(); };
const postgres = () => config.db.mode === 'postgres';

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
function neurons({ model, body = {}, usage, text = '' }) {
  if (body.prompt && !body.messages) return PICTURE;
  const [into, out] = PRICES.find(([name]) => name.test(model))?.slice(1) || DEAR;
  return ((usage?.prompt_tokens ?? asked(body)) * into + (usage?.completion_tokens ?? tokens(text)) * out) / 1e6;
}

let schemaPromise;
async function query(text, values) {
  if (!schemaPromise) schemaPromise = getPool().query(`
    CREATE TABLE IF NOT EXISTS AiUsageDays (
      Day DATE PRIMARY KEY,
      Neurons DOUBLE PRECISION NOT NULL DEFAULT 0,
      UsedUp BOOLEAN NOT NULL DEFAULT FALSE
    );
    DO $$
    BEGIN
      IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('aiusagedays')) THEN
        ALTER TABLE AiUsageDays ENABLE ROW LEVEL SECURITY;
      END IF;
    END $$;
  `).catch(error => { schemaPromise = null; throw error; });
  await schemaPromise;
  return getPool().query(text, values);
}
let refusedAt = 0;          // when Cloudflare last said that the allowance had gone
/** `add` neurons; `usedUp` true or false when that is known, null to leave it. */
async function write(add, usedUp) {
  if (postgres()) {
    await query(`INSERT INTO AiUsageDays (Day, Neurons, UsedUp) VALUES ($1,$2,COALESCE($3,FALSE))
      ON CONFLICT (Day) DO UPDATE SET Neurons = AiUsageDays.Neurons + $2, UsedUp = COALESCE($3, AiUsageDays.UsedUp)`, [day(), add, usedUp]);
    return;
  }
  const data = store.load(), row = data.aiUsage?.day === day() ? data.aiUsage : { day: day(), neurons: 0, usedUp: false };
  data.aiUsage = { ...row, neurons: row.neurons + add, usedUp: usedUp ?? row.usedUp };
  store.save();
}
async function own() {
  if (postgres()) return (await query('SELECT Neurons AS neurons, UsedUp AS "usedUp" FROM AiUsageDays WHERE Day=$1', [day()])).rows[0] || { neurons: 0, usedUp: false };
  const row = store.load().aiUsage;
  return row?.day === day() ? row : { neurons: 0, usedUp: false };
}

// Counting must never spoil an answer, so a failure is only noted.
workersAi.onUse(event => {
  if (event.refused) refusedAt = Date.now();
  // An answer asked for after a refusal shows that there is an allowance again (a paid plan).
  const work = event.refused ? write(0, true) : write(neurons(event), event.startedAt > refusedAt ? false : null);
  work.catch(error => console.warn('[ai-usage] not counted', error.message));
});

// Cloudflare's figure, asked for at most once a minute; hourly while the key may not read it.
let seen = { day: '', used: null, until: 0 };
let asking = null;
async function official() {
  if (seen.day === day() && Date.now() < seen.until) return seen.used;
  asking ||= (async () => {
    const { account, token, base } = workersAi.settings(), today = day();
    let used = null, wait = 60000;
    try {
      const response = await fetch(`${base}/graphql`, { method: 'POST', signal: AbortSignal.timeout(6000),
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'query($account: String!, $day: Date!) { viewer { accounts(filter: { accountTag: $account }) { aiInferenceAdaptiveGroups(limit: 1000, filter: { date: $day }) { sum { totalNeurons } } } } }', variables: { account, day: today } }) });
      const data = await response.json();
      const rows = data.data?.viewer?.accounts?.[0]?.aiInferenceAdaptiveGroups;
      if (Array.isArray(rows)) used = rows.reduce((sum, row) => sum + (Number(row.sum?.totalNeurons) || 0), 0);
      else wait = 3600000;
    } catch { /* the platform's own count is shown instead */ }
    seen = { day: today, used, until: Date.now() + wait };
    return used;
  })().finally(() => { asking = null; });
  return asking;
}

/** { limit, used, usedUp, exact, resetsAt }: `exact` when the figure is Cloudflare's own. */
async function today() {
  const [mine, theirs] = await Promise.all([own(), workersAi.configured() ? official() : null]);
  const used = Math.round(theirs ?? mine.neurons);
  return { limit: LIMIT, used, usedUp: mine.usedUp, exact: theirs !== null, resetsAt: resetsAt() };
}

module.exports = { today, neurons, LIMIT };
