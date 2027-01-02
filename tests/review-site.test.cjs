'use strict';

// The demonstration school for App Review, and the school site that leads to it.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), net = require('node:net'), os = require('node:os'), path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const none = { SUPABASE_DB_URL: '', SUPABASE_URL: '', SUPABASE_SECRET_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '', REQUEST_METRICS_SAMPLE_RATE: '0', MOCK_AUTH: '0' };
const word = 'only-for-this-test', accounts = 'REVIEW-TEACHER,REVIEW-PUPIL';
const freePort = () => new Promise(done => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });
async function start(t, env) {
  const port = await freePort(), base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['server.js'], { cwd: root, windowsHide: true, stdio: 'ignore', env: { ...process.env, ...none, PORT: String(port), ...env } });
  t.after(() => child.kill());
  for (let i = 0; ; i++) {
    try { if ((await fetch(base + '/health/live')).ok) return base; } catch { /* starting */ }
    if (i > 200 || child.exitCode !== null) throw Error('The server did not start');
    await new Promise(done => setTimeout(done, 200));
  }
}
const login = (base, studentId, password, headers = {}) => fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-Proto': 'https', ...headers }, body: JSON.stringify({ studentId, password }) });

test('the review site has its own invented data, and the school leads the reviewer there', { timeout: 120000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-review-test-')); t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const review = { REVIEW_SITE: '1', BUIO_JSON_DB_FILE: path.join(folder, 'review.json'), SCIENCE_INQUIRY_MEDIA_DIR: path.join(folder, 'media'), REVIEW_PASSWORD: word, REVIEW_ACCOUNTS: accounts, ORIGINAL_PETS_ONLY: '1' };
  const make = env => spawnSync(process.execPath, ['scripts/make-review-data.cjs'], { cwd: root, encoding: 'utf8', windowsHide: true, env: { ...process.env, ...none, ...review, ...env } });
  // It stops before anything is written when it could touch real data, or has no password.
  for (const env of [{ REVIEW_SITE: '' }, { REVIEW_PASSWORD: '' }, { SUPABASE_DB_URL: 'postgres://x' }, { BUIO_JSON_DB_FILE: 'data/db.json' }]) assert.equal(make(env).status, 1, JSON.stringify(env));
  assert.ok(!fs.existsSync(review.BUIO_JSON_DB_FILE));
  const made = make({}); assert.equal(made.status, 0, made.stderr); assert.ok(!made.stdout.includes(word));
  const data = JSON.parse(fs.readFileSync(review.BUIO_JSON_DB_FILE, 'utf8'));
  assert.ok(data.users.every(row => row.name.startsWith('示範')) && !JSON.stringify(data).includes(word));
  assert.ok(!data.petInstances.some(row => require('../pet-app/lib/branded-pets.json').ids.includes(row.speciesId)));

  // In production the JSON store is refused, except for the review site, which in turn refuses a database.
  const boot = env => spawnSync(process.execPath, ['-e', "require('./config')"], { cwd: root, windowsHide: true, encoding: 'utf8', env: { ...process.env, ...none, SESSION_SECRET: 'x', NODE_ENV: 'production', REVIEW_SITE: '', ...env } }).status;
  assert.equal(boot({}), 1); assert.equal(boot({ ...review }), 0); assert.equal(boot({ ...review, SUPABASE_DB_URL: 'postgres://x' }), 1); assert.equal(boot({ REVIEW_SITE: '1' }), 1);

  const site = await start(t, { ...review, CORS_ORIGINS: 'https://buio-review.onrender.com', NODE_ENV: 'production', SESSION_SECRET: 'test-only', HIDDEN_MODULES: '' });
  // Pokemon RPG is hidden on the review site even in a plain desktop browser and even if HIDDEN_MODULES is empty.
  const homeHtml = await (await fetch(site + '/', { headers: { 'User-Agent': 'Mozilla/5.0 Safari/604.1' } })).text();
  assert.match(homeHtml, /<html [^>]*data-hidden-modules="[^"]*\bpokemon-rpg\b/);
  const rpgPage = await fetch(site + '/pokemon-rpg', { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0 Safari/604.1' } });
  assert.equal(rpgPage.status, 302); assert.equal(rpgPage.headers.get('location'), '/');
  assert.equal((await fetch(site + '/api/pokemon-rpg/state', { headers: { 'User-Agent': 'Mozilla/5.0 Safari/604.1' } })).status, 410);
  assert.equal((await fetch(site + '/shared/art/pokemon-rpg.webp', { headers: { 'User-Agent': 'Mozilla/5.0 Safari/604.1' } })).status, 404);
  assert.equal((await fetch(site + '/pokemon-rpg/assets/any-probe.webp', { headers: { 'User-Agent': 'Mozilla/5.0 Safari/604.1' } })).status, 404);
  for (const [who, role] of [['review-teacher', 'teacher'], ['REVIEW-PUPIL', 'student']]) {
    const answer = await login(site, who, word, { Origin: "https://buio-review.onrender.com" }), body = await answer.json(); assert.equal(answer.status, 200, who); assert.equal(body.student.role, role);
    const cookie = answer.headers.getSetCookie().map(part => part.split(';')[0]).join('; '); assert.match(cookie, /session=/);
    const read = async address => { const got = await fetch(site + address, { headers: { cookie, 'User-Agent': 'x BuiOApp/1.0.0' } }); assert.equal(got.status, 200, address); return got.json(); };
    const videos = await read('/api/science-inquiry/videos'); assert.equal(videos.items.filter(row => row.status === 'published').length, 1);
    if (role === 'teacher') { assert.ok(JSON.stringify(await read('/api/homework/teacher-classes')).includes('P4'), '欠交功課 opens on a class'); assert.equal((await read('/api/online-homework')).homeworks.length, 2); assert.ok(JSON.stringify(await read('/api/report/data')).includes('示範')); }
    else { assert.equal((await read('/api/online-homework/mine')).homeworks.length, 2); assert.equal((await read('/api/pet/bootstrap')).success, true); }
  }

  const school = path.join(folder, 'school.json'); fs.writeFileSync(school, JSON.stringify({ users: [], studentStats: [], questionLogs: [], _logId: 0 }));
  const open = await start(t, { NODE_ENV: 'development', BUIO_JSON_DB_FILE: school, REVIEW_SITE: '', REVIEW_ACCOUNTS: accounts, REVIEW_SITE_URL: 'https://review.example.test' });
  const led = await login(open, 'review-pupil', 'anything'); assert.equal(led.status, 200);
  const answer = await led.json(); assert.equal(answer.success, false); assert.equal(answer.code, 'REVIEW_SITE'); assert.equal(answer.url, 'https://review.example.test/');
  assert.equal((await login(open, 'SOMEONE', 'x')).status, 401);
});
