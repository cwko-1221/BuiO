// node pack.mjs <blender out dir>: weld and quantise the exported meshes, publish them with the shared atlas.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const from = path.resolve(process.argv[2]), root = path.resolve(import.meta.dirname, '../../../../pet-app/src/coast3d');
const names = process.argv.slice(3).length ? process.argv.slice(3) : ['harbour-house-a', 'harbour-house-b', 'harbour-house-c', 'lighthouse', 'harbour-hall', 'windmill', 'windmill-sails', 'harbour-gate', 'ship-wheel', 'wish-lantern'];
const TYPES = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array, 5121: Uint8Array }, WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
for (const name of names) {
  const b = await readFile(path.join(from, name + '.glb')), n = b.readUInt32LE(12), doc = JSON.parse(b.toString('utf8', 20, 20 + n)), bin = b.subarray(28 + n);
  const read = i => { const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), w = WIDTH[a.type], T = TYPES[a.componentType]; return { w, a, data: new T(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + a.count * w * T.BYTES_PER_ELEMENT)) }; };
  const prim = doc.meshes[0].primitives[0], at = prim.attributes, pos = read(at.POSITION), nrm = read(at.NORMAL), uv = read(at.TEXCOORD_0), col = read(at.COLOR_0), idx = read(prim.indices).data;
  const scale = { 5126: 1, 5123: 65535, 5121: 255 }[col.a.componentType];
  const seen = new Map(), remap = new Uint32Array(pos.a.count), keep = [];
  const P = i => [0, 1, 2].map(k => pos.data[i * 3 + k]), q = (v, m) => Math.round(Math.max(-1, Math.min(1, v)) * m);
  for (let i = 0; i < pos.a.count; i++) {
    const row = [...P(i).map(v => Math.round(v * 2000) / 2000), ...[0, 1, 2].map(k => q(nrm.data[i * 3 + k], 127)), ...[0, 1].map(k => q(uv.data[i * 2 + k], 65535)), ...[0, 1, 2].map(k => q(col.data[i * col.w + k] / scale, 65535))];
    // Shading differs by a hair between neighbouring cuts; weld what the eye cannot separate.
    const key = row.map((v, k) => k > 7 ? Math.round(v / 600) : v).join();
    let to = seen.get(key); if (to === undefined) { to = keep.length; seen.set(key, to); keep.push(row); } remap[i] = to;
  }
  const tri = []; for (let i = 0; i < idx.length; i += 3) { const t = [0, 1, 2].map(k => remap[idx[i + k]]); if (new Set(t).size === 3) tri.push(...t); }
  const count = keep.length, index = count < 65536 ? new Uint16Array(tri) : new Uint32Array(tri);
  const f = new Float32Array(count * 3), nn = new Int8Array(count * 4), uu = new Uint16Array(count * 2), cc = new Uint16Array(count * 4);
  keep.forEach((r, i) => { f.set(r.slice(0, 3), i * 3); nn.set(r.slice(3, 6), i * 4); uu.set(r.slice(6, 8), i * 2); cc.set([...r.slice(8, 11), 65535], i * 4); });
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; keep.forEach(r => { for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], Math.fround(r[k])); hi[k] = Math.max(hi[k], Math.fround(r[k])); } });
  const parts = [[f, 12, 34962], [nn, 4, 34962], [uu, 4, 34962], [cc, 8, 34962], [index, 0, 34963]], views = [], chunks = []; let offset = 0;
  for (const [d, stride, target] of parts) { const raw = Buffer.from(d.buffer), size = Math.ceil(raw.length / 4) * 4; views.push({ buffer: 0, byteOffset: offset, byteLength: raw.length, ...(stride ? { byteStride: stride } : {}), target }); chunks.push(raw, Buffer.alloc(size - raw.length)); offset += size; }
  const acc = (bufferView, componentType, type, count, extra = {}) => ({ bufferView, componentType, type, count, ...extra });
  const out = { asset: { version: '2.0', generator: 'Moonbay harbour pack' }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name }],
    meshes: [{ name, primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2, COLOR_0: 3 }, indices: 4, material: 0 }] }], materials: [{ name: 'HarbourAtlas' }],
    accessors: [acc(0, 5126, 'VEC3', count, { min: lo, max: hi }), acc(1, 5120, 'VEC3', count, { normalized: true }), acc(2, 5123, 'VEC2', count, { normalized: true }), acc(3, 5123, 'VEC4', count, { normalized: true }), acc(4, count < 65536 ? 5123 : 5125, 'SCALAR', index.length)], bufferViews: views, buffers: [{ byteLength: offset }] };
  let json = Buffer.from(JSON.stringify(out)); json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
  const head = Buffer.alloc(20), bh = Buffer.alloc(8); head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + offset, 8); head.writeUInt32LE(json.length, 12); head.writeUInt32LE(0x4e4f534a, 16); bh.writeUInt32LE(offset, 0); bh.writeUInt32LE(0x004e4942, 4);
  const file = Buffer.concat([head, json, bh, ...chunks]); await writeFile(path.join(root, 'models', name + '.glb'), file);
  console.log(name, (b.length / 1024 | 0) + ' KB ->', (file.length / 1024 | 0) + ' KB', 'tris', index.length / 3, 'verts', count, 'size', [0, 2, 1].map(k => (hi[k] - lo[k]).toFixed(2)).join());
}
await mkdir(path.join(root, 'harbour'), { recursive: true });
for (const [name, quality] of [['harbour-color', 86], ['harbour-orm', 90], ['harbour-emissive', 88]]) {
  const info = await sharp(path.join(from, 'atlas', name + '.png')).removeAlpha().webp({ quality, smartSubsample: true }).toFile(path.join(root, 'harbour', name + '.webp')); console.log(name, info.width + 'x' + info.height, (info.size / 1024 | 0) + ' KB');
}
