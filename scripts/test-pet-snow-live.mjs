// The Snow Kingdom on the real server, in a real browser: every path can be walked, the lift goes up, skis and a
// snowmobile come down, the Dragon Run is timed, two pupils race down it on snowmobiles, and a classmate sees the skier, the snowmobile and the snowman.
// BUIO_SNOW_DEVICE=desktop|tablet (default desktop); BUIO_SNOW_DIST reuses a preview build.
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

const root = path.resolve(import.meta.dirname, '..'), device = process.env.BUIO_SNOW_DEVICE || 'desktop', output = path.join(root, 'tmp', 'snow-live');
const dist = process.env.BUIO_SNOW_DIST || path.join(output, 'dist');
await mkdir(output, { recursive: true });
if (!process.env.BUIO_SNOW_DIST) {
  const built = spawnSync(process.execPath, [path.join(root, 'pet-app/node_modules/vite/bin/vite.js'), 'build', '--outDir', dist, '--emptyOutDir'], { cwd: path.join(root, 'pet-app'), env: { ...process.env, VITE_COAST3D_PREVIEW: '1' }, encoding: 'utf8' });
  assert.equal(built.status, 0, built.stderr);
}
const fixture = path.join(await mkdtemp(path.join(os.tmpdir(), 'buio-snow-')), 'db.json');
await writeFile(fixture, JSON.stringify({ users: [['S1', '小明'], ['S2', '小美']].map(([studentid, name]) => ({ studentid, name, classname: '2A', role: 'student', language: 'zh-HK', passwordhash: bcrypt.hashSync('fixture', 4) })) }));
const free = net.createServer().listen(0, '127.0.0.1'); await once(free, 'listening');
const port = free.address().port; await new Promise(resolve => free.close(resolve));
const baseURL = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['server.js'], { cwd: root, windowsHide: true, stdio: 'ignore', env: { ...process.env, NODE_ENV: 'development', PORT: String(port), BUIO_JSON_DB_FILE: fixture, PET_APP_DIST_DIR: dist, MOCK_AUTH: '0', SUPABASE_DB_URL: '', DATABASE_URL: '' } });
const until = async (check, label, ms) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise(r => setTimeout(r, 120))) { const value = await Promise.resolve().then(check).catch(() => false); if (value) return value; }
  throw Error('Timed out waiting for ' + label);
};
let browser, passed = 0; const pass = name => { passed++; console.log('PASS', name); };
try {
  await until(() => fetch(baseURL + '/health/live').then(r => r.ok), 'server', 60000);
  browser = tabsInView(await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist', '--enable-gpu'] }));
  const errors = [], shape = { tablet: devices['iPad (gen 7) landscape'], desktop: { viewport: { width: 1280, height: 800 } } }[device];
  const student = async id => {
    const ctx = await browser.newContext({ ...shape, baseURL });
    assert.equal((await ctx.request.post('/api/auth/login', { data: { studentId: id, password: 'fixture' } })).status(), 200);
    await ctx.request.post('/api/pet/starter-egg/hatch', { headers: { 'Idempotency-Key': 'hatch-' + id }, data: {} });
    await ctx.request.post('/api/pet/life', { data: { id: 'town-guide-heard', actions: [{ kind: 'begin' }] } }); // the guide's welcome has been heard
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' || /moonbay/.test(m.text())) errors.push(m.text()); });
    await page.goto('/pet'); await page.getByRole('button', { name: '海岸小鎮', exact: true }).click();
    await page.locator('.moonbay[data-ready="true"]').waitFor({ timeout: 120000 });
    return page;
  };
  const page = await student('S1'), mate = await student('S2');
  const put = (who, ...spot) => who.evaluate(spot => window.__moonbay3dPut(null, ...spot), spot);
  const tool = async name => { const button = page.locator(`[data-snow="${name}"]:not([disabled])`); await button.waitFor({ timeout: 8000 }); await button.click(); };
  const here = () => page.evaluate(() => { const v = window.__moonbay3dView, p = v.play; return { ...window.__moonbay3dPosition(), lift: p.onLift, skis: p.onSkis, ride: v.ride?.id ?? null }; });
  // Steer by the arrow keys towards one spot after another, whichever way the camera faces.
  const steer = async (points, near, ms) => {
    let i = 0; const down = new Set();
    const set = async want => { for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) if (want.includes(key) !== down.has(key)) { if (want.includes(key)) { down.add(key); await page.keyboard.down(key); } else { down.delete(key); await page.keyboard.up(key); } } };
    try {
      for (const end = Date.now() + ms; i < points.length; await page.waitForTimeout(45)) {
        if (Date.now() > end) { await page.screenshot({ path: path.join(output, 'stuck.png') }); throw Error(`Stuck on the way to ${points[i]}: ${JSON.stringify(await here())}`); }
        const s = await page.evaluate(() => ({ ...window.__moonbay3dPosition(), yaw: window.__moonbay3dView.camera.yaw })), dx = points[i][0] - s.x, dz = points[i][1] - s.z, d = Math.hypot(dx, dz);
        if (d < near) { i++; continue; }
        const right = dx * Math.cos(s.yaw) - dz * Math.sin(s.yaw), back = dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw);
        await set([back / d < -.3 ? 'ArrowUp' : back / d > .5 ? 'ArrowDown' : '', right / d < -.22 ? 'ArrowLeft' : right / d > .22 ? 'ArrowRight' : '']);
      }
    } finally { await set([]); }
  };

  // Each leg is tried for 400 m at most, so the way home does not begin on the summit.
  const walked = await page.evaluate(() => Object.entries(window.__moonbay3dAudit(['snow-village', 'snow-castle', 'snow-village', 'snow-half', 'snow-summit', 'snow-half', 'snow-lake', 'snow-meadow', 'village', 'square'], true)).filter(([, v]) => !v.arrived));
  assert.deepEqual(walked, []); pass('from the square over the bridge to every place in the Snow Kingdom, and home again, on foot');

  await put(mate, 551, 100); await put(page, 329, 144.5); await page.waitForTimeout(500);
  await tool('ski'); await tool('lift');
  await until(async () => (await here()).lift, 'the lift', 4000);
  await until(async () => { const s = await here(); return !s.lift && s.skis && s.y > 135; }, 'the summit', 90000); pass('the chair lift carries a skier to the summit, above the height where the Sky City begins');
  assert.equal(await page.evaluate(() => window.__moonbay3dRealm().id), null);
  await until(() => mate.evaluate(() => window.__moonbay3dView.play.skiers.size), 'the classmate to see the skier', 8000); pass('a classmate sees the skis');
  const gates = await page.evaluate(() => { const { gates, arches: { start, finish } } = window.__moonbay3dView.snow; return [[start.x, start.z], ...gates.map(g => [g.x, g.z]), [finish.x + Math.sin(finish.yaw) * 3, finish.z + Math.cos(finish.yaw) * 3]]; });
  await steer(gates, 2.6, 150000);
  const result = await until(async () => { const text = await page.locator('.coast3d-status-text').textContent(); return /完成雪龍道/.test(text) && text; }, 'the result', 6000);
  assert.match(result, /旗門 \d+\/18/); pass('the Dragon Run is timed: ' + result.trim());
  await tool('ski');

  // ---- the race: both take a snowmobile on the summit, sit in the starting seats, and off they go together
  const race = who => who.evaluate(() => { const r = window.__moonbay3dView.play.race; return { ...r.view, docked: r.docked?.t }; });
  const berths = await page.evaluate(() => window.__moonbay3dView.snow.sleds);
  for (const [who, k, id] of [[page, 1, 'sled-blue'], [mate, 2, 'sled-green']]) {
    await put(who, berths[k].at[0] + Math.cos(berths[k].yaw) * 1.1, berths[k].at[1] - Math.sin(berths[k].yaw) * 1.1); await who.bringToFront();
    await until(() => who.evaluate(id => window.__moonbay3dRealm().nearRide === id, id), 'the snowmobile', 8000);
    await who.keyboard.press('f'); await until(() => who.evaluate(id => window.__moonbay3dView.ride?.id === id, id), 'the ride', 5000);
  }
  await until(() => mate.evaluate(() => window.__moonbay3dRealm().rides.find(r => r.id === 'sled-blue').rider), 'the classmate to see who rides', 5000);
  for (const who of [page, mate]) {
    await who.bringToFront(); const sit = who.locator('[data-snow="race-sit"]:not([disabled])'); await sit.waitFor({ timeout: 8000 }); await sit.click();
    await until(async () => (await race(who)).docked === 1, 'the seat', 8000);
  }
  await until(async () => (await race(page)).seats.filter(Boolean).length === 2, 'both seats', 5000); pass('two pupils drive into the starting seats and see one another there');
  const shaders = () => page.evaluate(() => window.__moonbay3dView.renderer.info.programs.length), known = await shaders();
  const start = page.locator('[data-snow="race-start"]:not([disabled])'); await page.bringToFront(); await start.click();
  await until(async () => (await race(mate)).phase === 'count', 'the countdown', 4000); const held = await here(); await page.keyboard.down('ArrowUp');
  await until(() => page.locator('.coast3d-race-count').getAttribute('data-n').then(n => n === '1'), 'the count of one', 6000);
  const still = await here(); await page.keyboard.up('ArrowUp'); assert.ok(Math.hypot(still.x - held.x, still.z - held.z) < .05, 'nobody leaves before the start');
  // Steered from inside the page by the arrow keys, so that a slow test machine does not make a bad driver.
  const drive = who => who.evaluate(() => {
    const v = window.__moonbay3dView, { gates, arches: { finish } } = v.snow, down = new Set(); let k = 0; window.__home = false;
    const key = (code, on) => { if (on === down.has(code)) return; on ? down.add(code) : down.delete(code); window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, key: code, bubbles: true })); };
    const way = () => {
      const g = gates[k] ?? finish, p = window.__moonbay3dPosition(), on = (p.x - g.x) * Math.sin(g.yaw) + (p.z - g.z) * Math.cos(g.yaw);
      if (!v.driver || (k >= gates.length && on > 2)) { for (const c of [...down]) key(c, false); window.__home = true; return; }
      if (gates[k] && on > 0) k++;
      const aim = Math.atan2(g.x - p.x, g.z - p.z), off = Math.atan2(Math.sin(aim - v.driver.yaw), Math.cos(aim - v.driver.yaw)), sharp = Math.abs(off) > .45 && v.driver.speed > 8;
      key('ArrowUp', !sharp); key('ArrowDown', false); key('ArrowLeft', off > .06); key('ArrowRight', off < -.06); requestAnimationFrame(way);
    }; way();
  });
  await until(async () => (await race(page)).phase === 'run', 'the start', 6000); await Promise.all([drive(page), drive(mate)]);
  await until(() => page.evaluate(() => window.__home), 'the finish', 110000); await page.screenshot({ path: path.join(output, 'race-' + device + '.png') });
  await mate.bringToFront(); await until(() => mate.evaluate(() => window.__home), 'the classmate to finish', 110000);
  await page.bringToFront(); await until(async () => (await race(page)).phase === 'idle', 'the result', 60000);
  const { racers } = await race(page), [mine] = racers.filter(r => r.name === '小明');
  assert.equal(racers.length, 2); for (const r of racers) { assert.ok(r.time > 16000 && r.place, r.name + ' came home'); assert.ok(r.hits >= 11 && r.score >= 2000, JSON.stringify(r)); }
  assert.deepEqual(racers.map(r => r.place).sort(), [1, 2]); assert.equal(await page.locator('.coast3d-race-sheet li').count(), 2);
  pass('a countdown, checkpoints, stars, points and places: ' + racers.map(r => `${r.name} ${r.hits}/18 ${r.score} ${(r.time / 1000).toFixed(1)}s`).join(', '));
  assert.equal(await shaders(), known); pass('no shader is built on the way');
  await page.locator('[data-race="again"]').click(); await until(async () => (await race(page)).docked === 1, 'the seat again', 8000); assert.ok((await here()).y > 135);
  await until(async () => (await race(mate)).seats.some(p => p?.id === mine.id), 'the class to see the seat taken', 5000);
  await page.locator('[data-snow="race-leave"]').click(); await until(async () => !(await race(mate)).seats.some(Boolean), 'the seat to be free', 5000); pass('back to a seat for another race, and out of it again');

  // ---- and a snowmobile climbs as well as it goes down
  await page.evaluate(() => { const v = window.__moonbay3dView, p = v.driver.position(); v.driver.stand(320, v.snow.ground(320, 166), 166, 1.2); v.camera.shift(320 - p.x, 0, 166 - p.z); });
  await page.keyboard.down('Shift');
  const up = await page.evaluate(() => { const g = window.__moonbay3dView.snow, a = g.arches; return [[a.finish.x, a.finish.z], ...g.gates.map(p => [p.x, p.z]).reverse(), [a.start.x + Math.sin(a.start.yaw) * 6, a.start.z + Math.cos(a.start.yaw) * 6]]; });
  await steer(up, 4.5, 170000);
  await page.keyboard.up('Shift'); await page.waitForTimeout(2500); await page.keyboard.press('f');
  await until(async () => !(await here()).ride, 'getting off', 5000); assert.ok((await here()).y > 130); pass('a snowmobile climbs from the village to the summit');
  const left = await until(() => mate.evaluate(() => { const r = window.__moonbay3dRealm().rides.find(r => r.id === 'sled-blue'); return r.rider === null && !r.home && r.at; }), 'the parked snowmobile', 5000);
  assert.ok(left[1] > 130); pass('it stays where it was left, for the class');

  await put(page, 350, 200); await put(mate, 345, 206); await page.waitForTimeout(500); await tool('snowman');
  await steer([[358, 200], [358, 207], [352, 207]], 1, 40000); await tool('place'); await page.waitForTimeout(700);
  for (const round of [3.2, 2.6]) {
    const [x, , z] = await page.evaluate(() => window.__moonbay3dView.play.building.row.at);
    // Round the snowman, which stands in the way like anything else, never through it.
    await steer([[x - 1.9, z - round * .7], [x + round, z - round], [x + round, z + round * .7], [x - 1.9, z + round * .7], [x - 1.9, z]], 1, 40000); await tool('place'); await page.waitForTimeout(900);
  }
  await page.locator('[data-part="hat"][data-value="2"]').click(); await page.locator('[data-part="scarf"][data-value="1"]').click();
  await page.screenshot({ path: path.join(output, 'snowman.png') }); await page.locator('[data-part="done"]').click();
  const seen = await until(() => mate.evaluate(() => [...window.__moonbay3dView.play.crowd.rows.values()].find(r => r.stage === 4)), 'the finished snowman', 6000);
  assert.deepEqual([seen.name, seen.look.slice(0, 2)], ['小明', [2, 1]]); pass('a snowman is rolled, stacked and dressed, and the class sees it with its builder\'s name');

  await page.evaluate(() => window.__moonbay3dView.setMap(true));
  assert.equal(await page.locator('[data-coast-place^="snow-"]').count(), 7); pass('the map is the isle\'s own');
  assert.deepEqual(errors, []); pass('no errors on the way');
  console.log(passed + ' checks passed on ' + device);
} finally { await browser?.close(); server.kill(); }
