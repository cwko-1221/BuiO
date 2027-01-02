// node scripts/test-whiteboard-boards-ui.mjs [folder for pictures]
// Opens the real plain board and the real worksheet board, in the app's phone form and on the website. The client is
// built from its source into a temporary folder and the platform runs on invented accounts: the published build, the
// school's records and real accounts are never touched. Takes about a minute. Run it after the last edit of whiteboard-app.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url)), require = createRequire(import.meta.url), bcrypt = require('bcryptjs'), { chromium } = require('playwright');
const client = process.env.WHITEBOARD_CLIENT || path.join(root, 'whiteboard-app/client'), pictures = process.argv[2];
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'buio-boards-')), dist = path.join(temporary, 'client'), records = path.join(temporary, 'db.json'), hook = path.join(temporary, 'hook.cjs');
if (pictures) await fs.mkdir(pictures, { recursive: true });
let server, browser, failed = false;
const wait = ms => new Promise(done => setTimeout(done, ms));
const only = name => [{ classNames: [name], groupField: '', groupNames: [] }];

try {
  execFileSync(process.execPath, [path.join(root, 'whiteboard-app/client/node_modules/vite/bin/vite.js'), 'build', '--outDir', dist, '--emptyOutDir', '--logLevel', 'warn'],
    { cwd: client, windowsHide: true, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'production', VITE_SERVER_URL: '' } });
  const passwordhash = bcrypt.hashSync('boards-only', 4), user = (studentid, name, role, classname) => ({ studentid, name, role, classname, classno: 1, passwordhash, language: 'zh-HK' });
  await fs.writeFile(records, JSON.stringify({ users: [user('S1', '試用學生一', 'student', '4A'), user('S2', '試用學生二', 'student', '4B'), user('T1', '試用老師', 'teacher', '')], studentStats: [], questionLogs: [], _logId: 0 }));
  // The server finds the new build where it looks for the published one.
  await fs.writeFile(hook, `const path = require('path'), join = path.join, dist = ${JSON.stringify(dist)};
path.join = (...parts) => { const file = join(...parts), at = file.search(/whiteboard-app[\\\\/]client[\\\\/]dist/); return at < 0 ? file : join(dist, file.slice(at).replace(/^whiteboard-app[\\\\/]client[\\\\/]dist/, '')); };`);
  const port = await new Promise(done => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); }), base = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ['-r', hook, 'server.js'], { cwd: root, windowsHide: true, stdio: 'ignore', env: { ...process.env, PORT: String(port), NODE_ENV: 'development', MOCK_AUTH: '0', BUIO_JSON_DB_FILE: records,
    SCIENCE_INQUIRY_MEDIA_DIR: path.join(temporary, 'media'), SUPABASE_DB_URL: '', SUPABASE_URL: '', SUPABASE_SECRET_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '', HIDDEN_MODULES: '', ADMIN_PASSWORD: 'boards-only', REQUEST_METRICS_SAMPLE_RATE: '0' } });
  for (let i = 0; ; i++) { try { if ((await fetch(base + '/health/live')).ok) break; } catch { /* starting */ } if (i > 150) throw Error('The test server did not start'); await wait(200); }
  browser = await chromium.launch();

  for (const app of [true, false]) for (const [board, teacherPage, pupilPage] of [['plain', 'teacher', 'student'], ['worksheet', 'class-teacher', 'class-student']]) {
    const where = `${app ? 'app' : 'website'}, ${board} board`, room = `${app ? 'A' : 'W'}${board}`, errors = [], contexts = [];
    const open = async id => {
      const phone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 BuiOApp/0.3.0';
      const context = await browser.newContext({ baseURL: base, locale: 'zh-HK', deviceScaleFactor: 2, viewport: app ? { width: 390, height: 844 } : { width: 1180, height: 820 }, ...(app ? { userAgent: phone, hasTouch: true, isMobile: true } : {}) });
      contexts.push(context);
      assert.ok((await context.request.post('/api/auth/login', { data: { studentId: id, password: 'boards-only' } })).ok(), 'sign in');
      const page = await context.newPage(); page.on('pageerror', error => errors.push(`${id}: ${error.message}`));
      return page;
    };
    const sessions = async page => (await (await page.request.get('/api/whiteboard/sessions')).json()).sessions.filter(one => one.roomCode === room);
    const shot = (page, name) => pictures && page.screenshot({ path: path.join(pictures, `${app ? 'app' : 'web'}-${board}-${name}.png`) });
    const teacher = await open('T1'), inside = await open('S1'), outside = await open('S2');
    const teach = async className => { // what the platform's 開始課堂 leaves behind before it opens the board
      if (teacher.url() === 'about:blank') await teacher.goto('/whiteboard/');
      await teacher.evaluate(([key, rules]) => sessionStorage.setItem(key, JSON.stringify(rules)), [`whiteboard-audience:${room}`, only(className)]);
      await teacher.goto(`/whiteboard/${teacherPage}?room=${room}`);
    };
    const join = page => page.goto(`/whiteboard/${pupilPage}?room=${room}&name=x`);
    const writes = page => page.locator('[class*="_boardArea_"] canvas').last().waitFor({ timeout: 8000 });
    const refused = page => page.getByText('你不屬於這個課堂').first().waitFor({ timeout: 8000 });
    const tile = teacher.locator('[class*="_studentTile_"]'), notice = teacher.locator('[role="status"]', { hasText: '上次的白板未結束' });
    /** Width and height of the ink on the pupil's tile. */
    const ink = () => tile.first().locator('canvas').evaluate(canvas => {
      const { width, height } = canvas; if (!width || !height) return null;
      const dots = canvas.getContext('2d').getImageData(0, 0, width, height).data; let left = width, right = -1, top = height, bottom = -1;
      for (let i = 0; i < width * height; i++) { const [r, g, b] = [dots[i * 4], dots[i * 4 + 1], dots[i * 4 + 2]]; if (dots[i * 4 + 3] > 100 && r < 225 && Math.abs(r - b) < 14 && Math.abs(r - g) < 14) { const x = i % width, y = i / width | 0; left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); } }
      return right < 0 ? null : [right - left + 1, bottom - top + 1];
    });
    const square = async when => {
      let size; for (let i = 0; i < 40 && !(size = await ink().catch(() => null)); i++) await wait(200);
      assert.ok(size, `${where}: the square reaches the teacher ${when}`);
      assert.ok(size[0] > 20 && Math.abs(size[0] / size[1] - 1) < .08, `${where}: still a square ${when}, got ${size.join(' x ')}`);
    };
    try {
      await teach('4A');
      for (let i = 0; i < 40 && !(await sessions(teacher)).length; i++) await wait(200);
      assert.equal((await sessions(teacher)).length, 1, `${where}: the teacher's board opens`);
      assert.equal(await notice.count(), 0, `${where}: no notice on a new board`);
      await join(inside); await writes(inside);
      await join(outside); await refused(outside);
      assert.equal((await sessions(outside)).length, 0, `${where}: the board is not listed for the other class`);

      await inside.getByRole('button', { name: /圖形/ }).first().click(); await wait(500);
      const swatch = inside.locator('[class*="_shapeSwatch_"]').nth(1);
      await (await swatch.count() ? swatch : inside.getByRole('button', { name: '正方形' }).first()).click(); await wait(500);
      const area = await inside.locator('[class*="_boardArea_"] canvas').last().boundingBox(), at = (x, y) => [area.x + area.width * x, area.y + area.height * y];
      await inside.mouse.move(...at(.2, .2)); await inside.mouse.down(); await inside.mouse.move(...at(.5, .4), { steps: 4 }); await inside.mouse.move(...at(.7, .6), { steps: 4 }); await inside.mouse.up();
      await tile.first().waitFor({ timeout: 8000 }); await square('at once'); await shot(teacher, 'square');
      await teacher.reload(); await tile.first().waitFor({ timeout: 8000 }); await square('after a reload');
      assert.equal(await notice.count(), 0, `${where}: a reload is not a new lesson`);

      // The teacher's bar and the enlarged board on two phones, in both languages: all in view, nothing over anything else.
      if (app) for (const [width, height] of [[390, 844], [320, 568]]) for (const lang of ['zh-HK', 'en-US']) {
        const at = `${where}, ${width} ${lang}`, box = find => teacher.locator(find).first().boundingBox();
        await teacher.setViewportSize({ width, height }); await teacher.goto(`/whiteboard/${teacherPage}?room=${room}&lang=${lang}`); await tile.first().waitFor({ timeout: 8000 }); await wait(700);
        const wide = await teacher.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth));
        assert.ok(wide <= width, `${at}: the page is ${wide} wide`);
        const parts = await teacher.evaluate(() => { const head = document.querySelector('[class*="_header_"]'); return ['.app-back', 'h1', '[class*="_studentCount_"]', '[class*="_roomBadge_"]', '.app-board-more'].map(find => { const node = head.querySelector(find), r = node.getBoundingClientRect(); return { find, left: r.left, right: r.right, cut: node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).overflow !== 'visible' }; }).filter(part => part.right > part.left); });
        assert.equal(parts.length, board === 'plain' ? 5 : 4, `${at}: all parts of the bar show, got ${parts.map(part => part.find).join(' ')}`);
        parts.forEach((part, i) => assert.ok(part.left >= (i ? parts[i - 1].right - 1 : 0) && part.right <= width && !part.cut, `${at}: ${part.find} has its own place in the bar, ${JSON.stringify(parts)}`));
        await shot(teacher, `bar-${width}-${lang.slice(0, 2)}`);
        await tile.first().click(); await teacher.locator('[class*="_zoomToolBtn_"]').first().waitFor(); await wait(500);
        for (const find of ['[class*="_closeZoomBtn_"]', '[class*="_zoomToolBtn_"] >> nth=0', '[class*="_zoomToolBtn_"] >> nth=1']) { const r = await box(find); assert.ok(r && r.x >= 0 && r.y >= 0 && r.x + r.width <= width + 1 && r.y + r.height <= height + 1, `${at}: ${find} of the enlarged board is in view, ${JSON.stringify(r)}`); }
        await shot(teacher, `zoom-${width}-${lang.slice(0, 2)}`);
      }
      if (app) await teacher.setViewportSize({ width: 390, height: 844 });

      await teach('4B'); await notice.waitFor({ timeout: 8000 }); await shot(teacher, 'notice');
      assert.match(await notice.innerText(), /4B/);
      await refused(inside); await join(outside); await writes(outside);
      await notice.getByRole('button', { name: '知道了' }).click(); assert.equal(await notice.count(), 0, `${where}: 知道了 closes the notice`);
      await teacher.reload(); await tile.first().waitFor({ timeout: 8000 });
      assert.equal(await notice.count(), 0, `${where}: the notice does not come back`);
      assert.equal((await sessions(inside)).length, 0, `${where}: the new classes stay after a reload`);

      await teach('4A'); await notice.waitFor({ timeout: 8000 });
      // It asks first: "no" keeps the board and the notice.
      const fresh = notice.getByRole('button', { name: '改用全新白板' }), asked = [];
      let answer = false; teacher.on('dialog', dialog => { asked.push(dialog.message()); void (answer ? dialog.accept() : dialog.dismiss()); });
      await fresh.click(); await wait(600);
      if (app) { await shot(teacher, 'ask'); await teacher.locator('.app-ask .is-plain').click(); await wait(600); }
      assert.equal(asked.length, app ? 0 : 1, `${where}: one question, the app's own in the app`);
      assert.equal(await notice.count(), 1, `${where}: "no" changes nothing`); assert.equal((await sessions(teacher)).length, 1);
      answer = true;
      const loaded = teacher.waitForEvent('load'); await fresh.click(); if (app) { await wait(600); await teacher.locator('.app-ask .is-danger').click(); } await loaded;
      for (let i = 0; i < 40 && !(await sessions(teacher)).length; i++) await wait(200);
      assert.equal(await notice.count(), 0, `${where}: a new board has no notice`);
      await join(inside); await writes(inside); await tile.first().waitFor({ timeout: 8000 }); await wait(800);
      assert.equal(await ink(), null, `${where}: the new board is empty`);
      await join(outside); await outside.waitForTimeout(500); await refused(outside);
      assert.deepEqual(errors, [], where);
      console.log(`ok    ${where}`);
    } catch (error) {
      failed = true; console.log(`FAIL  ${where}: ${error.message.split('\n').slice(0, 3).join(' ')}`);
      await shot(teacher, 'failed'); await shot(inside, 'failed-pupil');
    }
    for (const context of contexts) await context.close();
  }
} finally {
  await browser?.close(); server?.kill(); await wait(300);
  await fs.rm(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
}
process.exit(failed ? 1 : 0);
