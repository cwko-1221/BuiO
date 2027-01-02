// Every question the hands-on quests can ask is solvable with what is set out for it: 400 of each kind at each level.
import { createServer } from '../pet-app/node_modules/vite/dist/node/index.js'; import assert from 'node:assert/strict';
const v = await createServer({ root: new URL('../pet-app', import.meta.url).pathname.replace(/^\/(?=\w:)/, ''), server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
try { const c = await v.ssrLoadModule('/src/coast3d/deeds/content.ts');
  for (const level of ['low', 'mid', 'high']) { const seen = {}; for (let i = 0; i < 400; i++) {
    for (const p of c.paintTask(level).rounds) { assert.equal([...p.need].sort().join('+'), p.target); assert.ok(c.MIXES[p.target]); }
    const g = c.plantTask(level); assert.ok(Number.isInteger(g.count) && g.count <= 24 && g.count > 0); if (g.kind === 'array') { assert.ok(g.across <= 6 && g.rows <= 4, JSON.stringify(g)); const cells = []; for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.across; x++) cells.push([x, y]); assert.equal(c.checkPlanting(g, cells), undefined); assert.ok(c.checkPlanting(g, cells.slice(1))); } else assert.equal(c.checkPlanting(g, Array.from({ length: g.count }, (_, i) => [i % 6, i / 6 | 0])), undefined);
    const more = c.oneMoreRow(g); if (more) assert.ok(more.rows <= 4 && more.count === more.rows * more.across);
    const q = c.circuitTask(level); for (const k of ['conductor', 'insulator']) assert.ok(q.bits.filter(b => b.conducts === (k === 'conductor')).length >= q.gaps.filter(x => x === k).length); assert.ok(q.bits.length <= 7);
    const b = c.cargoTask(level); assert.ok(b.crates.length <= 7); assert.ok(new Set(b.crates.map(x => x.grams)).size === b.crates.length);
    const r = c.recycleTask(level); assert.ok(r.litter.length <= 9 && r.bins.every(x => r.litter.some(l => l.bin === x)) && r.litter.every(l => r.bins.includes(l.bin)));
    for (const f of c.fireRounds(level)) { assert.equal(f.numbers.length, 8); assert.equal(new Set(f.numbers).size, 8, f.numbers.join()); const n = f.numbers.filter(f.right).length; assert.equal(n, 4); }
    let at = [0, 0]; for (const t of c.treasureTask(level).legs) { at = [at[0] + t.dx, at[1] + t.dz]; assert.ok(Math.abs(at[0]) <= 12 && Math.abs(at[1]) <= 6); seen[at] = 1; }
    const l = c.planetTask(level); assert.equal(new Set(l.missing).size, l.missing.length); const h = c.chainTask(level); assert.ok(h.chain.length + h.extra.length <= 6);
  } console.log(level, c.cargoTask(level).formula, '|', c.fireTask(level).clue.zh, c.fireTask(level).numbers.join(' '), '|', c.treasureTask(level).legs.map(l => l.clue.zh).join(' / '), '|', Object.keys(seen).length + ' treasure spots'); }
} finally { await v.close(); }
