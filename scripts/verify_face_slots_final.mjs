import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const slot = process.argv[2];
if (!slot || !/^face-(02|05)$/.test(slot)) throw new Error('usage: node scripts/verify_face_slots_final.mjs face-02|face-05');
const root = 'C:/Users/kochu/Documents/BuiO/pet-app/art-source/imagegen/baked-wearables';
const species = ['cat','dog','pig','rabbit','hamster','turtle','otter','penguin','seal','fox','goat'];
const masters = { cat:'pet-starpatch-cat-1.png', dog:'pet-cloud-ear-dog-1.png', pig:'pet-pudding-pig-1.png', rabbit:'pet-crescent-rabbit-1.png', hamster:'pet-spark-hamster-1.png', turtle:'pet-mossback-turtle-1.png', otter:'pet-bubble-otter-1.png', penguin:'pet-snowfeather-penguin-1.png', seal:'pet-coral-seal-1.png', fox:'pet-leaftail-fox-1.png', goat:'pet-thunderhorn-goat-1.png' };
const stem = `${slot}-full-redraw-final-20260912`;
const results = [];
for (const s of species) {
  const masterFile = path.join(root, s, masters[s]);
  const dir = path.join(root, s, 'Finished', slot);
  const fullFile = path.join(dir, `${stem}.png`), layerFile = path.join(dir, `${stem}-layer.png`);
  const [mm, fm, lm] = await Promise.all([sharp(masterFile).metadata(), sharp(fullFile).metadata(), sharp(layerFile).metadata()]);
  const [m, f, l] = await Promise.all([sharp(masterFile).ensureAlpha().raw().toBuffer(), sharp(fullFile).ensureAlpha().raw().toBuffer(), sharp(layerFile).ensureAlpha().raw().toBuffer()]);
  let unchangedBodyRgbMismatch = 0, maxUnchangedBodyDiff = 0, layerPixels = 0, opaqueLayerPixels = 0;
  for (let i = 0; i < f.length; i += 4) {
    if (l[i + 3] > 0) { layerPixels++; if (l[i + 3] === 255) opaqueLayerPixels++; }
    if (l[i + 3] === 0 && m[i + 3] > 0) {
      const d = Math.max(Math.abs(f[i] - m[i]), Math.abs(f[i + 1] - m[i + 1]), Math.abs(f[i + 2] - m[i + 2]));
      if (d) unchangedBodyRgbMismatch++;
      maxUnchangedBodyDiff = Math.max(maxUnchangedBodyDiff, d);
    }
  }
  results.push({ species:s, full:path.resolve(fullFile), dimensions:`${fm.width}x${fm.height}`, fullChannels:fm.channels, layerChannels:lm.channels, masterDimensions:`${mm.width}x${mm.height}`, unchangedBodyRgbMismatch, maxUnchangedBodyDiff, layerPixels, opaqueLayerPixels, pass: fm.width===4096 && fm.height===4096 && mm.width===4096 && mm.height===4096 && lm.width===4096 && lm.height===4096 && fm.channels===4 && lm.channels===4 && unchangedBodyRgbMismatch===0 });
}
const report = { generatedAt:'2026-09-12', slot, sourceReference:'C:/Users/kochu/Documents/BuiO/art-inbox/wearable-face-1.png', results, allPass:results.every(r=>r.pass) };
const out = `C:/Users/kochu/Documents/BuiO/artifacts/${slot}-full-redraw-final-20260912-audit.json`;
await fs.writeFile(out, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
