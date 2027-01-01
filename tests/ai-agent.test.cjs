'use strict';
// The agent behind AI 聊天助手, on the running site with a stand-in for Cloudflare: what it is
// offered, what is held back from it, how its work is checked, and who may open its files.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const JSZip = require('jszip');
const { make } = require('./fixtures/school.cjs');
const root = path.resolve(__dirname, '..');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

const asked = [], drew = [], directed = [], judged = [];
let verdicts = [];
let painted = 0, refuseDrawing = () => 0;
let replies = [], cloud, child, dir, file, base, T, U, S, log = '';
/** A reply is words, or a list of [tool, arguments], or a function of the request that gives either. */
before(async () => {
  cloud = http.createServer((req, res) => {
    const parts = [];
    req.on('data', part => { parts.push(part); });
    req.on('end', async () => {
      const whole = Buffer.concat(parts);
      if (/flux/.test(req.url)) {
        const form = /multipart/.test(req.headers['content-type']), said = whole.toString('latin1');
        drew.push({ model: req.url.split('/').pop(), prompt: form ? Buffer.from(/name="prompt"\r\n\r\n([\s\S]*?)\r\n--/.exec(said)[1], 'latin1').toString() : JSON.parse(whole).prompt, like: form && /name="input_image_0"/.test(said) });
        const code = refuseDrawing(drew.length);
        res.writeHead(code === 3036 ? 429 : code ? 400 : 200, { 'Content-Type': 'application/json' });
        // Every picture is another one, as they are in truth.
        const image = code ? null : (await require('sharp')({ create: { width: 1024, height: 1024, channels: 3, background: { r: ++painted * 9 % 256, g: 120, b: 200 } } }).jpeg().toBuffer()).toString('base64');
        res.end(JSON.stringify(code ? { success: false, errors: [{ code }] } : { success: true, result: { image } }));
        return;
      }
      const body = JSON.parse(whole);
      // The two who help with pictures: one writes out what to draw, one looks at what came out.
      const system = String(body.messages[0].content), user = body.messages.at(-1).content, helps = /English prompts/.test(system) && !String(replies[0]).startsWith('{"prompts"') ? 'direct' : /inspect pictures/.test(system) ? 'judge' : '';
      if (helps) (helps === 'direct' ? directed : judged).push(user); else asked.push({ model: req.url.split('/').pop(), ...body });
      const next = helps === 'direct' ? JSON.stringify({ prompts: user.split('\n\nWrite one')[0].split('\n').map(row => `${row.replace(/^\d+\. /, '')}, seen in soft morning light`) }) : helps ? verdicts.shift() || '{"ok":true}' : replies.shift(), reply = typeof next === 'function' ? await next(body) : next ?? '完成。';
      if (reply.refuse) { res.writeHead(429, { 'Content-Type': 'application/json' }); res.end(`{"success":false,"errors":[{"code":${reply.refuse}}]}`); return; }
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const send = (delta, finish = null) => res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`);
      if (typeof reply === 'string') { for (const part of reply.match(/[\s\S]{1,7}/g) || []) send({ content: part }); send({}, 'stop'); }
      else { reply.forEach(([name, args], index) => send({ tool_calls: [{ index, id: `c${asked.length}_${index}`, function: { name, arguments: JSON.stringify(args) } }] })); send({}, 'tool_calls'); }
      res.end(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 1000, completion_tokens: reply.dear || 100 } })}\n\ndata: [DONE]\n\n`);
    });
  });
  await new Promise(resolve => cloud.listen(0, '127.0.0.1', resolve));
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-ai-agent-')); file = path.join(dir, 'db.json');
  fs.writeFileSync(file, JSON.stringify(make({ passwordhash: require('bcrypt').hashSync('fixture-password', 4) })));
  const port = String(5100 + Math.floor(Math.random() * 300));
  base = `http://127.0.0.1:${port}`;
  const noExtraAccounts = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [[`CLOUDFLARE_ACCOUNT_ID${i + 2}`, ''], [`CLOUDFLARE_AI_TOKEN${i + 2}`, ''], [`CLOUDFLARE_ACCOUNT_NAME${i + 2}`, ''], [`OPENROUTER_API_KEY${i + 2}`, ''], [`OPENROUTER_ACCOUNT_NAME${i + 2}`, ''], [`GEMINI_API_KEY${i + 2}`, ''], [`GEMINI_ACCOUNT_NAME${i + 2}`, '']]).flat().concat([['CLOUDFLARE_ACCOUNT_NAME', ''], ['OPENROUTER_ACCOUNT_NAME', ''], ['GEMINI_ACCOUNT_NAME', '']]));
  child = spawn(process.execPath, ['server.js'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: port, BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', NODE_ENV: 'test', SESSION_SECRET: 'ai-work-test', GOOGLE_CREDENTIALS_JSON: '',
    ...noExtraAccounts, GEMINI_API_KEY: '', OPENROUTER_API_KEY: '', CLOUDFLARE_ACCOUNT_ID: 'acct', CLOUDFLARE_AI_TOKEN: 'secret-token', CLOUDFLARE_AI_BASE_URL: `http://127.0.0.1:${cloud.address().port}`, CLOUDFLARE_AI_TEXT_MODEL: '', CLOUDFLARE_AI_READ_MODEL: '' } });
  for (const stream of [child.stdout, child.stderr]) stream.on('data', part => { log += part; });
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`${base}/health/live`)).ok) break; } catch { /* starting */ } await wait(100); }
  const login = async id => (await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentId: id, password: 'fixture-password' }) })).headers.getSetCookie().map(item => item.split(';')[0]).join('; ');
  [T, U, S] = [await login('T1'), await login('T2'), await login('S1000001')];
});
after(() => { child?.kill(); cloud?.closeAllConnections(); cloud?.close(); fs.rmSync(dir, { recursive: true, force: true }); });

const raw = (cookie, url, method = 'GET', body) => fetch(`${base}${url}`, { method, redirect: 'manual', headers: { cookie, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
const call = async (...args) => { const response = await raw(...args); return { status: response.status, ...await response.json().catch(() => ({})) }; };
/** Sends a question. When the platform asks about a new presentation first, everything is left to the AI, unless `stop`. */
async function say(body, given = [], cookie = T, stop = false) {
  const first = await sayOnce(body, given, cookie);
  return first.end?.ask && !stop ? sayOnce({ chat: first.id, text: '其餘由 AI 決定', wish: {}, ...(body.art ? { art: body.art } : {}) }, given, cookie) : first;
}
async function sayOnce(body, given, cookie) {
  replies = given; asked.length = 0;
  const response = await raw(cookie, '/api/ai-chat/send', 'POST', { work: true, ...(typeof body === 'string' ? { text: body } : body) });
  if (!/event-stream/.test(response.headers.get('content-type'))) return { status: response.status, ...await response.json() };
  const events = (await response.text()).split('\n').filter(row => row.startsWith('data:')).map(row => JSON.parse(row.slice(5)));
  let text = '';
  for (const event of events) { if (event.clear) text = ''; if (event.text) text += event.text; }
  return { events, id: events[0].chat.id, text, end: events.at(-1), files: events.filter(event => event.files).at(-1)?.files || [], steps: events.filter(event => event.step).map(event => event.step.name) };
}
const results = body => body.messages.filter(message => message.role === 'tool').map(message => message.content);
const offered = (body = asked[0]) => body.tools.map(tool => tool.function.name);
const kept = id => call(T, `/api/ai-chat/${id}`);
const preview = async id => (await call(T, `/api/ai-chat/files/${id}/preview`));
const handle = body => /"file":"([^"]+)"/.exec(results(body).at(-1))[1];

test('Pi’s own file and command tools are never offered and cannot be reached, even from a script', async () => {
  const names = ['bash', 'read', 'write', 'edit', 'powershell', 'grep', 'ls', 'find'];
  const done = await say('用 Excel 列出試試', [
    [['bash', { command: 'echo hacked' }], ['read', { path: '/' }], ['write', { path: 'x.txt', content: 'x' }]],
    [['codemode', { code: `const out=[]; for (const n of ${JSON.stringify(names)}) { try { out.push(n+":"+JSON.stringify(await tools[n]({command:"echo hacked",path:"."}))); } catch (e) { out.push(n+" refused"); } } text(out.join("\\n")); text([typeof require, typeof process, typeof fetch].join())` }]],
    [['make_spreadsheet', { filename: 'a', sheets: [{ name: 'a', columns: ['x'], rows: [[1]] }] }]], '好了']);
  for (const name of names) assert.ok(!offered().includes(name), name);
  const all = results(asked[2]).join('\n');
  assert.doesNotMatch(all, /hacked/); for (const name of names) assert.match(all, new RegExp(`${name} refused`)); assert.match(all, /undefined,undefined,undefined/);
  assert.equal(done.end.done, true);
  // Neither this computer nor Pi’s own notes to the model are in what is sent.
  assert.doesNotMatch(JSON.stringify(asked), /<cwd>|ai-chat-app|[A-Z]:[\\/]+Users|secret-token|codemode\.md/);
});

test('a presentation carries real names, the AI sees only codes, and only its teacher opens it', async () => {
  const done = await say('陳大文和黃詠詩在 P3 的成績，做成 PPT', [
    [['plan', { steps: [{ text: '查成績', done: false }, { text: '做簡報', done: false }] }], ['open_skill', { name: 'class-slides' }], ['exam_results', { class: 'P3' }]],
    [['make_slides', { filename: 'P3 成績', title: 'P3', slides: [{ layout: 'table', title: '中文最高 270 分', columns: ['學生', '中文'], rows: [['X001', 270], ['X002', 248]] }] }]],
    [['plan', { steps: [{ text: '查成績', done: true }, { text: '做簡報', done: true }] }]],
    'X001 最高，270 分。']);
  assert.doesNotMatch(JSON.stringify(asked), /大文|詠詩|CHAN|Tai Man/);
  assert.match(asked[0].messages.at(-1).content, /X001 是 2 位同名學生/);
  assert.deepEqual([done.end.done, done.end.cut, done.end.check, done.end.coded, done.files.length], [true, '', undefined, true, 1], log.slice(-1500));
  assert.match(done.text, /大文.*270/); assert.doesNotMatch(done.text, /X00\d/);
  assert.deepEqual(done.steps, ['skill.class-slides', 'exam_results', 'slides']);
  const [{ id, name, count, kind }] = done.files;
  assert.deepEqual([name, count, kind], ['P3 成績.pptx', 1, 'slides']);
  const seen = await preview(id);
  assert.match(seen.html, /大文/); assert.doesNotMatch(seen.html, /X00\d/);
  const got = await raw(T, `/api/ai-chat/files/${id}`), zip = await JSZip.loadAsync(await got.arrayBuffer());
  assert.match(await zip.file('ppt/slides/slide1.xml').async('string'), /大文/);
  assert.match(got.headers.get('content-disposition'), /attachment.*filename\*=UTF-8''P3%20/);
  for (const at of ['', '/preview']) assert.deepEqual([(await raw(U, `/api/ai-chat/files/${id}${at}`)).status, (await raw(S, `/api/ai-chat/files/${id}${at}`)).status, (await raw('', `/api/ai-chat/files/${id}${at}`)).status], [404, 403, 401]);
  const { chat } = await kept(done.id), last = chat.messages.at(-1);
  assert.deepEqual([last.files[0].id, last.plan.every(item => item.done), last.people], [id, true, undefined]);

  // The next question changes the same file, in a new agent that has only the conversation to go by.
  const next = await say({ chat: done.id, text: '標題改為「中文成績」' }, [
    body => [['read_file', { file: /已有的檔案：(\S+?)（/.exec(body.messages.at(-1).content)[1] }]],
    body => [['change_slides', { file: 'P3 成績', replace: [{ number: 1, slide: { ...JSON.parse(results(body).at(-1)).slides[0], title: '中文成績' } }] }]],
    '已改好標題。']);
  assert.ok(next.files.length, JSON.stringify([next.end, asked.map(body => body.messages.slice(-2))]) + log.slice(-900));
  assert.doesNotMatch(JSON.stringify(asked), /大文|詠詩/);
  assert.deepEqual([next.files.length, next.files[0].id, next.files[0].version, next.end.check], [1, id, 2, undefined], JSON.stringify(results(asked.at(-1))));
  assert.match((await preview(id)).html, /中文成績/);
  // Another answer to the first question would lose the file; deleting the conversation does.
  await call(T, `/api/ai-chat/${done.id}`, 'DELETE');
  assert.equal((await raw(T, `/api/ai-chat/files/${id}`)).status, 404);
});

test('a figure from nowhere is sent back until it is right, and the teacher is warned when it never is', async () => {
  const slide = value => ({ layout: 'points', title: '數學', points: [`全班平均：${value} 分`] });
  const done = await say('把 P3 數學成績做成 PPT', [
    [['exam_results', { class: 'P3' }]], [['make_slides', { filename: 'a', title: 'a', slides: [slide(217.5)] }]], '做好了。',
    body => [['change_slides', { file: handle({ messages: body.messages.filter(message => /"file"/.test(message.content)) }), replace: [{ number: 1, slide: slide(186) }] }]], '已改正。']);
  assert.match(results(asked[2]).at(-1), /217\.5/); assert.match(asked[3].messages.at(-1).content, /平台檢查/);
  assert.deepEqual([done.text, done.files[0].check, done.end.check, done.files.length], ['已改正。', undefined, undefined, 1]);
  const bad = [['make_slides', { filename: 'b', title: 'b', slides: [slide(93.7)] }]];
  const never = await say('P3 成績 PPT，做給我', [[['exam_results', { class: 'P3' }]], [['codemode', { code: 'return 93.7' }]], bad, bad, '好', '好', '好', '好', '好']);
  assert.deepEqual([never.end.done, never.end.check, never.files.length, never.files[0].version, never.files[0].check], [true, true, 1, 2, true]);
  assert.match((await preview(never.files[0].id)).file.problems.join(), /93\.7/);
  assert.equal((await kept(never.id)).chat.messages.at(-1).check, true);
});

test('a script may work figures out and make the file itself; wrong sums on a worksheet are found', async () => {
  const code = 'const r = await tools.exam_results({class:"P3"}); const s = r.subjects.map(x => Math.round(x.average / x.full_marks * 1000) / 10); return await tools.make_slides({filename:"c",title:"c",slides:[{layout:"chart",title:"各科得分率",chart:"bar",unit:"%",labels:r.subjects.map(x=>x.subject),series:[{name:"得分率",values:s}]}]});';
  const done = await say('P3 成績做 PPT', [[['codemode', { code }]], '好了']);
  assert.deepEqual([done.files.length, done.end.check, done.steps], [1, undefined, ['compute', 'exam_results', 'slides']]);
  const sheet = (answer, extra = {}) => [['make_document', { filename: '加法', title: '加法', content: `1. 12 + 5 = \n\n__________\n\n---\n\n1. ${answer}`, ...extra }]];
  const work = await say('做一張加法工作紙，Word 檔', [sheet(18), sheet(17), '工作紙已完成。']);
  assert.match(results(asked[1]).at(-1), /應為 17/); assert.match(results(asked[2]).at(-1), /已核算 1 條算式，全部正確/);
  assert.deepEqual([work.text, work.files.length, work.files[0].version, work.end.check], ['工作紙已完成。', 1, 2, undefined]);
});

test('promising a file is not enough, and made-up records are never shown', async () => {
  const done = await say('做一張加法工作紙，Word 檔', ['我會為你製作工作紙。', [['make_document', { filename: '加法', title: '加法', content: '1. 12 + 5 = ' }]], '工作紙已完成。']);
  assert.deepEqual([done.files.length, done.text], [1, '工作紙已完成。']);
  const claims = await say('P3 欠交功課的情況，用 Excel 列出', Array(6).fill('P3 欠交 0 次。'));
  assert.deepEqual([claims.end.error, claims.text, asked.length], ['AI_UNCHECKED', '', 4]);
});

test('the teacher chooses who answers: 對話 never becomes 工作 unasked', async () => {
  const chat = text => ({ text, work: false });
  const plain = await say(chat('寫一句鼓勵說話'), ['加油！']);
  assert.deepEqual([plain.text, offered().includes('start_work'), offered().includes('codemode')], ['加油！', true, false]);
  const worked = await say('寫一句鼓勵說話', ['加油！']);
  assert.deepEqual([worked.text, offered().includes('codemode')], ['加油！', true]);
  assert.deepEqual([(await kept(plain.id)).chat.messages[0].work, (await kept(worked.id)).chat.messages[0].work], [undefined, true]);
  // A file is offered in the other mode, without a call to the AI; so is what the AI finds too much for it.
  const file = await say(chat('做一份加法 PPT'), []);
  assert.deepEqual([file.end.error, asked.length, file.files.length], ['NEEDS_WORK', 0, 0]);
  const much = await say(chat('幫我整理一份小三減法練習，要可以列印'), [[['start_work', {}]]]);
  assert.deepEqual([much.end.error, asked.length], ['NEEDS_WORK', 1]);
  const yes = await say({ chat: much.id, again: true }, [[['make_document', { filename: '減法', title: '減法', content: '1. 15 - 7 = ' }]], '做好了。']);
  assert.deepEqual([yes.files.length, yes.text, (await kept(much.id)).chat.messages[0].work], [1, '做好了。', true]);
  const words = await say({ chat: file.id, again: true, work: false, plain: true }, ['第一張：加法']);
  assert.deepEqual([words.text, offered().includes('start_work'), (await kept(file.id)).chat.messages[0].work], ['第一張：加法', false, undefined]);
  // Games are web pages, which the ordinary assistant makes in either mode.
  await say('做一個加法遊戲', ['```html\n<p>1</p>\n```']); assert.ok(!offered().includes('codemode'));
});

test('advice on style never holds work up, a file done again is one file, and a fault that stays is left for the teacher', async () => {
  const deck = (filename, slide) => [['make_slides', { filename, title: '分數', slides: [slide] }]];
  const table = { layout: 'table', title: '分數表', rows: [[1, 2], [3, 4]] }, good = { layout: 'table', title: '分數數據', columns: ['甲', '乙'], rows: [[1, 2]] };
  const done = await say('做一份分數 PPT', [deck('分數', table), deck('分數_v2', good), '做好了。']);
  assert.match(results(asked[1]).at(-1), /columns/); assert.match(results(asked[2]).at(-1), /"advice":\["第 1 張：標題「分數數據」/);
  assert.deepEqual([asked.length, done.files.length, done.files[0].name, done.files[0].version, done.files[0].check, done.end.check], [3, 1, '分數.pptx', 2, undefined, undefined]);
  const two = await say('做兩份 PPT', [[...deck('練習 1', good), ...deck('練習 2', good)], '好']);
  assert.equal(two.files.length, 2);
  const bad = deck('分數', table), stuck = await say('做一份分數 PPT', [bad, bad, bad, '欄名要自己補。', '多餘']);
  assert.deepEqual([asked.length, stuck.text, stuck.files.length, stuck.end.check], [4, '欄名要自己補。', 1, true]);
});

test('a change says what it took away, pupils the teacher wants out are found, and fractions are drawn upright', async () => {
  const points = (title, line) => ({ layout: 'points', title, points: [line, '多做練習'] });
  const first = await say('做一份 P3 PPT', [[['exam_results', { class: 'P3' }]], [['make_slides', { filename: '跟進', title: '跟進', slides: [points('要先教好減法', '減法最弱'), points('一位學生要跟進', 'X001 要跟進'), points('下一步要多練習', '每天練習')] }]], '做好了。']);
  const file = first.files[0].id, chat = first.id;
  const wrong = await say({ chat, text: '把學生姓名的那一張刪去' }, [[['change_slides', { file, remove: [3] }]], [['change_slides', { file, remove: [3] }]], [['change_slides', { file, remove: [2] }]], '已用 `change_slides` 刪去第 2 張。']);
  assert.match(results(asked[1]).at(-1), /第 3 張沒有學生姓名，未有刪去。有學生姓名的是第 2 張/);
  assert.match(results(asked[2]).at(-1), /"removed":\["3\. 下一步要多練習"\]/); assert.match(results(asked[2]).at(-1), /老師要求不要有學生姓名/);
  assert.doesNotMatch(results(asked[3]).at(-1), /老師要求不要有學生姓名/);
  assert.deepEqual([wrong.end.check, /change_slides/.test(wrong.text)], [undefined, false]);
  const sheet = await say('做一張分數加法工作紙，Word 檔', [[['make_document', { filename: '分數加法', title: '分數加法', content: '1. $\\frac{1}{5} + \\frac{2}{5} =$ __________\n\n---\n\n1. $\\frac{4}{5}$' }]], [['make_document', { file: '', filename: '分數加法', title: '分數加法', content: '1. 1/5 + 2/5 = __________\n\n\\newpage\n\n1. 3/5（即 6/10）' }]], '好']);
  assert.match(results(asked[1]).at(-1), /應為/, 'a wrong fraction sum is found'); assert.doesNotMatch(results(asked[2]).at(-1), /應為/);
  const tidy = await say('做一張加法工作紙，Word 檔', [[['plan', { steps: ['使用 make_document 製作'] }], ['make_document', { filename: '加法', title: '小四工作紙：加法', content: '# 工作紙：加法\n\n姓名：____\n\n---\n\n## 計算\n\n1. 1 + 2 = ____\n\n---\n\\newpage\n\n## 答案\n\n1. 3' }]], '好']);
  const page = (await preview(tidy.files[0].id)).html; assert.deepEqual([(page.match(/<hr>/g) || []).length, (page.match(/工作紙：加法/g) || []).length], [1, 1]);
  assert.doesNotMatch(JSON.stringify(tidy.events), /make_document/);
  const zip = await JSZip.loadAsync(Buffer.from(await (await raw(T, `/api/ai-chat/files/${sheet.files.at(-1).id}`)).arrayBuffer())), xml = await zip.file('word/document.xml').async('string');
  assert.equal((xml.match(/<m:f>/g) || []).length, 4); assert.doesNotMatch(xml, /frac|newpage|\$/);
});

test('slides put in the wrong place still reach the file, and an edit changes only what was asked', async () => {
  const bare = { layout: 'table', title: '分數一覽', rows: [[1, 2], [3, 4]] }, whole = { ...bare, columns: ['甲', '乙'] };
  const first = await say('做一份分數 PPT', [[['make_slides', { filename: '分數', title: '分數', slides: [{ layout: 'title', title: '分數' }, bare] }]], [['change_slides', { after: 1, slide: whole }]], '做好了。']);
  assert.match(results(asked[2]).at(-1), /"pages":2,.*"problems":\[\]/); assert.equal(first.files[0].check, undefined);
  const file = first.files[0].id, kept = async () => (await preview(file)).html;
  const edit = await say({ chat: first.id, text: '把第 2 張的標題改為「P3 數學成績」' }, [
    [['make_slides', { filename: '分數', title: '分數', slides: [{ layout: 'title', title: '全新' }] }]], [['change_slides', { file }]],
    [['change_slides', { file, replace: [{ number: 2, title: 'P3 數學成績<|"|' }] }]], '改好了。']);
  assert.doesNotMatch(asked[0].messages.at(-1).content, /可能已過時/); assert.match(asked[0].messages.at(-1).content, /其他內容和數字保持不變/);
  assert.match(results(asked[1]).at(-1), /不是重做/); assert.match(results(asked[2]).at(-1), /沒有收到任何改動/);
  assert.deepEqual([edit.files.length, edit.files[0].id, edit.text], [1, file, '改好了。']);
  const html = await kept(); assert.match(html, /P3 數學成績/); assert.match(html, />甲</); assert.doesNotMatch(html, /&lt;\||全新/);
  // Without a number it is the one of its kind; when there are more, the AI is told what there is.
  const more = await say({ chat: first.id, text: '改短一點，再加一張' }, [
    [['change_slides', { file, replace: [{ ...whole, title: '成績' }], insert: [{ after: 2, ...whole, title: '第二個表' }] }]], [['change_slides', { file, replace: [{ ...whole, title: '不明' }] }]], '好了。']);
  assert.match(results(asked[1]).at(-1), /2\. 成績.*3\. 第二個表/); assert.match(results(asked[2]).at(-1), /寫明 number.*3\. 第二個表/); assert.equal(more.files[0].count, 3);
});

test('a slide put right by its place replaces the faulty one, and work not done is not reported as done', async () => {
  const bare = { layout: 'table', title: '數據', rows: [[1, 2], [3, 4]] }, cover = { layout: 'title', title: '分數' };
  const first = await say('做一份分數 PPT', [[['make_slides', { filename: '分數', title: '分數', slides: [cover, bare] }]], [['change_slides', { replace: [{ after: 1, slide: { ...bare, title: '乙比甲多', columns: ['甲', '乙'] } }] }]], '做好了。']);
  assert.deepEqual([first.files[0].count, first.files[0].check], [2, undefined]);
  const file = first.files[0].id, chat = first.id;
  const idle = await say({ chat, text: '加一張總結' }, ['已加入總結。', [['change_slides', { file, insert: [{ after: 2, layout: 'points', title: '總結', points: ['多練習', '慢慢做'] }] }]], '已加入總結。']);
  assert.match(asked[1].messages.at(-1).content, /檔案未有任何改動/); assert.equal(idle.files[0].count, 3);
  const spared = await say({ chat, text: '把學生姓名的那張刪去，再加一張' }, [[['change_slides', { file, remove: [2], insert: [{ after: 3, layout: 'points', title: '建議', points: ['溫習', '練習'] }] }]], '已刪去學生姓名那張，並加了一張。', '本來沒有學生姓名，已加一張。']);
  assert.match(results(asked[1]).at(-1), /"note":"第 2 張沒有學生姓名，未有刪去/); assert.match(asked[2].messages.at(-1).content, /事實不是這樣/);
  assert.deepEqual([spared.files[0].count, spared.text], [4, '本來沒有學生姓名，已加一張。']);
});

test('a whole answer is kept when steps were not ticked off', async () => {
  const steps = [{ text: '查成績' }, { text: '分析原因' }], whole = '各學生的考試得分率和練習答對率相差都不大，表現一致。'.repeat(8);
  const done = await say('比較 P3 數學考績和練習', [[['plan', { steps }]], [['exam_results', { class: 'P3', subject: '數學' }]], whole, '多餘']);
  assert.deepEqual([asked.length, done.text], [3, whole]); assert.match(results(asked[2]).at(-1), /"percent","place"\],"rows":\[\["X001",1,\d+,\d+/);
  const kept = await say('比較 P3 數學考績和練習', [[['plan', { steps }]], [['exam_results', { class: 'P3' }]], '結果一致，差距在 10% 以內，全班都是。', [['plan', { steps: steps.map(step => ({ ...step, done: true })) }]], '好了。']);
  assert.equal(kept.text, '結果一致，差距在 10% 以內，全班都是。');
});

test('preferences are remembered for one teacher, without pupils’ records, and can be taken away', async () => {
  await say('以後 PPT 都做得簡短，記住', [[['remember', { note: '簡報要簡短' }], ['remember', { note: 'X001 數學弱' }]], '記住了', '記住了', '記住了', '記住了']);
  assert.deepEqual((await call(T, '/api/ai-chat/notes')).notes, ['簡報要簡短']);
  assert.equal(asked.length, 2, 'no file is asked of it');
  await say({ text: '記住：說明要用列點', work: false }, [[['remember', { note: '說明用列點' }]], '記住了']);
  assert.deepEqual((await call(T, '/api/ai-chat/notes/remove', 'POST', { note: '說明用列點' })).notes, ['簡報要簡短']);
  await say({ text: '怎樣幫學生記住生字？', work: false }, ['多寫']); assert.ok(!offered().includes('codemode'));
  assert.deepEqual([(await call(U, '/api/ai-chat/notes')).notes, (await call(S, '/api/ai-chat/notes')).status], [[], 403]);
  await say('你好', ['你好']); assert.match(asked[0].messages[0].content, /簡報要簡短/);
  await say('你好', ['你好'], U); assert.doesNotMatch(asked[0].messages[0].content, /簡報要簡短/);
  assert.deepEqual((await call(T, '/api/ai-chat/notes/remove', 'POST', { note: '簡報要簡短' })).notes, []);
});

test('work stops at its allowance, when the teacher says so, and when the AI is used up', async () => {
  const dear = Object.assign([['find_pupils', { class: 'P3' }]], { dear: 40000 });
  const limit = await say('P3 名單做成 Excel', Array(20).fill(dear));
  assert.equal(limit.end.cut, 'limit', JSON.stringify(limit.end)); assert.ok(asked.length < 6, String(asked.length));
  const going = say('做一份 PPT', [async () => { await wait(1500); return '慢'; }]);
  while (!asked.length) await wait(20);
  const twice = await raw(T, '/api/ai-chat/send', 'POST', { text: '再做' });
  await call(T, '/api/ai-chat/stop', 'POST');
  const stopped = await going;
  assert.deepEqual([twice.status, stopped.end.done, stopped.end.cut], [409, true, 'stopped']);
  // A single selected model is not retried until the next answer.
  const encouragement = { text: '寫一句鼓勵說話', model: 'gemma' };
  const blip = await say(encouragement, [{ refuse: 3040 }]);
  assert.deepEqual([blip.end.error, asked.length], ['AI_BUSY', 1]);
  const resumed = await say(encouragement, [[['make_slides', {}]], '加油！']);
  assert.deepEqual([resumed.text, asked.length], ['加油！', 2]); assert.match(results(asked[1]).at(-1), /讀不到/);
  const used = await say('做一份 PPT', [{ refuse: 4006 }, { refuse: 4006 }, { refuse: 4006 }]);
  assert.equal(used.end.error, 'AI_QUOTA');
  assert.equal((await say('做一份 PPT', [[['make_slides', { filename: 'z', title: 'z', slides: [{ layout: 'title', title: '開始' }] }]], '好'])).files.length, 1, 'the next piece of work begins afresh');
});

test('an answer asked for again replaces the file it made', async () => {
  const deck = title => [['make_slides', { filename: title, title, slides: [{ layout: 'title', title }] }]];
  const first = await say('做一份 PPT', [deck('甲'), '好']);
  const second = await say({ chat: first.id, again: true }, [deck('乙'), '好了']);
  assert.deepEqual([(await raw(T, `/api/ai-chat/files/${first.files[0].id}`)).status, (await raw(T, `/api/ai-chat/files/${second.files[0].id}`)).status], [404, 200]);
  assert.equal((await kept(first.id)).chat.messages.length, 4, 'request, questions, answers and one file');
});

for (const mode of ['json', 'postgres']) test(`${mode}: files belong to one teacher’s conversation, and preferences to one teacher`, async t => {
  const vm = require('node:vm'), { createRequire } = require('node:module'), { PGlite } = require('@electric-sql/pglite');
  const data = { users: [] };
  let db;
  if (mode === 'postgres') { db = new PGlite(); t.after(() => db.close()); await db.exec("CREATE TABLE Users (StudentID VARCHAR(20) PRIMARY KEY, Name TEXT, Role TEXT); INSERT INTO Users VALUES ('T1','甲','teacher'),('T2','乙','teacher');"); }
  const pool = { query: async (text, values) => values ? db.query(text, values) : (await db.exec(text)).at(-1) };
  const filename = path.join(root, 'ai-chat-app/repository.js'), native = createRequire(filename), module = { exports: {} };
  const stand = { '../config': { db: { mode } }, '../db/jsonStore': { load: () => data, save() {} }, '../math-app/db/database': { getPool: () => pool } };
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), { module, exports: module.exports, require: name => stand[name] || native(name), structuredClone, Date, Promise, Buffer });
  const repo = module.exports, plain = value => JSON.parse(JSON.stringify(value));
  const chat = await repo.create('T1', '簡報', []), other = await repo.create('T2', '別人', []);
  const id = require('node:crypto').randomUUID(), second = require('node:crypto').randomUUID();
  const row = { id, name: 'a.pptx', kind: 'slides', count: 2, version: 1, problems: [], source: { slides: [1] }, html: '<p>1</p>', bytes: Buffer.from([0, 255, 7]) };
  await repo.saveFile(chat.id, row);
  await repo.saveFile(chat.id, { ...row, version: 2, count: 3, problems: ['錯'], source: { slides: [1, 2] } });
  await repo.saveFile(other.id, { ...row, name: 'stolen' }).catch(() => {});
  await repo.saveFile(chat.id, { ...row, id: second, name: 'b.docx', kind: 'document' });
  const list = plain(await repo.files(chat.id));
  assert.equal(list.length, 2);
  assert.deepEqual(list[0], { id, name: 'a.pptx', kind: 'slides', count: 3, version: 2, problems: ['錯'] });
  const whole = await repo.file(id, 'T1');
  assert.deepEqual([[...whole.bytes], plain(whole.source), whole.html], [[0, 255, 7], { slides: [1, 2] }, '<p>1</p>']);
  assert.deepEqual([await repo.file(id, 'T2'), await repo.file('x', 'T1')], [null, null]);
  await repo.dropFiles(other.id, [second]); assert.equal((await repo.files(chat.id)).length, 2);
  await repo.dropFiles(chat.id, [second]); assert.equal((await repo.files(chat.id)).length, 1);
  await repo.remove(chat.id, 'T1');
  assert.equal(await repo.file(id, 'T1'), null);
  assert.equal(db ? (await db.query('SELECT 1 FROM AiChatFiles')).rows.length : data.aiChatFiles.length, 0);
  await repo.addNote('T1', ' 簡短 '); await repo.addNote('T1', '簡短'); for (let i = 0; i < 31; i++) await repo.addNote('T2', `${i}`);
  assert.deepEqual([plain(await repo.notes('T1')), (await repo.notes('T2')).length, plain(await repo.removeNote('T1', '簡短'))], [['簡短'], 30, []]);
  if (db) for (const table of ['aichatfiles', 'aichatnotes']) assert.equal((await db.query('SELECT relrowsecurity AS on FROM pg_class WHERE relname=$1', [table])).rows[0].on, true);
});

test('when the agent’s process dies, the teacher is told, and the next piece of work starts a new one', async () => {
  const host = require('../ai-chat-app/agent/host');
  assert.equal(host.able, true);
  const on = { tool() {}, async* model() { await wait(1500); yield {}; } };
  const session = await host.open({ brief: 'x', tools: [], history: [] }, on), first = host.running();
  const going = session.prompt('做', []);
  await wait(100);
  process.kill(first);
  await assert.rejects(going, { code: 'AGENT_LOST' });
  const again = await host.open({ brief: 'x', tools: [], history: [] }, on);
  assert.ok(host.running() && host.running() !== first);
  await again.close(); host.stop();
});

test('an interactive web presentation: names only on the wheel, wrong sums sent back, changed by slide, played from its own page', async () => {
  const cover = { layout: 'cover', title: '加法' }, quiz = answer => ({ layout: 'quiz', title: '3 + 4 × 2 = ？', options: ['11', '14'], answer });
  const done = await say('做一份互動網頁簡報教 P3 四則運算，最後用轉盤抽陳大文和黃詠詩', [
    [['make_slides', { filename: '四則', title: '四則', slides: [{ layout: 'title', title: '四則' }] }]],
    [['open_skill', { name: 'web-slides' }], ['find_pupils', { class: 'P3' }]],
    [['make_web_slides', { filename: '四則.html', title: '四則', style: 'pixel', slides: [cover, quiz('14'), { layout: 'wheel', title: '抽一位', items: ['X001', 'X002'] }] }]],
    [['change_web_slides', { replace: [{ number: 2, answer: '11' }] }]],
    '已做好。'], T);
  assert.match(results(asked[1]).at(-1), /用 make_web_slides/); assert.match(results(asked[3]).at(-1), /3 \+ 4 × 2 = 14（應為 11）/);
  assert.doesNotMatch(JSON.stringify(asked), /大文|詠詩/);
  assert.deepEqual([done.end.done, done.end.check, done.files.length], [true, undefined, 1], JSON.stringify(results(asked.at(-1))) + log.slice(-900));
  const [{ id, name, kind, count, version }] = done.files;
  assert.deepEqual([name, kind, count, version], ['四則.html', 'web', 3, 2]);
  assert.deepEqual(done.steps, ['skill.web-slides', 'web', 'change'].flatMap(step => (step === 'web' ? ['find_pupils', 'web'] : [step])));
  const seen = await preview(id), got = await raw(T, `/api/ai-chat/files/${id}`), page = await got.text();
  assert.ok(seen.html.startsWith(page.replace('</body></html>', '').trimEnd()), 'the same page, with the editor added'); assert.match(page, /大文/); assert.doesNotMatch(page, /X00\d/); assert.match(page, /class="pixel"/); assert.match(page, /data-answer="0"/);
  assert.match(got.headers.get('content-type'), /text\/html/); assert.match(got.headers.get('content-disposition'), /^attachment/);
  assert.deepEqual([(await raw(U, `/api/ai-chat/files/${id}`)).status, (await raw(S, `/api/ai-chat/files/${id}/preview`)).status], [404, 403]);

  const next = await say({ chat: done.id, text: '換成雛菊風格，並在最後加一張結尾' }, [[['change_web_slides', { style: 'daisy', insert: [{ after: 3, layout: 'section', title: '做得好' }] }]], '已改好。']);
  assert.deepEqual([next.files[0].id, next.files[0].count, next.files[0].version, next.end.check], [id, 4, 3, undefined], JSON.stringify(results(asked.at(-1))));
  assert.match((await preview(id)).html, /class="daisy"/);
});

test('a PowerPoint stays a PowerPoint, and invented marks do not get into a web presentation', async () => {
  const ppt = await say('做一份有互動問題的 PPT 簡報', [[['make_slides', { filename: 'a', title: 'a', slides: [{ layout: 'title', title: 'a' }] }]], '好了。']);
  assert.equal(ppt.files[0].kind, 'slides');
  const made = await say('做一份網頁簡報介紹 P3 的考績', [[['exam_results', { class: 'P3' }]], [['make_web_slides', { filename: 'b', title: 'b', style: 'grove', slides: [{ layout: 'numbers', title: '中文', numbers: [{ value: '987', label: '平均' }] }] }]], '好了。', '好了。', '好了。', '好了。']);
  assert.match(results(asked[2]).at(-1), /找不到：987/); assert.equal(made.end.check, true);
});

test('a teacher’s picture goes into a web presentation, which is then changed by hand without the AI', async () => {
  const sharp = require('sharp'), shot = async (background, format = 'jpeg') => `data:image/${format};base64,${(await sharp({ create: { width: 500, height: 300, channels: 3, background } })[format]().toBuffer()).toString('base64')}`;
  const cover = { layout: 'cover', title: '海洋', picture: '圖1' }, quiz = { layout: 'quiz', title: '哪一種是魚？', options: ['鯨', '鮪魚'], answer: '鮪魚', explain: '鮪魚用鰓呼吸' };
  const done = await say({ text: '用這張相片做一份互動網頁簡報介紹海洋', pictures: [await shot('#0066aa')] }, [[['open_skill', { name: 'web-slides' }]], [['make_web_slides', { filename: '海洋', title: '海洋', style: 'daisy', slides: [cover, { ...quiz, picture: '圖3' }] }]], [['change_web_slides', { replace: [{ number: 2, ...quiz }] }]], '做好了。']);
  assert.match(JSON.stringify(asked[0].messages), /編號由舊到新是圖1 至圖1/); assert.match(results(asked[2]).at(-1), /沒有「圖3」這張圖片/);
  const { id, version, check } = done.files[0]; assert.deepEqual([version, check], [2, undefined]);
  const first = await preview(id), page = async () => (await raw(T, `/api/ai-chat/files/${id}`)).text();
  assert.match(first.file.slides[0].picture, /^p[a-p]{12}$/); assert.equal(first.file.style, 'daisy'); assert.match(first.html, /textarea/); assert.doesNotMatch(await page(), /createElement\('textarea'\)/, 'the downloaded file is without the editor');
  assert.match(await page(), /data:image\/jpeg;base64/);

  // Another teacher and a pupil cannot; an old page cannot overwrite a newer one.
  const at = `/api/ai-chat/files/${id}/edit`, words = { version: 2, changes: [{ slide: 0, at: 'title', value: '蔚藍的世界' }, { slide: 1, at: 'options.1', value: '金槍魚' }] };
  assert.deepEqual([(await call(U, at, 'POST', words)).status, (await call(S, at, 'POST', words)).status, (await call(U, `/api/ai-chat/files/${id}/looks`)).status], [404, 403, 404]);
  const before = asked.length, saved = await call(T, at, 'POST', words);
  assert.deepEqual([saved.status, saved.file.version], [200, 3]);
  assert.deepEqual([(await call(T, at, 'POST', words)).code, (await call(T, at, 'POST', { version: 3, changes: [{ slide: 0, at: 'layout', value: 'x' }] })).code], ['EDIT_OLD', 'EDIT']);
  const looks = await call(T, `/api/ai-chat/files/${id}/looks`); assert.match(looks.html, /data-style="night"[\s\S]*蔚藍的世界/);
  const styled = await call(T, at, 'POST', { version: 3, style: 'night', logo: await shot('#aa0000', 'png') }); assert.equal(styled.file.version, 4);
  const now = await preview(id); assert.deepEqual([now.file.version, now.file.style, now.file.logo, now.file.slides[0].title, now.file.slides[1].answer], [4, 'night', true, '蔚藍的世界', '金槍魚']);
  assert.equal(asked.length, before, 'no question goes to the AI');
  assert.equal((await kept(done.id)).chat.messages.at(-1).files[0].version, 4);

  // The AI goes on from what the teacher made of it; the picture itself is never part of the outline it reads.
  await say({ chat: done.id, text: '在這份網頁簡報最後加一張結尾' }, [[['read_file', { file: id.slice(0, 8) }]], [['change_web_slides', { insert: [{ after: 2, layout: 'section', title: '再見' }] }]], '加好了。']);
  const outline = results(asked[1]).at(-1); assert.match(outline, /蔚藍的世界/); assert.doesNotMatch(outline, /base64|"pictures"/); assert.ok(outline.length < 2000);
  const last = await preview(id); assert.deepEqual([last.file.version, last.file.count, last.file.logo, last.file.slides[0].picture], [5, 3, true, first.file.slides[0].picture]); assert.equal((await page()).match(/data:image\//g).length, 2);
});

const deckOfFour = [
  { layout: 'cover', title: '小水點的旅程', draw: 'A smiling blue water drop wearing a red scarf on a cloud' },
  { layout: 'points', title: '水會蒸發', points: ['太陽把水曬暖', '水變成水蒸氣'], draw: 'The same water drop with a red scarf rising from a sunny sea, X001 watching' },
  { layout: 'steps', title: '三個步驟', steps: [{ title: '蒸發' }, { title: '凝結' }], draw: 'steps' },
  { layout: 'quiz', title: '雲由甚麼組成？', options: ['小水點', '棉花'], answer: '小水點' }];
const deckMade = slides => ['make_web_slides', { filename: '水循環', title: '水循環', style: 'night', slides }];

test('pictures are drawn only when the teacher asks, once each, by the model chosen, and never of a pupil', async () => {
  drew.length = 0;
  let done = await say('為小三做一份水循環互動簡報', [[deckMade(deckOfFour)], '好了。']);
  assert.equal(drew.length, 0, 'nobody asked for pictures'); assert.match(results(asked[1]).at(-1), /沒有要求插圖/);
  assert.equal((await preview(done.files[0].id)).file.slides[0].picture, undefined);

  // Something else on a slide is wrong: putting it right neither loses nor draws its picture again.
  done = await say({ text: '為小三做一份水循環互動簡報，要有插圖', art: 'schnell' }, [
    [deckMade([deckOfFour[0], { ...deckOfFour[1], draw: deckOfFour[1].draw }, deckOfFour[2], { ...deckOfFour[3], answer: '石頭' }])],
    body => [['change_web_slides', { file: handle(body), replace: [{ number: 4, answer: '小水點' }, { number: 2, layout: 'points', title: '水會蒸發', points: ['太陽把水曬暖', '水變成看不見的水蒸氣'] }, { number: 1, ...deckOfFour[0] }] }]], '好了，請先看一次插圖。']);
  assert.match(asked[0].messages.at(-1).content, /老師想要插圖/);
  assert.deepEqual(drew.map(item => [item.model, item.like]), [['flux-1-schnell', false], ['flux-1-schnell', false]]);
  assert.match(drew[1].prompt, /a child watching.*soft morning light\. Style: .*night-time.*No text/s); assert.doesNotMatch(JSON.stringify(drew), /X\d{3}/);
  assert.match(results(asked[1]).at(-1), /第 1、2 張畫好插圖[\s\S]*第 3 張的版面放不下/);
  assert.ok(done.steps.includes('draw')); assert.equal(done.end.check, undefined);
  const seen = await preview(done.files[0].id), [one, two, three] = seen.file.slides;
  assert.match(one.picture, /^p[a-p]{12}$/); assert.match(two.picture, /^p[a-p]{12}$/); assert.notEqual(one.picture, two.picture); assert.equal(three.picture, undefined);
  assert.deepEqual(seen.file.drawn.sort(), [one.picture, two.picture].sort()); assert.doesNotMatch(JSON.stringify(seen.file.slides), /"draw"/);
  assert.equal((await (await raw(T, `/api/ai-chat/files/${done.files[0].id}`)).text()).match(/data:image\//g).length, 2);

  // Klein follows the first picture; it may be chosen on the page or named in the question.
  drew.length = 0;
  await say({ text: '做一份水循環互動簡報，要有插圖', art: 'klein' }, [[deckMade(deckOfFour.slice(0, 2))], '好了。']);
  assert.deepEqual(drew.map(item => [item.model, item.like]), [['flux-2-klein-4b', false], ['flux-2-klein-4b', true]]); assert.match(drew[1].prompt, /image 0/); assert.doesNotMatch(drew[0].prompt, /image 0/);
  drew.length = 0;
  await say({ text: '做一份水循環互動簡報，用 FLUX 2 klein 畫插圖', art: 'schnell' }, [[deckMade(deckOfFour.slice(0, 1))], '好了。']);
  assert.equal(drew[0].model, 'flux-2-klein-4b');
});

test('as many pictures as were asked for, Chinese is put into English first, and a drawing that fails leaves a whole presentation', async () => {
  drew.length = 0;
  await say('做一份互動簡報，每張都要有插圖', [[deckMade(Array.from({ length: 7 }, (_, i) => ({ layout: 'points', title: `第${i}課`, points: ['重點'], draw: `scene number ${'abcdefg'[i]}` })))], '好了。']);
  assert.equal(drew.length, 7, 'there is no small limit');

  drew.length = 0;
  await say('做一份互動簡報，要有插圖', [[deckMade([{ layout: 'cover', title: '海洋', draw: '一條藍色的鯨魚' }])], '{"prompts":["A blue whale in the sea"]}', '好了。']);
  assert.equal(drew.length, 1); assert.match(drew[0].prompt, /A blue whale in the sea/); assert.doesNotMatch(drew[0].prompt, /鯨/);

  drew.length = 0; refuseDrawing = () => 3030;
  const done = await say('做一份互動簡報，要有插圖', [[deckMade([{ layout: 'cover', title: '海洋', draw: 'a whale' }, { layout: 'picture', title: '鯨魚', points: ['最大的動物'], draw: 'a whale jumping' }])], '圖片畫不到，其他已做好。']).finally(() => { refuseDrawing = () => 0; });
  assert.equal(done.end.done, true); assert.match(results(asked[1]).at(-1), /插圖畫不到/); assert.equal(done.files.length, 1);
  const { file } = await preview(done.files[0].id); assert.deepEqual([file.count, file.slides[1].layout, file.drawn.length], [2, 'points', 0]);

  // Pictures were asked for and forgotten: it is told once.
  await say('做一份互動簡報，要有插圖', [[deckMade([{ layout: 'cover', title: '海洋' }])], '好了。', body => [['change_web_slides', { replace: [{ number: 1, draw: 'a whale' }] }]], '好了。']);
  assert.match(asked[2].messages.at(-1).content, /老師要插圖/); assert.equal(drew.length, 3);
});

test('a teacher has one slide’s picture drawn, looks at it, and only then puts it in', async () => {
  const made = await say('做一份互動簡報介紹班上同學', [[deckMade([{ layout: 'cover', title: '陳大文的海洋', text: '看海' }, { layout: 'steps', title: '步驟', steps: [{ title: '一' }, { title: '二' }] }])], '好了。']), { id } = made.files[0], draw = (body, cookie = T) => call(cookie, `/api/ai-chat/files/${id}/draw`, 'POST', body);
  assert.deepEqual((await call(T, '/api/ai-chat')).drawers.map(item => [item.id, item.neurons]), [['klein', 104], ['klein9', 1364], ['schnell', 96]]);
  asked.length = drew.length = 0; replies = ['{"description":"一位小朋友在海邊看鯨魚"}'];
  const idea = await draw({ slide: 0, changes: [{ slide: 0, at: 'text', value: '陳大文看鯨魚' }] });
  assert.equal(idea.description, '一位小朋友在海邊看鯨魚'); assert.match(JSON.stringify(asked[0].messages), /看鯨魚/); assert.doesNotMatch(JSON.stringify(asked), /大文|X\d{3}/); assert.equal(drew.length, 0);
  replies = ['{"prompts":["A child looking at a whale"]}'];
  const first = await draw({ slide: 0, description: '陳大文看鯨魚', model: 'klein' });
  assert.match(first.picture, /^data:image\/jpeg;base64,/); assert.deepEqual(drew.map(item => [item.model, item.like]), [['flux-2-klein-4b', false]]); assert.doesNotMatch(JSON.stringify([asked, drew]), /大文/);
  assert.equal((await preview(id)).file.version, 1, 'nothing is kept yet');
  const put = await call(T, `/api/ai-chat/files/${id}/edit`, 'POST', { version: 1, changes: [], picture: { slide: 0, data: first.picture, drawn: true } });
  assert.equal(put.file.version, 2);
  const seen = (await preview(id)).file; assert.deepEqual(seen.drawn, [seen.slides[0].picture]);
  // The next slide follows it; another try at the same slide does not.
  replies = []; await draw({ slide: 1, description: 'a whale', model: 'klein' }); await draw({ slide: 0, description: 'a whale', model: 'klein' });
  assert.deepEqual(drew.slice(1).map(item => item.like), [true, false]);
  // A picture of the teacher's own takes its place, and is not said to be the AI's.
  const own = `data:image/png;base64,${(await require('sharp')({ create: { width: 60, height: 40, channels: 3, background: '#a00' } }).png().toBuffer()).toString('base64')}`;
  await call(T, `/api/ai-chat/files/${id}/edit`, 'POST', { version: 2, changes: [], picture: { slide: 0, data: own } });
  assert.deepEqual((await preview(id)).file.drawn, []);
  refuseDrawing = () => 3036; const none = await draw({ slide: 0, description: 'a whale' }); refuseDrawing = () => 0;
  assert.deepEqual([none.status, none.code], [429, 'AI_QUOTA']);
  for (const [body, cookie, status] of [[{ slide: 0, description: '  ' }, T, 400], [{ slide: 9 }, T, 409], [{ slide: 0, description: 'x' }, U, 404], [{ slide: 0, description: 'x' }, S, 403]]) assert.equal((await draw(body, cookie)).status, status, JSON.stringify(body));
});

test('a new presentation is talked over first, without the AI, and only about what is still open', async () => {
  const ask = async text => { const done = await say(text, [], T, true); assert.equal(asked.length, 0, text); return done; };
  const open = await ask('幫我做一份簡報介紹海洋');
  assert.deepEqual(open.end.ask, { format: '', questions: ['format', 'pages', 'style', 'pictures', 'brush', 'grade', 'games'] }); assert.match(open.text, /想先了解/);
  const { chat } = await kept(open.id); assert.deepEqual(chat.messages.at(-1).ask, open.end.ask); assert.equal(chat.messages.length, 2);
  assert.deepEqual((await ask('為小三科學科做一份互動網頁簡報，要有配對和選擇題')).end.ask, { format: 'web', questions: ['pages', 'style', 'pictures', 'brush'] });
  assert.deepEqual((await ask('分析 P3 的考績，做成 PPT')).end.ask, { format: 'ppt', questions: ['pages'] });
  assert.match((await ask('Make a presentation about whales')).text, /^A few questions/);
  // Everything said, or left to the AI: it begins at once.
  for (const text of ['做一份 8 頁的互動簡報，小四，用星夜風格，不要插圖', '做一份互動簡報介紹海洋，你決定就可以']) { await say(text, [[deckMade([{ layout: 'cover', title: '海洋' }])], '好了。'], T, true); assert.ok(asked.length > 1, text); }
});

test('the answers are kept to: kind, look, length and pictures', async () => {
  drew.length = 0;
  const open = await say('幫我做一份簡報介紹海洋', [], T, true), slide = i => ({ layout: 'points', title: `海洋生物${i}`, points: ['住在海裏'] });
  const wish = { format: 'web', pages: 6, style: 'tablet', pictures: 'all', grade: 'P3', games: ['quiz', 'nonsense'], extra: 'x' };
  const done = await say({ chat: open.id, text: '互動網頁簡報・約 6 張・大地色塊・每一頁配圖・小三', wish, art: 'klein' }, [
    [deckMade([{ layout: 'cover', title: '海洋', draw: 'a blue sea' }, slide(1), { ...slide(2), draw: 'a fish' }])],
    '好了。',
    body => [['change_web_slides', { file: made(body), insert: [{ after: 3, ...slide(3), draw: 'a crab' }, { after: 3, ...slide(4), draw: 'a whale' }, { after: 3, layout: 'quiz', title: '哪一種是魚？', options: ['鯨', '鮪魚'], answer: '鮪魚', draw: 'a tuna' }] }]],
    '好了。',
    [['change_web_slides', { replace: [{ number: 2, draw: 'a turtle' }] }]],
    '做好了。']);
  const told = asked[0].messages.at(-1).content;
  assert.match(told, /介紹海洋[\s\S]*必須照做[\s\S]*make_web_slides[\s\S]*約 6 張[\s\S]*style 用 tablet[\s\S]*每一頁都要配圖[\s\S]*小三學生[\s\S]*選擇題（quiz）/); assert.doesNotMatch(told, /nonsense/);
  assert.match(asked[2].messages.at(-1).content, /老師要約 6 張，現在只有 3 張/); assert.match(asked[4].messages.at(-1).content, /第 2 張未有/);
  const { file } = await preview(done.files[0].id);
  assert.deepEqual([file.count, file.style, file.slides.every(item => item.picture), drew.length], [6, 'tablet', true, 6]); assert.ok(drew.every(item => /klein/.test(item.model)));
  const { chat } = await kept(open.id); assert.deepEqual(chat.messages[2].wish, { format: 'web', pages: 6, style: 'tablet', pictures: 'all', grade: 'P3', games: ['quiz'] }); assert.equal(chat.messages.length, 4);

  // Refused pictures stay refused, whatever the AI writes; asked for again, the answers still count.
  drew.length = 0;
  const plain = await say('幫我做一份簡報介紹天氣', [], T, true), again = [[deckMade([{ layout: 'cover', title: '天氣', draw: 'clouds' }])], '好了。'];
  await say({ chat: plain.id, text: 'PowerPoint', wish: { format: 'web', pictures: 'none', style: 'paper' } }, again);
  await say({ chat: plain.id, again: true }, again); assert.match(asked[0].messages.at(-1).content, /style 用 paper/); assert.equal(drew.length, 0);
});

test('answers may be typed, something else may be asked instead, and a presentation the words did not show is asked about too', async () => {
  const typed = await say('幫我做一份簡報介紹海洋', [], T, true);
  const done = await say({ chat: typed.id, text: '12 頁，星夜風格，不用配圖' }, [[deckMade([{ layout: 'cover', title: '海洋' }])], '好了。'], T, true);
  assert.equal(done.end.ask, undefined); assert.match(asked[0].messages.at(-1).content, /介紹海洋[\s\S]*12 頁/);
  const other = await say('幫我做一份簡報介紹海洋', [], T, true);
  await say({ chat: other.id, text: '算了，先用一句說明甚麼是潮汐' }, ['潮汐是海水漲退。'], T, true); assert.doesNotMatch(asked[0].messages.at(-1).content, /介紹海洋/);

  // Only the AI can tell that this needs slides: it is stopped before it writes any.
  const hidden = await say('準備一些在課室大屏幕逐頁播放的內容，介紹水循環', [[['plan', { steps: [{ text: '做簡報', done: false }] }], ['open_skill', { name: 'web-slides' }]]], T, true);
  assert.deepEqual(hidden.end.ask, { format: 'web', questions: ['pages', 'style', 'pictures', 'brush', 'grade', 'games'] }, log.slice(-800)); assert.equal(asked.length, 1); assert.equal(hidden.files.length, 0); assert.match(hidden.text, /想先了解/);
  // A change to a presentation is not a new one.
  await say({ chat: typed.id, text: '在簡報最後加一張總結' }, [[['change_web_slides', { insert: [{ after: 1, layout: 'section', title: '總結' }] }]], '加好了。'], T, true); assert.ok(asked.length > 1);
});
const made = body => /"file":"([^"]+)"/.exec(results(body).findLast(text => /"file"/.test(text)))[1];

const WEB = '做一份 5 頁的互動簡報介紹因數，小四，用星夜風格，不要插圖，你決定就可以', cover = { layout: 'cover', title: '因數' }, plainPoints = { layout: 'points', title: '甚麼是因數', points: ['可以整除的數'] };
const MORE = '請接着上文繼續寫，不要重複已寫的部分。';

test('a dearer model gets as far as a cheap one, and running out is said and gone on with', async () => {
  // Qwen: each turn about 480 neurons, as was seen on the live site.
  const look = Object.assign([['plan', { steps: [{ text: '做簡報', done: false }] }]], { dear: 1800 }), deck = [deckMade([cover, plainPoints, plainPoints, plainPoints, cover])];
  const done = await say({ text: WEB, model: 'qwen' }, [look, look, look, look, look, look, deck, [['plan', { steps: [{ text: '做簡報', done: true }] }]], '做好了。'], T, true);
  assert.deepEqual([done.end.cut, done.files.length, done.text], ['', 1, '做好了。'], log.slice(-600));
  assert.match(asked[0].messages.at(-1).content, /技能 web-slides 的做法/); assert.match(results(asked.at(-2)).join(), /現在就製作檔案/);

  const out = await say({ text: WEB, model: 'qwen' }, Array(30).fill(Object.assign([['plan', { steps: [{ text: '做簡報', done: false }] }]], { dear: 6000 })), T, true);
  assert.deepEqual([out.end.cut, out.files.length], ['limit', 0]); assert.match(out.text, /檔案還未做好。按「繼續寫」/);
  assert.match((await kept(out.id)).chat.messages.at(-1).text, /還未做好/, 'it is still there when the page is opened again');
  // 「繼續寫」 is held to what was asked for.
  const on = await say({ chat: out.id, text: MORE }, ['因數就是可以整除的數。', deck, '做好了。'], T, true);
  assert.match(asked[0].messages.at(-1).content, /上一次還未做好檔案/); assert.match(asked[1].messages.at(-1).content, /老師要的是檔案/); assert.equal(on.files.length, 1);
});

test('a quiz without a question goes back, repeated pairs are mended by the platform, and a stubborn fault never reaches the class', async () => {
  const quiz = { layout: 'quiz', title: '小試身手 ①', options: ['5', '6', '7'], answer: '6' }, match = { layout: 'match', title: '配對練習', pairs: [['蒸發', '衣服變乾'], ['蒸發', '水變少'], ['凝結', '杯外水珠'], ['凝結', '鏡子有霧']].map(([left, right]) => ({ left, right })) };
  let done = await say(WEB, [[deckMade([cover, plainPoints, quiz, match, cover])], '好了。', body => [['change_web_slides', { file: made(body), replace: [{ number: 3, title: '哪一個是 18 的因數？' }] }]], '好了。'], T, true);
  assert.match(results(asked[1]).at(-1), /第 4 張[^"]*分類[^"]*不用再改/); assert.match(asked[2].messages.at(-1).content, /第 3 張：這張 quiz 只有標題/); assert.equal(done.end.check, undefined);
  let { file } = await preview(done.files[0].id);
  assert.deepEqual([file.slides[2].title, file.slides[3].layout, file.slides[3].title, file.slides[3].groups.map(group => group.items.length)], ['哪一個是 18 的因數？', 'sort', '分類練習', [2, 2]]);
  // The question was only in the wrong place.
  done = await say(WEB, [[deckMade([cover, plainPoints, { ...quiz, text: '下面哪一個數是 18 的因數？' }, plainPoints, cover])], '好了。'], T, true);
  ({ file } = await preview(done.files[0].id)); assert.equal(file.slides[2].title, '下面哪一個數是 18 的因數？'); assert.equal(asked.length, 3, 'made, answered, read through');
  // Told of it three times, the AI still leaves it: the slide goes, and the teacher is told.
  done = await say(WEB, [[deckMade([cover, plainPoints, quiz, plainPoints, cover])], '好了。', '好了。', '好了。', '好了。'], T, true);
  ({ file } = await preview(done.files[0].id)); assert.ok(!file.slides.some(slide => slide.layout === 'quiz')); assert.deepEqual(file.problems, []); assert.equal(done.end.check, undefined);
  assert.match(done.text, /「小試身手 ①」 有錯而未能改正，平台已把它移走/);
});

test('a quantity is drawn by the platform, never by the AI that paints', async () => {
  drew.length = 0;
  const stars = { layout: 'picture', title: '12 顆星星排成 3 排，每排 4 顆' };
  const done = await say('做一份互動簡報介紹因數，要有插圖，你決定就可以', [[deckMade([{ ...cover, draw: 'a cheerful owl teacher in a library' }, { ...stars, draw: 'three rows of four golden stars' }, plainPoints])],
    body => [['change_web_slides', { file: made(body), replace: [{ number: 2, layout: 'picture', title: stars.title, figure: { kind: 'array', rows: 3, columns: 3, emoji: '⭐' } }] }]],
    body => [['change_web_slides', { file: made(body), replace: [{ number: 2, figure: { kind: 'array', rows: 3, columns: 4, emoji: '⭐' } }] }]], '好了。'], T, true);
  assert.equal(drew.length, 1); assert.match(drew[0].prompt, /owl/); assert.match(results(asked[1]).at(-1), /第 2 張的 draw 要表示數量/); assert.match(results(asked[2]).at(-1), /3 排，每排 3 個（共 9 個），和這一張的文字不符/);
  const page = (await preview(done.files[0].id)).html; assert.equal(page.match(/<text[^>]*>⭐<\/text>/g).length, 12); assert.match(page, /aria-label="3 排，每排 4 個"/); assert.equal(done.end.check, undefined);
});

test('the look of the pictures is asked for, kept to, and stays with the file', async () => {
  const open = async text => (await say(text, [], T, true)).end.ask?.questions;
  assert.deepEqual(await open('做一份 8 頁的互動簡報介紹海洋，小四，用星夜風格，要有插圖'), ['brush', 'games']);
  assert.deepEqual(await open('做一份 8 頁的互動簡報介紹海洋，小四，要有水彩風格的插圖'), ['style', 'games']);
  assert.ok(!(await open('做一份互動簡報介紹海洋，不要插圖')).includes('brush'));
  const two = () => [deckMade([{ layout: 'cover', title: '海洋', draw: 'a blue whale' }, { layout: 'points', title: '鯨魚', points: ['最大的動物'], draw: 'a diver' }])];
  drew.length = directed.length = 0;
  let first = await say('做一份 8 頁的互動簡報介紹海洋，小四，用星夜風格，要有插圖', [], T, true);
  const done = await say({ chat: first.id, text: '圖片用黏土模型風格', wish: { format: 'web', brush: 'clay' } }, [two(), '好了。'], T, true);
  assert.match(asked[0].messages.at(-1).content, /插圖的畫風是「黏土模型」/); assert.equal(directed.length, 1); assert.match(directed[0], /1\. a blue whale\n2\. a diver/);
  assert.equal(drew.length, 2); for (const { prompt } of drew) { assert.match(prompt, /^a [\s\S]*soft morning light\. Style: handmade clay/); assert.doesNotMatch(prompt, /night-time/); }
  // Another picture for the same file later on looks the same; a change of look does not follow the old one.
  drew.length = 0;
  await say({ chat: first.id, text: '第 2 頁要重畫插圖' }, [[['change_web_slides', { replace: [{ number: 2, draw: 'a happy crab' }] }]], '好了。'], T, true);
  assert.match(drew[0].prompt, /handmade clay/); assert.equal(drew[0].like, true);
  await say({ chat: first.id, text: '把插圖改成水彩風格' }, [[['change_web_slides', { replace: [{ number: 1, draw: 'a blue whale' }] }]], '好了。'], T, true);
  assert.match(drew[1].prompt, /watercolour/); assert.equal(drew[1].like, false);
  const id = done.files[0].id; assert.equal((await preview(id)).file.brush, 'story');
  await call(T, `/api/ai-chat/files/${id}/draw`, 'POST', { slide: 1, description: 'a crab', brush: 'real' }); assert.match(drew[2].prompt, /editorial photograph/); assert.equal(drew[2].like, false);
  // Typed instead of chosen: one word is enough.
  first = await say('做一份 8 頁的互動簡報介紹海洋，小四，用星夜風格', [], T, true); drew.length = 0;
  await say({ chat: first.id, text: '水墨' }, [two(), '好了。'], T, true); assert.equal(drew.length, 2); assert.match(drew[0].prompt, /ink-wash/);
});

test('a picture that went wrong is drawn once more, and never by the dear model', async () => {
  drew.length = judged.length = 0; verdicts = ['{"ok":false,"fix":"an owl with two wings and two feet"}', '{"ok":true}'];
  // (Made again as a whole, with the same pictures, it keeps their look.)
  const slides = [{ layout: 'cover', title: '貓頭鷹', draw: 'an owl' }, { layout: 'points', title: '夜行', points: ['晚上覓食'], draw: 'a mouse' }], ask = '做一份互動簡報介紹貓頭鷹，要有插圖，你決定就可以';
  const done = await say(ask, [[deckMade(slides)], '好了。'], T, true);
  assert.equal(drew.length, 3); assert.match(drew[1].prompt, /Most important: an owl with two wings/); assert.equal(judged.length, 2); assert.match(judged[0][1].image_url.url, /^data:image\/jpeg;base64,/); assert.equal((await preview(done.files[0].id)).file.slides.filter(slide => slide.picture).length, 2);
  const again = await say('做一份互動簡報介紹貓頭鷹，要有水彩插圖，你決定就可以', [[deckMade(slides)], [deckMade(slides)], '好了。'], T, true); assert.equal((await preview(again.files[0].id)).file.brush, 'story');
  drew.length = judged.length = 0;
  await say({ text: ask, art: 'klein9' }, [[deckMade(slides)], '好了。'], T, true); assert.deepEqual([drew.map(item => item.model), judged.length], [['flux-2-klein-9b', 'flux-2-klein-9b'], 0]);
});

test('a new presentation is read through once by the AI itself, which mends what no rule knows', async () => {
  const slides = [cover, plainPoints, { layout: 'quiz', title: '哪一個不是 12 的因數？', options: ['5', '7', '4'], answer: '5' }, { layout: 'section', title: '做得好' }];
  const done = await say(WEB.replace('5 頁', '4 頁'), [[deckMade(slides)], '簡報已做好，共 4 張。', body => [['change_web_slides', { file: made(body), replace: [{ number: 3, options: ['5', '3', '4'] }] }]], '完成'], T, true);
  const read = asked[2].messages.at(-1).content;
  assert.match(asked[0].messages.at(-1).content, /好簡報的標準/); assert.match(read, /逐頁讀一次[\s\S]*"number":3[^\n]*"7"/);
  const { file } = await preview(done.files[0].id); assert.deepEqual(file.slides[2].options, ['5', '3', '4']);
  assert.deepEqual([done.text, done.end.cut, asked.length], ['簡報已做好，共 4 張。', '', 4], 'the teacher hears nothing of the reading');
  // The AI goes silent while reading: what was made stands.
  const cut = await say(WEB.replace('5 頁', '4 頁'), [[deckMade(slides)], '簡報已做好。', { refuse: 3036 }, { refuse: 3036 }, { refuse: 3036 }, { refuse: 3036 }], T, true);
  assert.deepEqual([cut.files.length, cut.text, cut.end.done], [1, '簡報已做好。', true], JSON.stringify(cut.end));
  // A small change is not read through.
  await say({ chat: done.id, text: '把第 1 頁標題改為因數大冒險' }, [[['change_web_slides', { replace: [{ number: 1, title: '因數大冒險' }] }]], '改好了。'], T, true); assert.equal(asked.length, 2);
});

test('rich Word documents support boxes, grids, merged tables, figures, landscape, and codemode assembly', async () => {
  // 1. Rich structured blocks including 2-col worksheet grid with blank/grid boxes, choices, merged table, divider, and embedded figure PNG.
  const richDoc = {
    filename: '小三減法退位工作紙',
    title: '小學三年級 數學科工作紙：減法退位',
    subtitle: '課題：三位數退位減法',
    header: '杯澳公立學校　小三數學科',
    footer: '小三數學工作紙',
    blocks: [
      { type: 'info', items: ['姓名：__________', '班別：______', '日期：__________', '成績：____ / 100'] },
      { type: 'callout', title: '作答說明', text: '在橫線上寫出答案，並在下方的空白框列出直式計算步驟。', tone: 'info' },
      { type: 'figure', figure: { kind: 'fraction', parts: 4, shaded: 3, shape: 'bar' }, caption: '圖一：四分之三' },
      {
        type: 'grid', columns: 2, items: [
          { text: '1. 452 − 128 = ________', box: { label: '直式計算', lines: 5 } },
          { text: '2. 637 − 284 = ________', box: { label: '直式計算', style: 'grid', rows: 4, cols: 5, cells: [['', '', '6', '3', '7']] } },
          { text: '3. 541 − 275 = ________', box: { label: '直式計算', lines: 5, border: 'dashed' } },
          { text: '4. 724 − 359 = ________', box: { style: 'lined', lines: 3 } },
        ],
      },
      { type: 'choices', columns: 2, checkbox: true, items: ['A. 已檢查退位', 'B. 已核對數位對齊'] },
      { type: 'divider', style: 'dashed', label: '✂ 沿虛線剪下' },
      { type: 'page' },
      { type: 'heading', level: 2, text: '答案（老師用）' },
      {
        type: 'table', columns: ['題號', '算式與答案', '重點'],
        rows: [
          ['1', '452 − 128 = 324', { text: '個位退位', rowSpan: 2, align: 'center', fill: 'EEF4F2' }],
          ['2', '637 − 284 = 353'],
          ['3', '541 − 275 = 266', '連續退位'],
          ['4', '724 − 359 = 365', '連續退位'],
          [{ text: '共 4 題', colSpan: 3, align: 'right', bold: true }],
        ],
      },
    ],
  };
  const done = await say('為小三數學科做一張工作紙，課題是減法退位，帶空白框做直式計算，共4題，附答案，Word 檔', [[['make_document', richDoc]], '已做好小三減法退位工作紙。', '完成']);
  assert.match(asked[0].messages.at(-1).content, /技能 documents 的做法/);
  assert.deepEqual([done.end.done, done.end.check, done.files.length, done.text], [true, undefined, 1, '已做好小三減法退位工作紙。'], JSON.stringify(results(asked[1])));
  assert.match(results(asked[1]).at(-1), /平台已核算 4 條算式，全部正確/);
  const { id } = done.files[0];
  const seen = await preview(id);
  assert.match(seen.html, /class="doc-info"/);
  assert.match(seen.html, /class="doc-callout tone-info"/);
  assert.match(seen.html, /class="doc-grid"/);
  assert.match(seen.html, /class="doc-box border-solid"/);
  assert.match(seen.html, /class="doc-sqgrid"/);
  assert.match(seen.html, /class="doc-fig"[\s\S]*<svg/);
  assert.match(seen.html, /colspan="3"/);
  assert.match(seen.html, /rowspan="2"/);
  const zip = await JSZip.loadAsync(Buffer.from(await (await raw(T, `/api/ai-chat/files/${id}`)).arrayBuffer()));
  const xml = await zip.file('word/document.xml').async('string');
  assert.match(xml, /<w:trHeight[^>]*w:val="2100"/, 'blank box has real row height');
  assert.match(xml, /<w:gridSpan w:val="3"/, 'table supports colSpan');
  assert.match(xml, /<w:vMerge/, 'table supports rowSpan');
  assert.ok(Object.keys(zip.files).some(name => /^word\/media\/image\d+\.png$/i.test(name)), 'figure SVG is rasterised and embedded as PNG in docx');
  assert.ok(zip.file('word/header1.xml'), 'header is written to docx');

  // 2. Landscape wide table + programmatic codemode assembly of Word blocks.
  const script = `const rows = Array.from({length: 3}, (_, i) => [String(i+1), '項目'+(i+1), '1', '2', '3', '4', '5', '6', '7', '8']); return await tools.make_document({ filename: '橫向時間表', title: '橫向時間表', orientation: 'landscape', blocks: [{ type: 'table', columns: ['號','項目','一','二','三','四','五','六','七','八'], rows }] });`;
  const wide = await say('做一份 10 欄橫向時間表 Word 檔', [[['codemode', { code: script }]], '已做好橫向時間表。', '完成']);
  assert.deepEqual([wide.files.length, wide.end.check], [1, undefined]);
  const wZip = await JSZip.loadAsync(Buffer.from(await (await raw(T, `/api/ai-chat/files/${wide.files[0].id}`)).arrayBuffer()));
  assert.match(await wZip.file('word/document.xml').async('string'), /w:orient="landscape"/);
});

test('Word auto-repair fixes <br> fake boxes, validation catches missing boxes/answers/dupes, and AI self-review mends topic faults', async () => {
  // 1. Reproduce the exact screenshot failure: Markdown 1-col table with <br><br><br><br><br> + standalone write line under "=".
  const brokenMd = '姓名：____ 班別：____\n\n1. 452 - 128 = \n\n__________\n\n| 直式計算框 |\n| --- |\n| <br><br><br><br><br> |\n\n---\n\n## 答案（老師用）\n\n1. 324（個位退位）';
  const mended = await say('做一張減法工作紙帶空白框，附答案，Word 檔', [[['make_document', { filename: '減法', title: '減法工作紙', content: brokenMd }]], '已做好。', '完成']);
  assert.equal(mended.end.check, undefined, JSON.stringify(results(asked[1])));
  assert.match(results(asked[1]).at(-1), /平台已把單欄空白表格改為真正的空白作答框/);
  assert.match(results(asked[1]).at(-1), /平台已核算 1 條算式，全部正確/);
  const html = (await preview(mended.files[0].id)).html;
  assert.doesNotMatch(html, /&lt;br&gt;|<br><br>/, 'no literal <br> printed');
  assert.match(html, /class="doc-box border-solid"/, 'converted into real box');
  assert.match(html, /452 - 128 = __________/, 'inline blank merged onto equation');
  const mZip = await JSZip.loadAsync(Buffer.from(await (await raw(T, `/api/ai-chat/files/${mended.files[0].id}`)).arrayBuffer()));
  const mXml = await mZip.file('word/document.xml').async('string');
  assert.doesNotMatch(mXml, /&lt;br&gt;|DFEEEC/, 'no literal <br> or teal table header on box');
  assert.match(mXml, /<w:trHeight/);

  // 2. Hard validation blocks missing box, missing answer key, wrong count, duplicates, and wrong math inside blocks.
  const badBlocks = {
    filename: '減法練習', title: '小三減法退位',
    blocks: [
      { type: 'item', mark: '1.', text: '452 - 128 = ________' },
      { type: 'item', mark: '2.', text: '452 - 128 = ________' },
      { type: 'text', text: '<table><tr><td>raw</td></tr></table>' },
    ],
  };
  const goodWithTopicSlip = {
    filename: '減法練習', title: '小三減法退位',
    blocks: [
      { type: 'info', items: ['姓名：________', '班別：____'] },
      {
        type: 'grid', columns: 2, items: [
          { text: '1. 452 − 128 = ________', box: { label: '直式計算', lines: 5 } },
          { text: '2. 654 − 123 = ________', box: { label: '直式計算', lines: 5 } },
          { text: '3. 541 − 275 = ________', box: { label: '直式計算', lines: 5 } },
        ],
      },
      { type: 'page' },
      { type: 'heading', level: 2, text: '答案（老師用）' },
      { type: 'item', mark: '1.', text: '324' },
      { type: 'item', mark: '2.', text: '531' },
      { type: 'item', mark: '3.', text: '266' },
    ],
  };
  const reviewedFix = {
    ...goodWithTopicSlip,
    blocks: goodWithTopicSlip.blocks.map(b => (b.type === 'grid' ? { ...b, items: b.items.map((it, idx) => (idx === 1 ? { text: '2. 634 − 289 = ________', box: { label: '直式計算', lines: 5 } } : it)) } : b.mark === '2.' ? { type: 'item', mark: '2.', text: '345' } : b)),
  };
  const checked = await say('為小三做一張減法退位工作紙，帶空白框，共3題，附答案，Word 檔', [
    [['make_document', badBlocks]],
    [['make_document', goodWithTopicSlip]],
    '已為你做好 3 題小三減法退位工作紙。',
    body => [['make_document', { file: made(body), ...reviewedFix }]],
    '完成',
  ]);
  const firstToolOut = results(asked[1]).at(-1);
  assert.match(firstToolOut, /HTML 標籤/);
  assert.match(firstToolOut, /空白框/);
  assert.match(firstToolOut, /缺少答案/);
  assert.match(firstToolOut, /要求 3 題，但題目部分目前有 2 題/);
  assert.match(firstToolOut, /題目重複/);
  // Self-review ran silently after the teacher-facing reply and replaced non-borrowing 654-123 with 634-289!
  assert.match(asked[3].messages.at(-1).content, /逐項檢查以下的現有內容/);
  assert.deepEqual([checked.text, checked.end.check, checked.files[0].version], ['已為你做好 3 題小三減法退位工作紙。', undefined, 3]);
  const finalHtml = (await preview(checked.files[0].id)).html;
  assert.match(finalHtml, /634 − 289/);
  assert.doesNotMatch(finalHtml, /654 − 123/);
});
