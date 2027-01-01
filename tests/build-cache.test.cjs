const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');

test('Render restores verified outputs only, isolates changes and keeps published paths', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-cache-test-'));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  const put = (name, value = 'fixture') => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), {recursive:true});
    fs.writeFileSync(file, value);
  };
  const apps = ['pet-app','science-lab-app','pokemon-rpg-app','whiteboard-app/client'];
  const outputs = [...apps.map(app => app + '/dist'), 'tmp/portal-dist'];
  for (const app of ['', ...apps.map(d => d + '/')]) {
    put(app + 'package.json', '{}');
    put(app + 'package-lock.json', '{}');
  }
  for (const name of ['index.html','src/main.js','pet-app/build-portal.mjs','scripts/pack-pet-brawl-runtime.mjs','scripts/prune-branded-pets.mjs',
    'shared/loading.js','shared/loading.css','shared/i18n.js','shared/i18n/hub-shell.js','shared/reliable-request.js',
    'shared/i18n/pet.js','shared/classroom-audience-editor.mjs','shared/classroom-audience-dialog.mjs',
    'shared/classroom-audience.css','shared/classroom-audience-dialog.css']) put(name);
  put('pet-app/public/same.webp', 'same');
  put('pet-app/public/packed.webp', 'source');
  put('scripts/precompress-assets.mjs', '');
  put('scripts/build-platform.mjs', fs.readFileSync(require.resolve('../scripts/build-platform.mjs')));
  put('fake.cjs', [
    "const fs = require('node:fs'), argv = process.argv.slice(2);",
    "if (argv.includes('ci')) process.exit(0);",
    "const out = argv.includes('build:portal') ? 'tmp/portal-dist' : argv[1] + '/dist';",
    "fs.mkdirSync(out,{recursive:true});",
    "fs.writeFileSync(out+'/index.html', 'ok');",
    "fs.writeFileSync(out+'/same.webp', 'same');",
    "fs.writeFileSync(out+'/packed.webp', 'different');"
  ].join('\n'));
  const run = (settings = {}) => {
    for (const out of outputs) fs.rmSync(path.join(root,out), {force:true,recursive:true});
    const log = execFileSync(process.execPath, ['scripts/build-platform.mjs'], {cwd:root, encoding:'utf8',
      env:{...process.env, RENDER:'true', RENDER_SERVICE_ID:'srv-test', RENDER_GIT_COMMIT:'a'.repeat(40),
        npm_lifecycle_event:'postinstall', npm_execpath:path.join(root,'fake.cjs'), XDG_CACHE_HOME:path.join(root,'cache'),
        BUIO_BUILD_CACHE:'on', BUIO_DEDUP:'on', ...settings}});
    assert.equal(fs.readFileSync(path.join(root,'pet-app/dist/packed.webp'),'utf8'), 'different');
    assert.equal(fs.readFileSync(path.join(root,'pet-app/dist/same.webp'),'utf8'), 'same');
    return [...log.matchAll(/\[build\] BUILD ([^\r\n]+)/g)].map(m=>m[1]);
  };
  assert.equal(run().length, 5);
  put('ai-chat-app/routes.js', 'unrelated');
  assert.deepEqual(run(), []);
  put('shared/classroom-audience-editor.mjs', 'new');
  assert.deepEqual(run(), ['whiteboard-app/client', 'portal']);
  put('cache/buio-build-v1/pokemon-rpg-app/output/index.html', 'broken');
  assert.deepEqual(run(), ['pokemon-rpg-app']);
  put('pet-app/public/same.webp', 'changed source');
  assert.deepEqual(run(), ['pet-app']);
  assert.equal(run({VITE_COAST3D_RELEASE:'test-change'}).length, 5);
  // A build with the branded pets must never stand in for one without them.
  assert.ok(run({ORIGINAL_PETS_ONLY:'1'}).includes('pet-app'));
  put('scripts/prune-branded-pets.mjs', 'changed');
  assert.deepEqual(run({ORIGINAL_PETS_ONLY:'1'}), ['pet-app']);
  assert.equal(run({RENDER:''}).length, 5);
});
