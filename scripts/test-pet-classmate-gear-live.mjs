// Classmates by the coast are seen in the accessories they wear. One student looks on while a class of nine, one of
// every species that may dress, comes in wearing everything. BUIO_GEAR_DEVICE=tablet|phone|desktop, BUIO_GEAR_DIST, BUIO_GEAR_SHOTS.
import { tabsInView } from './lib/tabs-in-view.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { chromium, devices } from 'playwright';

const root = path.resolve(import.meta.dirname, '..'), require = createRequire(import.meta.url), device = process.env.BUIO_GEAR_DEVICE || 'tablet';
const { io } = require('../whiteboard-app/client/node_modules/socket.io-client'), { catalog } = require('../pet-app/lib/catalog.js');
const output = path.resolve(process.env.BUIO_GEAR_SHOTS || path.join(root, 'tmp', 'classmate-gear')), dist = path.resolve(process.env.BUIO_GEAR_DIST || path.join(root, 'pet-app', 'dist')); await mkdir(output, { recursive: true });
const species = catalog.wearablePetIds, sets = [['gear-01', 'gear-04', 'gear-05', 'gear-09', 'gear-11'], ['gear-02', 'gear-04', 'gear-06', 'gear-10', 'gear-12'], ['gear-01', 'gear-04', 'gear-07', 'gear-09', 'gear-12'], ['gear-02', 'gear-04', 'gear-08', 'gear-10', 'gear-11'],
  ['gear-13', 'gear-04', 'gear-15', 'gear-17', 'gear-18', 'gear-19'], ['gear-14', 'gear-04', 'gear-16', 'gear-17', 'gear-18', 'gear-20']];
const now = new Date().toISOString(), ids = ['V0', ...species.map((_, i) => 'C' + i)], passwordhash = bcrypt.hashSync('fixture', 4);
const fixture = path.join(await mkdtemp(path.join(os.tmpdir(), 'buio-classmates-')), 'db.json');
await writeFile(fixture, JSON.stringify({
  users: ids.map((studentid, i) => ({ studentid, name: i ? '同學' + i : '小明', classname: '4A', role: 'student', language: 'zh-HK', passwordhash })),
  petProfiles: ids.map(studentId => ({ studentId, activePetId: 'pet-' + studentId, starterEggClaimed: true, eggPity: 0, stardust: 0 })),
  petWallets: ids.map(studentId => ({ studentId, balance: 0 })),
  petRoomLayouts: ids.map(studentId => ({ studentId, themeId: 'sunny-oak', visibility: 'private', placements: [], updatedAt: now })),
  petInventory: ids.flatMap(studentId => catalog.wearables.map(item => ({ studentId, itemId: item.id, quantity: 1 }))),
  petInstances: ids.map((studentId, i) => ({ petId: 'pet-' + studentId, studentId, speciesId: i ? species[i - 1] : 'pudding-pig', xp: 0, stage: 1, dailyXp: 0, dailyXpDate: '', equippedWearables: [], createdAt: now, updatedAt: now })),
}));
const free = net.createServer().listen(0, '127.0.0.1'); await once(free, 'listening');
const port = free.address().port; await new Promise(resolve => free.close(resolve)); const baseURL = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['server.js'], { cwd: root, windowsHide: true, stdio: 'ignore', env: { ...process.env, NODE_ENV: 'development', PORT: String(port), BUIO_JSON_DB_FILE: fixture, PET_APP_DIST_DIR: dist, MOCK_AUTH: '0', SUPABASE_DB_URL: '', DATABASE_URL: '' } });
const until = async (check, label, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise(r => setTimeout(r, 80))) { const value = await Promise.resolve().then(check).catch(() => false); if (value) return value; } throw Error('Timed out waiting for ' + label); };
const errors = [], sockets = []; let browser, page, passed = 0; const pass = name => { passed++; console.log('PASS', name); };
try {
  await until(() => fetch(baseURL + '/health/live').then(r => r.ok), 'server', 60000);
  const login = async studentId => { const r = await fetch(baseURL + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ studentId, password: 'fixture' }) }); assert.equal(r.status, 200); return r.headers.getSetCookie().map(c => c.split(';')[0]).join('; '); };
  const dress = async (cookie, id, wearableIds) => assert.equal((await fetch(`${baseURL}/api/pet/pets/pet-${id}/outfit`, { method: 'PUT', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ wearableIds }) })).status, 200);
  const enter = (cookie, at) => { const socket = io(baseURL + '/pet-coast', { forceNew: true, transports: ['websocket'], extraHeaders: { cookie } }); socket.on('connect_error', e => errors.push('socket: ' + e.message)); const beat = setInterval(() => socket.emit('coast:position', at), 1000); socket.on('connect', () => socket.emit('coast:position', at)); sockets.push({ socket, beat }); return { leave() { clearInterval(beat); socket.disconnect(); }, to(next) { at = next; socket.emit('coast:position', at); } }; };

  browser = tabsInView(await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist', '--enable-gpu'] }));
  const ctx = await browser.newContext({ ...{ phone: devices['iPhone 13 landscape'], tablet: devices['iPad (gen 7) landscape'], desktop: { viewport: { width: 1280, height: 800 } } }[device], baseURL });
  assert.equal((await ctx.request.post('/api/auth/login', { data: { studentId: 'V0', password: 'fixture' } })).status(), 200);
  await ctx.request.post('/api/pet/life', { data: { id: 'town-guide-heard', actions: [{ kind: 'begin' }] } }); // the guide's welcome has been heard
  page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.stack ?? e.message)); page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  page.on('console', m => { if (m.type() === 'error' || /Gear load failed/.test(m.text())) errors.push(m.text().slice(0, 400)); });
  await page.goto('/pet'); await page.locator('[data-tab="park"]').first().click(); await page.locator('.moonbay[data-ready="true"]').waitFor({ timeout: 150000 });
  const me = await page.evaluate(() => window.__moonbay3dPosition()), labels = page.locator('.coast3d-classmate-label'), worn = () => page.evaluate(() => window.__moonbay3dClassmates());
  const frames = seconds => page.evaluate(s => new Promise(done => { const f = []; let last = performance.now(); const start = last, tick = t => { f.push(t - last); last = t; t - start < s * 1000 ? requestAnimationFrame(tick) : (f.sort((a, b) => a - b), done({ fps: Math.round(1000 * f.length / f.reduce((a, b) => a + b)), p99: Math.round(f[Math.floor(f.length * .99)]), worst: Math.round(f.at(-1)) })); }; requestAnimationFrame(tick); }), seconds);
  const load = () => page.evaluate(() => { const r = window.__moonbay3dRealm(); return { draws: r.calls, triangles: r.triangles }; });
  const row = i => [me.x + (i % 5 - 2) * 1.7, me.y, me.z - 2.2 - Math.floor(i / 5) * 1.9];

  // ---- undressed, dressed, and changed
  const cookies = await Promise.all(species.map((_, i) => login('C' + i)));
  const bare = cookies.map((cookie, i) => enter(cookie, row(i))); const most = { phone: 6, tablet: 8, desktop: 12 }[device];
  const shown = async () => (await worn()).length; await until(async () => await shown() >= Math.min(most, species.length) - 1, 'classmates to come in', 60000);
  await page.waitForTimeout(1500); assert.ok((await worn()).every(c => !c.outfit.length)); const plain = { ...await load(), ...await frames(3) };
  for (const one of bare) one.leave(); await until(async () => !(await shown()), 'the class to leave');
  for (const [i, cookie] of cookies.entries()) await dress(cookie, 'C' + i, sets[i % sets.length]);
  const watch = frames(8), dressed = cookies.map((cookie, i) => enter(cookie, row(i)));
  await until(async () => { const all = await worn(); return all.length >= Math.min(most, species.length) - 1 && all; }, 'the class to come back', 60000);
  const coming = await watch; await page.waitForTimeout(1500);
  const all = await worn(); for (const c of all) { const i = species.indexOf(c.species); assert.deepEqual(c.outfit.toSorted(), sets[i % sets.length].toSorted(), c.species + ' is seen in what it wears'); }
  await page.screenshot({ path: path.join(output, 'class.png') }); const full = { ...await load(), ...await frames(3) };
  pass(`${all.length} classmates are seen in all they wear`); console.log('  undressed', plain, '\n  coming in dressed', coming, '\n  dressed', full);
  assert.ok(full.triangles - plain.triangles < 160000, 'the accessories stay light'); pass('a dressed class stays light to draw');

  // Everyone close up, a few at a time; from the side as well.
  for (const one of dressed) one.leave(); await until(async () => !(await shown()), 'the class to leave');
  for (let i = 0; i < species.length; i += 3) {
    const few = cookies.slice(i, i + 3).map((cookie, k) => enter(cookie, [me.x + (k - 1) * 1.5, me.y, me.z + 1.2])); await until(async () => await shown() === Math.min(3, species.length - i), 'three classmates', 60000);
    few.forEach((one, k) => one.to([me.x + (k - 1) * 1.5 + (k - 1) * .25, me.y, me.z + 1.75])); await page.waitForTimeout(1800); await page.screenshot({ path: path.join(output, `close-${i / 3}.png`) });
    for (const one of few) one.leave(); await until(async () => !(await shown()), 'them to leave');
  }
  await dress(cookies[0], 'C0', ['gear-02']); const again = enter(cookies[0], row(2)); await until(async () => (await worn())[0]?.outfit.join() === 'gear-02', 'the new outfit', 40000); again.leave(); pass('a changed outfit is seen when its owner comes back');
  assert.deepEqual(errors, []); pass('nothing failed on the way'); console.log(JSON.stringify({ device, passed }));
} catch (error) { await page?.screenshot({ path: path.join(output, 'failed.png') }).catch(() => {}); console.error(error, errors); process.exitCode = 1; } finally { for (const { socket, beat } of sockets) { clearInterval(beat); socket.disconnect(); } await browser?.close(); server.kill(); }
