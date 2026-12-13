// node pack.mjs <blender out dir> [name ...]: weld and quantise each world into one GLB for the game.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const from = path.resolve(process.argv[2]), to = path.resolve(import.meta.dirname, '../../../../pet-app/src/coast3d/realms/models');
const names = process.argv.slice(3).length ? process.argv.slice(3) : ['olympus', 'olympus-far', 'sky-balloon', 'undersea', 'deeds'];
await mkdir(to, { recursive: true });
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
for (const name of names) {
  const doc = JSON.parse(await readFile(path.join(from, name + '.json'), 'utf8')), raw = await readFile(path.join(from, name + '.bin'));
  const data = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
  const views = [], accessors = [], chunks = []; let offset = 0;
  const view = (typed, stride, target) => {
    const bytes = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength), size = Math.ceil(bytes.length / 4) * 4;
    views.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, ...(stride ? { byteStride: stride } : {}), ...(target ? { target } : {}) });
    chunks.push(bytes, Buffer.alloc(size - bytes.length)); offset += size; return views.length - 1;
  };
  const accessor = (bufferView, componentType, type, count, extra = {}) => accessors.push({ bufferView, componentType, type, count, ...extra }) - 1;
  const meshes = [], nodes = [], roots = []; let vertices = 0, triangles = 0;
  const read = (entry, flat) => {
    let at = entry.at; const n = entry.verts, take = (T, count) => { const a = new T(data, at, count); at += count * 4; return a; };
    const pos = take(Float32Array, n * 3), nrm = take(Float32Array, n * 3), col = take(Float32Array, n * 4), tri = take(Uint32Array, entry.tris * 3), uv = entry.uv ? take(Float32Array, n * 2) : undefined;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[i * 3 + k]); hi[k] = Math.max(hi[k], pos[i * 3 + k]); }
    // One scale for all axes, so normals stay right. Instanced props keep real metres: their sway reads the height.
    const span = Math.max(...hi.map((h, k) => h - lo[k]), 1e-3), q = flat ? 1 : 65535 / span;
    const seen = new Map(), remap = new Uint32Array(n), keep = [];
    for (let i = 0; i < n; i++) {
      const row = [0, 1, 2].map(k => flat ? Math.round(pos[i * 3 + k] * 2000) / 2000 : Math.round((pos[i * 3 + k] - lo[k]) * q));
      for (let k = 0; k < 3; k++) row.push(Math.round(clamp(nrm[i * 3 + k], -1, 1) * 127));
      // Square-root coding keeps dark colours smooth in eight bits; the game's material squares it back.
      for (let k = 0; k < 4; k++) row.push(Math.round((k < 3 ? Math.sqrt(clamp(col[i * 4 + k], 0, 1)) : clamp(col[i * 4 + 3], 0, 1)) * 255));
      // Metres of texture in steps of 4 mm; the game's textures scale them back.
      if (uv) for (let k = 0; k < 2; k++) row.push(clamp(Math.round(uv[i * 2 + k] * 256), -32768, 32767));
      const key = row.map((v, k) => k > 9 ? Math.round(v / 3) : k > 5 ? Math.round(v / 5) : k > 2 ? Math.round(v / 6) : flat ? v : Math.round(v / (q * .004))).join();
      let id = seen.get(key); if (id === undefined) { id = keep.length; seen.set(key, id); keep.push(row); } remap[i] = id;
    }
    const index = []; for (let i = 0; i < tri.length; i += 3) { const t = [remap[tri[i]], remap[tri[i + 1]], remap[tri[i + 2]]]; if (new Set(t).size === 3) index.push(...t); }
    const c = keep.length, P = flat ? new Float32Array(c * 3) : new Uint16Array(c * 4), N = new Int8Array(c * 4), C = new Uint8Array(c * 4), U = uv && new Int16Array(c * 2);
    keep.forEach((r, i) => { P.set(r.slice(0, 3), i * (flat ? 3 : 4)); N.set(r.slice(3, 6), i * 4); C.set(r.slice(6, 10), i * 4); U?.set(r.slice(10, 12), i * 2); });
    const mn = [0, 1, 2].map(k => keep.reduce((m, r) => Math.min(m, Math.fround(r[k])), Infinity)), mx = [0, 1, 2].map(k => keep.reduce((m, r) => Math.max(m, Math.fround(r[k])), -Infinity));
    const I = c < 65536 ? new Uint16Array(index) : new Uint32Array(index);
    const primitive = { attributes: { POSITION: accessor(view(P, flat ? 12 : 8, 34962), flat ? 5126 : 5123, 'VEC3', c, { min: mn, max: mx }),
      NORMAL: accessor(view(N, 4, 34962), 5120, 'VEC3', c, { normalized: true }), COLOR_0: accessor(view(C, 4, 34962), 5121, 'VEC4', c, { normalized: true }), ...(U ? { TEXCOORD_0: accessor(view(U, 4, 34962), 5122, 'VEC2', c) } : {}) },
      indices: accessor(view(I, 0, 34963), c < 65536 ? 5123 : 5125, 'SCALAR', index.length), material: 0 };
    vertices += c; triangles += index.length / 3;
    return { mesh: meshes.push({ name: entry.name, primitives: [primitive] }) - 1, lo, scale: 1 / q };
  };
  for (const entry of doc.meshes) {
    const { mesh, lo, scale } = read(entry, false);
    const child = nodes.push({ mesh, name: entry.name + '-mesh', translation: lo, scale: [scale, scale, scale] }) - 1;
    roots.push(nodes.push({ name: entry.name, translation: entry.pivot, children: [child], ...(entry.walk ? { extras: { walk: entry.walk } } : {}) }) - 1);
  }
  for (const entry of doc.protos) {
    if (!entry.instances.length) continue;
    const { mesh } = read(entry, true), count = entry.instances.length;
    const move = new Float32Array(count * 3), turn = new Float32Array(count * 4), size = new Float32Array(count * 3), tint = new Float32Array(count * 3);
    entry.instances.forEach(([x, y, z, yaw, s, sy, r, g, b], i) => { move.set([x, y, z], i * 3); turn.set([0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], i * 4); size.set([s, sy, s], i * 3); tint.set([r, g, b], i * 3); });
    const f = (a, type) => accessor(view(a), 5126, type, count);
    roots.push(nodes.push({ name: entry.name, mesh, extensions: { EXT_mesh_gpu_instancing: { attributes: { TRANSLATION: f(move, 'VEC3'), ROTATION: f(turn, 'VEC4'), SCALE: f(size, 'VEC3'), _COLOR_0: f(tint, 'VEC3') } } } }) - 1);
  }
  const instanced = doc.protos.some(p => p.instances.length);
  const out = { asset: { version: '2.0', generator: 'Moonbay realm pack' }, extensionsUsed: ['KHR_mesh_quantization', ...(instanced ? ['EXT_mesh_gpu_instancing'] : [])], extensionsRequired: ['KHR_mesh_quantization'],
    scene: 0, scenes: [{ nodes: roots, extras: { boxes: doc.boxes, ...doc.extras } }], nodes, meshes, materials: [{ name: 'Realm' }], accessors, bufferViews: views, buffers: [{ byteLength: offset }] };
  let json = Buffer.from(JSON.stringify(out)); json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
  const head = Buffer.alloc(20), bh = Buffer.alloc(8); head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + offset, 8); head.writeUInt32LE(json.length, 12); head.writeUInt32LE(0x4e4f534a, 16); bh.writeUInt32LE(offset, 0); bh.writeUInt32LE(0x004e4942, 4);
  const file = Buffer.concat([head, json, bh, ...chunks]); await writeFile(path.join(to, name + '.glb'), file);
  console.log(name, (file.length / 1024 | 0) + ' KB', vertices + ' vertices', triangles + ' stored triangles');
}
