import * as T from 'three';
import type { Locale, PetDefinition } from '../types';
import { DISPLAY_PET_STAGE } from '../game/petDisplay';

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

type Peer = { presence: Presence; position: T.Vector3; target: T.Vector3; dot?: HTMLSpanElement };
type Avatar = { sprite: T.Sprite; label: HTMLSpanElement };
type Picture = { material: T.SpriteMaterial; texture?: T.CanvasTexture; image?: HTMLImageElement };

export class CoastClassmates {
  private readonly peers = new Map<number, Peer>();
  private readonly avatars = new Map<number, Avatar>();
  private readonly pictures = new Map<string, Picture>();
  private readonly defs: Map<string, PetDefinition>;
  private readonly layer: HTMLElement;
  private readonly map: HTMLElement;
  private readonly count: HTMLElement;
  private readonly marker = new T.Vector3();
  private readonly group = new T.Group();
  private readonly abort = new AbortController();
  private readonly fallback: T.CanvasTexture;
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
  private previousOverview = false;
  private limit = 0;
  private unavailable = false;

  constructor(root: HTMLElement, scene: T.Scene, private readonly locale: Locale, definitions: PetDefinition[]) {
    this.layer = root.querySelector<HTMLElement>('.coast3d-classmate-labels')!;
    this.map = root.querySelector<HTMLElement>('.coast3d-classmate-map')!;
    this.count = root.querySelector<HTMLElement>('.coast3d-classmate-count')!;
    this.defs = new Map(definitions.map(def => [def.id, def]));
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 48;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#fdf5d5';
      ctx.beginPath();
      ctx.arc(24, 24, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#267768';
      for (const [x, y, radius] of [[15, 20, 4], [24, 14, 4], [33, 20, 4], [24, 30, 8]]) {
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    this.fallback = new T.CanvasTexture(canvas);
    this.fallback.colorSpace = T.SRGBColorSpace;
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
      for (const [id, x, y, z] of frame) this.peers.get(id)?.target.set(x, y, z);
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
    this.peers.set(presence.id, { presence, position, target: position.clone() });
    this.nextChoice = this.nextMap = 0;
  }

  private dropAvatar(id: number) {
    const avatar = this.avatars.get(id);
    if (!avatar) return;
    avatar.sprite.removeFromParent();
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

  private picture(speciesId: string) {
    const existing = this.pictures.get(speciesId);
    if (existing) {
      this.pictures.delete(speciesId);
      this.pictures.set(speciesId, existing);
      return existing.material;
    }
    const material = new T.SpriteMaterial({ map: this.fallback, transparent: true, alphaTest: .05, depthWrite: false });
    const picture: Picture = { material };
    this.pictures.set(speciesId, picture);
    const src = this.defs.get(speciesId)?.art[DISPLAY_PET_STAGE - 1];
    if (src) {
      const image = picture.image = new Image();
      image.onload = () => {
        if (this.pictures.get(speciesId) !== picture) return;
        picture.image = undefined;
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 128;
        const context = canvas.getContext('2d');
        if (!context) return;
        const scale = 128 / Math.max(image.naturalWidth, image.naturalHeight);
        const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
        context.drawImage(image, (128 - width) / 2, 128 - height, width, height);
        const texture = picture.texture = new T.CanvasTexture(canvas);
        texture.colorSpace = T.SRGBColorSpace;
        material.map = texture;
      };
      image.onerror = () => { picture.image = undefined; };
      image.src = src;
    }
    return material;
  }

  private discard(id: string, picture: Picture) {
    if (picture.image) {
      picture.image.onload = picture.image.onerror = null;
      picture.image.removeAttribute('src');
    }
    picture.texture?.dispose();
    picture.material.dispose();
    this.pictures.delete(id);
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
    const nearby = candidates.sort((a, b) => a.distance - b.distance).slice(0, max);
    const visible = new Set(nearby.map(({ peer }) => peer.presence.id));
    for (const id of this.avatars.keys()) if (!visible.has(id)) this.dropAvatar(id);
    const inUse = new Set<string>();
    for (const { peer } of nearby) {
      const { id, name, speciesId } = peer.presence;
      inUse.add(speciesId);
      if (this.avatars.has(id)) continue;
      const sprite = new T.Sprite(this.picture(speciesId));
      sprite.name = 'classmate';
      sprite.center.set(.5, .11);
      sprite.scale.set(1.45, 1.45, 1);
      this.group.add(sprite);
      const label = document.createElement('span');
      label.className = 'coast3d-classmate-label';
      label.textContent = name || (this.locale === 'zh-HK' ? '同班同學' : 'Classmate');
      label.hidden = true;
      this.layer.append(label);
      this.avatars.set(id, { sprite, label });
    }
    for (const [id, picture] of this.pictures) {
      if (this.pictures.size <= max + 3) break;
      if (!inUse.has(id)) this.discard(id, picture);
    }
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
    for (const [id, { sprite, label }] of this.avatars) {
      const position = this.peers.get(id)!.position;
      sprite.position.copy(position);
      // Players enter at the same point; separate their portraits just enough to see both.
      const crowd = Math.max(0, 1 - Math.hypot(position.x - local.x, position.z - local.z));
      sprite.position.x += crowd * (id % 2 ? 1 : -1) * (1.4 + (id % 3) * .38);
      sprite.position.z += crowd * (id % 4) * .45;
      this.marker.copy(sprite.position);
      this.marker.y += 1.47;
      this.project(label, camera);
    }
  }

  destroy() {
    this.abort.abort();
    this.suspend();
    this.group.removeFromParent();
    for (const [id, picture] of this.pictures) this.discard(id, picture);
    this.fallback.dispose();
  }
}
