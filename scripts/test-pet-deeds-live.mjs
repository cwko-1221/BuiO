// The hands-on quests on the real server: each is played to the end with the interact button, first with a mistake
// where one can be made, and leaves the town changed for the class. BUIO_DEEDS_DEVICE=phone|tablet|desktop,
// BUIO_DEEDS_LEVEL=low|mid|high, BUIO_DEEDS_ONLY=paint,cargo, BUIO_DEEDS_DIST=<built app>, BUIO_DEEDS_SHOTS=<folder>.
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

const root = path.resolve(import.meta.dirname, '..'), device = process.env.BUIO_DEEDS_DEVICE || 'tablet', level = process.env.BUIO_DEEDS_LEVEL || 'mid';
const output = process.env.BUIO_DEEDS_SHOTS || path.join(root, 'tmp', 'deeds-qa'), dist = process.env.BUIO_DEEDS_DIST || path.join(output, 'dist'); await mkdir(output, { recursive: true });
if (!process.env.BUIO_DEEDS_DIST) {
  const built = spawnSync(process.execPath, [path.join(root, 'pet-app/node_modules/vite/bin/vite.js'), 'build', '--outDir', dist, '--emptyOutDir'], { cwd: path.join(root, 'pet-app'), env: { ...process.env, VITE_COAST3D_PREVIEW: '1' }, encoding: 'utf8' });
  assert.equal(built.status, 0, built.stderr);
}
const fixture = path.join(await mkdtemp(path.join(os.tmpdir(), 'buio-deeds-')), 'db.json');
await writeFile(fixture, JSON.stringify({ users: [['D1', '小明'], ['D2', '小美']].map(([studentid, name]) => ({ studentid, name, classname: '4A', role: 'student', language: 'zh-HK', passwordhash: bcrypt.hashSync('fixture', 4) })) }));
const free = net.createServer().listen(0, '127.0.0.1'); await once(free, 'listening');
const port = free.address().port; await new Promise(resolve => free.close(resolve));
const baseURL = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['server.js'], { cwd: root, windowsHide: true, stdio: 'ignore', env: { ...process.env, NODE_ENV: 'development', PORT: String(port), BUIO_JSON_DB_FILE: fixture, PET_APP_DIST_DIR: dist, MOCK_AUTH: '0', SUPABASE_DB_URL: '', DATABASE_URL: '' } });
const until = async (check, label, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise(r => setTimeout(r, 80))) { const value = await Promise.resolve().then(check).catch(() => false); if (value) return value; } throw Error('Timed out waiting for ' + label); };
let browser, passed = 0; const pass = name => { passed++; console.log('PASS', name); };
try {
  await until(() => fetch(baseURL + '/health/live').then(r => r.ok), 'server', 60000);
  browser = tabsInView(await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist', '--enable-gpu'] }));
  const errors = [], shape = { phone: devices['iPhone 13 landscape'], portrait: devices['iPhone 13'], tablet: devices['iPad (gen 7) landscape'], desktop: { viewport: { width: 1280, height: 800 } } }[device];
  const student = async id => {
    const ctx = await browser.newContext({ ...shape, baseURL });
    assert.equal((await ctx.request.post('/api/auth/login', { data: { studentId: id, password: 'fixture' } })).status(), 200);
    await ctx.request.post('/api/pet/starter-egg/hatch', { headers: { 'Idempotency-Key': 'hatch-' + id }, data: {} });
    await ctx.request.post('/api/pet/life', { data: { id: 'town-guide-heard', actions: [{ kind: 'begin' }] } }); // the guide's welcome has been heard
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.stack ?? e.message)); page.on('response', r => { if (r.status() >= 500) errors.push(r.status() + ' ' + r.url()); });
    page.on('console', m => { if (m.type() === 'error' && /THREE|shader|WebGL/i.test(m.text())) errors.push(m.text().slice(0, 600)); });
    await page.goto('/pet'); await page.getByRole('button', { name: '海岸小鎮', exact: true }).click();
    await page.locator('.moonbay[data-ready="true"]').waitFor({ timeout: 150000 });
    return page;
  };
  const page = await student('D1'), friend = await student('D2');
  const all = p => p.evaluate(() => window.__moonbay3dQuestDebug()), deed = async () => (await all(page)).deed;
  const press = (p, selector) => p.evaluate(selector => document.querySelector('.moonbay ' + selector).click(), selector);
  const put = (...at) => page.evaluate(at => window.__moonbay3dPut(...at), at);
  const shot = name => page.locator('.moonbay-world').screenshot({ path: path.join(output, `${name}.png`) });
  const look = async (dx, dy) => { const box = await page.locator('.moonbay-world').boundingBox(), x = box.x + box.width * .55, y = box.y + box.height * .45; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 6 }); await page.mouse.up(); };
  const use = async (verb, label) => { await until(async () => (await deed())?.near === verb, `"${verb}" ${label}`); await press(page, '[data-coast="interact"]'); };
  // BUIO_DEEDS_FILM=<folder>: the pet runs everywhere itself, and what the canvas shows is kept as numbered frames.
  const film = process.env.BUIO_DEEDS_FILM, dash = async (at, place) => {
    const here = await page.evaluate(() => ({ ...window.__moonbay3dPosition(), place: window.__moonbay3dRealm().id })); if (here.place !== place || Math.hypot(here.x - at.x, here.z - at.z) > 30) return false;
    await page.evaluate(([x, z]) => window.__moonbay3dGo(x, z, true), [at.x, at.z]);
    return until(async () => { const p = await page.evaluate(() => ({ ...window.__moonbay3dPosition(), moving: window.__moonbay3dMoving() })); return Math.hypot(p.x - at.x, p.z - at.z) < .45 ? 'there' : p.moving ? false : 'stopped'; }, 'a run', 9000).then(how => how === 'there', () => false);
  };
  const roll = fps => page.evaluate(fps => { const canvas = document.querySelector('.moonbay-world canvas'), small = document.createElement('canvas'), reel = window.__reel = { frames: [], on: true }; small.width = 720; small.height = Math.round(720 * canvas.height / canvas.width); const g = small.getContext('2d'); let last = 0; const start = performance.now(); const tick = now => { if (!reel.on) return; if (now - last >= 1000 / fps - 4) { last = now; g.drawImage(canvas, 0, 0, small.width, small.height); reel.frames.push([Math.round(now - start), small.toDataURL('image/jpeg', .8)]); } requestAnimationFrame(tick); }; requestAnimationFrame(tick); }, fps);
  const cut = async id => { const frames = await page.evaluate(() => { window.__reel.on = false; const f = window.__reel.frames; window.__reel = null; return f; }); const folder = path.join(film, id); await mkdir(folder, { recursive: true }); for (const [ms, url] of frames) await writeFile(path.join(folder, String(ms).padStart(6, '0') + '.jpg'), Buffer.from(url.split(',')[1], 'base64')); console.log('  film', id, frames.length, 'frames'); };
  const go = async (at, place = null) => { if (film && await dash(at, place)) return; await put(place, at.x, at.z); await press(page, '[data-coast="turn"]'); await page.waitForTimeout(120); };
  const carry = async (item, target, verb, place = null) => {
    await go(item, place); await use('Pick up', item.key ?? '');
    await until(async () => (await deed()).carrying === String(item.key), 'carrying ' + item.key);
    await go(target, place); if (process.env.BUIO_DEEDS_STILLS && !(await page.evaluate(() => window.__stillDone))) { await page.waitForTimeout(500); await shot((await deed()).id + '-carry'); await page.evaluate(() => { window.__stillDone = true; }); } await use(verb, 'for ' + item.key); await until(async () => !(await deed())?.carrying, item.key + ' to be set down'); await page.waitForTimeout(650); if (process.env.BUIO_DEEDS_STILLS && (await deed())) { await page.waitForTimeout(250); await shot((await deed()).id + '-put'); }
  };
  const near = (p, dx = 0, dz = 1.15) => ({ x: p.x + dx, z: p.z + dz });
  const only = (process.env.BUIO_DEEDS_ONLY ?? '').split(',').filter(Boolean);
  const npcs = { paint: 'fox-painter', treasure: 'bear-explorer', planting: 'frog-gardener', stones: 'garden-deer', circuit: 'raccoon-tinker', cargo: 'pelican-captain', recycle: 'capybara-traveler', planets: 'owl-astronomer', braziers: 'hedgehog-scout', foodchain: 'dock-otter' };
  const play = {
    async paint(d) {
      const spots = { red: [110.5, 98.6], yellow: [115.6, 102.2], blue: [121, 103.6], white: [126.4, 102.2], black: [131.5, 98.6] };
      const pour = async colour => { const [x, z] = spots[colour]; await carry({ key: colour, x, z: z + 1.2 }, { x: 121, z: 99.8 }, 'Pour in'); await page.waitForTimeout(1600); };
      await shot('paint-start'); const wrong = d.need.includes('black') ? ['red', 'yellow'] : ['black', d.need[0]]; for (let i = 0; i < d.need.length; i++) await pour(i < 2 ? wrong[i] : wrong[0]);
      await page.waitForTimeout(3000); await shot('paint-wrong'); await until(async () => (await deed()).poured.length === 0, 'the water to clear', 9000);
      for (const colour of d.need) await pour(colour);
      await page.waitForTimeout(3300); await shot('paint-right'); await until(async () => (await deed()).round === 1 && !(await deed()).settling, 'the second colour', 9000); for (const colour of (await deed()).need) await pour(colour);
    },
    async treasure(d) {
      await go({ x: 122, z: 165 }); await shot('treasure-start'); await go({ x: 122 + (d.goal.x > 122 ? -5 : 5), z: 166 }); await use('Dig!', 'in the wrong place'); await until(async () => !(await deed()).busy, 'the dig to end'); await page.waitForTimeout(900); await shot('treasure-wrong');
      assert.equal((await deed()).leg, 0);
      for (let i = 0; i < d.legs; i++) { const { goal, from } = await deed(); if (i === 1) { await go({ x: from.x, z: from.z + 1 }); await page.waitForTimeout(900); await shot('treasure-flag'); } await until(async () => !(await deed()).busy, 'the last dig to end'); await go(goal); await use('Dig!', 'at flag ' + i); await until(async () => (await deed()).leg === i + 1 || (await deed()).found, 'the next leg'); }
      await page.waitForTimeout(2600); await shot('treasure-found');
    },
    async planting(d) {
      const cells = d.task.kind === 'array' ? Array.from({ length: d.task.rows }, (_, y) => { const row = Array.from({ length: d.task.across }, (_, x) => y * 6 + x); return y % 2 ? row.reverse() : row; }).flat() : Array.from({ length: d.task.count }, (_, i) => i);
      const bell = { x: 66.4, z: 96.2 }, wrong = cells[0] === 0 ? 23 : 0;
      const all = [...cells, ...(cells.includes(23) ? [] : [wrong])]; for (const [n, i] of all.entries()) { if (i === wrong && film) await put(null, d.plots[i].x, d.plots[i].z); else await go(d.plots[i]); await page.waitForTimeout(n ? 160 : 400); { const now = await deed(); if (!now.planted.includes(i) && now.near === 'Plant') await use('Plant', 'plot ' + i); } await until(async () => (await deed()).planted.includes(i), 'a seedling in plot ' + i); }
      if (!cells.includes(23)) { await go(bell); await use('Ring', 'too soon'); await page.waitForTimeout(1700); assert.equal((await deed()).finished, false); await go(d.plots[wrong]); await use('Pull up', 'the extra flower'); await until(async () => !(await deed()).planted.includes(wrong), 'the flower to come out'); }
      await go(bell); await go({ x: 71.2, z: 95 }); await shot('planting'); await go(bell); await use('Ring', 'the bell');
      if (d.steps === 2) { await until(async () => (await deed()).extended, 'one more row'); const { task } = await deed(); for (let x = 0; x < task.across; x++) { const i = (task.rows - 1) * 6 + x; await go(d.plots[i]); if (!x) { await page.waitForTimeout(200); if ((await deed()).near === 'Plant') await use('Plant', 'the new row'); } await until(async () => (await deed()).planted.includes(i), 'plot ' + i); } await go(bell); await use('Ring', 'the bell again'); await page.waitForTimeout(1500); await shot('planting-done'); }
    },
    async stones(d) {
      const tile = word => d.slabs.find(s => s.word === word); const last = tile(d.words.at(-1)); await go(near(last)); await use('Read', 'out of order'); await page.waitForTimeout(500); await shot('stones-wrong'); assert.equal((await deed()).next, 0);
      for (let i = 0; i < d.words.length; i++) { const s = (await deed()).slabs.find(s => !s.placed && s.word === d.words[i]); await go(near(s)); await use('Read', d.words[i]); await until(async () => (await deed()).next === i + 1, 'stone ' + (i + 1)); if (i === 2) { await page.waitForTimeout(1900); await shot('stones-right'); } await until(async () => !(await deed()).flying, 'the leaf to land'); await page.waitForTimeout(700); }
      await page.waitForTimeout(1800); await go({ x: 42.4, z: 126.2 }); await shot('stones');
      // Walk over on its own paws.
      await page.waitForTimeout(1800); await shot('stones-path'); for (const s of [...d.stones, { x: d.lotus[0], z: d.lotus[1] }]) { await page.evaluate(([x, z]) => window.__moonbay3dGo(x, z, true), [s.x, s.z]); await walkTo(s); }
      await page.waitForTimeout(2600); await shot('stones-lotus');
    },
    async circuit(d) {
      const home = id => { const b = d.bits.find(b => b.id === id); return { key: id, x: b.x, z: b.z + .9 }; };
      const bad = d.bits.find(b => b.conducts !== (d.gaps[0] === 'conductor')); await carry(home(bad.id), near(d.nodes[0]), 'Put in'); await page.waitForTimeout(1700); assert.deepEqual((await deed()).filled.filter(Boolean), []);
      await go({ x: 63, z: 62.2 }); await shot('circuit-dark'); for (const id of ['coin', 'key']) { const b = d.bits.find(b => b.id === id); if (b) { await go({ x: b.x - .9, z: b.z + 1.3 }); await page.waitForTimeout(400); await shot('circuit-' + id); } } const used = new Set();
      for (let i = 0; i < d.gaps.length; i++) { const bit = d.bits.find(b => !used.has(b.id) && b.conducts === (d.gaps[i] === 'conductor')); used.add(bit.id); await carry(home(bit.id), near(d.nodes[i]), 'Put in'); }
      await page.waitForTimeout(2600); await shot('circuit-lit');
    },
    async cargo(d) {
      const names = d.formula.split(' = ')[0].split(' + '), chosen = names.map(n => d.crates.find(c => c.label === n)), spare = d.crates.filter(c => c !== chosen[0]).sort((a, b) => b.grams - a.grams), extra = spare.find(c => c.grams + chosen[0].grams > d.target) ?? spare.find(c => !names.includes(c.label));
      const load = c => carry({ ...c, z: c.z + 1.15 }, { x: d.edge.x - .4, z: d.edge.z - .8 }, 'Load'); await load(chosen[0]); let sum = chosen[0].grams;
      // Goes on loading until she has had too much (never by chance just enough), then takes all but the first off again.
      for (const c of [extra, ...spare.filter(c => c !== extra)]) { if (sum + c.grams === d.target) continue; await load(c); if (sum + c.grams > d.target) { await page.waitForTimeout(350); await shot('cargo-wrong'); await page.waitForTimeout(3200); break; } sum += c.grams; }
      while ((await deed()).total !== chosen[0].grams) { await go({ x: d.edge.x, z: d.edge.z - .8 }); await use('Unload one', 'a crate too many'); await page.waitForTimeout(900); }
      assert.equal((await deed()).total, chosen[0].grams); await go({ x: 217.4, z: 85 }); await shot('cargo-loading'); for (const c of chosen.slice(1)) await load(c);
      await page.waitForTimeout(3600); await shot('cargo-sailing');
    },
    async recycle(d) {
      const bin = b => d.bins.find(x => x.bin === b), first = d.litter[0], wrong = d.bins.find(b => b.bin !== first.bin); await go({ x: 183, z: 144.5 }); await shot('recycle-before'); await go({ x: 186.2, z: 147.4 }); await shot('recycle-bin');
      await carry({ ...first, z: first.z + .7 }, near(wrong, 0, 1.2), verbOf(wrong.bin)); await page.waitForTimeout(150); await shot('recycle-wrong'); await page.waitForTimeout(1200); assert.equal((await deed()).cleared, 0);
      for (const l of d.litter) { const b = bin(l.bin); await carry({ ...l, z: l.z + .7 }, near(b, 0, 1.2), verbOf(b.bin)); }
      await page.waitForTimeout(1700); await shot('recycle-after');
    },
    async planets(d) {
      await go({ x: 187, z: 45.6 }); await shot('planets-before'); const slot = key => d.missing.find(m => m.key === key).slot, item = key => d.items.find(i => i.key === key), [a, b] = d.missing;
      await carry({ ...item(a.key), z: item(a.key).z + .6 }, near(b.slot, 0, -1.05), 'Put on stand ' + (+b.key + 1)); await page.waitForTimeout(150); await shot('planets-wrong'); await page.waitForTimeout(1200);
      for (const m of d.missing) await carry({ ...item(m.key), z: item(m.key).z + .6 }, near(slot(m.key), 0, -1.05), 'Put on stand ' + (+m.key + 1));
      await page.waitForTimeout(3900); await shot('planets-night');
    },
    async braziers(d) {
      await put('sky', 121, 64); await page.waitForTimeout(700); await shot('braziers-before');  const wrong = d.numbers.find(n => !n.right); await go(near(wrong, 0, 1.2), 'sky'); await use('Light', 'the wrong brazier'); await page.waitForTimeout(450); await shot('braziers-wrong'); await page.waitForTimeout(900); assert.equal((await deed()).lit, 0);
      for (const round of [0, 1]) { await until(async () => { const now = await deed(); return now.round === round && !now.resting; }, 'round ' + round); for (const n of (await deed()).numbers.filter(n => n.right)) { await go(near(n, 0, 1.2), 'sky'); await use('Light', n.n); await page.waitForTimeout(250); } if (!round) await shot('braziers-round-1'); }
      await page.waitForTimeout(2600); await shot('braziers-beam');
    },
    async foodchain(d) {
      await put('sea', -94, 139); await page.waitForTimeout(900); await shot('foodchain-before'); { const s = d.items.find(i => i.key === 'shark'); if (s) { await go({ x: s.x - .4, z: s.z + 1.6 }, 'sea'); await page.waitForTimeout(500); await shot('foodchain-shark'); } } const item = key => ({ ...d.items.find(i => i.key === key) });
      const last = d.chain.at(-1); await carry(item(last.id), near(d.chain[0].slot, 0, 1.05), 'Put on stand 1', 'sea'); await page.waitForTimeout(150); await shot('foodchain-wrong'); await page.waitForTimeout(1200); assert.equal((await deed()).filled, 0);
      for (const [i, link] of d.chain.entries()) await carry(item(link.id), near(link.slot, 0, 1.05), 'Put on stand ' + (i + 1), 'sea');
      await page.waitForTimeout(2600); await shot('foodchain-after');
    },
  };
  const verbOf = bin => 'Into ' + { blue: 'PAPER', yellow: 'METAL', brown: 'PLASTIC', green: 'GLASS', grey: 'RUBBISH' }[bin];
  const walkTo = s => until(async () => { const p = await page.evaluate(() => window.__moonbay3dPosition()); return Math.hypot(p.x - s.x, p.z - s.z) < 1.0 && p.y > .2; }, `walking to the stone at ${s.x.toFixed(1)},${s.z.toFixed(1)}`, 30000);

  const before = await page.evaluate(() => fetch('/api/pet/coast/quests').then(r => r.json())); assert.deepEqual(before.deeds, {});
  let count = 0;
  for (const id of Object.keys(npcs).filter(id => !only.length || only.includes(id))) {
    await page.evaluate(npc => window.__moonbay3dInteractNpc(npc), npcs[id]); await page.locator('[data-quest-modal="deed-intro"]').waitFor();
    const card = await page.locator('.coast3d-quest-card').boundingBox(), screen = page.viewportSize(); assert.ok(card.y >= -1 && card.y + card.height <= screen.height + 1, `the ${id} card fits the screen: ${JSON.stringify(card)}`);
    await press(page, `[data-qdiff="${level}"]`); if (id === 'paint') await page.screenshot({ path: path.join(output, 'card.png') }); await press(page, '[data-qact="accept-deed"]'); await page.waitForTimeout(400);
    const tools = await page.locator('.coast3d-deed-tools').boundingBox(), world = await page.locator('.moonbay-world').boundingBox(); assert.ok(tools && tools.y + tools.height <= world.y + world.height + 1, 'the hint and take-me-there buttons stay in view: ' + JSON.stringify([tools, world]));
    const d = await deed(); assert.equal(d.id, id); assert.equal(d.level, level); assert.ok(!(await all(friend)).done.includes(id));
    if (process.env.BUIO_DEEDS_WALK) {
      // The "take me there" button runs the pet all the way to where the quest is played.
      await page.waitForTimeout(500); const there = async () => { const g = (await deed()).guide; return !g || g.name === 'Giant Clam Plaza' && (await page.evaluate(() => window.__moonbay3dRealm().id)) === 'sea'; }; const from = Date.now();
      const apart = await page.evaluate(() => window.__moonbay3dRealm().id); if (apart) { await shot(id + '-away'); console.log('  from the', apart, 'the way is to', (await deed()).guide?.name); } else if (await there()) console.log('  already at', id);
      else { await page.evaluate(() => { const f = window.__frames = []; let last = performance.now(); const tick = now => { f.push(now - last); last = now; if (window.__frames === f) requestAnimationFrame(tick); }; requestAnimationFrame(tick); }); await press(page, '[data-qhud="deed-go"]'); await page.waitForTimeout(1500); if (process.env.BUIO_DEEDS_WALK !== 'frames') await shot(id + '-way'); let goes = 1; await until(async () => { if (await there()) return true; if (!(await page.evaluate(() => window.__moonbay3dMoving()))) { const now = await page.evaluate(() => { const b = document.querySelector('[data-qhud="deed-go"]'); if (b.hidden) return false; b.click(); return true; }); if (now) goes++; await page.waitForTimeout(500); } return (await deed()).guide?.name === 'the balloon' && (await page.evaluate(() => window.__moonbay3dRealm().near)); }, 'the way to ' + id, 120000); console.log('  walked to', id, ((Date.now() - from) / 1000).toFixed(1) + ' s', goes, 'press(es)'); console.log('  frames', await page.evaluate(() => { const f = window.__frames.slice(2).sort((a, b) => a - b); window.__frames = null; return `${(1000 * f.length / f.reduce((a, b) => a + b, 0)).toFixed(0)} fps, 99% under ${f[Math.floor(f.length * .99)].toFixed(0)} ms, worst ${f.at(-1).toFixed(0)} ms`; })); }
    }
    if (film) await roll(+(process.env.BUIO_DEEDS_FPS || 8));
    await play[id](d);
    await page.locator('[data-quest-modal="deed-complete"]').waitFor({ timeout: 15000 }); if (film) { await page.waitForTimeout(+(process.env.BUIO_DEEDS_AFTER || 2000)); await cut(id); } const stars = await page.locator('.coast3d-stars i.on').count(); assert.ok(stars === 2 || id === 'cargo' && stars === 3, `one or two slips leave two stars, not ${stars}`);
    if (id === 'cargo') await page.screenshot({ path: path.join(output, 'complete.png') });
    const reward = await page.locator('.coast3d-reward-pills').textContent(); assert.match(reward, ++count <= 6 ? /\+\d+/ : /獎勵已領滿/);
    await press(page, '[data-qact="close"]');
    assert.ok((await all(page)).done.includes(id), id + ' shows in the town'); await until(async () => (await all(friend)).done.includes(id), id + ' to reach a classmate', 12000);
    assert.equal((await page.evaluate(() => fetch('/api/pet/coast/quests').then(r => r.json()))).deeds[id], 1);
    pass(`${id} (${level}): a mistake is explained, the task can be finished, and the class sees the change`);
  }
  // What a quest sets off plays for a minute; that it was done today is remembered for whoever comes later.
  if (!only.length) {
    await friend.reload(); await friend.locator('.moonbay[data-ready="true"]').waitFor({ timeout: 150000 });
    await until(() => friend.evaluate(() => Object.keys(window.__moonbay3dView.quests.deedCounts).length === 10), 'the quests done today to be marked', 15000);
    assert.deepEqual((await all(friend)).done, []); await until(async () => !(await all(page)).done.length, 'the last display to end', 75000); pass('every display ends after its minute, and what was done today is remembered');
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ device, level, passed }));
} catch (error) {
  console.error(error); const page = browser?.contexts()[0]?.pages()[0]; if (page) { console.error(JSON.stringify(await page.evaluate(() => ({ at: window.__moonbay3dPosition?.(), deed: window.__moonbay3dQuestDebug?.().deed, note: document.querySelector('.moonbay-status')?.textContent })).catch(() => null))); await page.screenshot({ path: path.join(output, 'failed.png') }).catch(() => {}); }
  process.exitCode = 1;
} finally { await browser?.close(); server.kill(); }
