// One set of rules for both sides: the game applies an action at once, the server applies the same action again and its answer stands.
import { BEACH, BEDS, DIGS, ROCKS, TREES, WEEDS } from './coast-spots.mjs';
import { CRITTERS, FOLK, FOSSILS, FRUITS, LOANS, MILE_SHOP, RECIPES, SHELLS, STAMPS, TASKS, critterOf, recipeOf, thingOf } from './life-data.mjs';
export * from './life-data.mjs';

const hash = text => { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return h >>> 0; };
/** A repeatable stream of chance for one thing on one day. */
export const chance = key => { let a = hash(key); return () => { a |= 0; a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const pick = (r, list) => list[Math.floor(r() * list.length)], shuffled = (r, list) => list.map(v => [r(), v]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
/** Hong Kong time, wherever the server or the tablet happens to be; the town's day begins at five in the morning. */
export const clock = now => { const d = new Date(now + 8 * 3600e3), i = new Date(now + 3 * 3600e3); return { hour: d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600, month: d.getUTCMonth() + 1, date: d.getUTCDate(), day: i.toISOString().slice(0, 10), week: i.getUTCDay() }; };
export const season = (month, date) => { const n = month * 100 + date; return n >= 1211 || n <= 224 ? 'snow' : n <= 331 ? 'spring' : n <= 410 ? 'blossom' : n <= 531 ? 'spring' : n <= 831 ? 'summer' : n <= 1031 ? 'autumn' : n <= 1125 ? 'maple' : 'winter'; };
export const weather = day => { const r = chance('weather' + day)(); return r < .55 ? 'clear' : r < .78 ? 'cloud' : 'wet'; };
const inHours = ([a, b], h) => a < b ? h >= a && h < b : h >= a || h < b;
export const about = (kind, month, hour, where) => CRITTERS.filter(c => c.kind === kind && c.months.includes(month) && inHours(c.hours, hour) && (!where || c.where === where));
const WEIGHT = [0, 100, 45, 18, 7, 3];
export const chooseCritter = (list, random) => { let total = list.reduce((s, c) => s + WEIGHT[c.rare], 0), at = random() * total; return list.find(c => (at -= WEIGHT[c.rare]) <= 0) ?? list[0]; };

/** What the town has set out for one pupil today. */
export function today(seed, day) {
  const r = chance(seed + day), digs = apart(r, DIGS, 8, 26), weeds = apart(r, WEEDS, 14, 9), beach = apart(r, BEACH, 15, 7).map(([x, z]) => [x, z]), shells = beach.slice(1), bottle = beach[0], leafy = shuffled(r, TREES.map((t, i) => [t, i]).filter(([t]) => t[0] === 't' || t[0] === 'p').map(([, i]) => i));
  return { digs: digs.map((p, i) => ({ at: p, what: i < 6 ? pick(r, FOSSILS) : 'glow' })), weeds, shells: shells.map(at => ({ at, what: pick(r, ['shell-spiral', 'shell-spiral', 'shell-star', 'shell-star', 'shell-scallop', 'shell-conch', 'shell-coral']) })), bottle, leafTree: leafy[0], beeTrees: [leafy[1], leafy[2]], moneyRock: Math.floor(r() * ROCKS.length),
    tasks: shuffled(r, TASKS).slice(0, 5).map(t => t.id), stall: Math.floor(r() * 1e9), asks: Object.fromEntries(shuffled(r, Object.keys(FOLK)).slice(0, 6).map(who => [who, askOf(r, day)])), ready: shuffled(r, Object.keys(FOLK)).slice(0, 5), wishes: weather(day) === 'clear' };
}
/** Some of the places, chosen by chance, none too near another while there is room. */
function apart(r, list, n, gap) { const out = [], rest = shuffled(r, list); for (const p of rest) if (out.length < n && out.every(q => Math.hypot(p[0] - q[0], p[1] - q[1]) > gap)) out.push(p); for (const p of rest) if (out.length < n && !out.includes(p)) out.push(p); return out; }
function askOf(r, day) { const month = +day.slice(5, 7), options = ['fruit', 'shell', 'fish', 'bug', 'thing-weed', 'thing-wood', 'thing-petals'], kind = pick(r, options); if (kind === 'fish' || kind === 'bug') return { group: kind, n: 1 }; void month; return kind === 'fruit' || kind === 'shell' ? { group: kind, n: kind === 'fruit' ? 3 : 2 } : { id: kind, n: kind === 'thing-weed' ? 3 : 2 }; }
export const fits = (ask, id) => ask.id ? ask.id === id : thingOf.get(id)?.group === ask.group || critterOf.get(id)?.kind === ask.group;
/** For each pupil the town's trees bear one kind of fruit; friends may send another. */
export const homeFruit = seed => FRUITS[hash('fruit' + seed) % FRUITS.length];
export const balloonSlot = now => Math.floor(now / (20 * 60e3));

export const fresh = (now, name = '') => ({ v: 1, seq: 0, seed: '', homeName: name, since: now, day: '', done: {}, count: {}, claimed: [], total: {}, stamps: {}, pockets: {}, room: 30, shells: 500, miles: 0, book: {}, folk: {}, recipes: RECIPES.filter(x => x.from === 'start').map(x => x.id), house: { size: 0, owed: 0, paid: 0 }, bought: [], stallDay: [], letters: [{ id: 'welcome', from: 'cat-grocer', read: false, shells: 1000, items: { 'thing-wood': 6, 'thing-twig': 5 } }], last: 0, taught: false, styles: {} });
/** Begin a new day if one has begun. */
export function wake(state, now) {
  const { day } = clock(now); if (state.day >= day) return state; const s = structuredClone(state), first = !s.day;
  // Tasks that were finished yesterday are paid even if nobody collected them.
  if (!first) for (const id of today(s.seed, s.day).tasks) { const t = TASKS.find(x => x.id === id); if ((s.count[id] ?? 0) >= t.goal && !s.claimed.includes(id)) s.miles += t.miles; }
  for (const { who, gift } of s.replies ?? []) { const r = chance(s.seed + day + 'reply' + who); s.letters.push({ id: 'r' + day + who, from: who, read: false, text: (gift ? 19 : 16) + Math.floor(r() * 3), items: { [pick(r, gift ? ['thing-iron', 'thing-clay', 'shell-conch', 'thing-petals'] : [...FRUITS, 'thing-twig', 'thing-petals'])]: gift ? 3 : 2 } }); }
  delete s.replies; s.day = day; s.done = {}; s.count = {}; s.claimed = []; s.stallDay = []; s.total.days = (s.total.days ?? 0) + 1;
  if (!first) { const r = chance(s.seed + day + 'post'), friends = Object.entries(s.folk).filter(([, f]) => f.p >= 20).map(([id]) => id); if (friends.length && s.letters.filter(l => !l.read).length < 12 && r() < .75) { const from = pick(r, friends), gift = r() < .25 ? lesson(s) : { items: { [pick(r, [...FRUITS, 'thing-iron', 'thing-petals', 'thing-clay'])]: 3 } }; s.letters.push({ id: 'l' + day, from, read: false, text: Math.floor(r() * 6), ...gift }); } }
  return s;
}
/** What a friend can still teach by post, counting letters not yet opened; after that they send furniture of their own style. */
const lesson = s => RECIPES.filter(x => x.from === 'friend' && !s.recipes.includes(x.id)).length > s.letters.filter(l => !l.read && l.recipe).length ? { recipe: 'friend' } : { piece: true };
export const rockHits = (plan, i) => plan.moneyRock === i ? 8 : 5;
const hives = s => Object.keys(s.done).filter(k => k.startsWith('bee')).length;
export const used = s => Object.keys(s.pockets).length, holds = (s, id) => s.pockets[id] ?? 0;
class No extends Error { constructor(why) { super(why); this.why = why; } }
const need = (ok, why) => { if (!ok) throw new No(why); };
/** The room of any piece of furniture in the stall is decided by the server's list of pieces, passed in as ctx.wares. */
export function stallOf(state, day, wares) { const r = chance('stall' + today(state.seed, day).stall); return shuffled(r, wares.filter(w => w.price > 0)).slice(0, 4).map((w, i) => ({ id: w.id, price: Math.round(w.price * (i === 3 ? 7 : 10) / 10) * 10 })); }
export const friendLevel = p => p >= 160 ? 5 : p >= 100 ? 4 : p >= 55 ? 3 : p >= 20 ? 2 : 1;

/**
 * Apply one action. Returns { state, got, furniture, say }; `got` is what to show, `furniture` what goes into the pupil's own cupboard.
 * ctx: { now, wares, score } ; throws No with a short reason when it cannot be done.
 */
export function act(before, action, ctx) {
  const s = structuredClone(wake(before, ctx.now)), { hour, month, date, day } = clock(ctx.now), plan = today(s.seed, day), got = [], furniture = [], say = {}; const once = (key, why = 'done') => { need(!s.done[key], why); s.done[key] = 1; }, tally = (id, n = 1) => { s.count[id] = (s.count[id] ?? 0) + n; s.total[id] = (s.total[id] ?? 0) + n; };
  const give = (id, n = 1) => { need(thingOf.has(id), 'unknown'); need(s.pockets[id] || used(s) < s.room, 'full'); s.pockets[id] = Math.min(999, holds(s, id) + n); got.push({ id, n }); }, take = (id, n = 1) => { need(holds(s, id) >= n, 'short'); s.pockets[id] -= n; if (!s.pockets[id]) delete s.pockets[id]; }, money = n => { s.shells += n; got.push({ id: 'shells', n }); }, piece = id => { furniture.push(id); got.push({ id, n: 1, furniture: true }); }, miles = n => { s.miles += n; got.push({ id: 'miles', n }); };
  const learn = from => { const options = RECIPES.filter(x => x.from === from && !s.recipes.includes(x.id)); if (!options.length) return false; const id = options[Math.floor(chance(s.seed + day + from + s.recipes.length)() * options.length)].id; s.recipes.push(id); got.push({ id, n: 1, recipe: true }); return true; };
  const friend = who => { need(FOLK[who], 'unknown'); return s.folk[who] ??= { p: 0 }; }, warm = (who, n) => { const f = friend(who), was = friendLevel(f.p); f.p += n; if (friendLevel(f.p) > was) { say.closer = who; const lv = friendLevel(f.p), gift = lesson(s); s.letters.push({ id: 'f' + who + lv, from: who, read: false, text: (gift.recipe ? 6 : 10) + lv, ...gift }); } }, index = (i, list) => { need(Number.isInteger(i) && i >= 0 && i < list.length, 'unknown'); return list[i]; }, note = id => { const b = s.book[id] ??= { n: 0, at: day }; if (!b.n) say.first = id; b.n++; s.total.kinds = Object.keys(s.book).length; };
  const kinds = {
    begin() { need(!s.taught, 'done'); s.taught = true; },
    shake() { const t = index(action.i, TREES), key = 't' + action.i, n = s.done[key] ?? 0; need(n < (t[0] === 'f' || t[0] === 'c' ? 1 : 4), 'bare'); s.done[key] = n + 1; const r = chance(s.seed + day + key + n); if (t[0] === 'f') { if (!n) { give(homeFruit(s.seed), 3); tally('fruit', 3); } return; } if (t[0] === 'c') { if (!n) give(pick(r, ['shell-scallop', 'thing-twig']), 1); return; }
      if (!n && plan.leafTree === action.i && ctx.wares?.length) { piece(pick(r, ctx.wares.filter(w => w.price > 0 && w.price <= 300)).id); return; } if (n < 2 && plan.beeTrees.includes(action.i) && !s.done['bee' + action.i]) { s.done['bee' + action.i] = 1; say.bees = action.i; return; } const luck = r(); if (luck < .5) give('thing-twig', 1 + (r() < .4 ? 1 : 0)); else if (luck < .62) money(100); else if (luck < .75 && (month >= 9 && month <= 12)) give('thing-acorn'); },
    chop() { const t = index(action.i, TREES), key = 'w' + action.i, n = s.done[key] ?? 0; need(t[0] !== 'c', 'soft'); need(n < 3, 'bare'); s.done[key] = n + 1; give('thing-wood'); tally('wood'); },
    rock() { index(action.i, ROCKS); const key = 'r' + action.i, n = s.done[key] ?? 0; need(n < rockHits(plan, action.i), 'bare'); s.done[key] = n + 1; tally('rock'); const r = chance(s.seed + day + key + n); if (plan.moneyRock === action.i) { money([100, 100, 200, 300, 400, 500, 800, 1200][n]); return; } const luck = r(); give(luck < .5 ? 'thing-stone' : luck < .74 ? 'thing-clay' : luck < .975 ? 'thing-iron' : 'thing-gold'); },
    dig() { const d = index(action.i, plan.digs); once('d' + action.i); if (d.what === 'glow') { money(1000); return; } give(d.what); tally('fossil'); note(d.what); },
    shell() { const x = index(action.i, plan.shells); once('s' + action.i); give(x.what); tally('shell'); },
    bottle() { need(plan.bottle, 'unknown'); once('bottle'); if (learn('bottle') || learn('friend')) return; const list = (ctx.wares ?? []).filter(w => w.price > 0 && w.price <= 400); if (list.length) piece(pick(chance(s.seed + day + 'bottle'), list).id); else money(800); },
    weed() { index(action.i, plan.weeds); once('g' + action.i); give('thing-weed', 2); tally('weed'); },
    water() { index(action.i, BEDS); once('b' + action.i); tally('water'); if (chance(s.seed + day + 'b' + action.i)() < .6) give('thing-petals'); },
    catch() { const c = critterOf.get(action.id); need(c, 'unknown'); const soon = ctx.now + 12e4, was = clock(ctx.now - 12e4), will = clock(soon); need([was, will, { hour, month }].some(t => c.months.includes(t.month) && inHours(c.hours, t.hour)), 'gone'); need((s.count.fish ?? 0) + (s.count.bug ?? 0) < 90, 'tired'); if (c.id === 'bug-bee') { need(hives(s) > (s.done.stung ?? 0), 'gone'); s.done.stung = (s.done.stung ?? 0) + 1; } give(c.id); tally(c.kind); note(c.id); },
    junk() { need((s.done.junk = (s.done.junk ?? 0) + 1) < 12, 'tired'); give('fish-boot'); },
    stung() { s.done.stung = Math.min(hives(s), (s.done.stung ?? 0) + 1); },
    balloon() { const slot = balloonSlot(ctx.now); need(action.i === slot || action.i === slot - 1, 'gone'); once('a' + action.i); need((s.count.balloon ?? 0) < 8, 'tired'); tally('balloon'); const r = chance(s.seed + 'air' + action.i), luck = r(); if (luck < .3 && ctx.wares?.length) piece(pick(r, ctx.wares.filter(w => w.price > 0)).id); else if (luck < .42 && learn('balloon')) return; else if (luck < .7) money(pick(r, [1000, 2000, 3000])); else give(pick(r, ['thing-iron', 'thing-clay', 'thing-wood', 'thing-stone']), 5); },
    wish() { need(plan.wishes && (hour >= 19 || hour < 4), 'gone'); need((s.done.wish = (s.done.wish ?? 0) + 1) <= 10, 'tired'); tally('wish'); miles(20); },
    snowman() { once('snowman'); const best = Math.max(0, Math.min(3, Math.floor(+action.score || 0))); give('thing-snow', 2 + best * 2); if (best >= 2) learn('snowman'); },
    flake() { need((s.done.flake = (s.done.flake ?? 0) + 1) <= 8, 'tired'); give('thing-snow'); },
    talk() { const f = friend(action.who); if (f.day !== day) { f.day = day; warm(action.who, 3); tally('talk'); if (plan.ready.includes(action.who) && !s.done.taught) { const r = chance(s.seed + day + 'teach')(); if (r < .5 && learn('friend')) s.done.taught = 1; } } },
    gift() { const f = friend(action.who); need(f.gift !== day, 'done'); const t = thingOf.get(action.id); need(t, 'unknown'); take(action.id); f.gift = day; const loved = fits({ group: FOLK[action.who].likes }, action.id); const plain = !loved && t.price < 50; warm(action.who, action.id === 'fish-boot' ? 0 : plain ? 1 : loved ? 8 : t.price >= 300 ? 5 : 3); tally('gift'); say.loved = loved; say.plain = plain; if (plain) return; const r = chance(s.seed + day + 'thanks' + action.who); if (ctx.wares?.length && r() < (loved ? .45 : friendLevel(f.p) >= 3 ? .25 : 0)) piece(pick(r, ctx.wares.filter(w => w.price > 0 && w.price <= (loved ? 480 : 300))).id); else money(200 + Math.round(t.price * .8)); },
    /** A letter to a resident. The words stay on the pupil's own device; what counts is that one was written, and whether something was put in with it. The answer comes next morning. */
    write() { const f = friend(action.who); need(f.p >= 3, 'early'); need(f.wrote !== day, 'done'); need(Number.isInteger(action.size) && action.size >= 4 && action.size <= 200, 'unknown'); let n = 4; if (action.id) { const t = thingOf.get(action.id); need(t && t.id !== 'fish-boot', 'unknown'); take(t.id); n = fits({ group: FOLK[action.who].likes }, t.id) ? 9 : t.price >= 50 ? 6 : 5; } f.wrote = day; warm(action.who, n); tally('write'); (s.replies ??= []).push({ who: action.who, gift: Boolean(action.id) }); },
    help() { const ask = plan.asks[action.who]; need(ask, 'unknown'); need(!s.done['h' + action.who], 'done'); let left = ask.n; for (const id of (ask.id ? [ask.id] : Object.keys(s.pockets).filter(id => fits(ask, id)).sort((a, b) => thingOf.get(a).price - thingOf.get(b).price))) { const n = Math.min(left, holds(s, id)); if (n) take(id, n); left -= n; if (!left) break; } need(!left, 'short'); s.done['h' + action.who] = 1; warm(action.who, 8); tally('help'); const r = chance(s.seed + day + 'fee' + action.who); money(800 + Math.floor(r() * 5) * 100); if (r() < .35) learn('friend'); },
    donate() { const t = thingOf.get(action.id); need(t && (critterOf.has(t.id) || t.group === 'fossil'), 'unknown'); const b = s.book[t.id]; need(b, 'unknown'); need(!b.given, 'done'); take(t.id); b.given = day; tally('given'); miles(60); if (s.total.given === 5 || s.total.given === 20 || s.total.given === 40) money(s.total.given * 200); },
    sell() { const list = Object.entries(action.items ?? {}); need(list.length && list.length <= 60, 'unknown'); let sum = 0, n = 0; for (const [id, count] of list) { need(Number.isInteger(count) && count > 0 && thingOf.has(id), 'unknown'); take(id, count); sum += thingOf.get(id).price * count; n += count; } if (action.box) sum = Math.floor(sum * .8); money(sum); tally('sell', n); s.total.earned = (s.total.earned ?? 0) + sum; },
    buy() { const item = stallOf(s, day, ctx.wares ?? [])[action.i]; need(item, 'unknown'); need(!s.stallDay.includes(action.i), 'done'); need(s.shells >= item.price, 'poor'); s.shells -= item.price; s.stallDay.push(action.i); piece(item.id); },
    craft() { const recipe = recipeOf.get(action.id); need(recipe && s.recipes.includes(recipe.id), 'unknown'); for (const [id, n] of Object.entries(recipe.needs)) take(id, n); piece(recipe.id); tally('craft'); },
    task() { const t = TASKS.find(x => x.id === action.id); need(t && plan.tasks.includes(t.id), 'unknown'); need((s.count[t.id] ?? 0) >= t.goal, 'short'); need(!s.claimed.includes(t.id), 'done'); s.claimed.push(t.id); miles(t.miles * (s.claimed.length === 1 ? 2 : 1)); if (s.claimed.length === 5) money(2000); },
    stamp() { const t = STAMPS.find(x => x.id === action.id), have = s.stamps[action.id] ?? 0; need(t && have < t.steps.length, 'done'); need((s.total[t.id] ?? 0) >= t.steps[have], 'short'); s.stamps[t.id] = have + 1; miles(300 * (have + 1)); },
    redeem() { const x = MILE_SHOP.find(m => m.id === action.id); need(x, 'unknown'); need(!x.once || !s.bought.includes(x.id), 'done'); need(s.miles >= x.cost, 'poor'); need(!x.after || s.bought.includes(x.after), 'early'); s.miles -= x.cost; if (x.once) s.bought.push(x.id); if (x.id.startsWith('pockets')) s.room += 10; else if (x.id === 'gold') give('thing-gold'); else if (x.id === 'piece') { const list = (ctx.wares ?? []).filter(w => w.price > 0); need(list.length, 'unknown'); s.total.boxes = (s.total.boxes ?? 0) + 1; piece(pick(chance(s.seed + 'box' + s.total.boxes), list).id); } else if (x.id === 'shells') money(3000); else { const id = x.id.slice(7); s.recipes.push(id); got.push({ id, n: 1, recipe: true }); } },
    build() { const next = LOANS.find(l => l.size === s.house.size + 1); need(next && !s.house.owed, 'done'); s.house = { size: next.size, owed: next.price, paid: 0 }; say.built = next.size; },
    pay() { const n = Math.min(Math.floor(+action.n || 0), s.shells, s.house.owed); need(n > 0, 'poor'); s.shells -= n; s.house.owed -= n; s.house.paid += n; if (!s.house.owed) { say.free = true; miles(500); } },
    letter() { const l = s.letters.find(x => x.id === action.id); need(l && !l.read, 'done'); if (l.shells) money(l.shells); for (const [id, n] of Object.entries(l.items ?? {})) give(id, n); if (l.piece || l.recipe && !learn(l.recipe)) { const own = (ctx.wares ?? []).filter(w => w.price > 0 && w.roomId === FOLK[l.from]?.theme); if (own.length) piece(pick(chance(s.seed + l.id), own).id); else money(500); } l.read = true; s.letters = s.letters.filter(x => !x.read || x === l); },
    home() { const week = Math.floor((ctx.now / 864e5 + 3.2) / 7); need(s.done.home === undefined && s.homeWeek !== week, 'done'); s.homeWeek = week; const score = Math.max(0, Math.floor(ctx.score ?? 0)); s.total.home = Math.max(s.total.home ?? 0, score); s.score = score; miles(Math.min(1000, 100 + Math.floor(score / 40))); },
    eat() { const t = thingOf.get(action.id); need(t?.group === 'fruit', 'unknown'); take(action.id); },
    toss() { take(action.id, Math.max(1, Math.floor(+action.n || 1))); },
    name() { const name = String(action.name ?? '').replace(/[<>&"'\u0000-\u001f]/g, '').trim().slice(0, 10); need(name, 'unknown'); s.homeName = name; },
    style() { const { wall, floor } = action; if (typeof wall === 'string') s.styles.wall = wall.slice(0, 40); if (typeof floor === 'string') s.styles.floor = floor.slice(0, 40); },
  };
  need(Object.hasOwn(kinds, action.kind), 'unknown'); kinds[action.kind](); s.last = ctx.now; return { state: s, got, furniture, say };
}
/** How well furnished the house is: variety, matching sets, useful corners, light, and walls and floor that are used. */
export function homeScore(placements, size, pieceOf, wares) {
  const items = placements.map(p => ({ ...pieceOf(p.itemId), ware: wares.get(p.itemId), p })).filter(x => x.fp), notes = {}; if (!items.length) return { total: 0, stars: 0, notes }; const kinds = new Set(items.map(x => x.p.itemId)), groups = {}; for (const x of items) if (x.ware?.roomId && x.ware.roomId !== 'life') groups[x.ware.roomId] = (groups[x.ware.roomId] ?? new Set()).add(x.p.itemId);
  notes.pieces = kinds.size * 220 + (items.length - kinds.size) * 60; notes.sets = Object.values(groups).reduce((s, g) => s + (g.size >= 4 ? g.size * 180 : 0), 0); const cats = new Set(items.map(x => x.cat)); notes.useful = ['bed', 'seat', 'table', 'storage', 'light', 'plant', 'toy', 'music', 'kitchen', 'bath'].filter(c => cats.has(c)).length * 350; notes.wall = Math.min(5, items.filter(x => x.p.layer === 'wall').length) * 200; notes.rug = Math.min(3, items.filter(x => x.p.layer === 'rug').length) * 300; notes.table = Math.min(8, items.filter(x => x.p.layer === 'surface').length) * 150; const cover = items.filter(x => x.p.layer === 'furniture').reduce((s, x) => s + x.fp[0] * x.fp[1], 0) / (size.w * size.d); notes.space = cover > .55 ? 0 : Math.round(Math.min(1, cover / .22) * 1500);
  const total = Object.values(notes).reduce((a, b) => a + b, 0); return { total, stars: total >= 12000 ? 5 : total >= 8500 ? 4 : total >= 5500 ? 3 : total >= 2800 ? 2 : 1, notes };
}
export const worth = t => t.price;
