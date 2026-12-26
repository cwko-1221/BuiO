#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

const requireFromWorkspace = createRequire(path.join(process.cwd(), 'package.json'));
const sharp = requireFromWorkspace('sharp');

const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
for (const key of ['master', 'candidate', 'output']) if (!args[key]) throw new Error(`Missing --${key}`);

function neutral(r, g, b) {
  return Math.max(r, g, b) - Math.min(r, g, b) <= 18 && Math.min(r, g, b) >= 60;
}

async function candidateRgba(file, width, height) {
  const meta = await sharp(file).metadata();
  if (meta.hasAlpha) return sharp(file).ensureAlpha().resize(width, height, { kernel: sharp.kernel.lanczos3 }).raw().toBuffer();
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height;
  const blocked = new Uint8Array(n);
  const bg = new Uint8Array(n);
  const q = new Uint32Array(n);
  let head = 0, tail = 0;
  const add = p => { if (!bg[p] && !blocked[p]) { bg[p] = 1; q[tail++] = p; } };
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
    const p = y * info.width + x, i = p * 3;
    if (!neutral(data[i], data[i + 1], data[i + 2])) blocked[p] = 1;
  }
  for (let x = 0; x < info.width; x++) { add(x); add((info.height - 1) * info.width + x); }
  for (let y = 1; y < info.height - 1; y++) { add(y * info.width); add(y * info.width + info.width - 1); }
  while (head < tail) {
    const p = q[head++], x = p % info.width, y = Math.floor(p / info.width);
    if (x) add(p - 1); if (x + 1 < info.width) add(p + 1);
    if (y) add(p - info.width); if (y + 1 < info.height) add(p + info.width);
  }
  const rgba = Buffer.alloc(n * 4);
  for (let p = 0; p < n; p++) {
    const s = p * 3, d = p * 4;
    rgba[d] = data[s]; rgba[d + 1] = data[s + 1]; rgba[d + 2] = data[s + 2]; rgba[d + 3] = bg[p] ? 0 : 255;
  }
  return sharp(rgba, { raw: { width: info.width, height: info.height, channels: 4 } })
    .resize(width, height, { kernel: sharp.kernel.lanczos3 }).raw().toBuffer();
}

const masterMeta = await sharp(args.master).metadata();
if (masterMeta.width !== masterMeta.height) throw new Error('Master must be square');
const W = masterMeta.width, H = masterMeta.height;
const master = await sharp(args.master).ensureAlpha().raw().toBuffer();
const cand = await candidateRgba(args.candidate, W, H);
const total = W * H;
const eligible = new Uint8Array(total);
const warm = new Uint8Array(total);

function isWarm(r, g, b) {
  return (r > b + 14 && r > g + 3) || (r > g + 12 && g > b + 12) || (r > 130 && g > 70 && r > b * 1.2);
}
function isDarkLeather(r, g, b) {
  const mx = Math.max(r, g, b);
  return mx < 180 && r >= b + 4 && r >= g - 10 && g >= b - 8;
}
function inFaceBand(x, y) {
  const col = Math.min(4, Math.floor(x * 5 / W));
  const row = Math.min(3, Math.floor(y * 4 / H));
  const y0 = Math.floor(row * H / 4), y1 = Math.floor((row + 1) * H / 4);
  const fy = (y - y0) / (y1 - y0);
  return fy >= 0.08 && fy <= 0.78;
}
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  if (!inFaceBand(x, y)) continue;
  const p = y * W + x, i = p * 4;
  if (cand[i + 3] < 64) continue;
  const w = isWarm(cand[i], cand[i + 1], cand[i + 2]);
  const d = isDarkLeather(cand[i], cand[i + 1], cand[i + 2]);
  if (w) warm[p] = 1;
  if (w || d) eligible[p] = 1;
}

// Keep only substantial connected leather/warm components. This removes the
// generated atlas' dark checker fragments, fur outlines, eyes, and paws while
// retaining the patch, strap, buckles, and red gem as one wearable component.
const seen = new Uint8Array(total);
const q = new Uint32Array(total);
const outMask = new Uint8Array(total);
for (let start = 0; start < total; start++) {
  if (!eligible[start] || seen[start]) continue;
  let head = 0, tail = 0, warmCount = 0, leatherCount = 0;
  q[tail++] = start; seen[start] = 1;
  const component = [];
  while (head < tail) {
    const p = q[head++]; component.push(p);
    if (warm[p]) warmCount++;
    const i = p * 4;
    if (isDarkLeather(cand[i], cand[i + 1], cand[i + 2])) leatherCount++;
    const x = p % W, y = Math.floor(p / W);
    const next = [];
    if (x) next.push(p - 1); if (x + 1 < W) next.push(p + 1);
    if (y) next.push(p - W); if (y + 1 < H) next.push(p + W);
    for (const n of next) if (eligible[n] && !seen[n]) { seen[n] = 1; q[tail++] = n; }
  }
  if (leatherCount >= 1200 && warmCount >= 12) for (const p of component) outMask[p] = 1;
}

const out = Buffer.from(master);
let copied = 0;
for (let p = 0; p < total; p++) if (outMask[p]) {
  const i = p * 4;
  out[i] = cand[i]; out[i + 1] = cand[i + 1]; out[i + 2] = cand[i + 2]; out[i + 3] = 255;
  copied++;
}
await fs.mkdir(path.dirname(path.resolve(args.output)), { recursive: true });
await sharp(out, { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 9 }).toFile(args.output);
console.log(JSON.stringify({ master: path.resolve(args.master), candidate: path.resolve(args.candidate), output: path.resolve(args.output), dimensions: `${W}x${H}`, copiedAccessoryPixels: copied }, null, 2));
