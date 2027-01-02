// Run with BUIO_REALMS_DIST pointing to a VITE_COAST3D_PREVIEW=1 build.
// Also run with BUIO_RECOVERY_ENGINE=webkit. Uses only a temporary local classroom.
import { tabsInView } from './lib/tabs-in-view.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import sharp from 'sharp';
import { chromium, webkit, devices } from 'playwright';

const root = path.resolve(import.meta.dirname, '..');
const dist = process.env.BUIO_REALMS_DIST;
assert.ok(dist, 'Set BUIO_REALMS_DIST to a coast preview build');
const dir = await mkdtemp(path.join(os.tmpdir(), 'buio-coast-recovery-'));
const fixture = path.join(dir, 'db.json');
await writeFile(fixture, JSON.stringify({ users: [{
  studentid: 'R1', name: '小明', classname: '2A', role: 'student',
  language: 'zh-HK', passwordhash: bcrypt.hashSync('fixture', 4),
}] }));
const free = createServer().listen(0, '127.0.0.1');
await once(free, 'listening');
const port = free.address().port;
await new Promise(resolve => free.close(resolve));
const baseURL = 'http://127.0.0.1:' + port;
const server = spawn(process.execPath, ['server.js'], {
  cwd: root, windowsHide: true, stdio: 'ignore',
  env: { ...process.env, NODE_ENV: 'development', PORT: String(port),
    BUIO_JSON_DB_FILE: fixture, PET_APP_DIST_DIR: path.resolve(dist), MOCK_AUTH: '0',
    SUPABASE_DB_URL: '', DATABASE_URL: '' },
});
let browser;
try {
  for (let i = 0; i < 300; i++) {
    if (await fetch(baseURL + '/health/live').then(r => r.ok).catch(() => false)) break;
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  const safari = process.env.BUIO_RECOVERY_ENGINE === 'webkit';
  browser = safari ? await webkit.launch() :
    tabsInView(await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist', '--enable-gpu'] }));
  const ctx = await browser.newContext({ ...devices['iPad (gen 7) landscape'], baseURL });
  assert.ok((await ctx.request.post('/api/auth/login', { data: { studentId: 'R1', password: 'fixture' } })).ok());
  assert.ok((await ctx.request.post('/api/pet/starter-egg/hatch', { headers: { 'Idempotency-Key': 'recovery-hatch' }, data: {} })).ok());
  await ctx.request.post('/api/pet/life', { data: { id: 'town-guide-heard', actions: [{ kind: 'begin' }] } }); // the guide's welcome has been heard
  const page = await ctx.newPage(), errors = [];
  const floorURL = /\/pet\/assets\/seabed-[0-9a-f]{16}\.bin$/;
  const floorRequests = [];
  page.on('response', response => { if (floorURL.test(response.url())) floorRequests.push(response.status()); });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error' && !/Failed to load resource/.test(msg.text())) errors.push(msg.text()); });
  await page.goto('/pet');
  const ready = () => page.locator('#park-root[data-ready="true"]').waitFor({ timeout: 120000 });
  // The compact room exposes the door even when the tab list is collapsed.
  const enter = () => page.locator('[data-tab="park"]:visible, [data-act="out"]:visible').first().click();
  const state = () => page.evaluate(() => {
    const v = window.__moonbay3dView, canvas = v.renderer.domElement;
    return { memory: v.memory, pixels: canvas.width * canvas.height, last: v.last,
      x: window.__moonbay3dPosition().x, layers: Object.keys(v.layers), textures: v.renderer.info.memory.textures };
  });
  const lose = async () => {
    await page.evaluate(() => {
      const gl = window.__moonbay3dView.renderer.getContext();
      gl.getExtension('WEBGL_lose_context').loseContext();
    });
    await page.waitForFunction(() => window.__moonbay3dView?.failed, null, { timeout: 5000 });
  };
  const alive = async () => {
    const s = await state();
    await page.waitForFunction(t => window.__moonbay3dView?.last > t + 300, s.last, { timeout: 6000 });
    assert.equal(await page.evaluate(() => window.__moonbay3dView.renderer.getContext().getError()), 0);
    return state();
  };
  // A browser can report hundreds of successful draws but present only the
  // clear colour. Sample the middle of the composited view, away from the HUD.
  const picture = async label => {
    await alive();
    const { width, height } = page.viewportSize();
    const png = await page.screenshot({ clip: { x: Math.floor(width * .25), y: Math.floor(height * .28),
      width: Math.floor(width * .5), height: Math.floor(height * .43) } });
    const { channels } = await sharp(png).stats();
    const contrast = Math.max(...channels.slice(0, 3).map(c => c.stdev));
    assert.ok(contrast > 8, label + ': blank 3D picture, channel deviation ' + contrast);
    console.log('PASS visible scene', label, Math.round(contrast));
  };

  await page.evaluate(() => {
    const timer = setInterval(() => {
      if (!window.__moonbay3dView?.probing) return;
      clearInterval(timer);
      window.qaHiddenAt = window.__moonbay3dView.highestProgress;
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    }, 5);
  });
  await enter(); await ready();
  assert.equal(await page.evaluate(() => window.qaHiddenAt), 99);
  const start = await alive();
  assert.equal(start.memory, 2);
  assert.deepEqual([...start.layers].sort(), ['sea', 'sky'], 'an ordinary iPad has everything before it opens');
  assert.deepEqual(floorRequests, [200]);
  assert.ok(start.pixels <= 1900000);
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(1100);
  await page.keyboard.up('ArrowRight');
  assert.ok(Math.abs((await state()).x - start.x) > .4);
  console.log('PASS resumed and moved after hiding at 99%', start);
  await picture('town');

  // Turned round or beside another app, the canvas takes the new shape: as many pixels to the point across as down.
  const even = async label => {
    // The page lays itself out again a frame or two after the window has its new size.
    await page.waitForFunction(() => {
      const c = window.__moonbay3dView.renderer.domElement, across = c.width / c.clientWidth, down = c.height / c.clientHeight;
      return Math.abs(across / down - 1) < .02 && across > 1.3;
    }, null, { timeout: 5000 }).catch(() => assert.fail(label + ': the canvas did not take the new shape'));
  };
  const old = await page.evaluate(() => window.__moonbay3dView.pixelBudget);
  // Playwright's WebKit on Windows presents nothing after any change of a live canvas's size; Safari does.
  const turnedPicture = label => safari ? alive() : picture(label);
  await page.setViewportSize({ width: 380, height: 810 });
  await even('split');
  await turnedPicture('split');
  await page.setViewportSize({ width: 810, height: 1080 });
  await even('portrait');
  await turnedPicture('portrait');
  await page.setViewportSize({ width: 1080, height: 810 });
  await even('landscape');
  await turnedPicture('landscape');
  assert.ok(await page.evaluate(() => window.__moonbay3dView.pixelBudget) <= old, 'the sharpness may go down during a visit, never up');
  console.log('PASS the canvas follows the window, and turning it back gives no more pixels than before');

  // From here on as an iPad that has lost the 3D once: it fetches the sky and the sea on the way there.
  // A loss just after coming back from another app is Safari's doing and spares nothing (compare the hiding above).
  await page.waitForFunction(() => performance.now() - window.__moonbay3dView.cameBack > 5000);
  await lose(); await ready();
  const spared = await alive();
  assert.equal(spared.memory, 3);
  assert.ok(spared.pixels <= 1200000);
  assert.deepEqual(spared.layers, []);
  await picture('restored 3');
  floorRequests.length = 0;

  // A change of plans while the sea downloads must not carry the pet off
  // later. Delay only the GLB, independently of real bandwidth and browser.
  const go = (x,z,y) => page.evaluate(([x,z,y]) => window.__moonbay3dPut(null,x,z,y),[x,z,y]);
  const seaURL = /\/pet\/assets\/undersea-[\w-]+\.glb(\?.*)?$/;
  let unblock;
  const gate = new Promise(resolve => { unblock = resolve; });
  await page.route(seaURL, async route => { await gate; await route.continue(); }, { times: 1 });
  assert.deepEqual(floorRequests, [], 'no sea data during boot');
  try {
    // A spared device begins nearer to the end of the pier than others do.
    await go(146,268);
    await page.waitForFunction(()=>window.__moonbay3dView.opening.has('sea'));
    await go(146,284,-.7);
    await page.waitForFunction(()=>window.__moonbay3dView.pendingDive);
    await go(189,43);
    await alive();
    assert.deepEqual(await page.evaluate(()=>[...window.__moonbay3dView.opening.keys()]), ['sea']);
    await go(121,117);
  } finally { unblock(); }
  const settled = () => page.waitForFunction(()=>!window.__moonbay3dView.opening.size,null,{timeout:90000});
  await settled();
  assert.deepEqual(floorRequests,[200]);
  assert.deepEqual((await state()).layers,['sea']);
  assert.equal(await page.evaluate(()=>window.__moonbay3dView.realm?.id??null),null);
  console.log('PASS single pending realm and cancelled dive');
  const inSea = () => page.waitForFunction(()=>window.__moonbay3dView.realm?.id==='sea', null, {timeout:90000});
  let first;
  for(let i=0;i<5;i++){
    await go(146,284,-.7);await inSea();await alive();
    if(i===0)await picture('first dive');
    await go(121,117);await alive();
    if(i===1)first=await state();
  }
  const after=await state();
  assert.ok(after.textures <= first.textures+2,'GPU texture count grew on repeated dives');
  assert.deepEqual(floorRequests,[200]);
  console.log('PASS five dives reuse the same sea',first.textures,after.textures);
  await go(193,44);
  await page.waitForFunction(()=>window.__moonbay3dView.opening.has('sky'));
  for (const [level, cap] of [[4, 900000]]) {
    await lose(); await ready();
    const recovered = await alive();
    assert.equal(recovered.memory, level);
    assert.ok(recovered.pixels <= cap);
    assert.equal(await page.locator('#park-root canvas').count(), 1);
    console.log('PASS recovered from WEBGL_lose_context', recovered);
    await picture('restored ' + level);
    assert.deepEqual(recovered.layers,[]);
    if(level===4){
      await page.route(floorURL, route=>route.fulfill({status:503,body:'unavailable'}),{times:1});
      await go(146,284,-.7);
      await inSea();await settled();await picture('procedural sea');
      assert.deepEqual(floorRequests,[200,503]);
      console.log('PASS fallback after interrupted sky and missing height data');
    }
  }
  await lose();
  await page.evaluate(() => window.__moonbay3dView.options.close());
  await page.waitForTimeout(2700);
  assert.ok(await page.locator('#park-root').isHidden());
  assert.equal(await page.evaluate(() => !!window.__moonbay3dView), false);
  console.log('PASS leaving cancels a pending automatic retry');

  const blocked = [];
  await page.route(/\/pet\/assets\/(snow|future)-[\w-]+\.glb(\?.*)?$/, route => {
    const file = new URL(route.request().url()).pathname.split('/').pop();
    if (!/^(snow|future)-[\w-]{8}\.glb$/.test(file)) return route.continue();
    blocked.push(file);
    return route.fulfill({ status: 503, body: 'temporary outage' });
  });
  await enter(); await ready(); await alive();
  await picture('district download failure');
  assert.equal(new Set(blocked).size, 2);
  assert.ok(blocked.length >= 4);
  assert.equal(await page.locator('[data-coast-place="snow"],[data-coast-place="future"]').count(), 0);
  console.log('PASS two district outages did not block town entry', blocked);

  await lose();
  await page.locator('[data-coast="retry"]').waitFor({ timeout: 5000 });
  assert.equal(await page.locator('#park-root[data-ready="true"]').count(), 0);
  assert.deepEqual(errors, []);
  console.log('PASS repeated losses stop at the retry limit');
} finally {
  await browser?.close();
  server.kill();
}
