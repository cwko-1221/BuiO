// node scripts/arcade-art/dive-sites.mjs [site] [preview.png] : builds the sea bed of each dive site.
// Rocks are placed from their drawn sprites and the collision map comes from the same outlines, so a submarine touches what the pupil sees.
import fs from 'node:fs'; import path from 'node:path'; import sharp from 'sharp';
const ART = path.resolve('arcade-app/art/dive'), OUT = path.resolve('arcade-app/public/games/dive/sites');
const W = 4800, SHIPS = [1300, 3500] /* one for each team, the same way from the boss */, MID = W / 2, LAYER = 1600, H = 4800, FINE = 10, CELL = 20, GAP = 400;
const SITES = { reef: { beds: ['coral', 'kelp', 'wreck'], seed: 11 }, wreck: { beds: ['kelp', 'wreck', 'abyss'], seed: 47 }, temple: { beds: ['coral', 'abyss', 'temple'], seed: 83 } };
const SHAPES = ['wall', 'ledge', 'shelf', 'boulder', 'floor'];
// what grows or lies on each bed: [name, how often, smallest, biggest]
const DECOR = {
  coral: [['branch', 5, .5, .85], ['stag', 4, .5, .8], ['fan', 4, .5, .85], ['brain', 3, .5, .8], ['sponge', 3, .5, .75], ['anemone', 4, .5, .75], ['grass', 3, .5, .8]],
  kelp: [['kelp', 9, .55, 1.1], ['grass', 7, .55, .95], ['sponge', 2, .45, .65], ['fan', 1, .5, .7]],
  wreck: [['barrel', 4, .5, .7], ['cannon', 3, .5, .7], ['mast', 1, .8, 1.1], ['grass', 4, .5, .8], ['kelp', 2, .5, .75], ['anemone', 2, .45, .6]],
  abyss: [['crystal', 6, .5, 1], ['shroom', 6, .5, 1], ['vent', 2, .6, .8]],
  temple: [['column', 5, .6, 1], ['ruin', 4, .6, .9], ['urn', 4, .5, .75], ['statue', 1.2, .7, .9], ['crystal', 2, .45, .7], ['grass', 2, .5, .7]],
};
const masks = {};
for (const bed of ['coral', 'kelp', 'wreck', 'abyss', 'temple']) for (const shape of SHAPES) {
  const { data, info } = await sharp(path.join(ART, `rock-${bed}-${shape}.png`)).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
  masks[`${bed}-${shape}`] = { a: data, w: info.width, h: info.height };
}
// Where each thing that stands on the rock really begins: the last drawn row, and how wide it is there.
const feet = {};
for (const name of [...new Set(Object.values(DECOR).flat().map(d => d[0])), 'bow']) {
  const { data: a, info } = await sharp(path.join(ART, `decor-${name}.png`)).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true }), { width: w, height: h } = info; let foot = h - 1; const count = y => { let n = 0; for (let x = 0; x < w; x++) if (a[y * w + x] > 120) n++; return n; }; while (foot > 0 && count(foot) < 4) foot--;
  let left = w, right = 0; for (let y = Math.max(0, foot - Math.round(h * .07)); y <= foot; y++) for (let x = 0; x < w; x++) if (a[y * w + x] > 120) { left = Math.min(left, x); right = Math.max(right, x); } let top = 0; while (top < foot && count(top) < 2) top++;
  const k = (['ship', 'bow', 'mast', 'statue', 'column', 'kelp'].includes(name) ? 1.25 : 1) * .9 * (name === 'bow' ? .8 : ['mast', 'statue', 'column', 'kelp'].includes(name) ? .8 : 1); feet[name] = { oy: +((foot + 1) / h).toFixed(3), ox: +((left + right) / 2 / w).toFixed(3), half: Math.round((right - left) / 2 * k), tall: Math.round((foot - top) * k) };
}
const randomFrom = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

function layout(site, seed) {
  const { beds } = SITES[site], r = randomFrom(seed), rocks = [], bow = [];
  const between = (a, b) => a + r() * (b - a), pick = list => list[Math.floor(r() * list.length)];
  const put = (bed, shape, x, y, scale = 1, angle = 0, flip = r() < .5) => rocks.push([bed, shape, Math.round(x), Math.round(y), +scale.toFixed(2), flip ? 1 : 0, Math.round(angle)]);
  const caves = [], keep = [];
  beds.forEach((bed, layer) => {
    const top = layer * LAYER;
    for (const side of [0, 1]) for (let y = top + (layer ? 60 : 330); y < top + LAYER + 160; y += between(330, 430)) put(bed, 'wall', side ? W - between(-30, 50) : between(-30, 50), y, between(1, 1.35), between(-9, 9));
    // the floor under a layer, with two ways down
    let gaps = layer === 2 ? [] : [between(420, 820), between(1650, 1950)].map(x => layer === 1 ? x + 260 * (x < MID ? 1 : -1) : x); gaps = gaps.map(x => (x > MID - GAP - 60 ? MID - GAP / 2 : x)); gaps = [...gaps, ...gaps.map(x => W - x - GAP)].sort((a, b) => a - b).filter((x, i, all) => !i || x - all[i - 1] > GAP + 60);
    for (let from = -100, i = 0; i <= gaps.length; i++) {
      const to = i < gaps.length ? gaps[i] : W + 100, span = to - from, count = Math.max(1, Math.ceil(span / 900));
      for (let k = 0; k < count; k++) { const scale = Math.max(.42, Math.min(1.12, span / count / 1000)); put(bed, 'floor', from + span * (k + .5) / count, top + LAYER + (layer === 2 ? -34 : between(20, 50)), scale, 0); }
      if (layer < 2) for (let x = from + 260; x < to - 200; x += between(420, 640)) put(beds[layer + 1], 'boulder', x, top + LAYER + 150, between(.5, .85), between(-20, 20));
      from = to + GAP;
    }
    if (layer === 2) { for (let x = 0; x < W; x += 420) put(bed, 'boulder', x, H + 60, 1.2); if (site !== 'temple') put(bed, 'boulder', MID + -480, H - 120, .8); }
    // three caves, each with something locked inside
    const rows = layer === 2 ? [820, 380, 780] : pick([[480, 1080, 560], [1080, 520, 1000], [560, 1000, 480]]);
    [[between(520, 760), rows[0]], [MID, rows[1]], [between(4040, 4280), rows[2]]].forEach(([x, dy], i) => {
      const y = top + dy, open = i === 1 ? pick([-1, 1]) : i ? -1 : 1, s = between(.92, 1.05);
      put(bed, 'ledge', x, y - 205 * s, s, between(-4, 4)); put(bed, 'ledge', x, y + 190 * s, s, between(-3, 3)); if (i === 1) { put(bed, 'boulder', x, y - 320 * s, .8 * s, 0); caves.push([x, y + 60, layer]); keep.push([x, y, 620, 400]); return; } put(bed, 'boulder', x - open * 300 * s, y, 1.02 * s, 0); put(bed, 'shelf', x - open * 270 * s, y - 120 * s, .8); put(bed, 'shelf', x - open * 250 * s, y + 130 * s, .7);
      caves.push([x - open * 70, y + 60, layer]); keep.push([x, y, 560, 400]);
    });
    if (layer === 2) keep.push([MID, H - 380, 760, 380]); else for (const gap of gaps) keep.push([gap + GAP / 2, top + LAYER, 330, 230]);
    if (layer === 0) for (const x of SHIPS) keep.push([x, 0, 640, 330]);
    // everything else: looser groups on a shaken grid
    for (let row = 0; row < 4; row++) for (let col = 0; col < 8; col++) {
      const x = 340 + col * 580 + between(-120, 120) + (row % 2 ? 150 : -60), y = top + (layer ? 300 : 400) + row * 320 + between(-60, 60);
      if (y > top + LAYER - 210 || x < 330 || x > W - 330 || keep.some(([kx, ky, kw, kh]) => Math.abs(x - kx) < kw && Math.abs(y - ky) < kh) || r() < .2) continue;
      const kind = r();
      if (kind < .3) { put(bed, 'ledge', x, y, between(.62, .95), between(-7, 7)); if (r() < .5) put(bed, 'boulder', x + between(-90, 90), y + 75, .5); }
      else if (kind < .52) { const d = r() < .5 ? 1 : -1; put(bed, 'shelf', x - 110 * d, y - 60, between(.6, .8), -6 * d); put(bed, 'shelf', x + 100 * d, y + 80, between(.6, .85), 5 * d); }
      else if (kind < .76) { put(bed, 'boulder', x, y, between(.6, 1), between(-15, 15)); if (r() < .6) put(bed, 'shelf', x + between(-60, 60), y - 90, .7); }
      else put(bed, 'wall', x, y + 30, between(.5, .72), between(-14, 14));
    }
  });
  // Two teams share the sea, so the right half is the left one mirrored: the same rocks, caves and treasure from either ship.
  const half = rocks.filter(rock => rock[2] <= MID), both = half.flatMap(rock => { const [bed, shape, x, y, scale, flip, angle] = rock; return [rock, [bed, shape, W - x, y, scale, 1 - flip, -angle]]; });
  for (let n = 0; n < caves.length; n += 3) caves[n + 2] = [W - caves[n][0], caves[n][1], caves[n][2]];
  return { rocks: both, caves, beds, r, between, pick };
}

function solidMap(rocks) {
  const w = W / FINE, h = H / FINE, solid = new Uint8Array(w * h);
  for (const [bed, shape, x, y, scale, flip, angle] of rocks) {
    const m = masks[`${bed}-${shape}`], a = angle * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a), R = Math.hypot(m.w, m.h) / 2 * scale;
    for (let j = Math.max(0, Math.floor((y - R) / FINE)); j < Math.min(h, (y + R) / FINE); j++) for (let i = Math.max(0, Math.floor((x - R) / FINE)); i < Math.min(w, (x + R) / FINE); i++) {
      const dx = (i + .5) * FINE - x, dy = (j + .5) * FINE - y, u = Math.round((dx * cos + dy * sin) / scale * (flip ? -1 : 1) + m.w / 2), v = Math.round((dy * cos - dx * sin) / scale + m.h / 2);
      if (u >= 0 && v >= 0 && u < m.w && v < m.h && m.a[v * m.w + u] > 120) solid[j * w + i] = 1;
    }
  }
  return { solid, w, h };
}
// Exact distance to the nearest cell of the other kind (Felzenszwalb & Huttenlocher), done along columns and then rows.
function distances(map, w, h, wanted) {
  const f = new Float64Array(w * h).map((_, i) => (map[i] === wanted ? 0 : 1e12));
  const pass = (n, get, set) => { const v = new Int32Array(n), z = new Float64Array(n + 1), g = Float64Array.from({ length: n }, (_, i) => get(i)); let k = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < n; q++) { let s; do { const p = v[k]; s = (g[q] + q * q - g[p] - p * p) / (2 * q - 2 * p); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = Infinity; }
    for (let q = 0, i = 0; q < n; q++) { while (z[i + 1] < q) i++; set(q, (q - v[i]) ** 2 + g[v[i]]); } };
  for (let x = 0; x < w; x++) pass(h, y => f[y * w + x], (y, value) => { f[y * w + x] = value; });
  for (let y = 0; y < h; y++) pass(w, x => f[y * w + x], (x, value) => { f[y * w + x] = value; });
  return f.map(Math.sqrt);
}

function build(site, seed) {
  const { rocks, caves, beds, r, between } = layout(site, seed), { solid, w, h } = solidMap(rocks);
  const out = distances(solid, w, h, 1), inside = distances(solid, w, h, 0), far = new Float64Array(w * h).map((_, i) => (solid[i] ? .5 - inside[i] : out[i] - .5) * FINE);
  const at = (x, y) => far[Math.max(0, Math.min(h - 1, Math.floor(y / FINE))) * w + Math.max(0, Math.min(w - 1, Math.floor(x / FINE)))];
  // where a submarine can get to from the ship
  const reach = new Uint8Array(w * h), start = 12 * w + MID / FINE, stack = [start]; reach[start] = 1;
  while (stack.length) { const i = stack.pop(), x = i % w; for (const j of [x && i - 1, x < w - 1 && i + 1, i - w, i + w]) if (j > 0 && j < w * h && !reach[j] && far[j] > 52) { reach[j] = 1; stack.push(j); } }
  const reached = (x, y, near = 70) => { for (let dy = -near; dy <= near; dy += 10) for (let dx = -near; dx <= near; dx += 10) if (Math.hypot(dx, dy) <= near) { const i = Math.floor((y + dy) / FINE) * w + Math.floor((x + dx) / FINE); if (reach[i]) return true; } return false; };
  if (!reach[Math.floor((H - 380) / FINE) * w + MID / FINE] || SHIPS.some(x => !reach[12 * w + x / FINE])) return null;
  // flat places: rock below and room above
  const ground = [];
  for (let x = 140; x < W - 140; x += 20) for (let y = 230; y < H - 30; y += 10) if (at(x, y) >= 0 && at(x, y + 10) < 0 && at(x, y - 60) > 30 && Math.abs(at(x - 30, y + 14)) < 34 && Math.abs(at(x + 30, y + 14)) < 34 && reached(x, y - 60)) ground.push([x, y + 12]);
  const layerOf = y => Math.min(2, Math.floor((y - 40) / LAYER)), apart = (list, x, y, d) => list.every(p => Math.hypot(p[0] - x, p[1] - y) > d);
  const shuffled = list => list.map(p => [r(), p]).sort((a, b) => a[0] - b[0]).map(p => p[1]);
  const chests = caves.map(([x, y, layer]) => { const spot = ground.filter(p => Math.abs(p[0] - x) < 170 && Math.abs(p[1] - y) < 190).sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y))[0]; return spot && [...spot, layer]; });
  if (chests.some(c => !c)) return null;
  /** The top of the rock at x, close to y. */
  const surface = (x, y) => { for (let v = y - 70; v < y + 70; v += 2) { const i = Math.floor(v / FINE), t = v / FINE - i, d = at(x, i * FINE + 5) * (1 - t) + at(x, (i + 1) * FINE + 5) * t; if (d < 0) return v; } return null; };
  /** Where a vent stands: there must be rock under all of it, nearly level. */
  const seat = ([x, y]) => { const tops = [-62, -40, -20, 0, 20, 40, 62].map(k => surface(x + k, y)); return tops.some(v => v === null) || Math.max(...tops) - Math.min(...tops) > 22 ? null : [x, Math.round(tops.reduce((a, b) => a + b, 0) / tops.length + 8)]; };
  const items = [], vents = [], open = [], holes = [], decor = [], twice = (list, p) => { list.push(p, [W - p[0], ...p.slice(1)]); };
  for (let layer = 0; layer < 3; layer++) {
    const here = shuffled(ground.filter(p => p[0] < MID - 50 && layerOf(p[1]) === layer && apart(chests, p[0], p[1], 130) && !(layer === 2 && Math.abs(p[0] - MID) < 620 && p[1] > H - 420))); let n = 0;
    for (const p of here) if (n < 23 && apart(items, p[0], p[1], 95) && at(p[0], p[1] - 50) > 40 && reached(p[0], p[1] - 50, 14)) { twice(items, [...p, layer]); n++; }
    n = 0; for (const p of here) { const spot = n < 3 && apart(items, p[0], p[1], 70) && apart(vents, p[0], p[1], 520) && seat(p); if (spot) { twice(vents, [...spot, layer]); n++; } }
    n = 0; for (let k = 0; k < 7000 && n < 13; k++) { const x = between(200, MID - 135), y = layer * LAYER + between(layer ? 120 : 380, LAYER - 120); if (at(x, y) > 88 && reached(x, y, 20) && apart(open, x, y, 270) && !(layer === 2 && Math.abs(x - MID) < 700 && y > H - 800)) { twice(open, [Math.round(x), Math.round(y), layer]); n++; } }
    n = 0; for (let k = 0; k < 9000 && n < 4; k++) { const x = between(100, MID - 210), y = layer * LAYER + between(300, LAYER - 140), dir = r() < .5 ? 1 : -1;
      if (at(x, y) < -8 && at(x, y) > -30 && at(x + dir * 50, y) > 18 && at(x + dir * 150, y) > 60 && at(x + dir * 230, y) > 50 && at(x - dir * 60, y) < -10 && [-34, 34].every(v => at(x - dir * 30, y + v) < -2) && reached(x + dir * 150, y, 30) && apart(holes, x, y, 420) && apart(chests, x, y, 240)) { holes.push([Math.round(x), Math.round(y), layer, dir], [W - Math.round(x), Math.round(y), layer, -dir]); n++; } }
  }
  for (const [x, y] of shuffled(ground)) {
    const list = DECOR[beds[layerOf(y)]], total = list.reduce((sum, d) => sum + d[1], 0); let roll = r() * total; const [name, , small, big] = list.find(d => (roll -= d[1]) <= 0) || list[0], scale = between(small, big);
    const wide = ['mast', 'statue', 'ruin', 'fan'].includes(name) ? 150 : 74; if (decor.length > 340 || !decor.every(d => Math.abs(d[1] - x) > wide * .8 || Math.abs(d[2] - y) > 120) || !apart(chests, x, y, 95) || !apart(vents, x, y, 70)) continue;
    if ((name === 'kelp' || name === 'column' || name === 'mast' || name === 'statue') && at(x, y - 260 * scale) < 20) continue;
    // it must have rock under its whole foot; then it is sunk a little and leans with the slope
    const f = feet[name], half = Math.max(12, f.half * scale), tops = [-1, -.5, 0, .5, 1].map(k => surface(x + k * half, y)); if (tops.some(v => v === null) || Math.max(...tops) - Math.min(...tops) > 18 + half * .5) continue;
    const lean = Math.atan2(tops[4] - tops[0], half * 2) * 180 / Math.PI * (['column', 'statue', 'mast', 'kelp', 'ruin'].includes(name) ? .25 : .8), base = tops.reduce((a, b) => a + b, 0) / 5; decor.push([name, x, Math.round(base + 5 + f.tall * scale * .07), +scale.toFixed(2), r() < .5 ? 1 : 0, Math.round(Math.max(-16, Math.min(16, lean)))]);
  }
  if (site !== 'temple') { const side = site === 'reef' ? 1 : -1; decor.unshift(['bow', MID + side * 760, 4768, 1.25, side > 0 ? 1 : 0]); }
  // open water for the class's giant chests, and (in the canyon) currents along clear lanes
  const giants = [[MID, 520, 330, 900], [MID, 2150, 1800, 2900]].map(([cx, cy, from, to]) => { let best = null, d = 1e9; for (let gx = 500; gx <= W - 500; gx += 20) for (let gy = from; gy <= to; gy += 20) if (at(gx, gy) > 165 && reached(gx, gy, 10)) { const e = Math.hypot(gx - cx, gy - cy); if (e < d) { d = e; best = [gx, gy]; } } return best; }); if (giants.some(g => !g || Math.abs(g[0] - MID) > 110)) return { counts: 'no room for the giant chest' };
  const flows = []; if (site === 'wreck') for (let k = 0; k < 14000 && flows.length < 12; k++) { const n = flows.length / 2, up = n % 3 !== 2, x = Math.round(between(260, MID - 400)), y = Math.round(between(420, 4000)), long = up ? 760 : 700; let ok = reached(x, y, 10) && flows.every(f => Math.hypot(f[0] - x, f[1] - y) > 640) && giants.every(g => Math.hypot(g[0] - x, g[1] - y) > 520); for (let t = -long / 2; ok && t <= long / 2; t += 20) if (at(up ? x : x + t, up ? y + t : y) < 62) ok = false; if (ok) { const d = flows.filter(f => (f[5] !== 0) === up).length / 2 % 2 ? 1 : -1; if (up) flows.push([x, y, 130, long, 0, 235 * d], [W - x, y, 130, long, 0, 235 * d]); else flows.push([x, y, long, 130, 235 * d, 0], [W - x, y, long, 130, -235 * d, 0]); } }
  const cols = W / CELL, rows = H / CELL, grid = new Int8Array(cols * rows);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const i = y * 2 * w + x * 2; grid[y * cols + x] = Math.max(-127, Math.min(127, Math.round((far[i] + far[i + 1] + far[i + w] + far[i + w + 1]) / 4 / 3))); }
  const counts = { rocks: rocks.length, ground: ground.length, items: items.length, vents: vents.length, open: open.length, holes: holes.length, decor: decor.length };
  Object.assign(counts, { giants: giants.join(' | '), flows: flows.length });
  if (items.length < 130 || vents.length < 14 || open.length < 58 || holes.length < 10) return { counts };
  return { counts, data: { site, beds, width: W, height: H, layer: LAYER, cell: CELL, unit: 3, cols, rows, rocks, decor, items, vents, open, holes, chests, giants, flows, feet, grid: Buffer.from(grid.buffer).toString('base64') } };
}

async function preview(data, file) {
  const k = .25, parts = [];
  const draw = async (name, x, y, scale, flip, angle, ox = .5, oy = .5) => { let img = sharp(path.join(ART, name + '.png')); const m = await img.metadata(), w = Math.max(1, Math.round(m.width * scale * k)), h = Math.max(1, Math.round(m.height * scale * k)); img = img.resize(w, h); if (flip) img = img.flop(); if (angle) img = sharp(await img.png().toBuffer()).rotate(angle, { background: '#0000' }); const { data: buf, info } = await img.png().toBuffer({ resolveWithObject: true }); parts.push({ input: buf, left: Math.round(x * k - w * ox - (info.width - w) / 2) + 200, top: Math.round(y * k - h * oy - (info.height - h) / 2) + 200 }); };
  for (const [bed, shape, x, y, s, f, a] of data.rocks) await draw(`rock-${bed}-${shape}`, x, y, s, f, a);
  for (const [name, x, y, s, f, a = 0] of data.decor) await draw('decor-' + name, x, y, s * .9 * (['ship', 'bow', 'mast', 'statue', 'column', 'kelp'].includes(name) ? 1 : 1), f, a, data.feet[name].ox, data.feet[name].oy);
  for (const [x, y] of data.chests) await draw('chest-shut', x, y, .5, 0, 0, .5, .92);
  for (const [x, y] of data.items) await draw('item-coin', x, y, .5, 0, 0, .5, .9);
  for (const [x, y, , dir] of data.holes) await draw('moray-3', x + dir * 60, y, .8, dir < 0, 0);
  for (const [x, y] of data.open) await draw('jelly-0', x, y, .4, 0, 0);
  const full = await sharp({ create: { width: W * k + 400, height: H * k + 400, channels: 4, background: '#1f6f96' } }).composite(parts).png().toBuffer();
  await sharp(full).extract({ left: 200, top: 200, width: W * k, height: H * k }).toFile(file);
}
fs.mkdirSync(OUT, { recursive: true });
const [only, image] = process.argv.slice(2);
for (const site of Object.keys(SITES)) {
  if (only && only !== site) continue;
  let made; for (let seed = SITES[site].seed, tries = 0; tries < 60 && !made?.data; tries++, seed += 101) made = build(site, seed) || made;
  if (!made?.data) { console.error(site, 'no good layout', made?.counts); process.exitCode = 1; continue; }
  fs.writeFileSync(path.join(OUT, site + '.json'), JSON.stringify(made.data)); console.log(site, made.counts);
  if (image) await preview(made.data, image.replace('.png', `-${site}.png`));
}
