import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const generatedRoot = 'C:/Users/kochu/.codex/generated_images/01a06eba-1d5f-7893-a4d7-1cb2012a37d3';
const outputRoot = 'C:/Users/kochu/Documents/BuiO/pet-app/art-source/imagegen/baked-wearables';
const stamp = '20260912';

const records = [
  ['dog', 'face-02', 'exec-15cd9770-c679-49da-bdda-481661d249b0.png'],
  ['dog', 'face-05', 'exec-ce032091-5ea8-4c32-82ca-faf7463ecae4.png'],
  ['dog', 'face-11', 'exec-e178a75a-8ef8-4555-8b17-294c453588e6.png'],
  ['pig', 'face-02', 'exec-712ce785-c98f-41d9-8194-b25ff83879bd.png'],
  ['pig', 'face-05', 'exec-85abee67-eeca-478c-aa6d-f0a5be82892c.png'],
  ['pig', 'face-11', 'exec-2a9710dc-553e-43aa-9e46-b1dc7b282a40.png'],
  ['rabbit', 'face-02', 'exec-7b6c1249-d530-4685-991e-78182104ef8e.png'],
  ['rabbit', 'face-05', 'exec-25f65bfb-20e8-410a-a72c-9eb509e4e6eb.png'],
  ['rabbit', 'face-11', 'exec-bdc19e4d-7a11-4bc0-9159-3ed8690fee57.png'],
  ['hamster', 'face-02', 'exec-dea38a91-b219-4638-85a8-434c9d604c0d.png'],
  ['hamster', 'face-05', 'exec-2e573809-169c-480a-94bf-ab38de2a2661.png'],
  ['hamster', 'face-11', 'exec-f439853f-bd38-4392-a40a-d7ddb528f7f9.png'],
  ['turtle', 'face-02', 'exec-74160083-cae7-4e0e-9fb1-138036fa387b.png'],
  ['turtle', 'face-05', 'exec-1ae9f5e3-3357-4402-b763-2add62c434ea.png'],
  ['turtle', 'face-11', 'exec-d8212b0d-38a0-46ea-b469-d029ad03cce4.png'],
  ['otter', 'face-02', 'exec-582eedc7-9181-475d-b3f7-dfbad782b232.png'],
  ['otter', 'face-05', 'exec-db98f4ee-8907-4660-beaa-d9456cd2197b.png'],
  ['otter', 'face-11', 'exec-2f325895-cc35-4e2e-8a4b-9e94427d2445.png'],
  ['penguin', 'face-02', 'exec-c7b4f2df-5907-4a22-b09e-eac176fc8e0d.png'],
  ['penguin', 'face-05', 'exec-c4d6b8a2-3584-4394-8baa-c9115a005ca1.png'],
  ['penguin', 'face-11', 'exec-3257cd45-752d-4157-b824-d2a8b95d66ac.png'],
  ['seal', 'face-02', 'exec-fcd371a7-9282-406d-a88a-f83273c2b252.png'],
  ['seal', 'face-05', 'exec-f9ca4e65-512b-4236-be7f-2c0545db5807.png'],
  ['seal', 'face-11', 'exec-d49abca2-c2a0-45b5-b61d-53c7ea75c9d1.png'],
  ['fox', 'face-02', 'exec-a01be4a3-c5f8-403b-a1e2-ac12fe070f90.png'],
  ['fox', 'face-05', 'exec-d0a3ba7c-467e-422e-b84d-2fc8c6e6f745.png'],
  ['fox', 'face-11', 'exec-72f0c01c-4922-427f-927c-169ff42ba597.png'],
  ['goat', 'face-02', 'exec-0fa18830-2541-4d8b-a5b4-31d264f32483.png'],
  ['goat', 'face-05', 'exec-9d4382b2-4acf-471c-96e4-0f035fd71d54.png'],
  ['goat', 'face-11', 'exec-8ee75d88-02a0-4b1c-b83f-84653972f451.png'],
  ['cat', 'face-02', 'exec-33a19ec2-7ec9-42c2-8711-4728def7ac56.png'],
  ['cat', 'face-05', 'exec-3ae44e05-05a0-4f6d-b914-98854dbc5229.png'],
  ['cat', 'face-11', 'exec-c20e4a57-816d-4950-b8f4-80fde45dab97.png'],
];

function dist(a, b) {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function findCheckerCellSize(data, width, height) {
  const border = [];
  for (let x = 0; x < width; x += 1) { border.push([x, 0]); border.push([x, height - 1]); }
  for (let y = 1; y < height - 1; y += 1) { border.push([0, y]); border.push([width - 1, y]); }
  let best = { score: -Infinity, cell: 8 };
  // The built-in image tool's 1254px atlas preview uses an approximately
  // 8px checker square. Restrict the fit to that local scale so a large
  // animal silhouette cannot make the border statistics choose a false period.
  for (let cell = 6; cell <= 12; cell += 1) {
    const groups = [[], []];
    for (const [x, y] of border) {
      const i = (y * width + x) * 3;
      groups[(Math.floor(x / cell) + Math.floor(y / cell)) & 1].push([data[i], data[i + 1], data[i + 2]]);
    }
    const means = groups.map((items) => items.reduce((s, p) => s.map((v, i) => v + p[i]), [0, 0, 0]).map((v) => v / items.length));
    const separation = dist(means[0], means[1]);
    const variance = groups.reduce((sum, items, g) => sum + items.reduce((s, p) => s + dist(p, means[g]), 0) / items.length, 0);
    const score = separation - variance * 0.5;
    if (score > best.score) best = { score, cell, means };
  }
  return best;
}

async function cleanChecker(input, output) {
  const source = await sharp(input).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = source.info;
  if (width !== height) throw new Error(`${input}: source is not square`);
  const borderSamples = [];
  for (let x = 0; x < width; x += 1) {
    for (const y of [0, height - 1]) {
      const i = (y * width + x) * 3;
      borderSamples.push([source.data[i], source.data[i + 1], source.data[i + 2]]);
    }
  }
  const borderLuma = borderSamples.reduce((sum, p) => sum + (p[0] + p[1] + p[2]) / 3, 0) / borderSamples.length;
  const darkMatte = borderLuma < 80;
  const { cell, means } = darkMatte ? { cell: 0, means: [[0, 0, 0], [0, 0, 0]] } : findCheckerCellSize(source.data, width, height);
  const n = width * height;
  const background = new Uint8Array(n);
  const queued = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0; let tail = 0;
  const isCheckerLike = (p) => {
    const x = p % width; const y = Math.floor(p / width); const i = p * 3;
    const rgb = [source.data[i], source.data[i + 1], source.data[i + 2]];
    if (darkMatte) return Math.max(...rgb) <= 50 && Math.max(...rgb) - Math.min(...rgb) <= 18;
    // The generator sometimes warps the checkerboard instead of preserving a
    // perfectly periodic grid. Use the invariant material property instead:
    // the paper is neutral and border-connected, while the animals' coloured
    // outlines stop the flood from reaching enclosed white fur.
    const spread = Math.max(...rgb) - Math.min(...rgb);
    return spread <= 24 && Math.min(...rgb) >= 145;
  };
  const push = (p) => {
    if (p < 0 || p >= n || queued[p] || !isCheckerLike(p)) return;
    queued[p] = 1; queue[tail++] = p;
  };
  for (let x = 0; x < width; x += 1) { push(x); push((height - 1) * width + x); }
  for (let y = 1; y < height - 1; y += 1) { push(y * width); push(y * width + width - 1); }
  while (head < tail) {
    const p = queue[head++]; background[p] = 1;
    const x = p % width; const y = Math.floor(p / width);
    if (x) push(p - 1); if (x + 1 < width) push(p + 1); if (y) push(p - width); if (y + 1 < height) push(p + width);
  }
  // Remove tiny opaque islands left by the generator's warped checkerboard.
  // A real pose is thousands of connected source pixels; isolated checker
  // specks are only a few pixels and are never valid animal anatomy.
  const kept = new Uint8Array(n);
  const seen = new Uint8Array(n);
  const component = new Int32Array(n);
  const minComponent = 500;
  for (let start = 0; start < n; start += 1) {
    if (background[start] || seen[start]) continue;
    let cHead = 0; let cTail = 0; seen[start] = 1; component[cTail++] = start;
    while (cHead < cTail) {
      const p = component[cHead++]; const x = p % width; const y = Math.floor(p / width);
      for (const q of [x ? p - 1 : -1, x + 1 < width ? p + 1 : -1, y ? p - width : -1, y + 1 < height ? p + width : -1]) {
        if (q >= 0 && !background[q] && !seen[q]) { seen[q] = 1; component[cTail++] = q; }
      }
    }
    if (cTail >= minComponent) for (let i = 0; i < cTail; i += 1) kept[component[i]] = 1;
  }
  const rgba = Buffer.alloc(n * 4);
  let opaque = 0;
  for (let p = 0; p < n; p += 1) {
    const i = p * 3; const o = p * 4;
    rgba[o] = source.data[i]; rgba[o + 1] = source.data[i + 1]; rgba[o + 2] = source.data[i + 2];
    rgba[o + 3] = kept[p] ? 255 : 0;
    if (rgba[o + 3]) opaque += 1;
  }
  await fs.mkdir(path.dirname(output), { recursive: true });
  await sharp(rgba, { raw: { width, height, channels: 4 } })
    .resize(4096, 4096, { fit: 'fill', kernel: sharp.kernel.lanczos3 })
    .png({ compressionLevel: 9 })
    .toFile(output);
  return { source: `${width}x${height}`, checkerCell: cell, opaquePixels: opaque, transparentPixels: n - opaque };
}

const reports = [];
for (const [species, slot, file] of records) {
  const input = path.join(generatedRoot, file);
  const outDir = path.join(outputRoot, species, 'Finished', slot);
  const output = path.join(outDir, `${slot}-full-redraw-complete-v1-${stamp}.png`);
  const report = await cleanChecker(input, output);
  const meta = await sharp(output).metadata();
  if (meta.width !== 4096 || meta.height !== 4096 || meta.channels !== 4 || !meta.hasAlpha) {
    throw new Error(`${output}: final is not 4096x4096 RGBA`);
  }
  reports.push({ species, slot, input, output, ...report, final: `${meta.width}x${meta.height} RGBA` });
  console.log(JSON.stringify(reports.at(-1)));
}
await fs.writeFile(path.join(outputRoot, '..', '..', '..', '..', 'artifacts', `complete-redraw-batch-${stamp}-report.json`), `${JSON.stringify({ generatedAt: new Date().toISOString(), count: reports.length, records: reports }, null, 2)}\n`);
