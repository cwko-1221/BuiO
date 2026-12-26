// node scripts/platform-art/portraits.mjs : one framing for every pet in the collection. Reads the pets' own pictures, writes pet-app/public/assets/art/portraits/<id>-<hash>.webp and the list of them, pet-app/src/portraits.json.
import fs from 'node:fs'; import { createHash } from 'node:crypto'; import path from 'node:path'; import { createRequire } from 'node:module';
const root = path.resolve(import.meta.dirname, '../..'), require = createRequire(path.join(root, 'package.json')), sharp = require('sharp');
const { catalog } = require('./pet-app/lib/catalog.js'), out = path.join(root, 'pet-app/public/assets/art/portraits'), SIDE = 320, FILL = .84;
const stage = Number(fs.readFileSync(path.join(root, 'pet-app/src/game/petDisplay.ts'), 'utf8').match(/DISPLAY_PET_STAGE\s*=\s*(\d)/)?.[1] ?? 1);
fs.mkdirSync(out, { recursive: true });
const names = {}, before = fs.readdirSync(out);
for (const pet of catalog.pets) {
  const file = path.join(root, 'pet-app/public', pet.art[stage - 1].replace('/pet/', '').replace(/\?.*/, ''));
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), { width: w, height: h } = info;
  const row = new Array(h).fill(0); let left = w, right = 0, top = h, bottom = 0, light = 0, seen = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (data[i + 3] < 40) continue;
    row[y]++; left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); light += .3 * data[i] + .59 * data[i + 1] + .11 * data[i + 2]; seen++; }
  let bw = right - left + 1, bh = bottom - top + 1;
  // A tall figure is shown from the waist up, so that its face is as large as a kitten's.
  const bust = { 'angelic-warrior': true, 'nezuko-kamado': true, 'thunderhorn-goat': false }[pet.id] ?? bh > bw * 1.45; if (bust) { bh = Math.round(Math.max(bh * .5, Math.min(bw * 1.05, bh * .62))); let l = w, r = 0;
    for (let y = top; y < top + bh; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] >= 40) { l = Math.min(l, x); r = Math.max(r, x); } left = l; bw = r - l + 1; }
  // Wide wings may run a little past the frame rather than make the body tiny.
  const scale = Math.min(SIDE * (bust ? .97 : FILL) / bh, SIDE * (bust && bw > bh ? 1.3 : bw > bh * 1.35 ? 1.45 : .94) / bw), dw = Math.round(bw * scale), dh = Math.round(bh * scale);
  let cut = await sharp(file).ensureAlpha().extract({ left, top, width: bw, height: bh }).resize(dw, dh).png().toBuffer();
  const over = Math.max(0, dw - SIDE); if (over) cut = await sharp(cut).extract({ left: Math.floor(over / 2), top: 0, width: SIDE, height: dh }).png().toBuffer();
  const mean = light / seen, lift = mean < 105 ? Math.min(1.45, 105 / Math.max(50, mean)) : 1;
  if (lift > 1) cut = await sharp(cut).modulate({ brightness: lift }).png().toBuffer();
  const picture = await sharp({ create: { width: SIDE, height: SIDE, channels: 4, background: '#0000' } }).composite([{ input: cut, left: Math.round((SIDE - Math.min(dw, SIDE)) / 2), top: bust ? SIDE - dh : Math.round((SIDE - dh) * .62) }]).webp({ quality: 86 }).toBuffer();
  names[pet.id] = `${pet.id}-${createHash('sha256').update(picture).digest('hex').slice(0, 10)}.webp`;
  fs.writeFileSync(path.join(out, names[pet.id]), picture);
}
for (const old of before) if (!Object.values(names).includes(old)) fs.unlinkSync(path.join(out, old));
fs.writeFileSync(path.join(root, 'pet-app/src/portraits.json'), JSON.stringify(names, null, 1) + '\n');
console.log(catalog.pets.length, 'portraits of stage', stage, Math.round(fs.readdirSync(out).reduce((n, f) => n + fs.statSync(path.join(out, f)).size, 0) / 1024), 'KB');
