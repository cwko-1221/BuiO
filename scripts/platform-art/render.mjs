// node scripts/platform-art/render.mjs [names] : draws the module pictures in Blender (graphics card) and packs them into shared/art
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import sharp from 'sharp';
const here = path.dirname(fileURLToPath(import.meta.url)), out = path.resolve(here, '../../shared/art'), temp = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-art-'));
const blender = process.env.BLENDER ?? 'C:/Program Files/Blender Foundation/Blender 4.5/blender.exe';
const all = 'math,science-lab,science-inquiry,online-homework,ai-chat,class-games,homework,phonics,pet,game,buzzer,multiplication-checklist,whiteboard,report,chinese,english,climb,tower-defense,quiz,school@wide,school@tall,school@login,math@hero,science-lab@hero,phonics@hero,game@hero,online-homework@hero,homework@hero,report@hero';
fs.mkdirSync(out, { recursive: true });
const run = spawn(blender, ['-b', '--factory-startup', '--python', path.join(here, 'render.py'), '--', temp, process.argv[2] ?? all, process.env.ART_SAMPLES ?? '128']);
let bad = 0; for (const s of [run.stdout, run.stderr]) s.on('data', d => { for (const l of String(d).split('\n')) if (/SHOT|FAILED|Error/.test(l)) { console.log(l.trim()); if (/FAILED/.test(l)) bad++; } });
await new Promise(done => run.on('close', done)); let kb = 0;
for (const f of fs.readdirSync(temp)) { const to = path.join(out, f.replace('.png', '.webp')); await sharp(path.join(temp, f)).resize({ width: f.includes('-') && /-(hero|tall|wide|login)\.png$/.test(f) ? undefined : 800 }).webp({ quality: 84, smartSubsample: true }).toFile(to); kb += fs.statSync(to).size / 1024; }
fs.rmSync(temp, { recursive: true, force: true }); console.log(Math.round(kb), 'KB'); process.exit(bad ? 1 : 0);
