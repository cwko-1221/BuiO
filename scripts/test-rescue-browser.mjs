#!/usr/bin/env node
// What 「AI救救我」 sends to the AI must show the question as the pupil sees it. Takes the real picture
// (shared/rescue-screen.js) of maths, chinese and english questions and compares it with the page itself.
// Pictures to look at: RESCUE_PICTURES=<folder> node scripts/test-rescue-browser.mjs
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const bcrypt = require('bcryptjs'), sharp = require('sharp');
const temp = await mkdtemp(path.join(tmpdir(), 'buio-rescue-browser-')), dbFile = path.join(temp, 'fixture.json');
const pictures = process.env.RESCUE_PICTURES, port = 3163, base = `http://127.0.0.1:${port}`;
if (pictures) await mkdir(pictures, { recursive: true });
await writeFile(dbFile, JSON.stringify({ users: [{ studentid: 'S001', name: '瀏覽器學生', role: 'student', passwordhash: bcrypt.hashSync('fixture-only', 4),
  classname: 'P4', classno: 1, chinesegroup: 'A組', englishgroup: 'A組', mathgroup: 'A組', language: 'zh-HK' }], studentStats: [],
  // Today's random set is done, so one topic can be opened by itself.
  questionLogs: Array.from({ length: 12 }, (_, i) => ({ logid: i + 1, studentid: 'S001', tag: 'add_wi18_nc', questiontext: '2 + 3', correctanswer: 5, useranswer: 5, iscorrect: 1, timetaken: 5, timestamp: new Date().toISOString() })), _logId: 12 }));
const server = spawn(process.execPath, ['server.js'], { stdio: 'ignore', windowsHide: true, env: { ...process.env, HIDDEN_MODULES: '', PORT: String(port), BUIO_JSON_DB_FILE: dbFile,
  SUPABASE_DB_URL: '', DATABASE_URL: '', NODE_ENV: 'development', GOOGLE_API_KEY: '', GOOGLE_CREDENTIALS_JSON: '', GOOGLE_APPLICATION_CREDENTIALS: '' } });

// Chinese and English keep their work in PostgreSQL: these answers stand in for it.
const apple = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#ffe3dc"/><circle cx="100" cy="110" r="60" fill="#d8362c"/></svg>');
const items = [{ id: 'i1', orderIndex: 1, imageUrl: apple, traditionalText: '蘋果', jyutping: 'ping4 gwo2', englishMeaning: 'apple', word: 'apple', hint: '蘋果' }];
const answers = route => {
  const url = route.request().url(), body = /attempts\/ensure$/.test(url) ? { attempt: { id: 't1', status: 'in_progress', score: 0, items: [{ assignmentItemId: 'i1', heartsLeft: 3, correct: false }] } }
    : { assignment: { id: 'a1', title: '第 1 課', status: 'published', items } };
  return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, ...body }) });
};
const views = [['website', 1280, 800, ''], ['phone', 390, 844, ' BuiOApp/0.3.0']];
const pages = [
  ['maths-whole', '/quiz.html?tag=add_wi18_nc', '#question-text[data-exercise]', 'math'],
  ['maths-fraction', '/quiz.html?tag=frac_2_add', '#question-text[data-exercise]', 'math'],
  ['chinese', '/chinese/practice?assignmentId=a1', '.practice-stage:has(.char-display)', 'chinese'],
  ['english', '/english/practice?assignmentId=a1', '.spell-stage', 'english'],
];
/** How much of a piece is ink: everything clearly unlike its most common colour. */
async function ink(image, box) {
  const meta = await sharp(image).metadata(), left = Math.max(0, Math.floor(box.x)), top = Math.max(0, Math.floor(box.y));
  const width = Math.min(meta.width - left, Math.ceil(box.w)), height = Math.min(meta.height - top, Math.ceil(box.h));
  if (width < 2 || height < 2) return null;
  const { data } = await sharp(image).extract({ left, top, width, height }).resize(200, 100, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const counts = new Map();
  for (let i = 0; i < data.length; i += 3) { const key = (data[i] >> 4) * 256 + (data[i + 1] >> 4) * 16 + (data[i + 2] >> 4); counts.set(key, (counts.get(key) || 0) + 1); }
  const common = [...counts].sort((a, b) => b[1] - a[1])[0][0], paper = [(common >> 8) * 16 + 8, (common >> 4 & 15) * 16 + 8, (common & 15) * 16 + 8];
  let marks = 0;
  for (let i = 0; i < data.length; i += 3) if (Math.abs(data[i] - paper[0]) + Math.abs(data[i + 1] - paper[1]) + Math.abs(data[i + 2] - paper[2]) > 90) marks++;
  return { ink: marks / (data.length / 3), dark: paper.reduce((a, b) => a + b) < 240 };
}

let browser;
const faults = [];
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base + '/health')).ok) break; } catch {} await new Promise(done => setTimeout(done, 150)); }
  browser = await chromium.launch();
  for (const [view, width, height, app] of views) {
    const context = await browser.newContext({ baseURL: base, viewport: { width, height }, locale: 'zh-HK', reducedMotion: 'reduce',
      ...(app ? { isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148' + app } : {}) });
    assert.ok((await context.request.post('/api/auth/login', { data: { studentId: 'S001', password: 'fixture-only' } })).ok(), 'signed in');
    await context.route(/\/api\/(chinese|english)\//, answers);
    for (const [name, url, selector, subject] of pages) {
      const page = await context.newPage(), label = `${name} ${view}`;
      await page.goto(url);
      await page.waitForSelector(selector, { timeout: 15000 });
      await page.waitForTimeout(900);
      const shot = await page.evaluate(async ([selector, subject]) => {
        const root = document.querySelector(selector);
        const { snapshot } = await captureRescueScreen(root, subject);
        const box = root.getBoundingClientRect(), extra = subject === 'math' ? document.querySelector('.answer-input-wrapper')?.getBoundingClientRect().width || 0 : 0;
        const pad = subject === 'math' ? document.querySelector('#scratchpad')?.offsetWidth || 0 : 0;
        const shown = node => node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && !node.closest('.recbtn, .sr-only, details:not([open])');
        const pieces = [...new Set([...root.querySelectorAll('*'), root])].filter(node => shown(node) && ([...node.childNodes].some(child => child.nodeType === 3 && child.data.trim()) || node.matches('img')))
          .map(node => {
            let at = node.getBoundingClientRect();
            if (!node.matches('img')) { const range = document.createRange(); range.selectNodeContents(node); at = range.getBoundingClientRect(); }
            return { name: node.matches('img') ? 'picture' : node.textContent.trim().slice(0, 24), x: at.left, y: at.top, w: at.width, h: at.height };
          }).filter(piece => piece.w > 3 && piece.h > 3);
        return { snapshot, box: { x: box.left, y: box.top, w: box.width, h: box.height }, wide: Math.max(box.width, extra), pad, pieces };
      }, [selector, subject]);
      const picture = Buffer.from(shot.snapshot.split(',')[1], 'base64'), size = await sharp(picture).metadata();
      const real = await page.screenshot({ fullPage: true }), scroll = await page.evaluate(() => [scrollX, scrollY]);
      if (pictures) { await writeFile(path.join(pictures, `${name}-${view}.jpg`), picture); await writeFile(path.join(pictures, `${name}-${view}-page.png`), real); }
      assert.ok(shot.pieces.length, `${label}: the question has words`);
      const scale = size.width / shot.wide;
      for (const piece of shot.pieces) {
        const seen = await ink(real, { x: piece.x + scroll[0], y: piece.y + scroll[1], w: piece.w, h: piece.h });
        const sent = await ink(picture, { x: (piece.x - shot.box.x) * scale, y: (piece.y - shot.box.y) * scale, w: piece.w * scale, h: piece.h * scale });
        if (!seen || seen.ink < .01) continue;
        const words = `${label}: 「${piece.name}」 page ${(seen.ink * 100).toFixed(0)}% ink, picture ${sent ? (sent.ink * 100).toFixed(0) + '%' : 'outside'}`;
        const fault = !sent || sent.ink < seen.ink * .4 || sent.ink > seen.ink * 2.2 + .05 || sent.dark !== seen.dark;
        if (process.env.VERBOSE || fault) console.log(fault ? 'FAULT' : 'ok   ', words);
        if (fault) faults.push(words);
      }
      await page.close();
    }
    await context.close();
  }
  assert.deepEqual(faults, [], 'every word of the question can be read in the picture');
  console.log('AI救救我 pictures show the maths, chinese and english questions as on the page.');
} finally {
  await browser?.close();
  if (server.exitCode === null) { server.kill(); await new Promise(done => server.once('exit', done)); }
  await rm(temp, { recursive: true, force: true });
}
