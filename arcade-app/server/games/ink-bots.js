'use strict';

// Computer players for 墨彩大作戰. They fill up small teams and stand in for a pupil whose connection dropped.
// They play about as well as a pupil who answers six or seven questions out of ten.
const R = require('./ink-rules');
const { W, H, CELL } = R;
const HABIT = { right: .62, seconds: 10 }, far2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2, mid = c => ({ x: (c % W + .5) * CELL, y: (Math.floor(c / W) + .5) * CELL });
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** Steps from one cell to every other, going round walls with a body's width to spare. */
function reachable(map, from, most = 34) {
  map.wide ??= (() => { const wide = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (const [i, j] of [[0, 0], ...AROUND.slice(0, 4)]) if (x + i < 0 || y + j < 0 || x + i >= W || y + j >= H || map.wall[(y + j) * W + x + i]) wide[y * W + x] = 1; return wide; })();
  const seen = new Int16Array(W * H).fill(-1), came = new Int32Array(W * H).fill(-1), queue = [from]; seen[from] = 0;
  for (let q = 0; q < queue.length; q++) { const c = queue[q], x = c % W, y = Math.floor(c / W), d = seen[c]; if (d >= most) continue; for (const [i, j] of AROUND) { const a = x + i, b = y + j; if (a < 0 || b < 0 || a >= W || b >= H) continue; const n = b * W + a; if (seen[n] >= 0 || map.wide[n] || (i && j && (map.wide[y * W + a] || map.wide[b * W + x]))) continue; seen[n] = d + 1; came[n] = c; queue.push(n); } }
  return { queue, seen, came };
}
function route({ came }, to) { const way = []; for (let c = to; c >= 0; c = came[c]) way.push(c); return way.reverse(); }
/** The most useful place nearby: plenty of paint to win, not too far away, and near whatever is going on. */
function choose(battle, hero) {
  const from = R.cellAt(hero.x, hero.y), map = reachable(battle.map, from), pull = battle.boss && !battle.boss.air ? battle.boss : battle.zones.length ? battle.zones.slice().sort((a, b) => far2(a, hero) - far2(b, hero))[0] : null; let best = -1, top = -1;
  if (map.queue.length < 6) return null;
  for (let i = 0; i < 18; i++) {
    const c = map.queue[Math.floor(Math.random() * map.queue.length)], d = map.seen[c]; if (d < 3) continue; const x = c % W, y = Math.floor(c / W); let gain = 0; for (let j = -3; j <= 3; j += 2) for (let k = -3; k <= 3; k += 2) { const a = x + k, b = y + j; if (a >= 0 && b >= 0 && a < W && b < H && !battle.map.wall[b * W + a] && battle.grid[b * W + a] !== hero.team) gain++; }
    let worth = (gain + 1) / (d + 9); if (pull) worth *= 1 + 2.2 * Math.max(0, 1 - Math.hypot(x * CELL - pull.x, y * CELL - pull.y) / 1500); if (R.baseAt(battle.map, x * CELL, y * CELL, battle.teams)) worth *= .1; if (worth > top) { top = worth; best = c; }
  }
  return best < 0 ? null : route(map, best);
}

function drive(battle, hero, dt) {
  const { t } = battle, habit = hero.habit || HABIT, mind = hero.mind ??= { way: null, at: 0, think: 0, wiggle: Math.random() * 6, aim: 0, next: 0 };
  if (hero.downUntil) { mind.way = null; if (!hero.bot && hero.downUntil > t + 6) hero.downUntil = t + 6; return; }
  // Out of ink: stop and "answer a question", which goes wrong now and then.
  if (hero.asking) {
    hero.fire = hero.swim = false; mind.asked = (mind.asked || 0) + dt; if (t < mind.think) return;
    if (!hero.bot) { hero.ink = 70; hero.asking = false; return; }
    if (Math.random() < habit.right) { mind.rush = 0; battle.answered(hero, { correct: true, streak: mind.streak = (mind.streak || 0) + 1 }); if (hero.offer.length) battle.take(hero, hero.offer[Math.floor(Math.random() * hero.offer.length)]); }
    else { mind.streak = 0; battle.answered(hero, { correct: false, rushed: habit.quick }); hero.asking = true; mind.rush = habit.quick ? Math.min(4, (mind.rush || 0) + 1) : 0; mind.think = t + Math.max(2, mind.rush * 3) + habit.seconds; }
    return;
  }
  if (hero.ink < 7 && !battle.flood) { hero.asking = true; mind.think = t + habit.seconds * (.8 + Math.random() * .4); return; }
  const gun = battle.gear(hero), reach = gun.reach * CELL; let foe = null, near = 1e9;
  for (const h of battle.heroes.values()) if (h.team !== hero.team && !battle.safe(h) && !(h.swim && far2(h, hero) > 200 ** 2)) { const d = far2(h, hero); if (d < near) { near = d; foe = h; } }
  for (const b of battle.blots) { const d = far2(b, hero); if (d < near) { near = d; foe = b; } } const boss = battle.boss; if (boss && !boss.air && boss.move !== 'enter' && far2(boss, hero) < (reach + R.BOSS.r) ** 2) { foe = boss; near = 0; }
  if (hero.stars >= R.starsFor(hero) && (near < 330 ** 2 || Math.random() < dt * .12)) battle.special(hero, foe ? Math.atan2(foe.y - hero.y, foe.x - hero.x) : hero.a);
  if (!mind.way || mind.at >= mind.way.length || t > mind.next) { mind.way = choose(battle, hero); mind.at = 1; mind.next = t + 4 + Math.random() * 3; }
  let dx = 0, dy = 0; const goal = mind.way && mind.at < mind.way.length ? mid(mind.way[mind.at]) : null; if (goal) { dx = goal.x - hero.x; dy = goal.y - hero.y; const d = Math.hypot(dx, dy); if (d < 26) mind.at++; dx /= d || 1; dy /= d || 1; }
  // Keep away from the monster's marked places.
  for (const w of battle.warns) { const d = Math.sqrt(far2(w, hero)); if (d < w.r + 40 && hero.id % 3) { dx = (hero.x - w.x) / (d || 1); dy = (hero.y - w.y) / (d || 1); } }
  const under = battle.grid[R.cellAt(hero.x, hero.y)], fight = foe && near < (reach * .95 + (foe.r || 0)) ** 2, ahead = (n) => { const x = hero.x + Math.cos(mind.head) * n, y = hero.y + Math.sin(mind.head) * n; return R.blocked(battle.map.wall, x, y) ? hero.team : battle.grid[R.cellAt(x, y)]; };
  mind.head = dx || dy ? Math.atan2(dy, dx) : hero.a; const want = ahead(reach * .55) !== hero.team || ahead(reach * .9) !== hero.team || ahead(50) !== hero.team;
  hero.fire = hero.weapon === 'roller' ? want || !!fight : !!fight || want; hero.swim = !hero.fire && under === hero.team; hero.a = fight ? Math.atan2(foe.y - hero.y, foe.x - hero.x) + Math.sin(t * 3 + mind.wiggle) * .3 : mind.head + (hero.weapon === 'roller' ? 0 : Math.sin(t * 2.4 + mind.wiggle) * .75);
  if (hero.weapon === 'roller' && fight && near < 260 ** 2) { dx = Math.cos(hero.a); dy = Math.sin(hero.a); }
  if (!hero.leap) { const v = R.pace(hero, under, hero) * .92 * dt, p = R.slide(battle.map.wall, hero.x, hero.y, dx * v, dy * v); if (Math.hypot(p.x - hero.x, p.y - hero.y) < v * .2) mind.next = Math.min(mind.next, t + .4); hero.x = p.x; hero.y = p.y; }
  if (hero.fire && hero.weapon !== 'roller' && hero.tokens >= 1) for (let n = 0; n < 2 && hero.tokens >= 1; n++) battle.shoot(hero, hero.x + Math.cos(hero.a) * 24, hero.y + Math.sin(hero.a) * 24, hero.a + (Math.random() - .5) * .16, fight ? Math.sqrt(near) / CELL : gun.reach * (.6 + Math.random() * .4), 0);
}
module.exports = { drive, reachable, route, choose, HABIT };
