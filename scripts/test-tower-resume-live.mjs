// Reopening a tower-defence page mid-battle, on the backup address or by plain
// reload, against the real server. BUIO_LOADING_ENGINE=webkit: Safari's engine.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import bcrypt from 'bcryptjs';
import { chromium, devices, webkit } from 'playwright';

const root = path.resolve(import.meta.dirname, '..'), useWebkit = process.env.BUIO_LOADING_ENGINE === 'webkit';
const output = path.join(root, 'tmp', 'tower-resume-qa' + (useWebkit ? '-webkit' : '')); await mkdir(output, { recursive: true });
const fixture = path.join(await mkdtemp(path.join(os.tmpdir(), 'buio-tower-')), 'db.json');
await writeFile(fixture, JSON.stringify({ users: [['T1', 'teacher'], ['S1', 'student']].map(([studentid, role]) => ({ studentid, name: role === 'teacher' ? '陳' : '守衛', classname: 'P5', role, language: 'zh-HK', passwordhash: bcrypt.hashSync('fixture', 4) })) }));
const free = net.createServer().listen(0, '127.0.0.1'); await once(free, 'listening');
const port = free.address().port; await new Promise(resolve => free.close(resolve));
const server = spawn(process.execPath, ['server.js'], { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, NODE_ENV: 'development', PORT: String(port), BUIO_JSON_DB_FILE: fixture, MOCK_AUTH: '0', SUPABASE_DB_URL: '', DATABASE_URL: '', SITE_DOMAIN: 'buio.test' } });
let logs = ''; server.stdout.on('data', d => { logs += d; }); server.stderr.on('data', d => { logs += d; });
const APP = 'http://app.buio.test', DESK = 'http://desk.test';
let frozen = false; const tunnels = new Set();
// A frozen path keeps its connections open and silent, sockets included.
const freeze = on => { frozen = on; for (const t of tunnels) if (t.host === 'app.buio.test') for (const s of t.ends) { if (on) { s.unpipe(); s.pause(); } } };
const proxy = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://' + req.headers.host);
  if (frozen && url.hostname === 'app.buio.test') { req.resume(); return; }
  if (!/\.test$/.test(url.hostname)) { res.writeHead(502).end(); return; }
  const upstream = http.request({ host: '127.0.0.1', port, method: req.method, path: url.pathname + url.search, headers: { ...req.headers, host: url.host } }, reply => {
    const headers = {}; for (let i = 0; i < reply.rawHeaders.length; i += 2) (headers[reply.rawHeaders[i]] ||= []).push(reply.rawHeaders[i + 1]);
    res.writeHead(reply.statusCode, headers); reply.pipe(res); reply.on('data', () => { if (frozen && url.hostname === 'app.buio.test') reply.unpipe(res); });
  });
  upstream.on('error', () => res.destroy()); req.pipe(upstream);
});
proxy.on('connect', (req, socket) => {
  const host = req.url.split(':')[0]; if (frozen && host === 'app.buio.test') return;
  const up = net.connect(port, '127.0.0.1', () => { socket.write('HTTP/1.1 200 OK\r\n\r\n'); socket.pipe(up).pipe(socket); });
  const t = { host, ends: [socket, up] }; tunnels.add(t);
  for (const s of t.ends) { s.on('error', () => {}); s.on('close', () => { tunnels.delete(t); if (!(frozen && host === 'app.buio.test')) for (const e of t.ends) e.destroy(); }); }
});
proxy.listen(0, '127.0.0.1'); await once(proxy, 'listening');

let passed = 0, browser; const pass = name => { passed++; console.log('PASS', name); };
const until = async (check, label, ms = 40000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise(r => setTimeout(r, 100))) { const value = await Promise.resolve().then(check).catch(() => false); if (value) return value; } throw Error('Timed out waiting for ' + label); };
const person = async (id, origin) => { const ctx = await browser.newContext(devices['iPad (gen 7) landscape']); assert.equal((await ctx.request.post(origin + '/api/auth/login', { data: { studentId: id, password: 'fixture' } })).status(), 200); const page = await ctx.newPage(); page.on('dialog', d => void d.accept()); page.on('pageerror', e => { if (!/access control|socket\.io/.test(e.message)) errors.push(e.message); }); return { ctx, page }; };
const errors = [];
const state = page => page.evaluate(() => { const s = window.__towerDefense.simulation; return s && { host: location.hostname, paused: s.state.paused, phase: s.state.phase, map: s.state.mapId, wave: s.state.wave, gold: Math.round(s.state.gold), keys: s.state.quizKeys, lives: s.state.lives, score: s.state.score, elapsed: s.state.elapsed, next: s.nextId, queued: s.waveQueue.length,
  towers: s.state.towers.map(t => [t.id, t.type, t.level, t.targetMode, t.totalSpent].join()), enemies: s.state.enemies.map(e => [e.id, e.type]), answered: s.state.stats.quizAnswered, sprites: document.querySelector('#gameCanvas canvas') ? window.__towerDefense.scene?.children?.list?.length : 0 }; });
const running = page => until(async () => { const s = await state(page); return s && !s.paused && await page.locator('#battleGate').isHidden() && s; }, 'a running battle');

try {
  await until(() => fetch(`http://127.0.0.1:${port}/health/live`).then(r => r.ok), 'server');
  browser = await (useWebkit ? webkit : chromium).launch({ ...(useWebkit ? {} : { channel: 'chrome' }), proxy: { server: `http://127.0.0.1:${proxy.address().port}`, bypass: '<-loopback>' } });
  const openRoom = async origin => { const t = await person('T1', origin); await t.page.goto(origin + '/tower-defense/teacher'); await t.page.locator('.teacher-set-list button').first().click().catch(() => {}); await t.page.locator('#createClassroomBtn:not([disabled])').click(); t.code = await until(async () => { const c = await t.page.locator('#roomCode').textContent(); return /^\d{6}$/.test(c.trim()) && c.trim(); }, 'room code'); return t; };
  const begin = async (teacher, student) => {
    await student.page.locator('#roomList .classroom-room').first().click(); await student.page.locator('[data-map="moonwood"]').click();
    await until(() => teacher.page.locator('#startClassroomBtn:not([disabled]), .teacher-actions .launch-button:not([disabled])').first().click({ timeout: 500 }).then(() => true), 'start');
    await running(student.page);
  };

  const teacher = await openRoom(DESK), student = await person('S1', APP), page = student.page;
  await page.goto(APP + '/tower-defense'); await begin(teacher, student);
  // Play: towers through the game's own rules, questions through the panel.
  await page.evaluate(() => { const s = window.__towerDefense.simulation; s.state.gold = 5000; let built = 0; for (let y = 120; y < 660 && built < 4; y += 60) for (let x = 120; x < 1180 && built < 4; x += 90) if (s.buildTower(['bolt', 'cannon', 'frost', 'bolt'][built], x, y).ok) built++; s.upgradeTower(s.state.towers[0].id); s.setTargetMode(s.state.towers[1].id, 'strongest'); s.state.quizKeys = s.state.answersRequired; s.startWave(); });
  await until(async () => (await state(page)).enemies.length >= 2, 'enemies');
  await page.locator('#quizBtn').click(); await page.locator('[data-choice]').first().click();
  await until(async () => (await state(page)).answered === 1, 'a graded answer');
  await page.screenshot({ path: path.join(output, 'before.png') });

  freeze(true);
  // An answer already on its way when the connection dies.
  await until(() => page.locator('#questionPanel').evaluate(p => !p.classList.contains('open')), 'panel closed');
  const notice = page.locator('[data-buio-route]'); await notice.waitFor({ timeout: 60000 }); // nothing is clicked: losing the live connection must be enough
  const before = await state(page); assert.equal(before.host, 'app.buio.test');
  await notice.getByRole('button', { name: '重新開啟' }).click();
  await until(() => new URL(page.url()).hostname === 'app2.buio.test' && !/arrive/.test(page.url()), 'the backup address');
  const after = await running(page);
  assert.equal(after.host, 'app2.buio.test'); assert.equal(after.map, 'moonwood');
  assert.deepEqual(after.towers, before.towers); assert.equal(after.wave, before.wave); assert.equal(after.answered, before.answered);
  assert.ok(after.elapsed >= before.elapsed && after.elapsed < before.elapsed + 25, `${before.elapsed} -> ${after.elapsed}`);
  assert.ok(after.next >= before.next); assert.ok(after.score >= before.score); assert.ok(after.lives <= before.lives);
  if (before.enemies.length) assert.ok(after.enemies.every(([id]) => before.enemies.some(e => e[0] === id) || Number(id.slice(1)) >= before.next), 'the same enemies');
  await page.screenshot({ path: path.join(output, 'after.png') });
  pass(`reopening on the backup returns to the same battle (wave ${after.wave}, ${after.towers.length} towers, ${before.enemies.length} enemies on the field)`);
  await until(async () => /守衛/.test(await teacher.page.locator('#teacherLiveRoster').textContent()), 'teacher view');
  await page.locator('#quizBtn').click(); await page.locator('[data-choice]').first().click();
  await until(async () => (await state(page)).answered === 2, 'answering after the move');
  pass('the teacher still sees the student, and questions still work after the move');
  freeze(false);

  // Plain reload, with an answer the server graded but this page never received.
  await until(() => page.locator('#questionPanel').evaluate(p => !p.classList.contains('open')), 'panel closed');
  await page.locator('#quizBtn').click(); await page.locator('[data-choice]').first().waitFor();
  const sent = await page.evaluate(async () => {
    const socket = window.io && null; let token; const raw = JSON.stringify.bind(JSON); JSON.stringify = (v, ...r) => { if (v?.battle && v.answer) token = v.answer; return raw(v, ...r); };
    document.querySelector('[data-choice]').click(); JSON.stringify = raw; return { token, saved: JSON.parse(localStorage.getItem('buio-td-battle-v1')).answer };
  });
  assert.ok(sent.saved?.token, 'the answer on its way is part of the saved battle');
  const mid = await page.evaluate(() => window.__towerDefense.simulation.state.stats.quizAnswered);
  await page.evaluate(saved => { addEventListener('pagehide', e => e.stopImmediatePropagation(), true); window.__keep = saved; }, sent.saved);
  await page.reload(); const reloaded = await running(page);
  assert.deepEqual(reloaded.towers, after.towers); assert.equal(reloaded.wave >= after.wave, true);
  await until(async () => (await state(page)).answered === 3, 'the pending answer, counted once'); await page.waitForTimeout(1500);
  assert.equal((await state(page)).answered, 3); assert.ok(mid <= 3);
  pass('a plain reload also continues, and an answer in flight is counted exactly once');

  // A finished battle does not start over.
  await page.evaluate(() => { const s = window.__towerDefense.simulation; s.state.lives = 1; s.state.score = 777; s.escapeEnemy(s.spawnEnemy('shard')); });
  await page.locator('#endModal.open').waitFor(); const lost = await state(page); await page.reload();
  await page.locator('#endModal.open').waitFor({ timeout: 40000 });
  assert.equal((await state(page)).score, lost.score); assert.equal((await state(page)).phase, 'lost');
  pass('a battle that already ended shows its result again instead of a new game');

  // The next class must start clean.
  await teacher.page.locator('#endClassroomBtn').click(); await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(() => localStorage.getItem('buio-td-battle-v1')), null);
  await teacher.ctx.close(); await student.ctx.close();
  pass('ending the class removes the saved battle');

  const host = await openRoom(APP), pupil = await person('S1', DESK); await pupil.page.goto(DESK + '/tower-defense'); await begin(host, pupil);
  freeze(true);
  await host.page.locator('[data-buio-route]').getByRole('button', { name: '重新開啟' }).click({ timeout: 60000 });
  await until(() => new URL(host.page.url()).hostname === 'app2.buio.test' && !/arrive/.test(host.page.url()), 'teacher on the backup');
  await until(() => host.page.locator('#teacherLive.active #endClassroomBtn:not([disabled])').count(), 'teacher back in control', 60000);
  assert.match(await host.page.locator('#liveSummary').textContent(), new RegExp(host.code)); assert.equal((await running(pupil.page)).map, 'moonwood');
  freeze(false);
  pass('a teacher who reopens on the backup still runs the same class');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ engine: useWebkit ? 'webkit' : 'chromium', passed, artifacts: output }));
} catch (error) {
  console.error(error, errors); for (const [i, c] of (browser?.contexts() || []).entries()) for (const p of c.pages()) { console.error(i, p.url()); await p.screenshot({ path: path.join(output, 'fail-' + i + '.png') }).catch(() => {}); }
  console.error(logs.split('\n').filter(l => /rror/.test(l)).slice(-4).join('\n').slice(0, 800)); process.exitCode = 1;
} finally { await browser?.close(); proxy.closeAllConnections(); for (const t of tunnels) for (const s of t.ends) s.destroy(); proxy.close(); server.kill(); }
