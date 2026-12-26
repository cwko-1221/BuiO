// How heavy is one picture of Moonbay Coast for the graphics card? A fast card hides this: it shows 60 fps whatever
// the scene costs. Here every view is drawn many times without waiting for the screen, so the figure is the work itself.
// BUIO_GPU_DEVICE=tablet|desktop (default both), BUIO_GPU_DIST reuses a preview build, BUIO_GPU_SOFT=1 draws on the CPU
// (no graphics card at all) and reports the frames a pupil would get, BUIO_GPU_SHOTS=dir keeps a picture of each view,
// BUIO_GPU_QUERY=?graphics=lite opens the page with that query.
import { tabsInView } from './lib/tabs-in-view.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, writeFile, readFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { chromium, devices } from 'playwright';

const root = path.resolve(import.meta.dirname, '..'), output = path.join(root, 'tmp', 'coast-gpu'), dist = process.env.BUIO_GPU_DIST || path.join(output, 'dist');
await mkdir(output, { recursive: true });
if (!process.env.BUIO_GPU_DIST) {
  const built = spawnSync(process.execPath, [path.join(root, 'pet-app/node_modules/vite/bin/vite.js'), 'build', '--outDir', dist, '--emptyOutDir'], { cwd: path.join(root, 'pet-app'), env: { ...process.env, VITE_COAST3D_PREVIEW: '1' }, encoding: 'utf8' });
  if (built.status) throw Error(built.stderr);
}
const fixture = path.join(await mkdtemp(path.join(os.tmpdir(), 'buio-gpu-')), 'db.json');
await writeFile(fixture, JSON.stringify({ users: [{ studentid: 'R1', name: '小明', classname: '2A', role: 'student', language: 'zh-HK', passwordhash: bcrypt.hashSync('fixture', 4) }] }));
const free = net.createServer().listen(0, '127.0.0.1'); await once(free, 'listening');
const port = free.address().port; await new Promise(resolve => free.close(resolve));
const baseURL = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['server.js'], { cwd: root, windowsHide: true, stdio: 'ignore', env: { ...process.env, NODE_ENV: 'development', PORT: String(port), BUIO_JSON_DB_FILE: fixture, PET_APP_DIST_DIR: dist, MOCK_AUTH: '0', SUPABASE_DB_URL: '', DATABASE_URL: '' } });
const soft = process.env.BUIO_GPU_SOFT === '1', shots = process.env.BUIO_GPU_SHOTS;
const VIEWS = [['square', 121, 112, 0], ['village', 108, 134, 2.2], ['garden', 62, 92, .8], ['market', 72, 58, .4], ['harbour', 146, 256, .3],
  ['to-snow', 205, 154.6, -1.57], ['snowgate', 294, 155, -1.57], ['snowwood', 352, 122, -.4], ['castle', 331, 81, -.75], ['snowhome', 386, 124, 1.3], ['summit', 557, 90, 1.2]];
let browser;
try {
  for (const end = Date.now() + 60000; Date.now() < end; await new Promise(r => setTimeout(r, 200))) if (await fetch(baseURL + '/health/live').then(r => r.ok).catch(() => false)) break;
  browser = tabsInView(await chromium.launch({ channel: 'chrome', args: soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--ignore-gpu-blocklist', '--enable-gpu', '--disable-frame-rate-limit', '--disable-gpu-vsync'] }));
  for (const device of (process.env.BUIO_GPU_DEVICE || 'tablet,desktop').split(',')) {
    const ctx = await browser.newContext({ ...(device === 'tablet' ? devices['iPad (gen 7) landscape'] : { viewport: { width: 1366, height: 768 } }), baseURL });
    await ctx.request.post('/api/auth/login', { data: { studentId: 'R1', password: 'fixture' } });
    await ctx.request.post('/api/pet/starter-egg/hatch', { headers: { 'Idempotency-Key': 'hatch-R1' }, data: {} });
    const page = await ctx.newPage(); page.on('pageerror', e => console.log('ERR', e.message)); page.on('console', m => { if (/coast graphics/.test(m.text())) console.log(m.text()); if (m.type() === 'error') console.log('ERR', m.text().slice(0, 600)); });
    await page.goto('/pet' + (process.env.BUIO_GPU_QUERY || '')); await page.getByRole('button', { name: '海岸小鎮', exact: true }).click();
    const t0 = Date.now(); await page.locator('.moonbay[data-ready="true"]').waitFor({ timeout: 600000 });
    console.log(`\n## ${device} ready in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    if (process.env.BUIO_GPU_EVAL) { console.log(JSON.stringify(await page.evaluate(await readFile(process.env.BUIO_GPU_EVAL, 'utf8')), null, 1)); continue; }
    for (const [name, x, z, yaw] of VIEWS) {
      await page.evaluate(([x, z, yaw]) => { const view = window.__moonbay3dView; view.camera.rotate(yaw - view.camera.yaw, 0); return window.__moonbay3dPut(null, x, z); }, [x, z, yaw]); await page.waitForTimeout(soft ? 9000 : 1500);
      const r = await page.evaluate(([soft]) => window.__moonbay3dCost(soft ? 2 : 80), [soft]);
      console.log(`${name.padEnd(8)} ${r.ms.toFixed(2)} ms  ${r.size}  ${r.calls} draws  ${Math.round(r.triangles / 1000)}k tris  ${r.graphics}`);
      if (shots) { await mkdir(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, `${device}-${name}.png`) }); }
    }
    await ctx.close();
  }
} finally { await browser?.close(); server.kill(); }
