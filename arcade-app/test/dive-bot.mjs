// Plays 深海尋寶隊 without a screen: used by the rule tests and to weigh the numbers.
// node arcade-app/test/dive-bot.mjs [site] [share of right answers] [seconds per answer] [minutes]
import fs from 'node:fs';
import { Dive, randomFrom } from '../public/games/dive/sim.js';
import { createRequire } from 'node:module';
import { SITES, BOSSES, SHIP_X, SHIPS } from '../public/games/dive/content.js';
export const siteData = site => JSON.parse(fs.readFileSync(new URL(`../public/games/dive/sites/${site}.json`, import.meta.url)));
const S = 40, { programme } = createRequire(import.meta.url)('../server/games/dive.js');
export function ways(bed, room = 44) {
  const w = bed.data.width / S, h = bed.data.height / S, open = new Uint8Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) open[j * w + i] = bed.far((i + .5) * S, (j + .5) * S) > room ? 1 : 0;
  const cell = (x, y) => { let best = 0, d = 1e9; const cx = Math.floor(x / S), cy = Math.floor(y / S); for (let j = Math.max(0, cy - 4); j <= Math.min(h - 1, cy + 4); j++) for (let i = Math.max(0, cx - 4); i <= Math.min(w - 1, cx + 4); i++) if (open[j * w + i]) { const e = (i - cx) ** 2 + (j - cy) ** 2; if (e < d) { d = e; best = j * w + i; } } return best; };
  return { to(tx, ty) { const goal = cell(tx, ty), far = new Float32Array(w * h).fill(1e9), queue = [goal]; far[goal] = 0; for (let q = 0; q < queue.length; q++) { const i = queue[q], x = i % w; for (const j of [x && i - 1, x < w - 1 && i + 1, i - w, i + w]) if (j > 0 && j < w * h && open[j] && far[j] > far[i] + 1) { far[j] = far[i] + 1; queue.push(j); } }
    return { len: (x, y) => far[cell(x, y)] * S, dir(x, y) { const i = cell(x, y); if (i === goal) return [tx - x, ty - y]; let best = i; for (const j of [i - 1, i + 1, i - w, i + w, i - w - 1, i - w + 1, i + w - 1, i + w + 1]) if (far[j] < far[best]) best = j; let k = best; for (let n = 0; n < 5; n++) { let next = k; for (const j of [k - 1, k + 1, k - w, k + w]) if (far[j] < far[next]) next = j; if (!bed.clear(x, y, (next % w + .5) * S, (Math.floor(next / w) + .5) * S, 40)) break; k = next; } return [(k % w + .5) * S - x, (Math.floor(k / w) + .5) * S - y]; } }; } };
}
export function play({ site = 'reef', right = .75, think = 8, minutes = 10, seed = 5, depth = null, fight = true, log = null, tanks = 1, greedy = false, attack = 0 }) {
  const sim = new Dive({ site, data: siteData(site), seed, seconds: minutes * 60, team: seed % 2 }), r = randomFrom(seed + 9), map = ways(sim.bed), DT = 1 / 30; let clock = 0, goal = null, path = null, asked = 0, ok = 0, retarget = 0, home = null, homeWays = null, streak = 0, rush = 0, wet = 0, battle = null; const fights = [], misses = []; const seen = {}, trips = [], homes = [], pieces = [], cards = {}, plan = programme({ startedAt: 0, endsAt: minutes * 60000 }, r); let steer = 0, gold = 0, taken = 0, shots = 0, nextShot = 60;
  const ask = why => { asked++; clock += think; const again = misses.length && asked >= misses[0] ? !!misses.shift() : false, correct = r() < (again && right > .25 ? Math.min(.92, right + .3) : right); if (!correct) misses.push(asked + 5); if (correct) ok++; streak = correct ? 0 : streak + 1; let pause = 0; if (streak === 3) { pause = 5; streak = 0; } if (!correct && think < 4) { rush = Math.min(4, rush + 1); pause = Math.max(pause, rush * 3); } else rush = Math.max(0, rush - 1); clock += Math.max(0, pause - .9); if (battle) battle.answers += correct ? 1 : 0; sim.answered({ correct, mended: correct && again }, why); };
  let was = 0, inWater = false; while (clock < minutes * 60) {
    if (inWater) wet += clock - was; was = clock; inWater = sim.phase !== 'ship'; clock += DT; const left = minutes * 60 - clock;
    if (sim.phase === 'ship') { clock += 1.5; for (;;) { const names = ['tank', 'hold', 'engine', 'claw', 'hull', 'lamp'], name = names.sort((a, b) => (sim.up[a] - sim.up[b]) || 0)[0]; if (!sim.upgrade(name)) break; clock += 1.5; } if (left < 40) break; while (sim.prep < tanks && !sim.scrape && clock < minutes * 60) ask('prep'); if (!sim.launch()) break; goal = null; continue; }
    sim.stage = Math.min(2, Math.floor(clock / (minutes * 60) * 3)); if (sim.offer) { clock += 2.5; const id = sim.offer[Math.floor(r() * 3)]; cards[id] = (cards[id] || 0) + 1; sim.pick(id); }
    if (attack && clock > nextShot && sim.phase === 'dive' && sim.boss.state !== 'awake' && sim.cargo.length) { nextShot = clock + attack; shots++; sim.incoming({ id: shots, weapon: ['harpoon', 'harpoon', 'missile', 'ink', 'net'][Math.floor(r() * 5)], name: 'x', key: 'x', x: sim.x + 500, y: sim.y }); }
    if (plan.length && clock * 1000 >= plan[0].at) sim.begin(plan.shift().kind);
    if (sim.phase === 'dive') {
      homeWays ??= SHIPS.map(x => map.to(x, 70)); home = homeWays[SHIPS.indexOf(sim.home)]; const level = Object.values(sim.up).reduce((a, b) => a + b, 0), deep = depth ?? (level < 3 ? 0 : level < 10 ? 1 : 2);
      const back = home.len(sim.x, sim.y) / (sim.stat('engine') * .62) * 1.25, share = sim.nextRefill;
      if (sim.air < Math.max(9, sim.airMax * .35) && (share > .25 || sim.air < 9)) ask('air');
      if (sim.nearBoss && fight && left > 80) sim.challenge(); const chest = sim.nearChest; if (chest && sim.boss.state !== 'awake') { sim.lock = chest; ask('chest'); }
      const go = sim.used >= sim.stat('hold') || !greedy && share <= .3 && sim.air < back * 1.3 + 4 || left < back * (greedy ? .8 : 1) + 14 || (sim.hearts <= 1 && sim.cargo.length > 2);
      if (go && sim.energy >= 3 && sim.boss.state !== 'awake' && (sim.air < back * .8 || sim.hearts <= 1 && sim.y > 900)) sim.use('balloon');
      else {
        retarget -= DT; if (go) path = home; else if (!goal || goal.gone() || retarget < 0) {
          retarget = 9; const fightNow = fight && deep === 2 && sim.boss.state !== 'down' && level > 11;
          if (fightNow && sim.y > 3300) { goal = { x: SHIP_X, y: 4250, gone: () => sim.boss.state === 'down' }; }
          else { const list = [...sim.spots.filter(s => s.kind && s.layer === deep).map(s => ({ x: s.x, y: s.y - 45, gone: () => !s.kind })), ...sim.chests.filter(c => c.state === 'shut' && c.layer === deep).map(c => ({ x: c.x, y: c.y - 60, gone: () => c.state !== 'shut' }))]; const from = map.to(sim.x, sim.y); goal = list.sort((a, b) => from.len(a.x, a.y) - from.len(b.x, b.y))[0]; }
          path = map.to(goal.x, goal.y);
        }
      }
      if (sim.phase !== 'dive') continue; let [dx, dy] = path.dir(sim.x, sim.y); const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      for (const c of sim.life) if (!c.goneUntil && c.kind !== 'turtle') { const d = Math.hypot(sim.x - c.x, sim.y - c.y); if (d < 170) { dx += (sim.x - c.x) / d * (190 - d) / 90; dy += (sim.y - c.y) / d * (190 - d) / 90; } if (d < 330 && sim.energy > 2 && ['shark', 'barracuda', 'squid'].includes(c.kind) && c.state !== 'idle' && !sim.torpedoes.length) sim.use('torpedo'); }
      if (sim.boss.state === 'awake') { dx = Math.sin(clock * 1.1) + (sim.boss.x - sim.x) / 420; dy = (4260 - sim.y) / 90; for (const s of sim.shots) { const d = Math.hypot(sim.x - s.x, sim.y - s.y); if (d < 130) { dx += (sim.x - s.x) / d * 1.5; dy += (sim.y - s.y) / d * 1.5; } } for (const s of sim.lines) if (Math.abs(sim.x - s.x2) < 100) dx += sim.x < s.x2 ? -2 : 2; if (sim.energy && !sim.reload) sim.use('torpedo'); if (sim.cannon) ask('air'); }
      const g = !go && sim.boss.state !== 'awake' && sim.golds.filter(o => Math.hypot(o.x - sim.x, o.y - sim.y) < 420 && sim.bed.clear(sim.x, sim.y, o.x, o.y, 30)).sort((a, b) => Math.hypot(a.x - sim.x, a.y - sim.y) - Math.hypot(b.x - sim.x, b.y - sim.y))[0]; if (g) { const d = Math.hypot(g.x - sim.x, g.y - sim.y) || 1; dx = (g.x - sim.x) / d; dy = (g.y - sim.y) / d; }
      for (const o of sim.lines) if (o.lava && !o.live && Math.abs(sim.x - o.x1) < 75) dx += sim.x < o.x1 ? -1.6 : 1.6;
      if (!sim.dashWait && sim.shotsIn.some(s => Math.hypot(s.x - sim.x, s.y - sim.y) < 130) && r() < DT * 6) sim.rush(dx, dy);
      if (!sim.dashWait && (r() < DT / 3 || sim.life.some(c => !c.goneUntil && c.kind !== 'turtle' && c.kind !== 'mine' && Math.hypot(c.x - sim.x, c.y - sim.y) < 110))) sim.rush(dx, dy);
      steer += DT; sim.step(DT, { x: dx, y: dy });
    } else sim.step(DT, { x: 0, y: 0 });
    for (const e of sim.drain()) { if (e.type === 'gold' || e.type === 'team') gold += e.plus; if (e.type === 'shotEnd') { seen['shot:' + e.how] = (seen['shot:' + e.how] || 0) + 1; taken += e.items.reduce((a, i) => a + i.value, 0); } seen[e.type] = (seen[e.type] || 0) + 1; if (e.type === 'bossWake') battle = { from: clock, fresh: sim.boss.hp === sim.boss.max, moves: new Set(), hurt: 0, answers: 0, at: sim.t }; if (battle) { if (sim.boss.move) battle.moves.add(sim.boss.move.kind + (sim.boss.move.angry ? '!' : '')); if (e.type === 'hurt') battle.hurt++; if (['bossDown', 'bossRest', 'lift'].includes(e.type)) { fights.push({ end: e.type, fresh: battle.fresh, left: Math.max(0, sim.boss.hp), seconds: Math.round(clock - battle.from), play: Math.round(sim.t - battle.at), answers: battle.answers, hurt: battle.hurt, moves: [...battle.moves] }); battle = null; } } if (e.type === 'dock') { trips.push(`${Math.round(clock)}s ${e.how} ${e.total}`); homes.push(e.how); } if (e.type === 'relic') pieces.push([clock, e.id]); if (e.type === 'hurt') seen['hurt:' + e.why] = (seen['hurt:' + e.why] || 0) + 1; log?.(clock, e, sim); }
    if (!Number.isFinite(sim.x + sim.y + sim.air + sim.score)) throw new Error('numbers went wrong');
  }
  return { site, score: sim.score, asked, ok, up: sim.up, dives: sim.dives, deepest: sim.deepest, relics: Object.keys(sim.found).length, bosses: sim.bosses, missions: sim.missions, water: Math.round(wet / clock * 100) / 100, steer: Math.round(steer / clock * 100) / 100, fights, trips, homes, pieces, cards, gold, taken, shots, seen, sim };
}
if (process.argv[1]?.endsWith('dive-bot.mjs')) { const [site = 'reef', right = .75, think = 8, minutes = 10] = process.argv.slice(2), { sim, ...rest } = play({ site, right: +right, think: +think, minutes: +minutes }); console.log(JSON.stringify(rest)); }
