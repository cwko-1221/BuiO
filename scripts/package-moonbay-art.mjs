import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { packEmbeddedGlb } from './lib/pack-embedded-glb.mjs';

const app = new URL('../pet-app/', import.meta.url);
const art = new URL('src/coast/assets/', app);
await mkdir(art, { recursive: true });
const original = await readFile(new URL('art-source/moonbay/environment-concept.png', app));
const painting = await sharp(original).webp({ lossless: true, effort: 6 }).toBuffer();
await writeFile(new URL('moonbay.webp', art), painting);

// Retain the original vertices, skin weights, joints and animation tracks.
// Only embedded material images need a smaller resolution for the walking camera.
for (const name of ['blue', 'blue-puppy', 'goat', 'golden-pup', 'hamster', 'kitten', 'panda', 'penguin', 'pig', 'rabbit', 'seal', 'star-cat', 'turtle']) {
  const source = await readFile(new URL('park-3d-qa/tripo-' + name + '-rig.glb', app));
  const {gltf,bytes}=await packEmbeddedGlb(source);
  assert.ok(gltf.skins.length && ['Idle', 'Walk'].every(clip => gltf.animations.some(a => a.name === clip)));
  await writeFile(new URL(name + '.glb', art),bytes);
  console.log(name, bytes.length, 'bytes', gltf.animations.map(a => a.name).join('/'));
}
