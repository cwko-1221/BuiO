// 網上功課測試頁: a private copy of the platform with a make-believe teacher and
// two pupils, using the real Azure Speech key in .env and a Cloudflare account of its own
// (CLOUDFLARE_ACCOUNT_ID2, CLOUDFLARE_AI_TOKEN2), so that testing never uses up the
// allowance of the live site. Texts come from Gemma 4 only.
//   node scripts/start-online-homework-test.mjs   then open http://localhost:3200
// Each person has an address of their own, already signed in, so teacher and pupil
// can be open side by side. Work is kept in tmp/online-homework-test; add --fresh
// to begin again. The signed-in addresses open on this computer only, and no live
// data is touched.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { parseEnv } from 'node:util';
import bcrypt from 'bcrypt';
import fixture from '../tests/fixtures/school.cjs';

const root = path.resolve(import.meta.dirname, '..');
// --port=3300 opens a second copy with work of its own beside one already running.
const PORT = Number(process.argv.find(item => item.startsWith('--port='))?.slice(7)) || 3200, INNER = PORT + 9;
const dir = path.join(root, 'tmp', `online-homework-test${PORT === 3200 ? '' : `-${PORT}`}`);
const file = path.join(dir, 'db.json');
const people = [
  { id: 'T1', name: '陳老師', role: 'teacher', port: PORT + 1, note: '出題、派發、批改' },
  { id: 'S1', name: '小明', role: 'student', port: PORT + 2, note: '做功課、交功課' },
  { id: 'S2', name: '小美', role: 'student', port: PORT + 3, note: '第二位學生' },
];
if (process.argv.includes('--fresh')) fs.rmSync(file, { force: true });
fs.mkdirSync(dir, { recursive: true });
const password = randomBytes(12).toString('hex');
const passwordhash = bcrypt.hashSync(password, 4);
const data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { users: [] };
const school = fixture.make({ passwordhash });
data.users = people.map(({ id, name, role }, i) => ({ ...data.users.find(user => user.studentid === id), studentid: id, name, role, classname: 'P3', classno: i, chinesegroup: 'A組', englishgroup: 'A組', mathgroup: 'A組', language: 'zh-HK', passwordhash }));
// Invented pupils with results, practice and missing homework, for the AI assistant to look up.
data.users.push(...school.users.filter(user => user.role === 'student'));
for (const key of Object.keys(school)) if (Array.isArray(school[key]) && key !== 'users' && !data[key]?.length) data[key] = school[key];
const [{ academicYear }] = school.studentAcademicYears;
// Kept work moves along when the make-believe school starts a new year.
for (const row of data.onlineHomeworks || []) row.academicYear = academicYear;
data.studentAcademicYears.push(...school.studentAcademicYears.filter(row => !data.studentAcademicYears.some(old => old.studentId === row.studentId && old.academicYear === row.academicYear)));
for (const { studentid, name, classname, classno } of data.users.slice(1, 3)) if (!data.studentAcademicYears.some(row => row.studentId === studentid && row.academicYear === academicYear)) data.studentAcademicYears.push({ academicYear, studentId: studentid, name, className: classname, classNo: 20 + classno, chineseGroup: 'A組', englishGroup: 'A組', mathGroup: 'A組' });
data.platformSettings = { ...data.platformSettings, ...school.platformSettings };
fs.writeFileSync(file, JSON.stringify(data));

const keys = { ...parseEnv(fs.existsSync(path.join(root, '.env')) ? fs.readFileSync(path.join(root, '.env'), 'utf8') : ''), ...process.env };
const noExtraAccounts = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [[`CLOUDFLARE_ACCOUNT_ID${i + 2}`, ''], [`CLOUDFLARE_AI_TOKEN${i + 2}`, ''], [`CLOUDFLARE_ACCOUNT_NAME${i + 2}`, ''], [`OPENROUTER_API_KEY${i + 2}`, ''], [`OPENROUTER_ACCOUNT_NAME${i + 2}`, ''], [`GEMINI_API_KEY${i + 2}`, ''], [`GEMINI_ACCOUNT_NAME${i + 2}`, '']]).flat().concat([['CLOUDFLARE_ACCOUNT_NAME', ''], ['OPENROUTER_ACCOUNT_NAME', ''], ['GEMINI_ACCOUNT_NAME', '']]));
const account = { ...noExtraAccounts, CLOUDFLARE_ACCOUNT_ID: keys.CLOUDFLARE_ACCOUNT_ID2 || '', CLOUDFLARE_AI_TOKEN: keys.CLOUDFLARE_AI_TOKEN2 || '' };
if (!account.CLOUDFLARE_ACCOUNT_ID || !account.CLOUDFLARE_AI_TOKEN) console.warn('[test page] No second Cloudflare account in .env, so the AI is off here');
const server = spawn(process.execPath, ['server.js'], { cwd: root, stdio: 'inherit', env: { ...process.env, PORT: String(INNER), BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', NODE_ENV: 'test',
  SESSION_SECRET: randomBytes(24).toString('hex'), ADMIN_PASSWORD: '246810', GOOGLE_CREDENTIALS_JSON: '', ...account, CLOUDFLARE_AI_TEXT_MODEL: '@cf/google/gemma-4-26b-a4b-it' } });
const stop = () => { server.kill(); process.exit(); };
process.on('exit', () => server.kill());
process.on('SIGINT', stop); process.on('SIGTERM', stop);
server.on('exit', code => process.exit(code ?? 1));

const inner = `http://127.0.0.1:${INNER}`;
async function signIn(person) {
  const reply = await fetch(`${inner}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentId: person.id, password }) });
  if (!reply.ok) throw new Error(`${person.id} could not sign in: ${reply.status}`);
  person.cookie = reply.headers.getSetCookie().map(line => line.split(';')[0]).join('; ');
}
for (let i = 0; ; i++) {
  try { if ((await fetch(`${inner}/health/live`)).ok) break; } catch { /* starting */ }
  if (i > 300) throw new Error('The test site did not start');
  await new Promise(resolve => setTimeout(resolve, 100));
}
for (const person of people) {
  await signIn(person);
  http.createServer((req, res) => {
    const headers = { ...req.headers, host: `127.0.0.1:${INNER}`, cookie: person.cookie };
    delete headers.origin;
    const out = http.request({ host: '127.0.0.1', port: INNER, path: req.url, method: req.method, headers }, back => {
      const { 'set-cookie': fresh, ...rest } = back.headers;
      // The Admin page's unlocked state travels in the cookie.
      if (fresh && back.statusCode < 400 && !req.url.includes('/auth/logout')) person.cookie = [...new Map([...person.cookie.split('; '), ...fresh.map(line => line.split(';')[0])].map(pair => [pair.split('=')[0], pair])).values()].join('; ');
      if (back.statusCode === 401 || req.url.includes('/auth/logout')) signIn(person).catch(() => {});
      res.writeHead(back.statusCode, rest);
      back.pipe(res);
    });
    out.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
    res.on('close', () => out.destroy());
    req.pipe(out);
  }).listen(person.port, '127.0.0.1');
}

const page = `<!doctype html><html lang="zh-HK"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>網上功課測試頁</title>
<style>body{margin:0;background:#f4f7f5;color:#1f2d27;font:17px/1.7 "Noto Sans HK","Microsoft JhengHei",sans-serif}main{max-width:820px;margin:auto;padding:40px 20px}h1{margin:0 0 4px;font-size:30px}p{margin:0 0 20px}.people{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin:24px 0}.people a{display:block;padding:20px;border:2px solid #cfdcd5;border-radius:12px;background:#fff;color:inherit;text-decoration:none}.people a:hover,.people a:focus-visible{border-color:#1f7a55}.people b{display:block;font-size:21px;color:#1f7a55}ol{padding-left:24px}li{margin:6px 0}</style>
<main><h1>網上功課測試頁</h1><p>使用真正的 Gemma 4。帳戶和班別都是假的，不會影響正式平台。</p>
<div class="people">${people.map(person => `<a target="_blank" href="http://localhost:${person.port}/online-homework"><b>${person.role === 'teacher' ? '老師' : '學生'}：${person.name}</b>${person.note}</a>`).join('')}<a target="_blank" href="http://localhost:${PORT + 1}/ai-chat"><b>老師：AI 聊天助手</b>查成績、欠交功課，或寫教案</a><a target="_blank" href="http://localhost:${PORT + 1}/"><b>Admin：學生使用 AI 的規範</b>按 Admin，輸入密碼 246810，再按「設定和試用」</a></div>
<h2>怎樣試</h2><ol><li>開「老師」，新增功課，輸入主題，讓 AI 寫課文。</li><li>選擇題型和數量，讓 AI 出題，然後檢查題目和答案。</li><li>在題目下面的「朗讀錄音」選聲音，按「製作朗讀錄音」，然後逐段聽。讀錯的字按「改正讀錯的字」。</li><li>試新題型：在「自己加入題目」按「點圖題」「圖片標籤」「多選題」或「聆聽題」；選擇題每個選項旁邊也可以加圖片。</li><li>想整篇課文只聽不看，在課文上面選「聆聽（只聽錄音，看不到文字）」。</li><li>派發給 P3 班。</li><li>開「小明」，試按「朗讀課文」和「朗讀題目」；短答題可按「錄音作答」。然後交功課。</li><li>回到「老師」，查看成績、播放學生錄音和批改短答題。</li></ol><h2>試 AI 聊天助手</h2><p>這裏有虛構的 P3 和 P5 學生，例如黃詠詩、張樂天、林志偉，以及兩位同名的陳大文。可以問：</p><ol><li>黃詠詩的數學成績怎樣？</li><li>P3 全班數學最弱是哪些課題？</li><li>這個月 P3 有誰欠交功課？</li><li>比較陳大文和黃詠詩的考績，再寫一段評語。</li></ol></main></html>`;
http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(page); }).listen(PORT, '127.0.0.1', () => console.log(`[test page] http://localhost:${PORT}`));
