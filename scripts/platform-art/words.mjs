// node scripts/platform-art/words.mjs [words] [folder] [size] : draws the Phonics Express word pictures in Blender and packs them into phonics-app/public/words
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { createRequire } from 'node:module'; import sharp from 'sharp';
const here = import.meta.dirname, out = path.resolve(here, '../..', process.argv[3] ?? 'phonics-app/public/words'), temp = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-words-')), { LEVELS } = createRequire(import.meta.url)('../../phonics-app/data/curriculum.js');
const blender = process.env.BLENDER ?? 'C:/Program Files/Blender Foundation/Blender 4.5/blender.exe', names = process.argv[2]?.split(',') ?? LEVELS.flatMap(level => level.words.map(word => word.id));
fs.mkdirSync(out, { recursive: true }); let bad = 0;
const draw = part => new Promise(done => { const run = spawn(blender, ['-b', '--factory-startup', '--python', path.join(here, 'words.py'), '--', temp, part.join(','), process.env.ART_SAMPLES ?? '64']);
  for (const s of [run.stdout, run.stderr]) s.on('data', d => { for (const l of String(d).split('\n')) { if (/FAILED|Error/.test(l)) console.log(l.trim()); if (/FAILED/.test(l)) bad++; } }); run.on('close', done); });
await Promise.all([0, 1].map(k => names.filter((_, i) => i % 2 === k)).filter(part => part.length).map(draw));
let kb = 0; for (const f of fs.readdirSync(temp)) { const to = path.join(out, f.replace('.png', '.webp')); await sharp(path.join(temp, f)).resize(Number(process.argv[4]) || 256).webp({ quality: 86 }).toFile(to); kb += fs.statSync(to).size / 1024; }
fs.rmSync(temp, { recursive: true, force: true }); console.log(names.length - bad, 'pictures,', Math.round(kb), 'KB'); process.exit(bad ? 1 : 0);
