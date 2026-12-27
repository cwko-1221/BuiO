// The net comes out only for a creature at the pet's own height: not while a flying pet passes high over it.
// BUIO_NET_DIST: a pet app built with VITE_COAST3D_PREVIEW=1 (otherwise one is built). BUIO_NET_SHOTS: a folder for pictures.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { chromium } from 'playwright';
import { tabsInView } from './lib/tabs-in-view.mjs';

const root = path.resolve(import.meta.dirname, '..'), temp = await mkdtemp(path.join(os.tmpdir(), 'buio-net-')), dist = process.env.BUIO_NET_DIST || path.join(temp, 'dist'), shots = process.env.BUIO_NET_SHOTS;
if (!process.env.BUIO_NET_DIST) assert.equal(spawnSync(process.execPath, [path.join(root, 'pet-app/node_modules/vite/bin/vite.js'), 'build', '--outDir', dist, '--emptyOutDir'], { cwd: path.join(root, 'pet-app'), env: { ...process.env, VITE_COAST3D_PREVIEW: '1' } }).status, 0);
const petId = randomUUID(), fixture = path.join(temp, 'db.json');
await writeFile(fixture, JSON.stringify({ users: [{ studentid: 'N1', name: '小明', classname: '2A', role: 'student', language: 'zh-HK', passwordhash: bcrypt.hashSync('fixture', 4) }],
  petInstances: [{ petId, studentId: 'N1', speciesId: process.env.BUIO_NET_PET || 'ice-dragon', xp: 0, stage: 1, dailyXp: 0, dailyXpDate: '', equippedSkills: [], equippedWearables: [] }] }));
const free = net.createServer().listen(0, '127.0.0.1'); await once(free, 'listening'); const port = free.address().port; await new Promise(done => free.close(done)); const baseURL = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['server.js'], { cwd: root, windowsHide: true, stdio: 'ignore', env: { ...process.env, NODE_ENV: 'development', PORT: String(port), BUIO_JSON_DB_FILE: fixture, PET_APP_DIST_DIR: dist, MOCK_AUTH: '0', SUPABASE_DB_URL: '', DATABASE_URL: '' } });
let browser, failed = 0; const check = (ok, name, seen) => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', name, JSON.stringify(seen)); };
try {
  for (const end = Date.now() + 60000; ; await new Promise(r => setTimeout(r, 150))) { if (await fetch(baseURL + '/health/live').then(r => r.ok, () => false)) break; assert.ok(Date.now() < end, 'server'); }
  browser = tabsInView(await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist', '--enable-gpu'] }));
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 800 }, baseURL }), post = (url, data, key) => ctx.request.post(url, { data, headers: key ? { 'Idempotency-Key': key } : {} });
  assert.equal((await post('/api/auth/login', { studentId: 'N1', password: 'fixture' })).status(), 200);
  await post('/api/pet/activate', { petId }, 'activate-n1'); await post('/api/pet/life', { id: 'town-guide-heard', actions: [{ kind: 'begin' }] });
  const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/pet'); await page.getByRole('button', { name: '海岸小鎮', exact: true }).click(); await page.locator('.moonbay[data-ready="true"]').waitFor({ timeout: 120000 });
  await page.waitForFunction(() => window.__moonbay3dView.life?.bugs.some(b => b.prop), null, { timeout: 20000 });
  // One butterfly over open ground, kept there; the pet is held at each height above it in turn.
  const at = (up, { flying = up > 0, speed = false } = {}) => page.evaluate(async ({ up, flying, speed }) => {
    const v = window.__moonbay3dView, { life, walk } = v, n = window.__net ??= (() => { const p = walk.position(); return { x: p.x, z: p.z, floor: v.floorAt(p.x, p.z) }; })();
    const bug = window.__bug ??= life.bugs[0]; if (!life.bugs.includes(bug)) return { gone: true };
    life.bugs = [bug]; life.critters = async () => {}; const seen = { net: 0, frames: 0, label: null, state: bug.state }, end = performance.now() + 1100;
    Object.assign(bug, { state: 'fly', where: 'flower', hx: n.x + .9, hz: n.z, hy: v.floorAt(n.x + .9, n.z) + .5 });
    const first = performance.now(); let k = 0;
    while (performance.now() < end) {
      if (up > 0 || !k++) walk.place(n.x + (speed ? Math.sin(performance.now() / 90) * 1.5 : 0), n.floor + up, n.z, { flying });
      await new Promise(requestAnimationFrame);
      if (performance.now() - first > 350) { seen.frames++; if (life.tool === 'net') seen.net++; seen.label = life.hint?.label ?? seen.label; }
    }
    seen.state = bug.state; seen.above = +(walk.position().y - bug.y).toFixed(2); return seen;
  }, { up, flying, speed });
  const shot = name => shots && page.screenshot({ path: path.join(shots, name + '.jpg'), type: 'jpeg', quality: 85 });
  let r = await at(0); await shot('ground'); check(r.net === r.frames && r.label === '揮網！', 'on the ground beside a butterfly the net is out and can be swung', r);
  for (const up of [3, 6, 14]) { r = await at(up); await shot('up' + up); check(r.net === 0 && !r.label && r.state === 'fly', `flying ${up} above it, no net and no swing`, r); }
  r = await at(0); check(r.net === r.frames && r.label === '揮網！', 'back on the ground the net returns', r);
  // A jump on the spot keeps the net in hand.
  r = await page.evaluate(async () => { const { life, walk } = window.__moonbay3dView; walk.jump(); let lost = 0, top = 0; const y = walk.position().y; for (const end = performance.now() + 700; performance.now() < end;) { await new Promise(requestAnimationFrame); top = Math.max(top, walk.position().y - y); if (life.tool !== 'net') lost++; } return { lost, top: +top.toFixed(2) }; }); check(r.lost === 0 || r.top > 1.2, 'a hop beside it does not make the net flicker', r);
  r = await page.evaluate(async () => { const { life } = window.__moonbay3dView, bug = window.__bug; await new Promise(f => setTimeout(f, 800)); life.act(); await new Promise(f => setTimeout(f, 500)); return { caught: !life.bugs.includes(bug) }; }); await shot('caught'); check(r.caught, 'the net still catches it', r);
  check(!errors.length, 'nothing failed on the way', errors);
} finally { await browser?.close(); server.kill(); }
process.exitCode = failed ? 1 : 0;
