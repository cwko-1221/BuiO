// node mobile-app/artwork/icon.mjs : draws the App's icon and start picture in Blender (graphics card) and puts
// every size in its place. The pictures are kept in the project, so this is run only to change them.
import { spawnSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const here = import.meta.dirname, app = path.join(here, '..'), sharp = createRequire(path.join(app, '../package.json'))('sharp');
const blender = process.env.BLENDER ?? 'C:/Program Files/Blender Foundation/Blender 4.5/blender.exe';
const draw = (name, size, ...more) => { const file = path.join(here, name); if (process.argv.includes('--draw') || !fs.existsSync(file)) { const run = spawnSync(blender, ['-b', '--factory-startup', '--python', path.join(here, 'icon.py'), '--', file, String(size), '256', ...more], { encoding: 'utf8' }); if (run.status !== 0 || !fs.existsSync(file)) throw Error(run.stdout + run.stderr); } return file; };
const mark = draw('mark-icon.png', 1024), whole = draw('mark-whole.png', 900, 'whole');
const wall = (a, b) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><defs><radialGradient id="g" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs><rect width="1024" height="1024" fill="url(#g)"/></svg>`);
const icon = background => sharp(background).composite([{ input: mark }]).flatten({ background: '#0b7276' }).removeAlpha();
const png = { compressionLevel: 9, palette: false };

// iPhone and iPad: one picture for each look, from which Xcode makes all sizes
const set = path.join(app, 'ios/App/App/Assets.xcassets/AppIcon.appiconset');
await icon(wall('#1a9296', '#075e61')).png(png).toFile(path.join(set, 'icon-1024.png'));
await icon(wall('#17383b', '#0a1a1c')).png(png).toFile(path.join(set, 'icon-1024-dark.png'));
await sharp(await icon(wall('#2b2b2b', '#0d0d0d')).png().toBuffer()).greyscale().toColourspace('srgb').png(png).toFile(path.join(set, 'icon-1024-tinted.png'));
fs.writeFileSync(path.join(set, 'Contents.json'), JSON.stringify({ images: [
  { filename: 'icon-1024.png', idiom: 'universal', platform: 'ios', size: '1024x1024' },
  { appearances: [{ appearance: 'luminosity', value: 'dark' }], filename: 'icon-1024-dark.png', idiom: 'universal', platform: 'ios', size: '1024x1024' },
  { appearances: [{ appearance: 'luminosity', value: 'tinted' }], filename: 'icon-1024-tinted.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }
], info: { author: 'xcode', version: 1 } }, null, 2) + '\n');

// the start screen
const start = path.join(app, 'ios/App/App/Assets.xcassets/LaunchMark.imageset'); fs.mkdirSync(start, { recursive: true });
for (const n of [1, 2, 3]) await sharp(whole).resize(200 * n).png(png).toFile(path.join(start, `mark@${n}x.png`));
fs.writeFileSync(path.join(start, 'Contents.json'), JSON.stringify({ images: [1, 2, 3].map(n => ({ filename: `mark@${n}x.png`, idiom: 'universal', scale: n + 'x' })), info: { author: 'xcode', version: 1 } }, null, 2) + '\n');
await sharp(whole).resize(440).png({ compressionLevel: 9, palette: true, quality: 90 }).toFile(path.join(app, 'web/mark.png'));

// Android
const res = path.join(app, 'android/app/src/main/res'), round = size => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}"/></svg>`);
const full = await icon(wall('#1a9296', '#075e61')).png().toBuffer();
for (const [folder, scale] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
  const to = name => path.join(res, 'mipmap-' + folder, name), size = 48 * scale, layer = 108 * scale;
  await sharp(full).resize(size).png(png).toFile(to('ic_launcher.png'));
  await sharp(full).resize(size).composite([{ input: round(size), blend: 'dest-in' }]).ensureAlpha().png(png).toFile(to('ic_launcher_round.png'));
  // the outer sixth of this layer can be cut off by the phone's own icon shape
  const inner = Math.round(layer * .66), edge = Math.floor((layer - inner) / 2);
  await sharp(whole).resize(inner).extend({ top: edge, left: edge, right: layer - inner - edge, bottom: layer - inner - edge, background: '#0000' }).png(png).toFile(to('ic_launcher_foreground.png'));
}
console.log('Icon and start pictures written.');
