import * as T from 'three';
import { wideScreen, type DeviceTier } from './device';

/**
 * How sparing the coast is with memory on this device. Pupils' iPads lost the 3D (Safari's graphics process was
 * stopped for want of memory): the 2 GB ones while loading, every time; 3 GB ones after minutes of play.
 *
 * 0  a computer: everything as built.
 * 1  a phone or compact computer: decoded copies are let go after upload, and the rest of the world comes one
 *    part after another rather than all at once. Load the sky city and sea on approach.
 * 2  an iPad: pictures are also shrunk before they reach the graphics card (model pictures and stone tiles to 256,
 *    the town's 2048 atlas by half). Limit screen area to 1.9 MP.
 * 3  a small-screen iPad, or an iPad that lost the 3D at 2: also cap the screen at 1.2 MP.
 * 4  after a loss at 3: pictures to 192, the atlas to a quarter.
 *
 * Each loss moves this device one level down and the coast opens again by itself, with no message. The level is
 * kept on the device for a week.
 */
/** v2: what a device lost under the heavier loading of before 21 December 2026 says nothing about today's. */
const KEY = 'moonbay-memory-level-v2', WEEK = 7 * 86400000;
let fallbackLevel = 0;
let reopens: number[] | undefined;

export function memoryLevel(tier: DeviceTier) {
  if (tier === 'desktop') return 0;
  const start = Math.max(fallbackLevel, tier === 'phone' || wideScreen() ? 1 : Math.min(screen.width, screen.height) <= 768 ? 3 : 2);
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) || 'null') as { level: number; at: number } | null;
    if (kept && Date.now() - kept.at < WEEK && Number.isInteger(kept.level)) return Math.max(start, Math.min(4, kept.level));
  } catch { /* A private window keeps nothing: start from the device's own level. */ }
  return start;
}

/** One level more sparing, for the next opening. */
export function spareMore(level: number) {
  const next = Math.min(4, Math.max(1, level + 1));
  fallbackLevel = next;
  try { localStorage.setItem(KEY, JSON.stringify({ level: next, at: Date.now() })); } catch { /* nothing to keep it in */ }
  return next;
}

/** Whether the coast may open again by itself: three times in five minutes, then it says what happened. */
export function mayReopen() {
  const now = Date.now();
  if (!reopens) {
    reopens = [];
    try {
      const saved: unknown = JSON.parse(sessionStorage.getItem(KEY + ':reopen') || '[]');
      if (Array.isArray(saved)) reopens = saved.filter(Number.isFinite);
    } catch { /* Keep a limit in memory even when storage is disabled. */ }
  }
  reopens = reopens.filter(t => t <= now && now - t < 300000);
  if (reopens.length >= 3) return false;
  reopens.push(now);
  try { sessionStorage.setItem(KEY + ':reopen', JSON.stringify(reopens)); } catch { /* private window */ }
  return true;
}

type Picture = HTMLImageElement | ImageBitmap | HTMLCanvasElement;
const isPicture = (image: unknown): image is Picture =>
  (typeof HTMLImageElement !== 'undefined' && image instanceof HTMLImageElement) ||
  (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap);

export function texturesOf(root: T.Object3D, found = new Set<T.Texture>()) {
  const seen = new Set<T.Material>();
  const take = (value: unknown) => {
    if (value instanceof T.Texture) { if (!value.isRenderTargetTexture) found.add(value); }
    else if (value && typeof value === 'object' && 'value' in value && (value as { value: unknown }).value instanceof T.Texture) take((value as { value: unknown }).value);
  };
  root.traverse(node => {
    const material = (node as T.Mesh).material as T.Material | T.Material[] | undefined;
    if (!material) return;
    for (const m of Array.isArray(material) ? material : [material]) {
      if (!m || seen.has(m)) continue;
      seen.add(m);
      for (const value of Object.values(m)) take(value);
      const uniforms = (m as T.ShaderMaterial).uniforms;
      if (uniforms) for (const u of Object.values(uniforms)) take(u);
    }
  });
  return found;
}

/** The pictures this coast drew smaller itself: theirs to let go of as well. */
const shrunk = new WeakSet<HTMLCanvasElement>();
export function markResizedPicture(canvas: HTMLCanvasElement) {
  shrunk.add(canvas);
}
/**
 * Level 2: every picture under `roots` not yet on the graphics card is drawn smaller first. Model pictures (384) and
 * stone tiles (512) go to 256, the town's 2048 atlas to 1024.
 */
export function shrinkPictures(roots: Iterable<T.Object3D>, renderer: T.WebGLRenderer, level: number) {
  const found = new Set<T.Texture>();
  for (const root of roots) texturesOf(root, found);
  for (const texture of found) shrinkPicture(texture, renderer, level);
}
export function shrinkPicture(texture: T.Texture, renderer: T.WebGLRenderer, level: number) {
  const most=level>=4?192:256,large=level>=4?.25:.5;
  const image = texture.image as unknown;
  // A picture seen from very near (a robot's armour) is already as small as it can well be.
  if (!isPicture(image) || texture.userData.keepSize && most >= 256) return;
  const props = renderer.properties.get(texture) as { __version?: number };
  if (props.__version === texture.version && texture.version > 0) return;
  const width = (image as HTMLImageElement).naturalWidth || image.width, height = (image as HTMLImageElement).naturalHeight || image.height;
  const side = Math.max(width, height);
  if (!side || side <= most) return;
  const scale = side >= 1024 ? large : most / side;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d');
  if (!context) return;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  // Another glTF sampler can still refer to the original bitmap.
  shrunk.add(canvas);
  texture.image = canvas;
  texture.needsUpdate = true;
}

/** Keep Source identity: WebGLTextures uses it to find and delete the GPU allocation on dispose.
 * A clone sharing a source can be absent until its realm opens. Keep shared pictures in that case.
 */
export function releasePictures(root: T.Object3D, renderer: T.WebGLRenderer) {
  for (const texture of texturesOf(root, new Set())) {
    const source = texture.source;
    if (!source.dataReady || source.version !== texture.version) continue;
    const image = texture.image as unknown;
    const own = image instanceof HTMLCanvasElement && shrunk.has(image);
    if (!own && !isPicture(image)) continue;
    const props = renderer.properties.get(texture) as { __version?: number };
    if (!(texture.version > 0 && props.__version === texture.version)) continue;
    const picture = image as Picture;
    const width = (picture as HTMLImageElement).naturalWidth || picture.width, height = (picture as HTMLImageElement).naturalHeight || picture.height;
    source.dataReady = false;
    source.data = { width, height };
    if (own) { image.width = 0; image.height = 0; }
  }
}
