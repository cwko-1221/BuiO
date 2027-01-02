// Read-only checks against the existing public host. No sign-in, cookies or uploads.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const assets = path.join(root, 'pet-app/dist/assets');
const compact = path.join(assets, 'compact-v1');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const model = fs.readdirSync(compact).filter(f => f.endsWith('.glb') && fs.existsSync(path.join(assets, f)))
  .sort((a,b) => fs.statSync(path.join(compact,a)).size - fs.statSync(path.join(compact,b)).size)
  .find(f => fs.statSync(path.join(compact,f)).size !== fs.statSync(path.join(assets,f)).size);
assert.ok(model, 'Build the pet module first');

async function read(route) {
  const response = await fetch('https://app.buioplatform.com' + route, {
    redirect: 'manual', signal: AbortSignal.timeout(15000), headers: {'accept-encoding':'br, gzip'}
  });
  const state = response.headers.get('cf-cache-status');
  console.log(route, response.status, state);
  return { state, status: response.status, bytes: Buffer.from(await response.arrayBuffer()) };
}
async function media(route, local) {
  const first = await read(route);
  assert.equal(first.status, 200);
  const second = await read(route);
  assert.equal(second.status, 200);
  assert.equal(second.state, 'HIT', 'Expected an edge hit for ' + route);
  assert.equal(sha(first.bytes), sha(second.bytes));
  if (local) assert.equal(sha(first.bytes), sha(fs.readFileSync(local)), 'Compare against the deployed revision: ' + route);
}
await media('/pet/assets/' + model, path.join(assets, model));
await media('/pet/assets/' + model + '?quality=compact-v1', path.join(compact, model));
await media('/pokemon-rpg/assets/backdrops/meadow.webp');
await media('/game/images/game/sky-panorama.webp');
for (const [route, status] of [['/api/health',200], ['/pet',302], ['/api/ai-chat/home',401]]) {
  const reply = await read(route);
  assert.equal(reply.status, status);
  assert.ok(['BYPASS','DYNAMIC'].includes(reply.state), 'Unexpected edge state for ' + route);
}
