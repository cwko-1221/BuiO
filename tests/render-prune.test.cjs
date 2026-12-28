const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

test('only Render preinstall excludes authoring files, keeping runtime and build inputs', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-prune-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = ['pet-app/art-source', 'pet-app/park-3d-qa', 'science-lab-app/art-source',
    'quiz-app/art-source', 'arcade-app/art', 'artifacts'];
  const kept = ['pet-app/public/assets/art', 'pet-app/src', 'pet-app/dist', 'pet-app/tests',
    'arcade-app/public/games/ink/assets', 'science-lab-app/public', 'tmp/portal-dist', 'data'];
  const marker = dir => path.join(root, dir, 'fixture');
  for (const dir of [...source, ...kept]) {
    fs.mkdirSync(path.join(root, dir), { recursive: true });
    fs.writeFileSync(marker(dir), 'keep');
  }
  fs.mkdirSync(path.join(root, 'scripts'));
  const script = path.join(root, 'scripts/render-prune.mjs');
  fs.copyFileSync(require.resolve('../scripts/render-prune.mjs'), script);
  const env = { ...process.env, RENDER: 'true', RENDER_SERVICE_ID: 'srv-test',
    RENDER_GIT_COMMIT: 'a'.repeat(40), npm_lifecycle_event: 'preinstall' };
  const run = (overrides = {}) => execFileSync(process.execPath, [script], { cwd: root, env: { ...env, ...overrides } });
  for (const key of ['RENDER', 'RENDER_SERVICE_ID', 'RENDER_GIT_COMMIT', 'npm_lifecycle_event']) {
    run({ [key]: '' });
    for (const dir of source) assert.ok(fs.existsSync(marker(dir)), dir);
  }
  run();
  run();
  for (const dir of source) assert.ok(!fs.existsSync(marker(dir)), dir);
  for (const dir of kept) assert.equal(fs.readFileSync(marker(dir), 'utf8'), 'keep');
});
