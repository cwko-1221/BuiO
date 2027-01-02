// Captures a full panoramic, district-by-district, and mood/weather visual suite of Moonbay Coast
// plus GPU cost metrics, for the Genshin-tier visual critic loop.
// Usage: node scripts/capture-moonbay-panorama.mjs [roundName]
import { tabsInView } from './lib/tabs-in-view.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { chromium } from 'playwright';

const root = path.resolve(import.meta.dirname, '..');
const round = process.argv[2] || 'round-1';
const outDir = path.join(root, 'artifacts', 'genshin-review', round);
const dist = process.env.BUIO_REVIEW_DIST || path.join(root, 'tmp', 'coast-review-dist');
await mkdir(outDir, { recursive: true });
await mkdir(path.dirname(dist), { recursive: true });

if (!process.env.BUIO_SKIP_BUILD) {
  console.log('Building preview bundle (VITE_COAST3D_PREVIEW=1)...');
  const built = spawnSync(
    process.execPath,
    [path.join(root, 'pet-app/node_modules/vite/bin/vite.js'), 'build', '--outDir', dist, '--emptyOutDir'],
    { cwd: path.join(root, 'pet-app'), env: { ...process.env, VITE_COAST3D_PREVIEW: '1' }, encoding: 'utf8' }
  );
  if (built.status) {
    console.error(built.stdout);
    console.error(built.stderr);
    throw new Error('Vite preview build failed');
  }
}

const fixture = path.join(await mkdtemp(path.join(os.tmpdir(), 'buio-genshin-')), 'db.json');
await writeFile(
  fixture,
  JSON.stringify({
    users: [
      {
        studentid: 'R1',
        name: '小明',
        classname: '2A',
        role: 'student',
        language: 'zh-HK',
        passwordhash: bcrypt.hashSync('fixture', 4),
      },
    ],
  })
);

const free = net.createServer().listen(0, '127.0.0.1');
await once(free, 'listening');
const port = free.address().port;
await new Promise(resolve => free.close(resolve));
const baseURL = `http://127.0.0.1:${port}`;

const server = spawn(process.execPath, ['server.js'], {
  cwd: root,
  windowsHide: true,
  stdio: 'ignore',
  env: {
    ...process.env,
    NODE_ENV: 'development',
    PORT: String(port),
    BUIO_JSON_DB_FILE: fixture,
    PET_APP_DIST_DIR: dist,
    MOCK_AUTH: '0',
    SUPABASE_DB_URL: '',
    DATABASE_URL: '',
  },
});

const GROUND_VIEWS = [
  { file: '01-hero-square.png', x: 121, z: 117.1, yaw: 0, pitch: 0.21, sky: 'day', label: 'Crescent Square Entrance' },
  { file: '04-village-lane.png', x: 134, z: 152, yaw: 0.45, pitch: 0.24, sky: 'day', label: 'Pineshade Village Lane' },
  { file: '05-meadow-hillside.png', x: 126.5, z: 160.2, yaw: 0.14, pitch: 0.19, sky: 'day', label: 'Meadow & Hillside' },
  { file: '06-garden-gazebo.png', x: 59, z: 94, yaw: 1.05, pitch: 0.21, sky: 'day', label: 'Windbell Gardens & Gazebo' },
  { file: '07-market-plaza.png', x: 68.2, z: 60.2, yaw: 0.36, pitch: 0.16, sky: 'day', label: 'Tangerine Market' },
  { file: '08-observatory-vista.png', x: 179.6, z: 42.6, yaw: 2.34, pitch: 0.17, sky: 'day', label: 'Jade Observatory Overlook' },
  { file: '09-marina-shore.png', x: 222.5, z: 92, yaw: 1.78, pitch: 0.19, sky: 'day', label: 'Tideglass Marina & Coastline' },
  { file: '10-harbour-square.png', x: 146, z: 256, yaw: 0.0, pitch: 0.13, sky: 'day', label: 'Starsail Harbour Square' },
  { file: '11-dusk-square.png', x: 121, z: 117.1, yaw: 0.08, pitch: 0.20, sky: 'dusk', label: 'Golden Hour Dusk — Square' },
  { file: '12-night-village.png', x: 134, z: 155, yaw: 0.34, pitch: 0.06, sky: 'night', label: 'Starry Night — Village' },
];

// Panoramic camera shots WITH real atmospheric fog, sky dome, and shadows!
const PANORAMA_VIEWS = [
  {
    file: '02-panorama-wide.png',
    eye: [122, 26, 188],
    focus: [121, 6, 86],
    fov: 50,
    fogScale: 0.55,
    sky: 'day',
    label: 'Elevated Wide Town Panorama (South -> North)',
  },
  {
    file: '03-panorama-aerial.png',
    eye: [132, 92, 315],
    focus: [128, 4, 138],
    fov: 46,
    fogScale: 0.22,
    sky: 'day',
    label: 'Full Twin-Island Aerial Panorama',
  },
];

const errors = [];
let browser;
try {
  for (const end = Date.now() + 60000; Date.now() < end; await new Promise(r => setTimeout(r, 200))) {
    if (await fetch(baseURL + '/health/live').then(r => r.ok).catch(() => false)) break;
  }

  browser = tabsInView(await chromium.launch({
    channel: 'chrome',
    args: ['--ignore-gpu-blocklist', '--enable-gpu', '--disable-frame-rate-limit', '--disable-gpu-vsync'],
  }));

  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, baseURL });
  await ctx.request.post('/api/auth/login', { data: { studentId: 'R1', password: 'fixture' } });
  await ctx.request.post('/api/pet/starter-egg/hatch', { headers: { 'Idempotency-Key': 'hatch-R1' }, data: {} });

  const page = await ctx.newPage();
  page.on('pageerror', e => {
    errors.push('PAGEERROR: ' + e.message);
    console.log('ERR', e.message);
  });
  page.on('console', m => {
    if (/coast graphics/.test(m.text())) console.log(m.text());
    if (m.type() === 'error') {
      errors.push('CONSOLE_ERR: ' + m.text().slice(0, 400));
      console.log('ERR', m.text().slice(0, 400));
    }
  });

  await page.goto('/pet');
  await page.getByRole('button', { name: '海岸小鎮', exact: true }).click();
  const t0 = Date.now();
  await page.locator('.moonbay[data-ready="true"]').waitFor({ timeout: 300000 });
  console.log(`Coast ready in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  await page.waitForTimeout(2200);

  async function setSkyMode(mode) {
    await page.evaluate(m => {
      const btn = document.querySelector(`.coast-light button[data-sky="${m}"]`);
      if (btn) btn.click();
    }, mode);
    await page.waitForTimeout(1600);
  }

  // Capture ground & district views
  let currentSky = 'day';
  const metrics = {};
  for (const v of GROUND_VIEWS) {
    if (v.sky !== currentSky) {
      await setSkyMode(v.sky);
      currentSky = v.sky;
    }
    await page.evaluate(
      async ({ x, z, yaw, pitch }) => {
        const view = window.__moonbay3dView;
        await window.__moonbay3dPut(null, x, z);
        view.camera.rotate(yaw - view.camera.yaw, pitch - view.camera.pitch);
      },
      v
    );
    await page.waitForTimeout(1300);
    await page.screenshot({ path: path.join(outDir, v.file) });
    if (['01-hero-square.png', '04-village-lane.png', '10-harbour-square.png'].includes(v.file)) {
      const r = await page.evaluate(() => window.__moonbay3dCost(40));
      metrics[v.file] = r;
      console.log(`GPU ${v.file.padEnd(22)} ${r.ms.toFixed(2)} ms | ${r.calls} draws | ${Math.round(r.triangles / 1000)}k tris | ${r.graphics}`);
    }
    console.log(`Captured ${v.file} (${v.label})`);
  }

  // Switch back to day for panoramas
  if (currentSky !== 'day') {
    await setSkyMode('day');
    currentSky = 'day';
  }

  // Capture elevated & aerial panoramic vistas WITH real sky dome, atmosphere & full island loaded
  for (const p of PANORAMA_VIEWS) {
    const b64 = await page.evaluate(async ({ eye, focus, fov, fogScale }) => {
      const view = window.__moonbay3dView;
      const T = window.__moonbay3dThree;
      const renderer = view.renderer;
      const scene = view.scene;
      const island = view.island;
      const sun = view.sun;
      const sz = renderer.getSize(new T.Vector2());
      const cam = new T.PerspectiveCamera(fov, sz.x / sz.y, 0.25, 900);
      cam.layers.enable(1);
      cam.position.set(...eye);
      cam.lookAt(...focus);
      cam.updateMatrixWorld();

      const fog = scene.fog;
      const origDensity = fog ? fog.density : 0;
      const origSunPos = sun.position.clone();
      const origSunTarget = sun.target.position.clone();
      const sc = sun.shadow.camera;
      const origBounds = { left: sc.left, right: sc.right, top: sc.top, bottom: sc.bottom, far: sc.far };

      try {
        if (view.layers?.sky?.realm) view.layers.sky.realm.group.visible = false;
        if (view.links?.city) view.links.city.visible = false;
        if (view.links?.balloons?.[1]?.object) view.links.balloons[1].object.visible = false;
        island.showChunks(focus[0], focus[2], true, true);
        if (fog) fog.density = origDensity * fogScale;
        island.sky.mesh.visible = true;
        island.sky.mesh.position.set(eye[0], eye[1] * 0.82, eye[2]);
        island.frameScenery(cam, { x: focus[0], y: focus[1], z: focus[2] }, false, false, false);
        sun.target.position.set(...focus);
        sun.position.copy(sun.target.position).add(new T.Vector3(-90, 145, 70));
        Object.assign(sc, { left: -145, right: 145, top: 145, bottom: -145, far: 420 });
        sc.updateProjectionMatrix();
        sun.target.updateMatrixWorld();
        renderer.shadowMap.needsUpdate = true;
        island.fountain.update(renderer, scene, cam, true);
        if (view.post) view.post.render(scene, cam, true);
        else renderer.render(scene, cam);
        return renderer.domElement.toDataURL('image/png').split(',')[1];
      } finally {
        if (fog) fog.density = origDensity;
        sun.position.copy(origSunPos);
        sun.target.position.copy(origSunTarget);
        sun.target.updateMatrixWorld();
        Object.assign(sc, origBounds);
        sc.updateProjectionMatrix();
        renderer.shadowMap.needsUpdate = true;
      }
    }, p);
    await writeFile(path.join(outDir, p.file), Buffer.from(b64, 'base64'));
    console.log(`Captured ${p.file} (${p.label})`);
  }

  await writeFile(path.join(outDir, 'metrics.json'), JSON.stringify({ round, metrics, errors }, null, 2));
  console.log(`Done! Saved to ${outDir} (errors: ${errors.length})`);
  await ctx.close();
} finally {
  await browser?.close();
  server.kill();
}
