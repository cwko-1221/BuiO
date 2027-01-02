import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const [species, frames] = process.argv.slice(2);
assert.ok(species && frames, 'Usage: node scripts/pack-3d-pet-sprites.mjs species-id frames-directory');
const require = createRequire(import.meta.url);
const { catalog } = require('../pet-app/lib/catalog.js');
const pet = catalog.pets.find(({ id }) => id === species);
assert.ok(pet, 'Add the species to the released catalogue before packing art');
const root = path.resolve(import.meta.dirname, '../pet-app/public/assets/art');
const spriteDir = path.join(root, 'sprites');
const manifest = JSON.parse(await readFile(path.join(spriteDir, 'manifest.json'), 'utf8'));
assert.equal(manifest.columns, 5);
assert.equal(manifest.rows, 4);
assert.ok(!manifest.petLayouts?.[species], 'Use the layout-specific pipeline for this species');
const { frameWidth, frameHeight, columns, rows } = manifest;
const webp = { quality: 92, alphaQuality: 100 };

const sprites = await Promise.all(Array.from({ length: columns * rows }, async (_, frame) => ({
  input: await sharp(path.join(frames, 'cell_' + String(frame).padStart(2, '0') + '.png'))
    .resize(frameWidth, frameHeight).png().toBuffer(),
  top: Math.floor(frame / columns) * frameHeight,
  left: (frame % columns) * frameWidth,
})));
const atlas = await sharp({ create: { width: columns * frameWidth, height: rows * frameHeight,
  channels: 4, background: '#00000000' } }).composite(sprites).webp(webp).toBuffer();
const portrait = await sharp(path.join(frames, 'portrait.png')).resize(640, 640).webp(webp).toBuffer();

function artFile(url) {
  const prefix = '/pet/assets/art/';
  assert.ok(url.startsWith(prefix), url);
  return path.join(root, url.slice(prefix.length).split('?')[0]);
}

await Promise.all([
  ...pet.art.map(url => writeFile(artFile(url), portrait)),
  ...pet.atlas.map(url => writeFile(artFile(url), atlas)),
]);
// The GLB is the same visual form at each stage. Mark the complete fallback atlas set.
const importedFile = path.join(spriteDir, 'imported.json');
const imported = JSON.parse(await readFile(importedFile, 'utf8'));
imported[species] = { 1: true, 2: true, 3: true, 4: true };
await writeFile(importedFile, JSON.stringify(imported) + '\n');
