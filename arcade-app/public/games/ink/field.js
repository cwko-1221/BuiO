// 墨彩大作戰 on one device: the pupil's own hero, moved at once, and a picture of the battle the server is running.
import R from '/arcade/rules/ink.js';
export { R };
const { W, H, CELL, HERO, TAU, clamp } = R, SEEN_BEHIND = 210;       // others are drawn this many ms in the past, so that they move smoothly
const bytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
const lerpAngle = (a, b, k) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * k; };

export class Field {
  /** sync: the server's full answer to game:act sync or host:look */
  constructor(sync) { this.events = []; this.splats = []; this.shots = []; this.sent = []; this.heroes = new Map(); this.me = null; this.t = 0; this.shake = 0; this.load(sync, true); }
  load(sync, first) {
    if (first) { this.map = R.layout(sync.map, sync.size, sync.teams); this.teams = sync.teams; this.grid = new Uint8Array(W * H); }
    const before = this.grid; this.grid = R.unpack(bytes(sync.grid)); this.catchUp(before, first);
    this.count = sync.count; this.seq = sync.seq; this.lost = false; this.clock(sync.t, true); this.drops = sync.drops; this.zones = sync.zones; this.double = sync.double; this.flood = sync.flood; if (first) { this.things = new Map(); this.boss = null; this.specials = new Map(); this.warns = []; }
    this.names(sync.heroes); if (sync.mine) { this.own(sync.mine, true); }
  }
  /** A few squares that differ are painted over one by one; only a long gap draws everything again. */
  catchUp(before, first) { const off = []; if (!first) for (let i = 0; i < before.length; i++) if (before[i] !== this.grid[i]) off.push(i); if (first || off.length > 900) this.redraw = 'all'; else for (const i of off) this.splats.push(i % W * 2 + 1, Math.floor(i / W) * 2 + 1, 2, this.grid[i]); }
  names(list) { const here = new Set(); for (const h of list) { here.add(h.id); const old = this.heroes.get(h.id); if (old) Object.assign(old, h); else { const base = this.map.bases[h.team]; this.heroes.set(h.id, { ...h, x: base.x, y: base.y, a: 0, hp: 1, snaps: [], shown: 0, step: 0, next: 0, moving: 0 }); } } for (const id of [...this.heroes.keys()]) if (!here.has(id)) this.heroes.delete(id); if (this.me) this.mate(); }
  mate() { const h = this.heroes.get(this.me.id); if (h) h.mine = true; }
  clock(t, hard) { const base = performance.now() - t; this.base = hard || this.base === undefined ? base : base < this.base ? base : this.base + (base - this.base) * .02; this.t = Math.max(this.t, t / 1000); }
  get time() { return (performance.now() - this.base) / 1000; }
  tell(type, data) { this.events.push({ type, ...data }); }
  drain() { return this.events.splice(0); }

  // ---------------------------------------------------------------- what the server says
  own(m, hard) {
    // One object for the whole battle: a question or a special may be waiting on it.
    const old = this.me && { ...this.me }; this.me = Object.assign(this.me || {}, { ...(old || { a: 0, vx: 0, vy: 0, cool: 0, tokens: 2, leap: 0, pad: 0, asking: false }), ...m, x: old && !hard ? old.x : m.x, y: old && !hard ? old.y : m.y, down: !!m.down });
    if (old && !hard) { const gap = m.ink - old.ink; this.me.ink = gap > 8 || gap < -14 ? m.ink : old.ink + gap * .15; if (m.score > old.score) this.tell('score', { gain: m.score - old.score }); if (m.stars > old.stars) this.tell('star', {}); if (m.offer.length && !old.offer.length) this.tell('offer', {}); if (m.behind && !old.behind) this.tell('behind', {}); }
    const now = this.time; for (const key of ['power', 'gold', 'big', 'fast', 'shield']) this.me[key + 'End'] = now + m[key]; this.mate();
  }
  buffs() { const me = this.me, t = this.time; me.power = me.powerEnd > t; me.big = me.bigEnd > t || me.goldEnd > t; me.fast = me.fastEnd > t; me.shield = me.shieldEnd > t; return me; }
  gear() { const gun = R.gear(this.buffs()); gun.rad *= R.breadth(this.me.team, this.teams, this.me.behind); return gun; }
  /** One frame from the server; the order of the bytes is in server/games/ink.js. */
  frame(text) {
    const b = bytes(text), v = new DataView(b.buffer); let o = 0; const u8 = () => b[o++], u16 = () => { const n = v.getUint16(o, true); o += 2; return n; };
    const seq = u16(), gap = seq - this.seq & 65535; if (!gap || gap > 60000) return; if (gap > 1) this.lost = true; this.seq = seq; const t = v.getUint32(o, true); o += 4; this.clock(t); for (let i = 1; i <= 4; i++) this.count[i] = u16();
    for (let n = u8(); n--;) {
      const id = u8(), x = u16(), y = u16(), a = u8() / 255 * TAU, f = u8(), hp = u8() / 255, h = this.heroes.get(id); if (!h) continue;
      if (h.mine) { const me = this.me; if (hp < h.hp - .02 && !(f & 8)) { this.tell('hurt', { hard: h.hp - hp > .1 }); } h.hp = me.hpShare = hp; continue; }
      if (hp < h.hp - .02) h.hit = this.time; Object.assign(h, { hp, fire: !!(f & 1), swim: !!(f & 2), asking: !!(f & 4), down: !!(f & 8), shield: !!(f & 16), big: !!(f & 32), fast: !!(f & 64), leap: !!(f & 128) });
      const last = h.snaps[h.snaps.length - 1]; if (last && (x - last.x) ** 2 + (y - last.y) ** 2 > 330 ** 2) h.snaps = []; h.snaps.push({ t, x, y, a }); if (h.snaps.length > 5) h.snaps.shift();
    }
    const here = new Set(); for (let n = u8(); n--;) { const id = u8(), x = u16(), y = u16(), s = u8(), c = this.things.get(id) || { id, x, y, big: !!(s & 128), hp: 1, hit: -9 }; here.add(id); const hp = (s & 127) / 127; if (hp < c.hp) c.hit = this.time; c.hp = hp; c.tx = x; c.ty = y; this.things.set(id, c); } for (const id of [...this.things.keys()]) if (!here.has(id)) this.things.delete(id);
    const move = u8(), bx = u16(), by = u16(), bh = u16() / 65535, ba = u8() / 255 * TAU, level = u8(); if (move) { const boss = this.boss ??= { x: bx, y: by, hp: 1, hit: -9 }; if (bh < boss.hp) boss.hit = this.time; const name = ['enter', 'rest', 'slam', 'spin', 'jump', 'spawn'][move - 1]; if (name !== boss.move) { boss.move = name; boss.since = this.time; } Object.assign(boss, { tx: bx, ty: by, hp: bh, ta: ba, level }); boss.a ??= ba; } else this.boss = null;
    const flying = new Set(); for (let n = u8(); n--;) { const id = u8(), x = u16(), y = u16(), kind = u8() ? 'ball' : 'rain', team = u8(), s = this.specials.get(id) || { id, x, y, kind, team, roll: 0 }; s.tx = x; s.ty = y; flying.add(id); this.specials.set(id, s); } for (const id of [...this.specials.keys()]) if (!flying.has(id)) this.specials.delete(id);
    for (let n = u8(); n--;) { const s = u8(), x = u8(), y = u8(); this.stamp(x, y, s & 31, s >> 5); }
  }
  stamp(x2, y2, size, team) { R.stamp(this.grid, this.map.wall, x2, y2, size, team); this.splats.push(x2, y2, size, team); }
  heard(type, d) {
    if (type === 'heroes') this.names(d); if (type === 'drops') { const old = new Set(this.drops.map(x => x.id)); this.drops = d; if (d.some(x => !old.has(x.id))) this.tell('newDrops', {}); }
    if (type === 'took') { const drop = this.drops.find(x => x.id === d.id); this.drops = this.drops.filter(x => x.id !== d.id); if (drop) this.tell('took', { ...drop, by: d.by, mine: d.by === this.me?.id }); }
    if (type === 'pop') this.tell('pop', { ...d, mine: d.by === this.me?.id }); if (type === 'special') { const h = this.heroes.get(d.by); this.tell('special', { ...d, mine: h?.mine }); }
    if (type === 'warn') { this.warns.push({ ...d, from: this.time, at: this.time + d.wait }); this.tell('warn', d); } if (type === 'spin') { this.spin = { arms: d.arms, a: d.a, until: this.time + d.wait }; this.tell('spin', d); } if (type === 'jump') { if (this.boss) this.boss.jump = { x: this.boss.x, y: this.boss.y, tx: d.x, ty: d.y, from: this.time, wait: d.wait }; this.tell('bossJump', d); }
    if (type === 'event') { if (d.zones) this.zones = d.zones.map(z => ({ ...z, until: d.until })); if (d.kind === 'rush') { this.double = true; this.flood = d.until; if (this.me) this.me.ink = 100; } if (d.kind === 'boss') this.warns = []; this.tell('event', d); }
    if (type === 'won') { this.zones = this.zones.filter(z => z.x !== d.x || z.y !== d.y); this.tell('won', d); } if (type === 'bossOver') { this.warns = []; this.spin = null; this.tell('bossOver', d); }
    if (type === 'out') { const h = this.heroes.get(d.id); if (h) h.down = true; if (h?.mine && this.me) { this.me.down = true; this.sent = []; } this.tell('out', { ...d, mine: !!h?.mine, byMe: !!this.me && d.by === this.me.id }); }
    if (type === 'back') { const h = this.heroes.get(d.id); if (h) { h.down = false; h.snaps = []; if (!h.mine) { h.x = d.x; h.y = d.y; } } if (h?.mine) { Object.assign(this.me, { x: d.x, y: d.y, down: false, leap: 0, vx: 0, vy: 0 }); this.tell('back', {}); } }
    if (type === 'push' && this.me?.id === d.id) { this.me.x = d.x; this.me.y = d.y; this.me.leap = 0; this.tell('push', {}); } if (type === 'bump') { const h = this.heroes.get(d.id); this.tell('bump', { x: h?.x, y: h?.y, mine: !!h?.mine }); }
  }

  // ---------------------------------------------------------------- the pupil's own hero
  /** The nearest thing worth shooting that is not behind a wall. */
  aimFor(reach) {
    const me = this.me; let best = null, near = (reach * CELL * 1.08) ** 2; const arc = R.WEAPONS[me.weapon].arc;
    const look = (x, y, r) => { const d = Math.max(0, Math.hypot(x - me.x, y - me.y) - r) ** 2; if (d < near) { const a = Math.atan2(y - me.y, x - me.x), far = Math.hypot(x - me.x, y - me.y); if (!arc) for (let k = 30; k < far - r; k += 20) if (R.blocked(this.map.wall, me.x + Math.cos(a) * k, me.y + Math.sin(a) * k)) return; near = d; best = { a, far: far / CELL }; } };
    for (const h of this.heroes.values()) if (!h.mine && h.team !== me.team && !h.down && !h.asking && !h.shield && !(h.swim && Math.hypot(h.x - me.x, h.y - me.y) > 200)) look(h.x, h.y, HERO); for (const c of this.things.values()) look(c.x, c.y, 30); if (this.boss && this.boss.move !== 'jump') look(this.boss.x, this.boss.y, R.BOSS.r); return best;
  }
  step(dt, input) {
    this.t = this.time; this.others(dt); const me = this.me; if (me) { this.buffs(); if (!me.down && !me.asking && !this.frozen) this.walk(dt, input); else me.moving = me.fire = me.swim = false; } this.fly(dt);
    this.warns = this.warns.filter(w => w.at > this.t - .1); if (this.spin && this.t > this.spin.until) this.spin = null; if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 2.4);
  }
  walk(dt, input) {
    const me = this.me, gun = this.gear(), t = this.t; me.tokens = Math.min(1.6, me.tokens + dt * gun.rate);
    if (me.leap) { const k = clamp(1 - (me.leap - t) / R.PAD_TIME, 0, 1); me.x = me.lx + (me.tx - me.lx) * k; me.y = me.ly + (me.ty - me.ly) * k; me.lift = Math.sin(k * Math.PI) * 130; if (k >= 1) { me.leap = me.lift = 0; this.tell('land', {}); } me.fire = me.swim = false; return; }
    const ground = this.grid[R.cellAt(me.x, me.y)], walking = Math.hypot(input.x, input.y) > .08; let fire = input.fire, target = null; me.lift = 0;
    if (input.aim !== null && input.aim !== undefined) { if (this.touchAim || input.fire || input.pixels) me.a = input.aim; } else if (fire && (target = this.aimFor(gun.reach)) && me.weapon !== 'roller') me.a = target.a; else if (walking) me.a = Math.atan2(input.y, input.x);
    if (me.weapon === 'roller' && walking && (input.aim === null || input.aim === undefined)) me.a = Math.atan2(input.y, input.x);
    const dry = me.ink < Math.min(gun.cost, 2) && !(this.flood > t); if (fire && dry) { this.dry = (this.dry || 0) + dt; if (!this.toldDry) { this.toldDry = true; this.tell('dry', {}); } fire = false; } else if (!input.fire) this.dry = 0; if (!dry) this.toldDry = false;
    if (fire) this.lastFire = t; me.fire = fire; const swim = me.swim = !fire && walking && ground === me.team && t - (this.lastFire || -9) > .35; const v = R.pace(me, ground, me), x0 = me.x, y0 = me.y;
    if (ground && ground !== me.team && walking && !(this.stuck > t)) { this.stuck = t + 6; this.tell('sticky', {}); }
    const k = Math.min(1, dt * 14); me.vx += (input.x * v - me.vx) * k; me.vy += (input.y * v - me.vy) * k; let dx = me.vx * dt, dy = me.vy * dt; const belt = R.beltAt(this.map.belts, me.x, me.y); if (belt) { dx += belt[4] * R.BELT_SPEED * dt; dy += belt[5] * R.BELT_SPEED * dt; if (!me.onBelt) this.tell('belt', {}); } me.onBelt = !!belt;
    const p = R.slide(this.map.wall, me.x, me.y, dx, dy); me.x = p.x; me.y = p.y; me.moving = Math.hypot(me.x - x0, me.y - y0) / dt; me.gone = (me.gone || 0) + Math.hypot(me.x - x0, me.y - y0);
    const pad = this.map.pads.find(q => (q.x - me.x) ** 2 + (q.y - me.y) ** 2 < 40 ** 2); if (pad && t > me.pad) { const to = R.leap(this.map, pad); Object.assign(me, { leap: t + R.PAD_TIME, pad: t + 2.2, lx: me.x, ly: me.y, tx: to.x, ty: to.y }); this.tell('leap', {}); }
    if (R.level(me, 'trail') && ground !== me.team && this.t - (this.printed || 0) > .1) { this.printed = this.t; this.stamp(R.half(me.x), R.half(me.y), R.sizeOf(.9), me.team); }
    if (me.weapon === 'roller') { if (fire) { const gone = Math.hypot(me.x - x0, me.y - y0); this.rolled = (this.rolled || 0) + gone; if (!(this.flood > t)) me.ink = Math.max(0, me.ink - gone / CELL * gun.cost); if (this.rolled > 16) { this.rolled = 0; for (const s of R.rollerSpots(me.x, me.y, me.a, gun.rad)) if (!R.blocked(this.map.wall, s.x, s.y)) this.stamp(R.half(s.x), R.half(s.y), R.sizeOf(s.rad), me.team); this.tell('rolling', {}); } } return; }
    if (fire && me.tokens >= 1) {
      me.tokens = Math.max(0, me.tokens - 1); if (!(this.flood > t)) me.ink = Math.max(0, me.ink - gun.cost); const a = +(me.a + (Math.random() - .5) * 2 * (gun.spread || 0)).toFixed(3), x = Math.round(me.x + Math.cos(a) * 22), y = Math.round(me.y + Math.sin(a) * 22), sx = R.blocked(this.map.wall, x, y) ? Math.round(me.x) : x, sy = sx === x ? y : Math.round(me.y);
      const far = +(gun.arc ? clamp(target ? target.far : input.pixels ? input.pixels / (this.zoom || 1) / CELL : gun.reach * clamp(input.far, .35, 1), gun.near, gun.reach) : gun.reach).toFixed(2); this.sent.push([sx, sy, a, far]); this.launch(me, gun, sx, sy, a, far, true); me.kick = t; this.tell('fire', { weapon: me.weapon });
    }
  }
  launch(hero, gun, x, y, a, far, mine) { for (const turn of gun.fan || [0]) { const way = R.flight(this.map, gun, x, y, a + turn, far); this.shots.push({ team: hero.team, x0: x, y0: y, x, y, a: a + turn, far: way.far, d: 0, speed: gun.speed, arc: gun.arc, rad: gun.rad, drip: gun.drip, dripAt: gun.dripAt, mine, z: 0 }); } }
  fly(dt) {
    for (const s of this.shots) {
      s.d = Math.min(s.far, s.d + s.speed * dt); s.x = s.x0 + Math.cos(s.a) * s.d; s.y = s.y0 + Math.sin(s.a) * s.d; s.z = s.arc ? Math.sin(s.d / s.far * Math.PI) * Math.min(150, s.far * .42) : 0;
      if (s.mine && s.drip && !s.dripped && s.d >= s.far * s.dripAt) { s.dripped = true; const d = s.far * s.dripAt; this.stamp(R.half(s.x0 + Math.cos(s.a) * d), R.half(s.y0 + Math.sin(s.a) * d), R.sizeOf(s.drip), s.team); }
      if (!s.arc) { let met = null; for (const h of this.heroes.values()) if (h.team !== s.team && !h.down && !h.leap && !(h.mine && !this.me) && (h.x - s.x) ** 2 + (h.y - s.y) ** 2 < 40 ** 2) met = h; for (const c of this.things.values()) if ((c.x - s.x) ** 2 + (c.y - s.y) ** 2 < (c.big ? 60 : 44) ** 2) met = c; if (this.boss && this.boss.move !== 'jump' && (this.boss.x - s.x) ** 2 + (this.boss.y - s.y) ** 2 < 108 ** 2) met = this.boss; if (met) { s.done = true; this.tell('hit', { x: s.x, y: s.y, team: s.team, mine: s.mine, on: met === this.boss ? 'boss' : 'body', shield: met.shield }); continue; } }
      if (s.d >= s.far) { s.done = true; if (s.mine) this.stamp(R.half(s.x), R.half(s.y), R.sizeOf(s.rad), s.team); this.tell('splash', { x: s.x, y: s.y, team: s.team, mine: s.mine, big: !!s.arc }); }
    }
    this.shots = this.shots.filter(s => !s.done);
  }
  others(dt) {
    const at = performance.now() - this.base - SEEN_BEHIND, k = Math.min(1, dt * 9);
    for (const h of this.heroes.values()) {
      if (h.mine) { const me = this.me; Object.assign(h, { x: me.x, y: me.y, a: me.a, fire: me.fire, swim: me.swim, asking: me.asking, down: me.down, shield: me.shield, big: me.big, fast: me.fast, leap: me.leap, lift: me.lift, moving: me.moving, ink: me.ink }); continue; }
      const s = h.snaps; if (!s.length) continue; let i = s.length - 1; while (i > 0 && s[i].t > at) i--; const p = s[i], q = s[i + 1], x = h.x, y = h.y; if (q) { const m = clamp((at - p.t) / (q.t - p.t), 0, 1); h.x = p.x + (q.x - p.x) * m; h.y = p.y + (q.y - p.y) * m; h.a = lerpAngle(p.a, q.a, m); } else { h.x += (p.x - h.x) * k; h.y += (p.y - h.y) * k; h.a = lerpAngle(h.a, p.a, k); }
      h.moving = h.moving * .8 + Math.hypot(h.x - x, h.y - y) / Math.max(dt, .001) * .2; h.lift = h.leap ? Math.min(110, (h.lift || 0) + dt * 420) : Math.max(0, (h.lift || 0) - dt * 520);
      if (h.fire && !h.down && h.weapon !== 'roller' && this.time > h.next) { const gun = R.WEAPONS[h.weapon]; h.next = this.time + 1 / gun.rate; h.kick = this.time; this.launch(h, gun, h.x + Math.cos(h.a) * 22, h.y + Math.sin(h.a) * 22, h.a + (Math.random() - .5) * .18, gun.arc ? gun.reach * .8 : gun.reach, false); this.tell('others', { weapon: h.weapon, x: h.x, y: h.y }); }
    }
    for (const c of this.things.values()) { const m = Math.min(1, dt * 7); c.x += (c.tx - c.x) * m; c.y += (c.ty - c.y) * m; } for (const s of this.specials.values()) { const m = Math.min(1, dt * 9); s.roll += Math.hypot(s.tx - s.x, s.ty - s.y) * m; s.x += (s.tx - s.x) * m; s.y += (s.ty - s.y) * m; }
    const b = this.boss; if (b) { b.a = lerpAngle(b.a, b.ta, Math.min(1, dt * 8)); b.lift = 0; if (b.jump) { const m = clamp((this.time - b.jump.from) / b.jump.wait, 0, 1); b.x = b.jump.x + (b.jump.tx - b.jump.x) * m; b.y = b.jump.y + (b.jump.ty - b.jump.y) * m; b.lift = Math.sin(m * Math.PI) * 330; if (m >= 1) { b.jump = null; b.x = b.tx = b.x; this.tell('bossLand', { x: b.x, y: b.y }); } } else { b.x += (b.tx - b.x) * k; b.y += (b.ty - b.y) * k; } }
  }
  /** What this device tells the server. */
  report() { const me = this.me; return [Math.round(me.x), Math.round(me.y), +me.a.toFixed(3), (me.fire ? 1 : 0) | (me.swim ? 2 : 0) | (me.asking ? 4 : 0) | (me.leap ? 8 : 0), this.sent.splice(0, 6)]; }
  share(team) { return this.count[team] / this.map.open; }
}
