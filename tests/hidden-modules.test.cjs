'use strict';

// Chinese, English, Phonics Express and Pokemon RPG start closed (HIDDEN_MODULES). An administrator opens
// and closes any module on the Admin page: its pages, API and portal card follow at once.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const access = require('../shared/module-access');

const passwordhash = bcrypt.hashSync('fixture-password', 4);
const users = ['T1', 'S1'].map((studentid, i) => ({ studentid, name: studentid, role: i ? 'student' : 'teacher', classname: 'P5', classno: i, passwordhash }));

async function boot(env, file) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-hidden-'));
  if (!file) {
    file = path.join(dir, 'db.json');
    fs.writeFileSync(file, JSON.stringify({ users }));
  }
  const port = await new Promise((resolve, reject) => {
    const probe = require('node:net').createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const selected = String(probe.address().port);
      probe.close(() => resolve(selected));
    });
  });
  const childEnv = { ...process.env, ...env, PORT: port, BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', NODE_ENV: 'test',
    SESSION_SECRET: 'hidden-modules-test', ADMIN_PASSWORD: 'fixture-admin', GOOGLE_API_KEY: '', GOOGLE_CREDENTIALS_JSON: '' };
  // An undefined value would reach the child as the string "undefined".
  for (const key of Object.keys(childEnv)) if (childEnv[key] === undefined) delete childEnv[key];
  const child = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: childEnv, stdio: 'ignore' });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(base + '/health/live')).ok) break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  return { base, file, stop: () => { child.kill(); fs.rmSync(dir, { recursive: true, force: true }); } };
}

test('by default Chinese, English, Phonics Express and Pokemon RPG are closed and the rest of the platform is untouched', async () => {
  const { base, stop } = await boot({ HIDDEN_MODULES: undefined });
  try {
    for (const page of ['/chinese', '/chinese/practice', '/english/student', '/phonics', '/phonics/teacher', '/pokemon-rpg', '/pokemon-rpg/preview']) {
      const response = await fetch(base + page, { redirect: 'manual' });
      assert.equal(response.status, 302, page);
      assert.equal(response.headers.get('location'), '/', page);
    }
    for (const api of ['/api/chinese/student/assignments', '/api/english/teacher/assignments', '/api/phonics/curriculum', '/api/pokemon-rpg/state']) {
      const response = await fetch(base + api);
      assert.equal(response.status, 410, api);
      assert.equal((await response.json()).code, 'MODULE_HIDDEN');
    }
    assert.equal((await fetch(base + '/api/chinese/upload', { method: 'POST' })).status, 410);
    assert.equal((await fetch(base + '/shared/art/pokemon-rpg.webp')).status, 404, 'hidden pokemon-rpg art must not be served');
    assert.equal((await fetch(base + '/pokemon-rpg/assets/any-probe.webp')).status, 404, 'hidden pokemon-rpg dist assets must not be served');
    assert.match(await (await fetch(base + '/')).text(), /<html [^>]*data-hidden-modules="pokemon-rpg chinese english phonics"/);
    assert.equal((await fetch(base + '/multiplication-checklist', { redirect: 'manual' })).status !== 410, true);
    assert.equal((await fetch(base + '/chinesex')).status, 404, 'only the exact module prefix is closed');
  } finally { stop(); }
});

test('an empty HIDDEN_MODULES reopens them all', async () => {
  const { base, stop } = await boot({ HIDDEN_MODULES: '' });
  try {
    assert.notEqual((await fetch(base + '/api/chinese/student/assignments')).status, 410);
    assert.doesNotMatch(await (await fetch(base + '/')).text(), /data-hidden-modules/);
  } finally { stop(); }
});

async function signIn(base, studentId) {
  const response = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ studentId, password: 'fixture-password' }) });
  assert.equal(response.status, 200);
  // The session itself lives in the cookies, so keep them up to date like a browser does.
  const jar = new Map();
  const keep = from => { for (const value of from.headers.getSetCookie()) { const [pair] = value.split(';'), at = pair.indexOf('='); jar.set(pair.slice(0, at), pair.slice(at + 1)); } return from; };
  keep(response);
  return async (url, method = 'GET', body) => keep(await fetch(base + url, { method, redirect: 'manual',
    headers: { cookie: [...jar].map(pair => pair.join('=')).join('; '), ...(body && { 'Content-Type': 'application/json' }) },
    ...(body && { body: JSON.stringify(body) }) }));
}

test('an administrator opens and closes modules, and the choice survives a restart', async () => {
  const { base, file, stop } = await boot({ HIDDEN_MODULES: undefined });
  let again;
  try {
    const teacher = await signIn(base, 'T1'), student = await signIn(base, 'S1');
    const set = (call, id, hidden) => call('/api/platform/modules/' + id, 'PUT', { hidden });
    assert.equal((await set(teacher, 'phonics', false)).status, 403, 'the Admin password is needed');
    assert.equal((await set(student, 'phonics', false)).status, 403, 'pupils cannot change modules');
    assert.equal((await teacher('/api/auth/unlock-admin', 'POST', { password: 'fixture-admin' })).status, 200);

    const opened = await set(teacher, 'phonics', false);
    assert.equal(opened.status, 200, await opened.clone().text());
    assert.deepEqual((await opened.json()).hiddenModules, ['pokemon-rpg', 'chinese', 'english']);
    assert.equal((await student('/phonics')).status, 200);
    assert.deepEqual((await (await student('/api/classroom/sessions')).json()).hiddenModules, ['pokemon-rpg', 'chinese', 'english']);

    for (const id of access.IDS) assert.equal((await set(teacher, id, true)).status, 200, id);
    for (const page of ['/pet', '/PET', '/games', '/game', '/quiz-mode', '/tower-defense', '/buzzer', '/whiteboard/', '/report.html',
      '/math', '/quiz.html', '/homework', '/online-homework', '/science-lab', '/science-inquiry', '/pokemon-rpg', '/multiplication-checklist']) {
      const response = await teacher(page);
      assert.equal(response.status, 302, page);
      assert.equal(response.headers.get('location'), '/', page);
    }
    for (const api of ['/api/pet/access', '/api/games/rooms', '/api/quiz/questions', '/api/homework/meta', '/api/online-homework/mine', '/api/buzzer/sessions']) {
      assert.equal((await student(api)).status, 410, api);
    }
    // What the rest of the platform needs stays open.
    assert.equal((await teacher('/api/stats/teacher/all-users')).status, 200);
    assert.equal((await teacher('/api/homework/term-settings')).status, 200);
    assert.notEqual((await teacher('/api/homework/subject-teachers?className=P1')).status, 410);
    assert.equal((await fetch(base + '/game/js/v2/avatar.js')).status, 200);
    assert.notEqual((await student('/api/quiz/submit', 'POST', {})).status, 410, 'finished answers can still be handed in');
    assert.notEqual((await student('/api/homework/records', 'POST', {})).status, 410);

    assert.equal((await set(teacher, 'nonsense', true)).status, 400);
    assert.equal((await teacher('/api/platform/modules/pet', 'PUT', { hidden: 'yes' })).status, 400);
    assert.equal((await set(teacher, 'pet', false)).status, 200);

    again = await boot({ HIDDEN_MODULES: '' }, file);
    const marked = /data-hidden-modules="([^"]*)"/.exec(await (await fetch(again.base + '/')).text())[1].split(' ');
    assert.deepEqual(marked, access.IDS.filter(id => id !== 'pet'), 'the saved choice wins over HIDDEN_MODULES');
  } finally { again?.stop(); stop(); }
});

test('every portal card has a switch the server knows', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'config.js'), 'utf8');
  const cards = [...source.slice(source.indexOf('ALL_MODULES')).matchAll(/^    id: '([^']+)'/gm)].map(match => match[1]);
  assert.deepEqual([...cards].sort(), [...access.IDS].sort());
});
