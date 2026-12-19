// node pack-rides.mjs <work dir>: the robots and cars for the game. Shapes are stored in small numbers; pictures become
// WebP at two sizes, and what shines of its own accord (eyes, lines of light, lamps) is told from its colour and kept as
// a picture of its own.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const from = path.resolve(process.argv[2]), to = path.resolve(import.meta.dirname, '../../../../pet-app/src/coast3d/rides/models');
await mkdir(to, { recursive: true });
const FLOAT = 5126, ITEMS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };

/** Normals in 8 bits, texture places in 16, weights in 8: about half the bytes, and nothing one could see. */
function slim(file) {
  const n = file.readUInt32LE(12), doc = JSON.parse(file.toString('utf8', 20, 20 + n)), bin = file.subarray(28 + n);
  const views = [], chunks = []; let offset = 0;
  const store = (typed, stride, target) => {
    const bytes = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength), size = Math.ceil(bytes.length / 4) * 4;
    views.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, ...(stride ? { byteStride: stride } : {}), ...(target ? { target } : {}) });
    chunks.push(bytes, Buffer.alloc(size - bytes.length)); offset += size; return views.length - 1;
  };
  const role = new Map();
  for (const mesh of doc.meshes) for (const p of mesh.primitives) { for (const [k, a] of Object.entries(p.attributes)) role.set(a, k); role.set(p.indices, 'INDEX'); }
  doc.accessors.forEach((a, i) => {
    const items = ITEMS[a.type], T = TYPES[a.componentType], view = doc.bufferViews[a.bufferView], start = bin.byteOffset + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const size = items * T.BYTES_PER_ELEMENT, step = view.byteStride ?? size, data = new T(a.count * items);
    for (let k = 0; k < a.count; k++) data.set(new T(bin.buffer.slice(start + k * step, start + k * step + size)), k * items);
    delete a.byteOffset;
    const use = role.get(i);
    if (use === 'NORMAL') {
      const out = new Int8Array(a.count * 4);
      for (let k = 0; k < a.count; k++) for (let c = 0; c < 3; c++) out[k * 4 + c] = Math.round(Math.max(-1, Math.min(1, data[k * 3 + c])) * 127);
      Object.assign(a, { componentType: 5120, normalized: true, bufferView: store(out, 4, 34962) }); delete a.min; delete a.max;
    } else if (use === 'TEXCOORD_0') {
      const out = Uint16Array.from(data, v => Math.round(Math.max(0, Math.min(1, v)) * 65535));
      Object.assign(a, { componentType: 5123, normalized: true, bufferView: store(out, 4, 34962) }); delete a.min; delete a.max;
    } else if (use === 'WEIGHTS_0' && a.componentType === FLOAT) {
      const out = new Uint8Array(data.length);
      for (let k = 0; k < a.count; k++) {
        let left = 255, most = 0;
        for (let c = 0; c < 4; c++) { out[k * 4 + c] = Math.round(data[k * 4 + c] * 255); left -= out[k * 4 + c]; if (data[k * 4 + c] > data[k * 4 + most]) most = c; }
        out[k * 4 + most] += left;
      }
      Object.assign(a, { componentType: 5121, normalized: true, bufferView: store(out, 4, 34962) });
    } else if (use === 'INDEX') a.bufferView = store(data, 0, 34963);
    else a.bufferView = store(data, use ? Math.ceil(size / 4) * 4 : 0, use ? 34962 : undefined);
  });
  doc.bufferViews = views; doc.buffers = [{ byteLength: offset }];
  const add = key => { doc[key] = [...new Set([...(doc[key] ?? []), 'KHR_mesh_quantization'])]; }; add('extensionsUsed'); add('extensionsRequired');
  let json = Buffer.from(JSON.stringify(doc)); json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8);
  head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + offset, 8); head.writeUInt32LE(json.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  mid.writeUInt32LE(offset, 0); mid.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, json, mid, ...chunks]);
}

/**
 * The gaps between the pieces of a picture, filled with the colours beside them. Left black, they would seep into every
 * smaller copy the graphics card makes, and the robots would turn dark and muddy from a few metres off.
 * Each level holds the average of what is painted; from the smallest back up, holes take the colour of the level above.
 */
async function filled(file) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let size = info.width; const levels = [];
  let colour = Float32Array.from(data), cover = new Float32Array(size * size), empty = 0;
  for (let i = 0; i < size * size; i++) { cover[i] = data[i * 3] + data[i * 3 + 1] + data[i * 3 + 2] > 0 ? 1 : 0; if (!cover[i]) { empty++; colour.fill(0, i * 3, i * 3 + 3); } }
  for (levels.push({ size, colour, cover }); size > 1;) {
    const half = size / 2, up = new Float32Array(half * half * 3), weight = new Float32Array(half * half);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x, k = (y >> 1) * half + (x >> 1), w = cover[i]; if (!w) continue;
      weight[k] += w; for (let c = 0; c < 3; c++) up[k * 3 + c] += colour[i * 3 + c] * w;
    }
    for (let k = 0; k < weight.length; k++) if (weight[k]) { for (let c = 0; c < 3; c++) up[k * 3 + c] /= weight[k]; weight[k] = 1; }
    size = half; colour = up; cover = weight; levels.push({ size, colour, cover });
  }
  for (let l = levels.length - 2; l >= 0; l--) {
    const { size, colour, cover } = levels[l], up = levels[l + 1];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = y * size + x; if (!cover[i]) { const k = (y >> 1) * up.size + (x >> 1); for (let c = 0; c < 3; c++) colour[i * 3 + c] = up.colour[k * 3 + c]; } }
  }
  return { image: () => sharp(Buffer.from(Uint8Array.from(levels[0].colour, Math.round)), { raw: { width: info.width, height: info.height, channels: 3 } }), empty: empty / (info.width * info.height) };
}

// Which colours are light: the red robot's fires, the blue one's lines, eye and blade, a car's lamps.
const LIGHT = {
  'mech-red': (r, g, b) => r > 132 && r > g * 1.38 && r > b * 1.9 ? Math.min(1, (r - 105) / 60) : 0,
  'mech-blue': (r, g, b) => b > 135 && b > r * 1.22 && g > 95 ? Math.min(1, (b - 115) / 110) : r > 170 && r > g * 1.6 ? 1 : 0,
  car: (r, g, b) => r > 110 && r > g * 2.2 && r > b * 2 ? .9 : 0,
};
await Promise.all(['mech-red', 'mech-blue', 'car-blue', 'car-stripe', 'car-race'].map(async name => {
  const glb = slim(await readFile(path.join(from, name + '.glb'))); await writeFile(path.join(to, name + '.glb'), glb);
  const sizes = [(glb.length / 1024 | 0) + ' KB'];
  for (const [kind, large, small, quality] of [['color', 2048, 1024, 82], ['normal', 2048, 1024, 74], ['orm', 1024, 512, 78]]) {
    const { image, empty } = await filled(path.join(from, `${name}-${kind}.png`)), full = name.startsWith('car') && kind !== 'color' ? 1024 : large;
    const info = await image().resize(full).webp({ quality, smartSubsample: true }).toFile(path.join(to, `${name}-${kind}.webp`));
    const half = await image().resize(Math.min(small, full)).webp({ quality, smartSubsample: true }).toFile(path.join(to, `${name}-${kind}-small.webp`));
    sizes.push(`${kind} ${info.size / 1024 | 0}/${half.size / 1024 | 0}${kind === 'color' ? ` (${Math.round(empty * 100)}% was gap)` : ''}`);
  }
  const { data, info } = await (await filled(path.join(from, `${name}-color.png`))).image().resize(1024).raw().toBuffer({ resolveWithObject: true });
  const shine = Buffer.alloc(data.length), light = LIGHT[name] ?? LIGHT.car;
  for (let i = 0; i < data.length; i += 3) { const k = light(data[i], data[i + 1], data[i + 2]); for (let c = 0; c < 3; c++) shine[i + c] = data[i + c] * k; }
  const glow = await sharp(shine, { raw: { width: info.width, height: info.height, channels: 3 } }).resize(512).webp({ quality: 80 }).toFile(path.join(to, `${name}-glow.webp`));
  console.log(name, ...sizes, 'glow', glow.size / 1024 | 0);
}));
