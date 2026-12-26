import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as rules from '../lib/life-rules.mjs';
import { settle, ROOM_SIZES, pieceOf } from '../lib/room-rules.mjs';
import { BEACH, BEDS, DIGS, ROCKS, TREES, WEEDS } from '../lib/coast-spots.mjs';
const { catalog, indexes } = createRequire(import.meta.url)('../lib/catalog.js'), wares = catalog.furniture;
const at = (day, hour) => Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00+08:00`), noon = at('2026-12-26', 12);
const start = (extra = {}) => ({ ...rules.fresh(noon), seed: 'test', ...extra }), go = (s, a, now = noon) => rules.act(s, a, { now, wares }), no = (s, a, why, now) => assert.throws(() => go(s, a, now), e => e.why === why, a.kind + ' should be refused: ' + why);

test('the day in town starts at five in the morning, Hong Kong time', () => {
  assert.equal(rules.clock(at('2026-12-26', 4)).day, '2026-12-25'); assert.equal(rules.clock(at('2026-12-26', 5)).day, '2026-12-26'); assert.equal(rules.clock(at('2026-12-26', 4)).hour, 4);
  const s = rules.wake(start(), noon); assert.equal(rules.wake(s, at('2026-12-25', 12)), s, 'time never runs back');
});
test('every critter, find, recipe and prize is one the game knows', () => {
  for (const r of rules.RECIPES) { assert.ok(indexes.handmade.has(r.id) || indexes.furniture.has(r.id), r.id); for (const id of Object.keys(r.needs)) assert.ok(rules.thingOf.has(id), id); }
  for (let m = 1; m <= 12; m++) for (const h of [2, 7, 12, 18, 21]) for (const where of ['river', 'pond', 'sea']) assert.ok(rules.about('fish', m, h, where).length, `fish in the ${where}, month ${m}, ${h}:00`);
  for (const task of rules.TASKS) assert.ok(task.zh && task.en && task.goal && task.miles);
});
test('each day sets out things at places a pet was seen to reach', () => {
  const among = (list, [x, z]) => list.some(s => s[0] === x && s[1] === z);
  for (let i = 0; i < 40; i++) { const p = rules.today('s' + i, '2027-01-' + String(i % 28 + 1).padStart(2, '0')); assert.equal(p.digs.length, 8); assert.equal(p.weeds.length, 14); assert.equal(p.shells.length, 14); for (const d of p.digs) assert.ok(among(DIGS, d.at)); for (const w of p.weeds) assert.ok(among(WEEDS, w)); for (const s of [...p.shells.map(x => x.at), p.bottle]) assert.ok(among(BEACH, s)); assert.equal(new Set([...p.shells.map(x => x.at), p.bottle].map(String)).size, 15, 'no two in one place'); assert.equal(Object.keys(p.asks).length, 6); for (const who of [...Object.keys(p.asks), ...p.ready]) assert.ok(rules.FOLK[who]); }
});
test('the residents to befriend are the ones who live in the town', async () => {
  const placed = (await import('node:fs')).readFileSync(new URL('../src/coast3d/trial-placements.ts', import.meta.url), 'utf8');
  for (const [id, f] of Object.entries(rules.FOLK)) { assert.ok(placed.includes(`'${id}': {`), id); assert.ok(f.name['zh-HK'] && f.name['en-US'] && f.catch['zh-HK'] && f.catch['en-US']); assert.ok(indexes.rooms?.has(f.theme) ?? catalog.rooms.some(r => r.id === f.theme), f.theme); assert.ok(['fruit', 'bug', 'fish', 'shell', 'fossil'].includes(f.likes)); }
});
test('fruit falls once, wood three times, and a second dig finds nothing', () => {
  const tree = TREES.findIndex(t => t[0] === 'f'); let r = go(start(), { kind: 'shake', i: tree }); assert.deepEqual(r.got, [{ id: rules.homeFruit('test'), n: 3 }]); no(r.state, { kind: 'shake', i: tree }, 'bare');
  let s = start(); for (let i = 0; i < 3; i++) s = go(s, { kind: 'chop', i: tree }).state; no(s, { kind: 'chop', i: tree }, 'bare'); s = go(s, { kind: 'dig', i: 0 }).state; no(s, { kind: 'dig', i: 0 }, 'done'); no(s, { kind: 'dig', i: 99 }, 'unknown');
  assert.equal(go(s, { kind: 'dig', i: 0 }, at('2026-12-27', 12)).got.length, 1, 'and again tomorrow'); assert.ok(BEDS.length && ROCKS.length);
});
test('only what is about at this hour and season can be caught', () => {
  no(start(), { kind: 'catch', id: 'fish-shark' }, 'gone'); no(start(), { kind: 'catch', id: 'bug-moth' }, 'gone'); no(start(), { kind: 'catch', id: 'nothing' }, 'unknown');
  const r = go(start(), { kind: 'catch', id: 'fish-carp' }); assert.equal(r.say.first, 'fish-carp'); assert.equal(go(r.state, { kind: 'catch', id: 'fish-carp' }).say.first, undefined);
});
test('pockets fill up, and selling, buying and donating keep the count', () => {
  const full = start({ pockets: Object.fromEntries(rules.THINGS.concat(rules.CRITTERS.filter(c => c.kind === 'bug')).slice(0, 30).map(t => [t.id, 1])) }); no({ ...full, room: 30 }, { kind: 'catch', id: 'fish-carp' }, 'full');
  let s = go(start(), { kind: 'catch', id: 'fish-carp' }).state; no(s, { kind: 'sell', items: { 'fish-carp': 2 } }, 'short'); no(s, { kind: 'sell', items: { 'fish-carp': -1 } }, 'unknown'); no(s, { kind: 'sell', items: { 'fish-carp': .5 } }, 'unknown');
  const sold = go(s, { kind: 'sell', items: { 'fish-carp': 1 } }).state; assert.equal(sold.shells, 800); assert.deepEqual(sold.pockets, {});
  s = go(s, { kind: 'donate', id: 'fish-carp' }).state; assert.ok(s.book['fish-carp'].given); no(s, { kind: 'donate', id: 'fish-carp' }, 'done');
  no(start({ shells: 0 }), { kind: 'buy', i: 0 }, 'poor'); const bought = go(start({ shells: 99999 }), { kind: 'buy', i: 0 }); assert.equal(bought.furniture.length, 1); assert.ok(indexes.furniture.has(bought.furniture[0])); no(bought.state, { kind: 'buy', i: 0 }, 'done');
});
test('the house grows by loan and must be paid before the next', () => {
  let r = go(start({ shells: 38000 }), { kind: 'build' }); assert.equal(r.state.house.size, 1); no(r.state, { kind: 'build' }, 'done'); r = go(r.state, { kind: 'pay', n: 99999 }); assert.equal(r.state.shells, 2000); assert.ok(r.say.free); assert.equal(go(r.state, { kind: 'build' }).state.house.size, 2); no(r.state, { kind: 'pay', n: 5 }, 'poor');
});
test('crafting needs the recipe and the materials', () => {
  no(start(), { kind: 'craft', id: 'life-logstool' }, 'short'); no(start({ pockets: { 'thing-wood': 99 } }), { kind: 'craft', id: 'life-logbench' }, 'unknown'); const r = go(start({ pockets: { 'thing-wood': 5 } }), { kind: 'craft', id: 'life-logstool' }); assert.deepEqual(r.furniture, ['life-logstool']); assert.equal(r.state.pockets['thing-wood'], 1);
});
test('a friend remembers the day: one gift and one hello count', () => {
  let r = go(start({ pockets: { 'fruit-pear': 2 } }), { kind: 'gift', who: 'bear-explorer', id: 'fruit-pear' }); assert.ok(r.say.loved); no(r.state, { kind: 'gift', who: 'bear-explorer', id: 'fruit-pear' }, 'done'); r = go(r.state, { kind: 'talk', who: 'bear-explorer' }); assert.equal(r.state.folk['bear-explorer'].p, 11); assert.equal(go(r.state, { kind: 'talk', who: 'bear-explorer' }).state.folk['bear-explorer'].p, 11);
});
test('a pupil who plays every day for two months never meets a broken rule', () => {
  let s = start(), pieces = 0;
  for (let d = 0; d < 60; d++) {
    const now = noon + d * 864e5, plan = rules.today(s.seed, rules.clock(now).day), try_ = a => { try { const r = go(s, a, now); s = r.state; pieces += r.furniture.length; } catch (e) { if (!e.why) throw e; } };
    for (const l of s.letters) try_({ kind: 'letter', id: l.id }); TREES.forEach((_, i) => { try_({ kind: 'shake', i }); try_({ kind: 'chop', i }); }); ROCKS.forEach((_, i) => { for (let k = 0; k < 8; k++) try_({ kind: 'rock', i }); }); for (let i = 0; i < 8; i++) for (const kind of ['dig', 'shell', 'weed', 'water']) try_({ kind, i }); try_({ kind: 'bottle' });
    for (const c of rules.CRITTERS) { try_({ kind: 'catch', id: c.id }); try_({ kind: 'donate', id: c.id }); } for (const who of Object.keys(rules.FOLK)) { try_({ kind: 'talk', who }); try_({ kind: 'help', who }); try_({ kind: 'gift', who, id: Object.keys(s.pockets)[0] }); } for (const r of s.recipes) try_({ kind: 'craft', id: r }); plan.tasks.forEach(id => try_({ kind: 'task', id })); rules.STAMPS.forEach(x => try_({ kind: 'stamp', id: x.id })); rules.MILE_SHOP.forEach(x => try_({ kind: 'redeem', id: x.id }));
    try_({ kind: 'sell', items: { ...s.pockets } }); try_({ kind: 'build' }); try_({ kind: 'pay', n: s.shells }); assert.ok(s.shells >= 0 && s.miles >= 0 && s.house.owed >= 0 && Object.values(s.pockets).every(n => n > 0 && Number.isInteger(n)));
  }
  assert.equal(s.house.size, 2); assert.ok(pieces > 20); assert.ok(JSON.stringify(s).length < 9000, 'the saved state stays small: ' + JSON.stringify(s).length);
});
test('the best rock gives eight times and the others five', () => {
  const plan = rules.today('test', rules.clock(noon).day); for (const i of [plan.moneyRock, (plan.moneyRock + 1) % ROCKS.length]) { let s = start(), n = 0; const most = i === plan.moneyRock ? 8 : 5; for (; n < most; n++) s = go(s, { kind: 'rock', i }).state; no(s, { kind: 'rock', i }, 'bare'); }
});
test('each hive that falls has a bee to catch', () => {
  const may = at('2027-05-05', 12), plan = rules.today('test', rules.clock(may).day); let s = start(); no(s, { kind: 'catch', id: 'bug-bee' }, 'gone', may);
  for (const i of plan.beeTrees) { let fell = false; for (let k = 0; k < 2 && !fell; k++) { const r = go(s, { kind: 'shake', i }, may); s = r.state; fell = r.say.bees === i; } assert.ok(fell); s = go(s, { kind: 'catch', id: 'bug-bee' }, may).state; no(s, { kind: 'catch', id: 'bug-bee' }, 'gone', may); }
});
test('a weed is a small present, and earns no furniture', () => {
  const r = go(start({ pockets: { 'thing-weed': 1 } }), { kind: 'gift', who: 'bear-explorer', id: 'thing-weed' }); assert.ok(r.say.plain); assert.equal(r.furniture.length + r.got.length, 0); assert.equal(r.state.folk['bear-explorer'].p, 1);
});
test('a friend who has no recipe left sends furniture of their own style', () => {
  const all = rules.RECIPES.map(x => x.id), s = start({ recipes: all, folk: { 'bear-explorer': { p: 19 } } }), r = go(s, { kind: 'talk', who: 'bear-explorer' }), letter = r.state.letters.at(-1); assert.equal(r.say.closer, 'bear-explorer'); assert.ok(letter.piece); const open = go(r.state, { kind: 'letter', id: letter.id }); assert.equal(open.furniture.length, 1); assert.equal(indexes.furniture.get(open.furniture[0]).roomId, rules.FOLK['bear-explorer'].theme);
});
test('a finished task that nobody collected is paid the next morning, and unread letters are kept', () => {
  const s = rules.wake(start(), noon), t = rules.TASKS.find(x => x.id === rules.today(s.seed, s.day).tasks[0]), later = rules.wake({ ...s, count: { [t.id]: t.goal } }, noon + 864e5); assert.equal(later.miles, t.miles);
  const many = start({ letters: Array.from({ length: 20 }, (_, i) => ({ id: 'x' + i, from: 'cat-grocer', read: false, shells: 1 })) }); assert.equal(go(many, { kind: 'letter', id: 'x3' }).state.letters.length, 20);
});
test('a letter to a resident is answered next morning, one a day', () => {
  no(start(), { kind: 'write', who: 'fox-painter', size: 20 }, 'early'); let s = start({ folk: { 'fox-painter': { p: 3 } }, pockets: { 'shell-conch': 1 } }); no(s, { kind: 'write', who: 'fox-painter', size: 2 }, 'unknown'); no(s, { kind: 'write', who: 'fox-painter', size: 20, id: 'fish-koi' }, 'short');
  s = go(s, { kind: 'write', who: 'fox-painter', size: 20, id: 'shell-conch' }).state; assert.deepEqual(s.pockets, {}); no(s, { kind: 'write', who: 'fox-painter', size: 20 }, 'done'); const next = rules.wake(s, noon + 864e5), reply = next.letters.find(l => l.id.startsWith('r')); assert.equal(reply.from, 'fox-painter'); assert.ok(Object.keys(reply.items).length); assert.equal(next.replies, undefined); assert.equal(rules.wake(next, noon + 2 * 864e5).letters.filter(l => l.id.startsWith('r')).length, 1);
});
test('every letter has words of its own', async () => {
  const talk = (await import('node:fs')).readFileSync(new URL('../src/life/talk.ts', import.meta.url), 'utf8'), list = new Function('return ' + talk.slice(talk.indexOf('export const LETTERS: Two[] = ') + 'export const LETTERS: Two[] = '.length, talk.indexOf('export const WELCOME')).trim().replace(/;$/, ''))();
  for (const i of [0, 1, 2, 3, 4, 5, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]) assert.ok(list[i]?.[0] && list[i][1], 'letter ' + i); assert.equal(list.length, 22); for (const i of [12, 13, 14, 15]) assert.match(list[i][0], /傢俱/); for (const i of [8, 9, 10, 11]) assert.match(list[i][0], /配方|手工/);
});
test('the first room obeys the room rules and earns a first star or more', () => {
  const list = createRequire(import.meta.url)('../repositories/pet.repo.js').starterPlacements(), { placed, stored } = settle(list, ROOM_SIZES[0]); assert.equal(stored.length, 0); for (const p of list) { const q = placed.find(x => x.id === p.id); assert.deepEqual([q.x, q.y, q.layer], [p.x, p.y, p.layer], p.itemId); }
  assert.ok(rules.homeScore(placed, ROOM_SIZES[0], pieceOf, new Map(wares.map(w => [w.id, w]))).stars >= 1);
});
