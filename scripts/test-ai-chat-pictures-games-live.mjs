// Pictures and games in AI 聊天助手, in a real browser with a stand-in for Cloudflare.
// Add --safari to use Safari's engine.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import sharp from 'sharp';
import { start, safari } from './lib-online-homework-live.mjs';

const GAME = `<!DOCTYPE html>
<html lang="zh-Hant"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>乘數表大挑戰</title>
<style>body{margin:0;font-family:sans-serif;background:#e8f5f1;color:#222;text-align:center;padding:24px}h1{font-size:28px}#ask{font-size:52px;font-weight:700;margin:18px}.row{display:grid;grid-template-columns:1fr 1fr;gap:14px;max-width:520px;margin:auto}button{min-height:72px;border:0;border-radius:18px;background:#0b7276;color:#fff;font-size:30px;font-weight:700}#say{font-size:24px;min-height:40px}</style></head>
<body><h1>乘數表大挑戰</h1><div id="ask"></div><div class="row" id="row"></div><p id="say"></p><p>分數：<b id="score">0</b></p>
<script>
let score = Number(localStorage.getItem('score') || 0);
function next(){ const a = 7, b = 8, right = a * b; ask.textContent = a + ' × ' + b + ' = ?'; row.innerHTML = '';
  [54, right, 49, 63].forEach(n => { const button = document.createElement('button'); button.textContent = n; button.onclick = () => { if (n === right) { score++; localStorage.setItem('score', score); document.getElementById('score').textContent = score; say.textContent = '答對了！'; } else say.textContent = '再試一次'; }; row.append(button); }); }
next();
</script></body></html>`;
const { base, chat, asked, errors, open, shot, wide, finish, shots } = await start('ai-chat-more');
// Whatever a game manages to send would arrive here.
const leaks = [];
const outside = http.createServer((req, res) => { leaks.push(req.url); res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'text/html' }); res.end('<p id="away">away</p>'); });
await new Promise(resolve => outside.listen(0, '127.0.0.1', resolve));
const out = `http://127.0.0.1:${outside.address().port}`;
const BAD = `<title>壞遊戲</title><form id="f" action="${out}/form" method="post"><input name="a" value="1"></form><p id="got"></p><script>
const got = [];
const tryIt = (name, run) => { try { got.push(name + ':' + run()); } catch (error) { got.push(name + ':no'); } };
tryIt('parent', () => parent.document.title); tryIt('cookie', () => document.cookie); tryIt('top', () => { top.location = '${out}/top'; return 'asked'; });
fetch('${out}/fetch').catch(() => {}); new Image().src = '${out}/image'; f.submit();
document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="${out}/style">');
const s = document.createElement('script'); s.src = '${out}/script'; document.head.append(s);
alert('你好'); document.getElementById('got').textContent = got.join('|');
parent.postMessage({ got: got.join('|') }, '*'); setTimeout(() => { location.href = '${out}/away'; }, 500);
</script>`;
const block = code => `答對加分，答錯可再試。\n\n\`\`\`html\n${code}\n\`\`\``;
let failure;
try {
  const { context, page } = await open('T1', { viewport: { width: 1280, height: 860 } });
  await page.goto(`${base}/ai-chat`);
  await page.waitForSelector('.starts');
  await shot(page, 'start');

  // Two pictures, a name covered on one, the other taken away again.
  const work = path.join(shots, 'work.png');
  await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="#fff"/><g font-family="Microsoft JhengHei" font-size="44" fill="#222"><text x="60" y="90">姓名：陳大文　班別：P3</text><text x="60" y="220">1. 345 + 278 = 623</text><text x="60" y="320">2. 502 - 167 = 345</text><text x="60" y="420">3. 26 × 7 = 182</text></g></svg>')).png().toFile(work);
  await page.setInputFiles('#file', [work, work]);
  await page.waitForFunction(() => document.querySelectorAll('#tray li').length === 2);
  await page.click('[data-drop="1"]');
  assert.equal(await page.locator('#tray li').count(), 1);
  assert.equal(await page.locator('#go').isDisabled(), false, 'a picture alone can be sent');
  await shot(page, 'tray');
  await page.click('[data-cover="0"]');
  const paper = await page.locator('.cover canvas').boundingBox();
  await page.mouse.move(paper.x + paper.width * 0.04, paper.y + paper.height * 0.04); await page.mouse.down();
  await page.mouse.move(paper.x + paper.width * 0.45, paper.y + paper.height * 0.13, { steps: 4 }); await page.mouse.up();
  await shot(page, 'cover');
  await page.click('.cover [data-do="done"]');
  await page.waitForFunction(() => !document.querySelector('.cover'));
  chat.text = '| 題 | 學生答案 | 對錯 |\n|---|---|---|\n| 1 | 623 | 對 |\n| 2 | 345 | 錯，應為 335 |'; chat.pace = 5;
  await page.fill('#text', '批改這張工作紙');
  await page.click('#go');
  await page.waitForSelector('.answer .tools');
  const sent = JSON.parse(asked.at(-1)).messages.at(-1).content;
  const { data, info } = await sharp(Buffer.from(sent[1].image_url.url.split(',')[1], 'base64')).raw().toBuffer({ resolveWithObject: true });
  const dark = (x, y) => data[(Math.round(info.height * y) * info.width + Math.round(info.width * x)) * info.channels] < 40;
  assert.deepEqual([dark(0.2, 0.08), dark(0.4, 0.06), dark(0.9, 0.9)], [true, true, false], 'the name is really gone');
  assert.equal(await page.locator('#tray').isHidden(), true);
  await shot(page, 'marked');
  await page.reload();
  await page.waitForFunction(() => { const image = document.querySelector('.shots img'); return image?.complete && image.naturalWidth > 0; });
  await page.click('.shots button');
  await page.waitForSelector('.cover img');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.cover').count(), 0);
  await page.setInputFiles('#file', { name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') });
  await page.waitForSelector('.toast.bad');

  // A game: its code is never shown, it opens when it is done, and it can be played.
  await page.click('#newChat');
  await page.click('[data-start="play"]');
  chat.text = block(GAME); chat.pace = 6;
  await page.click('#go');
  await page.waitForSelector('.game.busy');
  await page.waitForFunction(() => /已寫 \d+ 行/.test(document.querySelector('.game')?.innerText));
  await shot(page, 'making');
  const frame = page.frameLocator('.stage iframe');
  await frame.locator('text=7 × 8 = ?').waitFor();
  assert.doesNotMatch(await page.innerText('.messages'), /<script|function next/);
  await frame.locator('button', { hasText: '54' }).click();
  await frame.locator('text=再試一次').waitFor();
  await frame.locator('button', { hasText: '56' }).click();
  await frame.locator('text=答對了！').waitFor();
  assert.equal(await frame.locator('#score').innerText(), '1');
  assert.equal(await page.locator('.broken').isHidden(), true);
  await shot(page, 'game');
  assert.ok(await wide(page) <= 0);
  await page.click('[data-stage="wide"]');
  await shot(page, 'game-wide');
  await page.click('[data-stage="again"]');
  await frame.locator('#score', { hasText: '0' }).waitFor();
  await page.click('[data-stage="close"]');
  await page.reload();
  await page.waitForSelector('.game .play');
  assert.equal(await page.locator('.stage').count(), 0, 'an old game waits to be opened');
  await page.click('.game .play');
  await frame.locator('text=7 × 8 = ?').waitFor();

  // One that misbehaves gets nowhere, and its error can be handed back.
  await page.evaluate(() => addEventListener('message', event => { if (event.data.got) window.got = event.data.got; }));
  chat.text = block(BAD);
  await page.fill('#text', '再做一個遊戲');
  await page.click('#go');
  await page.waitForFunction(() => window.got);
  assert.match(await page.evaluate(() => window.got), /^parent:no\|cookie:(?:no)?\|top:(?:no|asked)$/);
  await page.waitForTimeout(1500);
  await shot(page, 'misbehaved');
  assert.deepEqual(leaks, [], 'nothing left the frame');
  assert.equal(new URL(page.url()).origin, base);
  await page.click('[data-stage="close"]');
  chat.text = block('<title>有錯誤</title><p>開始</p><script>setTimeout(() => { missing.value = 1; }, 100);</script>'); chat.pace = 1;
  await page.fill('#text', '又做一個遊戲');
  await page.click('#go');
  await page.waitForSelector('.broken:not([hidden])');
  await shot(page, 'broken');
  chat.text = block(GAME);
  await page.click('[data-stage="fix"]');
  await frame.locator('text=7 × 8 = ?').waitFor();
  assert.match(asked.at(-1), safari ? /剛才的網頁出現錯誤：The browser gave no details/ : /剛才的網頁出現錯誤：[^"]*missing/);

  // One that was not finished cannot be opened.
  await page.click('[data-stage="close"]');
  chat.text = `\`\`\`html\n${GAME.slice(0, 900)}`; chat.pace = 30;
  await page.fill('#text', '做一個很長的遊戲');
  await page.click('#go');
  await page.waitForFunction(() => /已寫/.test([...document.querySelectorAll('.game')].pop()?.innerText));
  await page.click('#go');
  await page.waitForSelector('[data-do="shorter"]');
  assert.deepEqual([await page.locator('.game').last().locator('.play').count(), await page.locator('.stage').count()], [0, 0]);

  // A phone.
  const phone = await context.newPage();
  phone.on('pageerror', error => errors.push(error.message));
  await phone.setViewportSize({ width: 390, height: 780 });
  await phone.goto(page.url());
  await phone.waitForSelector('.game .play');
  assert.ok(await wide(phone) <= 0);
  await phone.locator('.game .play').first().click();
  await phone.frameLocator('.stage iframe').locator('text=7 × 8 = ?').waitFor();
  await shot(phone, 'phone-game');
  assert.ok(await wide(phone) <= 0);
  await phone.click('[data-stage="close"]');
  await phone.setInputFiles('#file', work);
  await phone.waitForSelector('#tray li');
  await shot(phone, 'phone-tray');
  await phone.click('[data-cover="0"]');
  await phone.waitForSelector('.cover canvas');
  await shot(phone, 'phone-cover');
  assert.ok(await wide(phone) <= 0);
  await context.addCookies([{ name: 'buiLang', value: 'en-US', url: base }]);
  await phone.goto(`${base}/ai-chat`);
  await phone.waitForSelector('.starts');
  await phone.setInputFiles('#file', work);
  await phone.waitForSelector('#tray li');
  assert.ok(!/ac\.|[\u4e00-\u9fff]/.test(await phone.evaluate(() => document.querySelector('main').innerText)));
  await shot(phone, 'phone-english');
  assert.deepEqual(errors.filter(line => !/due to access control checks|Content Security Policy|sandbox|missing/i.test(line)), []);
  console.log(`Pictures and games work in the browser${safari ? ' (Safari engine)' : ''}. Pictures: ${shots}`);
} catch (error) { failure = error; }
outside.closeAllConnections(); outside.close();
fs.rmSync(path.join(shots, 'work.png'), { force: true });
await finish(failure);
if (failure) throw failure;
