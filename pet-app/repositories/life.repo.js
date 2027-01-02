'use strict';
// A pupil's daily life: one row each, changed only by the shared rules in lib/life-rules.mjs.
const { randomUUID } = require('node:crypto');
const config = require('../../config');
const store = require('../../db/jsonStore');
const { getPool, withTransaction } = require('../../math-app/db/database');
const { catalog } = require('../lib/catalog');
const pets = require('./pet.repo');
const loaded = Promise.all([import('../lib/life-rules.mjs'), import('../lib/room-rules.mjs')]);
const postgres = () => config.db.mode === 'postgres';
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const MAX_ACTIONS = 60, LATE = 20 * 60e3, wares = new Map(catalog.furniture.concat(catalog.handmade).map((item) => [item.id, item]));

async function begin(studentId, now) {
  await pets.ensureStudent(studentId);
  const [rules] = await loaded, first = { ...rules.fresh(now), seed: randomUUID().slice(0, 13) };
  if (postgres()) {
    const { rows } = await getPool().query(`WITH made AS (INSERT INTO PetLifeState (StudentID,State) VALUES ($1,$2::jsonb) ON CONFLICT DO NOTHING RETURNING State)
      SELECT State AS state FROM made UNION ALL SELECT State AS state FROM PetLifeState WHERE StudentID=$1 LIMIT 1`, [studentId, JSON.stringify(first)]);
    return rows[0]?.state ?? first;
  }
  const data = store.load(); data.petLifeStates ??= [];
  let row = data.petLifeStates.find((entry) => entry.studentId === studentId);
  if (!row) { row = { studentId, state: first }; data.petLifeStates.push(row); store.save(); }
  return structuredClone(row.state);
}
async function read(studentId, now = Date.now()) { return { state: publicState(await begin(studentId, now)), now }; }
const publicState = ({ batches, ...state }) => state;

/** Everything one batch does to a state. An action that can no longer be done is passed over and named; the others still count. */
function play(rules, roomRules, before, id, actions, { now, owned, placements }) {
  let state = before; const refused = [], furniture = [];
  for (const [index, action] of actions.entries()) {
    try {
      if (!action || typeof action !== 'object' || typeof action.kind !== 'string') throw Object.assign(new Error('unknown'), { why: 'unknown' });
      if (action.kind === 'style') for (const key of ['wall', 'floor']) if (action[key] !== undefined && !owned.has(`room:${action[key]}`)) throw Object.assign(new Error('unknown'), { why: 'unknown' });
      const at = Math.max(state.last || 0, Math.min(now, Math.max(now - LATE, Number(action.at) || now)));
      const score = action.kind === 'home' ? rules.homeScore(placements, roomRules.ROOM_SIZES[state.house.size] || roomRules.ROOM_SIZES[0], roomRules.pieceOf, wares).total : 0;
      const result = rules.act(state, action, { now: at, wares: catalog.furniture, score });
      state = result.state; furniture.push(...result.furniture);
    } catch (error) { if (!error.why) throw error; refused.push({ index, kind: action?.kind, why: error.why }); }
  }
  return { state: { ...state, batches: [...(before.batches || []), id].slice(-12) }, refused, furniture };
}

async function act(studentId, { id, actions }, now = Date.now()) {
  if (typeof id !== 'string' || !/^[\w-]{8,60}$/.test(id)) fail('缺少防重複提交識別碼。');
  if (!Array.isArray(actions) || !actions.length || actions.length > MAX_ACTIONS) fail('Invalid life actions');
  const [rules, roomRules] = await loaded; await begin(studentId, now);
  const done = (state, refused = [], furniture = [], replayed = false) => ({ state: publicState(state), refused, furniture, replayed, now });
  const wantsRoom = actions.some((a) => a?.kind === 'home'), wantsThemes = actions.some((a) => a?.kind === 'style');
  if (postgres()) return withTransaction(async (client) => {
    const { rows } = await client.query(`SELECT State AS state${wantsRoom ? ',(SELECT Placements FROM PetRoomLayouts r WHERE r.StudentID=l.StudentID) AS placements' : ''}${wantsThemes ? `,(SELECT json_agg(ItemID) FROM PetInventory i WHERE i.StudentID=l.StudentID AND Quantity>0 AND ItemID LIKE 'room:%') AS themes` : ''} FROM PetLifeState l WHERE StudentID=$1 FOR UPDATE`, [studentId]);
    const before = rows[0].state; if (before.batches?.includes(id)) return done(before, [], [], true);
    const { state, refused, furniture } = play(rules, roomRules, before, id, actions, { now, owned: new Set(rows[0].themes || []), placements: rows[0].placements || [] });
    if (furniture.length) await client.query(`INSERT INTO PetInventory (StudentID,ItemID,Quantity) SELECT $1,item,COUNT(*)::int FROM unnest($2::text[]) AS item GROUP BY item ON CONFLICT (StudentID,ItemID) DO UPDATE SET Quantity=PetInventory.Quantity+EXCLUDED.Quantity,UpdatedAt=NOW()`, [studentId, furniture]);
    await client.query('UPDATE PetLifeState SET State=$2::jsonb,UpdatedAt=NOW() WHERE StudentID=$1', [studentId, JSON.stringify(state)]);
    return done(state, refused, furniture);
  });
  const data = store.load(), row = data.petLifeStates.find((entry) => entry.studentId === studentId);
  if (row.state.batches?.includes(id)) return done(structuredClone(row.state), [], [], true);
  const owned = new Set(data.petInventory.filter((entry) => entry.studentId === studentId && entry.quantity > 0).map((entry) => entry.itemId));
  const { state, refused, furniture } = play(rules, roomRules, row.state, id, actions, { now, owned, placements: data.petRoomLayouts.find((entry) => entry.studentId === studentId)?.placements || [] });
  for (const itemId of furniture) { const held = data.petInventory.find((entry) => entry.studentId === studentId && entry.itemId === itemId); if (held) held.quantity += 1; else data.petInventory.push({ studentId, itemId, quantity: 1 }); }
  row.state = state; store.save(); return done(structuredClone(state), refused, furniture);
}

module.exports = { read, act };
