// node pack-textures.mjs <raw dir>: the surfaces of both realms as WebP for the game.
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
const from = path.resolve(process.argv[2]), to = path.resolve(import.meta.dirname, '../../../../pet-app/src/coast3d/realms/surfaces');
await mkdir(to, { recursive: true });
const all = ['marble', 'ashlar', 'cliff', 'gold', 'bronze', 'roof', 'mosaic', 'key', 'sand', 'reefrock', 'coral', 'shell', 'shipwood', 'weed'];
for (const name of all) for (const [kind, size, quality] of [['color', 1024, 84], ['normal', 1024, 78], ['orm', 512, 80]]) {
  const raw = await readFile(path.join(from, `${name}-${kind}.rgb`));
  const small = (name === 'gold' || name === 'bronze' || name === 'mosaic' || name === 'key' || name === 'coral' || name === 'weed') ? 512 : size;
  const info = await sharp(raw, { raw: { width: 1024, height: 1024, channels: 3 } }).resize(Math.min(size, small)).webp({ quality: kind === 'normal' && small === 1024 ? 58 : quality, smartSubsample: true }).toFile(path.join(to, `${name}-${kind}.webp`));
  console.log(name, kind, (info.size / 1024 | 0) + ' KB');
  // Tablets and phones draw from half-size copies.
  if (Math.min(size, small) > 512) await sharp(raw, { raw: { width: 1024, height: 1024, channels: 3 } }).resize(512).webp({ quality: kind === 'normal' ? 62 : 80, smartSubsample: true }).toFile(path.join(to, `${name}-${kind}-512.webp`));
}
