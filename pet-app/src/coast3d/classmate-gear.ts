import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dressGear, type GearRest } from '../coast/gear';
import { gearFits } from '../coast/wardrobe';
import { disposeGroup } from '../coast/scenery';
import type { ModelFetch } from './model-fetch';

// Light copies made by scripts/build-pet-gear-light.mjs.
const files = import.meta.glob('../coast/wearables/light/*.glb', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

type Piece = { meshes: [T.BufferGeometry, T.Material][]; bone?: string; orbit?: { x: number; y: number; z: number; radius: number } };
const pieceId = (item: string) => item.replace(/^gear-/, '');

/** What classmates' pets wear. Each piece is fitted once for each kind of pet, then shared by every pet of that kind. */
export class ClassmateGear {
  private readonly models = new Map<string, Promise<T.Group>>();
  private readonly looks = new Map<string, T.MeshLambertMaterial>();
  /** A piece that could not be had is left out, rather than keeping its owner from being seen. */
  private readonly pieces = new Map<string, Piece | 'loading' | 'missing'>();
  private readonly trimmings = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  private closed = false;

  constructor(private readonly load: ModelFetch, private readonly onReady?: () => void, private readonly prepare?: (model: T.Object3D) => Promise<void>) {}

  /** Asks for an outfit; true once all of it can be shown. */
  ready(modelId: string, outfit: readonly string[]) {
    let ready = true;
    for (const item of outfit) {
      const id = pieceId(item), key = modelId + '/' + id, piece = this.pieces.get(key);
      if (piece === 'loading') ready = false;
      else if (!piece) {
        if (!files['../coast/wearables/light/' + id + '.glb'] || !gearFits(modelId)?.[id]) { this.pieces.set(key, 'missing'); continue; }
        ready = false;
        this.pieces.set(key, 'loading');
        void this.make(modelId, id).then(made => {
          if (this.closed) { for (const [geometry] of made.meshes) geometry.dispose(); return; }
          this.pieces.set(key, made);
        }, () => { if (!this.closed) this.pieces.set(key, 'missing'); }).finally(() => { if (!this.closed) this.onReady?.(); });
      }
    }
    return ready;
  }

  private model(id: string) {
    let model = this.models.get(id);
    if (!model) {
      const loader = new GLTFLoader();
      // Decode embedded images through Image; the app's image policy allows blob URLs.
      loader.register(parser => { parser.textureLoader = new T.TextureLoader(loader.manager); return { name: 'ClassmateGearImages' }; });
      model = this.load(loader, files['../coast/wearables/light/' + id + '.glb']).then(({ scene }) => {
        if (this.closed) disposeGroup(scene);
        return scene;
      });
      this.models.set(id, model);
    }
    return model;
  }

  private async make(modelId: string, id: string): Promise<Piece> {
    const fit = gearFits(modelId)![id], source = await this.model(id), model = source.clone(true);
    model.traverse(node => { if (node instanceof T.Mesh) node.geometry = node.geometry.clone(); });
    model.updateMatrixWorld(true);
    dressGear(model, fit, id);
    model.updateMatrixWorld(true);
    // The piece itself keeps its picture; its plain straps and bands are drawn together in one go.
    const meshes: Piece['meshes'] = [], plain: T.BufferGeometry[] = [], own = new T.Matrix4().copy(model.matrixWorld);
    if (fit.radius) own.setPosition(0, 0, 0);
    model.traverse(node => {
      if (!(node instanceof T.Mesh)) return;
      const look = node.material as T.MeshStandardMaterial, geometry = node.geometry as T.BufferGeometry;
      // Seen from the model's own place, so that an orbiting piece can be moved about its pet.
      geometry.applyMatrix4(new T.Matrix4().copy(model.matrixWorld).invert().multiply(node.matrixWorld).premultiply(own));
      if (look.map) {
        let shared = this.looks.get(id);
        if (!shared) this.looks.set(id, shared = new T.MeshLambertMaterial({ map: look.map, color: look.color, side: T.DoubleSide }));
        meshes.push([geometry, shared]);
        return;
      }
      const count = geometry.getAttribute('position').count, colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) look.color.toArray(colors, i * 3);
      geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
      for (const name of Object.keys(geometry.attributes)) if (!['position', 'normal', 'color'].includes(name)) geometry.deleteAttribute(name);
      plain.push(geometry); look.dispose();
    });
    if (plain.length) {
      const joined = mergeGeometries(plain); for (const geometry of plain) geometry.dispose();
      if (joined) meshes.push([joined, this.trimmings]);
    }
    const piece: Piece = { meshes, bone: fit.bone, ...(fit.radius ? { orbit: { x: fit.center[0], y: fit.center[2], z: -fit.center[1], radius: fit.radius } } : {}) };
    if (this.prepare) { const probe = new T.Group(); for (const [geometry, look] of meshes) probe.add(new T.Mesh(geometry, look)); await this.prepare(probe).catch(() => {}); }
    return piece;
  }

  /** Puts an outfit on one pet. Pieces ride on its bones, so they need no work of their own; only those that circle it move. */
  wear(modelId: string, outfit: readonly string[], model: T.Object3D, rest: GearRest, layer: number) {
    const orbits: { group: T.Group; at: NonNullable<Piece['orbit']> }[] = [];
    for (const item of outfit) {
      const piece = this.pieces.get(modelId + '/' + pieceId(item));
      if (!piece || typeof piece === 'string') continue;
      const group = new T.Group(); group.name = item;
      for (const [geometry, look] of piece.meshes) { const mesh = new T.Mesh(geometry, look); mesh.layers.set(layer); group.add(mesh); }
      if (piece.orbit) { orbits.push({ group, at: piece.orbit }); model.add(group); continue; }
      const bone = piece.bone && model.getObjectByName(piece.bone), inverse = piece.bone && rest.get(piece.bone);
      if (!bone || !inverse) continue;
      group.matrixAutoUpdate = false; group.matrix.copy(inverse); bone.add(group);
    }
    if (!orbits.length) return;
    let phase = Math.random() * Math.PI * 2; const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    return (dt: number) => { if (!still) phase += dt * 1.2; for (const { group, at } of orbits) group.position.set(at.x + Math.cos(phase) * at.radius, at.y, at.z + Math.sin(phase) * at.radius); };
  }

  /** Forgets what was fitted to a kind of pet that has gone. */
  drop(modelId: string) {
    for (const [key, piece] of this.pieces) if (key.startsWith(modelId + '/') && typeof piece !== 'string') { for (const [geometry] of piece.meshes) geometry.dispose(); this.pieces.delete(key); }
  }

  destroy() {
    this.closed = true;
    for (const modelId of new Set([...this.pieces.keys()].map(key => key.split('/')[0]))) this.drop(modelId);
    for (const model of this.models.values()) void model.then(disposeGroup, () => {});
    for (const look of this.looks.values()) look.dispose();
    this.trimmings.dispose();
  }
}
