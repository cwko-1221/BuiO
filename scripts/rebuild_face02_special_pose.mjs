#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

const requireFromWorkspace = createRequire(path.join(process.cwd(), 'package.json'));
const sharp = requireFromWorkspace('sharp');

const a = {};
for (let i = 2; i < process.argv.length; i += 2) a[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
for (const key of ['master', 'base-layer', 'candidate', 'output-layer']) if (!a[key]) throw new Error(`Missing --${key}`);
const cols = 5, rows = 4, cellNumber = 17;

const mm = await sharp(a.master).metadata();
const W = mm.width, H = mm.height;
if (W !== 4096 || H !== 4096) throw new Error('Master must be 4096x4096');
const [base, candidate] = await Promise.all([
  sharp(a['base-layer']).ensureAlpha().raw().toBuffer(),
  sharp(a.candidate).ensureAlpha().resize(W, H, { kernel: sharp.kernel.lanczos3 }).raw().toBuffer(),
]);
const out = Buffer.from(base);
const col = (cellNumber - 1) % cols, row = Math.floor((cellNumber - 1) / cols);
const x0 = Math.floor(col * W / cols), x1 = Math.ceil((col + 1) * W / cols);
const y0 = Math.floor(row * H / rows), y1 = Math.ceil((row + 1) * H / rows);
const n = W * H, eligible = new Uint8Array(n), seed = new Uint8Array(n), seen = new Uint8Array(n), keep = new Uint8Array(n);
function purple(r, g, b) { return b > r + 18 && b > g - 10 && b > 70; }
function gold(r, g, b) { return r > 120 && g > 70 && g > b + 30 && r > g + 8; }
function darkEdge(r, g, b) { return Math.max(r, g, b) < 115 && r >= b - 18; }
for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
  const p = y * W + x, i = p * 4;
  if (candidate[i + 3] < 32) continue;
  const isSeed = purple(candidate[i], candidate[i + 1], candidate[i + 2]) || gold(candidate[i], candidate[i + 1], candidate[i + 2]);
  const isEligible = isSeed || darkEdge(candidate[i], candidate[i + 1], candidate[i + 2]);
  if (isSeed) seed[p] = 1;
  if (isEligible) eligible[p] = 1;
  // Remove the old special-pose wearable completely before inserting the new
  // complete pose component from the raw full-atlas candidate.
  out[i + 3] = 0;
}
const q = new Uint32Array(n);
for (let start = y0 * W + x0; start < y1 * W; start++) {
  const sx = start % W;
  if (sx < x0 || sx >= x1 || !eligible[start] || seen[start]) continue;
  let head = 0, tail = 0, seedCount = 0;
  const component = [];
  q[tail++] = start; seen[start] = 1;
  while (head < tail) {
    const p = q[head++]; component.push(p); if (seed[p]) seedCount++;
    const x = p % W, y = Math.floor(p / W);
    const next = [];
    if (x > x0) next.push(p - 1); if (x + 1 < x1) next.push(p + 1);
    if (y > y0) next.push(p - W); if (y + 1 < y1) next.push(p + W);
    for (const np of next) if (eligible[np] && !seen[np]) { seen[np] = 1; q[tail++] = np; }
  }
  if (seedCount >= 40) for (const p of component) keep[p] = 1;
}
// A small dilation restores antialiased gold borders without copying the pet.
const dilated = new Uint8Array(keep);
for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
  const p = y * W + x; if (!keep[p]) continue;
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    const nx = x + dx, ny = y + dy;
    if (nx >= x0 && nx < x1 && ny >= y0 && ny < y1) dilated[ny * W + nx] = 1;
  }
}
let copied = 0;
for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
  const p = y * W + x, i = p * 4;
  if (!dilated[p] || candidate[i + 3] < 32) continue;
  out[i] = candidate[i]; out[i + 1] = candidate[i + 1]; out[i + 2] = candidate[i + 2]; out[i + 3] = candidate[i + 3]; copied++;
}
await fs.mkdir(path.dirname(path.resolve(a['output-layer'])), { recursive: true });
await sharp(out, { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 9 }).toFile(a['output-layer']);
console.log(JSON.stringify({ master: path.resolve(a.master), baseLayer: path.resolve(a['base-layer']), candidate: path.resolve(a.candidate), outputLayer: path.resolve(a['output-layer']), cell: cellNumber, cellRect: { x0, y0, x1, y1 }, copiedPixels: copied }, null, 2));
