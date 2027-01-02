import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = 'C:/Users/kochu/Documents/BuiO/pet-app/art-source/imagegen/baked-wearables';
const species = ['cat','dog','pig','rabbit','hamster','turtle','otter','penguin','seal','fox','goat'];
const name = 'face-11-full-redraw-final-20260912.png';
const tile = 640, label = 44, gap = 14, cols = 3;
const rows = Math.ceil(species.length / cols);
const items = [];
for (let index = 0; index < species.length; index++) {
  const s = species[index];
  const file = path.join(root, s, 'Finished', 'face-11', name);
  const image = await sharp(file).resize(tile, tile, { fit: 'fill' }).png().toBuffer();
  const svg = Buffer.from(`<svg width="${tile}" height="${label}"><rect width="100%" height="100%" fill="#171923"/><text x="18" y="30" font-family="Arial" font-size="24" fill="#f8fafc">${s} face-11</text></svg>`);
  const left = (index % cols) * (tile + gap);
  const top = Math.floor(index / cols) * (tile + label + gap);
  items.push({ input: svg, left, top });
  items.push({ input: image, left, top: top + label });
}
const out = 'C:/Users/kochu/Documents/BuiO/artifacts/face11-full-redraw-final-20260912-contact-sheet.png';
await fs.mkdir(path.dirname(out), { recursive: true });
await sharp({ create: { width: cols * tile + (cols - 1) * gap, height: rows * (tile + label) + (rows - 1) * gap, channels: 4, background: { r: 10, g: 11, b: 16, alpha: 1 } } }).composite(items).png().toFile(out);
console.log(out);
