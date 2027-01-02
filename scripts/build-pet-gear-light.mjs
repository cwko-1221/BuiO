// Light copies of the accessories, for classmates' pets: a whole class can be dressed without drawing ten thousand
// triangles for every hat. Run after changing a model in pet-app/src/coast/wearables: node scripts/build-pet-gear-light.mjs
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(import.meta.dirname, '..'), source = path.join(root, 'pet-app/src/coast/wearables'), target = path.join(source, 'light'), TRIANGLES = 1400;
const { MeshoptSimplifier } = await import(pathToFileURL(createRequire(path.join(root, 'pet-app/package.json')).resolve('meshoptimizer')));
await MeshoptSimplifier.ready; MeshoptSimplifier.useExperimentalFeatures = true; await mkdir(target, { recursive: true });
const KIND = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3 };

for (const name of (await readdir(source)).filter(name => name.endsWith('.glb'))) {
  const file = await readFile(path.join(source, name)), size = file.readUInt32LE(12), doc = JSON.parse(file.toString('utf8', 20, 20 + size)), body = file.subarray(28 + size);
  const view = i => { const v = doc.bufferViews[i]; return body.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); };
  const read = i => {
    const a = doc.accessors[i], Kind = KIND[a.componentType], wide = WIDE[a.type], stride = doc.bufferViews[a.bufferView].byteStride ?? wide * Kind.BYTES_PER_ELEMENT, bytes = view(a.bufferView), out = new Kind(a.count * wide);
    for (let n = 0; n < a.count; n++) new Uint8Array(out.buffer, n * wide * Kind.BYTES_PER_ELEMENT, wide * Kind.BYTES_PER_ELEMENT).set(bytes.subarray((a.byteOffset ?? 0) + n * stride, (a.byteOffset ?? 0) + n * stride + wide * Kind.BYTES_PER_ELEMENT));
    return out;
  };
  const [part, extra] = doc.meshes.flatMap(mesh => mesh.primitives); if (extra) throw Error(name + ' has more than one part');
  const placed = doc.nodes.filter(node => node.matrix || node.rotation || node.scale || node.translation); if (doc.accessors[part.attributes.POSITION].componentType !== 5126 || part.attributes.TEXCOORD_0 === undefined) throw Error(name + ' is packed');
  const at = read(part.attributes.POSITION), uv = read(part.attributes.TEXCOORD_0), full = Uint32Array.from(read(part.indices));
  // Points that differ in nothing but their shading normal are one point.
  const same = new Map(), first = Uint32Array.from({ length: at.length / 3 }, (_, i) => { const key = [at[i * 3], at[i * 3 + 1], at[i * 3 + 2], uv[i * 2], uv[i * 2 + 1]].join(); if (!same.has(key)) same.set(key, i); return same.get(key); });
  const [index, error] = MeshoptSimplifier.simplifyWithAttributes(full.map(i => first[i]), at, 3, uv, 2, [.6, .6], null, TRIANGLES * 3, .06);
  const used = new Map(); for (const i of index) if (!used.has(i)) used.set(i, used.size);
  const order = [...used.keys()], take = (from, wide) => Float32Array.from(order.flatMap(i => [...from.subarray(i * wide, i * wide + wide)]));
  const point = take(at, 3), texture = take(uv, 2), faces = Uint16Array.from(index, i => used.get(i));
  // Smooth shading, shared across the seams of the picture.
  const sum = new Map(), key = i => [point[i * 3], point[i * 3 + 1], point[i * 3 + 2]].join();
  for (let f = 0; f < faces.length; f += 3) {
    const [a, b, c] = [0, 1, 2].map(k => point.subarray(faces[f + k] * 3, faces[f + k] * 3 + 3)), u = [0, 1, 2].map(k => b[k] - a[k]), v = [0, 1, 2].map(k => c[k] - a[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (let k = 0; k < 3; k++) { const s = sum.get(key(faces[f + k])) ?? [0, 0, 0]; n.forEach((x, j) => { s[j] += x; }); sum.set(key(faces[f + k]), s); }
  }
  const normal = Float32Array.from(order.flatMap((_, i) => { const n = sum.get(key(i)) ?? [0, 1, 0], long = Math.hypot(...n) || 1; return n.map(x => x / long); }));
  const material = doc.materials[part.material], image = doc.images[doc.textures[material.pbrMetallicRoughness.baseColorTexture.index].source ?? doc.textures[material.pbrMetallicRoughness.baseColorTexture.index].extensions.EXT_texture_webp.source];
  const picture = await sharp(view(image.bufferView)).resize(256, 256, { fit: 'inside' }).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
  const chunks = [point, normal, texture, faces, picture].map(data => Buffer.from(data.buffer, data.byteOffset, data.byteLength)), views = []; let offset = 0;
  for (const bytes of chunks) { views.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length }); offset += Math.ceil(bytes.length / 4) * 4; }
  const bounds = pick => [0, 1, 2].map(k => pick(...order.map((_, i) => point[i * 3 + k])));
  const out = { asset: { version: '2.0', generator: 'build-pet-gear-light' }, scene: 0, scenes: doc.scenes, nodes: doc.nodes, meshes: doc.meshes.map(mesh => ({ name: mesh.name, primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 }] })),
    materials: [{ doubleSided: true, pbrMetallicRoughness: { baseColorTexture: { index: 0 }, baseColorFactor: material.pbrMetallicRoughness.baseColorFactor, metallicFactor: 0, roughnessFactor: .8 } }], textures: [{ source: 0 }], images: [{ bufferView: 4, mimeType: 'image/jpeg' }],
    accessors: [{ bufferView: 0, componentType: 5126, count: order.length, type: 'VEC3', min: bounds(Math.min), max: bounds(Math.max) }, { bufferView: 1, componentType: 5126, count: order.length, type: 'VEC3' }, { bufferView: 2, componentType: 5126, count: order.length, type: 'VEC2' }, { bufferView: 3, componentType: 5123, count: faces.length, type: 'SCALAR' }], bufferViews: views, buffers: [{ byteLength: offset }] };
  const json = Buffer.from(JSON.stringify(out)), head = Buffer.alloc(Math.ceil(json.length / 4) * 4, 0x20); json.copy(head);
  const data = Buffer.alloc(offset); chunks.forEach((bytes, i) => bytes.copy(data, views[i].byteOffset));
  const lead = (length, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(length); b.writeUInt32LE(type, 4); return b; }, top = Buffer.alloc(12); top.write('glTF'); top.writeUInt32LE(2, 4); top.writeUInt32LE(28 + head.length + data.length, 8);
  await writeFile(path.join(target, name), Buffer.concat([top, lead(head.length, 0x4e4f534a), head, lead(data.length, 0x004e4942), data]));
  console.log(name, full.length / 3, '->', faces.length / 3, 'triangles, off by', error.toFixed(3), placed.length ? '(placed)' : '', Math.round((28 + head.length + data.length) / 1024), 'KB');
}
