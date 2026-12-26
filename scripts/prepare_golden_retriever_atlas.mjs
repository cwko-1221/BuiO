import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error('Usage: node prepare_golden_retriever_atlas.mjs <input> <output>');

const source = await sharp(input).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width, height } = source.info;
if (width !== height) throw new Error(`Source must be square: ${width}x${height}`);

const n = width * height;
const background = new Uint8Array(n);
const visited = new Uint8Array(n);
const queue = new Int32Array(n);
let head = 0;
let tail = 0;

function checkerLike(p) {
  const i = p * 3;
  const r = source.data[i];
  const g = source.data[i + 1];
  const b = source.data[i + 2];
  const min = Math.min(r, g, b);
  const max = Math.max(r, g, b);
  return min >= 145 && max - min <= 24;
}

function push(p) {
  if (p < 0 || p >= n || visited[p] || !checkerLike(p)) return;
  visited[p] = 1;
  queue[tail++] = p;
}

for (let x = 0; x < width; x += 1) {
  push(x);
  push((height - 1) * width + x);
}
for (let y = 1; y < height - 1; y += 1) {
  push(y * width);
  push(y * width + width - 1);
}

while (head < tail) {
  const p = queue[head++];
  background[p] = 1;
  const x = p % width;
  const y = Math.floor(p / width);
  if (x) push(p - 1);
  if (x + 1 < width) push(p + 1);
  if (y) push(p - width);
  if (y + 1 < height) push(p + width);
}

// Keep only substantial connected pose components. This removes isolated
// checker remnants without touching enclosed fur, eyes, paws, or the bowl.
const kept = new Uint8Array(n);
const seen = new Uint8Array(n);
const component = new Int32Array(n);
const minComponent = 500;
let keptPixels = 0;
for (let start = 0; start < n; start += 1) {
  if (background[start] || seen[start]) continue;
  let cHead = 0;
  let cTail = 0;
  seen[start] = 1;
  component[cTail++] = start;
  while (cHead < cTail) {
    const p = component[cHead++];
    const x = p % width;
    const y = Math.floor(p / width);
    const neighbours = [x ? p - 1 : -1, x + 1 < width ? p + 1 : -1, y ? p - width : -1, y + 1 < height ? p + width : -1];
    for (const q of neighbours) {
      if (q >= 0 && !background[q] && !seen[q]) {
        seen[q] = 1;
        component[cTail++] = q;
      }
    }
  }
  if (cTail >= minComponent) {
    for (let i = 0; i < cTail; i += 1) kept[component[i]] = 1;
    keptPixels += cTail;
  }
}

const rgba = Buffer.alloc(n * 4);
for (let p = 0; p < n; p += 1) {
  const i = p * 3;
  const o = p * 4;
  rgba[o] = source.data[i];
  rgba[o + 1] = source.data[i + 1];
  rgba[o + 2] = source.data[i + 2];
  rgba[o + 3] = kept[p] ? 255 : 0;
}

await fs.mkdir(path.dirname(path.resolve(output)), { recursive: true });
await sharp(rgba, { raw: { width, height, channels: 4 } })
  .resize(4096, 4096, { fit: 'fill', kernel: sharp.kernel.lanczos3 })
  .png({ compressionLevel: 9 })
  .toFile(output);

const meta = await sharp(output).metadata();
console.log(JSON.stringify({ input: path.resolve(input), output: path.resolve(output), source: `${width}x${height}`, final: `${meta.width}x${meta.height}`, channels: meta.channels, hasAlpha: meta.hasAlpha, keptPixels }, null, 2));
