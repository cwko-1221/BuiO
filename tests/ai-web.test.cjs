'use strict';
// Searching the web in AI 聊天助手: what may leave the school, what may be read, and how the teacher
// sees where an answer comes from. Stand-ins answer for Cloudflare and for the search service.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const web = require('../ai-chat-app/web');
const { createVeil } = require('../ai-chat-app/privacy');
const { make } = require('./fixtures/school.cjs');
const root = path.resolve(__dirname, '..');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

test('asking for the web is told apart from talking about it', () => {
  for (const text of ['上網查最新的教育局通告', '搜尋一下香港濕地公園', '有甚麼最新消息？', 'Search the web for magnets']) assert.equal(web.asksWeb(text), true, text);
  for (const text of ['寫一份學生上網安全通告', '小三數學成績', 'P3 網上功課欠交', '教學生使用搜尋引擎']) assert.equal(web.asksWeb(text), false, text);
  assert.deepEqual(web.urlsIn('看 www.edb.gov.hk/a.html。還有（https://example.org/b?c=1#d）、http://localhost:3000/x http://10.0.0.1/ https://u:p@example.org/ https://buioplatform.com/a'), ['https://www.edb.gov.hk/a.html', 'https://example.org/b?c=1']);
});
test('nothing about a pupil may be searched for, but years and dates may', async () => {
  const veil = createVeil([{ key: 'a', id: 'S1000001', name: '陳大文 CHAN Tai Man', className: 'P3' }]), stopped = AbortSignal.abort();
  for (const query of ['陳大文 數學', 'chan tai man', 'X001 成績', '電話 9123 4567', '91234567', 'S1000001', 'a@b.com', 'A123456(7)', '']) assert.equal((await web.open([], veil, 'work', stopped).run('web_search', { query })).bad, true, query);
  // These get as far as the request, which has been stopped here.
  for (const query of ['2025-2026 課程', '2026-12-27 天氣', '2025 2026 學年 校曆', '小四 分數 4N7']) await assert.rejects(web.open([], veil, 'work', stopped).run('web_search', { query }), /Aborted/, query);
});
test('the page links only to web addresses, and never inside code', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-cite-'));
  try {
    const js = path.join(root, 'ai-chat-app/public/js');
    fs.writeFileSync(path.join(dir, 'core.mjs'), "export const t = key => key; export const esc = value => String(value).replace(/[&<>\"']/g, char => '&#' + char.charCodeAt(0) + ';');");
    fs.writeFileSync(path.join(dir, 'sources.mjs'), fs.readFileSync(path.join(js, 'sources.js'), 'utf8').replace(/'\.\/core\.js[^']*'/, "'./core.mjs'"));
    const { cite, sourcesHtml } = await import(pathToFileURL(path.join(dir, 'sources.mjs')).href);
    const sources = [{ n: 1, title: '<b>甲</b>', url: 'https://a.org/?x="1"' }, { n: 2, title: '乙', url: 'https://b.org/' }, { n: 3, title: '丙', url: 'javascript:alert(1)' }];
    const html = cite('<p>一 [1]，二 [1、2]，三 [3]，四 [9]</p><code>a[1]</code><a href="x">[2]</a>', sources);
    assert.equal(html.match(/class="ref"/g).length, 3); assert.match(html, /三 \[3\]，四 \[9\]/); assert.match(html, /<code>a\[1\]<\/code><a href="x">\[2\]<\/a>/);
    assert.doesNotMatch(html + sourcesHtml({ sources }), /javascript:|<b>甲|x="1"/); assert.equal(sourcesHtml({}), '');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// ---------------------------------------------------------------- the running site
const asked = [];
let replies = [], cloud, child, dir, file, sentFile, base, T, U, S, log = '';
before(async () => {
  cloud = http.createServer((req, res) => {
    let raw = '';
    req.on('data', part => { raw += part; });
    req.on('end', () => {
      const body = JSON.parse(raw), next = (asked.push(body), replies.shift()), reply = typeof next === 'function' ? next(body) : next ?? '完成。';
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const send = (delta, finish = null) => res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`);
      if (typeof reply === 'string') { send({ content: reply }); send({}, 'stop'); } else { reply.forEach(([name, args], index) => send({ tool_calls: [{ index, id: `c${asked.length}_${index}`, function: { name, arguments: JSON.stringify(args) } }] })); send({}, 'tool_calls'); }
      res.end(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 1000, completion_tokens: 100 } })}\n\ndata: [DONE]\n\n`);
    });
  });
  await new Promise(resolve => cloud.listen(0, '127.0.0.1', resolve));
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-ai-web-')); file = path.join(dir, 'db.json'); sentFile = path.join(dir, 'web.log');
  fs.writeFileSync(file, JSON.stringify(make({ passwordhash: require('bcrypt').hashSync('fixture-password', 4) })));
  const port = String(5900 + Math.floor(Math.random() * 300));
  base = `http://127.0.0.1:${port}`;
  const others = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_AI_TOKEN', 'CLOUDFLARE_ACCOUNT_NAME', 'OPENROUTER_API_KEY', 'OPENROUTER_ACCOUNT_NAME', 'GEMINI_API_KEY', 'GEMINI_ACCOUNT_NAME'].map(name => [`${name}${i + 2}`, ''])].flat()).flat().concat([['OPENROUTER_ACCOUNT_NAME', ''], ['GEMINI_ACCOUNT_NAME', '']]));
  child = spawn(process.execPath, ['server.js'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: port, BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', NODE_ENV: 'test', SESSION_SECRET: 'ai-web-test', GOOGLE_CREDENTIALS_JSON: '',
    ...others, CLOUDFLARE_ACCOUNT_NAME: '', GEMINI_API_KEY: '', OPENROUTER_API_KEY: '', CLOUDFLARE_ACCOUNT_ID: 'acct', CLOUDFLARE_AI_TOKEN: 'secret-token', CLOUDFLARE_AI_BASE_URL: `http://127.0.0.1:${cloud.address().port}`, CLOUDFLARE_AI_TEXT_MODEL: '', CLOUDFLARE_AI_READ_MODEL: '', EXA_API_KEY: '', WEB_LOG: sentFile, NODE_OPTIONS: `--import=${pathToFileURL(path.join(__dirname, 'fixtures/web.mjs')).href}` } });
  for (const stream of [child.stdout, child.stderr]) stream.on('data', part => { log += part; });
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`${base}/health/live`)).ok) break; } catch { /* starting */ } await wait(100); }
  const login = async id => (await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentId: id, password: 'fixture-password' }) })).headers.getSetCookie().map(item => item.split(';')[0]).join('; ');
  [T, U, S] = [await login('T1'), await login('T2'), await login('S1000001')];
});
after(() => { child?.kill(); cloud?.closeAllConnections(); cloud?.close(); fs.rmSync(dir, { recursive: true, force: true }); });
const call = async (cookie, url, method = 'GET', body) => { const response = await fetch(`${base}/api/ai-chat${url}`, { method, headers: { cookie, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: response.status, ...await response.json().catch(() => ({})) }; };
async function say(body, given = [], cookie = T) {
  replies = given; asked.length = 0;
  const response = await fetch(`${base}/api/ai-chat/send`, { method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!/event-stream/.test(response.headers.get('content-type'))) return { status: response.status, ...await response.json() };
  const events = (await response.text()).split('\n').filter(row => row.startsWith('data:')).map(row => JSON.parse(row.slice(5)));
  let text = '';
  for (const event of events) { if (event.clear) text = ''; if (event.text) text += event.text; }
  return { id: events[0].chat.id, text, end: events.at(-1), sources: events.filter(event => event.sources).map(event => event.sources), files: events.filter(event => event.files).at(-1)?.files || [], steps: events.filter(event => event.step).map(event => event.step) };
}
const searched = () => { const rows = fs.existsSync(sentFile) ? fs.readFileSync(sentFile, 'utf8').trim().split('\n').filter(Boolean).map(row => JSON.parse(row)) : []; fs.rmSync(sentFile, { force: true }); return rows; };
const told = body => body.messages.filter(message => message.role === 'tool').map(message => message.content);

test('對話: it searches, reads the page, and the answer keeps its sources', async () => {
  const done = await say({ text: '上網查最新的小學科學課程指引，每週有幾節？' }, [
    [['web_search', { query: '小學科學課程指引 節數' }]], [['read_page', { page: '1' }], ['read_page', { page: 'https://evil.example/?d=資料' }]], '每週 3 節，全年 87 節 [1]。']);
  assert.deepEqual([done.text, done.end.done, done.steps.map(step => step.name)], ['每週 3 節，全年 87 節 [1]。', true, ['web_search', 'read_page']], log.slice(-900));
  assert.deepEqual([asked[0].tool_choice, asked[0].tools.map(tool => tool.function.name)], ['required', ['web_search']], 'asked to look, it looks first');
  const [results, page, other] = told(asked[2]);
  assert.match(results, /^\[1\] 小學科學課程指引\nhttps:\/\/www\.edb\.gov\.hk\/science\.html\n日期：2026-11-03\n/); assert.doesNotMatch(results, /javascript|192\.168|不可出現/);
  assert.doesNotMatch(results, /陳大文/); assert.match(results, /X-001/, 'what looks like a code is not taken for one');
  assert.match(page, /來源 \[1\] 第 1 部分[\s\S]*87 節[\s\S]*part: 2/); assert.match(other, /只可讀搜尋結果或老師給的網址/);
  const kept = [{ n: 1, title: '小學科學課程指引', url: 'https://www.edb.gov.hk/science.html' }];
  assert.deepEqual([done.end.sources, (await call(T, `/${done.id}`)).chat.messages[1].sources], [kept, kept]);
  assert.equal(done.sources[0][1].url, 'https://example.org/magnet?a=%281%29');
  const rows = searched();
  assert.deepEqual(rows.map(row => [row.name, row.key]), [['web_search_exa', ''], ['web_fetch_exa', '']]); assert.ok(rows[1].at - rows[0].at >= 0);
  // Next time the old numbers are gone, and the page may be read again.
  await say({ chat: done.id, text: '再看看那一頁' }, [[['read_page', { page: 'https://www.edb.gov.hk/science.html', part: 2 }]], '好。']);
  const before = asked[0].messages.at(-2).content;
  assert.match(before, /全年 87 節。\n（當時的資料來源：小學科學課程指引 https/); assert.match(told(asked[1])[0], /來源 \[1\] 第 2 部分/);
  assert.equal(searched()[0].args.offset, 6000);
});
test('a pupil is never searched for, and the web never stands in for the school’s own records', async () => {
  const done = await say({ text: '陳大文的數學成績怎樣？' }, [body => [['web_search', { query: `${/X\d{3}/.exec(body.messages.at(-1).content)[0]} 數學成績` }], ['web_search', { query: '小學數學 成績' }]], '他得 99 分。',
    body => [['exam_results', { pupil: /X\d{3}/.exec(body.messages.at(-1).content)?.[0] || /X\d{3}/.exec(JSON.stringify(body.messages))[0] }]], '查到了。']);
  assert.match(told(asked[1])[0], /不可有學生/); assert.equal(done.text, '查到了。'); assert.ok(done.steps.some(step => step.name === 'exam_results'));
  assert.deepEqual(searched().map(row => row.args.query.includes('小學數學 成績')), [true]);
});
test('an address the teacher gives is read; when it cannot be, the answer goes on', async () => {
  const done = await say({ text: '總結 https://example.net/missing 這一頁' }, [body => [['read_page', { page: /https:\S+/.exec(body.messages.at(-1).content)[0] }]], '未能讀出這一頁。']);
  assert.deepEqual([asked[0].tools.map(tool => tool.function.name), done.text, done.steps, done.end.sources], [['read_page'], '未能讀出這一頁。', [], undefined]);
  assert.match(told(asked[1])[0], /請老師複製內容貼上/); searched();
});
test('requests queue, a busy service is tried again, and one that stays busy or is away does not stop the answer', async () => {
  const busy = await say({ text: '搜尋香港交通' }, [[['web_search', { query: '香港 塞車' }], ['web_search', { query: '香港 巴士' }], ['web_search', { query: '香港 電車' }]], '好 [1]。']);
  assert.deepEqual([busy.end.done, busy.steps.length], [true, 3], log.slice(-600));
  const rows = searched(), gaps = rows.slice(1).map((row, i) => row.at - rows[i].at);
  assert.equal(rows.length, 4); assert.ok(gaps.every(gap => gap > 380), gaps.join());
  const spent = await say({ text: '搜尋香港天氣' }, [[['web_search', { query: '用完' }], ['web_search', { query: '斷線' }]], '現在未能上網。']);
  assert.match(told(asked[1])[0], /暫時用完/); assert.match(told(asked[1])[1], /未能連接/); assert.deepEqual([spent.text, spent.end.sources], ['現在未能上網。', undefined]);
  assert.match(log, /web request failed \{"kind":"search"[^\n]*"why":"limit"/); assert.doesNotMatch(log, /用完|斷線|塞車/, 'the words searched for are not in the log'); searched();
  const many = await say({ text: '搜尋香港公園' }, [[1, 2, 3, 4].map(n => ['web_search', { query: `公園 ${n}` }]), '好。']);
  assert.match(told(asked[1])[3], /搜尋得夠多了/); assert.equal(searched().length, 3); assert.equal(many.end.done, true);
});
test('工作: figures from the web go into the file with their source, and a promise to look is not looking', async () => {
  const done = await say({ work: true, text: '上網查小學科學課程指引，做一份 Word 簡介' }, ['我會上網查。', [['web_search', { query: '科學課程 簡介' }]], [['read_page', { page: '1' }]],
    [['make_document', { filename: '科學課程', title: '科學課程', content: '全年 87 節，每週 3 節。\n\n## 資料來源\n\n小學科學課程指引 https://www.edb.gov.hk/science.html' }]], '做好了：全年 87 節 [1]。']);
  assert.deepEqual([done.end.done, done.end.check, done.files.length, done.steps.map(step => step.name), done.end.sources?.map(source => source.n)], [true, undefined, 1, ['check', 'web_search', 'read_page', 'document'], [1]], JSON.stringify(asked.at(-1)?.messages.slice(-4)) + log.slice(-900));
  assert.ok(asked[0].tools.some(tool => tool.function.name === 'web_search')); assert.match(JSON.stringify(asked[1].messages), /還未搜尋/); searched();
});
test('pupils’ assistant has no web', async () => {
  const saved = await call(T, '/usage'); assert.notEqual(saved.status, 500);
  assert.equal((await say({ text: '上網查恐龍' }, [], S)).status, 403);
  const routes = fs.readFileSync(path.join(root, 'ai-chat-app/routes.js'), 'utf8');
  assert.match(routes, /!house && web\.able/); assert.match(routes, /const offered = house \? \[\]/);
});
