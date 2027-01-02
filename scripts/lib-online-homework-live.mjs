// Starts the platform for the browser tests of 網上功課: a data file of its own, one
// teacher and two pupils, and local stand-ins for Cloudflare and Azure.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcrypt';
import sharp from 'sharp';
import { chromium, webkit } from 'playwright';
import fixture from '../tests/fixtures/school.cjs';
import homeworkReview from '../tests/fixtures/homework-review.cjs';


export const safari = process.argv.includes('--safari');
export async function start(name, { extraEnv = {} } = {}) {
  const root = path.resolve(import.meta.dirname, '..');
  const shots = path.join(root, 'tmp', `${name}${safari ? '-safari' : ''}`);
  fs.mkdirSync(shots, { recursive: true });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-online-homework-live-'));
  const file = path.join(dir, 'db.json');
  const passwordhash = bcrypt.hashSync('fixture-password', 4);
  fs.writeFileSync(file, JSON.stringify(name.startsWith('ai-') ? fixture.make({ passwordhash }) : { users: [['T1', '陳老師'], ['S1', '小明'], ['S2', '小美']].map(([studentid, name], i) => ({ studentid, name, role: i ? 'student' : 'teacher', classname: 'P3', classno: i, chinesegroup: 'A組', englishgroup: 'A組', mathgroup: 'A組', language: 'zh-HK', passwordhash })) }));

  const PASSAGE = '星期天，爺爺帶我去郊遊。\n爺爺從背包裏拿出兩個膠袋，一個放垃圾，一個放可以回收的東西。\n回家前，我們把膠樽放進回收箱。';
  const jpeg = (await sharp({ create: { width: 512, height: 512, channels: 3, background: '#8fc3a5' } }).jpeg().toBuffer()).toString('base64');
  // Four panels with white lines between them, as the picture maker draws matching pictures.
  const sheet = (await sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#ffffff' } }).composite(await Promise.all(['#c0392b', '#2980b9', '#27ae60', '#f39c12'].map(async (background, i) => ({ input: await sharp({ create: { width: 470, height: 470, channels: 3, background } }).png().toBuffer(), left: i % 2 ? 524 : 30, top: i > 1 ? 524 : 30 })))).jpeg().toBuffer()).toString('base64');
  const asked = [], writing = { pace: 30 };
  // The chat page's answers, written out a few characters at a time.
  // `look`: the look-ups it asks for first, one list for each round.
  const chat = { text: '好的。', pace: 15, broken: false, brokenByAccount: null, look: [], usedByAccount: null, accounts: [], models: [] };
  async function chatting(res, _messages, account) {
    const isBroken = chat.brokenByAccount ? Boolean(chat.brokenByAccount[account]) : Boolean(chat.broken);
    if (isBroken) { res.writeHead(429, { 'Content-Type': 'application/json' }); res.end('{"success":false,"errors":[{"code":3036}]}'); return; }
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    const look = chat.look.shift();
    if (look) { await new Promise(resolve => setTimeout(resolve, 700)); res.end(`data: ${JSON.stringify({ choices: [{ delta: { tool_calls: look.map(([name, args], index) => ({ index, id: `c${index}`, function: { name, arguments: JSON.stringify(args) } })) }, finish_reason: 'tool_calls' }] })}\n\ndata: [DONE]\n\n`); return; }
    for (const part of chat.text.match(/[\s\S]{1,6}/g)) { if (res.destroyed) return; res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: part } }] })}\n\n`); await new Promise(resolve => setTimeout(resolve, chat.pace)); }
    res.end('data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
  }
  const cloud = http.createServer((req, res) => {
    let body = '';
    req.on('data', part => { body += part; });
    req.on('end', () => {
      // Matching pictures are asked for with a form, which may hold a sample picture.
      if (/multipart/.test(req.headers['content-type'] || '')) { asked.push(body); setTimeout(() => { res.writeHead(200, { 'Content-Type': 'application/json', 'cf-ai-neurons': '104.20' }); res.end(JSON.stringify({ success: true, result: { image: sheet } })); }, 300); return; }
      // The day's usage: refused, as it is for a key without that permission.
      if (req.url === '/graphql') {
        const acct = JSON.parse(body).variables?.account;
        const figure = chat.usedByAccount ? chat.usedByAccount[acct] : chat.used;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(figure === undefined ? { data: null, errors: [{ message: 'not authorized for that account' }] } : { data: { viewer: { accounts: [{ aiInferenceAdaptiveGroups: [{ sum: { totalNeurons: figure } }] }] } } }));
        return;
      }
      const account = /^\/accounts\/([^/]+)\//.exec(req.url)?.[1] || '';
      chat.accounts.push(account);
      chat.models.push(req.url.split('/').pop());
      const { messages, prompt, stream } = JSON.parse(body);
      asked.push(body);
      if (stream && !/JSON/.test(messages[0].content)) { void chatting(res, messages, account); return; }
      const answer = prompt ? null : /Review primary school illustrations/.test(messages[0].content)
        ? { checks: messages[1].content.filter(part => /^Candidate /.test(part.text)).map(() => ({visible:'fixture',ok:true})) }
        : /正在試做功課/.test(messages[0].content) ? { checks: homeworkReview.solve(messages[1].content) } : /想 8 個干擾詞/.test(messages[1].content) ? { distractors: ['雨傘', '水壺', '書本', '帽子'] }
        // The whole homework at once: every question can be drawn but those asking why.
        : /pictures for the homework/.test(messages[0].content) ? { character: 'a small orange squirrel with a red scarf', place: 'a forest', look: '小松鼠皮皮，戴紅色圍巾，在樹林裏', cover: 'the squirrel waters a big tree', questions: [...messages[1].content.matchAll(/^Question (\d+): (.*)\n(?:Pupils hear.*\n)?Choices: (.*)$/gm)].map(([, n, asks, choices]) => ({ n: Number(n), fits: !/為甚麼/.test(asks), who: true, scenes: choices.split(' / ').map((_, i) => ({ zh: '畫面', en: `the squirrel does thing ${i}` })) })) }
        : /plan matching pictures/.test(messages[0].content) ? { fits: !/為甚麼/.test(messages[1].content), who: true, known: /already settled/.test(messages[1].content), look: '小松鼠皮皮，戴紅色圍巾，在樹林裏', character: 'a small orange squirrel with a red scarf', place: 'a forest', scenes: ['用水壺為大樹澆水', '站在樹枝上唱歌', '在草叢後找小兔子', '把橡果放進籃子'].map(zh => ({ zh, en: 'the squirrel is busy' })) } : /逐字抄錄員/.test(messages[0].content) ? { rows: ['昨天我很高與，因為', '爸爸送我一本新書。'] } : /協助香港小學老師批改/.test(messages[0].content) ? { mistakes: [{ wrong: '高與', right: '高興' }, { wrong: '沒有的字', right: '有' }], reason: '內容切題，但偏短。', level: 3, comment: '你寫出了收到新書的快樂。可以多寫一句書的內容。' } : /負責校對/.test(messages[0].content) ? { checks: homeworkReview.approved(messages[1].content) } : /"prompt":"\.\.\."/.test(messages[1].content) ? { prompt: 'a grandfather and a child in a park' } : /輸出格式：\{"title"/.test(messages[1].content) ? { title: '減少廢物', text: PASSAGE } : { questions: [
        { type: 'choice', prompt: '爺爺拿出了甚麼？', options: ['兩個膠袋', '一把雨傘', '三本書', '一個水壺'], answer: '兩個膠袋', hint: '看看第二段。', explain: '第二段說爺爺拿出兩個膠袋。', evidence: '爺爺從背包裏拿出兩個膠袋' },
        { type: 'fill', prompt: '按課文填充', text: '爺爺從[背包]裏拿出兩個[膠袋]。', hint: '看看第二段。', evidence: '爺爺從背包裏拿出兩個膠袋' },
        { type: 'sort', prompt: '把物件分類', groups: [{ name: '可以回收', items: ['膠樽', '報紙'] }, { name: '不可回收', items: ['果皮', '紙巾'] }, { name: '可以重用', items: ['布袋', '飯盒'] }], evidence: '一個放可以回收的東西' },
        { type: 'order', layout: 'steps', prompt: '按先後排列', items: ['去郊遊', '拿出膠袋', '把膠樽放進回收箱'], quotes: ['爺爺帶我去郊遊', '拿出兩個膠袋', '把膠樽放進回收箱'] }] };
      if (stream) {
        void (async () => {
          res.writeHead(200, { 'Content-Type': 'text/event-stream' });
          const parts = JSON.stringify(answer).match(/[\s\S]{1,40}/g);
          for (const content of parts) { res.write(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`); await new Promise(resolve => setTimeout(resolve, writing.pace)); }
          res.end('data: [DONE]\n\n');
        })();
        return;
      }
      setTimeout(() => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ success: true, result: answer ? { choices: [{ message: { content: JSON.stringify(answer) } }] } : { image: jpeg } })); }, 300);
    });
  });
  await new Promise(resolve => cloud.listen(0, '127.0.0.1', resolve));
  const port = 4300 + Math.floor(Math.random() * 300);
  // Safari's engine on Windows asks for sounds without the sign-in that a real iPad
  // sends, so this passes the pupil's on. It can also refuse every sound.
  let signedIn = '';
  const sounds = { off: false };
  const front = http.createServer((req, res) => {
    const { cookie } = req.headers, sound = req.url.includes('/media/');
    if (cookie && req.url.includes('/online-homework/mine')) signedIn = cookie;
    const out = http.request({ host: '127.0.0.1', port, path: req.url, method: req.method, headers: { ...req.headers, ...(sound && !cookie && signedIn ? { cookie: signedIn } : {}) } }, back => {
      if (sounds.off && sound && /^audio/.test(back.headers['content-type'])) { back.resume(); res.writeHead(503).end(); return; }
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
  const noExtraAccounts = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [[`CLOUDFLARE_ACCOUNT_ID${i + 2}`, ''], [`CLOUDFLARE_AI_TOKEN${i + 2}`, ''], [`CLOUDFLARE_ACCOUNT_NAME${i + 2}`, ''], [`OPENROUTER_API_KEY${i + 2}`, ''], [`OPENROUTER_ACCOUNT_NAME${i + 2}`, ''], [`GEMINI_API_KEY${i + 2}`, ''], [`GEMINI_ACCOUNT_NAME${i + 2}`, '']]).flat().concat([['CLOUDFLARE_ACCOUNT_NAME', ''], ['OPENROUTER_ACCOUNT_NAME', ''], ['GEMINI_ACCOUNT_NAME', '']]));
  const server = spawn(process.execPath, ['--require', './tests/fixtures/azure-voice-stand-in.cjs', 'server.js'], { cwd: root, env: { ...process.env, BUIO_SPEECH_LOG: speechLog, PORT: String(port), BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', NODE_ENV: 'test', SESSION_SECRET: 'online-homework-live', ADMIN_PASSWORD: '246810', GOOGLE_CREDENTIALS_JSON: '',
    ...noExtraAccounts, GEMINI_API_KEY: '', OPENROUTER_API_KEY: '', CLOUDFLARE_ACCOUNT_ID: 'stand-in', CLOUDFLARE_AI_TOKEN: 'stand-in', CLOUDFLARE_AI_BASE_URL: `http://127.0.0.1:${cloud.address().port}`, ...extraEnv } });
  for (const stream of [server.stdout, server.stderr]) stream.on('data', part => log.push(String(part)));
  const errors = [];
  let browser;
  async function finish(error) {
    if (error) {
      console.error(log.join('').slice(-1500), errors);
      for (const context of browser?.contexts() || []) for (const [i, page] of context.pages().entries()) await page.screenshot({ path: path.join(shots, `failed-${browser.contexts().indexOf(context)}-${i}.png`) }).catch(() => {});
    }
    await browser?.close();
    server.kill();
    front.close();
    cloud.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  try {
    for (let i = 0; i < 150; i++) { try { if ((await fetch(`${base}/health/live`)).ok) break; } catch { /* starting */ } await new Promise(resolve => setTimeout(resolve, 100)); }
    browser = await (safari ? webkit.launch() : chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] }));
  } catch (error) { await finish(error); throw error; }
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
  const free = () => fs.readFileSync(path.join(dir, 'openrouter.log'), 'utf8').trim().split('\n').map(line => JSON.parse(line));
  return { base, chat, writing, asked, free, sounds, spoken, errors, open, shot, wide, finish, shots: path.relative(root, shots), folder: shots };
}
