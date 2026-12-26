import * as THREE from 'three';
import type { Catalog, RoomPlacement } from '../types';
import { MAX_PLACED, STEP, WALL_ROWS, boxOf, clash, doorMat, hostOf, layerAt, nearestSpot, pieceOf, modelIdOf, settle, topOf, wallLength, type Layer, type Placed, type RoomSize } from '../../lib/room-rules.mjs';
import { Actor, type ActorPet } from './actor';
import { Bits } from './bits';
import { lighting, type Lighting } from './light';
import { SPEC, makeProp, type Prop } from './models';
import { WALL_HEIGHT, buildShell, type Shell } from './shells';
import type { Hall } from './museum';
import type { Stage, View } from './stage';
import { shared } from './materials';
import { findWay, slide, type Spot } from './walk';

export type RoomOptions = { catalog: Catalog; size: RoomSize; wall: string; floor: string; placements: RoomPlacement[]; pet: ActorPet | null; hour: () => number; snow: number; /** What the door does, if it does not lead to the town. */ door?: string; /** The museum's exhibits, instead of furniture. */ hall?: (step: () => void) => Promise<Hall> };
export type RoomEvents = { sound(name: string, detail?: number): void; music(on: boolean): void; use(kind: 'piano' | 'mirror' | 'diy' | 'food' | 'door' | 'telescope'): void; exhibit?(id: string): void; hint(text: string | null): void; changed(placements: Placed[]): void; selected(p: Placed | null): void; refused(why: string): void; full(): void };
type Thing = { p: Placed; prop: Prop; lit: boolean; run: number; open: number; goal: THREE.Vector3; yaw: number; drop: number };
type Use = { kind: string; thing: Thing; exhibit?: string; label: string; at: Spot; seat?: { x: number; y: number; z: number; yaw: number } };
const rad = Math.PI / 180, WALK = 3.1, RUN = 5.2;
const ease = (from: number, to: number, dt: number, rate = 10) => from + (to - from) * (1 - Math.exp(-dt * rate));

/** The inside of the house: furnishing it, and living in it. */
export class Room implements View {
  readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(27, 1, .5, 90); things: Thing[] = []; actor?: Actor; bits!: Bits; shell!: Shell; light!: Lighting; hall?: Hall;
  editing = false; turn = 0; zoom = .9; steer: () => { x: number; y: number; run: boolean } = () => ({ x: 0, y: 0, run: false });
  /** How many pixels at the bottom are covered by the tray of furniture. */ tray = 0; private lift = 0; private tallPx = 1; private widePx = 1; private yaw = 0; private pitch = .6; private look = new THREE.Vector3(0, .6, 0); private dist = 20; private fit = 20; private way: Spot[] = []; private arrive?: () => void; private using?: Use; private near?: Use; private sinceStep = 0; private nextIdle = 6; private hourAt = -1; private marker!: THREE.Mesh; private grid!: THREE.Mesh; private chosen: Thing | null = null; private held: Thing | null = null; private from?: Placed; private grab = new THREE.Vector2(); private puff = 0; private serial = 0; private aspect = 1; private away = false; private cards = new Map<string, HTMLCanvasElement>();
  constructor(private stage: Stage, private o: RoomOptions, private on: RoomEvents) {}
  get size() { return this.o.size; }
  get placements(): Placed[] { return this.things.map(t => ({ ...t.p })); }
  private get list() { return this.things.map(t => t.p); }

  async load(progress: (part: number) => void) {
    const { stage, o } = this, { placed } = settle(o.placements, o.size); let done = 0; const total = placed.length + 4, step = () => progress(++done / total);
    await stage.ready(); step(); this.light = lighting(stage.renderer, this.scene, { lite: stage.lite, lamps: 3, shadow: stage.lite ? 1024 : 2048, indoors: true });
    this.shell = await buildShell(stage.palette, o.size, o.wall, o.floor, stage.lite); this.scene.add(this.shell.group); this.scene.background = this.shell.dark.clone().multiplyScalar(.55); step();
    this.bits = await Bits.make(); this.scene.add(this.bits); this.buildGuides();
    await Promise.all([...placed.map(async p => { const thing = await this.make(p); this.things.push(thing); step(); }), o.pet ? Actor.load(o.pet, o.catalog).then(a => { this.actor = a; this.scene.add(a.group); step(); }) : Promise.resolve(step())]);
    if (o.hall) { this.hall = await o.hall(() => {}); this.scene.add(this.hall.group); this.zoom = .56; }
    this.things.sort((a, b) => placed.indexOf(a.p) - placed.indexOf(b.p)); for (const t of this.things) this.stand(t, true);
    if (this.actor) { const door = doorMat(o.size); this.actor.x = 0; this.actor.z = door.y - o.size.d / 2 - .2; this.actor.heading = 0; if (!this.free(this.actor.x, this.actor.z)) this.actor.z = o.size.d / 2 - .5; }
    this.light.aim(new THREE.Vector3(0, 0, 0), Math.hypot(o.size.w, o.size.d) * .56 + 1); this.setHour(); step();
  }
  private async make(p: Placed): Promise<Thing> {
    const id = modelIdOf(p.itemId), spec = SPEC[id], prop = await makeProp(id, this.stage.palette); this.scene.add(prop); const lit = Boolean(spec.light || spec.tv) && !this.offs.has(p.id); prop.setLit(lit || !spec.switch && !spec.light && Boolean(prop.glow.length));
    return { p, prop, lit, run: spec.turn && !spec.switch && !spec.music ? 0 : 0, open: 0, goal: new THREE.Vector3(), yaw: 0, drop: 0 };
  }
  private get offs() { try { return new Set<string>(JSON.parse(localStorage.getItem('life-lamps-off') ?? '[]')); } catch { return new Set<string>(); } }

  // ---- where a piece stands ------------------------------------------------------------------
  private spotOf(p: Placed): { at: THREE.Vector3; yaw: number } {
    const { w, d } = this.o.size, b = boxOf(p);
    if (p.layer === 'wall') { const along = p.x + b.w / 2, n = p.rotation / 90, y = 1.62 + p.y * .56, gap = .03; const at = [new THREE.Vector3(along - w / 2, y, -d / 2 + gap), new THREE.Vector3(w / 2 - gap, y, along - d / 2), new THREE.Vector3(w / 2 - along, y, d / 2 - gap), new THREE.Vector3(-w / 2 + gap, y, d / 2 - along)][n]; const s = SPEC[modelIdOf(p.itemId)]; at.y = Math.min(at.y, WALL_HEIGHT - .22 - s.hi[1]); at.y = Math.max(at.y, 1.24 - s.lo[1]); return { at, yaw: [0, -90, 180, 90][n] * rad }; }
    const at = new THREE.Vector3(b.x + b.w / 2 - w / 2, 0, b.y + b.h / 2 - d / 2); if (p.layer === 'surface') { const host = hostOf(p, this.list); if (host) at.y = topOf(host)!.height; } if (p.layer === 'rug') at.y = .004 + this.things.filter(t => t.p.layer === 'rug').findIndex(t => t.p === p) * .006;
    return { at, yaw: -p.rotation * rad };
  }
  private stand(t: Thing, now = false) { const { at, yaw } = this.spotOf(t.p); t.goal.copy(at); t.yaw = yaw; if (now) { t.prop.position.copy(at); t.prop.rotation.y = yaw; } }
  private free = (x: number, z: number) => {
    const { w, d } = this.o.size, r = .3; if (x < -w / 2 + r || x > w / 2 - r || z < -d / 2 + r || z > d / 2 - r || this.hall && !this.hall.free(x, z, r)) return false;
    for (const t of this.things) { if (t.p.layer !== 'furniture') continue; const s = SPEC[modelIdOf(t.p.itemId)]; if (s.hi[1] < .14) continue; const b = boxOf(t.p), cx = b.x + b.w / 2 - w / 2, cz = b.y + b.h / 2 - d / 2, turned = t.p.rotation % 180 !== 0, hw = (s.hi[0] - s.lo[0]) / 2, hd = (s.hi[2] - s.lo[2]) / 2, ex = Math.min(b.w / 2, turned ? hd : hw) - .06, ez = Math.min(b.h / 2, turned ? hw : hd) - .06, dx = Math.max(0, Math.abs(x - cx) - ex), dz = Math.max(0, Math.abs(z - cz) - ez); if (dx * dx + dz * dz < r * r) return false; }
    return true;
  };

  // ---- camera ----------------------------------------------------------------------------------
  resize(w: number, h: number) { this.widePx = w; this.tallPx = h; this.lift = -1; this.aspect = w / h; this.camera.aspect = this.aspect; this.camera.updateProjectionMatrix(); }
  rotate(by: number) { this.turn += by; this.on.sound('turn'); }
  zoomBy(k: number) { this.zoom = Math.max(.42, Math.min(1.08, this.zoom * k)); }
  private moveCamera(dt: number) {
    const cam = this.camera, side = Math.round(this.turn) % 2 !== 0, { w, d } = this.o.size, across = side ? d : w, deep = side ? w : d, t = Math.tan(cam.fov * rad / 2), goalPitch = this.editing ? .86 : (this.aspect < .8 ? .66 : .56) + (1 - this.zoom) * -.1; const now = dt === 0; this.pitch = now ? goalPitch : ease(this.pitch, goalPitch, dt, 5); this.yaw = now ? this.turn * Math.PI / 2 : ease(this.yaw, this.turn * Math.PI / 2, dt, 7);
    const wide = (across + 1.2) / 2 / (t * this.aspect), tall = (deep * Math.sin(this.pitch) + 3.4 * Math.cos(this.pitch) + 1) / 2 / t * this.tallPx / Math.max(this.tallPx * .4, this.tallPx - this.tray); const lift = now || this.lift < 0 ? this.tray : Math.abs(this.tray - this.lift) < .5 ? this.tray : ease(this.lift, this.tray, dt, 6); if (lift !== this.lift) { this.lift = lift; if (lift) cam.setViewOffset(this.widePx, this.tallPx, 0, lift / 2, this.widePx, this.tallPx); else cam.clearViewOffset(); } this.fit = Math.min(Math.max(wide, tall) + deep * .32, this.aspect < .8 ? 25 : 34);
    const goal = this.fit * this.zoom; this.dist = now ? goal : ease(this.dist, goal, dt, 7);
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), viewW = this.dist * t * this.aspect, slack = Math.max(0, across / 2 + .5 - viewW * .94), pull = Math.max(0, Math.min(1, (1.02 - this.zoom) * 2.1)), a = this.actor; let lx = 0, lz = 0; const target = this.held?.goal ?? this.chosen?.goal ?? (a ? a.group.position : null);
    if (target) { const rx = target.x * c - target.z * s, rz = target.x * s + target.z * c, k = Math.max(pull, slack > .3 ? .9 : 0); lx = Math.max(-slack, Math.min(slack, rx)) * (slack > .3 ? 1 : pull * .8); lz = Math.max(-deep * .36, Math.min(deep * (this.hall ? this.aspect < .8 ? .3 : .4 : this.aspect < .8 ? .1 : .24), rz)) * k * (this.hall && this.aspect < 1.2 ? 1 : .8); }
    const gx = lx * c + lz * s, gz = -lx * s + lz * c, gy = this.editing ? .2 : 1.05 - (1 - this.zoom) * .1; if (now) this.look.set(gx, gy, gz); else { this.look.x = ease(this.look.x, gx, dt, 5); this.look.z = ease(this.look.z, gz, dt, 5); this.look.y = ease(this.look.y, gy, dt, 5); }
    cam.position.set(this.look.x + s * Math.cos(this.pitch) * this.dist, this.look.y + Math.sin(this.pitch) * this.dist, this.look.z + c * Math.cos(this.pitch) * this.dist); cam.lookAt(this.look); cam.updateMatrixWorld(); this.shell.face(cam.position);
    const v = new THREE.Vector3(); for (const thing of this.things) if (thing.p.layer === 'wall') { v.set(0, 0, 1).applyAxisAngle(THREE.Object3D.DEFAULT_UP, thing.yaw); thing.prop.visible = thing === this.held || v.x * (cam.position.x - thing.goal.x) + v.z * (cam.position.z - thing.goal.z) > .02; }
  }
  setHour() { const hour = this.o.hour(), day = this.light.set(hour); this.hourAt = hour; this.shell.dress(day, this.o.snow); const n = day.night; /* after dark the ceiling light is on: a warm, even glow the lamps can still be seen in */ this.light.sun.color.lerp(new THREE.Color('#ffd9a6'), n * .9); this.light.sun.intensity *= 1 + n * .25; this.light.fill.intensity *= 1.04 + n * (this.stage.lite ? .42 : .47); this.light.fill.color.lerp(new THREE.Color('#ffe2bd'), .3 + n * .6); this.light.fill.groundColor.lerp(new THREE.Color('#a87c58'), n * .85); this.scene.environmentIntensity = .36 - n * .12; this.assignLamps(); }
  /** Three real lights serve whichever lamps matter most; the rest still glow. */
  private assignLamps() {
    const lit = this.things.filter(t => t.lit && SPEC[modelIdOf(t.p.itemId)].light), sources = [...this.shell.hearths.map(h => ({ x: h.x, y: h.y, z: h.z, c: h.color, p: 1.5 })), ...lit.map(t => { const l = SPEC[modelIdOf(t.p.itemId)].light!, z = l.z ?? 0; return { x: t.goal.x + Math.sin(t.yaw) * z, y: t.goal.y + l.y + .15, z: t.goal.z + Math.cos(t.yaw) * z, c: l.c, p: l.p }; })].sort((a, b) => b.p - a.p), night = shared.night.value;
    this.light.lamps.forEach((lamp, i) => { const s = sources[i]; lamp.userData.goal = s ? s.p * (1.6 + night * 9) : 0; if (s) { if (lamp.intensity < .01) lamp.position.set(s.x, s.y, s.z); lamp.position.set(s.x, s.y, s.z); lamp.color.set(s.c); lamp.distance = 8.5; } });
  }

  // ---- living in it ----------------------------------------------------------------------------------
  private useOf(t: Thing): Use | null {
    const spec = SPEC[modelIdOf(t.p.itemId)], { at, yaw } = this.spotOf(t.p), c = Math.cos(yaw), s = Math.sin(yaw), world = (x: number, z: number) => ({ x: at.x + x * c + z * s, z: at.z - x * s + z * c }), front = world(0, (t.p.layer === 'wall' ? .8 : spec.hi[2] + .55)), a = this.actor;
    const use = (kind: string, label: string, seat?: Use['seat']): Use => ({ kind, label, thing: t, at: front, seat });
    if (spec.piano) return use('piano', '彈琴'); if (modelIdOf(t.p.itemId) === 'bamboo-room-7') return use('mirror', '照鏡換裝'); if (spec.diy) return use('diy', '做手工'); if (modelIdOf(t.p.itemId) === 'aurora-observatory-9') return use('food', '食飯'); if (spec.telescope) return use('telescope', '看星星');
    if (spec.bed) { const [x, h, z, turn] = spec.bed, p = world(x, z); return use(spec.bath ? 'bath' : 'sleep', spec.bath ? '浸浴' : '睡覺', { ...p, y: at.y + h, yaw: yaw + (turn ?? 0) * rad }); }
    if (spec.seat?.length) { const seats = spec.seat.map(([x, h, z, turn]) => ({ ...world(x, z), y: at.y + h, yaw: yaw + turn * rad })), best = a ? seats.sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z))[0] : seats[0]; return use(spec.rock ? 'rock' : 'sit', spec.rock ? '騎木馬' : '坐下', best); }
    if (spec.music) return use('music', t.lit ? '停止音樂' : '播音樂'); if (spec.switch) return use('switch', t.lit ? '關掉' : '打開'); if (spec.open) return use('open', t.open ? '關上' : '打開'); if (spec.clock) return use('clock', '看時間'); if (spec.turn || spec.spin) return use('spin', '轉一轉'); if (spec.sound) return use('sound', '用一用'); if (spec.cat === 'plant') return use('smell', '聞一聞'); if (spec.cat === 'toy') return use('poke', '玩一玩'); if (t.p.layer === 'rug') return null; return use('poke', '摸一摸');
  }
  private findNear(): Use | undefined {
    const a = this.actor; if (!a) return; let best: Use | undefined, score = 1.5; const door = doorMat(this.o.size), dx = door.x + 1 - this.o.size.w / 2 - a.x, dz = door.y + .5 - this.o.size.d / 2 - a.z;
    if (Math.hypot(dx, dz) < .8) return { kind: 'door', label: this.o.door ?? '出門去小鎮', thing: this.things[0], at: { x: a.x, z: a.z } };
    if (this.hall?.greets(a.x, a.z)) return { kind: 'exhibit', exhibit: 'keeper', label: '和博士聊天', thing: undefined as unknown as Thing, at: { x: 3.3, z: 5.7 } };
    const shown = this.hall?.near(a.x, a.z, a.heading); if (shown) return { kind: 'exhibit', exhibit: shown.id, label: '看展品', thing: undefined as unknown as Thing, at: shown };
    for (const t of this.things) { if (t.p.layer === 'rug') continue; const use = this.useOf(t); if (!use || use.kind === 'poke') continue; const s = SPEC[modelIdOf(t.p.itemId)], b = boxOf(t.p), wall = t.p.layer === 'wall', x = wall ? t.goal.x : b.x + b.w / 2 - this.o.size.w / 2, z = wall ? t.goal.z : b.y + b.h / 2 - this.o.size.d / 2, ex = wall ? .3 : b.w / 2, ez = wall ? .3 : b.h / 2, gx = Math.max(0, Math.abs(a.x - x) - ex), gz = Math.max(0, Math.abs(a.z - z) - ez), d = Math.hypot(gx, gz), toward = Math.cos(Math.atan2(x - a.x, z - a.z) - a.heading); void s; const value = d + (1 - toward) * .45 + (t.p.layer === 'surface' ? .12 : 0); if (d < .95 && value < score) { score = value; best = use; } }
    return best;
  }
  /** The big button and the space bar. */
  act() { if (this.editing || !this.actor) return; if (this.using) { this.leave(); return; } if (this.near) this.perform(this.near); else { this.actor.jump(); this.on.sound('hop'); } }
  private perform(use: Use) {
    const { kind, thing: t } = use, a = this.actor!, face = () => { a.heading = Math.atan2(t.goal.x - a.x, t.goal.z - a.z); }, head = () => a.head, top = { x: t?.goal.x ?? 0, y: (t?.goal.y ?? 0) + (t ? SPEC[modelIdOf(t.p.itemId)].hi[1] : 0) + .1, z: t?.goal.z ?? 0 }, spec = t && SPEC[modelIdOf(t.p.itemId)];
    if (kind === 'door') { this.on.use('door'); return; }
    if (use.exhibit) { a.heading = Math.atan2(use.at.x - a.x, use.at.z - a.z); this.on.exhibit?.(use.exhibit); return; }
    if (use.seat) { this.using = use; a.pose = kind === 'sleep' ? 'sleep' : 'sit'; a.x = use.seat.x; a.z = use.seat.z; a.heading = use.seat.yaw; a.lift = use.seat.y; this.way = []; a.act(kind === 'sleep' ? 'sleep' : 'sit'); this.on.sound(kind === 'bath' ? 'water' : kind === 'sleep' ? 'bed' : 'sit'); t.run = 1; if (kind === 'bath') this.bits.burst('bubble', top, { n: 8, spread: .8, up: .5, life: 2 }); return; }
    face(); t.drop = 1;
    if (['piano', 'mirror', 'diy', 'food', 'telescope'].includes(kind)) { this.on.use(kind as 'piano'); return; }
    if (kind === 'switch' || kind === 'music') { t.lit = !t.lit; t.prop.setLit(t.lit); this.on.sound('switch'); if (kind === 'music') { this.on.music(this.things.some(x => x.lit && SPEC[modelIdOf(x.p.itemId)].music)); } else { const off = this.offs; if (t.lit) off.delete(t.p.id); else off.add(t.p.id); try { localStorage.setItem('life-lamps-off', JSON.stringify([...off].slice(-120))); } catch { /* the lamp still changes for now */ } } this.assignLamps(); }
    else if (kind === 'open') { t.open = t.open ? 0 : 1; this.on.sound('open'); if (t.open) this.bits.burst('spark', top, { n: 5, spread: .4, up: .9 }); }
    else if (kind === 'spin') { t.run = 3.2; this.on.sound('spin'); } else if (kind === 'clock') { t.run = 1.6; this.on.sound('ring'); const now = this.o.hour(), h = Math.floor(now), m = Math.floor(now % 1 * 60); this.on.hint(`現在是 ${h < 12 ? '上午' : '下午'} ${(h + 11) % 12 + 1}:${String(m).padStart(2, '0')}`); }
    else if (kind === 'sound') { t.run = 1.6; this.on.sound(spec.sound ?? 'poke'); if (spec.sound === 'water') this.bits.burst('drop', top, { n: 7, spread: .15, up: 1.3, out: .5, g: 4, life: .8, size: .2 }); if (spec.sound === 'cook') this.bits.burst('puff', top, { n: 6, spread: .15, up: .7, life: 1.6, grow: .3 }); }
    else if (kind === 'smell') { this.on.sound('leaf'); this.bits.burst('petal', top, { n: 7, spread: .3, up: .7, life: 1.8, spin: 4, size: .18 }); window.setTimeout(() => this.bits.burst('heart', head(), { n: 2, up: .6 }), 350); }
    else { this.on.sound('poke'); this.bits.burst(spec.cat === 'toy' ? 'star' : 'spark', top, { n: 4, spread: .25, up: .9 }); }
  }
  leave() { const u = this.using, a = this.actor; if (!u || !a) return; this.using = undefined; a.pose = 'stand'; a.lift = 0; a.act(null); u.thing.run = 0; let at = u.at; if (!this.free(at.x, at.z)) { for (let r = .6; r < 4 && !this.free(at.x, at.z); r += .3) for (let i = 0; i < 16 && !this.free(at.x, at.z); i++) at = { x: u.at.x + Math.cos(i * .393) * r, z: u.at.z + Math.sin(i * .393) * r }; } a.x = at.x; a.z = at.z; a.jump(.6); this.on.sound('hop'); }
  emote(name: string) { const a = this.actor; if (!a) return; const h = a.head; ({ heart: () => this.bits.burst('heart', h, { n: 6, spread: .4, up: .9 }), star: () => this.bits.burst('star', h, { n: 6, spread: .5, up: 1, spin: 4 }), wow: () => this.bits.burst('alert', h, { up: .4, size: .55 }), clap: () => this.bits.burst('spark', h, { n: 8, spread: .6, up: .6 }), flower: () => this.bits.burst('petal', h, { n: 12, spread: .6, up: .8, spin: 5, size: .2 }), sparkle: () => this.bits.burst('spark', h, { n: 12, spread: .7, up: .5 }), note: () => this.bits.burst('note', h, { n: 3, spread: .5, up: .8 }), sleep: () => this.bits.burst('zzz', h, { n: 2, up: .5 }) } as Record<string, () => void>)[name]?.(); if (a.pose === 'stand' && name !== 'sleep') a.jump(.8); }
  /** Find something to lie on, or doze where we stand. */
  nap() { const bed = this.things.map(t => this.useOf(t)).find(u => u?.kind === 'sleep'); if (bed) this.go(bed.at, () => this.perform(bed)); else this.emote('sleep'); }
  play() { const toy = this.things.filter(t => ['toy', 'music'].includes(SPEC[modelIdOf(t.p.itemId)].cat ?? '')).map(t => this.useOf(t)!).filter(Boolean); const use = toy[Math.floor(Math.random() * toy.length)]; if (use) this.go(use.at, () => { this.perform(use); this.emote('note'); }); else { this.actor?.jump(1.4); this.emote('star'); } }
  eat() { this.emote('heart'); this.bits.burst('spark', this.actor?.head ?? { x: 0, y: 1, z: 0 }, { n: 6, spread: .5 }); }
  go(to: Spot, then?: () => void) { const a = this.actor; if (!a) return; if (this.using) this.leave(); const { w, d } = this.o.size; this.way = findWay({ x: a.x, z: a.z }, to, this.free, { x0: -w / 2 + .5, z0: -d / 2 + .5, x1: w / 2 - .5, z1: d / 2 - .5 }); this.arrive = then; if (!this.way.length) { this.arrive = undefined; then?.(); } }

  private ray = new THREE.Raycaster(); private flat = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private aim(p: { x: number; y: number }) { this.ray.setFromCamera(new THREE.Vector2(p.x / this.stage.width * 2 - 1, 1 - p.y / this.stage.height * 2), this.camera); return this.ray; }
  private pick(p: { x: number; y: number }): Thing | null { const ray = this.aim(p); let best: Thing | null = null, d = Infinity; for (const t of this.things) { if (!t.prop.visible) continue; const hit = ray.intersectObject(t.prop, true)[0]; if (hit && hit.distance - (t.p.layer === 'surface' ? .05 : 0) < d && !(t.p.layer === 'rug' && best)) { d = hit.distance; best = t; } } if (best) return best; const v = new THREE.Vector3(), near = this.things.filter(t => t.p.layer !== 'rug' && t.prop.visible).map(t => { v.copy(t.goal); v.y += .3; v.project(this.camera); return { t, d: Math.hypot((v.x + 1) / 2 * this.stage.width - p.x, (1 - v.y) / 2 * this.stage.height - p.y) }; }).filter(x => x.d < 26).sort((a, b) => a.d - b.d)[0]; return near?.t ?? null; }
  private floorAt(p: { x: number; y: number }) { const v = new THREE.Vector3(); return this.aim(p).ray.intersectPlane(this.flat, v) ? v : null; }
  tap(p: { x: number; y: number }) {
    if (this.editing) { const t = this.pick(p); this.select(t && t === this.chosen ? t : t); return; } if (!this.actor) return;
    const a = this.actor, v = new THREE.Vector3(a.x, a.height * .5, a.z).project(this.camera); if (Math.hypot((v.x + 1) / 2 * this.stage.width - p.x, (1 - v.y) / 2 * this.stage.height - p.y) < 34) { if (this.using) this.leave(); else { this.on.sound('pet'); this.emote('heart'); } return; }
    const t = this.pick(p); if (t && t.p.layer !== 'rug') { const use = this.useOf(t); if (use) { this.go(use.at, () => { const now = this.useOf(t); if (now) this.perform(now); }); return; } }
    const shown = this.hall?.hit(this.aim(p)); if (shown) { this.go({ x: shown.x, z: shown.z + .95 }, () => { a.heading = Math.PI; if (shown.prop) this.on.exhibit?.(shown.id); }); return; }
    const at = this.floorAt(p); if (at) { const { w, d } = this.o.size; at.x = Math.max(-w / 2 + .5, Math.min(w / 2 - .5, at.x)); at.z = Math.max(-d / 2 + .5, Math.min(d / 2 - .5, at.z)); this.go(at); this.bits.burst('puff', { x: at.x, y: .06, z: at.z }, { size: .3, up: .05, out: 0, life: .4, grow: .8 }); }
  }

  update(dt: number) {
    const a = this.actor; this.moveCamera(dt);
    if (Math.abs(this.o.hour() - this.hourAt) > 1 / 60) this.setHour(); for (const lamp of this.light.lamps) lamp.intensity = ease(lamp.intensity, lamp.userData.goal ?? 0, dt, 6);
    if (a) {
      const input = this.editing ? { x: 0, y: 0, run: false } : this.steer(), pushed = Math.hypot(input.x, input.y); let wish: Spot | null = null;
      if (pushed > .12) { this.way = []; this.arrive = undefined; if (this.using) { if (pushed > .5) this.leave(); } else { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), v = (input.run ? RUN : WALK) * Math.min(1, pushed * 1.15); wish = { x: (input.x * c + input.y * s) / pushed * v, z: (-input.x * s + input.y * c) / pushed * v }; } }
      else if (this.way.length) { const next = this.way[0], dx = next.x - a.x, dz = next.z - a.z, d = Math.hypot(dx, dz); if (d < .12) { this.way.shift(); if (!this.way.length) { const f = this.arrive; this.arrive = undefined; f?.(); } } else { const v = Math.min(WALK * 1.15, d / Math.max(dt, .008)); wish = { x: dx / d * v, z: dz / d * v }; } }
      if (wish) { const p = { x: a.x, z: a.z }; slide(p, wish.x * dt, wish.z * dt, this.free(p.x, p.z) ? this.free : () => true); const moved = Math.hypot(p.x - a.x, p.z - a.z); a.x = p.x; a.z = p.z; this.sinceStep += moved; if (this.sinceStep > .72) { this.sinceStep = 0; this.on.sound('step'); } if (moved < .001 && this.way.length) this.way = []; }
      a.update(dt, wish, this.yaw); if (this.using?.kind === 'sleep' && (this.puff += dt) > 1.7) { this.puff = 0; this.bits.burst('zzz', a.head, { up: .45, out: .1, life: 2.2, size: .26, grow: .1 }); } if (this.using?.kind === 'bath' && (this.puff += dt) > .5) { this.puff = 0; this.bits.burst('bubble', { x: a.x, y: 1, z: a.z }, { spread: .8, up: .4, life: 2, size: .22 }); } if (this.using?.kind === 'rock' && (this.puff += dt) > .8) { this.puff = 0; this.bits.burst('note', a.head, { up: .6 }); }
      if (a.pose === 'stand' && a.speed < .1 && !this.editing) { this.nextIdle -= dt; if (this.nextIdle < 0) { this.nextIdle = 7 + Math.random() * 9; if (Math.random() < .5) a.jump(.5); else this.bits.burst(Math.random() < .5 ? 'note' : 'heart', a.head, { up: .5 }); } } else this.nextIdle = 6;
      const near = this.editing || this.using ? undefined : this.findNear(); if (near?.thing !== this.near?.thing || near?.label !== this.near?.label) this.on.hint(this.using ? '起身' : near?.label ?? null); this.near = near; if (this.using && !this.away) { this.on.hint('起身'); this.away = true; } if (!this.using && this.away) { this.away = false; this.on.hint(near?.label ?? null); }
    }
    this.animate(dt); this.hall?.update(shared.time.value, dt, a && { x: a.x, z: a.z }); this.bits.step(dt);
  }
  private smoke = 0;
  private animate(dt: number) {
    const time = shared.time.value, hour = this.o.hour(); this.smoke += dt; const breathe = this.smoke > .55; if (breathe) this.smoke = 0;
    for (const t of this.things) {
      const { prop } = t, spec = SPEC[modelIdOf(t.p.itemId)], parts = prop.parts, lifted = t === this.held ? .22 : 0; prop.position.x = ease(prop.position.x, t.goal.x, dt, 16); prop.position.z = ease(prop.position.z, t.goal.z, dt, 16); prop.position.y = ease(prop.position.y, t.goal.y + lifted, dt, 16); let turn = t.yaw - prop.rotation.y; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); prop.rotation.y += turn * (1 - Math.exp(-dt * 14));
      if (t.drop > 0) { t.drop = Math.max(0, t.drop - dt * 3.2); const k = Math.sin(t.drop * Math.PI * 2) * t.drop * .09; prop.scale.set(1 + k, 1 - k, 1 + k); } if (t.run > 0 && !this.using) t.run = Math.max(0, t.run - dt);
      if (spec.clock) { if (parts.hour) parts.hour.rotation.z = -(hour % 12) / 12 * Math.PI * 2; if (parts.minute) parts.minute.rotation.z = -(hour % 1) * Math.PI * 2; if (parts.second) parts.second.rotation.z = -Math.floor(time % 60) / 60 * Math.PI * 2; if (t.run > 0 && t.p.layer !== 'wall') prop.rotation.z = Math.sin(time * 40) * .05 * Math.min(1, t.run); else prop.rotation.z = 0; }
      if (spec.turn) { const part = parts[String(spec.turn)]; if (part) { const on = spec.switch ? t.lit : t.run > 0; const v = (part.userData.v = ease(part.userData.v ?? 0, on ? spec.breeze ? 14 : spec.music ? 3 : 5 : 0, dt, on ? 4 : 1.6)); if (spec.breeze) part.rotation.z += v * dt; else part.rotation.y += v * dt; } }
      if (spec.spin && t.run > 0) for (const part of Object.values(parts)) part.rotation.y += dt * 9 * Math.min(1, t.run);
      if (spec.rock) prop.rotation.x = this.using?.thing === t ? Math.sin(time * 4.4) * .13 : ease(prop.rotation.x, 0, dt, 4); if (this.using?.thing === t && spec.rock && this.actor) this.actor.group.rotation.x = 0;
      const lid = parts.lid ?? parts.door ?? (parts['door-l'] || undefined); if (spec.open && lid) { const goal = t.open * 1.75; lid.userData.a = ease(lid.userData.a ?? 0, goal, dt, 7); if (parts.lid === lid) lid.rotation.x = -lid.userData.a; else lid.rotation.y = -lid.userData.a; }
      if (spec.lava) for (let i = 0; i < 4; i++) { const b = parts['blob' + i]; if (b) b.position.y = b.userData.y ??= b.position.y; if (b) b.position.y = b.userData.y + Math.sin(time * (.35 + i * .13) + i * 2) * .1; } if (spec.tank) for (let i = 0; i < 3; i++) { const f = parts['fish' + i]; if (f) { f.userData.x ??= f.position.x; const q = time * (.5 + i * .17) + i * 2; f.position.x = Math.sin(q) * .5; f.rotation.y = Math.cos(q) > 0 ? Math.PI : 0; } }
      if (spec.swirl && parts.swirl) { parts.swirl.rotation.y += dt * 1.2; parts.swirl.rotation.x = Math.sin(time * .7) * .4; }
      if (breathe && !this.editing) { const c = Math.cos(t.yaw), s = Math.sin(t.yaw), at = (x: number, y: number, z: number) => ({ x: t.goal.x + x * c + z * s, y: t.goal.y + y, z: t.goal.z - x * s + z * c }); if (spec.steam && Math.random() < .7) this.bits.burst('puff', at(spec.steam[0], spec.steam[1], spec.steam[2]), { up: .45, out: .05, life: 1.8, size: .2, grow: .22, spread: .06 }); if (spec.boil && Math.random() < .8) this.bits.burst('bubble', at(0, 1.0, 0), { up: .5, out: .1, life: 1.1, size: .18, spread: .22, color: '#b8ff9a' }); if ((spec.sparkle || spec.hatch) && (t.lit || !spec.switch) && Math.random() < .35) this.bits.burst('spark', at((Math.random() - .5) * .8, spec.hi[1] * (.3 + Math.random() * .7), (Math.random() - .5) * .8), { up: .1, out: 0, life: .9, size: .2 }); if (spec.music && t.lit && Math.random() < .7) this.bits.burst(Math.random() < .5 ? 'note' : 'note2', at(0, spec.hi[1] + .1, 0), { up: .7, out: .3, life: 1.6, size: .28 }); if (spec.breeze && t.lit) this.bits.burst('puff', at(0, .5, .3), { up: 0, out: .1, life: .7, size: .1, grow: .2, color: '#dff3ff' }); }
      if (spec.tv && t.lit) for (const g of prop.glow) (g.userData.seed ??= Math.random()); }
  }

  // ---- furnishing --------------------------------------------------------------------------------------------
  private buildGuides() {
    const { w, d } = this.o.size, material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { size: { value: new THREE.Vector2(w, d) } }, vertexShader: 'varying vec2 v;uniform vec2 size;void main(){v=uv*size;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;void main(){vec2 f=abs(fract(v)-.5);float a=smoothstep(.485,.5,max(f.x,f.y));vec2 h=abs(fract(v*2.)-.5);float b=smoothstep(.47,.5,max(h.x,h.y))*step(fract((v.x+v.y)*6.),.4)*.35;gl_FragColor=vec4(1.,.98,.9,max(a*.55,b*.4));}' });
    this.grid = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), material); this.grid.position.y = .03; this.grid.visible = false; this.grid.renderOrder = 5; this.scene.add(this.grid);
    this.marker = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { tone: { value: new THREE.Color('#6fc46a') }, time: shared.time, size: { value: new THREE.Vector2(1, 1) } }, vertexShader: 'varying vec2 v;uniform vec2 size;void main(){v=uv*size;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform vec2 size;uniform vec3 tone;uniform float time;void main(){vec2 e=min(v,size-v);float d=min(e.x,e.y);float edge=smoothstep(.1,.06,d);gl_FragColor=vec4(mix(tone,vec3(1.),edge*.35),max(.34+.08*sin(time*5.),edge*.95));}' })); this.marker.visible = false; this.marker.renderOrder = 6; this.scene.add(this.marker);
  }
  setEditing(on: boolean) { if (on === this.editing) return; if (this.using) this.leave(); this.way = []; this.editing = on; this.grid.visible = on; if (!on) this.select(null); this.on.hint(null); this.near = undefined; if (!on && this.actor && !this.free(this.actor.x, this.actor.z)) { const spot = findWay({ x: this.actor.x, z: this.actor.z }, { x: 0, z: this.o.size.d / 2 - .6 }, this.free, { x0: -this.o.size.w / 2 + .5, z0: -this.o.size.d / 2 + .5, x1: this.o.size.w / 2 - .5, z1: this.o.size.d / 2 - .5 }).pop(); this.actor.x = spot?.x ?? 0; this.actor.z = spot?.z ?? this.o.size.d / 2 - .6; } }
  private mark(t: Thing | null, bad = false) {
    this.marker.visible = Boolean(t) && this.editing; if (!t) return; const b = boxOf(t.p), m = this.marker, s = this.spotOf(t.p), spec = SPEC[modelIdOf(t.p.itemId)]; (m.material as THREE.ShaderMaterial).uniforms.tone.value.set(bad ? '#ea5b4f' : '#7ccf72');
    if (t.p.layer === 'wall') { const h = spec.hi[1] - spec.lo[1] + .16; m.rotation.set(0, s.yaw, 0); m.scale.set(b.w, h, 1); (m.material as THREE.ShaderMaterial).uniforms.size.value.set(b.w, h); m.position.copy(s.at); m.position.y += (spec.hi[1] + spec.lo[1]) / 2; } else { m.rotation.set(-Math.PI / 2, 0, 0); m.scale.set(b.w, b.h, 1); (m.material as THREE.ShaderMaterial).uniforms.size.value.set(b.w, b.h); m.position.copy(s.at); m.position.y += .04; }
  }
  select(t: Thing | null) { this.chosen = t; this.mark(t); this.on.selected(t ? { ...t.p } : null); if (t) { t.drop = .6; this.on.sound('pick'); } }
  /** Things standing on a table go wherever the table goes. */
  private riders(t: Thing) { return t.p.layer === 'furniture' ? this.things.filter(x => x.p.layer === 'surface' && hostOf(x.p, this.list) === t.p) : []; }
  press(p: { x: number; y: number }) {
    if (!this.editing) return false; const t = this.pick(p); if (!t) return false; if (t !== this.chosen) this.select(t);
    this.held = t; this.from = { ...t.p }; this.carried = this.riders(t).map(r => ({ r, dx: r.p.x - t.p.x, dy: r.p.y - t.p.y, was: { ...r.p } })); const at = this.floorAt(p); if (at && t.p.layer !== 'wall') { const b = boxOf(t.p); this.grab.set(at.x + this.o.size.w / 2 - b.x - b.w / 2, at.z + this.o.size.d / 2 - b.y - b.h / 2); } else this.grab.set(0, 0); return true;
  }
  private carried: { r: Thing; dx: number; dy: number; was: Placed }[] = [];
  private others(t: Thing) { const gone = new Set([t.p, ...this.carried.map(c => c.r.p)]); return this.list.filter(p => !gone.has(p)); }
  drag(p: { x: number; y: number }) {
    const t = this.held; if (!t) return; const { w, d } = this.o.size;
    if (t.p.layer === 'wall') { const ray = this.aim(p).ray, v = new THREE.Vector3(); let best: { rotation: number; along: number; y: number; dist: number } | null = null; this.shell.walls.forEach((wall, n) => { if (!wall.visible) return; const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(wall.quaternion), plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, wall.position); if (!ray.intersectPlane(plane, v)) return; const local = wall.worldToLocal(v.clone()), long = wallLength(this.o.size, n * 90); if (local.x < -.6 || local.x > long + .6 || local.y < -.5 || local.y > WALL_HEIGHT + 1) return; const dist = v.distanceTo(ray.origin); if (!best || dist < best.dist) best = { rotation: n * 90, along: Math.max(0, Math.min(long, local.x)), y: local.y, dist }; }); const hit = best as { rotation: number; along: number; y: number } | null; if (hit) { const bw = pieceOf(t.p.itemId)!.fp[0], long = wallLength(this.o.size, hit.rotation); t.p.rotation = hit.rotation; t.p.x = Math.max(0, Math.min(long - bw, Math.round((hit.along - bw / 2) / STEP) * STEP)); t.p.y = Math.max(0, Math.min(WALL_ROWS - 1, Math.round((hit.y - 1.62) / .56))); } }
    else { const at = this.floorAt(p); if (!at) return; const b = boxOf(t.p); let x = at.x + w / 2 - this.grab.x - b.w / 2, y = at.z + d / 2 - this.grab.y - b.h / 2; t.p.x = Math.max(0, Math.min(w - b.w, Math.round(x / STEP) * STEP)); t.p.y = Math.max(0, Math.min(d - b.h, Math.round(y / STEP) * STEP)); const layer = layerAt(t.p, this.others(t)); if (layer !== t.p.layer) { t.p.layer = layer; this.on.sound('pick'); } for (const c of this.carried) { c.r.p.x = t.p.x + c.dx; c.r.p.y = t.p.y + c.dy; } }
    this.refresh(t); this.mark(t, Boolean(clash(t.p, this.others(t), this.o.size)));
  }
  private refresh(t: Thing) { this.stand(t); for (const c of this.carried) this.stand(c.r); }
  drop() {
    const t = this.held; if (!t) return; const why = clash(t.p, this.others(t), this.o.size), moved = this.from && (this.from.x !== t.p.x || this.from.y !== t.p.y || this.from.rotation !== t.p.rotation || this.from.layer !== t.p.layer);
    if (why) { const spot = nearestSpot(t.p, this.others(t), this.o.size), close = spot && Math.hypot(spot.x - t.p.x, spot.y - t.p.y) <= 1.5; Object.assign(t.p, close ? spot : this.from!); for (const c of this.carried) if (close) { c.r.p.x = t.p.x + c.dx; c.r.p.y = t.p.y + c.dy; } else Object.assign(c.r.p, c.was); if (!close) this.on.refused(why); }
    this.refresh(t); this.held = null; this.carried = []; this.mark(t); if (moved) { t.drop = 1; this.on.sound('drop'); this.bits.burst('dust', { x: t.goal.x, y: t.goal.y + .08, z: t.goal.z }, { n: 6, spread: .5, up: .3, out: .9, life: .5, size: .2 }); this.commit(); }
  }
  private commit() { this.assignLamps(); this.on.changed(this.placements); if (this.chosen) this.on.selected({ ...this.chosen.p }); }
  turnSelected(by = 90) {
    const t = this.chosen; if (!t || t.p.layer === 'wall') return; this.carried = this.riders(t).map(r => ({ r, dx: 0, dy: 0, was: { ...r.p } })); const was = { ...t.p }, b = boxOf(t.p), cx = b.x + b.w / 2, cy = b.y + b.h / 2; t.p.rotation = (t.p.rotation + by + 360) % 360; const n = boxOf(t.p); t.p.x = Math.round((cx - n.w / 2) / STEP) * STEP; t.p.y = Math.round((cy - n.h / 2) / STEP) * STEP; t.p.x = Math.max(0, Math.min(this.o.size.w - n.w, t.p.x)); t.p.y = Math.max(0, Math.min(this.o.size.d - n.h, t.p.y));
    if (clash(t.p, this.others(t), this.o.size)) { const spot = nearestSpot(t.p, this.others(t), this.o.size); if (spot && Math.hypot(spot.x - t.p.x, spot.y - t.p.y) <= 1.6) Object.assign(t.p, spot); else { Object.assign(t.p, was); this.carried = []; this.on.refused('taken'); return; } }
    const m = boxOf(t.p), nx = m.x + m.w / 2, ny = m.y + m.h / 2; for (const c of this.carried) { const q = boxOf(c.was), rx = q.x + q.w / 2 - cx, ry = q.y + q.h / 2 - cy, [ax, ay] = by > 0 ? [-ry, rx] : [ry, -rx]; c.r.p.rotation = (c.was.rotation + by + 360) % 360; const z = boxOf(c.r.p); c.r.p.x = Math.round((nx + ax - z.w / 2) / STEP) * STEP; c.r.p.y = Math.round((ny + ay - z.h / 2) / STEP) * STEP; }
    this.refresh(t); this.carried = []; this.mark(t); t.drop = .5; this.on.sound('turn'); this.commit();
  }
  removeSelected() { const t = this.chosen; if (!t) return; for (const r of this.riders(t)) this.take(r); this.take(t); this.select(null); this.on.sound('store'); this.commit(); }
  private take(t: Thing) { this.bits.burst('puff', { x: t.goal.x, y: t.goal.y + .4, z: t.goal.z }, { n: 7, spread: .4, up: .5, out: .5, size: .4, life: .7 }); t.prop.removeFromParent(); this.things = this.things.filter(x => x !== t); }
  clearAll() { for (const t of [...this.things]) this.take(t); this.select(null); this.on.sound('store'); this.commit(); }
  async add(itemId: string) {
    if (this.things.length >= MAX_PLACED) { this.on.full(); return false; } const piece = pieceOf(itemId); if (!piece) return false; const c = this.look, { w, d } = this.o.size, side = ((Math.round(this.turn) % 4) + 4) % 4, back = [0, 270, 180, 90][side];
    const base: Placed = { id: `p${Date.now().toString(36)}${this.serial++}`, itemId, x: Math.round(c.x + w / 2 - piece.fp[0] / 2), y: piece.layer === 'wall' ? 1 : Math.round(c.z + d / 2 - piece.fp[1] / 2), rotation: piece.layer === 'wall' ? back : 0, layer: piece.layer as Layer }; if (piece.layer === 'wall') base.x = Math.round(wallLength(this.o.size, back) / 2 - .5);
    let p = nearestSpot(base, this.list, this.o.size); if (!p && piece.layer === 'wall') for (const r of [0, 270, 90, 180]) p ??= nearestSpot({ ...base, rotation: r }, this.list, this.o.size); if (!p) { this.on.full(); return false; }
    const t = await this.make(p); if (piece.layer === 'rug') this.things.unshift(t); else this.things.push(t); this.stand(t, true); t.prop.position.y += 1.1; t.drop = 1; this.select(t); this.on.sound('drop'); this.commit(); return true;
  }
  /** A still of the room for sharing or for use behind the coin pusher. */
  dispose() { this.actor?.dispose(); this.hall?.dispose(); this.shell?.dispose(); this.light?.dispose(); this.bits?.dispose(); this.grid?.geometry.dispose(); (this.grid?.material as THREE.Material)?.dispose(); this.marker?.geometry.dispose(); (this.marker?.material as THREE.Material)?.dispose(); this.scene.clear(); }
}
