import { trackAccessSocket } from '../access-socket';
import * as T from 'three';
import type { Locale } from '../types';
import { canFlyPet, coastWalkerHeight, walkerModelId, type loadWalker } from '../coast/pet-model';
import { contactShadow } from '../coast/scenery';
import { CLASSMATE_LAYER, ClassmateModels, type ClassmateModel, type PrepareRig } from './classmate-models';
import { fastGround } from './island';
import { paceOf } from './pace';
import type { RideRow } from './rides/fleet';
import type { SnowmanRow } from './snow/snowmen';
import type { RaceAnswer, RaceAsk, RaceView } from './snow/race';

/** With a fourth number, which way the ride they are in is facing; with a fifth, how: 1 a robot in the air, 2 on skis, 3 on the chair lift. */
type Position = [x: number, y: number, z: number, heading?: number, aloft?: number];
type SnowmanAnswer = { id?: number };
export type Aboard = { seat: { x: number; y: number; z: number; scale: number; label: number }; heading: number };
type Presence = { id: number; name: string; speciesId: string; position: Position; outfit?: string[] };
type Frame = [id: number, x: number, y: number, z: number, facing?: number, aloft?: number];
type AccessError = { data?: { access?: { locked?: boolean } } };
type Events = {
  connect: undefined;
  disconnect: string;
  connect_error: AccessError;
  'coast:welcome': { id?: number; positioned?: boolean; peers: Presence[]; rides?: RideRow[]; snowmen?: SnowmanRow[]; race?: RaceView };
  'coast:race': RaceView;
  'coast:snowman': SnowmanRow;
  'coast:join': Presence;
  'coast:leave': number;
  'coast:frame': Frame[];
  'coast:rides': RideRow[];
  'coast:ride-end': undefined;
  'coast:lights': { count: number; goal: number; by?: string };
  'coast:deed': { deed: string; deeds: Record<string, number>; by?: string };
  'coast:unavailable': { locked?: boolean } | null | undefined;
  'coast:replaced': undefined;
};
export type RideAnswer = { ok: boolean; by?: string };
interface Socket {
  connected: boolean;
  connect(): void;
  disconnect(): void;
  removeAllListeners?(): void;
  on<Event extends keyof Events>(event: Event, listener: (value: Events[Event]) => void): void;
  emit(event: 'coast:position', value: Position): void;
  emit(event: 'coast:resync'): void;
  emit(event: 'coast:ride', value: { id: string; at?: Position }, answer: (result: RideAnswer) => void): void;
  emit(event: 'coast:ride-leave', value: Position): void;
  emit(event: 'coast:race', value: Parameters<RaceAsk>[0], answer: (result: RaceAnswer) => void): void;
  emit(event: 'coast:snowman', value: Omit<SnowmanRow, 'id' | 'name'>, answer: (result: SnowmanAnswer) => void): void;
  volatile: { emit(event: 'coast:position', value: Position): void };
}
const browser = window as Window & { io?: (namespace: string, options: Record<string, unknown>) => Socket };
let scriptReady: Promise<void> | undefined;

function loadSocket() {
  if (browser.io) return Promise.resolve();
  return scriptReady ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/socket.io/socket.io.js';
    script.async = true;
    script.dataset.buiOptional = ''; // tried again here; the town plays without it
    script.onload = () => resolve();
    script.onerror = () => { scriptReady = undefined; script.remove(); reject(new Error('Socket client unavailable')); };
    document.head.append(script);
  });
}

type Gait = 'idle' | 'walk' | 'run' | 'jump' | 'fly';
type Snapshot = { t: number; x: number; y: number; z: number };
const rounded = (p: readonly (number | undefined)[]) => p.map(n => Math.round((n ?? 0) * 100) / 100) as unknown as Position;
type Peer = {
  presence: Presence;
  position: T.Vector3;
  snapshots: Snapshot[];
  vx: number;
  vy: number;
  vz: number;
  speed: number;
  heading: number;
  /** As sent, for someone riding: a car that backs up does not turn round. */
  facing?: number;
  aloft: boolean;
  /** 2 on skis, 3 on the chair lift. */
  mode: number;
  gait: Gait;
  ride?: Aboard;
  crowdX: number;
  crowdZ: number;
  animAcc: number;
};
type Avatar = {
  rig: ClassmateModel;
  pivot: T.Group;
  shadow: T.Mesh;
  shadowMat: T.MeshBasicMaterial;
  shadowBaseScale: number;
  labelHeight: number;
  label: HTMLSpanElement;
};

const fastGround3 = (x: number, _y: number, z: number) => fastGround(x, z);
const SEND_INTERVAL_MS = 100;
const INTERP_DELAY_MS = 125;
/** Classmates closer than this on the map, in CSS pixels, share one dot. */
const GATHER_PX = 24;
/** Each classmate keeps one colour on the map. None is the orange of your own marker. */
const MATE_COLOURS = ['#1f7fd1', '#8656d6', '#d63f7a', '#0d8f83', '#3f5fd8', '#b8459f'];
const PLACE_NAMES: Record<string, [zh: string, en: string]> = {
  town: ['月灣小鎮', 'Moonbay'], snow: ['雪之國度', 'Snow Kingdom'], sky: ['天空之城', 'Sky City'], sea: ['海底世界', 'Undersea World'],
};
type Box = { x: number; y: number; w: number; h: number };
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export class CoastClassmates {
  private readonly peers = new Map<number, Peer>();
  private readonly avatars = new Map<number, Avatar>();
  private readonly models: ClassmateModels;
  private readonly shadowTemplate: ReturnType<typeof contactShadow>;
  private readonly layer: HTMLElement;
  private readonly map: HTMLElement;
  private readonly pins: HTMLElement[] = [];
  private elsewhere = '';
  private readonly sizes = new Map<string, [number, number]>();
  private readonly count: HTMLElement;
  private readonly marker = new T.Vector3();
  private readonly group = new T.Group();
  private readonly abort = new AbortController();
  private socket?: Socket;
  private active = false;
  private locked = false;
  private starting = false;
  private retry?: number;
  private retryDelay = 2000;
  onLights?: (detail: { count: number; goal: number; by?: string }) => void;
  onDeed?: (detail: { deed: string; deeds: Record<string, number>; by?: string }) => void;
  /** The same account opened the coast on another device: this one must leave (server/coast.js). */
  onReplaced?: () => void;
  /** Who has which ride, and where those stand that are not at home; `all` when the list is complete. */
  onRides?: (rows: RideRow[], all: boolean) => void;
  /** Five minutes without a move: the ride this pupil sat in has gone home. */
  onRideEnd?: () => void;
  /** Brings a classmate's ride to where they are now and says where they sit in it; nothing for one on foot. */
  aboard?: (id: number, at: { x: number; y: number; z: number; heading: number; speed: number; aloft: boolean }) => Aboard | undefined;
  onGone?: (id: number) => void;
  /** Snowmen of the class: the whole list, or one that is new, has grown or (stage 0) has gone. */
  onSnowmen?: (rows: SnowmanRow[], all: boolean) => void;
  /** The snowmobile race: who sits where, the start, and the points so far. */
  onRace?: (view: RaceView) => void;
  /** A classmate on skis, every frame; answers how far they lean. */
  onSkis?: (id: number, at: { x: number; y: number; z: number; heading: number; speed: number }) => number;
  /** This visit to the coast, so that the server can tell it from a newer one on another device. */
  private readonly entry = typeof crypto.randomUUID === 'function' ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
  /** Connected once already: later connections are this visit coming back, not a new one. */
  private joined = false;
  private replaced = false;
  private selfId?: number;
  private welcomed = false;
  private last?: Position;
  private sentAt = 0;
  private reliableAt = 0;
  private resyncAt = 0;
  private moving = false;
  private nextSend = 0;
  private nextChoice = 0;
  private nextMap = 0;
  private previousOverview = false;
  private limit = 0;
  private viewportWidth: number;
  private viewportHeight: number;
  private unavailable = false;
  /** The floor under a classmate, whether that is an island in the sky, the town or the seabed. */
  floor: (x: number, y: number, z: number) => number = fastGround3;
  /** Which part of the world a height is in: null for the town, or the sky or the sea. */
  place: (x: number, y: number, z: number) => string | null = () => null;

  constructor(root: HTMLElement, scene: T.Scene, private readonly locale: Locale,
    local: Awaited<ReturnType<typeof loadWalker>>['peerSource'], private readonly mobile: boolean, prepare?: PrepareRig) {
    this.layer = root.querySelector<HTMLElement>('.coast3d-classmate-labels')!;
    this.viewportWidth = root.clientWidth;
    this.viewportHeight = root.clientHeight;
    this.map = root.querySelector<HTMLElement>('.coast3d-classmate-map')!;
    this.count = root.querySelector<HTMLElement>('.coast3d-classmate-count')!;
    // Remote classmates render with single-pass diffuse materials (no normal/roughness maps),
    // so always fetch compact-v1 GLBs on both desktop and mobile to cut classroom bandwidth ~40%.
    this.models = new ClassmateModels(local, mobile ? 1 : 2, true, () => { this.nextChoice = 0; }, prepare);
    this.shadowTemplate = contactShadow();
    scene.add(this.group);
    const { signal } = this.abort;
    document.addEventListener('visibilitychange', () => this.syncConnection(), { signal });
    window.addEventListener('pagehide', () => this.suspend(), { signal });
    window.addEventListener('pageshow', () => this.syncConnection(), { signal });
    window.addEventListener('online', () => this.syncConnection(), { signal });
  }

  /** This pupil's number in the class. */
  get self() { return this.selfId; }
  get online() { return !!this.socket?.connected; }
  /** Ask for a ride. Without a connection there is nobody to share with, so the answer is yes. */
  claim(id: string, at?: Position): Promise<RideAnswer> {
    const socket = this.socket;
    if (!socket?.connected) return Promise.resolve({ ok: true });
    return new Promise(resolve => {
      const late = window.setTimeout(() => resolve({ ok: false }), 4000);
      socket.emit('coast:ride', { id, ...(at ? { at: rounded(at) } : {}) }, result => { window.clearTimeout(late); resolve(result); });
    });
  }
  /** Ask for the whole roll call again: who is here, and who has what. */
  resync() { if (this.socket?.connected) this.socket.emit('coast:resync'); }
  /** A seat in the race, the start, or something reached on the way; nothing without a connection. */
  race: RaceAsk = value => {
    const socket = this.socket;
    if (!socket?.connected) return Promise.resolve(undefined);
    return new Promise(resolve => {
      const late = window.setTimeout(() => resolve(undefined), 4000);
      socket.emit('coast:race', value, result => { window.clearTimeout(late); resolve(result); });
    });
  };
  /** Tell the class of a snowman, or (stage 0) that it is gone; answers with its number. */
  snowman(row: Omit<SnowmanRow, 'id' | 'name'>): Promise<number | undefined> {
    const socket = this.socket;
    if (!socket?.connected) return Promise.resolve(undefined);
    return new Promise(resolve => {
      const late = window.setTimeout(() => resolve(undefined), 4000);
      socket.emit('coast:snowman', row, result => { window.clearTimeout(late); resolve(result?.id); });
    });
  }
  giveBack(at: Position) { if (this.socket?.connected) this.socket.emit('coast:ride-leave', rounded(at)); }

  start() {
    this.active = true;
    this.syncConnection();
  }

  setLocked(locked: boolean) {
    if (this.locked === locked) return;
    this.locked = locked;
    this.syncConnection();
  }

  private suspend() {
    window.clearTimeout(this.retry);
    this.retry = undefined;
    this.socket?.disconnect();
    this.last = undefined;
    this.selfId = undefined;
    this.welcomed = false;
    this.clearPeers();
    this.models.trim(new Set(), 1);
    this.count.hidden = true;
  }

  private scheduleReconnect() {
    if (this.abort.signal.aborted || this.replaced || !this.active || this.locked || document.hidden) return;
    if (this.retry !== undefined) return;
    const delay = this.retryDelay;
    this.retryDelay = Math.min(10000, Math.round(this.retryDelay * 1.6));
    this.retry = window.setTimeout(() => {
      this.retry = undefined;
      if (this.abort.signal.aborted || !this.active || this.locked || document.hidden) return;
      if (this.socket && !this.socket.connected) this.socket.connect();
      else if (!this.socket) this.syncConnection();
    }, delay);
  }

  private syncConnection() {
    if (this.abort.signal.aborted || this.replaced) return;
    if (!this.active || this.locked || document.hidden) {
      this.suspend();
      return;
    }
    window.clearTimeout(this.retry);
    this.retry = undefined;
    if (this.socket) {
      if (!this.socket.connected) this.socket.connect();
      return;
    }
    if (this.starting) return;
    this.starting = true;
    void loadSocket().then(() => {
      if (!browser.io) { scriptReady = undefined; throw new Error('Missing socket client'); }
      if (this.abort.signal.aborted || !this.active || this.locked || document.hidden) return;
      this.connect();
    }).catch(() => {
      if (!this.abort.signal.aborted && this.active && !this.locked && !document.hidden) {
        this.showUnavailable();
        this.scheduleReconnect();
      }
    }).finally(() => { this.starting = false; });
  }

  private connect() {
    // Isolate from the shared Manager cache (which /pet-brawl initializes with autoConnect: false)
    // and attach all listeners before explicitly opening the connection.
    const socket = this.socket = browser.io!('/pet-coast', {
      forceNew: true, autoConnect: false,
      // Read at every connection: only the first of this visit is a new arrival that may replace another device.
      auth: (send: (data: { entry: string; fresh: boolean }) => void) => send({ entry: this.entry, fresh: !this.joined }),
      withCredentials: true, transports: ['polling', 'websocket'], tryAllTransports: true, timeout: 6000,
    });
    trackAccessSocket(socket, this.abort.signal);
    socket.on('connect', () => {
      this.joined = true;
      window.clearTimeout(this.retry);
      this.retry = undefined;
      this.retryDelay = 2000;
      this.last = undefined;
      this.welcomed = false;
      this.nextSend = 0;
      this.moving = false;
      this.reliableAt = 0;
    });
    socket.on('disconnect', () => {
      this.welcomed = false;
      this.clearPeers();
      this.showUnavailable();
      // Socket.IO never auto-reconnects after 'io server disconnect'; recover automatically unless locked/hidden.
      this.scheduleReconnect();
    });
    socket.on('connect_error', error => {
      this.showUnavailable();
      if (error.data?.access) {
        this.notifyAccess(error.data.access);
        if (error.data.access.locked) return;
      }
      this.scheduleReconnect();
    });
    socket.on('coast:replaced', () => {
      this.replaced = true;
      window.clearTimeout(this.retry);
      this.retry = undefined;
      this.socket?.disconnect();
      this.clearPeers();
      this.count.hidden = true;
      this.onReplaced?.();
    });
    socket.on('coast:unavailable', detail => {
      this.showUnavailable();
      if (detail) this.notifyAccess(detail);
      if (!detail?.locked) this.scheduleReconnect();
    });
    socket.on('coast:rides', rows => this.onRides?.(rows, false));
    socket.on('coast:ride-end', () => this.onRideEnd?.());
    socket.on('coast:race', view => this.onRace?.(view));
    socket.on('coast:snowman', row => this.onSnowmen?.([row], false));
    socket.on('coast:welcome', ({ id, positioned, peers, rides, snowmen, race }) => {
      if (typeof id === 'number') this.selfId = id;
      if (positioned) this.welcomed = true;
      const incoming = new Set<number>();
      for (const peer of peers) {
        incoming.add(peer.id);
        const existing = this.peers.get(peer.id);
        if (existing) {
          if (existing.presence.speciesId !== peer.speciesId || existing.presence.outfit?.join() !== peer.outfit?.join()) this.dropAvatar(peer.id);
          existing.presence = peer;
        } else {
          this.add(peer);
        }
      }
      for (const existingId of [...this.peers.keys()]) {
        if (!incoming.has(existingId)) this.remove(existingId);
      }
      if (rides) this.onRides?.(rides, true);
      if (snowmen) this.onSnowmen?.(snowmen, true);
      if (race) this.onRace?.(race);
      this.unavailable = false;
      this.syncCount();
    });
    socket.on('coast:join', peer => {
      if (peer.id === this.selfId) return;
      if (!this.peers.has(peer.id)) this.add(peer);
      this.unavailable = false;
      this.syncCount();
    });
    socket.on('coast:lights', detail => this.onLights?.(detail));
    socket.on('coast:deed', detail => this.onDeed?.(detail));
    socket.on('coast:leave', id => { this.remove(id); this.syncCount(); });
    socket.on('coast:frame', frame => {
      const now = performance.now();
      let unknownPeer = false;
      for (const [id, x, y, z, facing, aloft] of frame) {
        if (id === this.selfId) continue;
        const peer = this.peers.get(id);
        if (!peer) { unknownPeer = true; continue; }
        const snaps = peer.snapshots;
        const prev = snaps[snaps.length - 1];
        // Ignore duplicate timestamp bursts; keep snapshots strictly increasing in time.
        const t = prev && now <= prev.t ? prev.t + 1 : now;
        if (prev) {
          const dtSec = Math.max(0.03, (t - prev.t) / 1000);
          const dx = x - prev.x, dy = y - prev.y, dz = z - prev.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 10) {
            // Teleport / large resync: flush buffer so peer does not streak across the island.
            snaps.length = 0;
            peer.position.set(x, y, z);
            peer.vx = peer.vy = peer.vz = peer.speed = 0;
          } else {
            peer.vx = dx / dtSec;
            peer.vy = dy / dtSec;
            peer.vz = dz / dtSec;
          }
        }
        peer.facing = facing;
        peer.aloft = aloft === 1;
        peer.mode = aloft ?? 0;
        snaps.push({ t, x, y, z });
        if (snaps.length > 8) snaps.splice(0, snaps.length - 8);
      }
      // Self-heal if a coast:join event was missed during transport upgrade or reconnect.
      if (unknownPeer && now - this.resyncAt >= 2000) {
        this.resyncAt = now;
        socket.emit('coast:resync');
      }
    });
    socket.connect();
  }

  private notifyAccess(detail: unknown) {
    window.dispatchEvent(new CustomEvent('pet:access', { detail }));
  }

  private syncCount() {
    const n = this.peers.size;
    const zh = this.locale === 'zh-HK', elsewhere = this.elsewhere ? (zh ? '（' + this.elsewhere + '）' : ' (' + this.elsewhere + ')') : '';
    this.count.textContent = (zh ? '同班同場 ' + n : n + (n === 1 ? ' classmate here' : ' classmates here')) + elsewhere;
    this.count.hidden = this.unavailable;
  }

  private showUnavailable() {
    if (this.replaced) return;
    this.unavailable = true;
    this.count.textContent = this.locale === 'zh-HK' ? '同班連線暫停' : 'Classmate connection paused';
    this.count.hidden = this.locked || document.hidden || this.abort.signal.aborted;
  }

  private add(presence: Presence) {
    const [x, y, z] = presence.position;
    const position = new T.Vector3(x, y, z);
    const now = performance.now();
    this.peers.set(presence.id, {
      presence,
      position,
      snapshots: [{ t: now - INTERP_DELAY_MS, x, y, z }, { t: now, x, y, z }],
      vx: 0, vy: 0, vz: 0, speed: 0,
      heading: presence.position[3] ?? 0,
      facing: presence.position[3],
      aloft: presence.position[4] === 1,
      mode: presence.position[4] ?? 0,
      gait: 'idle',
      crowdX: 0, crowdZ: 0,
      animAcc: 0,
    });
    this.nextChoice = this.nextMap = 0;
  }

  private dropAvatar(id: number) {
    const avatar = this.avatars.get(id);
    if (!avatar) return;
    avatar.rig.release();
    avatar.shadow.removeFromParent();
    avatar.shadowMat.dispose();
    avatar.pivot.removeFromParent();
    avatar.label.remove();
    this.avatars.delete(id);
  }

  private remove(id: number) {
    if (this.peers.delete(id)) this.onGone?.(id);
    this.dropAvatar(id);
    this.nextChoice = this.nextMap = 0;
  }

  private clearPeers() {
    for (const id of this.peers.keys()) this.remove(id);
  }

  private choose(local: { x: number; y: number; z: number }, camera: T.Camera, max: number) {
    const candidates: { peer: Peer; priority: number }[] = [];
    for (const peer of this.peers.values()) {
      const { x, y, z } = peer.position;
      const distance = (x - local.x) ** 2 + (z - local.z) ** 2 + (y - local.y) ** 2;
      if (distance > (peer.ride ? 60 : 35) ** 2) continue;
      // Keep classmates within 8 m always eligible (even just behind/beside camera at spawn)
      // so their models preload and appear immediately when turning around.
      if (distance > 8 ** 2) {
        const p = this.marker.set(x, y + .6, z).project(camera);
        if (p.z < -1 || p.z > 1 || Math.abs(p.x) > 1.22 || Math.abs(p.y) > 1.22) continue;
      }
      // A tiny change in rank in a crowd used to destroy and recreate dressed rigs
      // every 220 ms. Keep an existing classmate unless a newcomer is appreciably
      // closer. Apply this only to ranking, never to the view or distance limits.
      const metres = Math.sqrt(distance);
      const priority = this.avatars.has(peer.presence.id) ? Math.max(metres * .8, metres - .8) : metres;
      candidates.push({ peer, priority });
    }
    // Most walkers are about 10,000 triangles. The shared golden rig is about 29,000.
    let capacity = max;
    const nearby: {peer: Peer; modelId: string}[] = [];
    for (const { peer } of candidates.sort((a, b) => a.priority - b.priority)) {
      const modelId = walkerModelId(peer.presence.speciesId);
      const cost = modelId === 'golden-pup' ? 2 : 1;
      if (cost > capacity) continue;
      nearby.push({peer, modelId});
      capacity -= cost;
      if (!capacity) break;
    }
    const visible = new Set(nearby.map(({ peer }) => peer.presence.id));
    for (const id of this.avatars.keys()) if (!visible.has(id)) this.dropAvatar(id);
    const inUse = new Set<string>();
    for (const { peer, modelId } of nearby) {
      const { id, name, outfit } = peer.presence;
      inUse.add(modelId);
      if (this.avatars.has(id)) continue;
      const rig = this.models.get(modelId, outfit);
      if (!rig) continue;
      const pivot = new T.Group();
      pivot.rotation.y = peer.heading;
      pivot.add(rig.model);
      this.group.add(pivot);
      // Shared radial contact shadow texture + geometry so every classmate is visibly grounded.
      const shadowMat = (this.shadowTemplate.material as T.MeshBasicMaterial).clone();
      const shadow = new T.Mesh(this.shadowTemplate.geometry, shadowMat);
      shadow.layers.set(CLASSMATE_LAYER);
      shadow.renderOrder = 1;
      const walkerH = coastWalkerHeight(modelId);
      const shadowBaseScale = modelId.includes('dragon') ? 0.32 : walkerH > 1.3 ? 0.27 : 0.24;
      shadow.scale.setScalar(shadowBaseScale);
      this.group.add(shadow);
      const label = document.createElement('span');
      label.className = 'coast3d-classmate-label';
      label.dataset.model = modelId;
      label.textContent = name || (this.locale === 'zh-HK' ? '同班同學' : 'Classmate');
      label.hidden = true;
      this.layer.append(label);
      this.avatars.set(id, {
        rig,
        pivot,
        shadow,
        shadowMat,
        shadowBaseScale,
        labelHeight: Math.max(1.15, walkerH + 0.25),
        label,
      });
    }
    this.models.trim(inUse, max + 1);
  }

  resize(width: number, height: number) {
    this.viewportWidth = width;
    this.viewportHeight = height;
  }

  private project(element: HTMLElement, camera: T.Camera) {
    const p = this.marker.project(camera);
    const hide = p.z < -1 || p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1;
    if (element.hidden !== hide) element.hidden = hide;
    if (!hide) {
      // Project in CSS pixels. Animating left/top forces a layout on every step.
      const x = (.5 + p.x * .5) * this.viewportWidth, y = (.5 - p.y * .5) * this.viewportHeight;
      element.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    }
  }

  /** `here` is the part of the world the map shows: null for the town. */
  tick(time: number, dt: number, local: { x: number; y: number; z: number; heading?: number; mode?: number }, camera: T.Camera, overview: boolean, max: number, here: string | null = null) {
    if (this.socket?.connected && time >= this.nextSend) {
      this.nextSend = time + SEND_INTERVAL_MS;
      const position = rounded(local.heading === undefined ? [local.x, local.y, local.z] : [local.x, local.y, local.z, Math.atan2(Math.sin(local.heading), Math.cos(local.heading)), ...(local.mode ? [local.mode] : [])]);
      if (!this.last || (!this.welcomed && time - this.sentAt >= 600)) {
        this.socket.emit('coast:position', position);
        this.last = position;
        this.sentAt = time;
        this.reliableAt = time;
      } else {
        const changed = position.length !== this.last.length || position.some((n, i) => n !== this.last![i]);
        const needReliable = !changed
          ? (this.moving || time - this.sentAt >= 4000)
          : (time - this.reliableAt >= 1500);
        if (needReliable) {
          this.socket.emit('coast:position', position);
          this.sentAt = time;
          this.reliableAt = time;
        } else if (changed) {
          this.socket.volatile.emit('coast:position', position);
          this.sentAt = time;
        }
        this.moving = changed;
        this.last = position;
      }
    }
    if (overview !== this.previousOverview) {
      this.previousOverview = overview;
      this.nextChoice = this.nextMap = 0;
      this.group.visible = !overview;
      this.layer.hidden = overview;
      this.map.hidden = !overview;
      if (!overview) this.setElsewhere('');
    }
    if (!this.peers.size) {
      if (overview && time >= this.nextMap) { this.nextMap = time + 100; this.drawMap(camera, local, here); }
      return;
    }

    const now = performance.now();
    const renderTime = now - INTERP_DELAY_MS;
    const smooth = 1 - Math.exp(-dt * 16);
    const turnWeight = 1 - Math.exp(-dt * 12);
    const speedBlend = 1 - Math.exp(-dt * 10);
    const crowdBlend = 1 - Math.exp(-dt * 8);

    for (const peer of this.peers.values()) {
      const snaps = peer.snapshots;
      let tx = peer.position.x, ty = peer.position.y, tz = peer.position.z;
      if (snaps.length >= 2) {
        // Drop snapshots older than the segment immediately preceding renderTime.
        while (snaps.length > 2 && snaps[1].t <= renderTime) snaps.shift();
        const a = snaps[0], b = snaps[1];
        if (renderTime <= b.t) {
          const span = Math.max(1, b.t - a.t);
          const u = Math.max(0, Math.min(1, (renderTime - a.t) / span));
          tx = a.x + (b.x - a.x) * u;
          ty = a.y + (b.y - a.y) * u;
          tz = a.z + (b.z - a.z) * u;
        } else {
          // Stop cleanly at the exact latest coordinate (zero overshoot or backward snap on stop).
          const latest = snaps[snaps.length - 1];
          tx = latest.x;
          ty = latest.y;
          tz = latest.z;
        }
      } else if (snaps.length === 1) {
        tx = snaps[0].x; ty = snaps[0].y; tz = snaps[0].z;
      }

      const prevX = peer.position.x, prevZ = peer.position.z;
      if ((tx - prevX) ** 2 + (tz - prevZ) ** 2 > 100) {
        peer.position.set(tx, ty, tz);
        peer.speed = 0;
      } else {
        peer.position.x += (tx - peer.position.x) * smooth;
        peer.position.y += (ty - peer.position.y) * smooth;
        peer.position.z += (tz - peer.position.z) * smooth;
      }

      const stepX = peer.position.x - prevX;
      const stepZ = peer.position.z - prevZ;
      const instSpeed = dt > 0.0005 ? Math.hypot(stepX, stepZ) / dt : 0;
      peer.speed += (instSpeed - peer.speed) * speedBlend;
      if (peer.facing !== undefined) {
        const off = peer.facing - peer.heading;
        peer.heading += Math.atan2(Math.sin(off), Math.cos(off)) * turnWeight;
      } else if (instSpeed > 0.22) peer.heading = Math.atan2(stepX, stepZ);
      peer.ride = this.aboard?.(peer.presence.id, { x: peer.position.x, y: peer.position.y, z: peer.position.z, heading: peer.heading, speed: peer.speed, aloft: peer.aloft });
      if (peer.ride) { peer.gait = 'idle'; continue; }

      if (peer.mode >= 2) { peer.gait = 'idle'; continue; }
      const groundY = this.floor(peer.position.x, peer.position.y, peer.position.z);
      const airHeight = peer.position.y - groundY;
      if (airHeight > 0.28) {
        peer.gait = peer.position.y < -0.2 || canFlyPet(peer.presence.speciesId) ? 'fly' : 'jump';
      } else if (peer.speed > paceOf(peer.presence.speciesId).walk * 1.35) {
        peer.gait = 'run';
      } else if (peer.speed > 0.18 || (peer.gait !== 'idle' && peer.speed > 0.10)) {
        peer.gait = 'walk';
      } else {
        peer.gait = 'idle';
      }
    }

    if (overview) {
      if (time < this.nextMap) return;
      this.nextMap = time + 100;
      this.drawMap(camera, local, here);
      return;
    }
    if (time >= this.nextChoice || max !== this.limit) {
      this.nextChoice = time + 220;
      this.limit = max;
      this.choose(local, camera, max);
    }

    for (const [id, avatar] of this.avatars) {
      const peer = this.peers.get(id)!;
      const { rig, pivot, shadow, shadowMat, shadowBaseScale, labelHeight, label } = avatar;
      // Players enter at the same point; smoothly spread overlapping pets without abrupt sideways jumps.
      const distToLocal = Math.hypot(peer.position.x - local.x, peer.position.z - local.z);
      const crowd = Math.max(0, 1 - distToLocal);
      const targetCrowdX = crowd * (id % 2 ? 1 : -1) * (1.4 + (id % 3) * .38);
      const targetCrowdZ = crowd * (id % 4) * .45;
      peer.crowdX += (targetCrowdX - peer.crowdX) * crowdBlend;
      peer.crowdZ += (targetCrowdZ - peer.crowdZ) * crowdBlend;

      if (peer.ride) {
        // In a ride they sit where it seats them, however high, and cast no shade of their own.
        const { seat, heading } = peer.ride;
        pivot.position.set(seat.x, seat.y, seat.z);
        pivot.rotation.y = heading;
        pivot.scale.setScalar(seat.scale);
        shadow.visible = false;
        rig.update(dt, 'idle', 0);
        this.marker.set(seat.x, seat.y + labelHeight * seat.scale + seat.label * .25, seat.z);
        this.project(label, camera);
        continue;
      }
      if (!shadow.visible) { shadow.visible = true; pivot.scale.setScalar(1); }
      const px = peer.position.x + peer.crowdX;
      const pz = peer.position.z + peer.crowdZ;
      const groundY = this.floor(px, peer.position.y, pz);
      const airHeight = Math.max(0, peer.position.y - groundY);
      // Keep grounded classmates gliding smoothly along the true terrain surface instead of quantized Y steps.
      const py = airHeight < 0.14 ? groundY : peer.position.y;
      pivot.position.set(px, py, pz);

      const turn = peer.heading - pivot.rotation.y;
      pivot.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * turnWeight;
      pivot.rotation.z = peer.mode === 2 ? this.onSkis?.(id, { x: px, y: py, z: pz, heading: pivot.rotation.y, speed: peer.speed }) ?? 0 : 0;

      // Grounded soft contact shadow under each classmate, shrinking/fading smoothly on jump or flight.
      shadow.position.set(px, groundY + 0.015, pz);
      const shadowShrink = peer.gait === 'fly' ? Math.max(0.34, 1 - airHeight * 0.055) : Math.max(0.42, 1 - airHeight * 0.45);
      const shadowAlpha = peer.gait === 'fly' ? Math.max(0.16, 0.85 - airHeight * 0.055) : Math.max(0.22, 1 - airHeight * 0.62);
      shadow.scale.setScalar(shadowBaseScale * shadowShrink);
      shadowMat.opacity = shadowAlpha;

      // Full-rate 60fps animation for all classmates on desktop and nearby classmates on mobile;
      // only far distant classmates (>14m) on mobile step at 30fps to save battery.
      const farMobile = this.mobile && distToLocal > 14;
      if (farMobile) {
        peer.animAcc += dt;
        if (peer.animAcc >= 1 / 30) {
          rig.update(peer.animAcc, peer.gait, peer.speed);
          peer.animAcc = 0;
        }
      } else {
        rig.update(dt + peer.animAcc, peer.gait, peer.speed);
        peer.animAcc = 0;
      }

      this.marker.set(px, py + labelHeight, pz);
      this.project(label, camera);
    }
  }

  /** Every classmate on the map: a coloured dot with a name, those standing close together under one dot. Those in other parts of the world are counted on the classmate line. */
  private drawMap(camera: T.Camera, local: { x: number; y: number; z: number }, here: string | null) {
    const wide = this.map.clientWidth, tall = this.map.clientHeight, zh = this.locale === 'zh-HK';
    const away = new Map<string, number>();
    const groups: { x: number; y: number; peers: Peer[] }[] = [];
    for (const peer of [...this.peers.values()].sort((a, b) => a.presence.id - b.presence.id)) {
      // A robot up to its knees in the bay is still in the town.
      const where = this.place(peer.position.x, peer.ride ? Math.max(0, peer.position.y) : peer.position.y, peer.position.z);
      if (where !== here) { away.set(where ?? 'town', (away.get(where ?? 'town') ?? 0) + 1); continue; }
      const p = this.marker.copy(peer.position).project(camera);
      if (p.z < -1 || p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) continue;
      const x = (.5 + p.x * .5) * wide, y = (.5 - p.y * .5) * tall;
      const group = groups.find(g => (g.x - x) ** 2 + (g.y - y) ** 2 < GATHER_PX ** 2);
      if (group) group.peers.push(peer);
      else groups.push({ x, y, peers: [peer] });
    }
    // A name sits beside its dot where it covers no dot, no other name and not your own marker, and where it can, no quest sign either.
    const me = this.marker.set(local.x, local.y || 0, local.z).project(camera);
    const taken: Box[] = [{ x: (.5 + me.x * .5) * wide - 24, y: (.5 - me.y * .5) * tall - 24, w: 48, h: 48 }];
    const radius = (g: { peers: Peer[] }) => g.peers.length > 1 ? 12 : 9;
    for (const g of groups) { const r = radius(g); taken.push({ x: g.x - r, y: g.y - r, w: r * 2, h: r * 2 }); }
    const origin = this.map.getBoundingClientRect(), signs: Box[] = [];
    if (groups.length) for (const sign of this.map.parentElement?.querySelectorAll('.coast3d-map-qpin') ?? []) {
      const r = sign.getBoundingClientRect();
      if (r.width) signs.push({ x: r.x - origin.x, y: r.y - origin.y, w: r.width, h: r.height });
    }
    groups.sort((a, b) => b.peers.length - a.peers.length || a.peers[0].presence.id - b.peers[0].presence.id);
    groups.forEach((group, i) => {
      let pin = this.pins[i];
      if (!pin) {
        pin = document.createElement('span');
        pin.className = 'coast3d-classmate-pin';
        pin.append(document.createElement('i'), document.createElement('b'));
        this.map.append(pin);
        this.pins.push(pin);
      }
      const [dot, label] = pin.children as unknown as [HTMLElement, HTMLElement];
      const first = group.peers[0], many = group.peers.length > 1;
      const name = (first.presence.name || (zh ? '同班同學' : 'Classmate')) + (many ? ' +' + (group.peers.length - 1) : '');
      pin.hidden = false;
      pin.style.left = group.x.toFixed(1) + 'px';
      pin.style.top = group.y.toFixed(1) + 'px';
      pin.style.setProperty('--mate', many ? '#17473e' : MATE_COLOURS[first.presence.id % MATE_COLOURS.length]);
      pin.toggleAttribute('data-many', many);
      dot.textContent = many ? String(group.peers.length) : '';
      if (label.textContent !== name) label.textContent = name;
      label.hidden = false;
      let size = this.sizes.get(name);
      if (!size) { size = [label.offsetWidth, label.offsetHeight]; if (size[0]) this.sizes.set(name, size); }
      const [w, h] = size, gap = radius(group) + 3, { x, y } = group;
      const sides: Box[] = [
        { x: x + gap, y: y - h / 2, w, h }, { x: x - gap - w, y: y - h / 2, w, h },
        { x: x - w / 2, y: y - gap - h, w, h }, { x: x - w / 2, y: y + gap, w, h },
      ];
      const inside = (box: Box) => box.x >= 0 && box.x + box.w <= wide && box.y >= 0 && box.y + box.h <= tall;
      const free = (box: Box, others: Box[]) => inside(box) && !others.some(t => overlaps(box, t));
      const side = sides.find(box => free(box, taken) && free(box, signs)) ?? sides.find(box => free(box, taken));
      if (side) {
        taken.push(side);
        label.style.left = (side.x - x).toFixed(1) + 'px';
        label.style.top = (side.y - y).toFixed(1) + 'px';
      }
      label.hidden = !side;
    });
    for (let i = groups.length; i < this.pins.length; i++) this.pins[i].hidden = true;
    const elsewhere = ['town', 'snow', 'sky', 'sea'].filter(id => away.has(id)).map(id => (zh ? PLACE_NAMES[id][0] : PLACE_NAMES[id][1]) + ' ' + away.get(id));
    this.setElsewhere(elsewhere.join(zh ? '・' : ' · '));
  }

  /** While the map is open, the classmate line also says how many are in the other parts of the world. */
  private setElsewhere(text: string) {
    if (text === this.elsewhere) return;
    this.elsewhere = text;
    if (!this.unavailable) this.syncCount();
  }

  /** Who is being drawn, and in what, as it really hangs on them. */
  seen() {
    return [...this.avatars].map(([id, { pivot }]) => {
      const outfit: string[] = []; pivot.traverse(node => { if (node.name.startsWith('gear-') && node.children.length) outfit.push(node.name); });
      return { species: this.peers.get(id)!.presence.speciesId, outfit };
    });
  }

  destroy() {
    this.abort.abort();
    this.socket?.removeAllListeners?.();
    this.suspend();
    this.socket = undefined;
    this.group.removeFromParent();
    this.shadowTemplate.geometry.dispose();
    const mat = this.shadowTemplate.material as T.MeshBasicMaterial;
    mat.map?.dispose();
    mat.dispose();
    this.models.destroy();
  }
}
