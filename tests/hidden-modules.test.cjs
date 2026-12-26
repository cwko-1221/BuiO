'use strict';

// Chinese, English and Phonics Express are hidden by default (HIDDEN_MODULES); their pages,
// APIs and portal cards must be closed while every other module stays open.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

async function boot(env) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-hidden-'));
  const file = path.join(dir, 'db.json');
  fs.copyFileSync(path.join(__dirname, '..', 'data', 'db.json'), file);
  const port = String(3400 + Math.floor(Math.random() * 400));
  const childEnv = { ...process.env, ...env, PORT: port, BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', NODE_ENV: 'test',
    SESSION_SECRET: 'hidden-modules-test', GOOGLE_API_KEY: '', GOOGLE_CREDENTIALS_JSON: '' };
  // An undefined value would reach the child as the string "undefined".
  for (const key of Object.keys(childEnv)) if (childEnv[key] === undefined) delete childEnv[key];
  const child = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: childEnv, stdio: 'ignore' });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(base + '/health/live')).ok) break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  return { base, stop: () => { child.kill(); fs.rmSync(dir, { recursive: true, force: true }); } };
}

test('by default Chinese, English and Phonics Express are closed and the rest of the platform is untouched', async () => {
  const { base, stop } = await boot({ HIDDEN_MODULES: undefined });
  try {
    for (const page of ['/chinese', '/chinese/practice', '/english/student', '/phonics', '/phonics/teacher']) {
      const response = await fetch(base + page, { redirect: 'manual' });
      assert.equal(response.status, 302, page);
      assert.equal(response.headers.get('location'), '/', page);
    }
    for (const api of ['/api/chinese/student/assignments', '/api/english/teacher/assignments', '/api/phonics/curriculum']) {
      const response = await fetch(base + api);
      assert.equal(response.status, 410, api);
      assert.equal((await response.json()).code, 'MODULE_HIDDEN');
    }
    assert.equal((await fetch(base + '/api/chinese/upload', { method: 'POST' })).status, 410);
    assert.match(await (await fetch(base + '/')).text(), /<html [^>]*data-hidden-modules="chinese english phonics"/);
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
