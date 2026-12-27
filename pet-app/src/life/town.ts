import * as THREE from 'three';
import { BEACH, BEDS, DIGS, LAMPS, ROCKS, TREES, WEEDS } from '../../lib/coast-spots.mjs';
import { FOLK, about, balloonSlot, chooseCritter, clock, homeFruit, rockHits, today, weather, type LifeAction, type LifeResult, type Plan } from '../../lib/life-rules.mjs';
import { Bits } from './bits';
import './life.css';
import './town.css';
import { pieceAt, Tunes } from './tunes';
import { Palette, forgetSurfaces, loadSurfaces, shared } from './materials';
import { forgetModels, loadModel, makeProp, type Prop } from './models';
import { Play, type Job, type PlayApp } from './play';
import { GLYPH, say } from './words';
import { shaped } from './shells';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Spot = { x: number; z: number };
type At = Spot & { y: number };
export type Water = 'pond' | 'river' | 'sea';
/** What this needs of the town it is played in: see coast3d/view.ts. */
export interface TownWorld {
  root: HTMLElement; scene: THREE.Scene; lite: boolean; reduced: boolean;
  floor(x: number, z: number): number;
  /** Which water lies here, where a float could rest on it. */
  water(x: number, z: number): Water | null;
  pet(): At & { heading: number; speed: number; height: number; standing: boolean };
  eye(): At; night(): number;
  turn(to: Spot): void; hop(strength: number): void;
  /** Bring the camera nearer, and partly onto something; with nothing, back to how it was. */
  frame(reach?: number, at?: At, share?: number, pitch?: number, side?: number): void;
  resident(id: string): At | null; talking(id: string | null): void;
  story(id: string, tell?: boolean): boolean; favoured(): void; jobs(id: string): Job[]; job(id: string, what: Job): void; map(): void; release(): void;
  /** The light the hour calls for, unless the pupil has chosen another. */
  daylight(mode: 'day' | 'dusk' | 'night' | 'rain'): void;
  /** Keep the grass short round these. */
  mow(spots: readonly (readonly [number, number])[]): void;
  /** Rock a tree's leaves. */
  sway(x: number, z: number, tilt: number): void;
}
type Tool = 'net' | 'rod' | 'shovel' | 'axe' | 'can';
type Target = { key: string; kind: string; x: number; z: number; r: number; label: string; tool?: Tool; i: number; more?: string };
type Bug = { id: string; prop: Prop; x: number; y: number; z: number; hx: number; hz: number; hy: number; t: number; age: number; state: 'sit' | 'fly' | 'flee'; seed: number; where: string; face: number };
type Fish = { id: string; mesh: THREE.Mesh; x: number; z: number; a: number; goal: Spot; size: number; pause: number; want: boolean; where: Water; age: number; leaving: boolean };
type Loose = { prop: THREE.Object3D; vx: number; vy: number; vz: number; t: number; floor: number; fly: number };
type Still = { prop: THREE.Object3D; size: number };
const ease = (a: number, b: number, dt: number, k = 8) => a + (b - a) * (1 - Math.exp(-dt * k)), rand = (n: number) => (Math.random() - .5) * n;
/** Where the fruit hangs: the turn from the side one stands on, how far out from the trunk, and how high, for a tree of size 1. */
const HANG = [[-.66, 1.32, 2.28], [.6, 1.36, 2.16], [.02, 1.3, 2.62]];
const TOOLS: Tool[] = ['net', 'rod', 'shovel', 'axe', 'can'], DROPS = ['thing-wood', 'thing-twig', 'thing-stone', 'thing-clay', 'thing-iron', 'thing-gold', 'thing-petals', 'thing-acorn', 'thing-weed', 'fish-boot', 'bug-bee'];
/** Small things fade in by growing between these distances, long before they could be made out. */
const FAR = 46, NEAR = 36, SURFACE = .035;

/** Gathering, fishing, bugs and neighbours in Moonbay: the pupil's daily life, laid over the town as it stands. */
export class TownLife {
  readonly play: Play; readonly hud = document.createElement('div'); readonly root = document.createElement('div');
  /** What the action button would do now, how near it is, and the smaller second choice. */
  hint: { label: string; hot?: boolean; more?: string } | null = null; reach = 9;
  private group = new THREE.Group(); private shelf = new THREE.Group(); private palette: Palette; private bits!: Bits; private plan: Plan; private open = false; private gone = false; private busy = false; private beat = 0;
  private tools = {} as Record<Tool, Prop>; private tool?: Tool; private swing = 0; private swingKind: 'chop' | 'sweep' | 'cast' = 'chop'; private bob = 0; private swungAt = 0;
  private still: Still[] = []; private fruit = new Map<number, Prop[]>(); private digs: (THREE.Object3D | null)[] = []; private weeds: (THREE.Object3D | null)[] = []; private shells: (THREE.Object3D | null)[] = []; private bottle: THREE.Object3D | null = null;
  private bugs: Bug[] = []; private fish: Fish[] = []; private loose: Loose[] = []; private shaking = new Map<number, number>(); private balloon: { prop: Prop; x: number; y: number; z: number; way: Spot; slot: number; gift?: boolean; down?: number; t: number } | null = null; private balloonWait = 25;
  private near: Target | null = null; private cast: { x: number; z: number; t: number; fish?: Fish; nibble: number; state: 'air' | 'wait' | 'bite'; at: number; dip: number } | null = null; private bobber!: Prop; private line!: THREE.Line; private reveal: THREE.Object3D | null = null;
  private seen = new THREE.Vector3(); private look = 0; private spawn = 0; private cull = 0; private star = 0; private starWait = 14; private ambient = 5; private making = false; private later = new Set<number>(); private day = '';
  private shape?: THREE.BufferGeometry; private shade = new THREE.MeshBasicMaterial({ color: '#062a4a', transparent: true, opacity: .62, depthWrite: false }); private paper = new THREE.MeshLambertMaterial({ color: '#fff3d6' }); private extra: THREE.BufferGeometry[] = [];

  constructor(private world: TownWorld, private app: PlayApp) {
    this.palette = new Palette(world.lite); this.plan = this.today(); this.group.name = 'daily-life'; this.root.className = 'life-root life-town'; this.hud.className = 'life-hud'; this.hud.hidden = true; this.root.append(this.hud); world.root.append(this.root);
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'click', 'wheel'] as const) this.root.addEventListener(type, e => e.stopPropagation());
    this.hud.addEventListener('click', this.tap);
    this.play = new Play(app, { root: this.root, hud: this.hud, town: true, release: () => world.release(), emote: () => this.bits.burst('heart', this.head(), { n: 5, spread: .5 }), feel: (id, kind) => { const at = world.resident(id); if (at) this.bits.burst(kind, { x: at.x, y: at.y + 1.5, z: at.z }, { n: kind === 'heart' ? 5 : 2, spread: .4, up: .7, size: .36 }); }, chat: id => { if (!id) { world.talking(null); world.frame(); world.favoured(); } }, settle: () => this.settle(), story: (id, tell) => world.story(id, tell), jobs: id => world.jobs(id), job: (id, what) => world.job(id, what), map: () => world.map(), hall: () => app.go('hall') });
  }
  private get zh() { return this.app.locale === 'zh-HK'; }
  private get store() { return this.app.store; }
  private get done() { return this.store.state.done; }
  private today() { const s = this.store.state; this.day = s.day; return today(s.seed, s.day); }
  private head() { const p = this.world.pet(); return { x: p.x, y: p.y + p.height + .25, z: p.z }; }
  /** The pet must stand still for what is going on. */
  get holds() { return this.busy || Boolean(this.reveal) || this.play.open_; }
  get casting() { return Boolean(this.cast); }
  get object() { return this.group; }

  // ---- setting out ---------------------------------------------------------------------------------------------------------
  /** Fetch today's things and stand them in the town, while the loading card is still up. */
  async load() {
    const { palette, world } = this, { month } = clock(this.store.now()), critters = [...new Set([...Array(24).keys()].flatMap(h => [...about('fish', month, h), ...about('bug', month, h)].map(c => c.id)))];
    const shelf = [...new Set([...TOOLS.map(t => 'tool-' + t), 'bobber', 'balloon', homeFruit(this.store.state.seed), ...this.plan.shells.map(s => s.what), ...this.plan.digs.map(d => d.what).filter(w => w !== 'glow'), ...DROPS, ...critters])];
    const [bits] = await Promise.all([Bits.make(world.lite ? 110 : 200), loadSurfaces(world.lite ? 256 : 512), ...shelf.map(id => loadModel(id))]); if (this.gone) { bits.dispose(); return; }
    this.bits = bits; shared.bend.value = 0; shared.snow.value = 0; this.group.add(bits);
    for (const t of TOOLS) { this.tools[t] = this.plain(await makeProp('tool-' + t, palette)); this.tools[t].visible = false; this.group.add(this.tools[t]); }
    this.bobber = this.plain(await makeProp('bobber', palette)); this.line = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(27), 3)), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: .8 })); this.line.frustumCulled = false; this.bobber.visible = this.line.visible = false; this.group.add(this.bobber, this.line);
    // One of everything that may turn up later, so that its shape and shaders are ready before play begins.
    for (const id of shelf) this.shelf.add(this.plain(await makeProp(id, palette))); this.shelf.add(new THREE.Mesh(this.fishShape(), this.shade)); this.shelf.visible = false; this.group.add(this.shelf);
    await this.setOut(); if (this.gone) return; world.scene.add(this.group); this.light();
  }
  private tunes?: Tunes;
  private music() { const { hour, month } = clock(this.store.now()); (this.tunes ??= new Tunes(this.app.audio)).play(pieceAt(hour, month === 12 || month < 3)); }
  private light() { const { hour, day } = clock(this.store.now()); this.world.daylight(hour >= 18.5 || hour < 6 ? 'night' : hour >= 17 ? 'dusk' : weather(day) === 'wet' ? 'rain' : 'day'); }
  /** Nothing small casts a real shadow: the town's are drawn seldom, and would stay behind when the thing is gone. */
  private plain<T extends THREE.Object3D>(prop: T) { prop.traverse(o => { o.castShadow = false; }); return prop; }
  private async setOut() {
    const { palette, plan, done, world } = this, put = (prop: THREE.Object3D, x: number, z: number, y = .02) => { prop.position.set(x, world.floor(x, z) + y, z); this.plain(prop); this.group.add(prop); this.still.push({ prop, size: prop.scale.x }); return prop; }, add = async (id: string, x: number, z: number, y = .02, size = 1) => { const p = await makeProp(id, palette); p.scale.setScalar(size); p.rotation.y = x * 5; return put(p, x, z, y); };
    this.world.mow([...this.plan.digs.map(d => d.at), ...this.plan.weeds, ...this.plan.shells.map(s => s.at), this.plan.bottle].flatMap(at => at ? [[at[0], at[1]] as const] : []));
    const fruit = homeFruit(this.store.state.seed);
    // Fruit hangs in the tree's own shade, so it is painted brighter than the leaves round it.
    (await makeProp(fruit, palette)).traverse(o => { const g = (o as THREE.Mesh).geometry, c = g?.attributes.color; if (!c || g.userData.bright) return; const n = c.itemSize, v = new Float32Array(c.count * n); for (let i = 0; i < c.count; i++) for (let k = 0; k < n; k++) v[i * n + k] = c.getComponent(i, k) * (k < 3 ? 1.8 : 1); g.setAttribute('color', new THREE.BufferAttribute(v, n)); g.userData.bright = true; });
    await Promise.all(TREES.map(async ([kind, x, z, size, sx, sz], i) => { if (kind !== 'f' || done['t' + i]) return; const list: Prop[] = []; for (const [turn, out, y] of HANG) { const a = Math.atan2(sx - x, sz - z) + turn, r = out * size; list.push(await add(fruit, x + Math.sin(a) * r, z + Math.cos(a) * r, y * size, 1.05) as Prop); } const base = world.floor(x, z); list.forEach((p, k) => { p.position.y = base + HANG[k][2] * size; }); this.fruit.set(i, list); }));
    // turned earth: a pale mound with a dark star of cracks, or a golden one where something glows
    const earth = [false, true].map(glow => { const parts = [shaped(new THREE.CylinderGeometry(.33, .44, .05, 22).translate(0, .02, 0), glow ? '#e8c46a' : '#c89f69', 'stone'), shaped(new THREE.TorusGeometry(.36, .055, 6, 22).rotateX(Math.PI / 2).scale(1, .6, 1).translate(0, .035, 0), glow ? '#f3d88a' : '#b48851', 'stone')]; for (let k = 0; k < 5; k++) parts.push(shaped(new THREE.CapsuleGeometry(.04, .2, 3, 6).rotateX(Math.PI / 2).scale(1, .4, 1).translate(0, .05, .13).rotateY(k * 1.257), glow ? '#fff3b0' : '#3d2817', 'paint')); const g = mergeGeometries(parts)!; for (const p of parts) p.dispose(); this.extra.push(g); return g; });
    this.digs = plan.digs.map((d, i) => { if (done['d' + i]) return null; const glow = d.what === 'glow', g = new THREE.Mesh(earth[+glow], palette.surface); g.receiveShadow = true; g.userData.glow = glow; g.scale.setScalar(1.9); return put(g, d.at[0], d.at[1], .025); });
    this.weeds = await Promise.all(plan.weeds.map((w, i) => done['g' + i] ? null : add('thing-weed', w[0], w[1], 0, 2.3))); this.shells = await Promise.all(plan.shells.map((s, i) => done['s' + i] ? null : add(s.what, s.at[0], s.at[1], .02, 1.9)));
    const b = plan.bottle; if (b && !done.bottle) { const bottle = new THREE.Group(), glass = new THREE.CapsuleGeometry(.12, .24, 4, 10).rotateZ(1.35), note = new THREE.CylinderGeometry(.06, .06, .26, 8).rotateZ(1.35); this.extra.push(glass, note); bottle.add(new THREE.Mesh(glass, palette.glass), new THREE.Mesh(note, this.paper)); bottle.scale.setScalar(1.9); this.bottle = put(bottle, b[0], b[1], .1); }
  }
  /** A new day came at five o'clock while the pupil was here. */
  private async renew() { this.plan = this.today(); for (const s of this.still) s.prop.removeFromParent(); this.still = []; this.fruit.clear(); this.making = true; try { await this.setOut(); } finally { this.making = false; } }
  /** The loading card is gone: put up the signs and let the day begin. */
  start() {
    if (this.open || this.gone) return; this.open = true; this.shelf.removeFromParent(); const round = (act: string, glyph: string, label: string) => `<button type="button" class="life-round ${glyph}" data-act="${act}"><span>${GLYPH[glyph]}</span><small>${label}</small></button>`, t = (zh: string, en: string) => this.zh ? zh : en;
    this.hud.innerHTML = `<div class="life-corner"><div class="life-purse"><span class="life-money">${GLYPH.shells}<b data-p="shells"></b></span><span class="life-money">${GLYPH.miles}<b data-p="miles"></b></span></div><div class="life-bagrow">${round('phone', 'phone', t('手機', 'Phone'))}${round('pockets', 'bag', t('口袋', 'Pockets'))}</div></div><div class="life-notes-box" aria-live="polite"></div><div class="life-chips"></div>`;
    this.hud.hidden = false; this.play.purse(); this.play.dots(); this.app.audio.setTheme('quiet'); this.music(); this.beat = window.setInterval(() => { this.store.tick(); this.light(); this.music(); if (this.store.state.day !== this.day && !this.making && !this.holds && !this.cast) void this.renew(); }, 4000); void this.critters(true);
    if (!this.store.state.taught) this.after(1400, () => void this.play.guide());
  }
  private tap = (e: Event) => { const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act; if (!act || this.busy || this.reveal) return; void this.app.audio.unlock(); this.play.sounds.play('tap'); this.stow(); this.play.open(act as 'phone' | 'pockets'); };
  key(e: KeyboardEvent) { if (!this.open) return false; if (this.play.key(e)) return true; if (this.holds) return e.code !== 'Escape'; const page = ({ KeyQ: 'phone', KeyE: 'pockets' } as const)[e.code as 'KeyQ']; if (page && !e.repeat) { this.stow(); this.play.open(page); return true; } return false; }
  private stow() { if (this.cast) this.reel(); }

  // ---- finding what to do ------------------------------------------------------------------------------------------------------
  private targets(p: Spot & { y: number }): Target[] {
    const out: Target[] = [], day = this.done, add = (t: Target) => { if (Math.hypot(t.x - p.x, t.z - p.z) < t.r + 1.8) out.push(t); }, rim = (x: number, z: number, sx: number, sz: number) => Math.max(.3, Math.hypot(sx - x, sz - z) - .65),
      from = (sx: number, sz: number) => Math.hypot(sx - p.x, sz - p.z) < 9 && Math.abs(this.world.floor(sx, sz) - p.y) < 1.8;
    TREES.forEach(([kind, x, z, , sx, sz], i) => { if (!from(sx, sz)) return; const left = (day['t' + i] ?? 0) < (kind === 'f' || kind === 'c' ? 1 : 4), wood = kind !== 'c' && (day['w' + i] ?? 0) < 3; if (left) add({ key: 't' + i, kind: 'tree', x, z, r: rim(x, z, sx, sz), label: kind === 'f' ? '搖樹摘果' : '搖樹', i, more: wood ? '砍木材' : undefined }); else if (wood) add({ key: 'w' + i, kind: 'chop', x, z, r: rim(x, z, sx, sz), label: '砍木材', tool: 'axe', i }); });
    ROCKS.forEach(([x, z, , sx, sz], i) => { if (from(sx, sz) && (day['r' + i] ?? 0) < rockHits(this.plan, i)) add({ key: 'r' + i, kind: 'rock', x, z, r: rim(x, z, sx, sz), label: '敲石頭', tool: 'shovel', i }); });
    BEDS.forEach(([x, z, sx, sz], i) => { if (!day['b' + i] && from(sx, sz)) add({ key: 'b' + i, kind: 'bed', x, z, r: rim(x, z, sx, sz), label: '澆花', tool: 'can', i }); });
    const lying = (list: (THREE.Object3D | null)[], key: string, kind: string, label: string, tool?: Tool) => list.forEach((o, i) => { if (o && Math.abs(o.position.y - p.y) < 1.4) add({ key: key + i, kind, x: o.position.x, z: o.position.z, r: .25, label, tool, i }); });
    lying(this.digs, 'd', 'dig', '挖一挖', 'shovel'); lying(this.weeds, 'g', 'weed', '拔雜草'); lying(this.shells, 's', 'shell', '拾貝殼'); lying([this.bottle], 'bottle', 'bottle', '打開瓶中信');
    this.bugs.forEach((b, i) => { if (b.state !== 'flee' && this.level(b, p)) add({ key: 'bug' + i, kind: 'bug', x: b.x, z: b.z, r: 1, label: '揮網！', tool: 'net', i }); });
    const b = this.balloon; if (b && Math.hypot(b.x - p.x, b.z - p.z) < (b.gift ? 1.7 : 7)) out.push({ key: 'air' + b.gift, kind: 'balloon', x: b.x, z: b.z, r: b.gift ? .6 : 6.4, label: b.gift ? '拆禮物' : '擲石仔打氣球', i: 0 });
    return out;
  }
  /** Whether a creature is at a height the net reaches: a pet flying over it, or up on a roof, is too far off. */
  private level(b: Bug, p: { y: number }) { const up = b.y - p.y; return up > -1.2 && up < 2.4; }
  private find(): Target | null {
    const p = this.world.pet(); this.reach = 9; if (!p.standing) return null;     let best: Target | null = null, score = 9; const rank: Record<string, number> = { chop: .1, bug: -.7, dig: -.1, shell: -.1, bottle: -.1, weed: 0, rock: 0, tree: .1, bed: .15, balloon: .3 };
    for (const t of this.targets(p)) { const d = Math.hypot(t.x - p.x, t.z - p.z) - t.r, facing = Math.cos(Math.atan2(t.x - p.x, t.z - p.z) - p.heading), v = d + (1 - facing) * .35 + (rank[t.kind] ?? 0); if (d < (t.kind === 'bug' ? 1.2 : 1) && v < score) { score = v; best = t; this.reach = Math.max(0, d); } }
    // A star waits for nothing but a bug already within reach.
    if (this.star > 0 && best?.kind !== 'bug') { this.reach = 0; return { key: 'star', kind: 'star', x: p.x, z: p.z, r: 0, label: '對流星許願', i: 0 }; }
    if (!best || best.kind === 'bed') { const w = this.throwable(); if (w) { this.reach = .9; return { key: 'water', kind: 'water', x: w.x, z: w.z, r: 0, label: '拋竿釣魚', tool: 'rod', i: 0 }; } } return best;
  }
  /** Where a line would land if cast this way. */
  private throwable(): Spot | null { const p = this.world.pet(); for (const turn of [0, .45, -.45]) for (const d of [3.4, 2.7, 2]) { const x = p.x + Math.sin(p.heading + turn) * d, z = p.z + Math.cos(p.heading + turn) * d; if (this.world.water(x, z)) return { x, z }; } return null; }
  private wear(tool?: Tool) { if (this.tool === tool) return; if (this.tool) this.tools[this.tool].visible = false; this.tool = tool; if (tool) { this.tools[tool].visible = true; this.tools[tool].scale.setScalar(.01); } }

  // ---- doing it ------------------------------------------------------------------------------------------------------------------
  private after(ms: number, f: () => void) { const id = window.setTimeout(() => { this.later.delete(id); if (!this.gone) f(); }, ms); this.later.add(id); }
  private work(ms: number, f: () => void) { this.busy = true; this.after(ms, () => { this.busy = false; f(); }); }
  private use(kind: 'chop' | 'sweep' | 'cast') { this.swing = 1; this.swingKind = kind; }
  private get sound() { return this.play.sounds; }
  /** Do what the button says. False when there is nothing here to do. */
  act(second = false) { if (!this.open) return false; if (this.cast) { this.pull(); return true; } if (this.holds) return true; const t = this.near = this.find(); if (!t) return false; void this.app.audio.unlock(); this.world.release(); this.perform(second && t.more ? { ...t, kind: 'chop', tool: 'axe' } : t); return true; }
  private perform(t: Target) {
    const p = this.world.pet(), { sound, bits, play } = this, base = this.world.floor(t.x, t.z), mid = { x: (p.x + t.x) / 2, z: (p.z + t.z) / 2 }, edge = { x: t.x + (p.x - t.x) * .45, z: t.z + (p.z - t.z) * .45 }; if (t.kind === 'star') { this.star = 0; const r = play.act({ kind: 'wish' }); if (r) { sound.play('wish'); bits.burst('spark', this.head(), { n: 14, spread: .8, up: 1.4, life: 1.8 }); this.tell('許了一個願望！里數 +20'); } return; }
    this.world.turn(t); if (t.tool) this.wear(t.tool);
    if (t.kind === 'tree') { this.world.hop(1.6); this.work(240, () => { const size = TREES[t.i][3]; this.shaking.set(t.i, 1); sound.play('leaf'); bits.burst('leaf', { x: t.x, y: base + 2.3 * size, z: t.z }, { n: 10, spread: 1.4 * size, up: -.2, g: 1.2, life: 1.6, size: .24, spin: 4, color: TREES[t.i][0] === 'p' ? '#4f8a52' : '#84b95a' }); const r = play.act({ kind: 'shake', i: t.i }); if (!r) return; const fruit = this.fruit.get(t.i) ?? []; this.fruit.delete(t.i); for (const f of fruit) { this.forget(f); this.toss(f, .1); } if (r.say.bees !== undefined) void this.swarm(t); else if (!r.got.length && !r.furniture.length) this.tell('甚麼也沒有掉下來。'); else this.scatter(r, { ...edge, y: base + 1.9 * size }, fruit.length > 0); }); }
    else if (t.kind === 'chop') { this.use('chop'); this.work(300, () => { this.shaking.set(t.i, .6); sound.play('chop'); bits.burst('dust', { ...mid, y: base + .6 }, { n: 6, color: '#d9a566', up: 1.2, out: .9, g: 4, size: .16 }); const r = play.act({ kind: 'chop', i: t.i }); if (r) this.scatter(r, { ...mid, y: base + .7 }); }); }
    else if (t.kind === 'rock') { this.use('chop'); this.work(300, () => { sound.play('clink'); bits.burst('star', { ...edge, y: base + .7 }, { n: 5, out: 1.1, up: 1.2, g: 3, life: .6, size: .22, spin: 5 }); const r = play.act({ kind: 'rock', i: t.i }); if (r) this.scatter(r, { ...edge, y: base + .9 }); }); }
    else if (t.kind === 'dig') { this.use('chop'); this.work(340, () => { sound.play('dig'); bits.burst('dust', { x: t.x, y: base + .15, z: t.z }, { n: 12, color: '#8a6340', up: 1.8, out: 1, g: 6, life: .7, size: .22 }); const r = play.act({ kind: 'dig', i: t.i }); if (!r) return; this.clear(this.digs, t.i); if (r.got[0]?.id === 'shells') { bits.burst('coin', { x: t.x, y: base + .6, z: t.z }, { n: 12, up: 2.4, out: .9, g: 6, life: 1 }); sound.play('coins'); void play.found('shells', r); } else void this.present(r.got[0].id, r); }); }
    else if (t.kind === 'weed') { this.world.hop(1.2); this.work(160, () => { sound.play('leaf'); if (play.act({ kind: 'weed', i: t.i })) this.pick(this.weeds, t.i); }); } else if (t.kind === 'shell') { this.world.hop(1.2); this.work(140, () => { if (play.act({ kind: 'shell', i: t.i })) { sound.play('get'); this.pick(this.shells, t.i); } }); }
    else if (t.kind === 'bottle') this.work(160, () => { const r = play.act({ kind: 'bottle' }); if (r) { sound.play('letter'); if (this.bottle) { this.forget(this.bottle); this.bottle.removeFromParent(); this.bottle = null; } void play.found('bottle', r); } });
    else if (t.kind === 'bed') { this.use('sweep'); this.work(420, () => { sound.play('water'); bits.burst('drop', { x: t.x, y: base + 1, z: t.z }, { n: 14, spread: .8, up: -.4, g: 3, life: .7, size: .16 }); const r = play.act({ kind: 'water', i: t.i }); this.after(350, () => bits.burst('spark', { x: t.x, y: base + .7, z: t.z }, { n: 9, spread: 1.1, up: .35, life: 1.2 })); if (r?.got.length) this.scatter(r, { ...edge, y: base + .8 }); }); }
    else if (t.kind === 'bug') this.net(); else if (t.kind === 'water') this.throwLine(t);
    else if (t.kind === 'balloon') { const b = this.balloon!; if (!b.gift) { this.use('sweep'); this.work(260, () => { sound.play('pop'); bits.burst('star', { x: b.x, y: b.y + 1.4, z: b.z }, { n: 10, out: 1.6, up: .8, life: .7 }); b.gift = true; for (const [name, part] of Object.entries(b.prop.parts)) if (/balloon/.test(name)) part.visible = false; }); } else { const r = play.act({ kind: 'balloon', i: b.slot }); if (r) { sound.play('big'); bits.burst('spark', { x: b.x, y: base + 1, z: b.z }, { n: 16, out: 1, up: 1.2 }); void play.found('balloon', r); } b.prop.removeFromParent(); this.balloon = null; } }
  }
  private tell(text: string) { this.play.note(say(text, this.zh)); }
  private forget(prop: THREE.Object3D) { this.still = this.still.filter(s => s.prop !== prop); }
  private clear(list: (THREE.Object3D | null)[], i: number) { const o = list[i]; if (o) { this.forget(o); o.removeFromParent(); } list[i] = null; }
  private pick(list: (THREE.Object3D | null)[], i: number) { const o = list[i]; if (o) { this.forget(o); this.toss(o, .3); } list[i] = null; }
  private net() {
    if (performance.now() - this.swungAt < 420) return; this.swungAt = performance.now(); this.use('sweep'); this.sound.play('swish'); this.busy = true;
    this.after(190, () => { this.busy = false; const p = this.world.pet(), i = this.bugs.findIndex(b => { const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz); return b.state !== 'flee' && this.level(b, p) && (d < .8 || d < 2.4 && Math.cos(Math.atan2(dx, dz) - p.heading) > .4); }); if (i >= 0) { const b = this.bugs[i], r = this.play.act({ kind: 'catch', id: b.id }); if (r) { b.prop.removeFromParent(); this.bugs.splice(i, 1); void this.present(b.id, r); } return; } for (const b of this.bugs) if (b.where !== 'chase' && this.level(b, p) && Math.hypot(b.x - p.x, b.z - p.z) < 3.2) b.state = 'flee'; });
  }
  private async swarm(t: Target) { const p = this.world.pet(); this.sound.play('buzz'); this.tell('蜂巢跌下來了！快揮網捉住蜜蜂！'); const prop = this.plain(await makeProp('bug-bee', this.palette)); prop.scale.setScalar(1.5); prop.position.set(t.x, p.y + 2.4, t.z); this.group.add(prop); this.bugs.push({ id: 'bug-bee', prop, x: t.x + (t.x - p.x), y: p.y + 2.4, z: t.z + (t.z - p.z), hx: p.x, hz: p.z, hy: 1, t: 0, age: 1, state: 'fly', seed: Math.random() * 9, where: 'chase', face: 0 }); }
  /** Hold a find up for the camera, as proudly as it deserves. */
  private async present(id: string, r: LifeResult) {
    this.busy = true; const prop = this.plain(await makeProp(id, this.palette)), { lo, hi } = prop.model.spec; prop.scale.setScalar(Math.max(.9, Math.min(1.9, 1.4 / Math.max(.4, hi[0] - lo[0])))); if (id.startsWith('bug')) prop.rotation.x = 1.15; const holder = new THREE.Group(); holder.add(prop); holder.userData.still = id.startsWith('bug'); holder.userData.lift = id.startsWith('bug') ? .42 : .16 - lo[1] * prop.scale.y; this.reveal = holder; this.group.add(holder); this.wear();
    const eye = this.world.eye(), p = this.world.pet(); this.world.turn(eye); this.world.frame(.62, { x: p.x, y: p.y + p.height * .9, z: p.z }, .6, .3); this.world.hop(2.2); this.busy = false; this.sound.play(r.say.first ? 'big' : 'get'); this.bits.burst('spark', this.head(), { n: 10, spread: 1.4, up: .9, size: .16 }); void this.play.found(id, r);
  }
  /** The card has been read: put the find away. */
  private settle() { if (!this.reveal) return; this.reveal.removeFromParent(); this.reveal = null; this.world.frame(); this.sound.play('store'); this.bits.burst('puff', this.head(), { n: 4, spread: .3, up: .2, size: .3 }); }
  private toss(prop: THREE.Object3D, up: number) { const p = prop.position, to = this.world.pet(), d = Math.hypot(to.x - p.x, to.z - p.z) || 1; this.loose.push({ prop, vx: (to.x - p.x) / d * .7 + rand(.8), vy: 1.6 + up * 4, vz: (to.z - p.z) / d * .7 + rand(.8), t: 0, floor: this.world.floor(p.x, p.z), fly: 0 }); }
  private scatter(r: LifeResult, at: At, already = false) {
    for (const g of r.got) { if (g.id === 'shells') { this.sound.play('coins'); this.bits.burst('coin', at, { n: 6, up: 1.8, out: .8, g: 6, life: .8 }); continue; } if (g.furniture) { this.sound.play('big'); void this.play.found('leaf', r); continue; } this.sound.play('get'); if (already) continue; for (let i = 0; i < Math.min(3, g.n); i++) void makeProp(g.id, this.palette).then(p => { if (this.gone) return; this.plain(p).position.set(at.x + (i - 1) * .3, at.y, at.z); this.group.add(p); this.toss(p, .1); }); }
  }
  /** Who would still like something fetched today. */
  favours(): string[] { return Object.keys(this.plan.asks).filter(id => !this.done['h' + id]); }
  /** Talk to a resident as a neighbour. False when they have no part in this. */
  meet(id: string) {
    if (!this.open || !FOLK[id] || this.holds) return false; this.stow(); this.wear(); const at = this.world.resident(id), p = this.world.pet(); this.world.release(); this.world.talking(id); if (at) { this.world.turn(at); this.world.frame(.72, { x: at.x, y: p.y - .9, z: at.z }, .5, .2, 1.05); } void this.app.audio.unlock(); void this.play.chat(id); return true;
  }

  // ---- fishing ---------------------------------------------------------------------------------------------------------------------
  private throwLine(t: Target) { this.use('cast'); this.wear('rod'); this.sound.play('cast'); this.busy = true; this.cast = { x: t.x, z: t.z, t: 0, nibble: 0, state: 'air', at: 0, dip: 0 }; this.after(420, () => { this.busy = false; const c = this.cast; if (!c) return; c.state = 'wait'; c.at = 1.2 + Math.random() * 1.2; this.bobber.visible = this.line.visible = true; this.world.frame(.95, { x: c.x, y: this.world.pet().y, z: c.z }, .4, undefined, .62); this.sound.play('plop'); this.bits.burst('drop', { x: c.x, y: SURFACE, z: c.z }, { n: 7, up: 1.3, out: .5, g: 5, life: .5, size: .15 }); if (!this.fish.some(f => Math.hypot(f.x - c.x, f.z - c.z) < 5)) void this.addFish({ x: c.x, z: c.z }, 3.2, 5.5); }); }
  private pull() {
    const c = this.cast!; if (c.state === 'air') return; const f = c.fish, hit = c.state === 'bite'; this.reel(); this.use('chop');
    if (hit && f) { this.sound.play('splash'); this.bits.burst('drop', { x: c.x, y: SURFACE, z: c.z }, { n: 16, up: 2.4, out: 1, g: 6, life: .8, size: .2 }); this.fish = this.fish.filter(x => x !== f); f.mesh.removeFromParent(); const r = this.play.act(f.id === 'fish-boot' ? { kind: 'junk' } : { kind: 'catch', id: f.id }); this.busy = true; this.after(320, () => { this.busy = false; if (r) void this.present(f.id, r); }); }
    else { this.sound.play('reel'); if (f && c.nibble) { f.want = false; f.pause = 6; this.tell('太早拉起了，等魚漂沉下去才拉！'); } }
  }
  private reel() { if (this.cast && this.cast.state !== 'air') this.world.frame(); this.cast = null; this.bobber.visible = this.line.visible = false; }
  private fishShape() { return this.shape ??= (() => { const h = new THREE.Shape(); h.moveTo(.5, 0); h.bezierCurveTo(.4, .2, 0, .2, -.32, .04); h.lineTo(-.52, .15); h.lineTo(-.46, 0); h.lineTo(-.52, -.15); h.lineTo(-.32, -.04); h.bezierCurveTo(0, -.2, .4, -.2, .5, 0); return new THREE.ShapeGeometry(h, 8).rotateX(-Math.PI / 2); })(); }
  private addFish(about_: Spot, from: number, to: number) {
    const { hour, month } = clock(this.store.now()); for (let i = 0; i < 24; i++) { const a = Math.random() * 6.283, r = from + Math.random() * (to - from), x = about_.x + Math.cos(a) * r, z = about_.z + Math.sin(a) * r, where = this.world.water(x, z); if (!where || this.fish.some(f => Math.hypot(f.x - x, f.z - z) < 2.4)) continue;
      const list = about('fish', month, hour, where), c = list.length ? chooseCritter(list, Math.random) : null, boot = !c || Math.random() < .06, size = boot ? 2 : c.size, mesh = new THREE.Mesh(this.fishShape(), this.shade); mesh.renderOrder = 3; mesh.scale.setScalar(.001); this.group.add(mesh); this.fish.push({ id: boot ? 'fish-boot' : c!.id, mesh, x, z, a: Math.random() * 6, goal: { x, z }, size, pause: Math.random() * 2, want: false, where, age: 0, leaving: false }); return true; } return false;
  }

  /** A snowman of the pupil's own stands in the Snow Kingdom: snow and stars to craft with. */
  snowman() { this.play.act({ kind: 'snowman', score: 2 }); }
  // ---- bugs, fish and what drifts by ----------------------------------------------------------------------------------------------------
  /** Keep a few creatures about the pet. New ones come far off or behind its back, and grow in rather than appear. */
  private async critters(first = false) {
    const p = this.world.pet(), eye = this.world.eye(), { hour, month } = clock(this.store.now()), hidden = (x: number, z: number) => first || (x - eye.x) * (p.x - eye.x) + (z - eye.z) * (p.z - eye.z) < 0, close = <T extends Spot>(list: T[], r: number) => list.filter(s => Math.hypot(s.x - p.x, s.z - p.z) < r);
    for (const f of this.fish) if (Math.hypot(f.x - p.x, f.z - p.z) > 44 && !f.want) f.leaving = true; for (let i = close(this.fish, 10).length; i < 2; i++) if (!this.addFish(p, 3.6, 9.5)) break; for (let i = close(this.fish, 30).length; i < 6; i++) if (!this.addFish(p, 7, 22)) break;
    const kinds = about('bug', month, hour).filter(c => c.where !== 'nest'); let n = close(this.bugs, 34).length; if (!kinds.length) return;
    for (let tries = 0; n < 6 && tries < 14; tries++) {
      const c = chooseCritter(kinds, Math.random), pickFrom = <T extends readonly unknown[]>(list: readonly T[], x: number, z: number) => { const here = list.filter(s => { const d = Math.hypot(+(s[x] as number) - p.x, +(s[z] as number) - p.z); return d < 34 && d > (first ? 5 : 9); }); return here[Math.floor(Math.random() * here.length)]; }; let at: [number, number, number, number] | null = null;
      if (c.where === 'flower') { const b = pickFrom(BEDS, 0, 1); if (b) at = [b[0] + rand(.8), .95, b[1] + rand(.8), 0]; } else if (c.where === 'lamp') { const l = pickFrom(LAMPS, 0, 1); if (l) at = [l[0] + .4, 1.6, l[1] + .4, 0]; }
      else if (c.where === 'tree') { const t = pickFrom(TREES, 1, 2); if (t) { const turn = Math.atan2(t[4] - t[1], t[5] - t[2]), r = .3 * t[3] + .06; at = [t[1] + Math.sin(turn) * r, 1.05, t[2] + Math.cos(turn) * r, turn]; } }
      else if (c.where === 'water') { const b = pickFrom(BEACH.filter(s => s[2]), 0, 1); if (b) at = [b[0] + rand(1.5), 1, b[1] + rand(1.5), 0]; } else { const g = pickFrom(Math.random() < .5 ? WEEDS : DIGS, 0, 1); if (g) at = [g[0] + rand(2), .05, g[1] + rand(2), 0]; }
      if (!at || this.bugs.some(b => Math.hypot(b.x - at![0], b.z - at![2]) < 2) || !hidden(at[0], at[2]) && Math.hypot(at[0] - p.x, at[2] - p.z) < 15) continue; const prop = this.plain(await makeProp(c.id, this.palette)); if (this.gone) return; prop.scale.setScalar(.001); this.group.add(prop); const y = this.world.floor(at[0], at[2]) + at[1]; prop.position.set(at[0], y, at[2]); n++;
      this.bugs.push({ id: c.id, prop, x: at[0], y, z: at[2], hx: at[0], hz: at[2], hy: y, t: Math.random() * 6, age: 0, state: ['flower', 'water', 'lamp'].includes(c.where) ? 'fly' : 'sit', seed: Math.random() * 9, where: c.where, face: at[3] });
    }
  }
  private moveBugs(dt: number, t: number) {
    const p = this.world.pet(), running = p.speed > 4.4;
    this.bugs = this.bugs.filter(b => { const d = Math.hypot(b.x - p.x, b.z - p.z), { prop } = b; b.t += dt; b.age = Math.min(1, b.age + dt * 1.4); if (d > 60) { prop.removeFromParent(); return false; }
      if (b.where === 'chase') { const k = Math.min(1, dt * 1.5); b.x += (p.x + Math.sin(t * 3) * .8 - b.x) * k; b.z += (p.z + Math.cos(t * 2.3) * .8 - b.z) * k; b.y += (p.y + 1.1 - b.y) * k; if (b.t > 7 && !this.holds) { this.play.act({ kind: 'stung' }); this.sound.play('no'); this.tell('哎呀，被蜜蜂叮了一下！'); this.bits.burst('star', this.head(), { n: 8, spread: .5 }); this.world.hop(2.4); prop.removeFromParent(); return false; } }
      else if (b.state === 'flee') { b.y += dt * 3.2; b.x += Math.sin(b.seed * 5) * dt * 3; b.z += Math.cos(b.seed * 5) * dt * 2; if (b.y > b.hy + 8) { prop.removeFromParent(); return false; } }
      else { if (!this.reveal && this.level(b, p) && (d < 2.8 && running || d < 1.1 && p.speed > 2 && Math.random() < dt * 1.2)) { b.state = 'flee'; this.bits.burst('alert', { x: b.x, y: b.y + .4, z: b.z }, { size: .3 }); }
        if (b.state === 'fly') { const r = b.where === 'lamp' ? .5 : 1.15; b.x = b.hx + Math.sin(t * .7 + b.seed) * r + Math.sin(t * 1.9 + b.seed) * .2; b.z = b.hz + Math.cos(t * .53 + b.seed * 2) * r * .7; b.y = b.hy + .25 + Math.sin(t * 1.7 + b.seed) * .22; } else if (b.where === 'ground') { if (b.t > 3) { b.t = 0; const x = b.hy ? b.x + rand(1.4) : b.x, z = b.z + rand(1.4); if (Math.abs(this.world.floor(x, z) + .05 - b.hy) < .3) { b.hx = x; b.hz = z; } } const k = dt * (b.id === 'bug-snail' ? .25 : .9); b.x += (b.hx - b.x) * k; b.z += (b.hz - b.z) * k; b.y = this.world.floor(b.x, b.z) + .05; } }
      const mx = b.x - prop.position.x, mz = b.z - prop.position.z; prop.position.set(b.x, b.y, b.z); prop.scale.setScalar((b.where === 'chase' ? 1.5 : b.where === 'ground' ? .85 : .95) * b.age); prop.rotation.order = 'YXZ';
      if (b.where === 'tree' && b.state === 'sit') { prop.rotation.y = b.face; prop.rotation.x = -1.35; } else if (Math.hypot(mx, mz) > .002) { let turn = Math.atan2(mx, mz) - prop.rotation.y; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); prop.rotation.y += turn * Math.min(1, dt * 6); prop.rotation.x = 0; }
      if (prop.parts.wingl) { const quick = b.where === 'water' || b.where === 'chase', f = Math.sin(t * (quick ? 40 : 13) + b.seed) * (quick ? .4 : .85) + .25; prop.parts.wingl.rotation.z = f; if (prop.parts.wingr) prop.parts.wingr.rotation.z = -f; } return true; });
  }
  private moveFish(dt: number, t: number) {
    const c = this.cast, p = this.world.pet();
    this.fish = this.fish.filter(f => { f.age = Math.max(0, Math.min(1, f.age + (f.leaving ? -dt : dt * .9))); if (f.leaving && !f.age) { f.mesh.removeFromParent(); return false; } f.pause -= dt; if (f.want && !c) { f.want = false; f.pause = 0; }
      if (c && c.state === 'wait' && !c.fish && c.at <= 0 && !f.leaving && Math.hypot(f.x - c.x, f.z - c.z) < 6) { c.fish = f; f.want = true; }
      const goal = f.want && c ? c : f.goal, dx = goal.x - f.x, dz = goal.z - f.z, d = Math.hypot(dx, dz), hold = .62 + f.size * .12;
      if (d > (f.want ? hold : .15) && f.pause <= 0) { let turn = Math.atan2(-dz, dx) - f.a; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); f.a += turn * Math.min(1, dt * 3.4); const v = (f.want ? 1.5 : .55) * dt, nx = f.x + Math.cos(f.a) * v, nz = f.z - Math.sin(f.a) * v; if (f.want || this.world.water(nx, nz)) { f.x = nx; f.z = nz; } else { f.goal = { x: f.x - Math.cos(f.a) * 2, z: f.z + Math.sin(f.a) * 2 }; f.pause = .3; } }
      else if (!f.want && f.pause <= 0) { f.pause = .8 + Math.random() * 2.5; for (let i = 0; i < 8; i++) { const x = f.x + rand(6), z = f.z + rand(6); if (this.world.water(x, z)) { f.goal = { x, z }; break; } } }
      f.mesh.position.set(f.x, SURFACE, f.z); f.mesh.rotation.y = f.a + Math.sin(t * 5 + f.size) * .09; f.mesh.scale.setScalar((.95 + f.size * .3) * f.age); return true; });
    if (!c) return; c.t += dt; c.at -= dt; let sink = Math.sin(t * 2.4) * .02;
    if (c.state === 'wait' && c.fish) { if (Math.hypot(c.fish.x - c.x, c.fish.z - c.z) < .8 + c.fish.size * .13 && c.at <= 0) { if (!c.nibble || c.nibble < 4 && Math.random() < .55) { c.nibble++; c.at = .7 + Math.random() * .9; c.dip = .1; this.sound.play('nibble'); this.bits.burst('puff', { x: c.x, y: SURFACE, z: c.z }, { n: 2, up: .02, out: .3, size: .14, life: .5 }); } else { c.state = 'bite'; c.at = 1.15 - c.fish.size * .05; this.sound.play('bite'); this.bits.burst('drop', { x: c.x, y: SURFACE, z: c.z }, { n: 9, up: 1.6, out: .8, g: 5, life: .5, size: .17 }); this.bits.burst('alert', this.head(), { size: .5, up: .3, life: .8 }); } } }
    else if (c.state === 'bite') { sink = -.3; if (c.at <= 0) { this.tell('魚走了…'); c.fish!.leaving = true; c.fish!.want = false; this.reel(); this.use('chop'); this.sound.play('plop'); return; } }
    else if (c.state === 'wait' && c.at < -12) { this.reel(); this.tell('這裏暫時沒有魚，留意水面的黑影再拋竿。'); return; }
    if (p.speed > 1.2 && c.state !== 'air') { this.reel(); return; }
    c.dip = ease(c.dip, 0, dt, 7); this.bobber.position.set(c.x, SURFACE + sink - c.dip, c.z);
    const at = this.line.geometry.attributes.position, tip = new THREE.Vector3(0, 1.5, 0).applyEuler(this.tools.rod.rotation).add(this.tools.rod.position), end = this.bobber.position; for (let i = 0; i < 9; i++) { const k = i / 8; at.setXYZ(i, tip.x + (end.x - tip.x) * k, tip.y + (end.y + .1 - tip.y) * k - Math.sin(k * Math.PI) * (c.state === 'bite' ? .02 : .35), tip.z + (end.z - tip.z) * k); } at.needsUpdate = true;
  }
  /** A tool floats at the pet's side and swings when used. */
  private moveTool(dt: number) {
    if (!this.tool) return; const o = this.tools[this.tool], p = this.world.pet(), h = p.heading, side = .42 + p.height * .16; this.swing = Math.max(0, this.swing - dt * (this.swingKind === 'cast' ? 1.7 : 2.4)); const k = 1 - this.swing, on = this.swing > 0, arc = on ? Math.sin(Math.min(1, k * 1.35) * Math.PI) : 0, sweep = this.swingKind === 'sweep', fwd = .14 + arc * .34; this.bob += dt * (p.speed > .3 ? 11 : 2);
    o.scale.setScalar(ease(o.scale.x, 1, dt, 14)); o.position.set(p.x + Math.cos(h) * side + Math.sin(h) * fwd, p.y + p.height * .3 + Math.sin(this.bob) * .025, p.z - Math.sin(h) * side + Math.cos(h) * fwd); o.rotation.order = 'YXZ'; o.rotation.set(.32 + (sweep ? arc * 1.15 : arc * 1.5 - (this.swing > .8 ? (this.swing - .8) * 3 : 0)), h + (sweep && on ? (k - .5) * 2.2 : 0), -.16);
  }
  private moveLoose(dt: number) {
    const a = this.world.pet(); this.loose = this.loose.filter(l => { l.t += dt; const p = l.prop.position; if (!l.fly) { l.vy -= 13 * dt; p.x += l.vx * dt; p.y += l.vy * dt; p.z += l.vz * dt; if (p.y < l.floor + .1) { p.y = l.floor + .1; if (l.vy < -1.4) { l.vy *= -.35; l.vx *= .5; l.vz *= .5; } else l.vx = l.vy = l.vz = 0; } l.prop.rotation.y += dt * 3; if (l.t > .95) l.fly = .001; } else { l.fly += dt * 3.2; const k = Math.min(1, dt * 14); p.x += (a.x - p.x) * k; p.y += (a.y + a.height * .7 - p.y) * k; p.z += (a.z - p.z) * k; l.prop.scale.multiplyScalar(1 - Math.min(.5, dt * 5)); if (l.fly > 1) { l.prop.removeFromParent(); return false; } } return true; });
  }
  private sky(dt: number, t: number, free: boolean) {
    const p = this.world.pet(), eye = this.world.eye(), { hour } = clock(this.store.now()), ahead = Math.atan2(p.x - eye.x, p.z - eye.z), slot = balloonSlot(this.store.now());
    if (free && !this.balloon && !this.making && !this.done['a' + slot] && (this.balloonWait -= dt) < 0) { this.balloonWait = 1e9; void makeProp('balloon', this.palette).then(prop => { if (this.gone) return; this.plain(prop); const side = Math.random() < .5 ? 1 : -1, across = ahead + side * Math.PI / 2, x = p.x + Math.sin(ahead) * 9 - Math.sin(across) * 24, z = p.z + Math.cos(ahead) * 9 - Math.cos(across) * 24; this.group.add(prop); this.balloon = { prop, x, y: p.y + 4, z, way: { x: Math.sin(across), z: Math.cos(across) }, slot, t: 0 }; this.tell('有氣球帶着禮物飄過！'); }); }
    const b = this.balloon; if (b) { b.t += dt; if (!b.gift) { b.x += b.way.x * dt * .9; b.z += b.way.z * dt * .9; b.y = ease(b.y, this.world.floor(b.x, b.z) + 3.4, dt, .6); b.prop.rotation.z = Math.sin(t * 1.1) * .06; b.prop.scale.setScalar(Math.min(1.15, b.t * .8)); if (Math.hypot(b.x - p.x, b.z - p.z) > 52) { b.prop.removeFromParent(); this.balloon = null; this.balloonWait = 60; return; } } else { b.down = (b.down ?? 0) + dt; if (b.down > 20 && Math.hypot(p.x - b.x, p.z - b.z) > 1.2) { const k = Math.min(1, dt * 1.6); b.x += (p.x - b.x) * k; b.z += (p.z - b.z) * k; } const floor = this.world.floor(b.x, b.z); if (floor < .1) { b.x += Math.sign(p.x - b.x) * dt * 3; b.z += Math.sign(p.z - b.z) * dt * 3; } b.y = Math.max(Math.max(floor, SURFACE), b.y - dt * 4.5); } b.prop.position.set(b.x, b.y + (b.gift ? 0 : Math.sin(t * 1.4) * .15), b.z); }
    if (this.plan.wishes && (hour >= 19 || hour < 4)) { if (this.star > 0) this.star -= dt; else if (free && (this.done.wish ?? 0) < 10 && (this.starWait -= dt) < 0) { this.starWait = 18 + Math.random() * 16; this.star = 3.6; this.sound.play('bird', 1.5); const across = ahead + Math.PI / 2; for (let i = 0; i < 18; i++) this.after(i * 28, () => this.bits.burst('spark', { x: p.x + Math.sin(ahead) * 26 + Math.sin(across) * (10 - i * 1.2), y: p.y + 17 - i * .3, z: p.z + Math.cos(ahead) * 26 + Math.cos(across) * (10 - i * 1.2) }, { life: .9, up: 0, out: 0, size: 1.5 - i * .04, spread: .05 })); } }
    if (free && (this.ambient -= dt) < 0) { this.ambient = 4 + Math.random() * 7; this.sound.play(this.world.night() > .5 || hour >= 19 || hour < 5 ? 'cricket' : 'bird', .9 + Math.random() * .3); }
  }

  /** Once a frame. `free`: the pet is on foot in the town with nothing else going on. */
  update(dt: number, time: number, free: boolean) {
    if (!this.open || this.gone) return; const t = time / 1000, p = this.world.pet(), here = free || this.holds; if (!this.world.reduced) shared.time.value += dt; shared.night.value = ease(shared.night.value, this.world.night(), dt, 3);
    this.hud.hidden = !here && !this.play.open_; if (this.cast && !here) this.reel();
    if ((this.look -= dt) < 0) { this.look = .1; this.near = free && !this.holds && !this.cast ? this.find() : null; const c = this.cast; this.hint = c ? c.state === 'air' ? null : { label: c.state === 'bite' ? '拉！' : '收線', hot: c.state === 'bite' } : this.near ? { label: this.near.label, hot: this.near.kind === 'bug', more: this.near.more } : null; }
    if (!this.cast && !this.busy && !this.reveal && this.swing <= 0) { const bug = free && (p.standing || p.y - this.world.floor(p.x, p.z) < 1.2) && this.bugs.some(b => b.state !== 'flee' && this.level(b, p) && Math.hypot(b.x - p.x, b.z - p.z) < 4.5); this.wear(here && !this.play.open_ ? this.near?.tool ?? (bug ? 'net' : undefined) : undefined); }
    this.moveBugs(dt, t); this.moveFish(dt, t); this.moveTool(dt); this.moveLoose(dt); this.sky(dt, t, free && !this.holds);
    for (const [i, k] of this.shaking) { const now = Math.max(0, k - dt * 1.9), [, x, z] = TREES[i]; this.world.sway(x, z, Math.sin(now * 26) * now * .06); if (now) this.shaking.set(i, now); else this.shaking.delete(i); }
    if (this.reveal) { this.reveal.position.set(p.x, p.y + p.height + (this.reveal.userData.lift as number) + Math.sin(t * 2) * .03, p.z); const eye = this.world.eye(); this.reveal.rotation.y = this.reveal.userData.still ? Math.atan2(eye.x - p.x, eye.z - p.z) : t * 1.4; }
    if ((this.cull -= dt) < 0) { this.cull = .06; const eye = this.world.eye(); for (const s of this.still) { const d = Math.hypot(s.prop.position.x - p.x, s.prop.position.z - p.z), k = (1 - THREE.MathUtils.smoothstep(d, NEAR, FAR)) * THREE.MathUtils.smoothstep(s.prop.position.distanceTo(this.seen.set(eye.x, eye.y, eye.z)), 3, 4.8); s.prop.visible = k > .01; if (k > .01) s.prop.scale.setScalar(s.size * k); } for (const g of [...this.digs, ...this.shells, this.bottle]) if (g?.visible && g.parent && !g.userData.glow && Math.random() < .028) this.bits.burst('spark', { x: g.position.x, y: g.position.y + .35, z: g.position.z }, { spread: .45, up: .25, out: .05, life: .9, size: .42, color: '#fff6c8' });
      for (const g of this.digs) if (g?.userData.glow && g.visible) { g.rotation.y += .12; if (Math.random() < .25) this.bits.burst('spark', { x: g.position.x, y: g.position.y + .2, z: g.position.z }, { spread: .4, up: .7, life: 1 }); } }
    if ((this.spawn += dt) > 3) { this.spawn = 0; if (free) void this.critters(); } this.bits.step(dt);
  }
  dispose() {
    this.gone = true; clearInterval(this.beat); this.tunes?.stop(); if (this.open) this.app.audio.setTheme('bedroom'); for (const id of this.later) clearTimeout(id); this.play.dispose(); this.root.remove(); void this.store.flush(); this.group.removeFromParent(); this.bits?.dispose(); this.shape?.dispose(); this.extra.forEach(g => g.dispose()); this.line?.geometry.dispose(); (this.line?.material as THREE.Material | undefined)?.dispose(); this.shade.dispose(); this.paper.dispose(); this.palette.dispose(); shared.night.value = 0; forgetModels(); forgetSurfaces();
  }
}
export type { LifeAction };
