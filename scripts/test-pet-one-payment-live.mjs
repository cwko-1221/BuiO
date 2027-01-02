// PET_APP_TEST_DIST=<build> node scripts/test-pet-one-payment-live.mjs [picture folder]
// The server takes a payment and its answer is lost on the way back. The page must say that
// it may have gone through, and pressing again must leave exactly one entry in the ledger:
// for coins given and taken by a teacher, for an egg and food, and for a real gift (also when the
// next answers are 429 and 401, and after the window was closed), on the website and in the app.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import bcrypt from 'bcryptjs';

const dist = path.resolve(process.env.PET_APP_TEST_DIST), pictures = process.argv[2] && path.resolve(process.argv[2]);
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'buio-one-payment-')), file = path.join(temporary, 'db.json');
const passwordhash = bcrypt.hashSync('fixture-password', 4);
await fs.writeFile(file, JSON.stringify({
  users: ['S1', 'S2', 'T1'].map((studentid, i) => ({ studentid, name: studentid, role: i === 2 ? 'teacher' : 'student', classname: '5A', classno: i, language: 'zh-HK', passwordhash })),
}));
const port = await new Promise(done => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });
const baseURL = `http://127.0.0.1:${port}`, phone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 BuiOApp/0.3.0';
const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(port), NODE_ENV: 'development', MOCK_AUTH: '0', BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', DATABASE_URL: '', HIDDEN_MODULES: '', PET_APP_DIST_DIR: dist }, stdio: 'ignore', windowsHide: true });
let browser;
const ledger = async (studentId, kind) => { await new Promise(r => setTimeout(r, 500)); return JSON.parse(await fs.readFile(file, 'utf8')).petCurrencyLedger.filter(row => row.studentId === studentId && (!kind || row.kind === kind)); };
async function visit(studentId, app) {
  const context = await browser.newContext({ baseURL, viewport: app ? { width: 390, height: 844 } : { width: 1180, height: 820 }, locale: 'zh-HK', ...(app && { userAgent: phone, hasTouch: true, isMobile: true }) });
  assert.equal((await context.request.post('/api/auth/login', { data: { studentId, password: 'fixture-password' } })).status(), 200);
  const page = await context.newPage();
  await page.goto('/pet', { waitUntil: 'load' });
  return page;
}
const press = (page, find) => page.evaluate(find => { const node = document.querySelector(find); if (!node) throw Error('Not on the page: ' + find); node.click(); }, find);
/** The next request to this address is carried out, and its answer never arrives. */
async function lose(page, address) {
  const keys = [];
  await page.route('**' + address, async route => {
    keys.push(route.request().headers()['idempotency-key']);
    if (keys.length > 1) return route.continue();
    assert.ok((await route.fetch()).ok(), 'the server itself said yes');
    await route.abort('connectionreset');
  });
  return keys;
}
const told = (page, words) => page.waitForFunction(words => document.body.innerText.includes(words), words, { timeout: 15000 });
try {
  for (let i = 0; i < 150; i++) { try { if ((await fetch(baseURL + '/health/live')).ok) break; } catch {} await new Promise(r => setTimeout(r, 100)); }
  browser = await chromium.launch({ channel: 'chrome', headless: true });

  for (const [app, studentId, where] of [[false, 'S1', 'website'], [true, 'S2', 'app']]) {
    let pupil = await visit(studentId, app);
    await pupil.waitForSelector('[data-action="hatch"]', { state: 'attached', timeout: 30000 });
    await press(pupil, '[data-action="hatch"]');
    await pupil.waitForFunction(() => !document.querySelector('[data-action="hatch"]'), null, { timeout: 30000 });
    await pupil.context().close();

    const teacher = await visit('T1', app);
    await teacher.waitForSelector('#studentRoster input', { state: 'attached', timeout: 20000 });
    for (const amount of [5000, -100]) {
      await teacher.evaluate(id => { const box = [...document.querySelectorAll('#studentRoster input')].find(node => node.value === id || node.closest('label,tr,article')?.innerText.includes(id)); if (!box.checked) box.click(); }, studentId);
      await teacher.fill('#grantAmount', String(amount));
      await press(teacher, '#previewGrant');
      await teacher.waitForSelector('#commitGrant');
      const keys = await lose(teacher, '/api/pet/teacher/grants/commit');
      await press(teacher, '#commitGrant');
      await told(teacher, '這次可能已經成功');
      if (pictures) await teacher.screenshot({ path: path.join(pictures, `payment-${where}-grant.png`) });
      await press(teacher, '#commitGrant');
      await teacher.waitForFunction(() => !document.querySelector('#commitGrant'), null, { timeout: 10000 });
      const rows = (await ledger(studentId)).filter(row => row.delta === amount);
      assert.equal(keys.length, 2); assert.equal(keys[0], keys[1], 'the same payment is asked for again');
      assert.equal(rows.length, 1, `${where}: ${amount} coins, one entry`);
      await teacher.unroute('**/api/pet/teacher/grants/commit');
      if (await teacher.$('#modalRoot .modal-card')) await teacher.evaluate(() => { document.querySelector('#modalRoot').innerHTML = ''; });
    }
    console.log(`✓ ${where}: a lost answer leaves one entry for coins given and one for coins taken`);
    assert.equal((await teacher.request.put('/api/pet/real-shop/teacher/products/' + randomUUID(), { data: { name: 'Gift ' + where, description: '', price: 50, stock: null, active: true, imageId: null, revision: 0 } })).status(), 200);
    await teacher.context().close();

    pupil = await visit(studentId, app);
    await pupil.waitForSelector('#petMenu [data-tab="shop"]', { state: 'attached', timeout: 30000 });
    await pupil.waitForTimeout(1500);
    await pupil.evaluate(() => document.querySelector('[data-action="ack-grants"]')?.click());
    await press(pupil, '#petMenu [data-tab="shop"]');
    const open = async part => { await pupil.evaluate(() => { document.querySelector('#modalRoot').innerHTML = ''; }); await press(pupil, '#petMenu [data-tab="shop"]'); await press(pupil, `#sidePanel [data-id="${part}"]`); };
    const buy = async (address, button, kind, part) => {
      const before = (await ledger(studentId, kind)).length, keys = await lose(pupil, address);
      await press(pupil, button);
      await told(pupil, '這次可能已經成功');
      if (pictures) await pupil.screenshot({ path: path.join(pictures, `payment-${where}-${kind}.png`) });
      assert.equal((await ledger(studentId, kind)).length, before + 1);
      const shown = await pupil.evaluate(() => document.querySelector('#coinBalance,#coinBalanceHud')?.textContent), purse = (await (await pupil.request.get('/api/pet/bootstrap')).json()).wallet.balance;
      assert.equal(Number(shown.replace(/\D/g, '')), purse, 'the purse on the page is up to date');
      await press(pupil, button);
      await pupil.waitForTimeout(1500);
      assert.equal(keys.length, 2); assert.equal(keys[0], keys[1]);
      assert.equal((await ledger(studentId, kind)).length, before + 1, `${where}: ${kind}, one entry`);
      await pupil.unroute('**' + address);
      // Answered at last: the next press is a purchase of its own.
      await open(part);
      await press(pupil, button);
      await pupil.waitForTimeout(1500);
      assert.equal((await ledger(studentId, kind)).length, before + 2);
    };
    await buy('/api/pet/eggs/purchase', '[data-action="buy-random-egg"]', 'egg_purchase', 'eggs');
    await open('food');
    await buy('/api/pet/shop/purchase', '[data-action="buy-item"]', 'shop_purchase', 'food');
    console.log(`✓ ${where}: a lost answer leaves one entry for an egg and one for food`);

    const gifts = async () => (await ledger(studentId, 'real_shop_purchase')).length, address = '/api/pet/real-shop/purchase';
    const shop = async () => { await press(pupil, '#petMenu [data-tab="realShop"]'); await pupil.waitForSelector('.real-product-card [data-product]', { state: 'attached', timeout: 15000 }); };
    const line = words => pupil.waitForFunction(words => document.querySelector('.real-dialog [role="status"]')?.textContent.includes(words), words, { timeout: 15000 });
    await pupil.evaluate(() => { document.querySelector('#modalRoot').innerHTML = ''; });
    await shop();
    const keys = [], answers = ['lost', 429, 401, 'through'];
    await pupil.route('**' + address, async route => {
      const answer = answers[keys.push(route.request().headers()['idempotency-key']) - 1];
      if (answer === 'lost') { assert.ok((await route.fetch()).ok()); return route.abort('connectionreset'); }
      if (typeof answer === 'number') return route.fulfill({ status: answer, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'fixture ' + answer }) });
      return route.continue();
    });
    await press(pupil, '.real-product-card [data-product]');
    for (let i = 0; i < 3; i++) {
      await pupil.evaluate(() => { document.querySelector('.real-dialog [role="status"]').textContent = ''; });
      await press(pupil, '.real-dialog [data-confirm]');
      await line('未收到回覆，這次可能已經成功。再按一次不會重複扣款。');
      if (pictures && !i) await pupil.waitForTimeout(600), await pupil.screenshot({ path: path.join(pictures, `payment-${where}-gift.png`) });
      assert.equal(await gifts(), 1);
    }
    // Closed: no gift can be bought until this one is settled, and settling it is still the same purchase.
    await press(pupil, '.real-dialog [data-cancel]');
    await pupil.waitForSelector('[data-recover]', { state: 'attached' });
    assert.ok(await pupil.evaluate(() => [...document.querySelectorAll('.real-product-card [data-product]')].every(button => button.disabled)));
    await press(pupil, '[data-recover]');
    await press(pupil, '.real-dialog [data-confirm]');
    await pupil.waitForFunction(() => !document.querySelector('.real-dialog[open]') && !document.querySelector('[data-recover]'), null, { timeout: 15000 });
    assert.equal(keys.length, 4); assert.equal(new Set(keys).size, 1, 'one key for all four');
    assert.equal(await gifts(), 1, `${where}: one gift`);
    // Answered at last: the next one is a purchase of its own. A plain refusal is shown as it is.
    await shop();
    answers.push(409, 'through');
    await press(pupil, '.real-product-card [data-product]'); await press(pupil, '.real-dialog [data-confirm]'); await line('fixture 409');
    await press(pupil, '.real-dialog [data-cancel]');
    assert.equal(await pupil.evaluate(() => !!document.querySelector('[data-recover]')), false);
    await press(pupil, '.real-product-card [data-product]'); await press(pupil, '.real-dialog [data-confirm]');
    await pupil.waitForFunction(() => !document.querySelector('.real-dialog[open]'), null, { timeout: 15000 });
    assert.equal(new Set(keys).size, 3); assert.equal(await gifts(), 2);
    console.log(`✓ ${where}: a lost answer, then 429 and 401, leave one entry for a real gift`);
    await pupil.context().close();
  }
} finally {
  await browser?.close();
  server.kill();
  if (path.basename(temporary).startsWith('buio-one-payment-')) await fs.rm(temporary, { recursive: true, force: true }).catch(() => {});
}
