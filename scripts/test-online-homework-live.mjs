// 網上功課 in a real browser: a teacher writes, generates and gives out homework,
// a pupil does it by touch, loses the connection and hands it in, and the teacher
// re-marks. Add --safari to use Safari's engine. Uses its own data file and local stand-ins for Cloudflare and Azure.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcrypt';
import sharp from 'sharp';
import { chromium, webkit } from 'playwright';

const safari = process.argv.includes('--safari');
const root = path.resolve(import.meta.dirname, '..');
const shots = path.join(root, 'tmp', safari ? 'online-homework-safari' : 'online-homework');
fs.mkdirSync(shots, { recursive: true });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-online-homework-live-'));
const file = path.join(dir, 'db.json');
const passwordhash = bcrypt.hashSync('fixture-password', 4);
fs.writeFileSync(file, JSON.stringify({ users: [['T1', '陳老師'], ['S1', '小明'], ['S2', '小美']].map(([studentid, name], i) => ({ studentid, name, role: i ? 'student' : 'teacher', classname: 'P3', classno: i, chinesegroup: 'A組', englishgroup: 'A組', mathgroup: 'A組', language: 'zh-HK', passwordhash })) }));

const PASSAGE = '星期天，爺爺帶我去郊遊。\n爺爺從背包裏拿出兩個膠袋，一個放垃圾，一個放可以回收的東西。\n回家前，我們把膠樽放進回收箱。';
const jpeg = (await sharp({ create: { width: 512, height: 512, channels: 3, background: '#8fc3a5' } }).jpeg().toBuffer()).toString('base64');
const asked = [];
const cloud = http.createServer((req, res) => {
  let body = '';
  req.on('data', part => { body += part; });
  req.on('end', () => {
    const { messages, prompt } = JSON.parse(body);
    asked.push(body);
    const answer = prompt ? null : /負責校對/.test(messages[0].content) ? { checks: [{ n: 1, good: true }] } : /"prompt":"\.\.\."/.test(messages[1].content) ? { prompt: 'a grandfather and a child in a park' } : /輸出格式：\{"title"/.test(messages[1].content) ? { title: '減少廢物', text: PASSAGE } : { questions: [
      { type: 'choice', prompt: '爺爺拿出了甚麼？', options: ['兩個膠袋', '一把雨傘', '三本書', '一個水壺'], answer: '兩個膠袋', hint: '看看第二段。', explain: '第二段說爺爺拿出兩個膠袋。', evidence: '爺爺從背包裏拿出兩個膠袋' },
      { type: 'fill', prompt: '按課文填充', text: '爺爺從[背包]裏拿出兩個[膠袋]。', hint: '看看第二段。', evidence: '爺爺從背包裏拿出兩個膠袋' },
      { type: 'sort', prompt: '把物件分類', groups: [{ name: '可以回收', items: ['膠樽', '報紙'] }, { name: '不可回收', items: ['果皮', '紙巾'] }], evidence: '一個放可以回收的東西' },
      { type: 'order', layout: 'steps', prompt: '按先後排列', items: ['去郊遊', '拿出膠袋', '把膠樽放進回收箱'], quotes: ['爺爺帶我去郊遊', '拿出兩個膠袋', '把膠樽放進回收箱'] }] };
    setTimeout(() => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ success: true, result: answer ? { choices: [{ message: { content: JSON.stringify(answer) } }] } : { image: jpeg } })); }, 300);
  });
});
await new Promise(resolve => cloud.listen(0, '127.0.0.1', resolve));
const port = 4300 + Math.floor(Math.random() * 300);
// Safari's engine on Windows asks for sounds without the sign-in that a real iPad
// sends, so this passes the pupil's on. It can also refuse every sound.
let signedIn = '', soundsOff = false;
const front = http.createServer((req, res) => {
  const { cookie } = req.headers, sound = req.url.includes('/media/');
  if (cookie && req.url.includes('/online-homework/mine')) signedIn = cookie;
  const out = http.request({ host: '127.0.0.1', port, path: req.url, method: req.method, headers: { ...req.headers, ...(sound && !cookie && signedIn ? { cookie: signedIn } : {}) } }, back => {
    if (soundsOff && sound && /^audio/.test(back.headers['content-type'])) { back.resume(); res.writeHead(503).end(); return; }
    res.writeHead(back.statusCode, back.headers); back.pipe(res);
  });
  out.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
  res.on('close', () => out.destroy());
  req.pipe(out);
});
await new Promise(resolve => front.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${front.address().port}`;
const log = [];
const speechLog = path.join(dir, 'speech.log');
const spoken = () => fs.existsSync(speechLog) ? fs.readFileSync(speechLog, 'utf8').trim().split('\n') : [];
const server = spawn(process.execPath, ['--require', './tests/fixtures/azure-voice-stand-in.cjs', 'server.js'], { cwd: root, env: { ...process.env, BUIO_SPEECH_LOG: speechLog, PORT: String(port), BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', NODE_ENV: 'test', SESSION_SECRET: 'online-homework-live', GOOGLE_CREDENTIALS_JSON: '',
  CLOUDFLARE_ACCOUNT_ID: 'stand-in', CLOUDFLARE_AI_TOKEN: 'stand-in', CLOUDFLARE_AI_BASE_URL: `http://127.0.0.1:${cloud.address().port}` } });
for (const stream of [server.stdout, server.stderr]) stream.on('data', part => log.push(String(part)));
let browser;
const errors = [];
try {
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`${base}/health/live`)).ok) break; } catch { /* starting */ } await new Promise(resolve => setTimeout(resolve, 100)); }
  browser = await (safari ? webkit.launch() : chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] }));
  const open = async (id, options) => {
    const context = await browser.newContext({ locale: 'zh-HK', ...options });
    assert.equal((await context.request.post(`${base}/api/auth/login`, { data: { studentId: id, password: 'fixture-password' } })).status(), 200);
    // Test computers have no Cantonese voice, so a stand-in notes what is read.
    await context.addInitScript(() => {
      window.said = []; window.pace = 200; let turn = 0;
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
      Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [{ lang: 'en-US', name: 'Zarvox' }, { lang: 'en-GB', name: 'Daniel' }, { lang: 'zh-HK', name: 'Sinji' }],
        cancel() { turn++; }, speak(one) { const mine = turn; window.said.push(`${one.voice?.name}:${one.text}`); setTimeout(() => { if (mine === turn) one.onend?.(); }, /兩個膠袋，一個|^兩個膠袋$/.test(one.text) ? window.pace : 200); } } });
    });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(`${id}: ${error.message}`));
    page.setDefaultTimeout(12000);
    return { context, page };
  };
  const shot = (page, name) => page.screenshot({ path: path.join(shots, `${name}.png`) });
  const wide = page => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

  // ---------------------------------------------------------------- teacher
  const { page: teacher } = await open('T1', { viewport: { width: 1280, height: 860 } });
  await teacher.goto(`${base}/online-homework`);
  await teacher.click('[data-do="new"]');
  // The helper follows the subject: reading comes first only for the languages.
  await teacher.selectOption('[data-c="subject"]', 'math');
  assert.equal(await teacher.inputValue('[data-count="calc"]'), '4');
  assert.equal(await teacher.locator('#ai details:not([open])').count(), 1, 'a text is optional, and folded away');
  assert.match(await teacher.getAttribute('[data-ai="topic"]', 'placeholder'), /乘法/);
  await teacher.locator('#ai').screenshot({ path: path.join(shots, 'ai-math.png') });
  await teacher.fill('[data-count="calc"]', '6');
  await teacher.selectOption('[data-c="subject"]', 'science');
  assert.equal(await teacher.inputValue('[data-count="calc"]'), '6', 'numbers the teacher typed stay');
  await teacher.fill('[data-count="calc"]', '0');
  await teacher.selectOption('[data-c="subject"]', 'chinese');
  await teacher.fill('[data-ai="topic"]', '郊遊時減少廢物');
  await teacher.click('[data-do="aiPassage"]');
  await teacher.waitForFunction(() => document.querySelector('[data-p="text"]').value.includes('郊遊'));
  assert.equal(await teacher.inputValue('[data-c="title"]'), '減少廢物');
  for (const type of ['choice', 'fill', 'sort', 'order']) await teacher.fill(`[data-count="${type}"]`, '1');
  await teacher.click('[data-do="aiQuestions"]');
  await teacher.waitForSelector('.qcard:nth-child(4)');
  assert.equal(await teacher.locator('.problems li').count(), 0);
  assert.ok(!asked.join('').match(/小明|小美|陳老師/), 'nobody is named to the AI');
  await teacher.locator('.qcard').nth(1).locator('[data-check-field="bank"]').check();
  await shot(teacher, 'teacher-editor');

  // Hand-made questions, with a mistake the editor must catch.
  const last = teacher.locator('.qcard').last();
  await teacher.click('[data-add="match"]');
  for (const [cell, value] of Object.entries({ '0-0': '貓', '0-1': 'cat', '1-0': '狗', '1-1': 'dog', '2-0': '鳥', '2-1': 'dog' })) await last.locator(`[data-pair="${cell}"]`).fill(value);
  await last.locator('[data-f="prompt"]').fill('配對意思');
  assert.match(await last.locator('.problems').innerText(), /重複/);
  await last.locator('[data-pair="2-1"]').fill('bird');
  assert.equal(await last.locator('.problems li').count(), 0);
  await teacher.click('[data-add="dictation"]');
  await last.locator('[data-f="word"]').fill('十');
  await teacher.click('[data-add="calc"]');
  await last.locator('[data-f="prompt"]').fill('每人有 (12 + 8) 粒糖，3 人共有多少粒？');
  await last.locator('[data-f="expression"]').fill('(12 + 8) × 3');
  assert.equal(await last.locator('[data-f="answer"]').inputValue(), '60');
  await teacher.click('[data-add="short"]');
  await last.locator('[data-f="prompt"]').fill('你會怎樣減少廢物？');
  await teacher.locator('#passage [data-do="passageAiImage"]').click();
  await teacher.click('#make');
  await teacher.click('#use:not([disabled])');
  await teacher.waitForSelector('#passage .thumb img');
  await teacher.waitForFunction(() => document.querySelector('.saved').textContent === '已儲存');
  await teacher.reload();
  await teacher.waitForSelector('.qcard:nth-child(8)');
  assert.equal(await teacher.locator('#passage .thumb img').count(), 1, 'everything survives a reload');
  // The voice, a corrected reading, and the recordings.
  assert.equal(await teacher.inputValue('[data-voice]'), 'hiumaan');
  await teacher.selectOption('[data-voice]', 'hiugaai');
  await teacher.click('[data-do="sampleVoice"]');
  await teacher.waitForSelector('[data-do="sampleVoice"]:not([disabled])');
  await teacher.click('[data-do="addFix"]');
  await teacher.fill('#fixword', '背包');
  await teacher.click('#showreadings');
  await teacher.waitForSelector('.readings [data-reading="bui3"].on');
  await teacher.click('.readings [data-reading="bui6"]');
  assert.equal(await teacher.inputValue('#jyutping'), 'bui6 baau1');
  await teacher.click('#tryfix');
  await teacher.waitForSelector('#tryfix:not([disabled])');
  await shot(teacher, 'teacher-correct-reading');
  await teacher.fill('#jyutping', 'bui6');
  await teacher.click('#savefix');
  assert.match(await teacher.locator('.toast').innerText(), /粵拼不正確/);
  await teacher.fill('#jyutping', 'bui3 baau1');
  await teacher.click('#savefix');
  await teacher.waitForSelector('.fix:has-text("bui3 baau1")');
  await teacher.click('[data-do="makeReading"]');
  await teacher.waitForSelector('.readingstate[data-icon="check"]');
  assert.equal(await teacher.locator('.heard button').count(), 9, 'a passage and eight questions');
  assert.match(spoken().join(), /HiuGaaiNeural.*ph="bui 3 baau 1">背包</s);
  await teacher.locator('.heard button').first().click();
  await teacher.waitForSelector('.heard button[data-icon="stop"]');
  await teacher.locator('#speech').scrollIntoViewIfNeeded();
  await shot(teacher, 'teacher-reading');
  assert.ok(await wide(teacher) <= 0);
  await teacher.reload();
  await teacher.waitForSelector('.readingstate[data-icon="check"]');
  assert.equal(await teacher.inputValue('[data-voice]'), 'hiugaai');
  // A changed question needs a new recording, which giving out makes by itself.
  await teacher.locator('.qcard').last().locator('[data-f="prompt"]').fill('你會怎樣減少廢物呢？');
  await teacher.waitForSelector('.readingstate:has-text("9 段之中，有 1 段")');
  await teacher.click('[data-do="try"]');
  await teacher.waitForSelector('.sheet .player');
  await shot(teacher, 'teacher-trial');
  await teacher.click('.sheet [data-exit]');
  await teacher.click('[data-do="publish"]');
  await teacher.waitForSelector('#go');
  await shot(teacher, 'teacher-publish');
  await teacher.click('#go');
  await teacher.waitForSelector('.stats');
  assert.match(await teacher.locator('.stats').innerText(), /0 \/ 2/);
  assert.match(spoken().at(-1), /廢物呢/);
  const askedByTeacher = spoken().length;

  // ---------------------------------------------------------------- pupil, by touch
  const { page: pupil, context } = await open('S1', { viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true });
  await pupil.goto(base);
  await pupil.waitForSelector('a[href="/online-homework"]');
  await shot(pupil, 'pupil-home');
  await pupil.goto(`${base}/online-homework`);
  await pupil.tap('.hw');
  await pupil.waitForSelector('.option');
  await shot(pupil, 'pupil-choice');
  const next = () => pupil.tap('[data-forward]');
  const said = () => pupil.evaluate(() => window.said.splice(0));
  // First with recordings that will not load: the device's voice takes over.
  soundsOff = true;
  await pupil.evaluate(() => { window.pace = 20000; });
  await pupil.tap('[data-read="passage"]');
  await pupil.waitForSelector('[data-s="1"].saying');
  await shot(pupil, 'pupil-reading');
  await pupil.tap('[data-read="passage"]');
  assert.match(await pupil.locator('[data-read="passage"]').innerText(), /繼續朗讀/);
  assert.equal(await pupil.locator('.saying').count(), 0);
  assert.equal((await said()).at(-1), 'Sinji:爺爺從背包裏拿出兩個膠袋，一個放垃圾，一個放可以回收的東西。');
  await pupil.evaluate(() => { window.pace = 200; });
  await pupil.tap('[data-read="passage"]');
  await pupil.waitForFunction(() => window.said.length === 2 && !document.querySelector('.saying'));
  assert.deepEqual((await said()).map(line => line.slice(0, 9)), ['Sinji:爺爺從', 'Sinji:回家前'], 'reading carries on from where it stopped, to the end');
  await pupil.evaluate(() => { window.pace = 3000; });
  await pupil.tap('[data-read="question"]');
  await pupil.waitForSelector('.option.saying');
  await pupil.tap('.option:has-text("水壺")');
  await pupil.waitForFunction(() => window.said.length === 5 && !document.querySelector('.saying'));
  const shown = await pupil.locator('.option').evaluateAll(nodes => nodes.map(node => node.innerText.replace(/^[A-F]\s*/, '').trim()));
  assert.deepEqual(await said(), ['爺爺拿出了甚麼？', ...shown].map(text => `Sinji:${text}`), 'the options are read as shown, without letters, and choosing one does not interrupt');
  await pupil.tap('.option:has-text("雨傘")');
  await pupil.tap('[data-check]');
  assert.match(await pupil.locator('.feedback').innerText(), /看看第二段/);
  await pupil.tap('.option:has-text("膠袋")');
  await pupil.tap('[data-check]');
  assert.match(await pupil.locator('.feedback').innerText(), /改正/);
  await next();
  // From here the recordings play, and the device's voice stays silent.
  soundsOff = false;
  await said();
  await pupil.tap('[data-read="question"]');
  await pupil.waitForSelector('h2.saying');
  await pupil.waitForSelector('.filltext.saying');
  await shot(pupil, 'pupil-recording-plays');
  await pupil.waitForSelector('.chip.saying');
  await pupil.waitForFunction(() => !document.querySelector('.read.on'));
  assert.deepEqual(await said(), []);
  await pupil.tap('.tray .chip:has-text("背包")');
  await pupil.tap('.tray .chip:has-text("膠袋")');
  await pupil.tap('[data-check]');
  await next();
  // Sorting: two by tapping, two by dragging a finger.
  for (const item of ['膠樽', '果皮']) { await pupil.tap(`.tray .chip:has-text("${item}")`); await pupil.tap(`.bin:nth-child(${item === '膠樽' ? 1 : 2}) h4`); }
  // Real touches can be sent only to Chromium; Safari's engine gets a pointer.
  const finger = safari ? null : await context.newCDPSession(pupil);
  const touch = async (type, x, y) => safari ? (x !== undefined && await pupil.mouse.move(x, y), type === 'touchStart' ? pupil.mouse.down() : type === 'touchEnd' ? pupil.mouse.up() : null) : finger.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  for (const [item, bin] of [['報紙', 2], ['紙巾', 2]]) {
    const from = await pupil.locator(`.tray .chip:has-text("${item}")`).boundingBox(), to = await pupil.locator(`.bin:nth-child(${bin})`).boundingBox();
    await touch('touchStart', from.x + 20, from.y + 20);
    for (let step = 1; step <= 6; step++) await touch('touchMove', from.x + 20 + (to.x + 60 - from.x) * step / 6, from.y + 20 + (to.y + 80 - from.y) * step / 6);
    if (item === '紙巾') await shot(pupil, 'pupil-sort-dragging');
    await touch('touchEnd');
    await pupil.waitForSelector(`.bin:nth-child(${bin}) .chip:has-text("${item}")`);
  }
  await pupil.tap('[data-check]');
  assert.equal(await pupil.locator('.bin .chip.right').count(), 3, 'right answers stay in place');
  assert.equal(await pupil.locator('.tray .chip').innerText(), '報紙');
  await pupil.tap('.tray .chip'); await pupil.tap('.bin:nth-child(1) h4');
  await pupil.tap('[data-check]');
  await next();
  for (const item of ['去郊遊', '拿出膠袋', '放進回收箱']) await pupil.tap(`.tray .chip:has-text("${item}")`);
  await pupil.tap('[data-check]');
  // Leaving half way and coming back.
  await pupil.tap('[data-exit]');
  await pupil.waitForSelector('.hw');
  assert.match(await pupil.locator('.hw .state').innerText(), /4 \/ 8/);
  await pupil.tap('.hw');
  await pupil.tap('[data-read="passage"]');
  await pupil.waitForSelector('[data-s="1"].saying');
  await pupil.tap('[data-read="passage"]');
  await pupil.waitForTimeout(300);
  assert.equal(await pupil.locator('.saying').count(), 0);
  await pupil.tap('[data-read="passage"]');
  await pupil.waitForSelector('[data-s="1"].saying');
  assert.equal(await pupil.locator('[data-s="0"].saying').count(), 0, 'a recording carries on from where it stopped');
  await pupil.waitForFunction(() => !document.querySelector('.read.on'), null, { timeout: 15000 });
  assert.deepEqual(await said(), []);
  for (const [i, item] of ['cat', 'dog', 'bird'].entries()) { await pupil.tap(`.tray .chip:has-text("${item}")`); await pupil.tap(`.pair:nth-child(${i + 1}) .slot`); }
  await shot(pupil, 'pupil-match');
  await pupil.tap('[data-check]');
  await next();
  // After coming back everything is fresh, so the passage plays its recording too.
  // Writing 十 with the character's own stroke lines.
  await pupil.tap('[data-play]');
  await pupil.waitForSelector('#pad svg');
  assert.equal(await pupil.locator('.passage').count(), 0, 'the passage is put away during dictation');
  const { medians } = await (await fetch(`https://cdn.jsdelivr.net/npm/hanzi-writer-data@2/${encodeURIComponent('十')}.json`)).json();
  await pupil.locator('#pad').scrollIntoViewIfNeeded();
  const pad = await pupil.locator('#pad svg').boundingBox(), scale = 228 / 1024;
  for (const [i, line] of medians.entries()) {
    const at = line.map(([x, y]) => [pad.x + 16 + x * scale, pad.y + 16 + (900 - y) * scale]);
    await touch('touchStart', ...at[0]); for (const point of at) await touch('touchMove', ...point);
    if (!i) await shot(pupil, 'pupil-writing');
    await touch('touchEnd');
    await pupil.waitForTimeout(500);
  }
  assert.match(await pupil.locator('.feedback').innerText(), /答對了/);
  await next();
  await pupil.fill('[data-value]', '６０');
  await pupil.tap('[data-check]');
  assert.match(await pupil.locator('.feedback').innerText(), /答對了/);
  await next();
  await pupil.fill('[data-value]', '自備水壺，少用膠樽。');
  const records = await pupil.locator('[data-rec]').count() > 0;
  if (records) {
    // The recording itself cannot be sent, so it has to wait on the device.
    await pupil.route('**/recordings', route => route.abort());
    await pupil.tap('[data-rec]');
    await pupil.waitForFunction(() => /0:01/.test(document.querySelector('[data-clock]')?.textContent));
    await shot(pupil, 'pupil-recording');
    await pupil.tap('[data-exit]');
    assert.match(await pupil.locator('.toast').innerText(), /請先停止錄音/);
    await pupil.tap('[data-recstop]');
    await pupil.waitForSelector('[data-sound][src^="blob:"]');
    assert.equal(await pupil.inputValue('[data-value]'), '自備水壺，少用膠樽。', 'typed words stay beside a recording');
    await shot(pupil, 'pupil-recorded');
  } else console.log('This browser engine cannot record here; the spoken answer was skipped.');
  await pupil.tap('[data-check]');
  await next();
  assert.ok(await wide(pupil) <= 0);
  // The connection drops at the worst moment.
  await pupil.route('**/api/online-homework/**', route => route.abort());
  await pupil.tap('[data-send]');
  await pupil.waitForSelector('.notice', { timeout: 60000 });
  assert.match(await pupil.locator('.notice').innerText(), /答案已存在這部裝置/);
  await pupil.unroute('**/api/online-homework/**');
  if (records) await pupil.unroute('**/recordings');
  await pupil.goto(`${base}/online-homework`);
  await pupil.waitForSelector('.hw.submitted');
  await pupil.tap('.hw.submitted');
  await pupil.waitForSelector('.score');
  assert.match(await pupil.locator('.score').innerText(), /91/);
  await shot(pupil, 'pupil-result');
  const plays = (page, place) => page.locator(place).first().evaluate(async node => { node.muted = true; node.preload = 'auto'; node.load(); await new Promise((done, fail) => { node.oncanplay = done; node.onerror = () => fail(Error('no sound')); }); return node.duration; });
  if (records) assert.ok(await plays(pupil, '.review audio') > 0.7, 'the pupil can hear the answer that was handed in');

  // A second pupil on a small phone, in English, without the stroke library.
  const { page: phone } = await open('S2', { viewport: { width: 360, height: 700 }, hasTouch: true, isMobile: true });
  await phone.route('**/cdn.jsdelivr.net/**', route => route.abort());
  await phone.context().addCookies([{ name: 'buiLang', value: 'en-US', url: base }]);
  await phone.goto(`${base}/online-homework`);
  await phone.tap('.hw');
  for (let i = 0; i < 8; i++) { await phone.tap(`[data-go="${i}"]`); await phone.waitForTimeout(80); assert.ok(await wide(phone) <= 0, `question ${i + 1} fits a phone`); if (i === 2) await shot(phone, 'phone-sort'); }
  await phone.tap('[data-go="5"]');
  await phone.waitForSelector('[data-text]');

  // ---------------------------------------------------------------- results
  await teacher.click('[data-do="refresh"]');
  await teacher.waitForFunction(() => /1 \/ 2/.test(document.querySelector('.stats')?.innerText));
  await teacher.locator('.qstats details', { hasText: '怎樣減少廢物呢' }).locator('summary').click();
  if (records) assert.ok(await plays(teacher, '.shortanswer audio') > 0.7, 'the teacher can hear it too');
  await teacher.locator('.shortanswer [data-mark="1"]').click();
  await teacher.waitForSelector('.shortanswer [data-mark="1"].on');
  await shot(teacher, 'teacher-results');
  await teacher.click('[data-do="see"]');
  assert.equal(await teacher.locator('.sheet .review').count(), 8);
  assert.equal(spoken().length, askedByTeacher, 'pupils never cause a request to Azure');
  assert.deepEqual(errors, []);
  console.log(`Online homework works in the browser. Pictures: ${path.relative(root, shots)}`);
} catch (error) {
  console.error(log.join('').slice(-1500), errors);
  for (const context of browser?.contexts() || []) for (const [i, page] of context.pages().entries()) await page.screenshot({ path: path.join(shots, `failed-${browser.contexts().indexOf(context)}-${i}.png`) }).catch(() => {});
  throw error;
} finally {
  await browser?.close();
  server.kill();
  front.close();
  cloud.close();
  fs.rmSync(dir, { recursive: true, force: true });
}
