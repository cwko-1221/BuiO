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

const asked = [];
let replies = [], cloud, child, dir, file, base, T, U, S, log = '';
/** A reply is words, or a list of [tool, arguments], or a function of the request that gives either. */
before(async () => {
  cloud = http.createServer((req, res) => {
    let raw = '';
    req.on('data', part => { raw += part; });
    req.on('end', async () => {
      const body = JSON.parse(raw);
      asked.push({ model: req.url.split('/').pop(), ...body });
      const next = replies.shift(), reply = typeof next === 'function' ? await next(body) : next ?? '完成。';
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
  const noExtraAccounts = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [[`CLOUDFLARE_ACCOUNT_ID${i + 2}`, ''], [`CLOUDFLARE_AI_TOKEN${i + 2}`, ''], [`CLOUDFLARE_ACCOUNT_NAME${i + 2}`, '']]).flat().concat([['CLOUDFLARE_ACCOUNT_NAME', '']]));
  child = spawn(process.execPath, ['server.js'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: port, BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', NODE_ENV: 'test', SESSION_SECRET: 'ai-work-test', GOOGLE_CREDENTIALS_JSON: '',
    ...noExtraAccounts, CLOUDFLARE_ACCOUNT_ID: 'acct', CLOUDFLARE_AI_TOKEN: 'secret-token', CLOUDFLARE_AI_BASE_URL: `http://127.0.0.1:${cloud.address().port}`, CLOUDFLARE_AI_TEXT_MODEL: '', CLOUDFLARE_AI_READ_MODEL: '' } });
  for (const stream of [child.stdout, child.stderr]) stream.on('data', part => { log += part; });
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`${base}/health/live`)).ok) break; } catch { /* starting */ } await wait(100); }
  const login = async id => (await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentId: id, password: 'fixture-password' }) })).headers.getSetCookie().map(item => item.split(';')[0]).join('; ');
  [T, U, S] = [await login('T1'), await login('T2'), await login('S1000001')];
});
after(() => { child?.kill(); cloud?.closeAllConnections(); cloud?.close(); fs.rmSync(dir, { recursive: true, force: true }); });

const raw = (cookie, url, method = 'GET', body) => fetch(`${base}${url}`, { method, redirect: 'manual', headers: { cookie, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
const call = async (...args) => { const response = await raw(...args); return { status: response.status, ...await response.json().catch(() => ({})) }; };
async function say(body, given = [], cookie = T) {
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
  // Busy for a moment is no reason to give up; an empty request is explained to the AI.
  const blip = await say({ text: '寫一句鼓勵說話', model: 'gemma' }, [{ refuse: 3040 }, [['make_slides', {}]], '加油！']);
  assert.deepEqual([blip.text, asked.length], ['加油！', 3]); assert.match(results(asked[2]).at(-1), /讀不到/);
  const used = await say('做一份 PPT', [{ refuse: 4006 }, { refuse: 4006 }, { refuse: 4006 }]);
  assert.equal(used.end.error, 'AI_QUOTA');
  assert.equal((await say('做一份 PPT', [[['make_slides', { filename: 'z', title: 'z', slides: [{ layout: 'title', title: '開始' }] }]], '好'])).files.length, 1, 'the next piece of work begins afresh');
});

test('an answer asked for again replaces the file it made', async () => {
  const deck = title => [['make_slides', { filename: title, title, slides: [{ layout: 'title', title }] }]];
  const first = await say('做一份 PPT', [deck('甲'), '好']);
  const second = await say({ chat: first.id, again: true }, [deck('乙'), '好了']);
  assert.deepEqual([(await raw(T, `/api/ai-chat/files/${first.files[0].id}`)).status, (await raw(T, `/api/ai-chat/files/${second.files[0].id}`)).status], [404, 200]);
  assert.equal((await kept(first.id)).chat.messages.length, 2);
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
  assert.equal(seen.html, page); assert.match(page, /大文/); assert.doesNotMatch(page, /X00\d/); assert.match(page, /class="pixel"/); assert.match(page, /data-answer="0"/);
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
