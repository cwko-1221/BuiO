// node mobile-app/artwork/icon.mjs : builds the App's school-crest icon and start picture from
// math-app/public/images/logo.png and puts every size in its place.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const here = import.meta.dirname;
const app = path.join(here, '..');
const root = path.join(app, '..');
const sharp = createRequire(path.join(root, 'package.json'))('sharp');
const crestPath = path.join(root, 'math-app/public/images/logo.png');
if (!fs.existsSync(crestPath)) throw Error('Missing school crest: ' + crestPath);

// Trim transparent margin from the source crest so sizing and optical centering are exact.
const trimmedCrest = await sharp(crestPath).trim().png().toBuffer();

// Fit crest cleanly inside a transparent square canvas (safe padding for iOS rounded mask & launch).
const squareMark = async (size, ratio = 0.80) => {
  const inner = Math.round(size * ratio);
  const fitted = await sharp(trimmedCrest)
    .resize(inner, inner, { fit: 'inside', withoutEnlargement: false, kernel: 'lanczos3' })
    .png()
    .toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: fitted, gravity: 'center' }])
    .png()
    .toBuffer();
};

const wall = (a, b) => Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">` +
  `<defs><radialGradient id="g" cx=".5" cy=".42" r=".75">` +
  `<stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/>` +
  `</radialGradient></defs><rect width="1024" height="1024" fill="url(#g)"/></svg>`
);

const darkWall = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">` +
  `<defs><radialGradient id="bg" cx=".5" cy=".45" r=".75">` +
  `<stop offset="0" stop-color="#1e2d48"/><stop offset="1" stop-color="#0b1322"/>` +
  `</radialGradient><radialGradient id="halo" cx=".5" cy=".5" r=".42">` +
  `<stop offset="0" stop-color="#ffffff" stop-opacity="0.22"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/>` +
  `</radialGradient></defs>` +
  `<rect width="1024" height="1024" fill="url(#bg)"/>` +
  `<rect width="1024" height="1024" fill="url(#halo)"/></svg>`
);

const crest1024 = await squareMark(1024, 0.78);
const launch600 = await squareMark(600, 0.88);
const png = { compressionLevel: 9, palette: false };

// iPhone and iPad: one 1024x1024 opaque RGB PNG for each look (light, dark, tinted).
const set = path.join(app, 'ios/App/App/Assets.xcassets/AppIcon.appiconset');
await sharp(wall('#fffefb', '#f3ead9'))
  .composite([{ input: crest1024 }])
  .flatten({ background: '#fbf4e8' })
  .removeAlpha()
  .png(png)
  .toFile(path.join(set, 'icon-1024.png'));

await sharp(darkWall)
  .composite([{ input: crest1024 }])
  .flatten({ background: '#0b1322' })
  .removeAlpha()
  .png(png)
  .toFile(path.join(set, 'icon-1024-dark.png'));

const tintedCrest = await sharp(crest1024).greyscale().modulate({ brightness: 1.25 }).linear(1.15, 10).png().toBuffer();
await sharp(wall('#2a2a2a', '#0d0d0d'))
  .composite([{ input: tintedCrest }])
  .flatten({ background: '#141414' })
  .greyscale()
  .toColourspace('srgb')
  .removeAlpha()
  .png(png)
  .toFile(path.join(set, 'icon-1024-tinted.png'));

fs.writeFileSync(path.join(set, 'Contents.json'), JSON.stringify({
  images: [
    { filename: 'icon-1024.png', idiom: 'universal', platform: 'ios', size: '1024x1024' },
    { appearances: [{ appearance: 'luminosity', value: 'dark' }], filename: 'icon-1024-dark.png', idiom: 'universal', platform: 'ios', size: '1024x1024' },
    { appearances: [{ appearance: 'luminosity', value: 'tinted' }], filename: 'icon-1024-tinted.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }
  ],
  info: { author: 'xcode', version: 1 }
}, null, 2) + '\n');

// iOS Launch Screen, offline screen, and shared boot fallback mark (all school crest).
const start = path.join(app, 'ios/App/App/Assets.xcassets/LaunchMark.imageset');
fs.mkdirSync(start, { recursive: true });
for (const n of [1, 2, 3]) {
  await sharp(launch600).resize(200 * n, 200 * n).png(png).toFile(path.join(start, `mark@${n}x.png`));
}
fs.writeFileSync(path.join(start, 'Contents.json'), JSON.stringify({
  images: [1, 2, 3].map(n => ({ filename: `mark@${n}x.png`, idiom: 'universal', scale: n + 'x' })),
  info: { author: 'xcode', version: 1 }
}, null, 2) + '\n');

await sharp(launch600).resize(440, 440).png({ compressionLevel: 9, palette: true, quality: 92 }).toFile(path.join(app, 'web/mark.png'));
await sharp(launch600).resize(320, 320).webp({ quality: 90, alphaQuality: 100 }).toFile(path.join(root, 'shared/app-ui/mark.webp'));

// Android launcher icons
const res = path.join(app, 'android/app/src/main/res');
const round = size => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}"/></svg>`);
const full = await fs.promises.readFile(path.join(set, 'icon-1024.png'));
for (const [folder, scale] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
  const to = name => path.join(res, 'mipmap-' + folder, name);
  const size = Math.round(48 * scale);
  const layer = Math.round(108 * scale);
  await sharp(full).resize(size, size).png(png).toFile(to('ic_launcher.png'));
  await sharp(full).resize(size, size).composite([{ input: round(size), blend: 'dest-in' }]).ensureAlpha().png(png).toFile(to('ic_launcher_round.png'));
  const inner = Math.round(layer * 0.62);
  const fg = await squareMark(layer, 0.62);
  await sharp(fg).png(png).toFile(to('ic_launcher_foreground.png'));
}
console.log('School-crest icon and launch pictures written.');
