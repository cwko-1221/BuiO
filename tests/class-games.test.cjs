'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { setTimeout: wait } = require('node:timers/promises');
const { PGlite } = require('@electric-sql/pglite');
const { make } = require('./fixtures/school.cjs');

const root = path.resolve(__dirname, '..');
const CODE = '<!doctype html><title>乘數</title><p>3 × 5</p>', P3 = [{ classNames: ['P3'], groupField: '', groupNames: [] }];
const CHAT = '11111111-1111-4111-8111-111111111111';
const plain = value => JSON.parse(JSON.stringify(value));

for (const mode of ['json', 'postgres']) test(`${mode}: a teacher's games reach only the classes they were given to`, async t => {
  const { matchesRules, normalizeRules, describeRules } = require('../shared/classroom-audience');
  const data = {}, students = [['S1', 'P3'], ['S2', 'P3'], ['S5', 'P5']].map(([studentId, className]) => ({ studentId, name: studentId, className, classNo: 1, chineseGroup: '', englishGroup: '', mathGroup: '' }));
  let db, year = '2026-27';
  if (mode === 'postgres') { db = new PGlite(); t.after(() => db.close()); await db.exec("CREATE TABLE Users (StudentID VARCHAR(20) PRIMARY KEY, Name TEXT, Role TEXT); INSERT INTO Users VALUES ('T1','甲','teacher'),('T2','乙','teacher');"); }
  const pool = { query: async (text, values) => values ? db.query(text, values) : (await db.exec(text)).at(-1) };
  const stand = { '../config': { db: { mode } }, '../db/jsonStore': { load: () => data, save() {} }, '../math-app/db/database': { getPool: () => pool }, '../math-app/repositories/academic-years.repo': { getCurrentAcademicYear: async () => year },
    '../shared/classroom-audience': { matchesRules, normalizeRules, describeRules, roster: async () => ({ academicYear: year, students }), currentStudentEnrollment: async id => students.find(student => student.studentId === id) || null } };
  const filename = path.join(root, 'class-games-app/repository.js'), module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), { module, exports: module.exports, require: name => stand[name] || createRequire(filename)(name), structuredClone, Date, Promise });
  const repo = module.exports, T1 = { id: 'T1', name: '甲', role: 'teacher' }, refused = code => error => error.code === code;
  const pupil = id => ({ id, role: 'student' });

  const made = await repo.publish(T1, { code: CODE, title: ' 乘數 ', audience: P3, chat: CHAT });
  assert.deepEqual([made.title, made.pupils, made.open, made.chatId], ['乘數', 2, true, CHAT]);
  assert.deepEqual(plain(await repo.listForStudent('S1')).map(game => [game.id, game.title, game.ownerName, 'code' in game]), [[made.id, '乘數', '甲', false]]);
  assert.equal((await repo.listForStudent('S5')).length, 0);
  assert.equal((await repo.open(made.id, pupil('S1'))).code, CODE);
  assert.equal((await repo.open(made.id, T1)).code, CODE);
  for (const person of [pupil('S5'), pupil('gone'), { id: 'T2', role: 'teacher' }]) await assert.rejects(repo.open(made.id, person), refused('NO_GAME'));
  await assert.rejects(repo.open("x' OR 1=1", T1), refused('NO_GAME'));
  assert.deepEqual([(await repo.listForTeacher('T1', CHAT)).length, (await repo.listForTeacher('T1', '-')).length, (await repo.listForTeacher('T2')).length], [1, 0, 0]);

  // Only its own teacher changes it.
  for (const act of [() => repo.change(made.id, 'T2', { open: false }), () => repo.remove(made.id, 'T2'), () => repo.publish({ id: 'T2', name: '乙' }, { code: CODE, title: 'x', audience: [], replaces: made.id })]) await assert.rejects(act(), refused('NO_GAME'));
  await repo.change(made.id, 'T1', { open: false });
  assert.equal((await repo.listForStudent('S1')).length, 0);
  await assert.rejects(repo.open(made.id, pupil('S1')), refused('NO_GAME'));
  assert.equal((await repo.open(made.id, T1)).code, CODE, 'its teacher may still try it');
  assert.equal((await repo.change(made.id, 'T1', { audience: [], open: true })).pupils, 3);
  assert.equal((await repo.listForStudent('S5')).length, 1);

  // A new version keeps its place; a new game stands beside it.
  const next = await repo.publish(T1, { code: `${CODE}2`, title: '乘數二', audience: P3, chat: CHAT, replaces: made.id });
  assert.deepEqual([next.id, (await repo.open(made.id, pupil('S1'))).code, (await repo.listForStudent('S5')).length], [made.id, `${CODE}2`, 0]);
  await wait(5);
  const other = await repo.publish(T1, { code: CODE, title: '另一個', audience: P3 });
  assert.deepEqual(plain(await repo.listForStudent('S1')).map(game => game.title), ['另一個', '乘數二']);
  await repo.remove(other.id, 'T1');
  assert.equal((await repo.listForTeacher('T1')).length, 1);

  for (const [body, code] of [[{ code: '', title: 'x' }, 'BAD_GAME'], [{ code: CODE, title: ' ' }, 'BAD_GAME'], [{ code: `<p>${'x'.repeat(repo.MAX_CODE)}`, title: 'x' }, 'TOO_BIG']]) await assert.rejects(repo.publish(T1, { audience: [], ...body }), refused(code));
  // Last year's games are put away.
  year = '2027-28';
  assert.deepEqual([(await repo.listForStudent('S1')).length, (await repo.listForTeacher('T1')).length], [0, 0]);
  await assert.rejects(repo.open(made.id, pupil('S1')), refused('NO_GAME'));
  if (db) assert.equal((await db.query("SELECT relrowsecurity AS on FROM pg_class WHERE relname='classgames'")).rows[0].on, true);
});

test('the server lets teachers publish, pupils play, and nobody else in', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-class-games-')), file = path.join(dir, 'db.json');
  fs.writeFileSync(file, JSON.stringify(make({ passwordhash: require('bcrypt').hashSync('fixture-password', 4) })));
  const port = String(5800 + Math.floor(Math.random() * 300)), base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['server.js'], { cwd: root, stdio: 'ignore', env: { ...process.env, PORT: port, BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', NODE_ENV: 'test', SESSION_SECRET: 'class-games-test', ADMIN_PASSWORD: '246810', GOOGLE_CREDENTIALS_BASE64: '', AZURE_SPEECH_KEY: '' } });
  t.after(() => { child.kill(); fs.rmSync(dir, { recursive: true, force: true }); });
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`${base}/health/live`)).ok) break; } catch { /* starting */ } await wait(100); }
  const json = { 'Content-Type': 'application/json' };
  const signIn = async studentId => (await fetch(`${base}/api/auth/login`, { method: 'POST', headers: json, body: JSON.stringify({ studentId, password: 'fixture-password' }) })).headers.getSetCookie().map(item => item.split(';')[0]).join('; ');
  const [T1, T2, third, fifth] = await Promise.all(['T1', 'T2', 'S1000001', 'S1000011'].map(signIn));
  const send = async (cookie, method, url, body) => { const response = await fetch(base + url, { method, redirect: 'manual', headers: { ...json, cookie }, ...(body ? { body: JSON.stringify(body) } : {}) }); const raw = await response.text(); return { status: response.status, headers: response.headers, data: raw.startsWith('{') ? JSON.parse(raw) : {} }; };
  const api = '/api/class-games', body = { code: CODE, title: '乘數', audience: P3, chat: CHAT };

  assert.deepEqual([(await send('', 'GET', api)).status, (await send('', 'POST', api, body)).status, (await send(third, 'POST', api, body)).status], [401, 401, 403]);
  const { game } = (await send(T1, 'POST', api, body)).data;
  assert.equal(game.pupils, 7);
  // The longest allowed game, in Chinese, gets through.
  const long = await send(T1, 'POST', api, { ...body, title: '長', code: `<p>${'字'.repeat(199990)}` });
  assert.equal(long.status, 200);
  assert.equal((await send(T1, 'DELETE', `${api}/${long.data.game.id}`)).status, 200);
  assert.deepEqual((await send(third, 'GET', api)).data.games.map(item => item.title), ['乘數']);
  assert.deepEqual([(await send(fifth, 'GET', api)).data.games, (await send(T2, 'GET', api)).data.games], [[], []]);
  for (const [cookie, status] of [[third, 200], [T1, 200], [fifth, 404], [T2, 404], ['', 401]]) assert.equal((await send(cookie, 'GET', `${api}/${game.id}`)).status, status);
  assert.equal((await send(`${third}; buiLang=en-US`, 'GET', `${api}/${game.id}`)).data.game.code, CODE, 'never translated');
  for (const [method, change] of [['PUT', { open: false }], ['DELETE']]) assert.deepEqual([(await send(third, method, `${api}/${game.id}`, change)).status, (await send(T2, method, `${api}/${game.id}`, change)).status], [403, 404]);
  assert.equal((await send(T1, 'PUT', `${api}/${game.id}`, { audience: [{ classNames: 'P3' }] })).status, 400);
  await send(T1, 'PUT', `${api}/${game.id}`, { open: false });
  assert.deepEqual([(await send(third, 'GET', `${api}/${game.id}`)).status, (await send(third, 'GET', api)).data.games], [404, []]);

  const page = await send(third, 'GET', '/class-games');
  assert.deepEqual([page.status, page.headers.get('content-security-policy'), (await send('', 'GET', '/class-games')).status], [200, "frame-src 'none'", 302]);
});
