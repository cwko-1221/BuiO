// node pack-textures.mjs <raw dir>: the Future City's surfaces as WebP, with half-size copies for tablets and phones.
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
const from = path.resolve(process.argv[2]), to = path.resolve(import.meta.dirname, '../../../../pet-app/src/coast3d/future/surfaces');
await mkdir(to, { recursive: true });
const raw = { raw: { width: 1024, height: 1024, channels: 3 } };
for (const name of ['panel', 'glass', 'deck', 'road', 'steel']) for (const [kind, size, quality] of [['color', 1024, 82], ['normal', 1024, 70], ['orm', 512, 80]]) {
  const data = await readFile(path.join(from, `${name}-${kind}.rgb`)), most = name === 'road' ? 512 : size;
  const info = await sharp(data, raw).resize(most).webp({ quality, smartSubsample: true }).toFile(path.join(to, `${name}-${kind}.webp`));
  if (most > 512) await sharp(data, raw).resize(512).webp({ quality: kind === 'normal' ? 64 : 78, smartSubsample: true }).toFile(path.join(to, `${name}-${kind}-512.webp`));
  console.log(name, kind, (info.size / 1024 | 0) + ' KB');
}
