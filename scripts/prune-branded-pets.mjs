// node scripts/prune-branded-pets.mjs [--check] [published folder]
// With ORIGINAL_PETS_ONLY=1, removes the pictures of the branded pets, and of the
// skills only they use, from a published pet build. The source art is untouched.
// With --check (the last step of the build) it changes nothing, and fails if any
// published file still names one of them.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ALL_FIGHTERS } from '../pet-app/lib/brawl/catalog.mjs';
import { findBranded, withoutBranded } from '../pet-app/lib/branded-pets-build.mjs';

const { BRANDED_PET_IDS, isBrandedArt, originalPetsOnly } = createRequire(import.meta.url)('../pet-app/lib/branded-pets.cjs');
const root = path.resolve(import.meta.dirname, '..');
const check = process.argv[2] === '--check';
const dist = path.resolve(process.argv[check ? 3 : 2] || path.join(root, 'pet-app/dist'));
if (!originalPetsOnly()) {
  console.log('[branded pets] kept: ORIGINAL_PETS_ONLY is not 1');
} else if (check) {
  const { files, found } = await findBranded(dist);
  if (found.length) throw Error('Names of the branded pets are still published:\n' + found.join('\n'));
  console.log('[branded pets] none named in', files, 'published files');
} else {
  const art = path.join(dist, 'assets/art');
  if (art === path.join(root, 'pet-app/public/assets/art')) throw Error('Refusing to remove source art');
  const manifestPath = path.join(art, 'brawl/manifest.json');
  const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
  const skills = branded => new Set(ALL_FIGHTERS.filter(f => BRANDED_PET_IDS.has(f.id) === branded).flatMap(f => f.skills.map(k => k.kind)));
  const kept = skills(false), files = new Set();
  for (const kind of skills(true)) {
    const fx = manifest.skillFx?.[kind];
    if (!fx || kept.has(kind)) continue;
    files.add(path.basename(fx.url));
    delete manifest.skillFx[kind];
  }
  for (const group of ['fighters', 'fighterSkillAnimations', 'fighterAttackAnimations']) {
    for (const id of BRANDED_PET_IDS) delete manifest[group]?.[id];
  }
  // A picture still used by an original pet stays, whatever its name.
  const used = JSON.stringify(manifest);
  let removed = 0, bytes = 0;
  for (const entry of await fs.readdir(art, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    if (!isBrandedArt(entry.name) && !files.has(entry.name.replace(/\.(?:br|gz)$/, ''))) continue;
    if (used.includes('/' + entry.name + '"')) throw Error('Still used by an original pet: ' + entry.name);
    const file = path.join(entry.parentPath, entry.name);
    bytes += (await fs.stat(file)).size;
    await fs.rm(file);
    removed++;
  }
  if (!removed) console.log('[branded pets] already clean');
  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  // Sizes and movements measured for the pictures are listed by pet as well.
  for (const entry of await fs.readdir(dist, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    const file = path.join(entry.parentPath, entry.name), before = JSON.parse(await fs.readFile(file, 'utf8')), after = JSON.stringify(withoutBranded(before));
    if (after !== JSON.stringify(before)) await fs.writeFile(file, after);
  }
  console.log('[branded pets]', JSON.stringify({ removed, megabytes: Math.round(bytes / 1e5) / 10 }));
}
