import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = 'C:/Users/kochu/Documents/BuiO/pet-app/art-source/imagegen/baked-wearables';
const species = ['cat', 'dog', 'pig', 'rabbit', 'hamster', 'turtle', 'otter', 'penguin', 'seal', 'fox', 'goat'];
const tile = 640; const label = 44; const gap = 14; const cols = 3; const rows = Math.ceil(species.length / cols);
const items = [];
for (let i = 0; i < species.length; i += 1) {
  const s = species[i];
  const file = path.join(root, s, 'Finished', 'face-11', 'face-11-full-redraw-complete-v1-20260912.png');
  const image = await sharp(file).resize(tile, tile, { fit: 'fill' }).png().toBuffer();
  const left = (i % cols) * (tile + gap); const top = Math.floor(i / cols) * (tile + label + gap);
  const svg = Buffer.from(`<svg width="${tile}" height="${label}"><rect width="100%" height="100%" fill="#171923"/><text x="18" y="30" font-family="Arial" font-size="24" fill="#f8fafc">${s} face-11</text></svg>`);
  items.push({ input: svg, left, top }, { input: image, left, top: top + label });
}
const output = 'C:/Users/kochu/Documents/BuiO/artifacts/face-11-face-11-full-redraw-complete-v1-20260912-all-species.png';
await fs.mkdir(path.dirname(output), { recursive: true });
await sharp({ create: { width: cols * tile + (cols - 1) * gap, height: rows * (tile + label) + (rows - 1) * gap, channels: 4, background: { r: 10, g: 11, b: 16, alpha: 1 } } }).composite(items).png().toFile(output);
console.log(output);
