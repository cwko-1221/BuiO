import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const [root, output] = process.argv.slice(2);
const masters = {
  cat: 'pet-starpatch-cat-1.png',
  dog: 'pet-cloud-ear-dog-1.png',
  pig: 'pet-pudding-pig-1.png',
  rabbit: 'pet-crescent-rabbit-1.png',
  hamster: 'pet-spark-hamster-1.png',
  turtle: 'pet-mossback-turtle-1.png',
  fox: 'pet-leaftail-fox-1.png',
  goat: 'pet-thunderhorn-goat-1.png',
  otter: 'pet-bubble-otter-1.png',
  penguin: 'pet-snowfeather-penguin-1.png',
  seal: 'pet-coral-seal-1.png',
};
// Match companion artifacts and dated backups without accidentally matching
// the `raw` substring inside the normal `redraw` filename.
const excluded = /(?:-layer(?:-|\.)|-dressed(?:-|\.)|-proof(?:-|\.)|-pre(?:-|\d)|-overlay(?:-|\.)|-mask(?:-|\.)|^raw(?:-|\.)|^pre(?:-|\d))/i;
const chooseFinal = (files, species, folder) => {
  const names = files.filter((name) => name.endsWith('.png') && !excluded.test(name));
  const exact = (suffix) => names.find((name) => name.endsWith(suffix));
  return exact('-composed-4096.png')
    ?? exact('-artinbox-4096.png')
    ?? (species === 'cat' && folder === 'face-11' ? exact('-v6-4096.png') : null)
    ?? names.filter((name) => /full-redraw.*4096\.png$/i.test(name)).sort().at(-1)
    ?? null;
};

const results = [];
for (const [species, masterName] of Object.entries(masters)) {
  const speciesRoot = path.join(root, species);
  const masterPath = path.join(speciesRoot, masterName);
  const master = await sharp(masterPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const finished = path.join(speciesRoot, 'Finished');
  const folders = (await fs.readdir(finished, { withFileTypes: true })).filter((entry) => entry.isDirectory());
  for (const entry of folders) {
    const files = await fs.readdir(path.join(finished, entry.name));
    const selected = chooseFinal(files, species, entry.name);
    if (!selected) continue;
    const candidatePath = path.join(finished, entry.name, selected);
    const candidate = await sharp(candidatePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let transparentBodyPixels = null;
    let dimensionsMatch = candidate.info.width === master.info.width && candidate.info.height === master.info.height;
    if (dimensionsMatch && candidate.data.length === master.data.length) {
      transparentBodyPixels = 0;
      for (let i = 0; i < candidate.data.length; i += 4) {
        if (master.data[i + 3] > 0 && candidate.data[i + 3] === 0) transparentBodyPixels += 1;
      }
    }
    const corners = [];
    const width = candidate.info.width;
    const height = candidate.info.height;
    for (const [x, y] of [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1]]) {
      const pixel = await sharp(candidatePath).extract({ left: x, top: y, width: 1, height: 1 }).ensureAlpha().raw().toBuffer();
      corners.push(pixel[3]);
    }
    results.push({ species, slot: entry.name, file: candidatePath, width, height, channels: candidate.info.channels, hasAlpha: candidate.info.channels === 4, dimensionsMatch, corners, transparentBodyPixels, pass: dimensionsMatch && candidate.info.channels === 4 && corners.every((value) => value === 0) && transparentBodyPixels === 0 });
  }
}
const failed = results.filter((result) => !result.pass);
const report = { generatedAt: new Date().toISOString(), masterPolicy: 'locked species master; no transform', totalFinals: results.length, passed: results.length - failed.length, failed: failed.length, results };
await fs.writeFile(output, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ totalFinals: report.totalFinals, passed: report.passed, failed: report.failed, failures: failed }, null, 2));
