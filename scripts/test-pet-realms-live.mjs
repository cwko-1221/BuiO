// One connected world on the real server: the balloon rises from the observatory to the Sky City, a jump off an
// island falls all the way back to the town, a jump off the pier goes under the waves, and the seabed leads
// out to the glowing garden. Every journey is followed frame by frame: nothing may jump, hide or cover it.
// BUIO_REALMS_DEVICE=phone|tablet|desktop (default tablet); BUIO_REALMS_DIST reuses a preview build.
import { tabsInView } from './lib/tabs-in-view.mjs';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { chromium, devices } from 'playwright';

const root = path.resolve(import.meta.dirname, '..'), device = process.env.BUIO_REALMS_DEVICE || 'tablet';
const output = path.join(root, 'tmp', 'realms-qa'), dist = process.env.BUIO_REALMS_DIST || path.join(output, 'dist'); await mkdir(output, { recursive: true });
if (!process.env.BUIO_REALMS_DIST) {
  const built = spawnSync(process.execPath, [path.join(root, 'pet-app/node_modules/vite/bin/vite.js'), 'build', '--outDir', dist, '--emptyOutDir'], { cwd: path.join(root, 'pet-app'), env: { ...process.env, VITE_COAST3D_PREVIEW: '1' }, encoding: 'utf8' });
  assert.equal(built.status, 0, built.stderr);
}
const fixture = path.join(await mkdtemp(path.join(os.tmpdir(), 'buio-realms-')), 'db.json');
await writeFile(fixture, JSON.stringify({ users: [['R1', '小明', '2A'], ['R2', '小美', '2A']].map(([studentid, name, classname]) => ({ studentid, name, classname, role: 'student', language: 'zh-HK', passwordhash: bcrypt.hashSync('fixture', 4) })) }));
const free = net.createServer().listen(0, '127.0.0.1'); await once(free, 'listening');
const port = free.address().port; await new Promise(resolve => free.close(resolve));
const baseURL = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['server.js'], { cwd: root, windowsHide: true, stdio: 'ignore', env: { ...process.env, NODE_ENV: 'development', PORT: String(port), BUIO_JSON_DB_FILE: fixture, PET_APP_DIST_DIR: dist, MOCK_AUTH: '0', SUPABASE_DB_URL: '', DATABASE_URL: '' } });
const until = async (check, label, ms) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise(r => setTimeout(r, 120))) { const value = await Promise.resolve().then(check).catch(error => { if (error.code === 'ERR_ASSERTION') throw error; return false; }); if (value) return value; } throw Error('Timed out waiting for ' + label); };
let browser, passed = 0; const pass = name => { passed++; console.log('PASS', name); };
try {
  await until(() => fetch(baseURL + '/health/live').then(r => r.ok), 'server', 60000);
  browser = tabsInView(await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist', '--enable-gpu'] }));
  const errors = [], shape = { phone: devices['iPhone 13 landscape'], tablet: devices['iPad (gen 7) landscape'], desktop: { viewport: { width: 1280, height: 800 } } }[device];
  const student = async id => {
    const ctx = await browser.newContext({ ...shape, baseURL });
    assert.equal((await ctx.request.post('/api/auth/login', { data: { studentId: id, password: 'fixture' } })).status(), 200);
    await ctx.request.post('/api/pet/starter-egg/hatch', { headers: { 'Idempotency-Key': 'hatch-' + id }, data: {} });
    await ctx.request.post('/api/pet/life', { data: { id: 'town-guide-heard', actions: [{ kind: 'begin' }] } }); // the guide's welcome has been heard
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' || /moonbay/.test(m.text())) errors.push(m.text()); }); page.on('response', r => { if (r.status() >= 500) errors.push(r.status() + ' ' + r.url()); });
    await page.goto('/pet'); await page.getByRole('button', { name: '海岸小鎮', exact: true }).click();
    await page.locator('.moonbay[data-ready="true"]').waitFor({ timeout: 120000 });
    return page;
  };
  const where = page => page.evaluate(() => ({ ...window.__moonbay3dRealm(), at: window.__moonbay3dPosition() }));
  const put = (page, ...spot) => page.evaluate(spot => window.__moonbay3dPut(...spot), spot);
  const shot = (page, name) => page.screenshot({ path: path.join(output, `${device}-${name}.png`) });
  const peers = page => page.locator('.coast3d-classmate-label:not([hidden])').count();
  const press = (page, selector) => device === 'desktop' ? page.locator(selector).click() : page.locator(selector).tap();
  const hold = async (page, keys, until_, label, ms) => { for (const key of keys) await page.keyboard.down(key); try { return await until(until_, label, ms); } finally { for (const key of keys) await page.keyboard.up(key); } };
  // Walk, swim or fly towards a spot with the arrow keys, whichever way the camera faces.
  const steer = async (page, x, z, done, label, ms) => {
    const down = new Set(); const set = async want => { for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) { if (want.includes(key) && !down.has(key)) { down.add(key); await page.keyboard.down(key); } else if (!want.includes(key) && down.delete(key)) await page.keyboard.up(key); } };
    try {
      for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(90)) {
        const s = await where(page); if (await done(s)) return s;
        const yaw = Number(await page.locator('.moonbay').getAttribute('data-yaw')), dx = x - s.at.x, dz = z - s.at.z, right = dx * Math.cos(yaw) - dz * Math.sin(yaw), back = dx * Math.sin(yaw) + dz * Math.cos(yaw), size = Math.hypot(dx, dz) || 1;
        await set([back / size < -.38 ? 'ArrowUp' : back / size > .38 ? 'ArrowDown' : '', right / size < -.38 ? 'ArrowLeft' : right / size > .38 ? 'ArrowRight' : '']);
      }
      throw Error('Timed out steering to ' + label);
    } finally { await set([]); }
  };
  // Follow a journey frame by frame: the greatest step of the pet and of what the camera sees, and any cover drawn over it.
  const follow = page => page.evaluate(() => { const log = window.__journey = { step: 0, seen: 0, frames: 0, cover: 0, on: true }; let last, eye; const look = () => { if (!log.on) return; const p = window.__moonbay3dPosition(), c = window.__moonbay3dCamera(); if (last) { log.step = Math.max(log.step, Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z)); log.seen = Math.max(log.seen, Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z)); } last = p; eye = c; log.frames++; if (document.querySelector('.coast3d-curtain, .coast3d-veil')) log.cover++; requestAnimationFrame(look); }; look(); });
  const journey = async (page, name) => { const log = await page.evaluate(() => { window.__journey.on = false; return window.__journey; }); assert.ok(log.frames > 20 && log.step < 2.6 && log.seen < 3.2 && !log.cover, name + ' is not seamless: ' + JSON.stringify(log)); console.log(`  ${name}: ${log.frames} frames, longest step ${log.step.toFixed(2)} m`); };
  const SKY = [41, 61, -28], SEA = [-174, -24.6, 32];
  const inLayer = (page, id) => async () => (await where(page)).id === id;

  const page = await student('R1'), friend = await student('R2');
  for (const visitor of [page, friend]) {
    if (Number(await visitor.locator('.moonbay').getAttribute('data-memory')) >= 3) {
      assert.deepEqual((await where(visitor)).open, [], 'a device short of memory must enter the town before loading the sky or sea');
    } else {
      await until(async () => (await where(visitor)).open.length === 2, 'the sky and the sea to load behind the town', 90000);
    }
  }
  await until(async () => await peers(page) === 1, 'the classmate in the town', 30000);
  const town = await page.evaluate(() => window.__moonbay3dAudit(['observatory', 'isle-quay-end', 'market', 'garden', 'square'], true));
  assert.deepEqual(Object.entries(town).filter(([, r]) => !r.arrived).map(([id, r]) => `${id} stuck at ${[r.position.x, r.position.y, r.position.z].map(n => n.toFixed(1))}`), []);
  pass('town: this pet still reaches the far districts at its own pace');

  // The balloon, from the observatory's terrace.
  await put(page, null, 189, 43); await page.evaluate(() => window.__moonbay3dGo(195.7, 44.4));
  await until(async () => (await where(page)).near, 'reaching the balloon', 30000); await page.waitForTimeout(400); await shot(page, 'balloon');
  await press(page, '[data-coast="interact"]'); await until(async () => (await where(page)).balloon, 'the server to say the balloon is free', 5000);
  await follow(page); const rise = Date.now(); await hold(page, ['Space'], async () => { const s = await where(page); return s.id === 'sky' && s.at.y > 88; }, 'the balloon to climb to the Sky City', 60000); await journey(page, 'observatory to sky');
  await shot(page, 'sky-balloon'); pass(`the balloon carries a pet without wings from the observatory to the Sky City (${Math.round((Date.now() - rise) / 1000)} s)`);
  await until(async () => await peers(friend) === 0, 'the classmate to leave the town', 15000);
  await steer(page, 174, 56, s => Math.hypot(s.at.x - 174, s.at.z - 56) < 2, 'the landing', 30000);
  await until(async () => (await where(page)).grounded, 'the balloon to land', 40000);
  await press(page, '[data-coast="interact"]'); assert.equal((await where(page)).balloon, false);
  const landed = (await where(page)).at; assert.ok(landed.y > 61 && Math.hypot(landed.x - 175, landed.z - 54) < 14, 'standing on the island: ' + JSON.stringify(landed)); pass('it lands on an island and the pet climbs out');

  for (const id of ['sky', 'sea']) {
    if (id === 'sea') await put(page, 'sea', SEA[0] + 80, SEA[2] + 129.5);
    const audit = await page.evaluate(() => [...window.__moonbay3dRealmAudit(true), ...window.__moonbay3dRealmAudit(false)]);
    assert.deepEqual(audit.filter(r => !r.arrived).map(r => `${r.id} stuck at ${[r.position.x, r.position.y, r.position.z].map(n => n.toFixed(2))} before ${r.blockedAt}`), []);
    pass(`${id}: all ${audit.length / 2} walks between its places can be made, slowly or running`);
    const { at } = await where(page); await put(friend, id, at.x + 1.6, at.z - 1.2);
    await until(async () => await peers(page) === 1 && await peers(friend) === 1, 'meeting the classmate there', 20000);
    pass(`${id}: classmates in the same layer see each other`); await shot(page, id + '-classmate');
    await press(page, '[data-coast="map"]'); await page.waitForTimeout(700); await shot(page, id + '-map');
    const place = id === 'sky' ? 'palace' : 'plaza'; await press(page, `[data-coast-place="${place}"]`);
    await until(() => page.locator('.moonbay').getAttribute('data-arrived').then(v => v === place), 'the walk to ' + place, 240000); await page.waitForTimeout(500); await shot(page, `${id}-${place}`);
    const info = await where(page); console.log(`  ${id}/${place}: ${info.calls} draws, ${Math.round(info.triangles / 1000)}k triangles`);
  }

  // Off the edge of the sky.
  await put(page, 'sky', 121, 113.2); await page.waitForTimeout(400); await follow(page);
  setTimeout(() => page.keyboard.press('Space'), 400);
  await steer(page, 121, 135, s => s.at.y < 64, 'falling off the island', 9000);
  await until(inLayer(page, null), 'falling past the rock', 15000); await until(async () => (await where(page)).grounded, 'landing in the town', 15000); await journey(page, 'sky to town');
  const down = (await where(page)).at; assert.ok(down.y > 1 && Math.hypot(down.x - 121, down.z - 116) < 12, 'it lands below where it jumped'); pass('a jump off a sky island falls all the way to the town beneath');

  // Off the pier, down and back.
  const overlay = await page.evaluate(() => document.querySelectorAll('.coast3d-curtain, .coast3d-veil').length); assert.equal(overlay, 0);
  await put(friend, null, 121, 117.1);
  await put(page, null, 146, 279.6); await page.waitForTimeout(400); await follow(page); setTimeout(() => page.keyboard.press('Space'), 500);
  await steer(page, 146, 286, s => s.id === 'sea', 'the dive', 9000); await page.waitForTimeout(1100); await shot(page, 'dive');
  await until(async () => (await where(page)).grounded, 'reaching the seabed', 30000); await journey(page, 'pier to seabed'); pass('a jump off the pier dives to the seabed');
  await follow(page); await hold(page, ['Space'], inLayer(page, null), 'swimming up to the surface', 30000); await journey(page, 'seabed to surface');
  await until(async () => (await where(page)).floating, 'floating', 4000); const up = (await where(page)).at; assert.ok(Math.hypot(up.x - 146, up.z - 282) < 9, 'it comes up near the pier'); await page.waitForTimeout(400); await shot(page, 'surface');
  await steer(page, 146, 276, s => s.id === null && s.grounded && s.at.y > 1, 'the top of the pier', 20000); pass('holding Swim brings it up beside the pier, and it climbs out');

  // Along the bottom from the island's west shore to the garden of light.
  await put(page, 'sea', 0, 112, -2.2); await page.waitForTimeout(300); await follow(page); await page.keyboard.down('ShiftLeft');
  await steer(page, SEA[0] + 142, SEA[2] + 78, s => s.at.x < SEA[0] + 144, 'the garden', 90000); await page.keyboard.up('ShiftLeft'); await journey(page, 'west shore to garden'); await shot(page, 'garden');
  pass('the seabed leads down from the island to the glowing garden');

  // A beach: wade out by jumping, swim back in.
  await put(page, null, 45, 133.5); await page.waitForTimeout(300);
  for (const [name, x, z] of [['the cove', 47, 140], ['the harbour beach', 128, 273]]) {
    await page.evaluate(([x, z]) => window.__moonbay3dPut(null, x, z, -.3).then(() => window.__moonbay3dFloat()), [x, z]); const start = (await where(page)).at;
    await steer(page, name === 'the cove' ? 36 : 128, name === 'the cove' ? 137 : 255, s => s.id === null && s.grounded && s.at.y > .1, `land at ${name} from ${start.x},${start.z}`, 30000);
  }
  pass('a swimmer can climb out at the beaches');

  await put(page, 'sky', 121, 102); await press(page, '[data-coast="map"]'); await page.waitForTimeout(400); await press(page, '[data-coast-home]'); await until(inLayer(page, null), 'the way home', 4000);
  assert.equal((await where(page)).floating, false); pass('the map also leads straight home');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ device, passed }));
} catch (error) {
  console.error(error); for (const [i, c] of (browser?.contexts() || []).entries()) { const p = c.pages()[0]; console.error(i, await p?.evaluate(() => ({ at: window.__moonbay3dPosition?.(), realm: window.__moonbay3dRealm?.(), data: { ...document.querySelector('.moonbay')?.dataset } })).catch(() => null)); await p?.screenshot({ path: path.join(output, `fail-${i}.png`) }).catch(() => {}); } process.exitCode = 1;
} finally { await browser?.close(); server.kill(); }
