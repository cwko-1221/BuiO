import * as T from 'three';

/** What one frame may add to its own work: triangles and draws sent to the shadow map. */
export interface ShadowBudget { triangles: number; draws: number }
export const SHADOW_BUDGET = {
  compact: { triangles: 45000, draws: 12 },
  desktop: { triangles: 220000, draws: 40 },
} as const;
/** However much there is to draw, the new map is ready within this many frames. */
const MOST_FRAMES = 10;

/** `source`: the batch a copy was made from. */
type Job = { object: T.Object3D; source?: T.Object3D; kind: number; triangles: number };
const NONE: T.Object3D[] = [];

/**
 * The sun's next shadow map, drawn over several frames out of sight.
 *
 * Three.js draws a shadow map whole, in one frame. While the pet runs or flies a new one is due every few metres, and
 * that one frame then held two to three times the work of its neighbours: 660,000 triangles more on a phone in flight,
 * 2.7 million on a computer. Here everything that casts a shadow is noted down in one frame, drawn a share at a time
 * into the map that is not on show, and only then does it take the other's place (shadow-fade.ts fades between them).
 *
 * What cannot reach the circle in which shadows show (genshin-npr.ts) is left out: whole things, and single trees and
 * columns out of their batches. Batches are copied when noted down, since a tree may change its level of detail before
 * its batch's turn comes, and would then be drawn twice or not at all.
 */
export class ShadowPass {
  readonly light = new T.DirectionalLight();
  private readonly holder = new T.Object3D();
  private readonly everything = new T.Camera();
  private readonly copies = new WeakMap<T.InstancedMesh, T.InstancedMesh>();
  private readonly made = new Set<T.InstancedMesh>();
  private readonly draw: T.WebGLShadowMap['render'];
  private jobs: Job[] = [];
  private next = 0;
  private share = 0;
  private armed = false;
  private lent: T.WebGLRenderTarget | null = null;
  private readonly matrix = new T.Matrix4();
  private readonly centre = new T.Vector3();
  /** Frames the last map took, and what it held. */
  readonly stats = { frames: 0, draws: 0, triangles: 0 };

  constructor(private readonly renderer: T.WebGLRenderer, private readonly scene: T.Scene, sun: T.DirectionalLight, private readonly budget: ShadowBudget) {
    const shadow = this.light.shadow, from = sun.shadow;
    shadow.mapSize.copy(from.mapSize); shadow.bias = from.bias; shadow.normalBias = from.normalBias; shadow.radius = from.radius;
    const { left, right, top, bottom, near, far } = from.camera;
    Object.assign(shadow.camera, { left, right, top, bottom, near, far });
    shadow.camera.updateProjectionMatrix();
    this.everything.layers.enableAll();
    this.holder.matrixWorldAutoUpdate = false;
    // Within the town's own drawing, where three.js has its lights and programs at hand.
    const map = renderer.shadowMap;
    this.draw = map.render;
    map.render = (...args: Parameters<T.WebGLShadowMap['render']>) => {
      this.draw.apply(map, args);
      if (!this.armed || args[1] !== scene) return;
      this.armed = false;
      this.step();
    };
  }

  get busy() { return this.jobs.length > 0; }
  get done() { return this.busy && this.next >= this.jobs.length; }
  /** Let the next picture carry one share of the work. */
  arm() { this.armed = this.busy && !this.done; }
  disarm() { this.armed = false; }
  /** Leave off. The map lent goes back untouched: after a sudden move it may already be the one on show. */
  cancel() {
    this.jobs = []; this.next = 0; this.armed = false;
    const { shadow } = this.light;
    if (shadow.map !== this.lent) shadow.map?.dispose();
    shadow.map = this.lent = null;
  }

  /**
   * Note down what stands in the way of the sun. The light must already be in place; `radius`: how far from the middle
   * of the map a shadow can show, in metres; `target`: the map to draw into (null: a new one).
   */
  begin(target: T.WebGLRenderTarget | null, layers: T.Layers, radius: number) {
    const shadow = this.light.shadow, sight = shadow.camera;
    this.cancel();
    shadow.map = this.lent = target;
    this.light.updateMatrixWorld(); this.light.target.updateMatrixWorld();
    shadow.updateMatrices(this.light);
    const view = sight.matrixWorldInverse, { near, far } = sight, half = sight.right;
    const within = (x: number, y: number, z: number, r: number) =>
      z - r <= -near && z + r >= -far && x * x + y * y <= (radius + r) ** 2 && Math.abs(x) <= half + r && Math.abs(y) <= half + r;
    const visit = (object: T.Object3D) => {
      if (!object.visible) return;
      const mesh = object as T.Mesh;
      if (mesh.isMesh && mesh.castShadow && mesh.layers.test(layers)) this.note(mesh, view, within);
      for (const child of object.children) visit(child);
    };
    visit(this.scene);
    // Alike together: three.js looks the depth shader up anew whenever a batch follows a single thing.
    this.jobs.sort((a, b) => a.kind - b.kind);
    const { triangles, draws } = this.budget;
    let total = 0, work = 0;
    for (const job of this.jobs) { total += job.triangles; work += Math.max(job.triangles / triangles, 1 / draws); }
    this.share = Math.max(1, work / MOST_FRAMES);
    Object.assign(this.stats, { frames: 0, draws: this.jobs.length, triangles: total });
    // Nothing at all still needs an empty map.
    if (!this.jobs.length) this.jobs.push({ object: this.holder, kind: 0, triangles: 0 });
  }

  private note(mesh: T.Mesh, view: T.Matrix4, within: (x: number, y: number, z: number, r: number) => boolean) {
    const shape = mesh.geometry, corners = shape.index?.count ?? shape.attributes.position?.count ?? 0;
    const each = Math.min(corners, shape.drawRange.count) / 3;
    if (!each) return;
    if (!shape.boundingSphere) shape.computeBoundingSphere();
    const ball = shape.boundingSphere!, at = this.centre;
    if (!(mesh instanceof T.InstancedMesh)) {
      if (mesh.frustumCulled) {
        const skinned = mesh as T.SkinnedMesh;
        if (skinned.isSkinnedMesh && !skinned.boundingSphere) skinned.computeBoundingSphere();
        const own = skinned.isSkinnedMesh ? skinned.boundingSphere! : ball;
        at.copy(own.center).applyMatrix4(mesh.matrixWorld);
        const r = own.radius * mesh.matrixWorld.getMaxScaleOnAxis();
        at.applyMatrix4(view);
        if (!within(at.x, at.y, at.z, r)) return;
      }
      this.jobs.push({ object: mesh, kind: (mesh as T.SkinnedMesh).isSkinnedMesh ? 3 : 0, triangles: each });
      return;
    }
    if (!mesh.count) return;
    // Straight from the batch's own numbers: a town's worth is some thousands of trees, pots and posts.
    const world = this.matrix.multiplyMatrices(view, mesh.matrixWorld).elements, scale = mesh.matrixWorld.getMaxScaleOnAxis();
    const data = mesh.instanceMatrix.array, { x: cx, y: cy, z: cz } = ball.center;
    const keep: number[] = [];
    for (let i = 0; i < mesh.count; i++) {
      const o = i * 16;
      const sx = data[o] ** 2 + data[o + 1] ** 2 + data[o + 2] ** 2, sy = data[o + 4] ** 2 + data[o + 5] ** 2 + data[o + 6] ** 2, sz = data[o + 8] ** 2 + data[o + 9] ** 2 + data[o + 10] ** 2;
      const size = Math.sqrt(Math.max(sx, sy, sz));
      if (!size) continue;
      const x = data[o] * cx + data[o + 4] * cy + data[o + 8] * cz + data[o + 12];
      const y = data[o + 1] * cx + data[o + 5] * cy + data[o + 9] * cz + data[o + 13];
      const z = data[o + 2] * cx + data[o + 6] * cy + data[o + 10] * cz + data[o + 14];
      if (!mesh.frustumCulled || within(
        world[0] * x + world[4] * y + world[8] * z + world[12],
        world[1] * x + world[5] * y + world[9] * z + world[13],
        world[2] * x + world[6] * y + world[10] * z + world[14], ball.radius * size * scale)) keep.push(i);
    }
    if (!keep.length) return;
    const kind = mesh.instanceColor ? 2 : 1, triangles = each * keep.length;
    // A whole batch that never changes needs no copy.
    if (keep.length === mesh.count && mesh.instanceMatrix.usage === T.StaticDrawUsage) {
      this.jobs.push({ object: mesh, kind, triangles });
      return;
    }
    const copy = this.copyOf(mesh), to = copy.instanceMatrix;
    keep.forEach((from, k) => {
      const o = from * 16;
      for (let n = 0; n < 16; n++) to.array[k * 16 + n] = data[o + n];
    });
    copy.count = keep.length;
    to.clearUpdateRanges(); to.addUpdateRange(0, keep.length * 16); to.needsUpdate = true;
    this.jobs.push({ object: copy, source: mesh, kind, triangles });
  }

  private copyOf(source: T.InstancedMesh) {
    let copy = this.copies.get(source);
    if (copy && copy.instanceMatrix.count < source.instanceMatrix.count) { copy.dispose(); this.made.delete(copy); copy = undefined; }
    if (!copy) {
      const made = copy = new T.InstancedMesh(source.geometry, source.material, source.instanceMatrix.count);
      made.instanceMatrix.setUsage(T.DynamicDrawUsage);
      made.frustumCulled = false; made.matrixAutoUpdate = false; made.matrixWorldAutoUpdate = false; made.castShadow = true;
      this.copies.set(source, made); this.made.add(made);
      source.addEventListener('dispose', () => { made.dispose(); this.made.delete(made); if (this.copies.get(source) === made) this.copies.delete(source); });
    }
    copy.geometry = source.geometry; copy.material = source.material; copy.customDepthMaterial = source.customDepthMaterial;
    copy.matrixWorld.copy(source.matrixWorld);
    // Never read by a depth shader, but its presence is part of the shader's name: without it one would be built in play.
    copy.instanceColor = source.instanceColor;
    return copy;
  }

  /** One share, into the map that is not on show. */
  private step() {
    if (!this.busy || this.done) return;
    const { renderer, holder, budget } = this, map = renderer.shadowMap, first = this.next === 0;
    const { triangles, draws } = budget;
    const seen: [T.Object3D, boolean, T.Object3D[]][] = [], batch: T.Object3D[] = [];
    let spent = 0;
    while (this.next < this.jobs.length && (!spent || spent < this.share)) {
      const { object, source, triangles: size } = this.jobs[this.next++];
      spent += Math.max(size / triangles, 1 / draws);
      if (object === holder) continue;
      // Taken away since (a snowman melted, a ride gone home).
      let top = source ?? object; while (top.parent) top = top.parent;
      if (top !== this.scene) continue;
      if (!source) {
        // Hidden from this camera is not hidden from the sun; its children have places of their own on the list.
        seen.push([object, object.visible, object.children]);
        object.visible = true; object.children = NONE;
      }
      batch.push(object);
    }
    this.stats.frames++;
    holder.children = batch;
    const clear = renderer.clear;
    if (!first) renderer.clear = () => {};
    this.light.shadow.needsUpdate = true; map.needsUpdate = true;
    try { this.draw.call(map, [this.light], holder as T.Scene, this.everything); }
    finally {
      map.needsUpdate = false;
      if (!first) renderer.clear = clear;
      holder.children = NONE;
      for (const [object, visible, children] of seen) { object.visible = visible; object.children = children; }
    }
  }

  dispose() {
    this.cancel();
    this.renderer.shadowMap.render = this.draw;
    for (const copy of this.made) copy.dispose();
    this.made.clear();
  }
}
