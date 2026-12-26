// The 3D accessories on the real server, as a student meets them: each is bought in the shop, put on from the
// wardrobe and taken off again; then every species that may dress is drawn in all of them, at home and by the coast.
// BUIO_GEAR_DEVICE=tablet|phone|desktop, BUIO_GEAR_DIST=<built app>, BUIO_GEAR_SHOTS=<folder>, BUIO_GEAR_PETS=id,id.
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

const root = path.resolve(import.meta.dirname, '..'), device = process.env.BUIO_GEAR_DEVICE || 'tablet';
const output = path.resolve(process.env.BUIO_GEAR_SHOTS || path.join(root, 'tmp', 'gear-qa')), dist = path.resolve(process.env.BUIO_GEAR_DIST || path.join(root, 'pet-app', 'dist'));
await mkdir(output, { recursive: true });
const { catalog } = createRequire(import.meta.url)('../pet-app/lib/catalog.js'), gear = catalog.wearables, start = gear.reduce((sum, item) => sum + item.price, 2000);
const only = (process.env.BUIO_GEAR_PETS ?? '').split(',').filter(Boolean), species = catalog.wearablePetIds.filter(id => !only.length || only.includes(id));

// One of every species that may dress. The first still wears two outfits that have been retired.
const now = new Date().toISOString(), fixture = path.join(await mkdtemp(path.join(os.tmpdir(), 'buio-gear-')), 'db.json');
await writeFile(fixture, JSON.stringify({
  users: [{ studentid: 'G1', name: '小明', classname: '4A', role: 'student', language: 'zh-HK', passwordhash: bcrypt.hashSync('fixture', 4) }],
  petProfiles: [{ studentId: 'G1', activePetId: 'pet-0', starterEggClaimed: true, eggPity: 0, stardust: 0 }],
  petRoomLayouts: [{ studentId: 'G1', themeId: 'sunny-oak', visibility: 'private', placements: [], updatedAt: now }],
  petWallets: [{ studentId: 'G1', balance: start }],
  petInstances: species.map((speciesId, i) => ({ petId: 'pet-' + i, studentId: 'G1', speciesId, xp: 0, stage: 1, dailyXp: 0, dailyXpDate: '', equippedWearables: i ? [] : ['head-03', 'neck-01'], createdAt: now, updatedAt: now })),
}));
const free = net.createServer().listen(0, '127.0.0.1'); await once(free, 'listening');
const port = free.address().port; await new Promise(resolve => free.close(resolve));
const baseURL = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['server.js'], { cwd: root, windowsHide: true, stdio: 'ignore', env: { ...process.env, NODE_ENV: 'development', PORT: String(port), BUIO_JSON_DB_FILE: fixture, PET_APP_DIST_DIR: dist, MOCK_AUTH: '0', SUPABASE_DB_URL: '', DATABASE_URL: '' } });
const until = async (check, label, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise(r => setTimeout(r, 80))) { const value = await Promise.resolve().then(check).catch(() => false); if (value) return value; } throw Error('Timed out waiting for ' + label); };

const errors = []; let browser, page, passed = 0; const pass = name => { passed++; console.log('PASS', name); };
try {
  await until(() => fetch(baseURL + '/health/live').then(r => r.ok), 'server', 60000);
  browser = tabsInView(await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist', '--enable-gpu'] }));
  const shape = { phone: devices['iPhone 13'], tablet: devices['iPad (gen 7) landscape'], desktop: { viewport: { width: 1280, height: 800 } } }[device];
  const ctx = await browser.newContext({ ...shape, baseURL });
  assert.equal((await ctx.request.post('/api/auth/login', { data: { studentId: 'G1', password: 'fixture' } })).status(), 200);
  await ctx.request.post('/api/pet/life', { data: { id: 'town-guide-heard', actions: [{ kind: 'begin' }] } }); // the guide's welcome has been heard
  page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.stack ?? e.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  page.on('console', m => { if (m.type() === 'error' || /Gear load failed|Outfit preview unavailable/.test(m.text())) errors.push(m.text().slice(0, 500)); });
  const account = async () => { const r = await (await ctx.request.get('/api/pet/bootstrap')).json(); return { coins: r.wallet.balance, owned: r.inventory.map(i => i.itemId), worn: r.pets.find(p => p.id === r.profile.activePetId).equippedWearables }; };
  const shot = (name, target = page) => target.screenshot({ path: path.join(output, name + '.png') });
  const tab = async id => page.locator(`nav [data-tab="${id}"], [data-tab="${id}"]`).first().click();

  await page.goto('/pet'); await page.locator('#life-root canvas').first().waitFor({ timeout: 20000 });
  assert.deepEqual((await account()).worn, [], 'the retired outfits are no longer worn');

  // ---- the shop
  await tab('shop'); await page.locator('[data-action="shop-category"][data-id="wearables"]').click();
  const card = id => page.locator(`[data-action="buy-item"][data-id="${id}"]`);
  await card(gear[0].id).waitFor(); assert.equal(await page.locator('[data-action="buy-item"]').count(), gear.length, 'the shop offers exactly the accessories on sale');
  await page.waitForTimeout(800); await shot('shop');
  let coins = start;
  for (const item of gear) {
    
    assert.ok(await page.evaluate(src => { const i = new Image(); i.src = src; return i.decode().then(() => i.naturalWidth > 60); }, item.art), item.id + ' has its picture');
    await card(item.id).click(); coins -= item.price;
    await until(async () => (await account()).owned.includes(item.id), item.id + ' to be bought'); assert.equal((await account()).coins, coins, item.id + ' costs its price, once');
    await until(() => card(item.id).isDisabled(), item.id + ' to be marked as owned'); await page.waitForTimeout(250);
  }
  await shot('shop-owned'); pass(`all ${gear.length} accessories can be bought, each once and at its price`);

  // ---- the wardrobe
  const wardrobe = async () => { await tab('home'); await page.locator('[data-action="open-outfit"]').first().click(); await page.locator('#modalRoot .gear-board').waitFor(); };
  // The portrait is drawn in 3D, and takes the place of the plain picture when it is ready.
  const portrait = () => until(() => page.evaluate(() => { const i = document.querySelector('#modalRoot .gear-figure img'); return i?.src.startsWith('data:') && i.src.length > 8000 ? i.src : ''; }), 'the portrait', 30000);
  const tile = id => page.locator(`#modalRoot .gear-tile[data-id="${id}"]`);
  await wardrobe(); assert.equal(await page.locator('#modalRoot .gear-tile').count(), gear.length);
  const bare = await portrait(), seen = new Set([bare]);
  for (const item of gear) {
    await tile(item.id).click(); await until(async () => (await account()).worn.join() === item.id, item.id + ' to be worn');
    await page.locator(`#modalRoot .gear-tile.worn[data-id="${item.id}"]`).waitFor(); const image = await portrait();
    assert.ok(!seen.has(image), item.id + ' can be seen on the pet'); seen.add(image);
    await page.locator(`#modalRoot [data-action="unequip-slot"][data-id="${item.slot}"]`).click(); await until(async () => !(await account()).worn.length, item.id + ' to come off');
    await until(async () => !(await page.locator('#modalRoot .gear-tile.worn').count()), 'the wardrobe to show it'); await portrait();
  }
  pass('each accessory can be put on, is seen on the pet, and comes off again');
  // A second piece for the same place takes the place of the first; pieces for different places go together.
  const bySlot = slot => gear.filter(item => item.slot === slot), slots = ['head', 'face', 'chest', 'neck', 'back', 'aura']; assert.deepEqual([...new Set(gear.map(item => item.slot))].sort(), [...slots].sort());
  for (const slot of slots) for (const item of bySlot(slot)) { await tile(item.id).click(); await until(async () => (await account()).worn.includes(item.id), item.id + ' to be worn'); await page.locator(`#modalRoot .gear-tile.worn[data-id="${item.id}"]`).waitFor(); }
  assert.deepEqual([...(await account()).worn].sort(), slots.map(slot => bySlot(slot).at(-1).id).sort()); await portrait(); await shot('wardrobe-full');
  // A chest guard fills the throat too: the collar comes off for it, and it comes off for the collar.
  const worn = async () => (await account()).worn, guard = gear.find(item => item.covers.includes('neck')).id, collar = bySlot('neck')[0].id;
  await tile(guard).click(); await until(async () => (await worn()).includes(guard), 'the chest guard to be worn'); assert.ok(!(await worn()).some(id => bySlot('neck').some(item => item.id === id))); await page.locator(`#modalRoot .gear-tile.worn[data-id="${guard}"]`).waitFor();
  await tile(collar).click(); await until(async () => (await worn()).includes(collar), 'the collar to be worn'); assert.ok(!(await worn()).includes(guard)); await page.locator(`#modalRoot .gear-tile.worn[data-id="${collar}"]`).waitFor();
  for (const part of ['.modal-card', '.picker-head .round-button']) { const box = await page.locator('#modalRoot ' + part).first().boundingBox(), { width } = page.viewportSize(); assert.ok(box.x >= 0 && box.x + box.width <= width, `${part} stays on the screen: ${JSON.stringify(box)}`); }
  pass('one accessory to a place: the next one replaces it, and all six places can be filled together');

  // ---- how they sit, on everyone who may wear them
  const sets = [[], ['gear-01', 'gear-04', 'gear-05', 'gear-09', 'gear-11'], ['gear-02', 'gear-06', 'gear-10', 'gear-12'], ['gear-07'], ['gear-08'],
    ['gear-13', 'gear-15', 'gear-17', 'gear-18', 'gear-19'], ['gear-14', 'gear-16', 'gear-17', 'gear-18', 'gear-20']];
  for (const [i, id] of species.entries()) {
    const pictures = [];
    assert.equal((await ctx.request.post(`/api/pet/pets/pet-${i}/activate`)).status(), 200);
    for (const [n, worn] of sets.entries()) {
      assert.equal((await ctx.request.put(`/api/pet/pets/pet-${i}/outfit`, { data: { wearableIds: worn } })).status(), 200);
      await page.reload(); await page.locator('#life-root canvas').first().waitFor({ timeout: 60000 }); if (n === 1) { await page.waitForTimeout(3500); await shot(`${id}-room`); }
      await wardrobe(); const image = await portrait(); assert.ok(!pictures.includes(image)); pictures.push(image);
      await writeFile(path.join(output, `${id}-${n}.png`), Buffer.from(image.split(',')[1], 'base64'));
    }
    pass(`${id} wears every accessory`);
  }

  // ---- by the coast
  await ctx.request.put(`/api/pet/pets/pet-${species.length - 1}/outfit`, { data: { wearableIds: sets[5] } }); await page.reload();
  await page.locator('[data-tab="park"]').first().click(); await page.locator('.moonbay[data-ready="true"]').waitFor({ timeout: 150000 }); await page.waitForTimeout(3500); await shot('coast');
  pass('the same outfit is worn by the coast');
  assert.deepEqual(errors, []); pass('nothing failed on the way');
  console.log(JSON.stringify({ device, passed }));
} catch (error) { await page?.screenshot({ path: path.join(output, 'failed.png') }).catch(() => {}); console.error(error, errors); process.exitCode = 1; } finally { await browser?.close(); server.kill(); }
