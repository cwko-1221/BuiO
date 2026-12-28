// Only the disposable Render checkout. Never enumerate arbitrary untracked files:
// public/, src/, dist/, runtime manifests and build tests must stay intact.
import { lstat, realpath, rm } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = await realpath(resolve(import.meta.dirname, '..'));
const excluded = [
  'pet-app/art-source',
  'pet-app/park-3d-qa',
  'science-lab-app/art-source',
  'quiz-app/art-source',
  'arcade-app/art',
  'artifacts',
  'UserskochuAppDataLocalTempc01-base-zoom.png',
  'UserskochuAppDataLocalTempc01-r2-layer-zoom.png',
];

const env = process.env;
if (env.RENDER === 'true' && env.RENDER_SERVICE_ID?.startsWith('srv-') &&
    /^[0-9a-f]{40}$/i.test(env.RENDER_GIT_COMMIT || '') &&
    env.npm_lifecycle_event === 'preinstall' && await realpath('.') === root) {
  for (const entry of excluded) {
    const target = resolve(root, entry);
    const stat = await lstat(target, { throwIfNoEntry: false }).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (!stat) continue;
    if (stat.isSymbolicLink() || await realpath(target) !== target) {
      throw new Error('Refusing to follow a link in ' + entry);
    }
    await rm(target, { recursive: stat.isDirectory() });
    console.log('[render-prune] excluded ' + entry);
  }
}
