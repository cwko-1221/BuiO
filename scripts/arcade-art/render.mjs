// node scripts/arcade-art/render.mjs <game> [name pattern] : draws a game's sprites in Blender into arcade-app/art/<game> (not shipped; pack.mjs builds what the game loads)
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), [game, only = 'all'] = process.argv.slice(2), out = path.resolve(here, '../../arcade-app/art', game); fs.mkdirSync(out, { recursive: true });
const run = spawn(process.env.BLENDER ?? 'C:/Program Files/Blender Foundation/Blender 4.5/blender.exe', ['-b', '--factory-startup', '--python', path.join(here, 'sprite.py'), '--', game, out, only, process.env.ART_SAMPLES ?? '64']);
let done = 0, bad = 0, tail = ''; for (const s of [run.stdout, run.stderr]) s.on('data', d => { tail += d; const lines = tail.split('\n'); tail = lines.pop(); for (const l of lines) if (l.startsWith('SHOT')) done++; else if (/FAILED|Error|line \d+, in/.test(l)) { console.log(l.trim()); if (l.startsWith('FAILED')) bad++; } });
await new Promise(end => run.on('close', end)); console.log(`${done} drawn, ${bad} failed`); process.exit(bad ? 1 : 0);
