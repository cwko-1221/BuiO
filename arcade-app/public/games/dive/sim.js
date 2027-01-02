// 深海尋寶隊: the rules of one pupil's dive, with nothing about drawing or pages, so Node can test it.
import { SITES, LAYER, SHIP_X, SHIPS, METRE, ITEMS, RELIC_VALUE, UPGRADES, COSTS, MAX_ENERGY, TOOLS, LIFE, BOSSES, BOSS, SCRAPE, STAGE, BOSS_STAGE, MISSIONS, VAULTS, LOCKS, TANKS, MENDED, CANNON, TORPEDO_WAIT, REFILLS, HOMING, ROW, SOS, GIANT, PERK, CARDS, DASH, COMBO, EVENTS, RELIC_AT, WEAPONS, GUARDS, ARMOURY } from './content.js';

const RADIUS = 36, DOCK_Y = 74, AIR_RATE = [1, 1.15, 1.3], FIGHT_REFILL = .35, POCKET = 8, POCKET_WAIT = 26, SPOT_WAIT = 16, STOCK = 30;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const layerOf = y => clamp(Math.floor(y / LAYER), 0, 2);
export function randomFrom(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/** The sea bed of a site: how far any point is from rock (negative inside it). */
export class SeaBed {
  constructor(data) {
    this.data = data; this.grid = new Int8Array(data.cols * data.rows);
    const text = atob(data.grid); for (let i = 0; i < text.length; i++) this.grid[i] = text.charCodeAt(i) << 24 >> 24;
  }
  far(x, y) {
    const { cell, cols, rows, unit } = this.data, gx = clamp(x / cell - .5, 0, cols - 1.001), gy = clamp(y / cell - .5, 0, rows - 1.001), i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j, g = this.grid, k = j * cols + i;
    return unit * ((g[k] * (1 - fx) + g[k + 1] * fx) * (1 - fy) + (g[k + cols] * (1 - fx) + g[k + cols + 1] * fx) * fy);
  }
  away(x, y) { const dx = this.far(x + 12, y) - this.far(x - 12, y), dy = this.far(x, y + 12) - this.far(x, y - 12), l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; }
  clear(x1, y1, x2, y2, room = 8) { const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 24); for (let i = 1; i <= n; i++) if (this.far(x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n) < room) return false; return true; }
}

export class Dive {
  constructor({ site = 'reef', data, seed = 1, save = null, seconds = 600, team = 0 }) {
    this.home = SHIPS[team] || SHIPS[0];
    this.site = site; this.rules = SITES[site]; this.bed = new SeaBed(data); this.data = data; this.r = randomFrom(seed); this.seconds = seconds;
    this.events = []; this.t = 0; this.frozen = false; this.tide = null;
    Object.assign(this, { phase: 'ship', x: this.home, y: 56, vx: 0, vy: 0, face: 1, prep: 1, air: 0, bestHaul: 0, reload: 0, hearts: 3, energy: 2, cargo: [], coins: 0, score: 0, dives: 0, deepest: 0, streak: 0, correct: 0, up: Object.fromEntries(Object.keys(UPGRADES).map(k => [k, 0])), found: {}, relics: {}, bosses: 0, chased: 0, refills: 0, reserve: false, sos: null, mates: false, giant: null, call: null, cards: {}, offer: null, dash: 0, dashWait: 0, dashX: 1, dashY: 0, combo: 0, comboT: 0, event: null, golds: [], drones: [], guard: 0, arms: { harpoon: 0, missile: 0, ink: 0, net: 0 }, guards: { decoy: 0, mirror: 0 }, armed: 'harpoon', armWait: 0, rivals: [], shotsIn: [], robbed: 0, looted: 0,
      missions: 0, done: [], inv: 0, shield: 0, slow: 0, blind: 0, sonar: 0, sonarX: 0, sonarY: 0, launchAt: 0, lift: null, warned: 0, trip: null, lastSite: site });
    if (save) this.restore(save);
    this.hearts = Math.min(this.hearts, this.stat('hull')); if (this.phase === 'ship') this.hearts = this.stat('hull');
    this.mission ??= this.pickMission();
    this.fill(); if (save?.v === 1) this.refill(save);
    if (this.fell) this.rise(this.fell);                              // it broke down while the page was closed
    if (this.phase === 'lift') this.dock(this.fell || save.how);                  // it was already on its way up
  }
  // ------------------------------------------------------------------ keeping a game
  save() { const keep = {}; for (const k of ['site', 'phase', 'x', 'y', 'prep', 'scrape', 'air', 'hearts', 'energy', 'cargo', 'coins', 'score', 'dives', 'deepest', 'streak', 'correct', 'up', 'found', 'relics', 'bosses', 'chased', 'missions', 'done', 'mission', 'bestHaul']) keep[k] = this[k];
    keep.refills = this.refills; keep.cards = this.cards; keep.offer = this.offer; for (const k of ['arms', 'guards', 'armed', 'robbed', 'looted']) keep[k] = this[k]; keep.reserve = this.reserve; const wait = at => Math.max(0, Math.round(at - this.t)), b = this.boss; return { v: 1, ...keep, how: this.lift?.how ?? this.sos?.how, boss: { hp: b.hp, rest: b.state === 'down' ? wait(b.backAt) : 0 }, chests: this.chests.map(c => [c.state === 'open' ? wait(c.backAt) + 1 : 0, c.done]) }; }
  /** What stays used up after coming back, so reloading never fills the sea again. */
  refill({ site, boss, chests }) {
    if (site !== this.site) return;
    if (boss) { this.boss.hp = clamp(Number(boss.hp) || this.boss.max, 1, this.boss.max); if (boss.rest) Object.assign(this.boss, { state: 'down', hp: 0, backAt: this.t + boss.rest }); }
    (chests || []).forEach(([open, done], i) => { const c = this.chests[i]; if (!c) return; c.done = done || 0; if (open) Object.assign(c, { state: 'open', backAt: this.t + open, relic: null }); });
  }
  restore(save) {
    if (save?.v !== 1) return;
    const { site, how, boss, chests, ...rest } = save; Object.assign(this, JSON.parse(JSON.stringify(rest)));
    if (this.phase === 'sos') { this.phase = 'dive'; this.fell = how || 'hull'; }
    if (site !== this.site || !['dive', 'lift'].includes(this.phase)) Object.assign(this, { phase: 'ship', x: this.home, y: 56, cargo: [] }); else this.inv = 3;
  }
  /** An upgrade's number with this dive's cards on top. */
  stat(name) { const n = UPGRADES[name].steps[this.up[name]]; return name === 'engine' ? n * (1 + .3 * this.card('swift')) : name === 'claw' ? n * (1 + .7 * this.card('magnet')) : name === 'hull' ? Math.max(1, n - this.card('gambler')) : n; }
  card(name) { return this.cards[name] || 0; }
  /** Three cards to choose from, never one that is already full. */
  deal() { const free = Object.keys(CARDS).filter(id => this.card(id) < CARDS[id].most).map(id => [this.r() + (this.card(id) ? -.15 : 0), id]).sort((a, b) => b[0] - a[0]); this.offer = free.length >= 3 ? free.slice(0, 3).map(c => c[1]) : null; if (this.offer) this.say('offer', { cards: this.offer }); }
  pick(id) { if (!this.offer?.includes(id)) return false; this.offer = null; this.cards[id] = this.card(id) + 1; this.hearts = Math.min(this.hearts, this.stat('hull')); if (id === 'bubble') this.guard = 0; if (id === 'drone') this.crew(); this.say('card', { id, n: this.cards[id] }); return true; }
  crew() { while (this.drones.length < this.card('drone')) this.drones.push({ x: this.x, y: this.y, spot: null, a: this.drones.length * 2.1 }); }
  get price() { return ROW.step * Math.min(ROW.most, Math.max(0, this.streak - 1)); }
  get comboMost() { return this.card('combo') ? 18 : COMBO.most; }
  get comboWorth() { return 1 + COMBO.step * Math.min(this.comboMost, Math.max(0, this.combo - 1)); }
  chain() { this.combo = this.comboT > 0 ? this.combo + 1 : 1; this.comboT = COMBO.time * (this.card('combo') ? 1.8 : 1); if (this.combo > 2) this.say('combo', { n: this.combo, worth: this.comboWorth }); }
  perk(name) { return this.up[name] >= PERK; }
  get airMax() { return this.stat('tank'); }
  get used() { return this.cargo.reduce((sum, item) => sum + item.space, 0); }
  get depth() { return Math.max(0, Math.round((this.y - 60) / METRE)); }
  get layer() { return layerOf(this.y); }
  say(type, more) { this.events.push({ type, ...more }); }
  drain() { const list = this.events; this.events = []; return list; }

  // ------------------------------------------------------------------ what is in the water
  fill() {
    const { items, vents, open, holes, chests } = this.data, r = this.r, shuffled = list => list.map(p => [r(), p]).sort((a, b) => a[0] - b[0]).map(p => p[1]);
    this.spots = items.map(([x, y, layer], id) => ({ id, x, y, layer, kind: null })); this.next = [];
    for (let layer = 0; layer < 3; layer++) for (const spot of shuffled(this.spots.filter(s => s.layer === layer)).slice(0, STOCK)) this.stock(spot);
    this.vents = vents.map(([x, y, layer]) => ({ x, y, layer, ready: 0 }));
    this.crystals = this.site === 'temple' ? this.data.decor.filter(d => d[0] === 'crystal' && layerOf(d[2]) === 1).map(d => ({ x: d[1], y: d[2], ready: 0 })) : [];
    this.chests = chests.map(([x, y, layer], i) => ({ x, y, layer, id: i, relic: RELIC_AT[i] ?? null, shutUntil: 0, state: 'shut', locks: VAULTS.includes(i) ? LOCKS : 1, done: 0 }));
    for (const chest of this.chests) if (chest.relic !== null && (this.found[this.relicId(chest.relic)] || this.cargo.some(c => c.relic === this.relicId(chest.relic)))) chest.relic = null;
    this.life = []; let id = 0;
    for (let layer = 0; layer < 3; layer++) {
      const free = shuffled(open.filter(p => p[2] === layer)), caves = shuffled(holes.filter(p => p[2] === layer));
      for (const [kind, n] of Object.entries(this.rules.life[layer])) for (let i = 0; i < Math.round(n * 1.5); i++) {
        const spot = kind === 'moray' ? caves.shift() : free.shift(); if (!spot) continue;
        this.life.push({ id: id++, kind, layer, homeX: spot[0], homeY: spot[1], x: spot[0], y: spot[1], vx: 0, vy: 0, dir: kind === 'moray' ? spot[3] : r() < .5 ? -1 : 1, state: 'idle', t: r() * 6, hp: LIFE[kind].hp, goneUntil: 0, seed: r() * 9 });
      }
    }
    const boss = BOSSES[this.rules.boss];
    this.boss = { kind: this.rules.boss, hp: boss.hp, max: boss.hp, state: 'sleep', x: SHIP_X, y: this.rules.boss === 'crab' ? 4630 : 4420, homeY: this.rules.boss === 'crab' ? 4630 : 4420, t: 0, move: null, backAt: 0, turn: 0, alone: 0, hurt: 0, dir: 1, on: false, until: 0, againAt: 0, hits: 0, dmg: [0, 0] };
    this.shots = []; this.lines = []; this.clouds = []; this.torpedoes = []; this.thief = null;
  }
  relicId(i) { return `${this.site}-${i}`; }
  stock(spot, kind) {
    const kinds = Object.keys(ITEMS[spot.layer]), pick = this.r(); spot.kind = kind || kinds[Math.min(4, Math.floor(pick * pick * 5.6))];
    [spot.value, spot.space] = ITEMS[spot.layer][spot.kind]; spot.value = Math.round(spot.value * this.rules.value); spot.px = spot.x; spot.py = spot.y; spot.pull = 0; spot.back = undefined;
  }

  // ------------------------------------------------------------------ on the ship
  /** On the ship right answers fill the two tanks, then charge the battery. */
  answered(result, why) {
    if (result.correct) { this.correct++; this.streak++; this.progress('streak', this.streak, true); } else this.streak = 0;
    if (!result.correct) { if (why === 'prep' && !this.prep && !this.scrape) { this.scrape = true; this.say('scrape'); } if (why === 'air' && this.phase === 'dive') this.say('noAir'); if (why === 'chest' && this.lock) this.lock.shutUntil = this.t + 6; this.lock = null; return; }
    const extra = this.streak >= 3 ? 1 : 0;
    if (result.mended) { const plus = Math.round(MENDED * this.rules.value); this.earn(plus); this.say('mended', { plus }); }
    if (why === 'prep') { if (this.prep < TANKS.length - 1) { this.prep++; this.gain(extra); } else this.gain(1 + extra); this.say('pumped', { prep: this.prep }); return; }
    const before = this.air; this.air = Math.min(this.airMax, this.air + this.airMax * (['chest', 'giant', 'save'].includes(why) ? .25 : this.nextRefill)); if (why === 'air' && this.boss.state !== 'awake') this.refills++; this.gain(1 + extra); this.warned = this.air > 10 ? 0 : this.warned;
    this.say('air', { plus: Math.max(0, Math.round(this.air - before)) });
    const chest = why === 'chest' && this.lock; this.lock = null;
    if (chest) { chest.done++; if (chest.done >= chest.locks) this.open(chest); else this.say('lock', { x: chest.x, y: chest.y, left: chest.locks - chest.done }); }
    if (this.cannon) { this.boss.gun = CANNON.wait; this.say('cannon', { x: this.boss.x, y: this.boss.y }); if (this.hearts < this.stat('hull')) { this.hearts++; this.say('mend'); } const pay = Math.round(BOSS.hit * this.rules.value); this.boss.hits++; this.earn(pay); this.say('bossPay', { plus: pay }); this.hitBoss(CANNON.harm); }
  }
  /** The share of the tank that the next right answer under water gives. */
  get nextRefill() { return this.boss.state === 'awake' ? FIGHT_REFILL : REFILLS[Math.min(this.refills, REFILLS.length - 1)]; }
  /** Whether a right answer now would fire at the boss. */
  get cannon() { return this.boss.state === 'awake' && !(this.boss.gun > 0); }
  get ready() { return this.airMax * (this.prep ? TANKS[this.prep] : this.scrape ? SCRAPE : 0); }
  /** Time is up: treasure already being lifted to the ship still counts. */
  close() { if (this.phase === 'sos') this.rise(this.sos.how); if (this.phase === 'lift') this.dock(this.lift.how); }
  gain(n) { const before = this.energy; this.energy = Math.min(MAX_ENERGY, this.energy + n); if (this.energy > before) this.say('energy', { plus: this.energy - before }); }
  cost(name) { return COSTS[this.up[name]] ?? null; }
  upgrade(name) {
    const cost = this.cost(name); if (this.phase !== 'ship' || cost === null || this.coins < cost) return false;
    this.coins -= cost; this.up[name]++; this.hearts = this.stat('hull'); this.say('upgrade', { name, level: this.up[name] }); this.progress('upgrade', 1); return true;
  }
  launch() {
    if (this.phase !== 'ship' || !this.prep && !this.scrape) return false;
    Object.assign(this, { phase: 'dive', x: this.home, y: 90, vx: 0, vy: 170, air: this.ready, prep: 0, scrape: false, hearts: this.stat('hull'), launchAt: this.t, inv: 1.5, warned: 0, shield: 0, slow: 0, blind: 0, refills: 0, reserve: this.perk('tank'), cards: {}, drones: [], guard: 0, combo: 0, comboT: 0, dash: 0, dashWait: 0 });
    this.dives++; this.trip = { deepest: 0 }; this.say('launch'); this.deal(); return true;
  }
  dock(how) {
    const kinds = new Set(this.cargo.filter(c => !c.relic).map(c => c.kind)), plain = this.cargo.reduce((sum, c) => sum + c.value, 0), swim = how === 'home' ? Math.round(plain * HOMING) : 0, bonus = kinds.size >= 4 ? Math.round(plain * .2) : 0, row = Math.round(plain * this.price), total = plain + bonus + swim + row, items = this.cargo;
    Object.assign(this, { cards: {}, offer: null, drones: [], golds: [], combo: 0, comboT: 0, dash: 0 });
    Object.assign(this, { phase: 'ship', x: this.home, y: 56, vx: 0, vy: 0, cargo: [], hearts: this.stat('hull'), prep: 0, lift: null, sos: null, shield: 0, slow: 0, blind: 0, thief: null });
    this.earn(total);
    for (const item of items) if (item.relic) { this.found[item.relic] = 1; this.relics[item.relic] = 1; this.say('relic', { id: item.relic }); this.progress('relic', 1); }
    this.say('dock', { how, items, total, bonus, swim, row, streak: this.streak, kinds: kinds.size });
    this.bestHaul = Math.max(this.bestHaul, total); if (items.length) { this.progress('bank', 1); this.progress('haul', total, true); this.progress('kinds', kinds.size, true); }
  }
  earn(n) { this.score += n; this.coins += n; }

  // ------------------------------------------------------------------ jobs
  pickMission() {
    const beaten = m => (m.kind === 'depth' ? this.deepest : m.kind === 'haul' ? this.bestHaul : 0) >= m.n || m.kind === 'relic' && Object.keys(this.found).filter(id => id.startsWith(this.site)).length >= 5;
    const open = MISSIONS.filter(m => !this.done.includes(m.id) && !beaten(m)), free = open.filter(m => !open.some(o => o.kind === m.kind && o.n < m.n)), once = free.find(m => m.once && ['first', 'upgrade'].includes(m.id));
    let pick = once || free[Math.min(free.length - 1, Math.floor(this.r() * Math.min(3, free.length)))];
    if (!pick) { this.done = MISSIONS.filter(m => m.once).map(m => m.id); pick = MISSIONS.find(m => !m.once); }
    return { id: pick.id, have: 0 };
  }
  get job() { return MISSIONS.find(m => m.id === this.mission.id); }
  progress(kind, n, whole = false) {
    const job = this.job; if (job.kind !== kind) return;
    this.mission.have = whole ? Math.max(this.mission.have, n) : this.mission.have + n;
    if (this.mission.have < job.n) return;
    this.earn(job.prize); this.missions++; this.done.push(job.id); this.say('mission', { id: job.id, prize: job.prize }); this.mission = this.pickMission();
  }

  // ------------------------------------------------------------------ tools
  use(tool) {
    const { cost } = TOOLS[tool]; if (this.phase !== 'dive' || this.frozen) return false;
    const free = tool === 'torpedo' && (this.card('triple') || this.event?.kind === 'frenzy');
    if (!free && this.energy < cost) { this.say('noEnergy', { tool }); return false; }
    if (tool === 'shield' && this.shield > 0 || tool === 'torpedo' && this.reload > 0) return false;
    if (!free) this.energy -= cost;
    if (tool === 'sonar') { this.sonar = 9; this.sonarX = this.x; this.sonarY = this.y; }
    if (tool === 'shield') this.shield = 6;
    if (tool === 'torpedo') {
      this.reload = free && this.boss.state === 'awake' ? 4.5 /* free shots help with a boss, answers beat it */ : this.event?.kind === 'frenzy' ? .3 : TORPEDO_WAIT;
      const seen = c => dist(this, c) < 640 && this.bed.clear(this.x, this.y, c.x, c.y, 0), targets = this.life.filter(c => c.kind !== 'turtle' && !c.goneUntil && seen(c) && !(c.kind === 'moray' && c.state === 'idle'));
      const boss = this.boss.state === 'awake' ? this.boss : null, target = boss || (this.thief && targets.includes(this.thief) ? this.thief : targets.sort((a, b) => dist(this, a) - dist(this, b))[0]);
      const a = target ? Math.atan2(target.y - this.y, target.x - this.x) : this.face > 0 ? 0 : Math.PI; this.torpedoes.push({ x: this.x, y: this.y + 12, a, target, life: 2.4 });
      if (this.card('triple')) [-.42, .42].forEach((turn, i) => this.torpedoes.push({ x: this.x, y: this.y + 12, a: a + turn, target: boss || targets[i + 1] || target, life: 2.4 }));
      if (target && target !== boss) this.face = target.x < this.x ? -1 : 1;
    }
    this.say('tool', { tool });
    if (tool === 'balloon') this.rise('balloon');
    return true;
  }
  /** Broken or out of air: a call for help if the class can answer one now, else straight up. */
  fall(how) {
    if (!this.mates || this.cargo.reduce((sum, c) => sum + c.value, 0) < SOS.worth) return this.rise(how);
    this.phase = 'sos'; this.sos = { how, t: 0, until: 1.6, granted: false, layer: this.layer }; this.vx *= .3; this.vy *= .3; this.shots = []; this.lines = []; this.clouds = []; this.say('sos', { how });
  }
  /** The server's word on the call: seconds to wait, or nothing when nobody can come. */
  helped(seconds) { if (this.phase !== 'sos') return; if (!seconds) return this.rise(this.sos.how); this.sos.granted = true; this.sos.until = this.sos.t + seconds; }
  saved() { if (this.phase === 'sos') this.rise('rescue'); }
  rise(how) {
    let lost = [];
    if (how !== 'balloon' && how !== 'rescue') { const order = [...this.cargo].sort((a, b) => b.value - a.value); lost = order.filter((_, i) => i % 2 === 0); this.cargo = order.filter((_, i) => i % 2); for (const item of lost) if (item.relic) { const chest = this.chests.find(c => c.id === item.chest); if (chest) Object.assign(chest, { relic: item.index, state: 'shut', shutUntil: 0 }); } }
    this.phase = 'lift'; this.lift = { how, t: 0, time: 1.6 + this.y / 2200, x: this.x, y: this.y }; this.shots = []; this.lines = []; this.say('lift', { how, lost });
  }
  /** A burst of speed: slips through danger and knocks monsters away. */
  rush(x, y) {
    if (this.phase !== 'dive' || this.frozen || this.dashWait > 0) return false;
    const l = Math.hypot(x, y); this.dashX = l > .2 ? x / l : this.face; this.dashY = l > .2 ? y / l : 0; this.dash = DASH.time; this.dashWait = DASH.wait * (this.card('rocket') ? .5 : 1); this.inv = Math.max(this.inv, DASH.time + .12); this.rammed = new Set(); if (Math.abs(this.dashX) > .2) this.face = this.dashX < 0 ? -1 : 1; this.say('rush', { x: this.x, y: this.y }); return true;
  }
  hurt(why, fromX = this.x, fromY = this.y - 1, n = 1) {
    if (this.phase !== 'dive' || this.inv > 0) return false;
    const l = Math.hypot(this.x - fromX, this.y - fromY) || 1; this.vx += (this.x - fromX) / l * 330; this.vy += (this.y - fromY) / l * 330;
    if (this.shield > 0) { this.inv = .5; this.say('block'); return false; }
    if (this.card('bubble') && this.t >= this.guard) { this.guard = this.t + 24 / this.card('bubble'); this.inv = 1; this.say('pop'); return false; }
    this.hearts -= n; this.inv = 1.7; this.combo = 0; this.comboT = 0; this.say('hurt', { why }); if (this.hearts <= 0) { this.hearts = 0; this.fall('hull'); } return true;
  }

  // ------------------------------------------------------------------ one step of the clock
  step(dt, input = { x: 0, y: 0 }) {
    if (this.frozen) { this.paused = true; return; }
    if (this.paused) { this.paused = false; this.reaim(); }
    dt = Math.min(dt, .05); this.t += dt;
    for (const k of ['inv', 'reload', 'shield', 'slow', 'blind', 'sonar', 'dash', 'dashWait', 'comboT', 'armWait']) this[k] = Math.max(0, this[k] - dt);
    if (!this.comboT) this.combo = 0; if (this.event && this.t >= this.event.until) this.calm();
    this.restock();
    if (this.phase !== 'dive' && this.shotsIn.length) { for (const s of this.shotsIn) this.say('shotEnd', { id: s.id, how: 'gone', items: [], name: s.name, weapon: s.weapon, x: s.x, y: s.y }); this.shotsIn = []; }
    if (this.phase === 'lift') return this.rising(dt);
    if (this.phase === 'sos') { const s = this.sos; s.t += dt; this.moveLife(dt); this.vx *= 1 - dt; this.vy *= 1 - dt; if (this.bed.far(this.x, this.y) > RADIUS + 20) { this.x += this.vx * dt; this.y += this.vy * dt; } if (s.t > s.until) this.rise(s.how); return; }
    this.moveLife(dt);
    if (this.phase !== 'dive') return;
    this.steer(dt, input); this.breathe(dt); if (this.phase !== 'dive') return;
    this.gather(dt); this.help(dt); this.happen(dt); this.underFire(dt); this.moveTorpedoes(dt); this.fight(dt);
    if (this.phase === 'dive' && this.y < DOCK_Y && this.t - this.launchAt > 1.2 && Math.abs(this.x - this.home) < 430) this.dock('home');
    if (this.phase === 'dive' && this.y < 200 && this.cargo.length && SHIPS.some(x => x !== this.home && Math.abs(this.x - x) < 430)) this.wrongShip = this.t;
  }
  rising(dt) {
    const lift = this.lift, ship = this.home; lift.t += dt; const k = clamp(lift.t / lift.time, 0, 1), e = k * k * (3 - 2 * k);
    this.x = lift.x + (ship - lift.x) * e; this.y = lift.y + (56 - lift.y) * e; if (k >= 1) this.dock(lift.how);
  }
  steer(dt, input) {
    const l = Math.hypot(input.x, input.y), k = l > 1 ? 1 / l : 1, top = this.stat('engine') * (1 - (this.perk('engine') ? 0 : .35) * Math.min(1, this.used / this.stat('hold'))) * (this.slow > 0 ? .5 : 1), ease = Math.min(1, dt * (l ? 3.6 : 2.2));
    this.vx += (input.x * k * top - this.vx) * ease; this.vy += (input.y * k * top - this.vy) * ease;
    if (this.dash > 0) { const v = DASH.speed * (this.card('rocket') ? 1.2 : 1); this.vx = this.dashX * v; this.vy = this.dashY * v; }
    else if (Math.abs(input.x) > .2) this.face = input.x < 0 ? -1 : 1;
    const flow = this.flowAt(this.x, this.y); if (flow) { this.x += flow[4] * dt; this.y += flow[5] * dt; if (!this.inFlow) this.say('flow'); } this.inFlow = !!flow;
    this.x += this.vx * dt; this.y += this.vy * dt;
    for (let i = 0; i < 3; i++) { const far = this.bed.far(this.x, this.y); if (far >= RADIUS) break; const [nx, ny] = this.bed.away(this.x, this.y), into = -(this.vx * nx + this.vy * ny); this.x += nx * (RADIUS - far); this.y += ny * (RADIUS - far); if (into > 0) { if (into > 150 && !i) this.say('bump', { speed: into }); this.vx += nx * into * 1.15; this.vy += ny * into * 1.15; } }
    this.x = clamp(this.x, 70, this.data.width - 70); if (this.y < 58) { this.y = 58; this.vy = Math.max(0, this.vy); } this.y = Math.min(this.y, this.data.height - 60);
    const depth = this.depth; if (depth > this.deepest) this.deepest = depth; if (this.trip) { const layer = this.layer; if (this.trip.layer !== layer) { this.trip.layer = layer; this.say('zone', { layer }); } } this.progress('depth', depth, true);
  }
  flowAt(x, y) { return this.data.flows?.find(f => Math.abs(x - f[0]) < f[2] / 2 && Math.abs(y - f[1]) < f[3] / 2) || null; }
  breathe(dt) {
    this.air -= dt * AIR_RATE[this.layer] * .78 ** this.card('gills');
    for (const vent of this.vents) if (this.t >= vent.ready && Math.abs(this.x - vent.x) < 62 && this.y < vent.y + 10 && this.y > vent.y - 230) { vent.ready = this.t + POCKET_WAIT; this.air = Math.min(this.airMax, this.air + POCKET); this.say('pocket', { plus: POCKET, x: vent.x, y: this.y }); }
    if (this.air < 10 && !this.warned) { this.warned = 1; this.say('lowAir'); } if (this.air > 14) this.warned = 0;
    if (this.air <= 0 && this.reserve) { this.reserve = false; this.air = 10; this.warned = 1; this.say('reserve'); }
    if (this.air <= 0) { this.air = 0; this.fall('air'); }
    for (const c of this.crystals) if (this.t >= c.ready && Math.hypot(this.x - c.x, this.y - c.y + 40) < 120) { c.ready = this.t + 40; this.sonar = 8; this.sonarX = c.x; this.sonarY = c.y; this.say('crystal', { x: c.x, y: c.y }); }
  }
  restock() {
    for (let i = this.next.length - 1; i >= 0; i--) if (this.t >= this.next[i].at) {
      const { layer } = this.next[i], free = this.spots.filter(s => s.layer === layer && !s.kind && !(this.phase === 'dive' && Math.hypot(s.x - this.x, s.y - this.y) < 760)); if (!free.length) continue;
      this.next.splice(i, 1); this.stock(free[Math.floor(this.r() * free.length)]);
    }
    for (const chest of this.chests) if (chest.state === 'open' && this.t >= chest.backAt && dist(this, chest) > 760) { chest.state = 'shut'; chest.done = 0; const relic = RELIC_AT[chest.id]; if (relic !== undefined && !this.found[this.relicId(relic)] && !this.cargo.some(c => c.relic === this.relicId(relic))) chest.relic = relic; }
    if (this.boss.state === 'down' && this.t >= this.boss.backAt && dist(this, this.boss) > 1100) Object.assign(this.boss, { state: 'sleep', hp: this.boss.max, x: SHIP_X, y: this.boss.homeY, move: null });
  }
  gather(dt) {
    const reach = this.stat('claw'), room = this.stat('hold') - this.used;
    for (const spot of this.spots) {
      if (!spot.kind) continue;
      const d = Math.hypot(this.x - spot.px, this.y - (spot.py - 20)), mine = d < reach + 26;
      if (mine && spot.space > room) { if (d < 80 && !(spot.told > this.t)) { spot.told = this.t + 4; this.say('full'); } spot.pull = 0; }
      else if (mine && (this.perk('claw') || this.bed.clear(this.x, this.y, spot.px, spot.py - 26, -14))) spot.pull = Math.min(1, spot.pull + dt * 3); else if (!spot.pull) continue; else spot.pull = Math.max(0, spot.pull - dt * 2);
      if (spot.pull > 0) { const k = Math.min(1, dt * (3 + spot.pull * 9)); spot.px += (this.x - spot.px) * k; spot.py += (this.y + 18 - spot.py) * k; } else { spot.px += (spot.x - spot.px) * Math.min(1, dt * 3); spot.py += (spot.y - spot.py) * Math.min(1, dt * 3); }
      if (spot.pull > .15 && Math.hypot(this.x - spot.px, this.y - spot.py) < 40 && spot.space <= this.stat('hold') - this.used) {
        this.chain(); const double = this.tide === spot.layer || this.event?.kind === 'dark', item = { kind: spot.kind, value: Math.round(spot.value * (double ? 2 : 1) * (1 + .6 * this.card('gambler')) * this.comboWorth), space: spot.space, double }; this.cargo.push(item); this.say('take', { ...item, x: spot.px, y: spot.py }); spot.kind = null; this.next.push({ layer: spot.layer, at: this.t + SPOT_WAIT });
        if (this.used >= this.stat('hold')) this.say('full');
      }
    }
  }
  /** The locked chest close enough to open, if any. */
  get nearChest() { return this.phase === 'dive' ? this.chests.find(c => c.state === 'shut' && this.t >= c.shutUntil && Math.hypot(this.x - c.x, this.y - c.y + 40) < 125) || null : null; }
  /** The class's giant chest, set by the page: { x, y, need, done, cap, mine }. */
  get nearGiant() { const g = this.giant; return this.phase === 'dive' && g && g.done < g.need && g.mine < g.cap && Math.hypot(this.x - g.x, this.y - g.y) < GIANT.reach ? g : null; }
  /** A classmate calling for help, set by the page, once close enough. */
  get nearCall() { const c = this.call; return this.phase === 'dive' && c && !c.busy && Math.hypot(this.x - c.x, this.y - c.y) < SOS.reach ? c : null; }
  open(chest) {
    chest.state = 'open'; chest.backAt = this.t + 75; this.progress('chest', 1); this.deal();
    if (chest.relic !== null) { const id = this.relicId(chest.relic); this.cargo.push({ kind: 'relic', relic: id, index: chest.relic, chest: chest.id, value: Math.round(RELIC_VALUE[chest.relic] * this.rules.value), space: 0 }); this.say('chest', { x: chest.x, y: chest.y, relic: id }); chest.relic = null; return; }
    const value = Math.round([70, 190, 420][chest.layer] * (chest.locks > 1 ? 1.8 : 1) * this.rules.value * (this.tide === chest.layer || this.event?.kind === 'dark' ? 2 : 1) * (1 + this.card('lucky')) * (1 + .6 * this.card('gambler'))); this.cargo.push({ kind: 'hoard', value, space: 0 }); this.say('chest', { x: chest.x, y: chest.y, value });
  }

  // ------------------------------------------------------------------ classmates: aiming, being aimed at, and the armoury on the ship
  buy(id) {
    const thing = WEAPONS[id] || GUARDS[id], box = WEAPONS[id] ? this.arms : this.guards; if (this.phase !== 'ship' || !thing?.cost || this.coins < thing.cost || (id === 'battery' ? this.energy >= MAX_ENERGY : box[id] >= ARMOURY.most)) return false;
    this.coins -= thing.cost; if (id === 'battery') this.gain(3); else { box[id]++; if (WEAPONS[id]) this.armed = id; } this.say('bought', { id }); return true;
  }
  /** The weapons there is something to fire from, the harpoon always. */
  get rack() { return Object.keys(WEAPONS).filter(id => id === 'harpoon' || this.arms[id] > 0); }
  swap() { const rack = this.rack; this.armed = rack[(rack.indexOf(this.armed) + 1) % rack.length]; }
  /** The classmate a shot would go to now. Rock between the two is cover. rivals is set by the page: { key, name, x, y, worth, safe, doing }. */
  get target() { if (this.phase !== 'dive' || this.boss.state === 'awake') return null; let best = null, near = ARMOURY.range; /* a full hold counts as nearer: the rich are the better target */ for (const p of this.rivals) { if (p.doing !== 'dive' || p.safe || p.worth < ARMOURY.least) continue; const real = dist(this, p), d = real - Math.min(300, p.worth * .4); if (real < ARMOURY.range && d < near && this.bed.clear(this.x, this.y, p.x, p.y, -6)) { near = d; best = p; } } return best; }
  /** Spends the shot and names it; the page asks the server and calls refund if it could not be fired. */
  shoot() {
    const target = this.target, id = this.rack.includes(this.armed) ? this.armed : 'harpoon', w = WEAPONS[id]; if (!target || this.frozen || this.armWait > 0) return null; if (w.energy && this.energy < w.energy) { this.say('noEnergy', { tool: id }); return null; }
    if (w.energy) this.energy -= w.energy; else this.arms[id]--; this.armWait = ARMOURY.wait; this.face = target.x < this.x ? -1 : 1; this.say('fired', { weapon: id, x: this.x, y: this.y, to: target }); if (!this.rack.includes(this.armed)) this.armed = 'harpoon'; return { weapon: id, target };
  }
  refund(id) { if (WEAPONS[id].energy) this.energy = Math.min(MAX_ENERGY, this.energy + WEAPONS[id].energy); else this.arms[id]++; this.armWait = Math.min(this.armWait, .6); }
  /** Somebody fired at this submarine. The shot starts at least a second and a half away, from where they are. */
  incoming({ id, weapon, name, key, x, y }) {
    const w = WEAPONS[weapon]; if (!w) return; let dx = x - this.x, dy = y - this.y; const l = Math.hypot(dx, dy) || 1, far = clamp(l, w.speed * 1.5, w.speed * 1.5 + 160); if (l < 2) { dx = -this.face; dy = 0; }
    const sx = this.x + dx / l * far, sy = Math.max(70, this.y + dy / l * far); this.shotsIn.push({ id, weapon, name, key, x: sx, y: sy, a: Math.atan2(this.y - sy, this.x - sx), t: 0, passed: 0 }); this.say('aimed', { weapon, name, x: sx, y: sy });
  }
  /** After a question or a choice of cards every shot starts again at a distance, so nobody is hit before they can look. */
  reaim() { for (const s of this.shotsIn) { const w = WEAPONS[s.weapon], l = dist(s, this), far = w.speed * 2.2; if (l >= far) continue; const a = l > 2 ? Math.atan2(s.y - this.y, s.x - this.x) : s.a + Math.PI; s.x = this.x + Math.cos(a) * far; s.y = Math.max(70, this.y + Math.sin(a) * far); s.a = Math.atan2(this.y - s.y, this.x - s.x); s.t = 0; s.passed = 0; this.say('aimed', { weapon: s.weapon, name: s.name, x: s.x, y: s.y }); } }
  underFire(dt) {
    for (const s of this.shotsIn) {
      const w = WEAPONS[s.weapon]; s.t += dt; const want = Math.atan2(this.y - s.y, this.x - s.x), turn = Math.atan2(Math.sin(want - s.a), Math.cos(want - s.a)); if (!s.passed || s.weapon === 'missile') s.a += clamp(turn, -dt * w.turn, dt * w.turn); s.x += Math.cos(s.a) * w.speed * dt; s.y += Math.sin(s.a) * w.speed * dt; s.passed = Math.max(0, s.passed - dt);
      const end = (how, items = []) => { s.over = true; this.say('shotEnd', { id: s.id, how, items, name: s.name, weapon: s.weapon, x: s.x, y: s.y }); };
      if (dist(s, this) < w.r + RADIUS * .8 && !s.passed) {
        if (this.dash > 0) { s.passed = s.weapon === 'missile' ? .8 : 9; s.slips = (s.slips || 0) + 1; this.say('slip', { x: this.x, y: this.y }); if (s.weapon === 'missile' && s.slips > 1) end('dodge'); }
        else if (this.shield > 0) end('block'); else if (this.guards.mirror) { this.guards.mirror--; end('mirror'); } else if (this.guards.decoy) { this.guards.decoy--; end('decoy'); } else end('hit', this.robbedOf(s));
      } else if (s.t > w.life || s.passed > 0 && s.weapon !== 'missile' && dist(s, this) > 260) end('dodge');
    }
    this.shotsIn = this.shotsIn.filter(s => !s.over);
  }
  /** What a hit takes: the best pieces, worth at least a sixth of the hold, but never a relic and never more than half of the pieces. */
  robbedOf(s) {
    const loose = this.cargo.filter(c => !c.relic).sort((a, b) => b.value - a.value), sum = list => list.reduce((n, c) => n + c.value, 0), most = Math.ceil(loose.length / 2); let n = Math.min(WEAPONS[s.weapon].take, most); while (n < Math.min(most, WEAPONS[s.weapon].take + 2) && sum(loose.slice(0, n)) < sum(loose) / 6) n++; const items = loose.slice(0, n); this.cargo = this.cargo.filter(c => !items.includes(c));
    this.combo = 0; this.comboT = 0; this.robbed += items.length; this.inv = Math.max(this.inv, .8); this.vx += Math.cos(s.a) * 260; this.vy += Math.sin(s.a) * 260; if (s.weapon === 'ink') this.blind = 5; if (s.weapon === 'net') this.slow = 3; return items.map(({ kind, value }) => ({ kind, value }));
  }
  /** Treasure won from a classmate: into the hold without taking up room, or straight to the ship if already there. */
  loot(items, bounty = 0) { const worth = items.reduce((sum, i) => sum + i.value, 0); this.looted += items.length; if (this.phase === 'dive') this.cargo.push(...items.map(i => ({ kind: i.kind, value: i.value, space: 0, loot: true }))); else this.earn(worth); if (bounty) this.earn(bounty); this.say('loot', { items, worth, bounty, x: this.x, y: this.y }); }

  // ------------------------------------------------------------------ helpers, and the things that happen to the whole sea
  /** Robot fish: each fetches one piece at a time, as long as there is room for it. */
  help(dt) {
    for (const d of this.drones) {
      d.a += dt * 1.6; let spot = d.spot;
      if (spot && (!spot.kind || spot.helper !== d || spot.space > this.stat('hold') - this.used)) { if (spot.helper === d) spot.helper = null; spot = d.spot = null; }
      if (!spot) { const room = this.stat('hold') - this.used; spot = this.spots.filter(s => s.kind && !s.helper && !(s.pull > 0) && s.space <= room && Math.hypot(s.x - this.x, s.y - this.y) < 460).sort((a, b) => Math.hypot(a.x - d.x, a.y - d.y) - Math.hypot(b.x - d.x, b.y - d.y))[0]; if (spot) { spot.helper = d; d.spot = spot; } }
      const tx = spot ? spot.px : this.x - this.face * 70 + Math.cos(d.a) * 34, ty = spot ? spot.py - 18 : this.y - 46 + Math.sin(d.a * 1.3) * 26, l = Math.hypot(tx - d.x, ty - d.y), go = Math.min(l, 430 * dt * (spot ? 1 : clamp(l / 90, .3, 2.4)));
      if (l > 1) { d.dir = tx < d.x - 3 ? -1 : tx > d.x + 3 ? 1 : d.dir || 1; d.x += (tx - d.x) / l * go; d.y += (ty - d.y) / l * go; } if (spot && l < 30) { spot.pull = 1; spot.px = this.x + (spot.px - this.x) * .82; spot.py = this.y + (spot.py - this.y) * .82; if (Math.hypot(d.x - this.x, d.y - this.y) > 900) { d.x = this.x; d.y = this.y; } }
    }
  }
  /** Something happens to the whole class's sea at the same moment. */
  begin(kind, seconds = EVENTS[kind]?.seconds) { if (!EVENTS[kind] || !(seconds > 3)) return; this.calm(); this.event = { kind, t: 0, until: this.t + seconds, next: 1.2, group: 0, got: 0 }; if (kind === 'whale') this.event.whale = null; this.say('event', { kind }); }
  calm() { if (!this.event) return; const { kind, got } = this.event; this.event = null; for (const c of this.life) if (c.guest) c.goneUntil = Infinity; this.life = this.life.filter(c => !c.guest || c === this.thief); this.lines = this.lines.filter(l => !l.lava); this.golds = this.golds.filter(g => g.look === 'gem' || g.look === 'pearl'); this.say('calm', { kind, got }); }
  worth(kind) { return Math.round(EVENTS[kind].n[this.layer] * this.rules.value * STAGE[this.stage || 0] * (1 + .6 * this.card('gambler'))); }
  drop(x, y, look, value, more) { this.golds.push({ x, y, look, value, vx: 0, vy: 0, life: 14, ...more }); }
  /** The treasure rain of the last minute is the same for the whole arena: the server says what falls, and who was first. */
  rain(list) { for (const { id, x, y, value, age } of list) this.golds.push({ sid: id, x, y: y + 46 * age, look: value > 250 ? 'gem' : 'pearl', value, vx: 0, vy: 46, fall: 46, life: 17 - age }); }
  gone(id) { this.golds = this.golds.filter(g => g.sid !== id); }
  grabbed(value) { const item = { kind: 'coin', value, space: 0 }; if (this.phase === 'dive') { this.cargo.push(item); this.say('take', { ...item, x: this.x, y: this.y, double: true }); } else this.earn(value); }
  happen(dt) {
    const e = this.event, fighting = this.boss.state === 'awake';
    for (const g of this.golds) {
      g.life -= dt; const d = Math.hypot(g.x - this.x, g.y - this.y), reach = 58 + this.stat('claw') * .45;
      if (g.look === 'fish') { g.t += dt; g.x += g.vx * dt; g.y = g.y0 + Math.sin(g.t * 1.7 + g.lag) * 74 + g.climb * g.t; } else { g.vy = Math.min(g.fall ?? 26, g.vy + dt * 60); if (this.bed.far(g.x, g.y) > 26) g.y += g.vy * dt; }
      if (d < reach) { const k = Math.min(1, dt * 9); g.x += (this.x - g.x) * k; g.y += (this.y - g.y) * k; if (g.look === 'fish') g.y0 += (this.y - g.y) * k; }
      if (d < 48 && g.sid) { g.life = 0; this.say('grab', { id: g.sid, x: g.x, y: g.y }); continue; }
      if (d < 48) { g.life = 0; this.chain(); const plus = Math.round(g.value * this.comboWorth * (1 + this.price)); this.earn(plus); if (e) e.got += plus; this.say('gold', { x: g.x, y: g.y, plus, look: g.look }); if (g.team) { g.team.left--; if (!g.team.left) { const bonus = Math.round(g.value * 5 * (1 + this.price)); this.earn(bonus); this.say('team', { x: g.x, y: g.y, plus: bonus }); } } }
    }
    this.golds = this.golds.filter(g => g.life > 0);
    if (!e) return; e.t += dt; e.next -= dt; if (fighting && ['volcano', 'frenzy'].includes(e.kind)) return;
    if (e.kind === 'shoal' && e.next <= 0) {
      e.next = 5.2; const dir = this.r() < .5 ? 1 : -1, y = clamp(this.y + (this.r() - .5) * 260, 220, this.data.height - 260), team = { left: 6 }, value = this.worth('shoal');
      for (let i = 0; i < 6; i++) this.golds.push({ look: 'fish', team, x: this.x - dir * (640 + i * 62), y, y0: y, t: 0, lag: -i * .42, climb: 0, vx: dir * 215, vy: 0, dir, value, life: 9 });
    }
    if (e.kind === 'frenzy' && e.next <= 0 && this.life.filter(c => c.guest && !c.goneUntil).length < 7) {
      e.next = 1.5; const kinds = ['jelly', 'puffer', 'barracuda'], a = this.r() * 6.283, kind = kinds[Math.floor(this.r() * 3)];
      for (let i = 0; i < 8; i++) { const x = this.x + Math.cos(a + i * .8) * 520, y = this.y + Math.sin(a + i * .8) * 340; if (x > 120 && x < this.data.width - 120 && y > 170 && y < this.data.height - 170 && this.bed.far(x, y) > 70) { this.life.push({ id: 1000 + (this.guests = (this.guests || 0) + 1), guest: true, kind, layer: this.layer, homeX: x, homeY: y, x, y, vx: 0, vy: 0, dir: x > this.x ? -1 : 1, state: 'idle', t: 0, hp: 1, goneUntil: 0, seed: this.r() * 9 }); break; } }
    }
    if (e.kind === 'whale') {
      if (!e.whale) { const dir = this.x < this.data.width / 2 ? 1 : -1; e.whale = { x: this.x - dir * 1100, y: clamp(this.y - 40, 420, this.data.height - 700), dir, t: 0 }; }
      const w = e.whale; w.t += dt; w.x += w.dir * 118 * dt; w.y += (clamp(this.y, 420, this.data.height - 700) - w.y) * dt * .16 + Math.sin(w.t * .6) * 10 * dt; if (w.x < -900 || w.x > this.data.width + 900) w.dir *= -1;
      w.near = Math.abs(this.x - w.x) < 560 && Math.abs(this.y - w.y) < 330; if (w.near) { this.air = Math.min(this.airMax, this.air + dt * 2.4); this.warned = this.air > 10 ? 0 : this.warned; if (e.next <= 0) { e.next = .75; for (let i = 0; i < 6; i++) { const x = w.x + (this.r() - .5) * 760, y = w.y - 250 + this.r() * 120; if (this.bed.far(x, y) > 40) { this.drop(x, y, 'pearl', this.worth('whale'), { fall: 60, life: 8 }); break; } } } }
    }
    if (e.kind === 'volcano') {
      if (e.next <= 0) { e.next = 1.15; for (let i = 0; i < 6; i++) { const x = clamp(this.x + this.vx * .7 + (this.r() - .5) * 760, 120, this.data.width - 120); if (this.bed.far(x, this.y) > 50) { this.lines.push({ x1: x, y1: this.y - 620, x2: x, y2: this.y + 380, w: 60, tele: 1.05, stay: .3, t: 0, look: 'rock', lava: true, gem: this.worth('volcano'), gy: this.y + (this.r() - .3) * 160 }); break; } } }
      for (const l of this.lines) if (l.lava && l.live && l.gem) { if (this.bed.far(l.x1, l.gy) > 30) this.drop(l.x1, l.gy, 'gem', l.gem, { fall: 34, life: 9 }); l.gem = 0; }
      if (this.boss.state !== 'awake') this.strike(dt);
    }
  }

  // ------------------------------------------------------------------ creatures
  moveTorpedoes(dt) {
    for (const p of this.torpedoes) {
      p.life -= dt; const target = p.target && !(p.target.goneUntil || p.target.state === 'down') ? p.target : null;
      if (target) { const want = Math.atan2(target.y - p.y, target.x - p.x), turn = Math.atan2(Math.sin(want - p.a), Math.cos(want - p.a)); p.a += clamp(turn, -dt * 7, dt * 7); }
      p.x += Math.cos(p.a) * 620 * dt; p.y += Math.sin(p.a) * 620 * dt;
      const boss = this.boss; if (boss.state === 'awake' && dist(p, boss) < BOSSES[boss.kind].r) { p.life = 0; this.say('boom', { x: p.x, y: p.y }); this.hitBoss(1); continue; }
      const hit = this.life.find(c => !c.goneUntil && c.kind !== 'turtle' && dist(p, c) < LIFE[c.kind].r + 16);
      if (hit) { p.life = 0; this.say('boom', { x: p.x, y: p.y }); this.scare(hit, 1); } else if (this.bed.far(p.x, p.y) < 2) { p.life = 0; this.say('boom', { x: p.x, y: p.y }); }
    }
    this.torpedoes = this.torpedoes.filter(p => p.life > 0);
  }
  scare(c, n) {
    if (c.kind === 'mine') return this.blow(c);
    c.hp -= n; c.hurt = .4; if (c.hp > 0) { c.state = 'dizzy'; c.t = 0; this.say('hit', { x: c.x, y: c.y }); return; }
    if (c.loot) { this.cargo.push(c.loot); this.say('back', { x: c.x, y: c.y, item: c.loot }); c.loot = null; if (this.thief === c) this.thief = null; }
    const gems = (this.event?.kind === 'frenzy' ? 1 : 0) + this.card('hunter'); for (let i = 0; i < gems; i++) this.drop(c.x + (i - (gems - 1) / 2) * 40, c.y, 'gem', Math.round(this.worth('frenzy') * (LIFE[c.kind].hp > 1 ? 2 : 1)));
    if (c.guest) { c.goneUntil = Infinity; this.life = this.life.filter(o => o !== c); } else this.leave(c, 40); this.chased++; this.progress('chase', 1); this.earn(10); this.say('chased', { x: c.x, y: c.y, kind: c.kind, plus: 10 });
  }
  leave(c, seconds) { c.goneUntil = this.t + seconds; }
  blow(c) {
    this.leave(c, 45); this.say('blast', { x: c.x, y: c.y });
    if (dist(this, c) < 175) this.hurt('mine', c.x, c.y);
    for (const other of this.life) if (other !== c && !other.goneUntil && other.kind !== 'turtle' && dist(other, c) < 190) { if (other.kind === 'mine') other.t = Math.max(other.t, 900); else this.scare(other, 2); }
  }
  roam(c, dt, speed, range = 230) {
    if (c.toX === undefined || Math.hypot(c.toX - c.x, c.toY - c.y) < 30 || c.t > 7) { c.t = 0; for (let i = 0; i < 6; i++) { const x = c.homeX + (this.r() * 2 - 1) * range, y = c.homeY + (this.r() * 2 - 1) * range * .5; if (this.bed.far(x, y) > 66 && this.bed.clear(c.x, c.y, x, y, 40)) { c.toX = x; c.toY = y; break; } c.toX = c.homeX; c.toY = c.homeY; } }
    this.head(c, c.toX, c.toY, speed, dt, 1.6);
  }
  head(c, x, y, speed, dt, turn = 3) { const l = Math.hypot(x - c.x, y - c.y) || 1, k = Math.min(1, dt * turn); c.vx += ((x - c.x) / l * speed - c.vx) * k; c.vy += ((y - c.y) / l * speed - c.vy) * k; if (Math.abs(c.vx) > 12) c.dir = c.vx < 0 ? -1 : 1; }
  moveLife(dt) {
    for (const c of [...this.life]) {
      if (c.goneUntil) { if (this.t < c.goneUntil || Math.hypot(c.homeX - this.x, c.homeY - this.y) < 760) continue; Object.assign(c, { goneUntil: 0, x: c.homeX, y: c.homeY, vx: 0, vy: 0, state: 'idle', t: 0, hp: LIFE[c.kind].hp, loot: null }); }
      const far = Math.hypot(this.x - c.x, this.y - c.y); if (far > 1300 && c.state === 'idle') continue;
      c.t += dt; c.hurt = Math.max(0, (c.hurt || 0) - dt);
      const awake = this.phase === 'dive' && (this.boss.state !== 'awake' || c.kind === 'mine' || c.kind === 'turtle'), R = LIFE[c.kind].r, near = awake ? far * (this.card('ghost') && !['mine', 'turtle'].includes(c.kind) && far > R + RADIUS + 60 ? 1.9 : 1) : 9999, seen = near < 700 && this.bed.clear(c.x, c.y, this.x, this.y, 0), touch = near < R + RADIUS;
      if (this.perk('lamp') && awake && c.state === 'idle' && near < 460 && ['shark', 'barracuda', 'angler', 'squid'].includes(c.kind) && (c.x - this.x) * this.face > Math.abs(c.y - this.y) * 1.3) c.t = Math.min(c.t, 0), c.calm = this.t + .3;
      if (!awake && ['chase', 'aim', 'sneak', 'spot', 'gape'].includes(c.state)) { c.state = 'tired'; c.t = 0; }
      if (touch && this.dash > 0 && c.kind !== 'turtle' && c.kind !== 'mine' && !this.rammed.has(c.id)) { this.rammed.add(c.id); this.say('ram', { x: c.x, y: c.y }); this.chain(); this.scare(c, this.card('rocket') ? 3 : 1); if (!c.goneUntil) { c.vx = this.dashX * 380; c.vy = this.dashY * 380; } continue; }
      if (c.state === 'dizzy') { c.vx *= .94; c.vy *= .94; if (c.t > 1.4) { c.state = 'idle'; c.t = 0; } } else { const calm = c.calm > this.t; if (touch && this.perk('hull') && Math.hypot(this.vx, this.vy) > 120 && (c.kind === 'jelly' || c.kind === 'barracuda' || c.kind === 'puffer' && !['puffed', 'swell'].includes(c.state))) { this.say('ram', { x: c.x, y: c.y }); this.scare(c, 9); continue; } this[c.kind](c, dt, { near, seen: seen && !calm, touch }); }
      if (c.kind === 'moray' || c.kind === 'mine') continue;
      c.x += c.vx * dt; c.y += c.vy * dt;
      const wall = this.bed.far(c.x, c.y); if (wall < R * .8 && c.state !== 'flee') { const [nx, ny] = this.bed.away(c.x, c.y); c.x += nx * (R * .8 - wall); c.y += ny * (R * .8 - wall); if (c.state === 'dash') { c.state = 'tired'; c.t = 0; } c.toX = undefined; } c.y = Math.max(150, c.y);
    }
  }
  jelly(c, dt, { touch }) { c.vx = Math.sin(this.t * .5 + c.seed) * 26 + (c.homeX - c.x) * .1; c.vy = Math.sin(this.t * .9 + c.seed * 2) * 62 + (c.homeY - c.y) * .25; if (touch && this.hurt('jelly', c.x, c.y)) this.slow = 2.5; }
  puffer(c, dt, { near, touch }) {
    if (c.state === 'puffed') { c.vx *= .96; c.vy *= .96; if (near < 118) this.hurt('puffer', c.x, c.y); if (c.t > 2.6 && (near > 190 || c.t > 5)) { c.state = 'idle'; c.t = 0; } return; }
    if (c.state === 'swell') { c.vx *= .9; c.vy *= .9; if (c.t > .55) { c.state = 'puffed'; c.t = 0; this.say('puff', { x: c.x, y: c.y }); } return; }
    this.roam(c, dt, 58); if (near < 185 && c.t > .8) { c.state = 'swell'; c.t = 0; } else if (touch) this.hurt('puffer', c.x, c.y);
  }
  barracuda(c, dt, { near, seen, touch }) {
    if (touch && c.state === 'dash') this.hurt('barracuda', c.x, c.y);
    if (c.state === 'aim') { this.head(c, this.x, this.y, 18, dt); c.dir = this.x < c.x ? -1 : 1; c.a = Math.atan2(this.y - c.y, this.x - c.x); if (c.t > .8) { c.state = 'dash'; c.t = 0; c.vx = Math.cos(c.a) * 640; c.vy = Math.sin(c.a) * 640; this.say('dash', { x: c.x, y: c.y }); } return; }
    if (c.state === 'dash') { c.vx *= 1 - dt * .9; c.vy *= 1 - dt * .9; if (c.t > .85) { c.state = 'tired'; c.t = 0; } return; }
    if (c.state === 'tired') { this.head(c, c.homeX, c.homeY, 50, dt); if (c.t > 2.6) { c.state = 'idle'; c.t = 0; c.toX = undefined; } return; }
    this.roam(c, dt, 90, 300); if (seen && near < 430) { c.state = 'aim'; c.t = 0; }
  }
  moray(c, dt, { near }) {
    // out: how far the head is from the hole. It shows itself, waits, then snaps.
    const ahead = (this.x - c.homeX) * c.dir, level = Math.abs(this.y - c.homeY), inFront = near < 420 && ahead > 0 && ahead < 300 && level < 105;
    const reach = c.out || 0; c.out = c.state === 'snap' ? Math.min(210, reach + dt * 980) : c.state === 'peek' ? Math.min(46, reach + dt * 120) : Math.max(0, reach - dt * 200);
    if (c.state === 'idle' && inFront && c.t > .6) { c.state = 'peek'; c.t = 0; this.say('peek', { x: c.homeX, y: c.homeY }); } else if (c.state === 'peek' && c.t > .75) { c.state = 'snap'; c.t = 0; this.say('snap', { x: c.homeX, y: c.homeY }); } else if (c.state === 'snap' && c.t > .55) { c.state = 'rest'; c.t = 0; } else if (c.state === 'rest' && c.t > 2.2) { c.state = 'idle'; c.t = 0; }
    c.x = c.homeX + c.out * c.dir; c.y = c.homeY; if (c.state === 'snap' && ahead > -20 && ahead < c.out + 74 && level < 62) this.hurt('moray', c.homeX, c.homeY);
  }
  squid(c, dt, { near, seen, touch }) {
    if (c.state === 'flee') { this.head(c, c.toX, c.toY, 176, dt, 2.4); if (c.t > 11 || Math.hypot(c.toX - c.x, c.toY - c.y) < 40 && c.t > 4) { this.say('escaped', { item: c.loot }); c.loot = null; this.thief = null; this.leave(c, 40); } else if (touch && c.t > .8) this.scare(c, 9); return; }
    if (c.state === 'sneak') { this.head(c, this.x, this.y, 205, dt, 2.6); if (touch && !(this.shield > 0) && !this.perk('hold')) { const best = [...this.cargo].filter(i => !i.relic).sort((a, b) => b.value - a.value)[0]; if (best) { this.cargo.splice(this.cargo.indexOf(best), 1); c.loot = best; this.thief = c; c.state = 'flee'; c.t = 0; const away = this.x < c.homeX ? 1 : -1; c.toX = clamp(c.homeX + away * 260, 220, this.data.width - 220); c.toY = c.homeY; this.say('stolen', { item: best, x: c.x, y: c.y }); } } if (c.t > 6 || !this.cargo.length) { c.state = 'idle'; c.t = 0; } return; }
    this.roam(c, dt, 70, 260); if (seen && near < 400 && c.t > 1 && !this.perk('hold') && this.cargo.some(i => !i.relic) && !this.thief) { c.state = 'sneak'; c.t = 0; this.say('sneak', { x: c.x, y: c.y }); }
  }
  angler(c, dt, { near, seen, touch }) {
    if (touch) this.hurt('angler', c.x, c.y);
    if (c.state === 'lunge') { c.vx *= 1 - dt * 1.2; c.vy *= 1 - dt * 1.2; if (c.t > .9) { c.state = 'tired'; c.t = 0; } return; }
    if (c.state === 'tired') { this.head(c, c.homeX, c.homeY, 60, dt); if (c.t > 3) { c.state = 'idle'; c.t = 0; } return; }
    if (c.state === 'gape') { c.vx *= .9; c.vy *= .9; c.dir = this.x < c.x ? -1 : 1; if (c.t > .7) { const a = Math.atan2(this.y - c.y, this.x - c.x); c.state = 'lunge'; c.t = 0; c.vx = Math.cos(a) * 470; c.vy = Math.sin(a) * 470; this.say('snap', { x: c.x, y: c.y }); } return; }
    this.head(c, c.homeX + Math.sin(this.t * .3 + c.seed) * 50, c.homeY + Math.sin(this.t * .7 + c.seed) * 30, 34, dt); if (seen && near < 240) { c.state = 'gape'; c.t = 0; }
  }
  eel(c, dt, { near, touch }) { this.roam(c, dt, 74, 260); const beat = (this.t + c.seed) % 3.4; c.live = beat > 2.4; c.warn = beat > 1.6 && !c.live; if (c.live && !c.was && near < 700) this.say('zap', { x: c.x, y: c.y }); c.was = c.live; if (near < (c.live ? 128 : 0) || touch) this.hurt('eel', c.x, c.y); }
  shark(c, dt, { near, seen, touch }) {
    if (touch && c.state !== 'tired') { if (this.hurt('shark', c.x, c.y)) { c.state = 'tired'; c.t = 0; } }
    if (c.state === 'chase') { this.head(c, this.x, this.y, 262, dt, 1.7); if (c.t > 5.5 || near > 950) { c.state = 'tired'; c.t = 0; } return; }
    if (c.state === 'spot') { c.vx *= .92; c.vy *= .92; c.dir = this.x < c.x ? -1 : 1; if (c.t > .8) { c.state = 'chase'; c.t = 0; } return; }
    if (c.state === 'tired') { this.head(c, c.homeX, c.homeY, 95, dt); if (c.t > 5) { c.state = 'idle'; c.t = 0; } return; }
    this.roam(c, dt, 105, 420); if (seen && near < 470) { c.state = 'spot'; c.t = 0; this.say('spot', { x: c.x, y: c.y }); }
  }
  mine(c, dt, { near }) {
    c.x = c.homeX + Math.sin(this.t * .8 + c.seed) * 8; c.y = c.homeY + Math.sin(this.t * 1.1 + c.seed) * 10; c.dir = 1;
    if (c.t >= 900) { if (c.t > 900.25) { c.t = 0; c.state = 'idle'; this.blow(c); } return; }
    if (c.state === 'lit') { if (c.t > 1.1) { c.state = 'idle'; c.t = 0; this.blow(c); } } else if (near < 118) { c.state = 'lit'; c.t = 0; this.say('lit', { x: c.x, y: c.y }); }
  }
  turtle(c, dt, { touch }) { this.roam(c, dt, 62, 330); if (touch && !(c.kind === 'turtle' && this.t < (c.giftAt || 0))) { c.giftAt = this.t + 30; this.air = Math.min(this.airMax, this.air + 5); this.gain(1); this.say('turtle', { x: c.x, y: c.y, plus: 5 }); } }

  // ------------------------------------------------------------------ the boss on the sea bed
  hitBoss(n) {
    const b = this.boss; if (b.state !== 'awake') return; b.hp = this.linked ? Math.max(1, b.hp - n) : b.hp - n; b.hurt = .35; this.say('bossHit', { hp: Math.max(0, b.hp), max: b.max, n });
    if (!this.linked && b.hp <= 0) this.beaten(Math.round(BOSS.win * this.rules.value * BOSS_STAGE[this.stage || 0]));
  }
  get nearBoss() { const b = this.boss; return this.phase === 'dive' && b.state === 'sleep' && !b.on && this.t >= b.againAt && Math.abs(this.x - SHIP_X) < 700 && this.y > 3950; }
  /** The boss never starts by itself: a pupil chooses to. In a class the server wakes it for the whole arena. */
  challenge() { if (!this.nearBoss) return false; if (this.linked) this.say('challenge'); else this.wake(BOSS.seconds); return true; }
  wake(seconds) { Object.assign(this.boss, { on: true, until: this.t + seconds }); }
  calmBoss() { const b = this.boss; if (b.state === 'awake') Object.assign(b, { state: 'sleep', x: SHIP_X, y: b.homeY, move: null }); this.shots = []; this.lines = this.lines.filter(l => l.lava); this.clouds = []; }
  /** The time of a fight is over. The damage stays for the next one. */
  restBoss() { const b = this.boss, near = b.state === 'awake'; Object.assign(b, { on: false, againAt: this.t + BOSS.again }); this.calmBoss(); if (near) this.say('bossRest', { hp: b.hp, max: b.max }); }
  /** The arena's boss as the server has it. */
  bossIs({ on, left, hp, max, down, wait, dmg }) { const b = this.boss; Object.assign(b, { hp, max, dmg }); if (down > 0) { if (b.state !== 'down') { this.calmBoss(); Object.assign(b, { state: 'down', on: false }); } b.backAt = this.t + down; return; } if (b.state === 'down') Object.assign(b, { state: 'sleep', x: SHIP_X, y: b.homeY, move: null }); if (on) this.wake(left); else { if (b.on) this.restBoss(); b.againAt = this.t + (wait || 0); } }
  /** It has fallen. prize is 0 for somebody who never hit it. */
  beaten(prize) {
    const b = this.boss, id = this.relicId(5), near = b.state === 'awake', first = prize > 0 && !this.found[id], at = { x: b.x, y: b.y }; this.calmBoss(); Object.assign(b, { state: 'down', on: false, hp: 0, backAt: this.t + BOSS.rest, move: null, t: 0, hits: 0, ...at }); if (prize) this.bosses++;
    if (prize) this.earn(prize); if (near) { this.gain(3); this.air = this.airMax; } if (first) { this.found[id] = 1; this.relics[id] = 1; } this.say('bossDown', { kind: b.kind, prize, relic: first ? id : null, near, x: b.x, y: b.y }); if (first) { this.say('relic', { id }); this.progress('relic', 1); } if (prize) this.progress('boss', 1);
  }
  fight(dt) {
    const b = this.boss, d = dist(this, b), R = BOSSES[b.kind].r; b.hurt = Math.max(0, b.hurt - dt);
    if (b.on && !this.linked && this.t >= b.until) return this.restBoss();
    if (b.state === 'sleep') { if (b.on && Math.abs(this.x - SHIP_X) < 700 && this.y > 3950) { b.state = 'awake'; b.t = 0; b.turn = 0; b.alone = 0; b.gun = 1.5; b.move = { kind: 'roar', t: 0 }; this.say('bossWake', { kind: b.kind }); } return; }
    if (b.state !== 'awake') return;
    b.alone = d > 1050 ? b.alone + dt : 0; if (b.alone > 3) { this.calmBoss(); this.say('bossRest', { left: true, hp: b.hp, max: b.max }); return; }
    b.t += dt; if (b.gun > 0) { b.gun -= dt; if (b.gun <= 0) this.say('loaded'); } const move = b.move; move.t += dt; this[b.kind + 'Move'](b, move, dt);
    if (d < R * .82 + RADIUS && !b.hurt) this.hurt('boss', b.x, b.y);
    for (const s of this.shots) { s.life -= dt; s.vy += (s.fall || 0) * dt; if (s.chase) { const l = dist(s, this) || 1; s.vx += ((this.x - s.x) / l * s.chase - s.vx) * dt * 1.5; s.vy += ((this.y - s.y) / l * s.chase - s.vy) * dt * 1.5; } s.x += s.vx * dt; s.y += s.vy * dt; if (dist(s, this) < s.r + RADIUS * .8) { s.life = 0; this.hurt('shot', s.x, s.y); } }
    this.shots = this.shots.filter(s => s.life > 0 && s.y < this.data.height + 40);
    this.strike(dt);
    for (const c of this.clouds) { c.life -= dt; if (dist(c, this) < c.r) { this.slow = Math.max(this.slow, .3); this.blind = Math.max(this.blind, .6); } } this.clouds = this.clouds.filter(c => c.life > 0);
  }
  /** Beams, tentacles and falling rocks: first a warning, then the blow. */
  strike(dt) {
    for (const l of this.lines) { l.t += dt; l.live = l.t > l.tele; if (l.live && !l.rang) { l.rang = true; this.say('strike', { x: l.x2, y: l.y2, look: l.look }); } if (l.live) { const vx = l.x2 - l.x1, vy = l.y2 - l.y1, k = clamp(((this.x - l.x1) * vx + (this.y - l.y1) * vy) / (vx * vx + vy * vy), 0, 1); if (Math.hypot(this.x - l.x1 - vx * k, this.y - l.y1 - vy * k) < l.w / 2 + RADIUS * .7) this.hurt('strike', l.x1 + vx * k, l.y1 + vy * k); } }
    this.lines = this.lines.filter(l => l.t < l.tele + l.stay);
  }
  turnTo(b, list) { const angry = b.hp <= b.max / 2, kind = list.length > 1 ? list[b.turn++ % list.length] : list[0]; b.move = { kind, t: 0, angry, n: 0 }; }
  shot(x, y, a, speed, more) { this.shots.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: 20, life: 5, look: 'bubble', ...more }); }
  aim(b) { return Math.atan2(this.y - b.y, this.x - b.x); }
  crabMove(b, m, dt) {
    const home = b.homeY;
    if (m.kind === 'roar') { if (m.t > 1.4) this.turnTo(b, ['walk']); return; }
    if (m.kind === 'walk') { b.x += clamp(this.x - b.x, -1, 1) * 95 * dt; b.x = clamp(b.x, SHIP_X - 500, SHIP_X + 500); if (m.t > (m.angry ? 1 : 1.7)) this.turnTo(b, ['bubbles', 'charge', 'rocks', 'charge']); return; }
    if (m.kind === 'charge') { if (m.t < .95) { b.dir = this.x < b.x ? -1 : 1; b.x += Math.sin(m.t * 60) * 2; b.lift = Math.min(1, clamp((home - this.y) / 420, 0, 1)); m.ty = clamp(this.y, 4200, home); } else if (m.t < 1.9) { b.x = clamp(b.x + b.dir * 720 * dt, SHIP_X - 600, SHIP_X + 600); b.y += (m.ty - b.y) * Math.min(1, dt * 5); } else { b.y += (home - b.y) * Math.min(1, dt * 5); if (m.t > 2.6) { b.y = home; this.turnTo(b, ['walk']); } } return; }
    if (m.kind === 'bubbles') { const n = m.angry ? 11 : 8; if (m.t > .7 && m.n < n && m.t > .7 + m.n * .12) { this.shot(b.x + (m.n % 2 ? 110 : -110), b.y - 90, this.aim(b) + (m.n - n / 2) * .16, 215, { r: 24, life: 4.6 }); m.n++; if (m.n === 1) this.say('spit', { x: b.x, y: b.y }); } if (m.t > 2.6) this.turnTo(b, ['walk']); return; }
    if (m.kind === 'rocks') { const n = m.angry ? 7 : 5; if (!m.n) { m.n = 1; for (let i = 0; i < n; i++) { const x = clamp(this.x + (i - (n - 1) / 2) * 190 + (this.r() - .5) * 70, SHIP_X - 650, SHIP_X + 650); this.lines.push({ x1: x, y1: 4030, x2: x, y2: 4740, w: 66, tele: 1 + i * .08, stay: .35, t: 0, look: 'rock' }); } } if (m.t > 2.3) this.turnTo(b, ['walk']); }
  }
  octopusMove(b, m, dt) {
    b.y = b.homeY + Math.sin(b.t * 1.3) * 26; if (m.kind !== 'roar') b.x += clamp(this.x - b.x, -1, 1) * 38 * dt; b.x = clamp(b.x, SHIP_X - 400, SHIP_X + 400);
    if (m.kind === 'roar') { if (m.t > 1.4) this.turnTo(b, ['wait']); return; }
    if (m.kind === 'wait') { if (m.t > (m.angry ? .8 : 1.5)) this.turnTo(b, ['tentacles', 'ink', 'spin', 'tentacles', 'spin']); return; }
    if (m.kind === 'tentacles') { const n = m.angry ? 5 : 3; if (m.n < n && m.t > m.n * .42) { m.n++; const x = clamp(this.x + this.vx * .5, SHIP_X - 640, SHIP_X + 640); this.lines.push({ x1: x, y1: 4760, x2: x + (this.r() - .5) * 120, y2: Math.max(4060, this.y - 90), w: 60, tele: .95, stay: .5, t: 0, look: 'tentacle' }); } if (m.t > 3) this.turnTo(b, ['wait']); return; }
    if (m.kind === 'ink') { if (!m.n && m.t > .5) { m.n = 1; this.say('spit', { x: b.x, y: b.y }); for (let i = 0; i < (m.angry ? 4 : 3); i++) this.clouds.push({ x: clamp(this.x + (i - 1) * 210 + (this.r() - .5) * 90, SHIP_X - 620, SHIP_X + 620), y: clamp(this.y + (this.r() - .5) * 260, 4110, 4660), r: 125, life: 6 }); } if (m.t > 1.5) this.turnTo(b, ['wait']); return; }
    if (m.kind === 'spin') { const n = m.angry ? 30 : 20; if (m.n < n && m.t > .6 + m.n * .085) { this.shot(b.x, b.y + 20, m.n * .72 + b.turn, 190, { r: 20, life: 4.4 }); if (!(m.n++ % 6)) this.say('spit', { x: b.x, y: b.y }); } if (m.t > 3.6) this.turnTo(b, ['wait']); }
  }
  guardianMove(b, m, dt) {
    b.y = b.homeY + Math.sin(b.t * 1.1) * 34; b.x += ((SHIP_X + Math.sin(b.t * .5) * 260) - b.x) * Math.min(1, dt * .8);
    if (m.kind === 'roar') { if (m.t > 1.4) this.turnTo(b, ['wait']); return; }
    if (m.kind === 'wait') { if (m.t > (m.angry ? .7 : 1.4)) this.turnTo(b, ['beam', 'fists', 'spiral', 'beam', 'pillars']); return; }
    if (m.kind === 'beam') { const n = m.angry ? 3 : 2; if (m.n < n && m.t > .1 + m.n * 1.05) { const a = this.aim(b); m.n++; this.lines.push({ x1: b.x, y1: b.y - 30, x2: b.x + Math.cos(a) * 1000, y2: b.y - 30 + Math.sin(a) * 1000, w: 48, tele: .85, stay: .45, t: 0, look: 'beam' }); } if (m.t > 3.4) this.turnTo(b, ['wait']); return; }
    if (m.kind === 'fists') { if (!m.n && m.t > .6) { m.n = 1; this.say('spit', { x: b.x, y: b.y }); for (const s of m.angry ? [-1, 0, 1] : [-1, 1]) this.shot(b.x + s * 190, b.y, s < 0 ? Math.PI : s ? 0 : -Math.PI / 2, 120, { r: 30, life: 5, chase: 225, look: 'fist' }); } if (m.t > 3.2) this.turnTo(b, ['wait']); return; }
    if (m.kind === 'spiral') { const n = m.angry ? 36 : 26; if (m.n < n && m.t > .5 + m.n * .08) { for (const o of [0, Math.PI]) this.shot(b.x, b.y, m.n * .33 + o, 175, { r: 18, life: 4.6, look: 'orb' }); if (!(m.n++ % 7)) this.say('spit', { x: b.x, y: b.y }); } if (m.t > 4) this.turnTo(b, ['wait']); return; }
    if (m.kind === 'pillars') { if (!m.n) { m.n = 1; const shift = (this.r() - .5) * 120; for (let i = 0; i < 6; i++) this.lines.push({ x1: SHIP_X - 580 + i * 230 + shift, y1: 4040, x2: SHIP_X - 580 + i * 230 + shift, y2: 4750, w: 70, tele: 1.05, stay: .5, t: 0, look: 'pillar' }); } if (m.t > 2.3) this.turnTo(b, ['wait']); }
  }
}
