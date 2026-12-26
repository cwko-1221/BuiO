import { tabsInView } from './lib/tabs-in-view.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';
import bcrypt from 'bcryptjs';
import { chromium, webkit } from 'playwright';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = path.resolve(process.env.PET_APP_DIST_DIR ?? path.join(root, 'pet-app/dist'));
const assets = path.join(dist, 'assets');
const source = path.join(root, 'pet-app/src/coast3d/models');
const modelIds = (await readdir(source))
  .filter(file => file.endsWith('.glb')).map(file => file.slice(0,-4));
const built = (await readdir(assets)).filter(file => file.endsWith('.glb'));
const models = await Promise.all(modelIds.map(async id => {
  const bytes = await readFile(path.join(source,id+'.glb'));
  for (const file of built.filter(name => name.replace(/-[\w-]{8}\.glb$/u,'') === id)) {
    const candidate = path.join(assets,file);
    if ((await stat(candidate)).size === bytes.length && (await readFile(candidate)).equals(bytes)) return file;
  }
}));
assert.ok(models.every(Boolean), 'Build the production Pet App before running this test');
const modelFiles = new Set(models);
const distantCottage = models[modelIds.indexOf('cottage-clay')];
const temp = await mkdtemp(path.join(os.tmpdir(), 'buio-moonbay-stream-'));
const db = path.join(temp, 'db.json');
await writeFile(db, JSON.stringify({ users: [{
  studentid: 'STREAM', name: '月灣測試', classname: '5A', role: 'student',
  language: 'zh-HK', passwordhash: bcrypt.hashSync('moonbay-stream-fixture', 4),
}] }));
const probe = createServer().listen(0, '127.0.0.1');
await once(probe, 'listening');
const { port } = probe.address();
await new Promise(resolve => probe.close(resolve));
const baseURL = 'http://127.0.0.1:' + port;
const service = spawn(process.execPath, ['server.js'], { cwd: root, windowsHide: true, env: {
  ...process.env, PET_APP_DIST_DIR: dist, BUIO_JSON_DB_FILE: db, PORT: String(port),
  NODE_ENV: 'development', MOCK_AUTH: '0', SUPABASE_DB_URL: '',
} });
let browser, page, output = '';
const failures = [];
service.stdout.on('data', chunk => { output += chunk; });
service.stderr.on('data', chunk => { output += chunk; });
const blocked = Promise.withResolvers();
const opened = Promise.withResolvers();
try {
  for (let i = 0; ; i++) {
    if (await fetch(baseURL + '/health/live').then(res => res.ok, () => false)) break;
    assert.ok(i < 119 && service.exitCode === null, 'Fixture server did not start');
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  const engine = process.env.MOONBAY_ENGINE === 'webkit' ? 'webkit' : 'chromium';
  browser = engine === 'webkit' ? await webkit.launch()
    : tabsInView(await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }));
  const context = await browser.newContext({
    baseURL, viewport: { width: 1024, height: 768 }, isMobile: true, hasTouch: true,
  });
  if (process.env.MOONBAY_STORAGE_UNAVAILABLE === '1') {
    await context.addInitScript(() => {
      for (const name of ['localStorage', 'sessionStorage']) Object.defineProperty(window, name, {
        configurable: true,
        get() { throw new DOMException('Storage unavailable in this context', 'SecurityError'); },
      });
    });
  }
  const login = await context.request.post('/api/auth/login', { data: {
    studentId: 'STREAM', password: 'moonbay-stream-fixture',
  } });
  assert.equal(login.status(), 200);
  const hatch = await context.request.post('/api/pet/starter-egg/hatch', {
    headers: { 'Idempotency-Key': 'moonbay-streaming-test' }, data: {},
  });
  assert.equal(hatch.status(), 201);
  await context.request.post('/api/pet/life', { data: { id: 'town-guide-heard', actions: [{ kind: 'begin' }] } }); // the guide's welcome has been heard
  page = await context.newPage();
  const requested = new Set();
  page.on('pageerror', error => failures.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && /moonbay|shader|couldn't load texture/i.test(message.text())) {
      failures.push(message.text());
    }
  });
  page.on('request', request => {
    const name = new URL(request.url()).pathname.split('/').at(-1);
    if (modelFiles.has(name)) requested.add(name);
  });
  await page.route(url => url.pathname.endsWith('/' + distantCottage), async route => {
    opened.resolve();
    await blocked.promise;
    await route.continue();
  });
  await page.goto('/pet/');
  const started = Date.now();
  await page.getByRole('button', { name: '海岸小鎮', exact: true }).tap();
  const world = page.locator('.moonbay-3d[data-ready="true"]');
  await world.or(page.locator('.moonbay-status[data-mode="notice"]')).first().waitFor({ timeout: 45000 });
  await world.waitFor({ timeout: 1000 });
  const readyMs = Date.now() - started;
  const initial = new Set(requested);
  assert.ok(initial.size > 0 && initial.size <= models.length * 0.7, 'Remote island GLBs must stay out of the cold start');
  assert.ok(!initial.has(distantCottage), 'The distant cottage request must stay off the entry path');
  assert.equal(Number(await world.getAttribute('data-models')), initial.size);
  const probeCottage = async () => {
    const finish = await page.evaluate(() => window.__moonbay3dPhysicsProbe([176,138],[176,127.7]).finish);
    assert.ok(finish.z > 129.5 && finish.z < 136, 'The player must be stopped by the cottage, even before its GLB arrives');
  };
  await probeCottage();

  const walk = async () => {
    const before = await world.evaluate(el => [Number(el.dataset.x), Number(el.dataset.z)]);
    await page.keyboard.down('ArrowUp');
    try {
      await page.waitForFunction(([x,z]) => {
        const data = document.querySelector('.moonbay-3d')?.dataset;
        return Math.hypot(Number(data?.x)-x, Number(data?.z)-z) > 0.15;
      }, before);
    } finally { await page.keyboard.up('ArrowUp'); }
  };
  await walk();
  const map = page.getByRole('button', { name: '全島地圖' });
  await map.tap();
  let timeout;
  try {
    await Promise.race([opened.promise, new Promise((_, reject) => {
      timeout=setTimeout(() => reject(new Error('Overview did not request the distant cottage')), 15000);
    })]);
  } finally { clearTimeout(timeout); }
  // Cross the next scan while the distant download is still stuck.
  await new Promise(resolve => setTimeout(resolve, 1000));
  assert.equal(await world.getAttribute('data-ready'), 'true');
  assert.equal(requested.size, initial.size + 1, 'Hold one remote model and confirm it does not fill the queue');
  await map.tap();
  await walk();
  const response = page.waitForResponse(res => new URL(res.url()).pathname.endsWith('/' + distantCottage));
  blocked.resolve();
  assert.ok((await response).ok(), 'The authored cottage downloads after entry');
  await page.waitForFunction(count => Number(document.querySelector('.moonbay-3d')?.dataset.models) > count, initial.size);
  await probeCottage();
  assert.deepEqual(failures, []);
  const modelSizes = await Promise.all(models.map(async file => {
    const compact = path.join(assets, 'compact-v1', file);
    const body = await readFile(existsSync(compact) ? compact : path.join(assets, file));
    const packed = brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } });
    return { file, raw: body.length, brotli: Math.min(body.length, packed.length) };
  }));
  const bytes = (files, kind) => files.reduce((sum, file) => sum + file[kind], 0);
  const initialSizes = modelSizes.filter(({file}) => initial.has(file));
  console.log(JSON.stringify({engine, readyMs, initialModels: initial.size, totalModels: models.length,
    initialModelBytes: bytes(initialSizes,'raw'), totalModelBytes: bytes(modelSizes,'raw'),
    initialBrotliBytes: bytes(initialSizes,'brotli'), totalBrotliBytes: bytes(modelSizes,'brotli')}));
} catch (error) {
  console.error(output);
  if (page) {
    const snapshot = await page.evaluate(() => ({
      world: { ...document.querySelector('.moonbay-3d')?.dataset },
      status: document.querySelector('.moonbay-status')?.textContent?.trim(),
    })).catch(() => null);
    console.error(JSON.stringify({ snapshot, failures }));
  }
  throw error;
} finally {
  blocked.resolve();
  await browser?.close();
  if (service.exitCode === null) {
    const stopped = once(service,'exit');
    service.kill();
    await stopped;
  }
  await rm(temp, { recursive: true, force: true });
}
