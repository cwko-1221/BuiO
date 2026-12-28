import fs from 'node:fs/promises';
import path from 'node:path';
import { brotliCompressSync, gzipSync, constants } from 'node:zlib';
const root = path.resolve(import.meta.dirname, '..');
const folders = ['src', 'shared/i18n', 'report-app/js', 'report-app/css', 'buzzer-app/public', 'science-inquiry-app/public',
  'math-app/public/js', 'math-app/public/css', 'multiplication-app/public/js', 'multiplication-app/public/css',
  'chinese-app/public/js', 'chinese-app/public/css', 'english-app/public/js', 'english-app/public/css',
  'phonics-app/public/js', 'phonics-app/public/css', 'homework-app/public/js', 'homework-app/public/css', 'online-homework-app/public/js', 'online-homework-app/public/css', 'ai-chat-app/public/js', 'ai-chat-app/public/css', 'class-games-app/public/js', 'class-games-app/public/css',
  'arcade-app/public/shell', 'arcade-app/public/games',
  'game-app/public/js', 'game-app/public/css', 'game-hub-app/public/js', 'game-hub-app/public/css',
  'quiz-app/public/js', 'quiz-app/public/css', 'tower-defense-app/public/js', 'tower-defense-app/public/css',
  'whiteboard-app/client/dist/assets', 'science-lab-app/dist/assets', 'pet-app/dist/assets', 'pokemon-rpg-app/dist/assets', 'tmp/portal-dist/assets'];
const petAssets = path.join(root, 'pet-app', 'dist', 'assets') + path.sep;
let files = 0, before = 0, after = 0;
async function writeSidecar(file, bytes, sourceMtime) {
  const existing = await fs.readFile(file).catch(error => { if (error.code === 'ENOENT') return null; throw error; });
  if (!existing?.equals(bytes)) await fs.writeFile(file, bytes);
  const sidecar = await fs.stat(file);
  if (sidecar.mtimeMs < sourceMtime) {
    // Rebuilds can touch a source without changing its bytes.
    await fs.utimes(file, sidecar.atime, new Date(Math.ceil(sourceMtime)));
  }
}
async function compress(file) {
  const petModel = file.startsWith(petAssets) && file.endsWith('.glb');
  if (!petModel && !/\.(js|css|json|svg|wasm)$/.test(file)) return;
  const input = await fs.readFile(file);
  if (input.length < 1024) return;
  let br = brotliCompressSync(input, { params: { [constants.BROTLI_PARAM_QUALITY]: 7 } });
  const sourceMtime = (await fs.stat(file)).mtimeMs;
  const previous = await fs.stat(file + '.br').catch(() => null);
  if (previous && previous.size < br.length && previous.mtimeMs >= sourceMtime) br = await fs.readFile(file + '.br');
  const gz = gzipSync(input, { level: 6 });
  if (br.length < input.length) await writeSidecar(file + '.br', br, sourceMtime);
  if (gz.length < input.length) await writeSidecar(file + '.gz', gz, sourceMtime);
  files++; before += input.length; after += Math.min(input.length, br.length);
}
async function walk(folder) {
  for (const entry of await fs.readdir(folder, { withFileTypes: true }).catch(() => [])) {
    if (entry.name.startsWith('.')) continue;
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) await walk(file); else if (entry.isFile()) await compress(file);
  }
}
// A verified module cache already contains its compressed sidecars.
const restored = new Set(process.argv.slice(2));
for (const folder of folders) if (!restored.has(folder)) await walk(path.join(root, folder));
for (const file of ['shared/i18n.js', 'shared/reliable-request.js', 'shared/math-grading.js', 'shared/loading.js', 'shared/loading.css',
  'node_modules/phaser/dist/phaser.min.js', 'node_modules/exceljs/dist/exceljs.min.js',
  'node_modules/chart.js/dist/chart.umd.js', 'node_modules/jszip/dist/jszip.min.js']) await compress(path.join(root, file));
console.log(JSON.stringify({ files, originalBytes: before, brotliBytes: after }));
