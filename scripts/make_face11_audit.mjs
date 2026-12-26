import sharp from 'sharp';

const [root, output] = process.argv.slice(2);
const items = [
  ['cat', 'cat/Finished/face-11/face-11-full-redraw-v6-4096.png'],
  ['dog', 'dog/Finished/face-11/face-11-full-redraw-v4-artinbox-4096.png'],
  ['pig', 'pig/Finished/face-11/face-11-full-redraw-v1-composed-4096.png'],
  ['rabbit', 'rabbit/Finished/face-11/face-11-full-redraw-v1-composed-4096.png'],
  ['hamster', 'hamster/Finished/face-11/face-11-full-redraw-v1-composed-4096.png'],
  ['turtle', 'turtle/Finished/face-11/face-11-full-redraw-v1-composed-4096.png'],
  ['fox', 'fox/Finished/face-11/face-11-full-redraw-v1-composed-4096.png'],
  ['goat', 'goat/Finished/face-11/face-11-full-redraw-v1-composed-4096.png'],
  ['otter', 'otter/Finished/face-11/face-11-full-redraw-v1-composed-4096.png'],
  ['penguin', 'penguin/Finished/face-11/face-11-full-redraw-v1-composed-4096.png'],
  ['seal', 'seal/Finished/face-11/face-11-full-redraw-v1-composed-4096.png'],
];
const cell = 620;
const label = 42;
const columns = 3;
const rows = 4;
const layers = [];
for (let i = 0; i < items.length; i += 1) {
  const [name, relative] = items[i];
  const left = (i % columns) * cell;
  const top = Math.floor(i / columns) * cell;
  const svg = `<svg width="${cell}" height="${cell}"><rect width="100%" height="100%" fill="#171a20"/><text x="18" y="30" font-family="Arial" font-size="24" fill="#f4f4f5">${name} face-11</text></svg>`;
  layers.push({ input: Buffer.from(svg), left, top });
  const image = await sharp(`${root}/${relative}`).resize(cell - 20, cell - label - 20, { fit: 'contain' }).png().toBuffer();
  layers.push({ input: image, left: left + 10, top: top + label });
}
await sharp({
  create: { width: columns * cell, height: rows * cell, channels: 4, background: { r: 23, g: 26, b: 32, alpha: 1 } },
}).composite(layers).png({ compressionLevel: 9 }).toFile(output);
console.log(output);
