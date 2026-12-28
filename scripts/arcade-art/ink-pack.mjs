// node scripts/arcade-art/ink-pack.mjs : drawn sprites -> the atlases and floors 墨彩大作戰 loads
import fs from 'node:fs'; import sharp from 'sharp'; import { createRequire } from 'node:module'; import { pack } from './pack.mjs';
const { MAPS } = createRequire(import.meta.url)('../../arcade-app/server/games/ink-rules.js'), out = 'arcade-app/public/games/ink/assets/';
const kinds = id => [...new Set(MAPS[id].things.map(([kind]) => 'prop-' + kind))];
console.log(await pack('ink', { hero: [/^hero-/], gear: [/^(pack|spray|cannon|roller|brush)-/], ...Object.fromEntries(Object.keys(MAPS).map(id => ['props-' + id, kinds(id)])), things: [/^(cloud|blot|clot|mover|pad|base|item)-?/], king: [/^king/], ui: [/^ui-/] }, { scale: { '^hero': .9, '^(pack|spray|cannon|roller|brush)-': .72, '^base': .8, '^item': .8, '^cloud': .8 }, quality: 84 }));
const floor = id => fs.writeFileSync(out + `floor-${id}.json`, JSON.stringify({ frames: {}, meta: { size: { w: 2880, h: 1800 } } }));
for (const id of Object.keys(MAPS)) { floor(id); await sharp(`arcade-app/art/ink/floor-${id}.png`).flatten({ background: '#c0b8c8' }).webp({ quality: 78, effort: 5 }).toFile(out + `floor-${id}.webp`); console.log(id, Math.round(fs.statSync(out + `floor-${id}.webp`).size / 1024) + ' KB'); }
