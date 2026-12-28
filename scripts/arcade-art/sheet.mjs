// node scripts/arcade-art/sheet.mjs <game> <pattern> <out.png> [cell] : a contact sheet, to look at sprites together
import fs from 'node:fs'; import path from 'node:path'; import sharp from 'sharp';
const [game, pattern, out, cell = '240'] = process.argv.slice(2), dir = path.resolve('arcade-app/art', game), size = Number(cell);
const files = fs.readdirSync(dir).filter(f => f.endsWith('.png') && new RegExp(pattern).test(f)), cols = Math.min(files.length, Math.floor(1500 / size));
const cells = await Promise.all(files.map(async (f, i) => ({ input: await sharp(path.join(dir, f)).resize(size - 8, size - 8, { fit: 'contain', background: '#0000' }).png().toBuffer(), left: (i % cols) * size + 4, top: Math.floor(i / cols) * size + 4 })));
await sharp({ create: { width: cols * size, height: Math.ceil(files.length / cols) * size, channels: 4, background: '#2f7fa6' } }).composite(cells).png().toFile(out); console.log(files.length, files.join(' ').slice(0, 600));
