'use strict';

// 墨彩大作戰: numbers, maps and movement that the server and every device must agree on. The browser loads this same
// file as /arcade/rules/ink.js, so it may only use plain JavaScript.
// W and H are the largest arena; smaller ones use the top left of the same grid and are walled off beyond their edge.
const W = 96, H = 60, CELL = 40, HERO = 24, TAU = Math.PI * 2;
const MONSTER = 5;                                    // the monster's own ink; it belongs to no team
const STEP = .4;                                      // splat sizes are sent as a count of these, in cells
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const TEAMS = [null,
  { id: 1, name: ['橙隊', 'Orange'], color: 0xff8a1f, dark: 0xb84a00, css: '#e56a00' },
  { id: 2, name: ['藍隊', 'Blue'], color: 0x2f7bff, dark: 0x1240a8, css: '#1f62e0' },
  { id: 3, name: ['粉紅隊', 'Pink'], color: 0xff4fa0, dark: 0xa8135c, css: '#d92478' },
  { id: 4, name: ['綠隊', 'Green'], color: 0x2fc65a, dark: 0x0f7a30, css: '#15893a' }];

/** cost: share of a 100 tank for one shot. reach and rad are in cells, rate in shots a second. */
const WEAPONS = {
  spray: { name: ['水彩槍', 'Paint Jet'], text: ['射得快，遠近都合用', 'Quick shots, good at any distance'], rate: 6, reach: 7.6, speed: 980, rad: 1.6, drip: 1, dripAt: .5, cost: .85, dmg: 26, spread: .1, walk: .8, stats: [3, 3, 3] },
  roller: { name: ['大滾筒', 'Big Roller'], text: ['邊走邊塗一大片，近身最強', 'Paints a wide path as you walk'], rate: 0, reach: 1.6, rad: 2.3, cost: .95, dmg: 62, walk: .92, stats: [5, 1, 4] },
  cannon: { name: ['墨球炮', 'Splat Cannon'], text: ['射得慢，越過障礙炸開一大灘', 'Slow, but lobs over walls and bursts'], rate: 1.25, reach: 11, near: 3, speed: 620, rad: 2.8, cost: 3.6, dmg: 52, spread: 0, walk: .7, arc: true, stats: [4, 5, 1] },
  brush: { name: ['大毛筆', 'Swift Brush'], text: ['一揮三道墨，自己跑得最快', 'Three streaks a swing, and fast feet'], rate: 3, reach: 4.2, speed: 900, rad: 1.4, drip: 1, dripAt: .55, cost: 1.75, dmg: 24, fan: [-.42, 0, .42], spread: 0, walk: 1.08, stats: [4, 2, 5] },
};
const SPECIALS = {
  rain: { name: ['墨雨雲', 'Ink Cloud'], text: ['放出雨雲，向前飄，沿路下墨雨', 'A cloud drifts ahead, raining your ink'], life: 7, rad: 4.4, speed: 95 },
  ball: { name: ['彩虹巨球', 'Giant Ball'], text: ['巨球撞牆反彈，壓出一條大路', 'Rolls, bounces off walls and flattens a road'], life: 3.6, rad: 2.8, speed: 560 },
  burst: { name: ['墨水噴泉', 'Ink Fountain'], text: ['腳下爆出大噴泉，推開對手', 'Erupts around you and throws rivals back'], life: .5, rad: 6.8 },
};
const STARS = 3;
const CARDS = {
  wide: { name: ['闊嘴噴頭', 'Wide Nozzle'], text: ['墨跡大一成半', 'Splats 15% wider'], most: 2 },
  reach: { name: ['加長噴管', 'Long Barrel'], text: ['射遠兩成', 'Shoots 20% further'], most: 2 },
  tank: { name: ['慳墨閥', 'Ink Saver'], text: ['每下少用兩成墨', 'Each shot costs 20% less'], most: 2 },
  shoes: { name: ['滑墨鞋', 'Slick Shoes'], text: ['跑快一成', 'Run 10% faster'], most: 2 },
  coat: { name: ['厚雨衣', 'Thick Raincoat'], text: ['多三成體力', '30% more health'], most: 2 },
  quick: { name: ['快速扳機', 'Quick Trigger'], text: ['射快一成半', 'Shoots 15% faster'], most: 2 },
  star: { name: ['儲能星', 'Star Battery'], text: ['大招只需兩粒星', 'Specials need only 2 stars'], most: 1 },
  trail: { name: ['染色腳印', 'Paint Prints'], text: ['走過的地方自動上色', 'You leave paint where you walk'], most: 1 },
  boom: { name: ['墨爆', 'Splash Burst'], text: ['擊倒對手時爆出一大灘', 'Rivals you wash out burst into your colour'], most: 1 },
  shield: { name: ['泡泡盾', 'Bubble Shield'], text: ['每次答對有 4 秒護盾', 'Every right answer gives a 4-second shield'], most: 1 },
};
const CARD_EVERY = 2;                                 // right answers for each upgrade
const HERO_LOOKS = 6;

// ------------------------------------------------------------------ maps
// Three sizes, by how many heroes meet in one arena.
const SIZES = { s: { w: 64, h: 40, most: 10 }, m: { w: 80, h: 50, most: 18 }, l: { w: W, h: H, most: 250 } };
const sizeFor = heroes => Object.keys(SIZES).find(id => heroes <= SIZES[id].most) || 'l';
/** Teams are at least this large; computer players fill the empty places. */
const PER_TEAM = { 2: 4, 3: 3, 4: 2 };
const arenaSize = (teams, pupils) => sizeFor(Math.max(PER_TEAM[teams], Math.ceil(pupils / teams)) * teams);
const floor = (id, size) => id + (size === 'l' ? '' : '-' + size);      // the name of an arena's floor picture
// A map is one quarter; the other three are its mirror images, so every corner is the same. Things are [kind, x, y] in
// cells from the top left, and their sizes are in PROPS.
const PROPS = {
  book: [9, 5], pencil: [13, 2], tube: [3, 6], eraser: [6, 3], cup: [4, 4], tape: [5, 4], sharp: [3, 3], blocks: [4, 5],
  cart: [6, 4], planter: [5, 4], bench: [7, 2], donut: [5, 5], lolly: [2, 2], popcorn: [4, 4], candy: [12, 2], cone: [3, 3],
  chimney: [3, 3], skylight: [8, 5], tank: [5, 5], vent: [6, 3], boxes: [9, 2], dish: [4, 4], hut: [6, 5], pipe: [2, 9],
};
const MAPS = {
  studio: { name: ['畫室大桌', 'Studio Desk'], text: ['小心滑來滑去的橡皮擦，它會擦走顏色', 'Mind the sliding erasers: they rub paint away'], level: ['易', 'Easy'],
    things: [['book', 15, 8], ['pencil', 3, 17], ['cup', 27, 3], ['tube', 36, 7], ['sharp', 24, 19], ['blocks', 10, 23], ['eraser', 35, 19], ['tape', 3, 26]], movers: [[19.5, 15, 45], [76.5, 45, 15]],
    s: { things: [['book', 14, 4], ['cup', 24, 1], ['pencil', 2, 14], ['sharp', 22, 13], ['tape', 7, 18]], movers: [[18.5, 11, 29], [45.5, 29, 11]] },
    m: { things: [['book', 14, 6], ['cup', 26, 2], ['tube', 32, 6], ['pencil', 3, 15], ['sharp', 22, 16], ['eraser', 29, 16], ['tape', 5, 23]], movers: [[19, 13, 37], [61, 37, 13]] } },
  park: { name: ['糖果樂園', 'Candy Park'], text: ['踏上輸送帶會被帶走，順着走快很多', 'Conveyor belts carry you: ride along for speed'], level: ['中', 'Medium'],
    things: [['cart', 14, 5], ['candy', 24, 15], ['donut', 33, 4], ['planter', 6, 17], ['popcorn', 17, 20], ['bench', 28, 23], ['lolly', 24, 9], ['lolly', 13, 13], ['cone', 5, 26], ['cone', 40, 17]],
    belts: [[21, 10, 3, 16, 0, 1], [72, 34, 3, 16, 0, -1], [72, 10, 3, 16, 0, 1], [21, 34, 3, 16, 0, -1], [38, 11, 20, 3, 1, 0], [38, 46, 20, 3, -1, 0]],
    s: { things: [['cart', 13, 3], ['donut', 24, 2], ['planter', 4, 14], ['lolly', 12, 10], ['popcorn', 14, 14], ['cone', 23, 14]], belts: [[19, 9, 3, 10, 0, 1], [42, 21, 3, 10, 0, -1], [42, 9, 3, 10, 0, 1], [19, 21, 3, 10, 0, -1], [25, 9, 14, 3, 1, 0], [25, 28, 14, 3, -1, 0]] },
    m: { things: [['cart', 13, 4], ['donut', 27, 3], ['candy', 22, 13], ['planter', 5, 14], ['lolly', 22, 7], ['lolly', 12, 11], ['popcorn', 13, 17], ['bench', 24, 19], ['cone', 33, 17]], belts: [[18, 9, 3, 13, 0, 1], [59, 28, 3, 13, 0, -1], [59, 9, 3, 13, 0, 1], [18, 28, 3, 13, 0, -1], [32, 9, 16, 3, 1, 0], [32, 38, 16, 3, -1, 0]] } },
  roof: { name: ['月光天台', 'Moonlit Roof'], text: ['踏彈床會飛過高牆', 'Trampolines throw you over the walls'], level: ['難', 'Hard'],
    things: [['skylight', 14, 9], ['chimney', 27, 4], ['tank', 34, 9], ['boxes', 4, 18], ['vent', 18, 19], ['dish', 29, 18], ['pipe', 13, 20], ['hut', 36, 2], ['chimney', 5, 25]], pads: [[24, 14.5], [38.5, 19.5], [9.5, 23.5]],
    s: { things: [['skylight', 13, 3], ['chimney', 25, 3], ['boxes', 2, 13], ['vent', 14, 13], ['tank', 22, 10], ['dish', 12, 18]], pads: [[18.5, 10.5], [6, 17.5]] },
    m: { things: [['skylight', 13, 6], ['chimney', 24, 3], ['chimney', 32, 2], ['tank', 28, 7], ['boxes', 3, 15], ['vent', 16, 16], ['dish', 25, 15], ['chimney', 5, 20]], pads: [[23, 13], [34, 15.5], [11, 19.8]] } },
};
const flip4 = (x, y, w, h, W, H) => [[x, y], [W - x - w, y], [x, H - y - h], [W - x - w, H - y - h]].filter(([a, b], i, all) => all.findIndex(([c, d]) => c === a && d === b) === i);
/** Everything about a map that can be worked out beforehand. */
function layout(id, size = 'l', teams = 2) {
  const { w: mw, h: mh } = SIZES[size], map = MAPS[id][size] || MAPS[id], wall = new Uint8Array(W * H), props = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (i >= mw || j >= mh) wall[j * W + i] = 1;
  for (const [kind, x, y] of map.things) { const [w, h] = PROPS[kind]; flip4(x, y, w, h, mw, mh).forEach(([a, b]) => { props.push({ kind, x: a, y: b, w, h, flip: a !== x }); for (let j = b; j < b + h; j++) for (let i = a; i < a + w; i++) wall[j * W + i] = 1; }); }
  const pads = (map.pads || []).flatMap(([x, y]) => [[x, y], [mw - x, y], [x, mh - y], [mw - x, mh - y]]).map(([x, y]) => ({ x: x * CELL, y: y * CELL, dx: Math.sign(mw / 2 - x), dy: Math.sign(mh / 2 - y) }));
  let open = 0; for (const c of wall) if (!c) open++;
  return { id, size, w: mw, h: mh, bases: basesOf(mw, mh, size === 's' ? 6.5 : 7.5, teams), wall, props, pads, belts: map.belts || [], movers: map.movers || [], open };
}
/** Where a team starts. Two teams sit in opposite corners; of three, one starts at the middle of the bottom, because an empty corner would be a gift to its neighbour. */
const basesOf = (w, h, d, teams) => [null, { x: d, y: d }, { x: teams === 3 ? w / 2 : w - d, y: h - d }, { x: w - d, y: d }, { x: d, y: h - d }].map(b => b && { x: b.x * CELL, y: b.y * CELL });
/** How wide a team paints: the one furthest behind a little wider, and of three teams the one that starts between the others. */
const breadth = (team, teams, behind) => (behind ? 1.15 : 1) * (teams === 3 && team === 2 ? 1.1 : 1);
const BASE_RADIUS = 4.6 * CELL;
const baseAt = ({ bases }, x, y, teams) => { for (let t = 1; t <= teams; t++) if ((x - bases[t].x) ** 2 + (y - bases[t].y) ** 2 < BASE_RADIUS ** 2) return t; return 0; };

const cellAt = (x, y) => clamp(Math.floor(y / CELL), 0, H - 1) * W + clamp(Math.floor(x / CELL), 0, W - 1);
const blocked = (wall, x, y) => x < 0 || y < 0 || x >= W * CELL || y >= H * CELL || wall[Math.floor(y / CELL) * W + Math.floor(x / CELL)] === 1;
/** Moves a round body and slides it along whatever it meets. */
function slide(wall, x, y, dx, dy, r = HERO) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 12));
  for (let s = 0; s < n; s++) {
    x = clamp(x + dx / n, r, W * CELL - r); y = clamp(y + dy / n, r, H * CELL - r);
    for (let pass = 0; pass < 2; pass++) for (let j = Math.floor((y - r) / CELL); j <= Math.floor((y + r) / CELL); j++) for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) {
      if (i < 0 || j < 0 || i >= W || j >= H || !wall[j * W + i]) continue;
      const nx = clamp(x, i * CELL, (i + 1) * CELL), ny = clamp(y, j * CELL, (j + 1) * CELL); let ox = x - nx, oy = y - ny, d = Math.hypot(ox, oy);
      if (d >= r) continue;
      if (d < .001) { const left = x - i * CELL, up = y - j * CELL, sides = [[left, -1, 0], [CELL - left, 1, 0], [up, 0, -1], [CELL - up, 0, 1]].sort((a, b) => a[0] - b[0])[0]; x += sides[1] * (sides[0] + r); y += sides[2] * (sides[0] + r); continue; }
      x += ox / d * (r - d); y += oy / d * (r - d);
    }
  }
  return { x: clamp(x, r, W * CELL - r), y: clamp(y, r, H * CELL - r) };
}

// ------------------------------------------------------------------ paint
/** Colours the cells under a splat and calls `turned(cell, before)` for each one that changes. x2 and y2 are in half cells. */
function stamp(grid, wall, x2, y2, size, team, turned) {
  const r = size * STEP, cx = x2 / 2, cy = y2 / 2, rr = r * r;
  for (let j = Math.max(0, Math.floor(cy - r)); j <= Math.min(H - 1, Math.floor(cy + r)); j++) for (let i = Math.max(0, Math.floor(cx - r)); i <= Math.min(W - 1, Math.floor(cx + r)); i++) {
    const at = j * W + i; if (wall[at] || grid[at] === team || (i + .5 - cx) ** 2 + (j + .5 - cy) ** 2 > rr) continue;
    const before = grid[at]; grid[at] = team; turned?.(at, before);
  }
}
const half = v => clamp(Math.round(v / (CELL / 2)), 0, 255), sizeOf = cells => clamp(Math.round(cells / STEP), 1, 31);
function pack(grid) { const out = []; for (let i = 0; i < grid.length;) { let n = 1; while (n < 31 && i + n < grid.length && grid[i + n] === grid[i]) n++; out.push(grid[i] << 5 | n); i += n; } return Uint8Array.from(out); }
function unpack(bytes, grid = new Uint8Array(W * H)) { let i = 0; for (const b of bytes) { grid.fill(b >> 5, i, i += b & 31); } return grid; }

// ------------------------------------------------------------------ what a hero can do
const level = (hero, id) => hero.cards?.[id] || 0;
function gear(hero) {
  const w = WEAPONS[hero.weapon], big = hero.big ? 1.35 : 1;
  return { ...w, reach: w.reach * (1 + level(hero, 'reach') * .2), rad: w.rad * (1 + level(hero, 'wide') * .15) * big, drip: w.drip && w.drip * big, cost: w.cost * (1 - level(hero, 'tank') * .2), rate: w.rate * (1 + level(hero, 'quick') * .15), dmg: w.dmg * (hero.power ? 1.5 : 1) };
}
const healthOf = hero => 100 * (1 + level(hero, 'coat') * .3);
const starsFor = hero => STARS - level(hero, 'star');
/** Pixels a second. ground is the ink under the feet. */
function pace(hero, ground, { fire, swim }) {
  let v = 262 * (1 + level(hero, 'shoes') * .1) * (hero.fast ? 1.3 : 1);
  if (fire) v *= WEAPONS[hero.weapon].walk;
  if (ground === hero.team) v *= swim ? 1.55 : 1.1; else if (ground) v *= .58;
  return v;
}
/** Where one shot leaves paint, worked out the same way on every device. */
function flight({ wall, w, h }, gun, x, y, a, reach = gun.reach) {
  const dx = Math.cos(a), dy = Math.sin(a); let far = reach * CELL, d = 0;
  if (!gun.arc) for (; d < far; d += 10) if (blocked(wall, x + dx * d, y + dy * d)) { far = Math.max(0, d - 14); break; }
  return { x: clamp(x + dx * far, 0, w * CELL - 1), y: clamp(y + dy * far, 0, h * CELL - 1), far, time: far / gun.speed };
}
/** The two ends of a roller are painted as three splats side by side. */
const rollerSpots = (x, y, a, rad) => [-1, 0, 1].map(s => ({ x: x + Math.cos(a) * 34 - Math.sin(a) * s * rad * .5 * CELL, y: y + Math.sin(a) * 34 + Math.cos(a) * s * rad * .5 * CELL, rad: rad * .62 }));
/** Eraser trolleys run up and down their lane: [column, from row, to row]. */
const moverAt = ([x, from, to], t) => { const p = (Math.sin(t * .42 - Math.PI / 2) + 1) / 2; return { x: x * CELL, y: (from + (to - from) * p) * CELL }; };
const MOVER = { w: 5 * CELL, h: 3 * CELL };
const beltAt = (belts, x, y) => belts.find(([bx, by, w, h]) => x >= bx * CELL && x < (bx + w) * CELL && y >= by * CELL && y < (by + h) * CELL);
const BELT_SPEED = 190, PAD_JUMP = 10 * CELL, PAD_TIME = .85;
/** A pad always lands on open floor: the furthest free spot along the way. */
function leap(map, pad) { const l = Math.hypot(pad.dx, pad.dy); for (let d = PAD_JUMP; d > 2 * CELL; d -= CELL / 2) { const x = pad.x + pad.dx / l * d, y = pad.y + pad.dy / l * d, p = slide(map.wall, x, y, 0, 0); if (Math.hypot(p.x - x, p.y - y) < 1) return { x, y }; } return { x: pad.x, y: pad.y }; }

const BOSS = { r: 96, hero: 800, life: 75, moves: ['slam', 'spin', 'jump', 'spawn'] };
const EVENTS = { zone: 40, flood: 14 };
module.exports = { W, H, CELL, HERO, TAU, MONSTER, STEP, TEAMS, WEAPONS, SPECIALS, STARS, CARDS, CARD_EVERY, HERO_LOOKS, PROPS, MAPS, SIZES, PER_TEAM, sizeFor, arenaSize, floor, breadth, BASE_RADIUS, BOSS, EVENTS, MOVER, BELT_SPEED, PAD_TIME, clamp, layout, baseAt, cellAt, blocked, slide, stamp, half, sizeOf, pack, unpack, level, gear, healthOf, starsFor, pace, flight, rollerSpots, moverAt, beltAt, leap };
