// node pack.mjs <raw dir>: the town's ground as WebP, full size and half size for tablets and phones.
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
const from = path.resolve(process.argv[2]), to = path.resolve(import.meta.dirname, '../../../../pet-app/src/coast3d/ground');
await mkdir(to, { recursive: true });
for (const [name, kinds] of Object.entries({ meadow: ['color', 'relief'], earth: ['color', 'relief'], cobble: ['color', 'relief'], slab: ['color', 'relief'], grain: ['relief'] })) for (const kind of kinds) {
  const raw = await readFile(path.join(from, `${name}-${kind}.rgb`)), image = () => sharp(raw, { raw: { width: 1024, height: 1024, channels: 3 } });
  const full = name === 'grain' ? 512 : 1024, info = await image().resize(full).webp({ quality: kind === 'color' ? 80 : 70, smartSubsample: true }).toFile(path.join(to, `${name}-${kind}.webp`));
  console.log(name, kind, (info.size / 1024 | 0) + ' KB', full > 512 ? ((await image().resize(512).webp({ quality: 74, smartSubsample: true }).toFile(path.join(to, `${name}-${kind}-512.webp`))).size / 1024 | 0) + ' KB' : '');
}
