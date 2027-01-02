import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const [masterFile, fullFile, layerFile] = process.argv.slice(2);
if (!masterFile || !fullFile || !layerFile) throw new Error('usage: node scripts/derive_layer_from_full_diff.mjs <master> <full> <layer>');
const [m, f] = await Promise.all([
  sharp(masterFile).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
  sharp(fullFile).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
]);
if (m.info.width !== f.info.width || m.info.height !== f.info.height) throw new Error('master/full dimensions differ');
const out = Buffer.alloc(m.data.length);
let changed = 0;
for (let i = 0; i < out.length; i += 4) {
  const d = Math.max(Math.abs(m.data[i] - f.data[i]), Math.abs(m.data[i + 1] - f.data[i + 1]), Math.abs(m.data[i + 2] - f.data[i + 2]));
  const outside = m.data[i + 3] === 0 && f.data[i + 3] > 0;
  if (outside || d >= 18) {
    out[i] = f.data[i]; out[i + 1] = f.data[i + 1]; out[i + 2] = f.data[i + 2]; out[i + 3] = f.data[i + 3];
    if (out[i + 3] > 0) changed++;
  }
}
await fs.mkdir(path.dirname(path.resolve(layerFile)), { recursive: true });
await sharp(out, { raw: { width: m.info.width, height: m.info.height, channels: 4 } }).png({ compressionLevel: 9 }).toFile(layerFile);
console.log(JSON.stringify({ master: path.resolve(masterFile), full: path.resolve(fullFile), layer: path.resolve(layerFile), dimensions: `${m.info.width}x${m.info.height}`, changedPixels: changed }, null, 2));
