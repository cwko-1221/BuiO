// node pack-textures.mjs <raw dir>: the Snow Kingdom's surfaces and its ground's own maps as WebP, and its heights.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
const from = path.resolve(process.argv[2]), to = path.resolve(import.meta.dirname, '../../../../pet-app/src/coast3d/snow');
await mkdir(path.join(to, 'surfaces'), { recursive: true });
const raw = { raw: { width: 1024, height: 1024, channels: 3 } };
for (const name of ['snow', 'ice']) for (const [kind, size, quality] of [['color', 1024, 82], ['normal', 1024, 72], ['orm', 512, 80]]) {
  const data = await readFile(path.join(from, `${name}-${kind}.rgb`)), most = name === 'ice' ? 512 : size;
  const info = await sharp(data, raw).resize(most).webp({ quality, smartSubsample: true }).toFile(path.join(to, 'surfaces', `${name}-${kind}.webp`));
  if (most > 512) await sharp(data, raw).resize(512).webp({ quality: kind === 'normal' ? 64 : 78, smartSubsample: true }).toFile(path.join(to, 'surfaces', `${name}-${kind}-512.webp`));
  console.log(name, kind, (info.size / 1024 | 0) + ' KB');
}
for (const [kind, quality] of [['albedo', 86], ['normal', 78]]) for (const size of [1024, 512]) {
  const to_ = path.join(to, 'surfaces', `fir-${kind === 'albedo' ? 'color' : kind}${size < 1024 ? '-512' : ''}.webp`);
  const info = await sharp(path.join(from, `fir-${kind}.png`)).resize(size).webp({ quality, alphaQuality: 90, smartSubsample: true }).toFile(to_);
  console.log('fir', kind, size, (info.size / 1024 | 0) + ' KB');
}
const land = JSON.parse(await readFile(path.join(from, 'land.json'), 'utf8')), [width, height] = land.map;
// Numbers rather than pictures: kept exactly, since any softening would show in the light on every slope.
for (const kind of ['shape', 'cover']) {
  const info = await sharp(await readFile(path.join(from, kind + '.rgb')), { raw: { width, height, channels: 3 } }).webp(kind === 'shape' ? { nearLossless: true, quality: 60, effort: 6 } : { lossless: true, effort: 6 }).toFile(path.join(to, 'surfaces', `land-${kind}.webp`));
  console.log('land', kind, (info.size / 1024 | 0) + ' KB');
}
// The heights go along as text: the game then has no separate file to lose on the way.
await writeFile(path.join(to, 'land.json'), JSON.stringify({ low: land.low, middle: land.middle, half: land.half, cell: land.cell, size: land.size, coast: land.coast, runs: land.runs, flats: land.flats, heights: (await readFile(path.join(from, 'land.bin'))).toString('base64') }));
