// node scripts/life-art/faces.mjs [filter] : the residents' portraits for lists and letters, drawn by the game's own engine.
// Needs the development server: npx vite --port 5199 (in pet-app)
import { createHash } from 'node:crypto'; import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), sharp = require('sharp'), root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../pet-app');
const { FOLK } = await import(pathToFileURL(path.join(root, 'lib/life-data.mjs'))), out = path.join(root, 'public/assets/art/life'), filter = process.argv[2], list = path.join(root, 'lib/life-art.json'), names = JSON.parse(fs.readFileSync(list));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] }), page = await browser.newPage(); page.on('pageerror', e => console.log(e.message));
await page.goto('http://localhost:5199/pet/life-lab.html?only=sign'); await page.waitForFunction('window.__done', null, { timeout: 60000 }); let bytes = 0;
for (const who of Object.keys(FOLK).filter(id => !filter || id.includes(filter))) {
  const id = 'folk-' + who, data = await page.evaluate(id => window.__face(id, 288), who), picture = await sharp(Buffer.from(data.split(',')[1], 'base64')).resize(144, 144, { kernel: 'lanczos3' }).webp({ quality: 82, alphaQuality: 90 }).toBuffer(), hash = createHash('sha256').update(picture).digest('hex').slice(0, 10);
  if (names[id]) fs.rmSync(path.join(out, `${id}-${names[id]}.webp`), { force: true }); names[id] = hash; fs.writeFileSync(path.join(out, `${id}-${hash}.webp`), picture); bytes += picture.length;
}
fs.writeFileSync(list, JSON.stringify(Object.fromEntries(Object.entries(names).sort())) + '\n'); await browser.close(); console.log('portraits', Math.round(bytes / 1024), 'KB');
