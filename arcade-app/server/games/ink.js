'use strict';

// 墨彩大作戰: one battle kept on the server. Devices steer their own hero and tell the server where they are and what
// they shot; paint, hits, the monster, computer players and points are decided here. Numbers and maps: ink-rules.js.
const R = require('./ink-rules');
const { drive } = require('./ink-bots');
const { W, H, CELL, HERO, TAU, MONSTER, TEAMS, WEAPONS, SPECIALS, CARDS, PER_TEAM, BOSS, EVENTS, clamp } = R;
const POINTS = { answer: [110, 75, 40], out: 25, blot: 15, drop: 10, zone: 60, boss: 250 };
const DROPS = ['fast', 'big', 'star', 'ink'], BLOTS = 6;
const num = (v, low, high) => { const n = Number(v); return Number.isFinite(n) ? clamp(n, low, high) : low; };
const far2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const pick = list => list[Math.floor(Math.random() * list.length)];

class Battle {
  constructor(settings) {
    this.map = R.layout(R.MAPS[settings.map] ? settings.map : pick(Object.keys(R.MAPS)), R.SIZES[settings.size] ? settings.size : 'l', this.teams = PER_TEAM[settings.teams] ? Number(settings.teams) : 2); this.w = this.map.w * CELL; this.h = this.map.h * CELL;
    this.grid = new Uint8Array(W * H); this.count = new Uint16Array(MONSTER + 1); this.heroes = new Map(); this.byKey = new Map(); this.nextId = 1; this.nextThing = 1;
    this.t = 0; this.seq = 0; this.stamps = []; this.news = []; this.shots = []; this.specials = []; this.blots = []; this.drops = []; this.zones = []; this.warns = []; this.boss = null; this.plan = []; this.out = []; this.double = false; this.flood = 0; this.nextDrop = 9; this.nextBlot = 22; this.length = 600; this.bosses = 0; this.live = false;
    for (let t = 1; t <= this.teams; t++) this.disc(this.map.bases[t].x, this.map.bases[t].y, 4.6, t);
    this.stamps = [];
  }
  say(event, data) { this.out.push([event, data]); }

  // ---------------------------------------------------------------- heroes
  hero(key, name, team, bot) {
    const base = this.map.bases[team], hero = { id: this.nextId++, key, name, bot, team, look: Math.floor(Math.random() * R.HERO_LOOKS), weapon: 'spray', special: 'rain', x: base.x, y: base.y, a: Math.atan2(this.h / 2 - base.y, this.w / 2 - base.x), hp: 100, ink: 100, stars: 0, cards: {}, offer: [], owed: 0, rights: 0, away: !bot,
      powerUntil: 0, goldUntil: 0, fastUntil: 0, bigUntil: 0, shieldUntil: 0, downUntil: 0, hurtAt: -9, asking: false, fire: false, swim: false, tokens: 2, allow: 400, seenAt: -9, painted: 0, stolen: 0, outs: 0, downs: 0, dealt: 0, score: 0, hitAt: new Map() };
    while (this.heroes.has(hero.id)) hero.id = this.nextId++; if (this.nextId > 250) this.nextId = 1;
    this.heroes.set(hero.id, hero); this.byKey.set(key, hero); this.settle(hero); return hero;
  }
  side(team) { return [...this.heroes.values()].filter(h => h.team === team); }
  people(team) { return this.side(team).filter(h => !h.bot).length; }
  /** A pupil who comes after the start takes a computer player's place; a full team gets help on the other side instead. */
  enlist(key, name, team) {
    const bot = this.side(team).find(h => h.bot); if (bot) this.dismiss(bot);
    const hero = this.hero(key, name, team, false); if (this.live) { this.fill(); this.say('ink:heroes', this.roll()); } return hero;
  }
  dismiss(hero) { this.heroes.delete(hero.id); this.byKey.delete(hero.key); }
  settle(hero) { const base = this.map.bases[hero.team], n = this.side(hero.team).indexOf(hero), a = n * 2.4, d = Math.min(130, 26 + n * 9); Object.assign(hero, { x: base.x + Math.cos(a) * d, y: base.y + Math.sin(a) * d }); }
  /** Computer players make every team as large as the largest. */
  fill() {
    const size = Math.max(PER_TEAM[this.teams], ...Array.from({ length: this.teams }, (_, i) => this.side(i + 1).length)), names = [['小墨', 'Inky'], ['阿彩', 'Hue'], ['點點', 'Dot'], ['蠟筆', 'Crayon'], ['泡泡', 'Bubbles'], ['小刷', 'Brushy'], ['色色', 'Tint'], ['噴噴', 'Spritz'], ['水水', 'Splash'], ['畫畫', 'Doodle'], ['圓圓', 'Dab'], ['光光', 'Glint']];
    for (let t = 1; t <= this.teams; t++) for (let i = this.side(t).length; i < size; i++) { const n = this.bots = (this.bots || 0) + 1, hero = this.hero(`bot-${n}`, names[(n - 1) % names.length], t, true); hero.weapon = Object.keys(WEAPONS)[(i + t) % 4]; hero.special = Object.keys(SPECIALS)[(i * 2 + t) % 3]; hero.look = (i * 2 + t) % R.HERO_LOOKS; }
  }
  /** Everybody is here: the last places are filled and all stand ready. */
  begin(length) { this.schedule(length); this.fill(); for (const hero of this.heroes.values()) { this.settle(hero); hero.hp = R.healthOf(hero); } this.live = true; }
  roll() { return [...this.heroes.values()].map(h => ({ id: h.id, key: h.bot ? null : h.key, name: h.name, team: h.team, look: h.look, weapon: h.weapon, bot: h.bot })); }
  now(hero) { hero.power = hero.powerUntil > this.t; hero.big = hero.bigUntil > this.t || hero.goldUntil > this.t; hero.fast = hero.fastUntil > this.t; return hero; }
  safe(hero) { return hero.downUntil || hero.asking || hero.shieldUntil > this.t; }

  // ---------------------------------------------------------------- paint
  /** cells: the radius. owner earns a point for every cell that changes to the team's colour. */
  paint(x, y, cells, team, owner) {
    const x2 = R.half(x), y2 = R.half(y), size = R.sizeOf(cells); let won = 0;
    R.stamp(this.grid, this.map.wall, x2, y2, size, team, (at, before) => { this.count[before]--; this.count[team]++; won++; if (owner && before && before !== MONSTER) owner.stolen++; });
    if (this.stamps.length < 900) this.stamps.push(team << 5 | size, x2, y2);
    if (owner && won && !owner.away) { owner.painted += won; this.award(owner, won * (owner.powerUntil > this.t ? 2 : 1)); }
    return won;
  }
  disc(x, y, cells, team) { this.paint(x, y, cells, team, null); }
  /** While a computer player stands in for a pupil who left, the team gains and the pupil does not. */
  gone(hero, away) { if (away === !!hero.away) return; hero.away = away; if (away) hero.kept = hero.ink; else { hero.ink = Math.min(hero.ink, hero.kept ?? hero.ink); hero.asking = false; } }
  award(hero, points) { if (!hero.away) hero.score += points * (this.double ? 2 : 1); }
  share(team) { return this.count[team] / this.map.open; }
  /** The team furthest behind paints a little wider, so a class game stays close. */
  behind(team) { if (this.t < 60) return false; let best = 0; for (let t = 1; t <= this.teams; t++) best = Math.max(best, this.count[t]); return this.count[team] < best * .72; }

  // ---------------------------------------------------------------- shooting
  gear(hero) { const gun = R.gear(this.now(hero)); gun.rad *= R.breadth(hero.team, this.teams, this.behind(hero.team)); return gun; }
  shoot(hero, x, y, a, reach, late = .05) {
    if (hero.downUntil || hero.asking || !WEAPONS[hero.weapon].rate) return false; const gun = this.gear(hero);
    // A device counts its own ink, so the tank here may run a few points short, but no further.
    if (hero.tokens < 1 || (hero.ink - gun.cost < -4 && !this.flood)) return false;
    hero.tokens--; if (!this.flood) hero.ink -= gun.cost;
    const len = gun.arc ? clamp(reach || gun.reach, gun.near, gun.reach) : gun.reach;
    for (const turn of gun.fan || [0]) { const way = R.flight(this.map, gun, x, y, a + turn, len); this.shots.push({ hero, team: hero.team, gun, x, y, a: a + turn, d: 0, far: way.far, late, hit: false }); }
    return true;
  }
  fly(dt) {
    for (const s of this.shots) {
      const go = s.gun.speed * (dt + s.late); s.late = 0; const steps = Math.max(1, Math.ceil(go / 26));
      for (let i = 0; i < steps && !s.done; i++) {
        s.d = Math.min(s.far, s.d + go / steps); const x = s.x + Math.cos(s.a) * s.d, y = s.y + Math.sin(s.a) * s.d;
        if (s.gun.drip && !s.dripped && s.d >= s.far * s.gun.dripAt) { s.dripped = true; const d = s.far * s.gun.dripAt; this.paint(s.x + Math.cos(s.a) * d, s.y + Math.sin(s.a) * d, s.gun.drip, s.team, s.hero); }
        if (!s.gun.arc) { const met = this.meet(x, y, 14, s.team); if (met) { this.harm(met, s.gun.dmg, s.hero); s.done = true; this.paint(x, y, s.gun.rad * .8, s.team, s.hero); break; } }
        if (s.d >= s.far) { s.done = true; this.paint(x, y, s.gun.rad, s.team, s.hero); if (s.gun.arc) this.blast(x, y, (s.gun.rad + .3) * CELL, s.gun.dmg, s.hero, s.team); }
      }
    }
    this.shots = this.shots.filter(s => !s.done);
  }
  /** Whoever a shot of this team touches at a place. */
  meet(x, y, r, team) {
    for (const h of this.heroes.values()) if (h.team !== team && !h.downUntil && !h.leap && (h.x - x) ** 2 + (h.y - y) ** 2 < (HERO + r) ** 2) return h;
    for (const b of this.blots) if ((b.x - x) ** 2 + (b.y - y) ** 2 < (b.r + r) ** 2) return b;
    const b = this.boss; if (b && !b.air && b.move !== 'enter' && (b.x - x) ** 2 + (b.y - y) ** 2 < (BOSS.r + r) ** 2) return b;
    return null;
  }
  blast(x, y, r, dmg, by, team) { for (const target of [...this.heroes.values(), ...this.blots, this.boss]) if (target && target.team !== team && !(target.downUntil || target.leap || target.air) && (target.x - x) ** 2 + (target.y - y) ** 2 < (r + (target.r || HERO) * .7) ** 2) this.harm(target, dmg, by); }
  harm(target, dmg, by) {
    if (target === this.boss) { target.hp -= dmg; target.dealt[by.team] = (target.dealt[by.team] || 0) + dmg; by.dealt += dmg; target.by.set(by, (target.by.get(by) || 0) + dmg); if (target.hp <= 0) this.fell(); return; }
    if (target.blot) { target.hp -= dmg; target.hurt = this.t; if (target.hp <= 0) { this.blots = this.blots.filter(b => b !== target); this.paint(target.x, target.y, target.big ? 4.6 : 3.2, by.team, by); this.award(by, POINTS.blot * (target.big ? 2 : 1)); this.say('ink:pop', { x: Math.round(target.x), y: Math.round(target.y), team: by.team, by: by.id, big: target.big }); } return; }
    if (this.safe(target) || R.baseAt(this.map, target.x, target.y, this.teams) === target.team) return;
    target.hp -= dmg; target.hurtAt = this.t; if (target.hp <= 0) this.wash(target, by);
  }
  wash(target, by) {
    Object.assign(target, { hp: 0, downUntil: this.t + (target.bot ? 8 : 30), downs: target.downs + 1, fire: false, swim: false });
    if (by) { by.outs++; this.award(by, POINTS.out); const boom = R.level(by, 'boom'); this.paint(target.x, target.y, boom ? 4.6 : 2.4, by.team, by); } else this.disc(target.x, target.y, 2.4, MONSTER);
    this.say('ink:out', { id: target.id, by: by?.id || 0, x: Math.round(target.x), y: Math.round(target.y), team: by ? by.team : MONSTER });
  }
  /** Back to the team's corner. */
  back(hero, ink, shield) { this.settle(hero); Object.assign(hero, { hp: R.healthOf(hero), downUntil: 0, ink: Math.max(hero.ink, ink), shieldUntil: this.t + shield, allow: 400, asking: false }); this.say('ink:back', { id: hero.id, x: Math.round(hero.x), y: Math.round(hero.y) }); }

  // ---------------------------------------------------------------- specials
  special(hero, a) {
    if (hero.downUntil || hero.asking || hero.stars < R.starsFor(hero)) return false; hero.stars -= R.starsFor(hero); const kind = hero.special, spec = SPECIALS[kind], s = { id: this.nextThing++ & 255, kind, hero, team: hero.team, x: hero.x, y: hero.y, a, until: this.t + spec.life, from: this.t, hit: new Map() };
    if (kind === 'rain') { const way = R.flight(this.map, { speed: 1, arc: true }, hero.x, hero.y, a, 6); s.x = way.x; s.y = way.y; }
    if (kind === 'burst') { this.paint(hero.x, hero.y, spec.rad * (this.now(hero).big ? 1.15 : 1), hero.team, hero); for (const h of this.heroes.values()) if (h.team === hero.team && far2(h, hero) < (spec.rad * CELL) ** 2) h.hp = R.healthOf(h);
      for (const h of this.heroes.values()) if (h.team !== hero.team && !this.safe(h) && far2(h, hero) < (spec.rad * CELL + HERO) ** 2) { const d = Math.sqrt(far2(h, hero)) || 1; this.push(h, (h.x - hero.x) / d * 170, (h.y - hero.y) / d * 170); }
      this.blast(hero.x, hero.y, spec.rad * CELL, 62, hero, hero.team); } else this.specials.push(s);
    this.say('ink:special', { id: s.id, by: hero.id, team: hero.team, kind, x: Math.round(s.x), y: Math.round(s.y), a: +a.toFixed(3) }); return true;
  }
  push(hero, dx, dy) { const p = R.slide(this.map.wall, hero.x, hero.y, dx, dy); hero.x = p.x; hero.y = p.y; hero.allow = 60; if (!hero.bot) this.say('ink:push', { id: hero.id, x: Math.round(p.x), y: Math.round(p.y) }); }
  run(dt) {
    for (const s of this.specials) {
      const spec = SPECIALS[s.kind];
      if (s.kind === 'rain') {
        s.x = clamp(s.x + Math.cos(s.a) * spec.speed * dt, 60, this.w - 60); s.y = clamp(s.y + Math.sin(s.a) * spec.speed * dt, 60, this.h - 60);
        for (s.drops = (s.drops || 0) + dt * 13; s.drops >= 1; s.drops--) { const d = Math.sqrt(Math.random()) * spec.rad * CELL, a = Math.random() * TAU, x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d; this.paint(x, y, 1.6, s.team, s.hero); this.blast(x, y, 1.2 * CELL, 24, s.hero, s.team); }
      } else {
        const go = spec.speed * dt, n = Math.ceil(go / 20), r = 60;
        for (let i = 0; i < n; i++) { let dx = Math.cos(s.a), dy = Math.sin(s.a); const x = s.x + dx * go / n, y = s.y + dy * go / n; if (R.blocked(this.map.wall, x + Math.sign(dx) * r, s.y) || x < r || x > this.w - r) dx = -dx; if (R.blocked(this.map.wall, s.x, y + Math.sign(dy) * r) || y < r || y > this.h - r) dy = -dy; s.a = Math.atan2(dy, dx); s.x = clamp(s.x + dx * go / n, r, this.w - r); s.y = clamp(s.y + dy * go / n, r, this.h - r); }
        this.paint(s.x, s.y, spec.rad, s.team, s.hero); for (const target of [...this.heroes.values(), ...this.blots, this.boss]) if (target && target.team !== s.team && !target.downUntil && far2(target, s) < (90 + (target.r || HERO)) ** 2 && !(s.hit.get(target) > this.t)) { s.hit.set(target, this.t + .6); this.harm(target, 80, s.hero); }
      }
    }
    this.specials = this.specials.filter(s => s.until > this.t);
  }

  // ---------------------------------------------------------------- creatures and events
  open(x, y, r = 40) { return !R.blocked(this.map.wall, x - r, y) && !R.blocked(this.map.wall, x + r, y) && !R.blocked(this.map.wall, x, y - r) && !R.blocked(this.map.wall, x, y + r); }
  spot(margin = 8) { for (let i = 0; i < 60; i++) { const { w, h } = this.map, side = margin * w / W, x = (side + Math.random() * (w - side * 2)) * CELL, y = (5 + Math.random() * (h - 10)) * CELL; if (this.open(x, y, 60) && !R.baseAt(this.map, x, y, 4)) return { x, y }; } return { x: this.w / 2, y: this.h / 2 + 260 }; }
  blot(at, big = false) { this.blots.push({ id: this.nextThing++ & 255, blot: true, big, r: big ? 46 : 30, hp: big ? 260 : 75, max: big ? 260 : 75, x: at.x, y: at.y, a: Math.random() * TAU, turn: 0, ate: 0, hurt: -9 }); }
  roam(dt) {
    for (const b of this.blots) {
      if ((b.turn -= dt) < 0) { b.turn = 1.2 + Math.random() * 2; b.a = Math.atan2(this.h / 2 - b.y, this.w / 2 - b.x) + (Math.random() - .5) * 5; }
      const v = (b.big ? 62 : 96) * dt, p = R.slide(this.map.wall, b.x, b.y, Math.cos(b.a) * v, Math.sin(b.a) * v, b.r); if (Math.hypot(p.x - b.x, p.y - b.y) < v * .4 || R.baseAt(this.map, p.x, p.y, this.teams)) { b.a += 2 + Math.random(); b.turn = 1; if (R.baseAt(this.map, p.x, p.y, this.teams)) continue; } b.x = p.x; b.y = p.y;
      if ((b.ate += dt) > .3) { b.ate = 0; if (this.grid[R.cellAt(b.x, b.y)] || Math.random() < .3) this.disc(b.x, b.y, b.big ? 2 : 1.3, 0); }
    }
    if (this.t > this.nextBlot && this.blots.length < BLOTS + Math.floor(this.heroes.size / 10)) { this.nextBlot = this.t + 5; this.blot(this.spot(18), Math.random() < .22 && this.t > this.length * .25); }
    if (this.t > this.nextDrop) { this.nextDrop = this.t + Math.max(5, 13 - this.heroes.size * .25); if (this.drops.length < 8) { const kind = pick(DROPS), p = this.spot(); for (const at of [p, { x: this.w - p.x, y: this.h - p.y }]) this.drops.push({ id: this.nextThing++ & 255, kind, x: Math.round(at.x), y: Math.round(at.y) }); this.say('ink:drops', this.drops); } }
    for (const d of this.drops) for (const h of this.heroes.values()) if (!d.gone && !h.downUntil && !h.asking && far2(h, d) < 58 ** 2) {
      d.gone = true; this.award(h, POINTS.drop); if (d.kind === 'fast') h.fastUntil = this.t + 9; if (d.kind === 'big') h.bigUntil = this.t + 9; if (d.kind === 'ink') h.ink = Math.min(100, h.ink + 35); if (d.kind === 'star') h.stars = Math.min(6, h.stars + 1); this.say('ink:took', { id: d.id, by: h.id, kind: d.kind });
    }
    this.drops = this.drops.filter(d => !d.gone);
    for (const m of this.map.movers) { const at = R.moverAt(m, this.t); if (!m.last || Math.abs(m.last - at.y) > 26) { m.last = at.y; for (const s of [-1, 0, 1]) this.disc(at.x + s * CELL * 1.6, at.y, 1.6, 0); } for (const h of this.heroes.values()) if (!h.downUntil && !h.asking && Math.abs(h.x - at.x) < R.MOVER.w / 2 + HERO && Math.abs(h.y - at.y) < R.MOVER.h / 2 + HERO && !(h.bump > this.t)) { h.bump = this.t + .8; this.push(h, Math.sign(h.x - at.x || 1) * 150, 0); this.say('ink:bump', { id: h.id }); } }
  }
  schedule(length) {
    this.length = length; const at = share => length * share, end = length - 60; this.plan = [[at(.13), 'zone'], [at(.29), 'boss'], [at(.5), 'zones'], [at(.67), 'boss'], [end, 'rush']];
    if (length >= 840) this.plan = [[at(.09), 'zone'], [at(.2), 'boss'], [at(.36), 'zones'], [at(.48), 'boss'], [at(.64), 'zone'], [at(.75), 'boss'], [end, 'rush']];
  }
  event(kind) {
    const cx = this.w / 2, cy = this.h / 2;
    if (kind === 'zones' && this.teams === 3) kind = 'zone';                      // a canvas at the bottom would lie at one team's door
    if (kind === 'zone' || kind === 'zones') { this.zones = (kind === 'zone' ? [[cx, cy]] : [-1, 1].map(s => [cx, cy + s * Math.min(21 * CELL, this.h / 2 - 8 * CELL)])).map(([x, y]) => ({ x, y, r: 5.4 * CELL, until: this.t + EVENTS.zone })); this.say('ink:event', { kind, zones: this.zones.map(({ x, y, r }) => ({ x, y, r })), until: this.t + EVENTS.zone }); }
    if (kind === 'boss' && !this.boss) { const max = Math.round(BOSS.hero * Math.max(6, this.heroes.size) * (1 + this.bosses * .25)); this.bosses++; this.boss = { id: 0, x: cx, y: cy, r: BOSS.r, hp: max, max, move: 'enter', at: this.t + 2.6, a: 0, until: this.t + BOSS.life + 3, dealt: {}, by: new Map(), n: 0, level: this.bosses }; this.say('ink:event', { kind, level: this.bosses }); }
    if (kind === 'rush') { this.double = true; this.flood = this.t + EVENTS.flood; for (const h of this.heroes.values()) h.ink = 100; this.say('ink:event', { kind, until: this.flood }); }
  }
  timed() {
    while (this.plan.length && this.t >= this.plan[0][0]) this.event(this.plan.shift()[1]);
    if (this.flood && this.t > this.flood) this.flood = 0;
    for (const z of this.zones) if (this.t >= z.until) {
      const have = new Array(MONSTER + 1).fill(0); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (((i + .5) * CELL - z.x) ** 2 + ((j + .5) * CELL - z.y) ** 2 < z.r ** 2) have[this.grid[j * W + i]]++;
      let team = 1; for (let t = 2; t <= this.teams; t++) if (have[t] > have[team]) team = t; z.done = true; if (!have[team]) continue;
      for (const h of this.side(team)) { h.stars = Math.min(6, h.stars + 1); h.ink = 100; this.award(h, POINTS.zone); } this.say('ink:won', { kind: 'zone', team, x: z.x, y: z.y }); this.news.push({ type: 'zone', team });
    }
    this.zones = this.zones.filter(z => !z.done);
  }
  warn(x, y, r, wait, dmg, kind) { const w = { x: Math.round(x), y: Math.round(y), r: Math.round(r), at: this.t + wait, dmg }; this.warns.push(w); this.say('ink:warn', { x: w.x, y: w.y, r: w.r, wait, kind }); return w; }
  /** What the monster and its strikes do to a place. */
  strike(x, y, r, dmg) { this.disc(x, y, r / CELL, MONSTER); for (const h of this.heroes.values()) if (!h.leap && !this.safe(h) && far2(h, { x, y }) < (r + HERO * .4) ** 2 && R.baseAt(this.map, h.x, h.y, this.teams) !== h.team) { h.hp -= dmg; h.hurtAt = this.t; if (h.hp <= 0) this.wash(h, null); } }
  fight(dt) {
    for (const w of this.warns) if (this.t >= w.at) { w.done = true; this.strike(w.x, w.y, w.r, w.dmg); } this.warns = this.warns.filter(w => !w.done);
    const b = this.boss; if (!b) return; if (this.t > b.until) { this.boss = null; this.say('ink:bossOver', { team: 0 }); return; }
    const near = [...this.heroes.values()].filter(h => !h.downUntil && !h.asking).sort((p, q) => far2(p, b) - far2(q, b)), angry = b.hp < b.max * .45, quick = (angry ? .75 : 1) * (1 - (b.level - 1) * .08);
    if (b.move === 'spin' && this.t > b.spinFrom) { b.a += dt * (angry ? 1.15 : .85) * b.way; const arms = b.level > 1 ? 3 : 2; for (let k = 0; k < arms; k++) { const a = b.a + k * TAU / arms; for (let d = 130; d < 410; d += 62) { const x = b.x + Math.cos(a) * d, y = b.y + Math.sin(a) * d; if (R.blocked(this.map.wall, x, y)) break; this.disc(x, y, 1, MONSTER); for (const h of this.heroes.values()) if (!this.safe(h) && !h.leap && far2(h, { x, y }) < 52 ** 2 && !(h.spun > this.t)) { h.spun = this.t + .5; h.hp -= 24; h.hurtAt = this.t; if (h.hp <= 0) this.wash(h, null); } } } }
    if (b.move === 'jump' && b.air && this.t >= b.land) { b.air = false; b.x = b.tx; b.y = b.ty; }
    if (this.t < b.at) return;
    if (b.move === 'enter') this.disc(b.x, b.y, 5, MONSTER);
    if (b.move !== 'rest') { b.move = 'rest'; b.at = this.t + 1.5 * quick; return; }
    const moves = BOSS.moves.slice(0, b.level > 1 ? 4 : 3), move = b.move = moves[b.n++ % moves.length];
    if (move === 'slam') { const wait = 1.25 * quick; for (const h of near.filter(h => far2(h, b) < 900 ** 2).slice(0, 3 + Math.floor(this.heroes.size / 6))) this.warn(h.x, h.y, 2.5 * CELL, wait, 48, 'slam'); if (angry) for (let i = 0; i < 3; i++) this.warn(b.x + Math.cos(i * 2.1 + b.n) * 230, b.y + Math.sin(i * 2.1 + b.n) * 230, 2.5 * CELL, wait + .35, 48, 'slam'); b.at = this.t + wait + .5; }
    if (move === 'spin') { b.a = near[0] ? Math.atan2(near[0].y - b.y, near[0].x - b.x) + .9 : 0; b.way = Math.random() < .5 ? 1 : -1; b.spinFrom = this.t + .9; b.at = this.t + 4.6; this.say('ink:spin', { a: b.a, arms: b.level > 1 ? 3 : 2, wait: .9 }); }
    if (move === 'jump') { const to = near.find(h => far2(h, b) < 640 ** 2 && this.open(h.x, h.y, 110) && !R.baseAt(this.map, h.x, h.y, 4)), home = { x: this.w / 2, y: this.h / 2 }, at = to && far2(to, home) < 620 ** 2 ? to : home, wait = 1.5 * quick; b.air = true; b.tx = Math.round(at.x); b.ty = Math.round(at.y); b.land = this.t + wait; this.warn(at.x, at.y, 4.4 * CELL, wait, 66, 'jump'); this.say('ink:jump', { x: b.tx, y: b.ty, wait }); b.at = b.land + .5; }
    if (move === 'spawn') { for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + b.n, p = R.slide(this.map.wall, b.x, b.y, Math.cos(a) * 190, Math.sin(a) * 190, 30); this.blot(p); } b.at = this.t + 1; }
  }
  fell() {
    const b = this.boss; this.boss = null; this.warns = []; const team = Number(Object.entries(b.dealt).sort((p, q) => q[1] - p[1])[0][0]), total = [...b.by.values()].reduce((x, y) => x + y, 0), best = [...b.by].sort((p, q) => q[1] - p[1])[0][0];
    this.disc(b.x, b.y, 12, team); for (const [hero, dealt] of b.by) this.award(hero, Math.round(20 + Math.min(1, dealt / total * 3) * POINTS.boss)); for (const h of this.side(team)) h.stars = Math.min(6, h.stars + 1);
    this.say('ink:bossOver', { team, x: Math.round(b.x), y: Math.round(b.y), by: best.id }); this.news.push({ type: 'boss', team, name: best.name });
  }

  // ---------------------------------------------------------------- one step
  ground(hero, dt) {
    if (hero.downUntil) { if (this.t >= hero.downUntil) this.back(hero, 40, 2); return; }
    const under = this.grid[R.cellAt(hero.x, hero.y)], full = R.healthOf(hero); hero.tokens = Math.min(2.5, hero.tokens + dt * this.gear(hero).rate * 1.12);
    if (under && under !== hero.team && !this.safe(hero) && !hero.leap) { if (hero.hp > 40) hero.hp = Math.max(40, hero.hp - 7 * dt); } else if (this.t - hero.hurtAt > 2.5) hero.hp = Math.min(full, hero.hp + (under === hero.team ? 55 : 22) * dt);
    if (R.baseAt(this.map, hero.x, hero.y, this.teams) === hero.team) hero.hp = Math.min(full, hero.hp + 90 * dt);
    if (hero.leap && this.t > hero.leap) hero.leap = 0;
  }
  /** The big roller paints while it is pushed along. */
  roll2(hero, x0, y0) {
    if (hero.weapon !== 'roller' || !hero.fire || hero.downUntil || hero.asking || hero.leap) return; const gone = Math.hypot(hero.x - x0, hero.y - y0) / CELL, gun = this.gear(hero);
    for (const h of [...this.heroes.values(), ...this.blots, this.boss]) if (h && h.team !== hero.team && !h.downUntil && !h.air && !h.leap && (h.x - hero.x - Math.cos(hero.a) * 40) ** 2 + (h.y - hero.y - Math.sin(hero.a) * 40) ** 2 < (gun.rad * CELL * .62 + (h.r || HERO)) ** 2 && !(hero.hitAt.get(h) > this.t) && hero.ink > 2) { hero.hitAt.set(h, this.t + .42); this.harm(h, gun.dmg, hero); }
    if (gone < .05 || (hero.ink <= 0 && !this.flood)) return; if (!this.flood) hero.ink = Math.max(0, hero.ink - gone * gun.cost);
    for (let n = Math.max(1, Math.ceil(gone / 1.1)), i = 1; i <= n; i++) for (const p of R.rollerSpots(x0 + (hero.x - x0) * i / n, y0 + (hero.y - y0) * i / n, hero.a, gun.rad)) if (!R.blocked(this.map.wall, p.x, p.y)) this.paint(p.x, p.y, p.rad, hero.team, hero);
  }
  prints(hero) { if (R.level(hero, 'trail') && !hero.downUntil && !hero.asking && !hero.leap && this.grid[R.cellAt(hero.x, hero.y)] !== hero.team) this.paint(hero.x, hero.y, .9, hero.team, hero); }
  step(dt) {
    this.t += dt; const order = [...this.heroes.values()]; if (this.turn = !this.turn) order.reverse();       // whoever paints last wins the square, so nobody is always last
    for (const hero of order) { this.ground(hero, dt); if (hero.bot || hero.away) { const x = hero.x, y = hero.y; drive(this, hero, dt); if (!hero.downUntil) { this.carry(hero, dt); this.roll2(hero, x, y); this.prints(hero); } } }
    this.fly(dt); this.run(dt); this.roam(dt); this.timed(); this.fight(dt);
  }
  /** Belts and trampolines, for heroes the server steers. */
  carry(hero, dt) {
    if (hero.leap) { const k = 1 - (hero.leap - this.t) / R.PAD_TIME; if (k < 1) { hero.x = hero.lx + (hero.tx - hero.lx) * k; hero.y = hero.ly + (hero.ty - hero.ly) * k; } return; }
    const belt = R.beltAt(this.map.belts, hero.x, hero.y); if (belt) { const p = R.slide(this.map.wall, hero.x, hero.y, belt[4] * R.BELT_SPEED * dt, belt[5] * R.BELT_SPEED * dt); hero.x = p.x; hero.y = p.y; }
    const pad = this.map.pads.find(p => far2(p, hero) < 40 ** 2); if (pad && !(hero.padAt > this.t)) { const to = R.leap(this.map, pad); Object.assign(hero, { leap: this.t + R.PAD_TIME, padAt: this.t + 2.5, lx: hero.x, ly: hero.y, tx: to.x, ty: to.y }); }
  }

  // ---------------------------------------------------------------- what devices get
  /** One message for the whole room: everybody's place, creatures and new paint. */
  frame() {
    const heroes = [...this.heroes.values()], things = [...this.blots], n = Math.min(255 * 3, this.stamps.length), b = Buffer.allocUnsafe(2 + 4 + 8 + 1 + heroes.length * 8 + 1 + things.length * 6 + 9 + 1 + n + 1 + this.specials.length * 7); let o = 0;
    const u8 = v => { b[o++] = v & 255; }, u16 = v => { b.writeUInt16LE(clamp(Math.round(v), 0, 65535), o); o += 2; }, angle = a => Math.round(((a % TAU) + TAU) % TAU / TAU * 255);
    this.seq = this.seq + 1 & 65535; u16(this.seq); b.writeUInt32LE(Math.round(this.t * 1000), o); o += 4; for (let t = 1; t <= 4; t++) u16(this.count[t]);
    u8(heroes.length); for (const h of heroes) { this.now(h); u8(h.id); u16(h.x); u16(h.y); u8(angle(h.a)); u8((h.fire ? 1 : 0) | (h.swim ? 2 : 0) | (h.asking ? 4 : 0) | (h.downUntil ? 8 : 0) | (h.shieldUntil > this.t ? 16 : 0) | (h.big ? 32 : 0) | (h.fast ? 64 : 0) | (h.leap ? 128 : 0)); u8(clamp(h.hp / R.healthOf(h) * 255, 0, 255)); }
    u8(things.length); for (const c of things) { u8(c.id); u16(c.x); u16(c.y); u8((c.big ? 128 : 0) | Math.round(clamp(c.hp / c.max, 0, 1) * 127)); }
    const boss = this.boss; u8(boss ? 1 + ['enter', 'rest', 'slam', 'spin', 'jump', 'spawn'].indexOf(boss.move) : 0); if (boss) { u16(boss.x); u16(boss.y); u16(boss.hp / boss.max * 65535); u8(angle(boss.a)); u8(boss.level); } else { u16(0); u16(0); u16(0); u16(0); }
    u8(this.specials.length); for (const s of this.specials) { u8(s.id); u16(s.x); u16(s.y); u8(s.kind === 'ball' ? 1 : 0); u8(s.team); }
    u8(n / 3); for (let i = 0; i < n; i++) b[o++] = this.stamps[i]; this.stamps = this.stamps.slice(n);
    return b.toString('base64', 0, o);
  }
  sync(hero) { return { t: Math.round(this.t * 1000), seq: this.seq, map: this.map.id, size: this.map.size, teams: this.teams, grid: Buffer.from(R.pack(this.grid)).toString('base64'), count: [...this.count], heroes: this.roll(), drops: this.drops, zones: this.zones, double: this.double, flood: this.flood, boss: this.boss ? this.boss.level : 0, mine: hero ? this.mine(hero) : null }; }
  mine(h) { return { id: h.id, team: h.team, x: Math.round(h.x), y: Math.round(h.y), hp: Math.round(h.hp), ink: Math.max(0, Math.round(h.ink)), stars: h.stars, cards: h.cards, offer: h.offer, rights: h.rights, score: h.score, painted: h.painted, outs: h.outs, power: Math.max(0, h.powerUntil - this.t), gold: Math.max(0, h.goldUntil - this.t), big: Math.max(0, h.bigUntil - this.t), fast: Math.max(0, h.fastUntil - this.t), shield: Math.max(0, h.shieldUntil - this.t), down: !!h.downUntil, weapon: h.weapon, special: h.special, look: h.look, behind: this.behind(h.team) }; }
  offers(hero) { if (hero.offer.length || !hero.owed) return; const free = Object.keys(CARDS).filter(id => R.level(hero, id) < CARDS[id].most && !(id === 'quick' && hero.weapon === 'roller') && !(id === 'reach' && hero.weapon === 'roller')); hero.offer = []; while (hero.offer.length < 3 && free.length) hero.offer.push(free.splice(Math.floor(Math.random() * free.length), 1)[0]); if (!hero.offer.length) hero.owed = 0; }
  take(hero, id) { if (!hero.offer.includes(id)) return false; hero.cards = { ...hero.cards, [id]: R.level(hero, id) + 1 }; hero.offer = []; hero.owed = Math.max(0, hero.owed - 1); if (id === 'coat') hero.hp += 30; this.offers(hero); return true; }
  /** Every right answer fills the tank, but one found by trying again and again is worth less than one that was known. Putting right an earlier mistake always counts in full. A wrong one gives a little ink, less each time in a row, and nothing when it came before the question could be read. */
  answered(hero, { correct, streak = 0, mended = false, rushed = false }) {
    const down = !!hero.downUntil, before = Math.min(2, hero.misses || 0), tries = mended ? 0 : before; hero.asking = false; hero.misses = correct ? 0 : before + 1;
    if (correct) {
      hero.rights++; hero.stars = Math.min(6, hero.stars + (mended ? 2 : 1)); hero.powerUntil = this.t + [16, 12, 7][tries]; if (streak >= 3) hero.goldUntil = this.t + 14; this.award(hero, POINTS.answer[tries]); if (hero.rights % R.CARD_EVERY === 0) hero.owed++; this.offers(hero);
      if (down) this.back(hero, 100, 4); else { hero.ink = 100; hero.shieldUntil = this.t + (R.level(hero, 'shield') ? 4 : 1.2); }
    } else if (down) this.back(hero, rushed ? 10 : [30, 20, 10][tries], 2); else { hero.ink = Math.min(100, Math.max(0, hero.ink) + (rushed ? 0 : [8, 6, 5][tries])); hero.shieldUntil = this.t + 1; }
  }
}

const battleOf = (shared, player) => shared.battles.get(player.field), heroOf = (shared, player) => battleOf(shared, player)?.byKey.get(player.key);
const mixed = list => list.map(id => [Math.random(), id]).sort((a, b) => a[0] - b[0]).map(([, id]) => id);

module.exports = {
  Battle, PER_TEAM, beat: 125,
  /** One battle for each arena in use; they begin together and never meet. */
  open: () => ({ battles: new Map(), startAt: 0, told: 0 }),
  /** arenas 0: as many as the class needs. The teacher may still change both numbers in the waiting room. */
  fields(settings) { const maps = Object.keys(R.MAPS); return { teams: PER_TEAM[settings.teams] ? Number(settings.teams) : 2, shown: Number(settings.arenas) || 3, auto: !Number(settings.arenas), seats: PER_TEAM, places: R.MAPS[settings.map] ? maps : mixed(maps), fixed: R.MAPS[settings.map] ? settings.map : null }; },
  start(shared, { players }, room) {
    for (const { id, place } of room.fields.list) {
      const here = players().filter(player => player.field === id); if (!here.length) continue;
      const battle = new Battle({ map: place, teams: room.fields.teams, size: R.arenaSize(room.fields.teams, here.length) }); battle.field = id; shared.battles.set(id, battle);
      for (const player of here) battle.hero(player.key, player.name, player.team + 1, false); battle.begin((room.endsAt - room.startedAt) / 1000);
    }
    shared.startAt = room.startedAt;
  },
  tick(shared, api, room) {
    const { now, players, field, send, news } = api, all = players();
    for (const battle of shared.battles.values()) {
      const here = all.filter(player => player.field === battle.field); for (const player of here) { const hero = battle.byKey.get(player.key); if (hero) { battle.gone(hero, !player.connected || now - (hero.heard || shared.startAt) > 9000); hero.name = player.name; } }
      if (now < shared.startAt) continue; const dt = clamp((now - (battle.last ?? now - 125)) / 1000, 0, .5); battle.last = now; const extra = room.endsAt - room.startedAt; if (extra / 1000 > battle.length + 1) { const more = extra / 1000 - battle.length; battle.length += more; for (const p of battle.plan) if (p[1] === 'rush') p[0] += more; }
      for (let left = dt; left > .001; left -= .125) battle.step(Math.min(.125, left));
      field(battle.field, 'game:frame', battle.frame()); for (const [event, data] of battle.out.splice(0)) field(battle.field, event, data); for (const item of battle.news.splice(0)) news({ ...item, field: battle.field });
      const turn = battle.seq % 4; for (const player of here) { const hero = battle.byKey.get(player.key); if (!hero) continue; player.score = Math.round(hero.score); if (hero.id % 4 === turn || hero.urgent) { hero.urgent = false; send(player, 'ink:me', battle.mine(hero)); } }
    }
    if (now - shared.told > 1000) { shared.told = now; api.host(); }
  },
  view: shared => ({ fields: Object.fromEntries([...shared.battles].map(([id, battle]) => [id, { map: battle.map.id, size: battle.map.size, teams: battle.teams, count: [...battle.count], open: battle.map.open, double: battle.double, prizes: battle.prizes }])) }),
  join: () => ({}),
  clean(raw, before, player, room) { const hero = heroOf(room.shared, player); return { score: hero ? Math.round(hero.score) : 0 }; },
  row(state, player, room) { const h = room && heroOf(room.shared, player); return h ? { look: h.look, weapon: h.weapon, painted: h.painted, outs: h.outs, stars: h.stars } : {}; },
  /** [x, y, angle, flags, [[x, y, angle, reach], …]] from one device, several times a second. */
  input(shared, player, body, { send, now }) {
    const battle = battleOf(shared, player), hero = battle?.byKey.get(player.key); if (!hero || !Array.isArray(body)) return; const [x, y, a, flags, shots] = body, x0 = hero.x, y0 = hero.y, dt = clamp((now - (hero.heard || now - 125)) / 1000, 0, 1); hero.heard = now; battle.gone(hero, false);
    hero.a = num(a, -10, 10); hero.asking = !!(flags & 4); hero.leap = flags & 8 ? battle.t + .3 : 0; if (hero.downUntil) return; hero.fire = !!(flags & 1) && !hero.asking && !hero.leap; hero.swim = !!(flags & 2) && !hero.fire;
    // A device may run ahead a little after a slow moment, but not further than a fast hero could have gone.
    hero.allow = Math.min(520, hero.allow + dt * 640); const nx = num(x, HERO, battle.w - HERO), ny = num(y, HERO, battle.h - HERO), gone = Math.hypot(nx - x0, ny - y0);
    if (!hero.asking && gone > 0) { if (gone > hero.allow || (R.blocked(battle.map.wall, nx, ny) && !hero.leap)) send(player, 'ink:push', { id: hero.id, x: Math.round(x0), y: Math.round(y0) }); else { hero.x = nx; hero.y = ny; hero.allow -= gone; } }
    if (Array.isArray(shots)) for (const s of shots.slice(0, 6)) if (Array.isArray(s)) { const sx = num(s[0], 0, battle.w), sy = num(s[1], 0, battle.h); if ((sx - hero.x) ** 2 + (sy - hero.y) ** 2 < 220 ** 2) battle.shoot(hero, sx, sy, num(s[2], -10, 10), num(s[3], 0, 20)); }
    battle.roll2(hero, x0, y0); battle.prints(hero);
  },
  act(shared, player, { type, id, a, weapon, special, look }) {
    const battle = battleOf(shared, player); if (!battle) return {}; const hero = battle.byKey.get(player.key) || battle.enlist(player.key, player.name, player.team + 1);
    if (type === 'sync') { hero.heard = Date.now(); battle.gone(hero, false); return battle.sync(hero); }
    if (type === 'kit') { if (hero.rights === 0 && battle.t < 20 || !hero.kitted) { if (WEAPONS[weapon]) hero.weapon = weapon; if (SPECIALS[special]) hero.special = special; hero.look = clamp(Math.floor(Number(look)) || 0, 0, R.HERO_LOOKS - 1); hero.kitted = true; battle.say('ink:heroes', battle.roll()); } return { mine: battle.mine(hero) }; }
    if (type === 'swap') { if (WEAPONS[weapon] && (hero.downUntil || R.baseAt(battle.map, hero.x, hero.y, battle.teams) === hero.team)) { hero.weapon = weapon; if (SPECIALS[special]) hero.special = special; battle.say('ink:heroes', battle.roll()); } return { mine: battle.mine(hero) }; }
    if (type === 'special') return { done: battle.special(hero, num(a, -10, 10)), mine: battle.mine(hero) };
    if (type === 'card') { battle.take(hero, String(id)); return { mine: battle.mine(hero) }; }
    if (type === 'home') { if (hero.downUntil && battle.t > hero.downUntil - 26) battle.back(hero, 30, 2); return { mine: battle.mine(hero) }; }
    return {};
  },
  answered(shared, player, result, { send }) { const battle = battleOf(shared, player), hero = heroOf(shared, player); if (!hero) return; battle.answered(hero, result); send(player, 'ink:me', battle.mine(hero)); },
  look: (shared, field) => { const battle = shared.battles.get(field) || shared.battles.values().next().value; return battle ? { field: battle.field, ...battle.sync(null) } : null; },
  /** At the end the map decides a real part of the score: a share of what an average pupil of that arena earned. Teams level on paint share a place. */
  close(shared, players) {
    for (const battle of shared.battles.values()) {
      if (battle.prizes) continue; const teams = Array.from({ length: battle.teams }, (_, i) => i + 1).sort((a, b) => battle.count[b] - battle.count[a]), all = [...battle.heroes.values()].filter(h => !h.bot), mean = Math.max(500, all.reduce((sum, h) => sum + h.score, 0) / Math.max(1, all.length)), scale = { 2: [.3, .06], 3: [.3, .15, .05], 4: [.3, .18, .1, .04] }[battle.teams]; battle.prizes = teams.map(t => Math.round(mean / 10 * scale[teams.filter(k => battle.count[k] > battle.count[t]).length]) * 10);
      for (const player of players) { const hero = player.field === battle.field && battle.byKey.get(player.key); if (hero) { hero.score += battle.prizes[teams.indexOf(hero.team)]; player.score = Math.round(hero.score); } }
    }
  },
};
