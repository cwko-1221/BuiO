// npm postinstall. The local build stays self-contained; only Render uses its persistent cache.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
process.chdir(root);
const env = process.env;
const render = env.RENDER === 'true' && env.RENDER_SERVICE_ID?.startsWith('srv-') &&
  /^[a-f0-9]{40}$/i.test(env.RENDER_GIT_COMMIT || '') && env.npm_lifecycle_event === 'postinstall';
const cache = render && env.XDG_CACHE_HOME && path.isAbsolute(env.XDG_CACHE_HOME) && env.BUIO_BUILD_CACHE !== 'off'
  ? path.join(env.XDG_CACHE_HOME, 'buio-build-v1') : null;
const jobs = ['whiteboard-app/client', 'science-lab-app', 'pet-app', 'portal', 'pokemon-rpg-app'];
const run = (...args) => execFileSync(process.execPath, args, { stdio: 'inherit' });
const npm = (...args) => run(env.npm_execpath, ...args);
const digest = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
function walk(dir, visit, inputs = false) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name))) {
    if (inputs && (['node_modules', 'dist', '.git'].includes(ent.name) || /\.(br|gz)$/.test(ent.name))) continue;
    const file = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(file, visit, inputs);
    else if (ent.isFile()) visit(file);
    else throw Error('Unexpected link in build inputs or cache: ' + file);
  }
}
function fingerprint(job) {
  const hash = createHash('sha256');
  const add = file => hash.update(JSON.stringify([file, digest(file)]));
  const settings = Object.keys(env).filter(k => /^VITE_|^(NODE_ENV|TZ|BROWSERSLIST_ENV|npm_config_user_agent|ORIGINAL_PETS_ONLY)$/.test(k)).sort().map(k => [k, env[k]]);
  hash.update(JSON.stringify([process.version, process.platform, process.arch, settings]));
  const inputs = ['package.json', 'package-lock.json', 'scripts/build-platform.mjs', 'scripts/precompress-assets.mjs',
    ...(job === 'portal' ? ['index.html', 'src', 'pet-app/build-portal.mjs','pet-app/package.json','pet-app/package-lock.json'] : [job])];
  if (job === 'pet-app') inputs.push('scripts/pack-pet-brawl-runtime.mjs','scripts/prune-branded-pets.mjs');
  // Root-level imports outside each Vite project's own source tree.
  if (job === 'portal' || job === 'pet-app') inputs.push('shared/loading.js','shared/loading.css','shared/i18n.js');
  if (job === 'portal') inputs.push('shared/i18n/hub-shell.js','shared/reliable-request.js');
  if (job === 'pet-app') inputs.push('shared/i18n/pet.js');
  if (job === 'whiteboard-app/client' || job === 'portal') inputs.push('shared/classroom-audience-dialog.mjs','shared/classroom-audience-editor.mjs','shared/classroom-audience.css','shared/classroom-audience-dialog.css');
  for (const dir of inputs) {
    if (!fs.statSync(dir).isDirectory()) add(dir);
    else walk(dir, add, true);
  }
  return hash.digest('hex');
}

// Keep the public copy for server-side readers. Vite copies it verbatim unless a plugin repacks it.
function mirror(job, file) {
  if (!['pet-app','pokemon-rpg-app'].includes(job) || !/\.(png|webp|jpg|jpeg|ogg|mp3|wav|glb|avif)$/i.test(file)) return;
  const src = path.join(job, 'public', path.relative(path.join(job, 'dist'), file));
  if (fs.existsSync(src) && fs.lstatSync(src).isFile() && fs.statSync(src).size === fs.statSync(file).size && digest(src) === digest(file)) return src;
}
function restore({dir, key, out, job}) {
  if (!cache || !fs.existsSync(path.join(dir, 'manifest.json'))) return false;
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  if (manifest.key !== key) return false;
  // A partial restore never counts as a hit. Vite empties outDir on a miss.
  const files = manifest.files;
  if (!Array.isArray(files) || !files.some(([name]) => name === 'index.html') ||
      manifest.check !== createHash('sha256').update(JSON.stringify(files)).digest('hex')) return false;
  for (const [name, sum, fromPublic] of files) {
    if (path.isAbsolute(name) || name.split(/[\\/]/).some(p => !p || p === '.' || p === '..')) throw Error('Bad cache path');
    const src = path.join(fromPublic ? path.join(job, 'public') : path.join(dir, 'output'), name);
    if (!fs.lstatSync(src).isFile() || digest(src) !== sum) throw Error('Cache verification failed: ' + name);
    const dest = path.join(out, name);
    fs.mkdirSync(path.dirname(dest), {recursive: true});
    fs.copyFileSync(src, dest, fs.constants.COPYFILE_EXCL);
  }
  return true;
}
function save({dir, key, out, job}) {
  const files = [];
  fs.mkdirSync(cache, {recursive: true});
  const stage = fs.mkdtempSync(path.join(cache, 'writing-'));
  try {
    walk(out, file => {
      const name = path.relative(out, file), fromPublic = Boolean(mirror(job, file));
      files.push([name, digest(file), fromPublic]);
      if (fromPublic) return;
      const dest = path.join(stage, 'output', name);
      fs.mkdirSync(path.dirname(dest), {recursive:true});
      fs.copyFileSync(file, dest);
    });
    const check = createHash('sha256').update(JSON.stringify(files)).digest('hex');
    fs.writeFileSync(path.join(stage, 'manifest.json'), JSON.stringify({key, files, check}));
    fs.rmSync(dir, {recursive: true, force: true});
    fs.renameSync(stage, dir);
  } finally { fs.rmSync(stage, {recursive: true, force: true}); }
}
const builds = [];
for (const job of jobs) {
  const out = job === 'portal' ? 'tmp/portal-dist' : path.join(job,'dist');
  const item = {job, out, dir: cache && path.join(cache,job.replace('/','-'))};
  builds.push(item);
  if (cache) {
    try {
      item.key = fingerprint(job);
      if (!fs.existsSync(out) && restore(item)) {
        console.log('[build] HIT', job);
        item.hit = true;
        continue;
      }
    } catch (error) { console.warn('[build] rebuilding', job, error.message); }
  }
  console.log('[build] BUILD', job);
  if (job === 'portal') {
    // The portal imports Vite from pet-app even when only the portal changed.
    if (!fs.existsSync('pet-app/node_modules/vite/package.json')) npm('--prefix','pet-app','ci','--include=dev','--no-audit','--no-fund');
    npm('run','build:portal');
  } else {
    npm('--prefix',job,'ci','--include=dev','--no-audit','--no-fund');
    npm('--prefix',job,'run','build');
  }
  fs.accessSync(path.join(out, 'index.html'));
}
run('scripts/precompress-assets.mjs', ...builds.filter(b => b.hit).map(b => b.out.replaceAll('\\','/') + '/assets'));
for (const item of builds) {
  if (!item.hit && item.key) {
    try { save(item); } catch (error) { console.warn('[build] cache write skipped', item.job, error.message); }
  }
}
if (render && env.BUIO_DEDUP !== 'off') {
  let bytes = 0, files = 0;
  for (const {job,out} of builds) walk(out, file => {
    const src = mirror(job,file);
    if (!src) return;
    const tmp = file + '.buio-link';
    try {
      if (process.platform === 'win32') fs.linkSync(src, tmp);
      else fs.symlinkSync(path.relative(path.dirname(file), src), tmp);
      fs.renameSync(tmp, file);
      bytes += fs.statSync(src).size;
      files++;
    } catch (error) {
      if (!['EPERM','EXDEV','EACCES','ENOTSUP'].includes(error.code)) throw error;
      console.warn('[build] keeping original copy', file);
    }
  });
  console.log('[build] identical media linked', {files, bytes});
}

if (env.REVIEW_SITE === '1') execFileSync(process.execPath, ['scripts/review-films.cjs'], { stdio: 'inherit' });
