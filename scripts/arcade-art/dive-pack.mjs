// node scripts/arcade-art/dive-pack.mjs : drawn sprites -> the atlases 深海尋寶隊 loads
import path from 'node:path'; import sharp from 'sharp';
import { pack } from './pack.mjs';
const beds = ['coral', 'kelp', 'wreck', 'abyss', 'temple'], art = path.resolve('arcade-app/art/dive');
// Distant rock: the same shapes, small, soft and grey, so the page can give them the colour of the water.
await Promise.all(beds.flatMap(bed => ['wall', 'ledge', 'shelf', 'boulder'].map(async shape => {
  const { data, info } = await sharp(path.join(art, `rock-${bed}-${shape}.png`)).resize({ width: bed === 'wreck' ? 200 : 220 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) { const v = Math.min(255, 186 + (data[i] * .3 + data[i + 1] * .59 + data[i + 2] * .11) * .32); data[i] = data[i + 1] = data[i + 2] = v; }
  const soft = await sharp(data, { raw: info }).extend({ top: 14, bottom: 14, left: 14, right: 14, background: { r: 190, g: 190, b: 190, alpha: 0 } }).png().toBuffer(); await sharp(soft).blur(1.3).png().toFile(path.join(art, `far-${bed}-${shape}.png`));
})));
console.log(await pack('dive', {
  ...Object.fromEntries(beds.map(bed => ['rock-' + bed, [new RegExp(`^rock-${bed}-`)]])), far: [/^far-/],
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].map(i => ['hero-' + i, [new RegExp(`^hero-${i}-`)]])),
  crew: [/^sub-/], fx: [/^(fx|arm|gold|drone|fish)-/, 'guardian-hand', 'guardian-fist'], life: [/^(jelly|puffer|puff|puffed|barracuda|squid|angler|eel|shark|turtle|moray|mine)-/], whale: [/^whale-/], giant: [/^giant-/],
  crab: [/^crab-/], octopus: [/^octopus-/], guardian: [/^guardian-(?!hand|fist)/],
  decor: [/^(decor|tuft)-/], loot: [/^(item|relic|ui|chest|hoard|card)-/],
}, { tone: { 'item-coin': { brightness: 1.3, saturation: 1.15 }, ...Object.fromEntries([0, 1, 2, 3].map(k => ['gold-' + k, { brightness: 1.35, saturation: 1.2 }])) }, scale: { '^decor-(ship-red|ship-blue|bow|mast|statue|column|kelp)$': .8, '^(chest|card|tuft)': .8, '^crab-': .85, '^octopus-': .8, '^whale-': .86, '^giant-(shut|a|b|open)$': .72 } }));
