// node scripts/life-art/build.mjs [filter] : every model through Blender, four at a time, into pet-app/src/life/models
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), out = path.resolve(here, '../../pet-app/src/life/models');
const blender = process.env.BLENDER ?? 'C:/Program Files/Blender Foundation/Blender 4.5/blender.exe', shards = 5, filter = process.argv[2] ?? 'all';
fs.mkdirSync(out, { recursive: true });
let tris = 0; const heavy = [], bad = [];
await Promise.all(Array.from({ length: shards }, (_, i) => new Promise((ok, no) => {
  const run = spawn(blender, ['-b', '--factory-startup', '--python', path.join(here, 'build.py'), '--', out, filter, `${i}/${shards}`]); let text = '';
  run.stdout.on('data', d => text += d); run.stderr.on('data', d => text += d);
  run.on('close', code => { for (const m of text.matchAll(/PIECE (\S+)\s+(\d+) tris\s+(\d+) KB/g)) { tris += +m[2]; if (+m[2] > 6000) heavy.push(`${m[1]} ${m[2]}`); }
    const failed = text.match(/failed: \[(.*)\]/); if (code || !failed || failed[1]) { bad.push(failed?.[1] ?? 'crash'); console.log(text.split('\n').filter(l => /Error|File "|failed/.test(l)).slice(-24).join('\n')); } ok(); });
  run.on('error', no);
})));
const file = path.join(out, 'spec.json'), spec = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {};
for (const f of fs.readdirSync(out).filter(f => f.endsWith('.part'))) { Object.assign(spec, JSON.parse(fs.readFileSync(path.join(out, f)))); fs.unlinkSync(path.join(out, f)); }
fs.writeFileSync(file, JSON.stringify(Object.fromEntries(Object.entries(spec).sort(([a], [b]) => a.localeCompare(b)))));
console.log({ models: Object.keys(spec).length, built: tris, bad }); if (heavy.length) console.log('over 6000 triangles:', heavy.join(', '));
// The server checks layouts too, so it gets the plain facts it needs about each piece.
const facts = {}; for (const [id, m] of Object.entries(spec)) if (['furniture', 'rug', 'wall'].includes(m.layer)) facts[id] = { fp: m.fp, layer: m.layer, ...(m.small ? { small: 1 } : {}), ...(m.surf ? { surf: m.surf, area: m.surf_area } : {}), ...(m.tall ? { tall: 1 } : {}), cat: m.cat };
fs.writeFileSync(path.resolve(here, '../../pet-app/lib/room-pieces.json'), JSON.stringify(facts) + '\n');
