import * as THREE from 'three';
import { SURFACES, type Palette } from './materials';
import spec from './models/spec.json';

/** What the modeller measured or noted about a piece: see scripts/life-art/build.py. */
export type ModelSpec = {
  fp?: [number, number]; layer?: 'furniture' | 'wall' | 'rug'; cat?: string; lo: [number, number, number]; hi: [number, number, number];
  small?: number; surf?: number; surf_area?: [number, number, number, number]; seat?: [number, number, number, number][]; bed?: number[];
  light?: { y: number; c: string; p: number; z?: number }; switch?: number; clock?: number; turn?: number; spin?: number; rock?: number; open?: number;
  sound?: string; steam?: number[]; boil?: number; lava?: number; hatch?: number; swirl?: number; sparkle?: number; tall?: number; [key: string]: unknown;
};
export const SPEC = spec as unknown as Record<string, ModelSpec>;
/** Catalogue ids read `sunny-oak-furniture-7`; the model is `sunny-oak-7`. */
export const modelId = (itemId: string) => itemId.replace('-furniture-', '-');

type Sheet = { kind: string; geometry: THREE.BufferGeometry };
type Node = { name: string; pivot: [number, number, number]; sheets: Sheet[] };
export type Model = { id: string; nodes: Node[]; spec: ModelSpec };

const files = import.meta.glob<string>('./models/*.glb', { eager: true, query: '?url', import: 'default' });
export const hasModel = (id: string) => Boolean(files[`./models/${id}.glb`]);
const cache = new Map<string, Promise<Model>>();
/** Let a closing canvas forget the shapes; they stay in memory here and are sent again to the next one. */
export function forgetModels() { for (const made of cache.values()) void made.then(m => m.nodes.forEach(n => n.sheets.forEach(s => s.geometry.dispose())), () => {}); }

const ARRAYS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array } as const;
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 } as const;
/** Our own files hold plain quantised meshes, so reading them takes a page of code and no loader. */
function parse(id: string, buffer: ArrayBuffer): Model {
  const view = new DataView(buffer), size = view.getUint32(12, true), bin = 20 + size + 8;
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, size)));
  const read = (index: number) => {
    const a = doc.accessors[index], v = doc.bufferViews[a.bufferView], Kind = ARRAYS[a.componentType as keyof typeof ARRAYS];
    const stride = v.byteStride ? v.byteStride / Kind.BYTES_PER_ELEMENT : WIDTH[a.type as keyof typeof WIDTH];
    return { data: new Kind(buffer, bin + (v.byteOffset ?? 0), v.byteLength / Kind.BYTES_PER_ELEMENT), stride, count: a.count as number };
  };
  const nodes = doc.nodes.map((node: any): Node => {
    const groups = new Map<string, any[]>(), scale = node.scale[0], move = node.translation;
    for (const p of doc.meshes[node.mesh].primitives) {
      const name: string = doc.materials[p.material].name, kind = SURFACES[name] ? 'surface' : name === 'mirror' ? 'decal-mirror' : name;
      groups.set(kind, [...groups.get(kind) ?? [], { ...p, name }]);
    }
    const sheets = [...groups].map(([kind, parts]): Sheet => {
      let total = 0, corners = 0;
      const read4 = parts.map(p => { const at = read(p.attributes.POSITION), i = read(p.indices); total += at.count; corners += i.count; return { p, at, i, n: read(p.attributes.NORMAL), t: read(p.attributes.TEXCOORD_0), c: read(p.attributes.COLOR_0) }; });
      const position = new Float32Array(total * 3), normal = new Int8Array(total * 4), grain = new Float32Array(total * 2), color = new Uint8Array(total * 4), surf = new Uint8Array(total * 4);
      const index = total > 65535 ? new Uint32Array(corners) : new Uint16Array(corners);
      let v = 0, k = 0;
      for (const { p, at, i, n, t, c } of read4) {
        const s = SURFACES[p.name] ?? SURFACES.paint, picture = kind !== 'surface';
        for (let j = 0; j < i.count; j++) index[k++] = i.data[j] + v;
        for (let j = 0; j < at.count; j++, v++) {
          for (let q = 0; q < 3; q++) { position[v * 3 + q] = at.data[j * at.stride + q] / 32767 * scale + move[q]; normal[v * 4 + q] = n.data[j * n.stride + q]; }
          const tu = t.data[j * t.stride] / 512, tv = t.data[j * t.stride + 1] / 512;
          grain[v * 2] = picture ? tu : tu * s.scale[0]; grain[v * 2 + 1] = picture ? tv : tv * s.scale[1];
          color.set(c.data.subarray(j * 4, j * 4 + 4), v * 4);
          surf[v * 4] = s.layer * 8; surf[v * 4 + 1] = s.rough * 255; surf[v * 4 + 2] = s.metal * 255; surf[v * 4 + 3] = s.fuzz * 255;
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
      geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
      if (kind !== 'glass') geometry.setAttribute('color', new THREE.BufferAttribute(color, 4, true));
      if (kind === 'surface') { geometry.setAttribute('surf', new THREE.BufferAttribute(surf, 4, true)); geometry.setAttribute('grain', new THREE.BufferAttribute(grain, 2)); }
      else if (kind.startsWith('decal')) geometry.setAttribute('uv', new THREE.BufferAttribute(grain, 2));
      geometry.setIndex(new THREE.BufferAttribute(index, 1)); geometry.computeBoundingSphere(); geometry.computeBoundingBox();
      return { kind, geometry };
    });
    return { name: node.name, pivot: node.extras?.pivot ?? [0, 0, 0], sheets };
  });
  return { id, nodes, spec: SPEC[id] };
}

export function loadModel(id: string): Promise<Model> {
  let made = cache.get(id);
  if (!made) {
    const source = files[`./models/${id}.glb`];
    if (!source) return Promise.reject(Error('No model ' + id));
    cache.set(id, made = fetch(source).then(r => { if (!r.ok) throw Error(`Model ${id}: ${r.status}`); return r.arrayBuffer(); }).then(b => parse(id, b)));
    made.catch(() => cache.delete(id));
  }
  return made;
}

/** One placed copy. Moving parts are children named after the part, turning about their own pivot. */
export class Prop extends THREE.Group {
  readonly parts: Record<string, THREE.Group> = {};
  readonly glow: THREE.Mesh[] = []; readonly flames: THREE.Mesh[] = [];
  constructor(readonly model: Model, private palette: Palette) { super(); }
  setLit(on: boolean) { for (const mesh of this.glow) mesh.material = on ? this.palette.glowOn : this.palette.glowOff; for (const mesh of this.flames) mesh.visible = on; }
}
export async function makeProp(id: string, palette: Palette, sway = false) {
  const model = await loadModel(id), prop = new Prop(model, palette);
  for (const node of model.nodes) {
    const holder = node.name === 'main' ? prop : new THREE.Group();
    if (holder !== prop) { holder.position.fromArray(node.pivot); holder.name = node.name; prop.parts[node.name] = holder as THREE.Group; prop.add(holder); }
    for (const { kind, geometry } of node.sheets) {
      const mesh = new THREE.Mesh(geometry, kind.startsWith('decal-') ? await palette.decal(kind.slice(6)) : sway && kind === 'surface' ? palette.sway : palette.of(kind));
      mesh.castShadow = (kind === 'surface' || kind === 'glow' || kind.startsWith('decal')) && model.spec?.layer !== 'rug'; mesh.receiveShadow = kind === 'surface' || kind.startsWith('decal');
      if (kind === 'glass' || kind === 'jelly') mesh.renderOrder = 3; if (kind === 'flame') mesh.renderOrder = 4;
      if (kind === 'glow') prop.glow.push(mesh); if (kind === 'flame') prop.flames.push(mesh);
      holder.add(mesh);
    }
  }
  return prop;
}
/** A single merged geometry for things planted by the hundred. */
export async function solid(id: string) { const model = await loadModel(id); return model.nodes[0].sheets.find(s => s.kind === 'surface')!.geometry; }
