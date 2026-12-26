// 網上功課測試頁: a private copy of the platform with a make-believe teacher and
// two pupils, using the real Cloudflare AI and Azure Speech keys in .env, and Gemma 4 only.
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
import bcrypt from 'bcrypt';

const root = path.resolve(import.meta.dirname, '..');
const dir = path.join(root, 'tmp', 'online-homework-test');
const file = path.join(dir, 'db.json');
const PORT = 3200, INNER = 3209;
const people = [
  { id: 'T1', name: '陳老師', role: 'teacher', port: 3201, note: '出題、派發、批改' },
  { id: 'S1', name: '小明', role: 'student', port: 3202, note: '做功課、交功課' },
  { id: 'S2', name: '小美', role: 'student', port: 3203, note: '第二位學生' },
];
if (process.argv.includes('--fresh')) fs.rmSync(file, { force: true });
fs.mkdirSync(dir, { recursive: true });
const password = randomBytes(12).toString('hex');
const passwordhash = bcrypt.hashSync(password, 4);
const data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { users: [] };
data.users = people.map(({ id, name, role }, i) => ({ ...data.users.find(user => user.studentid === id), studentid: id, name, role, classname: 'P3', classno: i, chinesegroup: 'A組', englishgroup: 'A組', mathgroup: 'A組', language: 'zh-HK', passwordhash }));
fs.writeFileSync(file, JSON.stringify(data));

const server = spawn(process.execPath, ['server.js'], { cwd: root, stdio: 'inherit', env: { ...process.env, PORT: String(INNER), BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', NODE_ENV: 'test',
  SESSION_SECRET: randomBytes(24).toString('hex'), GOOGLE_CREDENTIALS_JSON: '', CLOUDFLARE_AI_TEXT_MODEL: '@cf/google/gemma-4-26b-a4b-it' } });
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
      const { 'set-cookie': _, ...rest } = back.headers;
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
<div class="people">${people.map(person => `<a target="_blank" href="http://localhost:${person.port}/online-homework"><b>${person.role === 'teacher' ? '老師' : '學生'}：${person.name}</b>${person.note}</a>`).join('')}<a target="_blank" href="http://localhost:3201/ai-chat"><b>老師：AI 聊天助手</b>直接問 AI</a></div>
<h2>怎樣試</h2><ol><li>開「老師」，新增功課，輸入主題，讓 AI 寫課文。</li><li>選擇題型和數量，讓 AI 出題，然後檢查題目和答案。</li><li>在題目下面的「朗讀錄音」選聲音，按「製作朗讀錄音」，然後逐段聽。讀錯的字按「改正讀錯的字」。</li><li>試新題型：在「自己加入題目」按「點圖題」「圖片標籤」「多選題」或「聆聽題」；選擇題每個選項旁邊也可以加圖片。</li><li>想整篇課文只聽不看，在課文上面選「聆聽（只聽錄音，看不到文字）」。</li><li>派發給 P3 班。</li><li>開「小明」，試按「朗讀課文」和「朗讀題目」；短答題可按「錄音作答」。然後交功課。</li><li>回到「老師」，查看成績、播放學生錄音和批改短答題。</li></ol></main></html>`;
http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(page); }).listen(PORT, '127.0.0.1', () => console.log(`[test page] http://localhost:${PORT}`));
