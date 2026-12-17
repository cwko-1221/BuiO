import * as T from 'three';
import { keepShadowLift, shadowPrevFocus } from './genshin-npr';

/** How long a redrawn shadow map takes to replace the one before it. */
export const SHADOW_SWAP_SECONDS = .5;

/**
 * Shadows never change in one frame. The sun's shadow map is drawn anew only every few metres and when what stands in
 * it changes; each time, the map it replaces moves to a second sun that gives no light and is never drawn into, and
 * the shading (genshin-npr.ts) shows the old map giving way to the new over SHADOW_SWAP_SECONDS. The two maps swap
 * their render targets, so no third map is ever made.
 */
export class ShadowFade {
  readonly previous: T.DirectionalLight;
  private weight = 0;
  private last = 0;
  private readonly point = new T.Vector3();

  constructor(scene: T.Scene, private readonly sun: T.DirectionalLight) {
    const previous = this.previous = new T.DirectionalLight(0xffffff, 0);
    previous.name = 'previous-sun-shadow';
    previous.castShadow = true;
    // Lit by the same passes as the sun, so every pass builds the same shaders.
    previous.layers.mask = sun.layers.mask;
    const shadow = previous.shadow, from = sun.shadow;
    shadow.mapSize.copy(from.mapSize);
    shadow.bias = from.bias; shadow.normalBias = from.normalBias; shadow.radius = from.radius; shadow.intensity = from.intensity;
    // three.js never draws this one: its map is the sun's last.
    shadow.autoUpdate = false; shadow.needsUpdate = false;
    scene.add(previous);
  }

  /**
   * Before the sun's map is drawn anew, while its matrix is still the one it was drawn with. A second call before that
   * drawing keeps nothing: the map it would keep is the stale one, and the first call already kept the right one.
   */
  hold(renderer: T.WebGLRenderer) {
    const sun = this.sun.shadow, previous = this.previous.shadow;
    if (!sun.map || renderer.shadowMap.needsUpdate) return;
    const kept = sun.map;
    sun.map = previous.map;
    previous.map = kept;
    previous.matrix.copy(sun.matrix);
    keepShadowLift();
    this.weight = 1;
  }

  /** Every frame, with the pet's place: the old map gives way, and its fade circle follows the pet. */
  step(now: number, x: number, y: number, z: number) {
    const dt = this.last ? Math.min(.1, Math.max(0, (now - this.last) / 1000)) : 0;
    this.last = now;
    if (this.weight <= 0) { shadowPrevFocus[3] = 0; return; }
    this.weight = Math.max(0, this.weight - dt / SHADOW_SWAP_SECONDS);
    const p = this.point.set(x, y, z).applyMatrix4(this.previous.shadow.matrix);
    const w = this.weight;
    shadowPrevFocus.set([p.x, p.y, 1, w * w * (3 - 2 * w)]);
  }

  dispose() {
    this.previous.shadow.map?.dispose();
    this.previous.shadow.map = null;
    this.previous.removeFromParent();
    shadowPrevFocus.fill(0);
  }
}
