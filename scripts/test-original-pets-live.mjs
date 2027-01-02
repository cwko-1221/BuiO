// PET_APP_TEST_DIST=<build made with ORIGINAL_PETS_ONLY=1> node scripts/test-original-pets-live.mjs [picture folder]
// The released version in a real browser: no branded pet, and nothing broken for a
// pupil who owned one, before and after the replacement tool has run.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import bcrypt from 'bcryptjs';
import branded from '../pet-app/lib/branded-pets.json' with { type: 'json' };

const dist = path.resolve(process.env.PET_APP_TEST_DIST), pictures = process.argv[2] && path.resolve(process.argv[2]);
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'buio-original-')), file = path.join(temporary, 'db.json');
const passwordhash = bcrypt.hashSync('fixture-password', 4);
const pet = (petId, speciesId, xp) => ({ petId, studentId: 'S1', speciesId, xp, stage: 1, dailyXp: 0, dailyXpDate: '', equippedWearables: [], createdAt: '2026-12-01T00:00:00.000Z' });
await fs.writeFile(file, JSON.stringify({
  users: ['S1', 'T1'].map((studentid, i) => ({ studentid, name: studentid, role: i ? 'teacher' : 'student', classname: '5A', classno: i, language: 'zh-HK', passwordhash })),
}));
const port = await new Promise(done => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });
const env = { ...process.env, PORT: String(port), NODE_ENV: 'development', MOCK_AUTH: '0', BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', HIDDEN_MODULES: '', PET_APP_DIST_DIR: dist, ORIGINAL_PETS_ONLY: '1' };
const baseURL = `http://127.0.0.1:${port}`, app = 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 BuiOApp/0.3.0';
let server, browser;
async function start() {
  server = spawn(process.execPath, ['server.js'], { env, stdio: 'ignore', windowsHide: true });
  for (let i = 0; i < 150; i++) { try { if ((await fetch(baseURL + '/health/live')).ok) return; } catch {} await new Promise(r => setTimeout(r, 100)); }
  throw Error('The server did not start');
}
const stop = async () => { await new Promise(r => setTimeout(r, 400)); await new Promise(done => { server.once('exit', done); server.kill(); }); };
async function visit(studentId, userAgent) {
  const context = await browser.newContext({ baseURL, viewport: { width: 1180, height: 820 }, locale: 'zh-HK', ...(userAgent && { userAgent }) });
  assert.equal((await context.request.post('/api/auth/login', { data: { studentId, password: 'fixture-password' } })).status(), 200);
  return context;
}
try {
  await start();
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  let context = await visit('S1');
  // The first visit makes the pupil's records; the pets are put into them afterwards.
  await context.request.get('/api/pet/bootstrap');
  await context.close(); await stop();
  const data = JSON.parse(await fs.readFile(file, 'utf8'));
  data.petInstances = [pet('p1', 'pikachu', 321), pet('p2', 'cloud-ear-dog', 10)];
  Object.assign(data.petProfiles.find(p => p.studentId === 'S1'), { activePetId: 'p1', starterEggClaimed: true });
  await fs.writeFile(file, JSON.stringify(data));
  await start();
  context = await visit('S1');
  const boot = async () => { const r = await (await context.request.get('/api/pet/bootstrap')).json(); return r.data || r; };
  let state = await boot();
  assert.equal(state.catalog.pets.length, 25);
  assert.deepEqual(state.pets.map(p => p.speciesId), ['cloud-ear-dog'], 'the branded pet is stored but not shown');
  assert.equal(state.profile.activePetId, 'p2');
  const brawl = await (await context.request.get('/api/pet/brawl/catalog')).json();
  assert.equal((brawl.data || brawl).fighters.length, 12);
  for (const id of branded.ids) assert.ok(!JSON.stringify([state, brawl]).includes(id), id);
  assert.equal((await fetch(baseURL + '/pet/assets/art/pets/pikachu-1-ff55abbfc2.webp')).status, 404);
  console.log('✓ 25 original pets, 12 fighters, and no trace of the 17 in what the server sends');

  const page = await context.newPage(), errors = [], missing = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() === 404 && r.url().includes('/pet/assets/')) missing.push(r.url()); });
  await page.goto('/pet#shop', { waitUntil: 'load' });
  await page.waitForSelector('#sidePanel, .pet-topbar', { timeout: 20000, state: 'attached' }).catch(async error => {
    if (pictures) { await fs.mkdir(pictures, { recursive: true }); await page.screenshot({ path: path.join(pictures, 'failed.png') }); }
    throw Error([error.message.split('\n')[0], page.url(), ...errors, ...missing].join('\n'));
  });
  for (const [name, view] of [['collection', 'collection'], ['shop', 'shop']]) {
    await page.evaluate(v => document.querySelector(`[data-tab="${v}"]`).click(), view);
    await page.waitForSelector(name === 'shop' ? '.shop-card' : '.pet-card', { timeout: 20000 });
    const cards = await page.$$eval(name === 'shop' ? '.shop-card' : '.pet-card', list => list.map(c => c.textContent));
    assert.equal(cards.length, 25, name);
    assert.ok(cards.every(text => !text.includes('???')), name + ' has no mystery card');
    if (pictures) { await fs.mkdir(pictures, { recursive: true }); await page.screenshot({ path: path.join(pictures, name + '.png') }); }
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(missing, []);
  console.log('✓ the collection and the shop show 25 pets each, with no error and no missing picture');

  await stop();
  const run = (...args) => JSON.parse(execFileSync(process.execPath, ['scripts/replace-branded-pets.cjs', ...args], { env, encoding: 'utf8' }).trim().split('\n').at(-1));
  assert.equal(run().replaced, 1);
  assert.equal(run('--apply').replaced, 1);
  await start();
  await context.close(); context = await visit('S1'); state = await boot();
  assert.equal(state.pets.length, 2);
  assert.equal(state.profile.activePetId, 'p1', 'still the active pet');
  assert.equal(state.pets.find(p => p.id === 'p1').xp, 321);
  console.log('✓ after the replacement the pupil has two pets again, with the same experience');

  const teacher = await visit('T1'), inApp = await visit('T1', app);
  assert.equal(new URL((await teacher.request.get('/pokemon-rpg')).url()).pathname, '/pokemon-rpg');
  assert.equal(new URL((await inApp.request.get('/pokemon-rpg')).url()).pathname, '/');
  const home = await inApp.newPage();
  await home.goto('/', { waitUntil: 'load' });
  await home.locator('[data-open-module]').first().waitFor({ state: 'visible', timeout: 20000 });
  assert.equal(await home.locator('[data-open-module="pokemon-rpg"]').count(), 0);
  assert.ok(!/寶可夢|Pok[eé]mon/i.test(await home.evaluate(() => document.body.innerText)));
  if (pictures) await home.screenshot({ path: path.join(pictures, 'app-home.png') });
  console.log('✓ the app shows no Pokemon module; the website still opens it');
} finally {
  await browser?.close();
  server?.kill();
  if (path.basename(temporary).startsWith('buio-original-')) await fs.rm(temporary, { recursive: true, force: true });
}
