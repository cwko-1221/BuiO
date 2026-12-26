import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import sharp from 'sharp';

// Normalization only: never fabricates frames, removes a checkerboard, warps
// limbs, mirrors directions or generates animation from a static illustration.
const [source, kind, id, columnsArg = '8'] = process.argv.slice(2);
assert(source && ['trainers', 'pokemon'].includes(kind) && /^[a-z0-9-]+$/.test(id),
  'Usage: node scripts/import-pokemon-walk-atlas.mjs SOURCE trainers|pokemon ID [columns]');
const columns = Number(columnsArg), rows = 4, targetCell = 256;
assert(Number.isInteger(columns) && columns >= 4 && columns <= 12);
const root = path.resolve(import.meta.dirname, '..');
const dest = path.join(root, 'pokemon-rpg-app/public/assets/overhaul', kind);
const qa = path.join(root, 'artifacts/pokemon-rpg-art-overhaul', kind, id);
await fs.mkdir(dest, { recursive: true });
await fs.mkdir(qa, { recursive: true });
const bytes = await fs.readFile(source);
const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
assert(info.width % columns === 0 && info.height % rows === 0, 'Source dimensions must divide into exact cells');
const cw = info.width / columns, ch = info.height / rows;
let ux0 = cw, uy0 = ch, ux1 = 0, uy1 = 0;
const frames = [], hashes = new Set();
for (let row = 0; row < rows; row++) {
  for (let col = 0; col < columns; col++) {
    const raw = await sharp(bytes).extract({ left: col * cw, top: row * ch, width: cw, height: ch })
      .ensureAlpha().raw().toBuffer();
    let x0 = cw, y0 = ch, x1 = 0, y1 = 0, visible = 0, clear = 0, edge = 0;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const a = raw[(y * cw + x) * 4 + 3];
      if (a < 8) clear++;
      if (a > 24) {
        visible++; x0 = Math.min(x0, x); y0 = Math.min(y0, y);
        x1 = Math.max(x1, x); y1 = Math.max(y1, y);
        if (x === 0 || x === cw - 1 || y === 0 || y === ch - 1) edge++;
      }
    }
    assert(visible > cw * ch * .02, `Empty frame ${row}:${col}`);
    assert(clear > cw * ch * .12, `No genuine transparent background in ${row}:${col}`);
    assert(edge === 0, `Clipped silhouette / boundary contamination in ${row}:${col}`);
    const hash = crypto.createHash('sha256').update(raw).digest('hex');
    assert(!hashes.has(hash), `Duplicate frame ${row}:${col}`); hashes.add(hash);
    ux0 = Math.min(ux0, x0); uy0 = Math.min(uy0, y0);
    ux1 = Math.max(ux1, x1); uy1 = Math.max(uy1, y1);
    frames.push({ row, col, bounds: [x0, y0, x1, y1], visible, transparent: clear, sha256: hash });
  }
}
const cropW = ux1 - ux0 + 1, cropH = uy1 - uy0 + 1;
const scale = Math.min(218 / cropW, 220 / cropH);
const w = Math.round(cropW * scale), h = Math.round(cropH * scale);
const composites = [];
for (const { row, col } of frames) {
  const input = await sharp(bytes).extract({ left: col * cw + ux0, top: row * ch + uy0,
    width: cropW, height: cropH }).resize(w, h).png().toBuffer();
  composites.push({ input, left: col * targetCell + Math.round((targetCell - w) / 2),
    top: row * targetCell + 236 - h });
}
const out = path.join(dest, `${id}-walk-candidate.webp`);
await sharp({ create: { width: columns * targetCell, height: rows * targetCell,
  channels: 4, background: '#00000000' } }).composite(composites).webp({ lossless: true }).toFile(out);
const report = { id, kind, status: 'candidate-awaiting-visual-review', source: path.resolve(source),
  sourceSha256: crypto.createHash('sha256').update(bytes).digest('hex'), output: out,
  columns, rows, cellWidth: targetCell, cellHeight: targetCell, fps: 10, idleFrame: 0,
  sharedSourceCrop: [ux0, uy0, cropW, cropH], sharedScale: scale, frames };
await fs.writeFile(path.join(qa, 'geometry.json'), JSON.stringify(report, null, 2));
await sharp(out).resize(columns * 144, rows * 144).flatten({ background: '#d9e9df' })
  .png().toFile(path.join(qa, 'contact-sheet.png'));
const dataUrl = `data:image/webp;base64,${(await fs.readFile(out)).toString('base64')}`;
await fs.writeFile(path.join(qa, 'animation.html'), `<!doctype html><meta charset="utf-8"><title>${id} walk review</title>
<style>body{background:#18382f;color:#f7efd9;font:16px sans-serif}main{display:flex;gap:24px}canvas{background:#d9e9df;image-rendering:auto}label{display:block;margin:16px}h1{font-size:22px}</style>
<h1>${id} — candidate, visual approval pending</h1><label><input id="play" type="checkbox" checked> Animate all directions · 10 fps</label><main></main>
<script>const img=new Image();img.src='${dataUrl}';const dirs=['down','up','left','right'];const contexts=dirs.map(d=>{const s=document.createElement('section');s.innerHTML='<p>'+d+'</p><canvas width="256" height="256"></canvas>';document.querySelector('main').append(s);return s.querySelector('canvas').getContext('2d')});let f=0;setInterval(()=>{if(!img.complete)return;contexts.forEach((c,r)=>{c.clearRect(0,0,256,256);c.drawImage(img,f*256,r*256,256,256,0,0,256,256)});if(document.querySelector('#play').checked)f=(f+1)%${columns}},100);</script>`);
console.log(JSON.stringify({ output: out, review: qa, status: report.status, columns, frames: frames.length }));
