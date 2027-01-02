import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const slot = process.argv[2];
if (!slot || !/^face-(02|05)$/.test(slot)) throw new Error('usage: node scripts/make_face_slot_contact_sheet.mjs face-02|face-05');
const root = 'C:/Users/kochu/Documents/BuiO/pet-app/art-source/imagegen/baked-wearables';
const species = ['cat','dog','pig','rabbit','hamster','turtle','otter','penguin','seal','fox','goat'];
const finalName = process.argv[3] ?? `${slot}-full-redraw-final-20260912.png`;
const tile = 640, label = 44, gap = 14, cols = 3, rows = Math.ceil(species.length / cols);
const layers = [];
for (let i = 0; i < species.length; i++) {
  const s = species[i], left = (i % cols) * (tile + gap), top = Math.floor(i / cols) * (tile + label + gap);
  const file = path.join(root, s, 'Finished', slot, finalName);
  const image = await sharp(file).resize(tile, tile, { fit: 'fill' }).png().toBuffer();
  layers.push({ input: Buffer.from(`<svg width="${tile}" height="${label}"><rect width="100%" height="100%" fill="#171923"/><text x="18" y="30" font-family="Arial" font-size="24" fill="#f8fafc">${s} ${slot}</text></svg>`), left, top });
  layers.push({ input: image, left, top: top + label });
}
const out = `C:/Users/kochu/Documents/BuiO/artifacts/${slot}-${finalName.replace(/\.png$/, '')}-all-species.png`;
await fs.mkdir(path.dirname(out), { recursive: true });
await sharp({ create: { width: cols * tile + (cols - 1) * gap, height: rows * (tile + label) + (rows - 1) * gap, channels: 4, background: { r: 10, g: 11, b: 16, alpha: 1 } } }).composite(layers).png().toFile(out);
console.log(out);
