import * as T from 'three';
import type { Locale } from '../types';
import { walkerModelId, type loadWalker } from '../coast/pet-model';
import { ClassmateModels, type ClassmateModel } from './classmate-models';

type Position = [number, number, number];
type Presence = { id: number; name: string; speciesId: string; position: Position };
type Frame = [id: number, ...position: Position];
type AccessError = { data?: { access?: unknown } };
type Events = {
  connect: undefined;
  disconnect: undefined;
  connect_error: AccessError;
  'coast:welcome': { peers: Presence[] };
  'coast:join': Presence;
  'coast:leave': number;
  'coast:frame': Frame[];
  'coast:unavailable': unknown;
};
interface Socket {
  connected: boolean;
  connect(): void;
  disconnect(): void;
  on<Event extends keyof Events>(event: Event, listener: (value: Events[Event]) => void): void;
  emit(event: 'coast:position', value: Position): void;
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
    script.onload = () => resolve();
    script.onerror = () => { scriptReady = undefined; script.remove(); reject(new Error('Socket client unavailable')); };
    document.head.append(script);
  });
}

type Gait = 'idle' | 'walk' | 'run' | 'jump';
type Peer = { presence: Presence; position: T.Vector3; target: T.Vector3; heading: number; gait: Gait; motionUntil: number; dot?: HTMLSpanElement };
type Avatar = { rig: ClassmateModel; pivot: T.Group; label: HTMLSpanElement };

export class CoastClassmates {
  private readonly peers = new Map<number, Peer>();
  private readonly avatars = new Map<number, Avatar>();
  private readonly models: ClassmateModels;
  private readonly layer: HTMLElement;
  private readonly map: HTMLElement;
  private readonly count: HTMLElement;
  private readonly marker = new T.Vector3();
  private readonly group = new T.Group();
  private readonly abort = new AbortController();
  private socket?: Socket;
  private active = false;
  private locked = false;
  private starting = false;
  private retry?: number;
  private last?: Position;
  private sentAt = 0;
  private moving = false;
  private nextSend = 0;
  private nextChoice = 0;
  private nextMap = 0;
  private animationElapsed = 0;
  private previousOverview = false;
  private limit = 0;
  private unavailable = false;

  constructor(root: HTMLElement, scene: T.Scene, private readonly locale: Locale,
    local: Awaited<ReturnType<typeof loadWalker>>['peerSource'], mobile: boolean) {
    this.layer = root.querySelector<HTMLElement>('.coast3d-classmate-labels')!;
    this.map = root.querySelector<HTMLElement>('.coast3d-classmate-map')!;
    this.count = root.querySelector<HTMLElement>('.coast3d-classmate-count')!;
    this.models = new ClassmateModels(local, mobile ? 1 : 2, mobile);
    scene.add(this.group);
    const { signal } = this.abort;
    document.addEventListener('visibilitychange', () => this.syncConnection(), { signal });
    window.addEventListener('pagehide', () => this.suspend(), { signal });
    window.addEventListener('pageshow', () => this.syncConnection(), { signal });
  }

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
    this.socket?.disconnect();
    this.last = undefined;
    this.clearPeers();
    this.models.trim(new Set(), 1);
    this.count.hidden = true;
  }

  private syncConnection() {
    if (this.abort.signal.aborted) return;
    if (!this.active || this.locked || document.hidden) {
      this.suspend();
      return;
    }
    if (this.socket) {
      this.socket.connect();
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
        this.retry = window.setTimeout(() => this.syncConnection(), 10000);
      }
    }).finally(() => { this.starting = false; });
  }

  private connect() {
    const socket = this.socket = browser.io!('/pet-coast', {
      withCredentials: true, transports: ['websocket', 'polling'], tryAllTransports: true, timeout: 6000,
    });
    socket.on('connect', () => { this.last = undefined; this.nextSend = 0; this.moving = false; });
    socket.on('disconnect', () => { this.clearPeers(); this.showUnavailable(); });
    socket.on('connect_error', error => {
      this.showUnavailable();
      if (error.data?.access) this.notifyAccess(error.data.access);
    });
    socket.on('coast:unavailable', detail => {
      this.showUnavailable();
      if (detail) this.notifyAccess(detail);
    });
    socket.on('coast:welcome', ({ peers }) => {
      this.clearPeers();
      for (const peer of peers) this.add(peer);
      this.unavailable = false;
      this.syncCount();
    });
    socket.on('coast:join', peer => { this.add(peer); this.syncCount(); });
    socket.on('coast:leave', id => { this.remove(id); this.syncCount(); });
    socket.on('coast:frame', frame => {
      const now = performance.now();
      for (const [id, x, y, z] of frame) {
        const peer = this.peers.get(id);
        if (!peer) continue;
        const dx = x - peer.target.x, dy = y - peer.target.y, dz = z - peer.target.z;
        const steps = Math.hypot(dx, dz);
        if (steps > .07) peer.heading = Math.atan2(dx, dz);
        if (Math.abs(dy) > .32 && steps < .65) peer.gait = 'jump';
        else if (steps > .07) peer.gait = steps > 1.45 ? 'run' : 'walk';
        if (steps > .07 || Math.abs(dy) > .32) peer.motionUntil = now + 550;
        peer.target.set(x, y, z);
      }
    });
  }

  private notifyAccess(detail: unknown) {
    window.dispatchEvent(new CustomEvent('pet:access', { detail }));
  }

  private syncCount() {
    const n = this.peers.size;
    this.count.textContent = this.locale === 'zh-HK' ? '同班同場 ' + n : n + (n === 1 ? ' classmate here' : ' classmates here');
    this.count.hidden = this.unavailable;
  }

  private showUnavailable() {
    this.unavailable = true;
    this.count.textContent = this.locale === 'zh-HK' ? '同班連線暫停' : 'Classmate connection paused';
    this.count.hidden = this.locked || document.hidden || this.abort.signal.aborted;
  }

  private add(presence: Presence) {
    const position = new T.Vector3(...presence.position);
    this.peers.set(presence.id, { presence, position, target: position.clone(), heading: 0, gait: 'idle', motionUntil: 0 });
    this.nextChoice = this.nextMap = 0;
  }

  private dropAvatar(id: number) {
    const avatar = this.avatars.get(id);
    if (!avatar) return;
    avatar.rig.release();
    avatar.pivot.removeFromParent();
    avatar.label.remove();
    this.avatars.delete(id);
  }

  private remove(id: number) {
    this.peers.get(id)?.dot?.remove();
    this.peers.delete(id);
    this.dropAvatar(id);
    this.nextChoice = this.nextMap = 0;
  }

  private clearPeers() {
    for (const id of this.peers.keys()) this.remove(id);
  }

  private choose(local: { x: number; z: number }, camera: T.Camera, max: number) {
    const candidates: { peer: Peer; distance: number }[] = [];
    for (const peer of this.peers.values()) {
      const { x, y, z } = peer.position;
      const distance = (x - local.x) ** 2 + (z - local.z) ** 2;
      if (distance > 35 ** 2) continue;
      const p = this.marker.set(x, y + .6, z).project(camera);
      if (p.z < -1 || p.z > 1 || Math.abs(p.x) > 1.22 || Math.abs(p.y) > 1.22) continue;
      candidates.push({ peer, distance });
    }
    // Most walkers are about 10,000 triangles. The shared golden rig is about 29,000.
    let capacity = max;
    const nearby: {peer: Peer; modelId: string}[] = [];
    for (const { peer } of candidates.sort((a, b) => a.distance - b.distance)) {
      const modelId = walkerModelId(peer.presence.speciesId);
      const cost = modelId === 'golden-pup' ? 3 : 1;
      if (cost > capacity) continue;
      nearby.push({peer, modelId});
      capacity -= cost;
      if (!capacity) break;
    }
    const visible = new Set(nearby.map(({ peer }) => peer.presence.id));
    for (const id of this.avatars.keys()) if (!visible.has(id)) this.dropAvatar(id);
    const inUse = new Set<string>();
    for (const { peer, modelId } of nearby) {
      const { id, name } = peer.presence;
      inUse.add(modelId);
      if (this.avatars.has(id)) continue;
      const rig = this.models.get(modelId);
      if (!rig) continue;
      const pivot = new T.Group();
      pivot.rotation.y = peer.heading;
      pivot.add(rig.model);
      this.group.add(pivot);
      const label = document.createElement('span');
      label.className = 'coast3d-classmate-label';
      label.dataset.model = modelId;
      label.textContent = name || (this.locale === 'zh-HK' ? '同班同學' : 'Classmate');
      label.hidden = true;
      this.layer.append(label);
      this.avatars.set(id, { rig, pivot, label });
    }
    this.models.trim(inUse, max + 1);
  }

  private project(element: HTMLElement, camera: T.Camera) {
    const p = this.marker.project(camera);
    const hide = p.z < -1 || p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1;
    element.hidden = hide;
    if (!hide) {
      element.style.left = (50 + p.x * 50).toFixed(2) + '%';
      element.style.top = (50 - p.y * 50).toFixed(2) + '%';
    }
  }

  tick(time: number, dt: number, local: { x: number; y: number; z: number }, camera: T.Camera, overview: boolean, max: number) {
    if (this.socket?.connected && time >= this.nextSend) {
      this.nextSend = time + 250;
      const position = [local.x, local.y, local.z].map(n => Math.round(n * 10) / 10) as Position;
      if (!this.last) {
        this.socket.emit('coast:position', position);
        this.last = position;
        this.sentAt = time;
      } else {
        const changed = position.some((n, i) => n !== this.last![i]);
        if (changed) this.socket.volatile.emit('coast:position', position);
        else if (this.moving || time - this.sentAt >= 4000) this.socket.emit('coast:position', position);
        if (changed || this.moving || time - this.sentAt >= 4000) this.sentAt = time;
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
    }
    if (!this.peers.size) return;
    const weight = 1 - Math.exp(-dt * 13);
    for (const peer of this.peers.values()) {
      if (peer.position.distanceToSquared(peer.target) > 100) peer.position.copy(peer.target);
      else peer.position.lerp(peer.target, weight);
    }
    if (overview) {
      if (time < this.nextMap) return;
      this.nextMap = time + 100;
      for (const peer of this.peers.values()) {
        if (!peer.dot) {
          peer.dot = document.createElement('span');
          peer.dot.className = 'coast3d-classmate-dot';
          this.map.append(peer.dot);
        }
        this.marker.copy(peer.position);
        this.project(peer.dot, camera);
      }
      return;
    }
    if (time >= this.nextChoice || max !== this.limit) {
      this.nextChoice = time + 220;
      this.limit = max;
      this.choose(local, camera, max);
    }
    this.animationElapsed += dt;
    const animate = this.animationElapsed >= 1 / 20;
    for (const [id, { rig, pivot, label }] of this.avatars) {
      const { position, heading, gait, motionUntil } = this.peers.get(id)!;
      pivot.position.copy(position);
      // Players enter at the same point; leave enough room to distinguish each pet.
      const crowd = Math.max(0, 1 - Math.hypot(position.x - local.x, position.z - local.z));
      pivot.position.x += crowd * (id % 2 ? 1 : -1) * (1.4 + (id % 3) * .38);
      pivot.position.z += crowd * (id % 4) * .45;
      const turn = heading - pivot.rotation.y;
      pivot.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * weight;
      if (animate) rig.update(this.animationElapsed, time < motionUntil ? gait : 'idle');
      this.marker.copy(pivot.position);
      this.marker.y += 1.15;
      this.project(label, camera);
    }
    if (animate) this.animationElapsed = 0;
  }

  destroy() {
    this.abort.abort();
    this.suspend();
    this.group.removeFromParent();
    this.models.destroy();
  }
}
