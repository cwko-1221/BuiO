// Takes an accessory as it comes from the modelling tool (a 4096px picture, about 10 MB) and writes the model the pets wear.
// node scripts/import-pet-gear.mjs 13 "strawberry bow 3d model.glb" — then give it a place with scripts/fit-pet-gear.mjs,
// and run scripts/build-pet-gear-light.mjs for the copy that classmates wear.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const [id, from] = process.argv.slice(2); if (!/^\d\d$/.test(id ?? '') || !from) throw Error('Usage: import-pet-gear.mjs <two digits> <model.glb>');
const file = await readFile(from), size = file.readUInt32LE(12), doc = JSON.parse(file.toString('utf8', 20, 20 + size)), body = file.subarray(28 + size);
const [part, extra] = doc.meshes.flatMap(mesh => mesh.primitives); if (extra) throw Error('The model has more than one part');
if (doc.nodes.some(node => node.matrix || node.rotation || node.scale || node.translation)) throw Error('The model is moved or turned');
const view = i => { const v = doc.bufferViews[i]; if (v.byteStride) throw Error('The model is packed'); return body.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); };
const WIDTH = 1024, WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3 }, BYTES = { 5123: 2, 5125: 4, 5126: 4 };
const names = ['POSITION', 'NORMAL', 'TEXCOORD_0'], kept = [...names.map(name => part.attributes[name]), part.indices].map(i => {
  const a = doc.accessors[i], start = a.byteOffset ?? 0, { count, type, componentType, min, max } = a;
  if (a.normalized) throw Error('The model is packed');
  return { look: { count, type, componentType, min, max }, bytes: view(a.bufferView).subarray(start, start + count * WIDE[type] * BYTES[componentType]) };
});
const image = doc.images[doc.textures[doc.materials[part.material].pbrMetallicRoughness.baseColorTexture.index].source];
kept.push({ bytes: await sharp(await spread(view(image.bufferView)), { raw: { width: WIDTH, height: WIDTH, channels: 3 } }).jpeg({ quality: 86, mozjpeg: true }).toBuffer() });

/**
 * The picture is islands of colour on black, and the black would show as dark lines along every seam once it is made
 * smaller. Only what the model uses is kept, and its colour is carried out over the rest.
 */
async function spread(bytes) {
  const { data, info: { width: w, height: h, channels } } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
  if (w !== h || w % WIDTH || Math.log2(w) % 1) throw Error('The picture must be square, a power of two, and at least ' + WIDTH + ' pixels wide');
  const whole = bytes => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const uv = new Float32Array(whole(kept[2].bytes)), index = new (kept[3].look.componentType === 5125 ? Uint32Array : Uint16Array)(whole(kept[3].bytes)), used = new Uint8Array(w * h);
  for (let f = 0; f < index.length; f += 3) {
    const [[ax, ay], [bx, by], [cx, cy]] = [0, 1, 2].map(k => [uv[index[f + k] * 2] * w - .5, uv[index[f + k] * 2 + 1] * h - .5]), area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (!area) continue;
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); y <= Math.min(h - 1, Math.max(ay, by, cy)); y++) for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); x <= Math.min(w - 1, Math.max(ax, bx, cx)); x++) {
      const b = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / area, c = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / area;
      if (b >= 0 && c >= 0 && b + c <= 1) used[y * w + x] = 1;
    }
  }
  // Halved again and again, so that every gap meets a colour; then filled from the smallest back up.
  let level = { w, at: new Float32Array(w * h * 4) }; const levels = [];
  for (let i = 0; i < w * h; i++) if (used[i]) { for (let k = 0; k < 3; k++) level.at[i * 4 + k] = data[i * channels + k]; level.at[i * 4 + 3] = 1; }
  while (level.w > 1) {
    const half = { w: level.w / 2, at: new Float32Array(level.w * level.w) };
    for (let y = 0; y < level.w; y++) for (let x = 0; x < level.w; x++) for (let k = 0; k < 4; k++) half.at[((y >> 1) * half.w + (x >> 1)) * 4 + k] += level.at[(y * level.w + x) * 4 + k] / 4;
    if (half.w <= WIDTH) levels.push(half); level = half;
  }
  let below; for (const now of levels.reverse()) {
    for (let y = 0; y < now.w; y++) for (let x = 0; x < now.w; x++) { const i = (y * now.w + x) * 4, n = now.at[i + 3], from = below && ((y >> 1) * below.w + (x >> 1)) * 4; for (let k = 0; k < 3; k++) now.at[i + k] = n ? now.at[i + k] / n : below.at[from + k]; }
    below = now;
  }
  return Buffer.from(Uint8Array.from({ length: WIDTH * WIDTH * 3 }, (_, i) => Math.round(below.at[Math.floor(i / 3) * 4 + i % 3])));
}

const views = []; let offset = 0; for (const { bytes } of kept) { views.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length }); offset += Math.ceil(bytes.length / 4) * 4; }
// The same surface as every other accessory, so that no new shader is needed for it.
const out = { asset: { version: '2.0', generator: 'import-pet-gear' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'gear-' + id }],
  meshes: [{ name: 'gear-' + id, primitives: [{ attributes: Object.fromEntries(names.map((name, i) => [name, i])), indices: 3, material: 0 }] }],
  extensionsUsed: ['KHR_materials_specular'], materials: [{ name: 'gear-' + id, doubleSided: true, extensions: { KHR_materials_specular: { specularColorFactor: [2, 2, 2] } }, pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: .9 } }],
  textures: [{ source: 0, sampler: 0 }], samplers: [{ magFilter: 9729, minFilter: 9987 }], images: [{ bufferView: 4, mimeType: 'image/jpeg' }],
  accessors: kept.slice(0, 4).map(({ look }, bufferView) => ({ bufferView, ...look })), bufferViews: views, buffers: [{ byteLength: offset }] };
const json = Buffer.from(JSON.stringify(out)), head = Buffer.alloc(Math.ceil(json.length / 4) * 4, 0x20); json.copy(head);
const data = Buffer.alloc(offset); kept.forEach(({ bytes }, i) => bytes.copy(data, views[i].byteOffset));
const lead = (length, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(length); b.writeUInt32LE(type, 4); return b; }, top = Buffer.alloc(12); top.write('glTF'); top.writeUInt32LE(2, 4); top.writeUInt32LE(28 + head.length + data.length, 8);
const target = path.resolve(import.meta.dirname, '../pet-app/src/coast/wearables', id + '.glb');
await writeFile(target, Buffer.concat([top, lead(head.length, 0x4e4f534a), head, lead(data.length, 0x004e4942), data]));
console.log(id, kept[3].look.count / 3, 'triangles', Math.round((28 + head.length + data.length) / 1024), 'KB');
