// Starsail Harbour on the real server: every place can be walked to, a word can be spelled by
// walking under the lanterns, and a classmate sees the class lights. Builds its own preview of the
// pet app, which carries the audit hooks. BUIO_HARBOUR_DEVICE=phone|tablet|desktop (default tablet).
import { tabsInView } from './lib/tabs-in-view.mjs';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import bcrypt from 'bcryptjs';
import { chromium, devices } from 'playwright';

const root = path.resolve(import.meta.dirname, '..'), device = process.env.BUIO_HARBOUR_DEVICE || 'tablet';
const output = path.join(root, 'tmp', 'harbour-qa'), dist = process.env.BUIO_HARBOUR_DIST || path.join(output, 'dist'); await mkdir(output, { recursive: true });
if (!process.env.BUIO_HARBOUR_DIST) {
  const built = spawnSync(process.execPath, [path.join(root, 'pet-app/node_modules/vite/bin/vite.js'), 'build', '--outDir', dist, '--emptyOutDir'], { cwd: path.join(root, 'pet-app'), env: { ...process.env, VITE_COAST3D_PREVIEW: '1' }, encoding: 'utf8' });
  assert.equal(built.status, 0, built.stderr);
}
const fixture = path.join(await mkdtemp(path.join(os.tmpdir(), 'buio-harbour-')), 'db.json');
await writeFile(fixture, JSON.stringify({ users: [['H1', '小明', '2A'], ['H2', '小美', '2A'], ['H3', '外班', '2B']].map(([studentid, name, classname]) => ({ studentid, name, classname, role: 'student', language: 'zh-HK', passwordhash: bcrypt.hashSync('fixture', 4) })) }));
const free = net.createServer().listen(0, '127.0.0.1'); await once(free, 'listening');
const port = free.address().port; await new Promise(resolve => free.close(resolve));
const baseURL = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['server.js'], { cwd: root, windowsHide: true, stdio: 'ignore', env: { ...process.env, NODE_ENV: 'development', PORT: String(port), BUIO_JSON_DB_FILE: fixture, PET_APP_DIST_DIR: dist, MOCK_AUTH: '0', SUPABASE_DB_URL: '', DATABASE_URL: '' } });
const until = async (check, label, ms) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise(r => setTimeout(r, 150))) { const value = await Promise.resolve().then(check).catch(() => false); if (value) return value; } throw Error('Timed out waiting for ' + label); };
let browser, passed = 0; const pass = name => { passed++; console.log('PASS', name); };
try {
  await until(() => fetch(baseURL + '/health/live').then(r => r.ok), 'server', 60000);
  browser = tabsInView(await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist', '--enable-gpu'] }));
  const errors = [];
  const shape = { phone: devices['iPhone 13 landscape'], tablet: devices['iPad (gen 7) landscape'], desktop: { viewport: { width: 1280, height: 800 } } }[device];
  const student = async id => {
    const ctx = await browser.newContext({ ...shape, baseURL });
    assert.equal((await ctx.request.post('/api/auth/login', { data: { studentId: id, password: 'fixture' } })).status(), 200);
    await ctx.request.post('/api/pet/starter-egg/hatch', { headers: { 'Idempotency-Key': 'hatch-' + id }, data: {} });
    await ctx.request.post('/api/pet/life', { data: { id: 'town-guide-heard', actions: [{ kind: 'begin' }] } }); // the guide's welcome has been heard
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message)); page.on('response', r => { if (r.status() >= 500) errors.push(r.status() + ' ' + r.url()); });
    await page.goto('/pet'); await page.getByRole('button', { name: '海岸小鎮', exact: true }).click();
    await page.locator('.moonbay[data-ready="true"]').waitFor({ timeout: 120000 });
    return page;
  };
  const state = page => page.evaluate(() => window.__moonbay3dQuestDebug());
  const page = await student('H1');

  const audit = await page.evaluate(() => window.__moonbay3dAudit());
  assert.deepEqual(Object.entries(audit).filter(([, r]) => !r.arrived), []);
  pass(`all ${Object.keys(audit).length} destinations can be walked to, old and new`);

  // The harbour's art streams in after entry; nothing of it may delay the first island.
  await until(async () => Number(await page.locator('.moonbay').getAttribute('data-models')) >= 60, 'all models', 90000);
  assert.deepEqual(await page.evaluate(() => window.__moonbay3dUnreachable()), []);
  pass('every letter lantern can be walked under from its nearest path');
  const classmate = await student('H2'), outsider = await student('H3');

  await page.evaluate(() => window.__moonbay3dInteractNpc('penguin-keeper'));
  await page.locator('[data-qdiff="low"]').tap().catch(() => page.locator('[data-qdiff="low"]').click());
  const card = await page.locator('.coast3d-quest-card').boundingBox(), screen = page.viewportSize();
  assert.ok(card.y >= 0 && card.y + card.height <= screen.height + 1, 'the quest card fits the screen');
  const start = await page.locator('[data-qact="accept-lantern"]').boundingBox(); assert.ok(start.y + start.height <= screen.height);
  await page.screenshot({ path: path.join(output, `${device}-intro.png`) });
  await page.locator('[data-qact="accept-lantern"]').click();
  await page.locator('[data-coast="map"]').click(); await page.waitForTimeout(700); await page.screenshot({ path: path.join(output, `${device}-map.png`) });
  const left = Date.now(); await page.locator('[data-coast-place="harbour"]').click();
  await until(async () => await page.locator('.moonbay').getAttribute('data-district') === 'harbour', 'the walk to the harbour', 180000);
  pass(`the map button takes the pet from the square to the harbour (${Math.round((Date.now() - left) / 1000)} s)`);

  const { word, tiles } = (await state(page)).lanterns;
  const wrong = tiles.find(tile => !word.includes(tile.letter)); let found = 0;
  await page.evaluate(([x, z]) => window.__moonbay3dGo(x, z), [wrong.x, wrong.z]);
  await until(async () => ((await state(page)).lantern?.misses ?? 0) > 0 || (await state(page)).lanterns.found > 0, 'a lantern', 240000);
  while (true) {
    const now = (await state(page)).lanterns; if (!now.word) break;
    if (now.found === now.word.length) { await page.waitForTimeout(200); continue; } // the reward is on its way
    found = now.found; const goal = now.tiles.find(tile => !tile.found && tile.letter === now.word[now.found]);
    // Step away first when the pet already stands under the next letter.
    await page.evaluate(([x, z]) => window.__moonbay3dGo(x, z), [goal.x, goal.z]);
    if (found === 1) await page.screenshot({ path: path.join(output, `${device}-letters.png`) });
    await until(async () => { const next = (await state(page)).lanterns; return !next.word || next.found > found; }, `letter ${goal.letter} at ${goal.x.toFixed(1)},${goal.z.toFixed(1)}`, 240000);
  }
  await page.locator('[data-quest-modal="lantern-complete"]').waitFor({ timeout: 10000 });
  await page.screenshot({ path: path.join(output, `${device}-complete.png`) });
  assert.match(await page.locator('.coast3d-reward-pills').textContent(), /\+10/);
  pass(`walking under the lanterns spells ${word} and pays the reward`);

  await until(async () => (await state(classmate)).lights.count === 1, 'the classmate', 8000);
  assert.equal((await state(outsider)).lights.count, 0);
  pass('a classmate sees the new light at once; another class does not');

  for (let i = 0; i < 19; i++) assert.equal(await classmate.evaluate(key => fetch('/api/pet/coast/quests/complete', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key }, body: JSON.stringify({ questType: 'lantern', difficulty: 'low' }) }).then(r => r.status), 'fill-' + i), 200);
  await until(async () => (await state(page)).lanterns.lit, 'the lighthouse', 8000);
  await page.locator('[data-qact="close"]').first().click(); await page.reload(); // a page closed in the town opens there again by itself
  await page.locator('.moonbay[data-ready="true"]').waitFor({ timeout: 120000 });
  await until(async () => (await state(page)).lanterns.lit, 'the lighthouse after reload', 10000);
  pass('twenty words light the lighthouse for the class, and it stays lit after reopening');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ device, passed }));
} catch (error) {
  console.error(error); console.error(await browser?.contexts()[0]?.pages()[0]?.evaluate(() => ({ at: window.__moonbay3dPosition?.(), data: { ...document.querySelector('.moonbay')?.dataset } })).catch(() => null)); for (const [i, c] of (browser?.contexts() || []).entries()) await c.pages()[0]?.screenshot({ path: path.join(output, `fail-${i}.png`) }).catch(() => {}); process.exitCode = 1;
} finally { await browser?.close(); server.kill(); }
