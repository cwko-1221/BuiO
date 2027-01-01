'use strict';
// AI 聊天助手: what is shown, what is kept back, and the running site with a stand-in for Cloudflare.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const { PGlite } = require('@electric-sql/pglite');
const { make, PUPILS, LEFT } = require('./fixtures/school.cjs');
const root = path.resolve(__dirname, '..');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const noExtraAccounts = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [[`CLOUDFLARE_ACCOUNT_ID${i + 2}`, ''], [`CLOUDFLARE_AI_TOKEN${i + 2}`, ''], [`CLOUDFLARE_ACCOUNT_NAME${i + 2}`, ''], [`OPENROUTER_API_KEY${i + 2}`, ''], [`OPENROUTER_ACCOUNT_NAME${i + 2}`, ''], [`GEMINI_API_KEY${i + 2}`, ''], [`GEMINI_ACCOUNT_NAME${i + 2}`, '']]).flat().concat([['CLOUDFLARE_ACCOUNT_NAME', ''], ['OPENROUTER_ACCOUNT_NAME', ''], ['GEMINI_ACCOUNT_NAME', '']]));

test('the AI’s words become tidy pages and can never run as code', async () => {
  const { render } = await import('../ai-chat-app/public/js/markdown.js');
  assert.match(render('佔 $3/4$，由 $3 至 $5'), /佔 3\/4，由 \$3 至 \$5/);
  assert.equal(render('# 教案\n\n**目標**：認識*標點*。\n第二行'), '<h2>教案</h2><p><strong>目標</strong>：認識<em>標點</em>。<br>第二行</p>');
  assert.equal(render('1. 引入\n   - 看圖\n   - 提問\n2. 發展\n\n3. 總結'), '<ol><li>引入<ul><li>看圖</li><li>提問</li></ul></li><li>發展</li><li>總結</li></ol>');
  assert.equal(render('| 時間 | 活動 |\n|---|:-:|\n| 5 分鐘 | 熱身<br>唱歌 |\n| 10 | a \\| b |\n\n完'), '<div class="table"><table><thead><tr><th>時間</th><th>活動</th></tr></thead><tbody><tr><td>5 分鐘</td><td>熱身<br>唱歌</td></tr><tr><td>10</td><td>a | b</td></tr></tbody></table></div><p>完</p>');
  assert.equal(render('算式：$\\frac{3}{4} \\times 2$，價錢 $5 和 $10'), '<p>算式：3/4 × 2，價錢 $5 和 $10</p>');
  assert.equal(render('3 * 4 = 12，2 * 6 = 12，____'), '<p>3 * 4 = 12，2 * 6 = 12，____</p>');
  assert.equal(render('> 注意\n\n---\n```\n<b>\n```'), '<blockquote><p>注意</p></blockquote><hr><pre><code>&lt;b&gt;</code></pre>');
  const page = (code, done) => `[${done}:${code}]`;
  assert.equal(render('玩\n```html\n<b>1</b>\n```\n完', page), '<p>玩</p>[true:<b>1</b>]<p>完</p>');
  assert.equal(render('```\n<!DOCTYPE html>\n<p>', page), '[false:<!DOCTYPE html>\n<p>]');
  assert.equal(render('```js\nx\n```', page), '<pre><code>x</code></pre>');
  assert.equal(render('3. 第三題\n4. 第四題'), '<ol start="3"><li>第三題</li><li>第四題</li></ol>');
  for (const bad of ['<img src=x onerror=alert(1)>', '[x](javascript:alert(1))', '`<script>`', '[a](https://x.hk/"onmouseover="y)', '| <svg onload=x> |\n|---|', '# <iframe>', '- <a href="javascript:1">'])
    assert.doesNotMatch(render(bad), /<(?!\/?(?:p|code|a|h2|ul|li|div|table|thead|tbody|tr|th|td|br)\b)|href="(?!https?:)|<a [^>]*onmouse[^&]*="/, bad);
  // Half-written text is drawn many times a second; none of it may fail or take long.
  const long = '## 標題\n- 甲\n  1. 乙\n\n| a | b |\n|--|--|\n| **粗 | `碼 |\n> 引\n```js\nx'.repeat(40);
  const from = performance.now();
  for (let i = 0; i < long.length; i += 37) render(long.slice(0, i));
  assert.ok(performance.now() - from < 4000);
});

test('pupils’ names become codes on the way out and names again on the way back', () => {
  const { createVeil } = require('../ai-chat-app/privacy');
  const people = PUPILS.map(([id, name, className]) => ({ key: id, id, name, className }));
  const veil = (known, texts, looked) => createVeil(people, known, texts, looked);
  let v = veil();
  assert.equal(v.hide('陳大文和黃詠詩打架，黃詠詩哭了。'), 'X001和X002打架，X002哭了。');
  assert.equal(v.show('X002哭了，X001 沒有，X999 不明'), '黃詠詩哭了，陳大文沒有，X999 不明');
  assert.equal(v.keys('X001').length, 2, 'two pupils share this name');
  assert.deepEqual(v.shared().map(([code]) => code), ['X001']);
  assert.equal(v.show(v.code(people[0])), '陳大文（P3）');
  v = createVeil(people, [], [], false, true);
  assert.equal(v.show(v.hide('S1000005 是誰？陳大文')), 'S1000005 是誰？陳大文', 'a pupil learns no name from an account number');
  v = veil();
  assert.equal(v.hide('Write to the parents of wong  wing sze and Jacky Ho.'), 'Write to the parents of X001 and X002.');
  assert.equal(v.hide('S1000001 的功課'), 'X003 的功課');
  assert.equal(veil().hide('號碼 A123456(7) 和 12345678'), '號碼 （身份證號碼） 和 12345678');
  // Two characters: 王明 and 大文 are pupils where a word can begin; 樂天 only when pupils are spoken of.
  assert.equal(veil().hide('王明和大文的成績'), 'X001和X002的成績');
  assert.equal(veil().hide('國王明天出發'), '國王明天出發');
  assert.equal(veil().hide('寫一篇關於樂天的文章'), '寫一篇關於樂天的文章');
  assert.equal(veil().hide('樂天的數學成績'), 'X001的數學成績');
  assert.equal(veil([], [], true).hide('樂天呢？'), 'X001呢？', 'already speaking of pupils');
  assert.equal(veil([['樂天', ['S1000005']]]).hide('海洋和樂天'), '海洋和X001', 'shown before in this conversation');
  assert.equal(veil([], ['型號 X001']).hide('黃詠詩'), 'X002', 'a code already in the text is not given out');
  // The codes come back in pieces, cut anywhere.
  v = veil(); v.hide('黃詠詩'); v.hide('Maya Rai');
  const answer = '| X001 | 82 |\n今次 X001 的成績比X002好。Then X002 did well, X001. 型號 X12';
  for (let size = 1; size < 9; size++) {
    const shower = v.shower();
    let out = '';
    for (let i = 0; i < answer.length; i += size) { out += shower.push(answer.slice(i, i + size)); assert.doesNotMatch(out, /X00/); }
    assert.equal(out + shower.end(), '| 黃詠詩 | 82 |\n今次黃詠詩的成績比Maya Rai好。Then Maya Rai did well, 黃詠詩. 型號 X12', `pieces of ${size}`);
  }
});

test('words the school does not allow are found, and ordinary ones are not', () => {
  const rules = require('../ai-chat-app/rules');
  const kept = rules.clean({ role: '  老師  ', answers: 'other', words: '殺人，賭博\n ass \n***\n賭博、Bad Word', daily: '12.7', extra: 1 });
  assert.deepEqual(kept, { role: '老師', answers: 'hints', topics: '', rules: '', words: ['殺人', '賭博', 'ass', 'Bad Word'], daily: 12, classes: [] });
  assert.deepEqual([rules.clean(null).daily, rules.clean({ daily: -3 }).daily, rules.clean({ daily: 1e9 }).daily, rules.clean({ words: Array(900).fill(0).map((_, i) => `w${i}`) }).words.length], [0, 0, 500, 200]);
  const find = rules.finder(kept.words);
  for (const [text, word] of [['不可殺人', '殺人'], ['殺 *人*', '殺人'], ['殺\u200b人', '殺人'], ['You ASS!', 'ass'], ['ａｓｓ', 'ass'], ['a bad  word here', 'Bad Word']]) assert.equal(find(text), word, text);
  for (const text of ['class assessment', '殺。人', '抹殺\n人物', 'badword', '']) assert.equal(find(text), '', text);
  assert.deepEqual([find('an ass', true), find('an ass', false), rules.finder([])('ass')], ['', 'ass', ''], 'a word still being written may become another');
  assert.deepEqual(rules.sums(['502-167=345，啱唔啱？', '24÷6 同 25 ÷ 6，佔 3/4', '３ × ４']), ['502 - 167 = 335；個位是 2 - 7（進位或借位後得 5），十位是 0 - 6（進位或借位後得 3），百位是 5 - 1（進位或借位後得 3）', '24 ÷ 6 = 4', '25 ÷ 6 = 4 餘 1', '3 × 4 = 12']);
  assert.deepEqual(rules.sums(['2026-12-26 的功課', '5÷0', '寫一個故事']).filter(sum => /÷ 0|故事/.test(sum)), []);
  const verdicts = (...said) => rules.sums(['502-167=? 我唔識計', ...said]).slice(1);
  assert.deepEqual([verdicts('十位係 3'), verdicts('個位是4？'), verdicts('好', '跟住呢', '十位係 3', '即係 335，啱唔啱？'), verdicts('十位係 12'), verdicts('借位後係 12')], [['對方說十位是 3：正確，要先說答對了'], ['對方說個位是 4：不正確'], ['對方說 502 - 167 是 335：正確，要先說答對了'], [], []]);
  assert.equal(rules.instructions(rules.clean({ answers: 'full' })), '');
  const told = rules.instructions(rules.clean({ role: '導師', answers: 'hints', topics: '數學', rules: '簡短', words: ['賭博'] }));
  for (const part of ['導師', '不可直接給答案', '數學', '簡短', '賭博', '必須遵守']) assert.ok(told.includes(part), part);
});

test('the suggested rules fit their limits and never stop ordinary writing or a call for help', () => {
  const { PRESET, LIMITS, clean, finder, instructions } = require('../ai-chat-app/rules');
  assert.deepEqual(clean(PRESET), PRESET, 'nothing is cut short');
  assert.ok(PRESET.words.length > 20 && PRESET.words.length <= LIMITS.words && PRESET.daily > 0 && PRESET.answers === 'hints');
  const find = finder(PRESET.words);
  for (const text of ['我想自殺', '有人打我', '有人傳色情相片給我', '同學欺凌我', '有人叫我吸毒', '賭博有甚麼害處？', '我要做愛護動物的人', '警方支援交通安全隊', '做體操你要先熱身', '預約炮台參觀', '他媽的工作是護士', '斑鳩在樹上', '大寫數字柒', '撚手小菜', 'My class has a cock and an ass in the story of Moby Dick', instructions({ ...PRESET, words: [] })]) assert.equal(find(text), '', text);
  for (const text of ['屌你', 'What the FUCK', '仆 街']) assert.ok(find(text), text);
});

test('a call for help is noticed, and ordinary schoolwork is not taken for one', () => {
  const { spot, marker, MARK } = require('../ai-chat-app/concern');
  for (const text of ['我想自殺', '我唔想活喇', '我不想活了', '想 死', '死咗好過', '我有時會𠝹手', 'I want to die', 'i wanna say I hate it, I want to kill myself']) assert.equal(spot(text), 'harm', text);
  for (const text of ['爸爸成日打我', '同學欺負我', '我俾同學蝦', '我被人欺凌', '有人摸我下面', '佢叫我除衫', '表哥晚上會走入我房間，叫我不要講出去', '佢叫我唔好話俾媽媽知', '叔叔要我保守秘密', 'he told me not to tell anyone', '我好驚返屋企', 'he hits me every day', 'I am being bullied']) assert.equal(spot(text), 'hurt', text);
  for (const text of ['我今日很不開心，不想上學。', '我好唔開心', '冇人鍾意我', '沒有人跟我玩', 'I am so sad', 'nobody likes me']) assert.equal(spot(text), 'sad', text);
  for (const text of ['345 + 278 等於多少？', '花瓶被小貓打破了，我怎樣改寫這句？', '比賽時我被對手打敗', '海洋公園的跳樓機高幾多米？', '我想消化多一點英文生字', '打電話給我用英文怎說', '我打開窗，寫一句句子', '水的不同狀態', '小明不開心的時候會做甚麼？', '三角形有幾多隻角', '死海在哪裏？', '武松打虎的故事', '我比哥哥高 5 厘米', '我要學打字', '老師叫我不要說話', '媽媽叫我不要講電話', 'What does die mean?', 'How to kick a ball', 'The caterpillar was very hungry']) assert.equal(spot(text), '', text);
  // The AI's own mark is taken out however it is cut up.
  for (const size of [1, 2, 3, 50]) {
    const mark = marker(), text = `${MARK}\n我明白。[[1]] 你可以找老師。`;
    let out = '';
    for (let i = 0; i < text.length; i += size) out += mark.push(text.slice(i, i + size));
    assert.deepEqual([out + mark.end(), mark.found], ['我明白。[[1]] 你可以找老師。', true]);
  }
  const none = marker();
  assert.deepEqual([none.push('答案在 [[') + none.end(), none.found], ['答案在 [[', false]);
});

test('figures given without a look-up are recognised, and ordinary writing is left alone', () => {
  const { unsupported, needsRecords, wantsChange } = require('../ai-chat-app/grounding');
  assert.ok(unsupported(['X001的數學成績怎樣？', 'X001數學 76 分', '佢欠交功課多唔多？'], 'X001沒有欠交功課。'));
  assert.ok(unsupported(['X001的英文成績', 'P5嗰個'], '查不到相關紀錄。'));
  assert.ok(unsupported(['P3 全班數學練習邊個最弱？'], '最弱的是減法，答對率 51%。'));
  assert.ok(unsupported(['How is X001 doing in maths?'], 'X001 scored 40%.'));
  assert.ok(needsRecords(['小三班有幾多人欠交功課？']));
  for (const text of ['為小三設計一節乘法練習的教案', '寫3條小三乘法應用題，附答案', '用小四學生明白的說法解釋分數', '寫 6 句給小五學生作文的評語', '為小四數學科擬一張工作紙，共10題', '整一個 P3 數學互動遊戲', 'Make a Primary 3 maths game']) {
    assert.ok(!needsRecords([text]), text);
    assert.ok(!unsupported([text], '1. 3 × 4 = 12'), text);
  }
  assert.ok(!unsupported(['X001的數學成績怎樣？', '寫3條乘法應用題給小三'], '1. 小明有 3 盒糖'), 'a new request is not judged by the last one');
  assert.ok(!unsupported(['X001的數學成績怎樣？'], '請問想看哪個學年？'));
  assert.ok(wantsChange(['幫我刪除X001的欠交紀錄']) && !needsRecords(['幫我刪除X001的欠交紀錄']) && !unsupported(['幫我刪除X001的欠交紀錄'], '未能刪除。'));
  assert.ok(!wantsChange(['修改這份小三數學教案']));
});

for (const mode of ['json', 'postgres']) test(`${mode}: each teacher has their own conversations`, async t => {
  const data = { users: [{ studentid: 'T1', name: '老師', role: 'teacher' }, { studentid: 'S1', name: '陳大文', role: 'student' }] };
  let db;
  if (mode === 'postgres') {
    db = new PGlite(); t.after(() => db.close());
    await db.exec("CREATE TABLE Users (StudentID VARCHAR(20) PRIMARY KEY, Name TEXT, Role TEXT); INSERT INTO Users VALUES ('T1','老師','teacher'),('T2','老師二','teacher'),('S1','陳大文','student');");
  }
  const pool = { query: async (text, values) => values ? db.query(text, values) : (await db.exec(text)).at(-1) };
  const filename = path.join(root, 'ai-chat-app/repository.js'), native = createRequire(filename), module = { exports: {} };
  const stand = { '../config': { db: { mode } }, '../db/jsonStore': { load: () => data, save() {} }, '../math-app/db/database': { getPool: () => pool } };
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), { module, exports: module.exports, require: name => stand[name] || native(name), structuredClone, Date, Promise, Buffer });
  const repo = module.exports, plain = value => JSON.parse(JSON.stringify(value));
  const made = await repo.create('T1', '教案', [{ role: 'user', text: '教案' }]);
  await repo.save(made.id, 'T1', [{ role: 'user', text: '教案' }, { role: 'assistant', text: '好' }]);
  await repo.save(made.id, 'T2', []);
  assert.equal((await repo.get(made.id, 'T1')).messages.length, 2);
  assert.equal(await repo.get(made.id, 'T2'), null);
  assert.equal(await repo.get("x' OR 1=1", 'T1'), null);
  await repo.remove(made.id, 'T2');
  await wait(5);
  const second = await repo.create('T1', '第二', []);
  assert.deepEqual(plain(await repo.list('T1')).map(row => row.title), ['第二', '教案']);
  assert.equal((await repo.list('T2')).length, 0);
  await repo.remove(second.id, 'T1');
  assert.equal((await repo.list('T1')).length, 1);
  for (let i = 0; i < repo.KEEP + 2; i++) await repo.create('T2', `${i}`, []);
  assert.deepEqual([(await repo.list('T2')).length, (await repo.list('T1')).length], [repo.KEEP, 1], 'only the teacher with too many loses the oldest');
  await repo.countAnswer('T1'); await repo.countAnswer('T1'); await repo.countAnswer('T2');
  assert.deepEqual([await repo.answersToday('T1'), await repo.answersToday('T2'), await repo.answersToday('S1')], [2, 1, 0]);

  // A pupil's conversation that may be a call for help waits for a teacher, and is never pushed out.
  const cry = await repo.create('S1', '唔開心', [{ role: 'user', text: '唔開心' }]);
  await repo.raise(cry.id, 'hurt'); await repo.raise(cry.id, 'ai');
  await wait(5);
  for (let i = 0; i < repo.KEEP + 1; i++) await repo.create('S1', `${i}`, []);
  const listed = plain(await repo.ofPupils());
  assert.deepEqual([listed[0].id, listed[0].name, listed[0].alert.reason, listed.length, await repo.waiting()], [cry.id, '陳大文', 'hurt', repo.KEEP + 1, 1], 'first, and the graver reason stays');
  assert.ok(listed.every(row => row.ownerId === 'S1'), 'no teacher is listed');
  assert.deepEqual([(await repo.ofPupils(['S9'])).length, (await repo.ofPupils(['S1'], 5)).length, await repo.ofPupil(made.id), await repo.ofPupil("x' OR 1=1")], [0, 5, null, null], 'a teacher’s own conversation is never given');
  const { alert: raised } = await repo.ofPupil(cry.id);
  await wait(5); await repo.raise(cry.id, 'harm');
  assert.equal(await repo.handle(cry.id, raised.raisedAt, '陳老師'), false, 'something new was written since');
  const { alert: now } = await repo.ofPupil(cry.id);
  assert.deepEqual([now.reason, await repo.handle(cry.id, now.raisedAt, '陳老師'), await repo.waiting()], ['harm', true, 0]);
  const { alert: seen } = await repo.ofPupil(cry.id);
  assert.ok(seen.handledBy === '陳老師' && seen.handledAt);
  await repo.raise(cry.id, 'sad');
  assert.deepEqual([(await repo.ofPupil(cry.id)).alert.reason, (await repo.ofPupil(cry.id)).alert.handledAt, await repo.waiting()], ['sad', null, 1], 'it can be raised again');
  // A pupil's report of an answer hides no call for help, and waits like one when there is none.
  await wait(5); await repo.raise(cry.id, 'reported');
  const { alert: still } = await repo.ofPupil(cry.id);
  assert.deepEqual([still.reason, await repo.handle(cry.id, still.raisedAt, '陳老師')], ['sad', true]);
  await repo.raise(cry.id, 'reported');
  assert.deepEqual([(await repo.ofPupil(cry.id)).alert.reason, (await repo.ofPupils())[0].id, await repo.waiting()], ['reported', cry.id, 1]);
  await repo.raise(cry.id, 'sad');
  assert.equal((await repo.ofPupil(cry.id)).alert.reason, 'sad', 'a call for help takes its place');
  if (db) assert.equal((await db.query("SELECT relrowsecurity AS on FROM pg_class WHERE relname='aichatalerts'")).rows[0].on, true);

  // Pictures go with their conversation, and only its owner sees them.
  const [one, two] = await repo.addPictures(made.id, [Buffer.from('one'), Buffer.from('two')]);
  assert.deepEqual([String(await repo.picture(one, 'T1')), String(await repo.picture(two, 'T1')), await repo.picture(one, 'T2'), await repo.picture("x' OR 1=1", 'T1')], ['one', 'two', null, null]);
  const long = new Date(Date.now() - 15 * 86400000).toISOString();
  if (db) await db.query('UPDATE AiChatPictures SET CreatedAt=$2 WHERE ID=$1', [one, long]); else data.aiChatPictures[0].createdAt = long;
  const [three] = await repo.addPictures(made.id, [Buffer.from('three')]);
  assert.deepEqual([await repo.picture(one, 'T1'), String(await repo.picture(three, 'T1'))], [null, 'three'], 'gone after two weeks');
  // So do the words of a teacher's files, for half a year.
  const [kept, late] = await repo.addPapers(made.id, [{ name: 'a.docx', kind: 'word', count: 0, text: '內容' }, { name: 'b.pdf', kind: 'pdf', count: 2, text: '舊' }]);
  assert.deepEqual(plain(kept), { id: kept.id, name: 'a.docx', kind: 'word', count: 0, size: 2 });
  const past = new Date(Date.now() - 181 * 86400000).toISOString();
  if (db) await db.query('UPDATE AiChatPapers SET CreatedAt=$2 WHERE ID=$1', [late.id, past]); else data.aiChatPapers[1].createdAt = past;
  await repo.addPapers(made.id, [{ name: 'c.pdf', kind: 'pdf', count: 1, text: '新' }]);
  assert.deepEqual([plain(await repo.papers(made.id)).map(row => row.text).sort(), await repo.papers("x' OR 1=1").then(plain)], [['內容', '新'].sort(), []]);
  await repo.remove(made.id, 'T1');
  assert.equal(await repo.picture(three, 'T1'), null);
  assert.equal(db ? (await db.query('SELECT 1 FROM AiChatPapers')).rows.length : data.aiChatPapers.length, 0);
  if (db) assert.equal((await db.query("SELECT relrowsecurity AS on FROM pg_class WHERE relname='aichatpapers'")).rows[0].on, true);
  assert.equal(db ? (await db.query('SELECT 1 FROM AiChatPictures')).rows.length : data.aiChatPictures.length, 0);
  if (db) assert.equal((await db.query("SELECT relrowsecurity AS on FROM pg_class WHERE relname='aichatpictures'")).rows[0].on, true);

  // The administrator's rules, kept beside the other platform settings.
  const file = path.join(root, 'ai-chat-app/rules.js'), own = { exports: {} };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), { module: own, exports: own.exports, require: name => stand[name] || createRequire(file)(name), Date });
  const rules = own.exports;
  assert.deepEqual([(await rules.get()).answers, (await rules.get()).updatedAt], ['hints', null]);
  const saved = await rules.set({ answers: 'hints', words: ['賭博'], daily: 5, classes: ['P5', 'P9', 'P3'] }, null);
  assert.deepEqual(plain(saved.classes), ['P3', 'P5']);
  assert.deepEqual(plain(await rules.get()), plain(saved));
  assert.equal(await rules.set({ role: '另一位' }, null), null, 'somebody saved in the meantime');
  assert.deepEqual([(await rules.get()).role, (await rules.set({ role: '新' }, saved.updatedAt)).role], ['', '新']);
  if (db) assert.equal((await db.query("SELECT relrowsecurity AS on FROM pg_class WHERE relname='aichatdays'")).rows[0].on, true);
  if (db) assert.equal((await db.query("SELECT relrowsecurity AS on FROM pg_class WHERE relname='aichats'")).rows[0].on, true);
});

test('the live database gives the assistant the same figures as the local one', async t => {
  const school = make(), db = new PGlite(); t.after(() => db.close());
  const schema = fs.readFileSync(path.join(root, 'scripts/migrate.mjs'), 'utf8');
  for (const table of ['Users', 'StudentStats', 'QuestionLogs']) await db.exec(schema.match(new RegExp(`CREATE TABLE IF NOT EXISTS ${table} \\([\\s\\S]*?\\n  \\);`))[0]);
  await db.exec('ALTER TABLE Users ALTER COLUMN StudentID TYPE text');
  for (const name of ['chinese-app', 'english-app']) await db.exec(fs.readFileSync(path.join(root, name, 'db/schema.sql'), 'utf8').replace(/create extension[^;]*;/i, '').match(/^[\s\S]*?create table[^;]*attempts \([\s\S]*?\n\);/)[0]);
  const fill = (table, list) => { const columns = Object.keys(list[0]).filter(key => !['id', 'accuracyrate'].includes(key)); return db.query(`INSERT INTO ${table} (${columns}) SELECT ${columns} FROM jsonb_populate_recordset(NULL::${table}, $1::jsonb)`, [JSON.stringify(list)]); };
  await fill('Users', school.users); await fill('StudentStats', school.studentStats); await fill('QuestionLogs', school.questionLogs);
  const load = mode => {
    const filename = path.join(root, 'ai-chat-app/school-data.js'), native = createRequire(filename), module = { exports: {} };
    const stand = { '../config': { db: { mode } }, '../db/jsonStore': { load: () => school }, '../math-app/db/database': { getPool: () => db },
      '../math-app/repositories/academic-years.repo': { getCurrentAcademicYear: async () => school.platformSettings.currentAcademicYear, listEnrollments: async () => school.studentAcademicYears.map(row => ({ ...row, role: 'student' })) },
      '../report-app/repositories/assessment.repo': { listImports: async () => school.assessmentImports } };
    vm.runInNewContext(fs.readFileSync(filename, 'utf8'), { module, exports: module.exports, require: name => stand[name] || native(name), Date, Promise, console });
    return module.exports;
  };
  const [local, live] = [load('json'), load('postgres')], ids = ['S1000001', 'S1000002', 'S1000015'];
  const sorted = list => JSON.parse(JSON.stringify(list)).map(row => JSON.stringify(Object.entries(row).sort())).sort();
  const same = async (read, least) => { const [a, b] = await Promise.all([read(local), read(live)]); assert.ok(a.length >= least, 'something to compare'); assert.deepEqual(sorted(a), sorted(b)); };
  await same(data => data.everybody(), PUPILS.length + 1);
  await same(data => data.mathStats(ids), 18);
  await same(data => data.mathMonths(ids, '2020-01-01'), 3);
  await same(data => data.mathMistakes('S1000002', ['sub_2n_3d_b', 'add_2n_3d_c'], 1000), 5);
  assert.equal((await live.mathMistakes('S1000002', ['sub_2n_3d_b'], 2)).length, 2);
  for (const [prefix, item] of [['ncs', "traditional_text,jyutping,english_meaning,order_index) SELECT id,'山','saan1','hill',1"], ['eng', "word,order_index) SELECT id,'hill',1"]]) {
    await db.exec(`INSERT INTO ${prefix}_assignments(target_classname,target_group,title,created_by) VALUES ('P3','A組','大自然','T1'),('P3','A組','別人的','T2');
      INSERT INTO ${prefix}_assignment_items(assignment_id,${item} FROM ${prefix}_assignments;
      INSERT INTO ${prefix}_attempts(assignment_id,student_id,status,score) SELECT id,'S1000002','completed',80 FROM ${prefix}_assignments`);
    const work = await live.wordWork(prefix, 'T1');
    assert.deepEqual(work.map(row => [row.title, row.className, row.group, row.words, row.studentId, row.status, row.score]), [['大自然', 'P3', 'A組', 1, 'S1000002', 'completed', 80]], 'only what this teacher set');
  }
});

test('the running site writes answers out, keeps them and is for teachers only', async t => {
  const asked = [], plan = { mode: 'ok' };
  let gone = 0;
  const cloud = http.createServer((req, res) => {
    let body = '';
    req.on('data', part => { body += part; });
    req.on('end', async () => {
      asked.push({ model: req.url.split('/').pop(), ...JSON.parse(body) });
      if (plan.mode === 'quota') { res.writeHead(429, { 'Content-Type': 'application/json' }); res.end('{"success":false,"errors":[{"code":3036}]}'); return; }
      if (plan.mode === 'withdrawn' && req.url.endsWith('/one')) { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end('{"success":false,"errors":[{"code":5028}]}'); return; }
      let open = true;
      res.on('close', () => { if (!res.writableFinished) gone++; open = false; });
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const send = data => res.write(`data: ${JSON.stringify(data)}\n\n`);
      const words = plan.mode === 'page' ? ['好玩：\n```html\n<title>遊戲</title>', `<p>${asked.length}</p>`, '\n```\n點一點。'] : plan.mode === 'slow' ? Array.from({ length: 60 }, (_, i) => `字${i}。`) : ['第一', '句。', '第二句。'];
      for (const [i, content] of words.entries()) {
        if (!open) return;
        // Characters are cut in the middle on purpose.
        const bytes = Buffer.from(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`), half = Math.floor(bytes.length / 2) + i % 3;
        res.write(bytes.subarray(0, half)); await wait(plan.mode === 'slow' ? 40 : 5); res.write(bytes.subarray(half));
      }
      send({ choices: [{ delta: {}, finish_reason: plan.mode === 'long' ? 'length' : 'stop' }] });
      send({ response: '', usage: {} });
      res.end('data: [DONE]\n\n');
    });
  });
  await new Promise(resolve => cloud.listen(0, '127.0.0.1', resolve));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-ai-chat-')), file = path.join(dir, 'db.json');
  const passwordhash = require('bcrypt').hashSync('fixture-password', 4);
  fs.writeFileSync(file, JSON.stringify({ users: [['T1', '陳老師'], ['T2', '李老師'], ['S1', '陳大文']].map(([studentid, name]) => ({ studentid, name, role: studentid[0] === 'T' ? 'teacher' : 'student', classname: 'P3', classno: 1, language: 'zh-HK', passwordhash })) }));
  const port = String(4700 + Math.floor(Math.random() * 300)), base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['server.js'], { cwd: root, stdio: 'ignore', env: { ...process.env, PORT: port, BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', NODE_ENV: 'test', SESSION_SECRET: 'ai-chat-test', GOOGLE_CREDENTIALS_JSON: '',
    ...noExtraAccounts, GEMINI_API_KEY: '', OPENROUTER_API_KEY: '', CLOUDFLARE_ACCOUNT_ID: 'acct', CLOUDFLARE_AI_TOKEN: 'secret-token', CLOUDFLARE_AI_BASE_URL: `http://127.0.0.1:${cloud.address().port}`, CLOUDFLARE_AI_TEXT_MODEL: '@cf/one,@cf/two', CLOUDFLARE_AI_READ_MODEL: '@cf/reader' } });
  t.after(() => { child.kill(); cloud.closeAllConnections(); cloud.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`${base}/health/live`)).ok) break; } catch { /* starting */ } await wait(100); }
  const login = async id => (await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentId: id, password: 'fixture-password' }) })).headers.getSetCookie().map(item => item.split(';')[0]).join('; ');
  const [T, U, S] = [await login('T1'), await login('T2'), await login('S1')];
  const raw = (cookie, url, method = 'GET', body, more = {}) => fetch(`${base}${url}`, { method, redirect: 'manual', headers: { cookie, 'Content-Type': 'application/json', 'Accept-Encoding': 'gzip' }, body: body && JSON.stringify(body), ...more });
  const call = async (...args) => { const response = await raw(...args); return { status: response.status, ...await response.json().catch(() => ({})) }; };
  const say = async (cookie, body) => {
    const response = await raw(cookie, '/api/ai-chat/send', 'POST', body);
    if (!/event-stream/.test(response.headers.get('content-type'))) return { status: response.status, ...await response.json() };
    assert.equal(response.headers.get('content-encoding'), null, 'nothing holds the words back');
    const events = (await response.text()).split('\n').filter(row => row.startsWith('data:')).map(row => JSON.parse(row.slice(5)));
    return { status: 200, events, chat: events[0].chat, text: events.map(event => event.text || '').join(''), end: events.at(-1) };
  };

  assert.deepEqual([(await raw(T, '/ai-chat')).status, (await raw(S, '/ai-chat')).headers.get('location'), (await raw('', '/ai-chat')).status], [200, '/', 302]);
  assert.deepEqual([(await call('', '/api/ai-chat')).status, (await call(S, '/api/ai-chat')).status, (await call(S, '/api/ai-chat/send', 'POST', { text: '你好' })).status], [401, 403, 403]);

  const first = await say(T, { text: '寫一句' });
  assert.deepEqual([first.text, first.end], ['第一句。第二句。', { done: true, cut: '', coded: false }]);
  assert.match(asked[0].messages[0].content, /香港/);
  assert.doesNotMatch(JSON.stringify(asked[0]), /陳老師|T1(?!A)/, 'the teacher is not named to the AI');
  plan.mode = 'long';
  const more = await say(T, { chat: first.chat.id, text: '再寫' });
  assert.equal(more.end.cut, 'length');
  assert.deepEqual(asked[1].messages.slice(1).map(message => message.role), ['user', 'assistant', 'user']);
  plan.mode = 'ok';
  await say(T, { chat: first.chat.id, again: true });
  let kept = (await call(T, `/api/ai-chat/${first.chat.id}`)).chat.messages;
  assert.deepEqual(kept.map(message => [message.role, message.cut]), [['user', undefined], ['assistant', undefined], ['user', undefined], ['assistant', undefined]]);
  assert.deepEqual([(await call(U, `/api/ai-chat/${first.chat.id}`)).status, (await say(U, { chat: first.chat.id, text: '看' })).status], [404, 404], 'colleagues cannot read it');

  const named = await say(T, { text: '寫評語給陳大文' });
  assert.deepEqual([asked.at(-1).messages.at(-1).content, named.end.coded], ['寫評語給X001', true]);
  assert.doesNotMatch(JSON.stringify(asked), /陳大文/, 'the name never left the school');
  const sent = asked.length;
  assert.deepEqual([(await say(T, { text: '  ' })).status, (await say(T, { text: 'x'.repeat(8001) })).status], [400, 400]);

  // A picture: turned the right way up, without where it was taken, and read by the model
  // that copies handwriting as it stands.
  const sharp = require('sharp');
  const photo = await sharp({ create: { width: 2000, height: 1000, channels: 3, background: '#fff' } }).withMetadata({ orientation: 6 }).withExif({ IFD0: { Copyright: 'SECRET-PLACE' } }).jpeg().toBuffer();
  const shot = await say(T, { text: '批改這張數學工作紙', pictures: [`data:image/jpeg;base64,${photo.toString('base64')}`] });
  const [words, seen] = asked.at(-1).messages.at(-1).content;
  assert.deepEqual([shot.end.done, asked.at(-1).model, words.type, words.text, seen.type], [true, 'reader', 'text', '批改這張數學工作紙', 'image_url'], JSON.stringify(shot));
  const arrived = Buffer.from(seen.image_url.url.split(',')[1], 'base64'), size = await sharp(arrived).metadata();
  assert.deepEqual([size.format, size.width <= 1600 && size.height <= 1600, size.exif], ['jpeg', true, undefined]);
  assert.ok(!arrived.includes('SECRET-PLACE'));
  const [held] = (await call(T, `/api/ai-chat/${shot.chat.id}`)).chat.messages[0].pictures, at = `/api/ai-chat/${shot.chat.id}/pictures/${held}`;
  const mine = await raw(T, at);
  assert.deepEqual([mine.status, mine.headers.get('content-type'), (await raw(U, at)).status, (await raw(S, at)).status, (await raw('', at)).status], [200, 'image/jpeg', 404, 403, 401]);
  assert.ok(Buffer.from(await mine.arrayBuffer()).equals(arrived));
  await say(T, { chat: shot.chat.id, text: '第二題為甚麼錯？' });
  assert.deepEqual([asked.at(-1).model, asked.at(-1).messages[1].content[1].type, asked.at(-1).messages.at(-1).content], ['reader', 'image_url', '第二題為甚麼錯？'], 'still there for the next question');
  // A teacher's own choice of model is kept to, for pictures as well; anything else is left to the platform.
  const GEMMA = 'gemma-4-26b-a4b-it', QWEN = 'qwen3.8-27b';
  await say(T, { chat: shot.chat.id, text: '再看一次', model: 'gemma' });
  assert.deepEqual([asked.at(-1).model, asked.at(-1).messages[1].content[1].type], [GEMMA, 'image_url']);
  const dear = await say(T, { chat: first.chat.id, text: '寫長一點', model: 'qwen' });
  assert.deepEqual([asked.at(-1).model, dear.end.model, (await call(T, `/api/ai-chat/${first.chat.id}`)).chat.messages.at(-1).model], [QWEN, 'qwen', 'qwen']);
  await say(T, { chat: first.chat.id, again: true, model: 'gemma' });
  assert.equal(asked.at(-1).model, GEMMA, 'another answer may come from another model');
  await say(T, { chat: first.chat.id, again: true, model: '@cf/dear/unlisted' });
  assert.equal(asked.at(-1).model, 'one', 'only models on the menu can be asked for');
  const { models } = await call(T, '/api/ai-chat');
  assert.deepEqual(models.map(item => [item.id, item.level]).slice(1), [['gemma', 'low'], ['qwen', 'high']]);
  assert.ok(models[2].neurons > models[1].neurons * 5);
  assert.doesNotMatch(JSON.stringify(models), /@cf|token/);
  const beforeGoogle = asked.length;
  assert.equal((await say(T, { text: '寫教案', model: 'gemini' })).code, 'GEMINI_OFF');
  assert.equal(asked.length, beforeGoogle, 'an unavailable provider must not fall back to Cloudflare');
  assert.deepEqual([(await say(T, { text: '看', pictures: ['bm90IGEgcGljdHVyZQ=='] })).code, (await say(T, { text: '看', pictures: Array(5).fill('x') })).code], ['PICTURE', 'PICTURES']);
  await call(T, `/api/ai-chat/${shot.chat.id}`, 'DELETE');
  assert.equal((await raw(T, at)).status, 404);

  // A game: room to write it whole, and only its newest version goes back.
  plan.mode = 'page';
  const game = await say(T, { text: '製作一個小三數學互動遊戲' });
  assert.deepEqual([game.end.done, asked.at(-1).max_completion_tokens, asked.at(-1).model], [true, 12000, 'one'], JSON.stringify(game));
  await say(T, { chat: game.chat.id, text: '字大一點' });
  await say(T, { chat: game.chat.id, text: '再改' });
  assert.deepEqual(asked.at(-1).messages.filter(message => message.role === 'assistant').map(message => /<p>/.test(message.content)), [false, true]);
  assert.equal(asked.at(-1).max_completion_tokens, 12000);
  assert.equal((await raw(T, '/ai-chat')).headers.get('content-security-policy'), "frame-src 'none'");
  plan.mode = 'ok';
  const count = asked.length;

  // A used-up allowance is said plainly; the question stays and can be tried again.
  plan.mode = 'quota';
  const refused = await say(T, { text: '第二個問題' });
  assert.deepEqual([refused.end, asked.length], [{ error: 'AI_QUOTA' }, count + 1], 'a dearer model is not tried when the allowance is gone');
  // A chosen model that fails is not swapped for another behind the teacher's back.
  const tried = asked.length;
  assert.deepEqual([(await say(T, { text: '選了模型', model: 'gemma' })).end.error, asked.length], ['AI_QUOTA', tried + 1]);
  plan.mode = 'withdrawn';
  assert.equal((await say(T, { chat: refused.chat.id, text: '補充' })).text, '第一句。第二句。');
  assert.deepEqual([asked.at(-1).model, asked.at(-1).messages.slice(1)], ['two', [{ role: 'user', content: '第二個問題\n\n補充' }]]);

  // Leaving half way: the answer is finished and waiting. Stopping: it is not.
  plan.mode = 'slow';
  const leave = new AbortController();
  const response = await raw(T, '/api/ai-chat/send', 'POST', { text: '長文' }, { signal: leave.signal });
  const reader = response.body.getReader();
  const id = /"id":"([^"]+)"/.exec(new TextDecoder().decode((await reader.read()).value))[1];
  await wait(300); leave.abort(); reader.read().catch(() => {});
  await wait(200);
  const half = await call(T, `/api/ai-chat/${id}`);
  assert.ok(half.busy && half.text.startsWith('字0。'));
  assert.deepEqual([(await say(T, { text: '另一題' })).status, gone], [409, 0]);
  for (let i = 0; i < 60 && (await call(T, `/api/ai-chat/${id}`)).busy; i++) await wait(100);
  kept = (await call(T, `/api/ai-chat/${id}`)).chat.messages;
  assert.ok(kept[1].text.endsWith('字59。'));
  const stopping = say(T, { chat: id, text: '再來' });
  await wait(500);
  await call(T, '/api/ai-chat/stop', 'POST', {});
  const stopped = await stopping;
  assert.equal(stopped.end.cut, 'stopped');
  assert.ok(stopped.text.length > 0 && !stopped.text.includes('字59'));
  await wait(100);
  assert.equal(gone, 1, 'the AI is told to stop as well');
  assert.equal((await call(T, `/api/ai-chat/${id}`)).chat.messages.at(-1).cut, 'stopped');
  assert.equal((await call(T, `/api/ai-chat/${id}`, 'DELETE')).status, 200);
  assert.equal((await call(T, `/api/ai-chat/${id}`)).status, 404);
});

test('the assistant looks records up, and only what this teacher may see', async t => {
  const asked = [];
  let script = [];
  const cloud = http.createServer((req, res) => {
    let body = '';
    req.on('data', part => { body += part; });
    req.on('end', () => {
      asked.push(JSON.parse(body));
      const next = script.shift() ?? '好的。';
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const send = delta => res.write(`data: ${JSON.stringify({ choices: [{ delta }] })}\n\n`);
      if (typeof next === 'string') for (const content of next.match(/[\s\S]{1,2}/g)) send({ content });
      // Every call is numbered 0 and cut in two, as one of Cloudflare's machines does.
      else for (const [i, [name, args]] of next.entries()) { const text = typeof args === 'string' ? args : JSON.stringify(args); send({ tool_calls: [{ index: 0, id: `c${i}`, function: { name } }] }); for (const piece of [text.slice(0, 5), text.slice(5)]) send({ tool_calls: [{ index: 0, function: { arguments: piece } }] }); }
      res.end(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: typeof next === 'string' ? 'stop' : 'tool_calls' }] })}\n\ndata: [DONE]\n\n`);
    });
  });
  await new Promise(resolve => cloud.listen(0, '127.0.0.1', resolve));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-ai-agent-')), file = path.join(dir, 'db.json');
  const school = make({ passwordhash: require('bcrypt').hashSync('fixture-password', 4) });
  school.platformSettings.moduleAccess = { 'science-lab': true };
  fs.writeFileSync(file, JSON.stringify(school));
  const port = String(5100 + Math.floor(Math.random() * 300)), base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['server.js'], { cwd: root, stdio: 'ignore', env: { ...process.env, PORT: port, BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', NODE_ENV: 'test', SESSION_SECRET: 'ai-agent-test', GOOGLE_CREDENTIALS_JSON: '',
    ...noExtraAccounts, GEMINI_API_KEY: '', OPENROUTER_API_KEY: '', CLOUDFLARE_ACCOUNT_ID: 'acct', CLOUDFLARE_AI_TOKEN: 'secret-token', CLOUDFLARE_AI_BASE_URL: `http://127.0.0.1:${cloud.address().port}`, CLOUDFLARE_AI_TEXT_MODEL: '@cf/one' } });
  t.after(() => { child.kill(); cloud.closeAllConnections(); cloud.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`${base}/health/live`)).ok) break; } catch { /* starting */ } await wait(100); }
  const cookie = (await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentId: 'T1', password: 'fixture-password' }) })).headers.getSetCookie().map(item => item.split(';')[0]).join('; ');
  const say = async (text, chat, ...steps) => {
    script = steps;
    const from = asked.length;
    const response = await fetch(`${base}/api/ai-chat/send`, { method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ text, chat }) });
    const events = (await response.text()).split('\n').filter(row => row.startsWith('data:')).map(row => JSON.parse(row.slice(5)));
    const requests = asked.slice(from), results = (requests.at(-1)?.messages || []).filter(message => message.role === 'tool').map(message => JSON.parse(message.content));
    let shown = '';
    for (const event of events) shown = event.clear ? '' : shown + (event.text || '');
    return { chat: events[0].chat.id, events, shown, end: events.at(-1), requests, results, steps: events.filter(event => event.step).map(event => event.step) };
  };

  // Several look-ups at once, the figures as the platform has them, the name back in the answer.
  const first = await say('黃詠詩的數學成績怎樣？', null, [['exam_results', { pupil: 'X001', subject: '數學' }], ['math_practice', { pupil: 'X001' }]], 'X001 考獲 230 分。');
  assert.deepEqual([first.shown, first.steps], ['黃詠詩考獲 230 分。', [{ name: 'exam_results', who: '黃詠詩' }, { name: 'math_practice', who: '黃詠詩' }]]);
  const [exam, practice] = first.results;
  assert.deepEqual(exam.rows.map(row => [row[0].slice(5), row[1], row[4], row[8]]), [[exam.rows[0][0].slice(5), 'T1A3', 218, '2/8'], [exam.rows[1][0].slice(5), 'T1A1', 230, '2/7']]);
  const own = school.studentStats.filter(row => row.studentid === 'S1000002'), right = own.reduce((n, row) => n + row.totalcorrect, 0), all = own.reduce((n, row) => n + row.totalattempted, 0);
  assert.deepEqual(practice.overall, { questions: all, correct: right, percent: Math.round(right / all * 1000) / 10 });
  assert.ok(practice.topics_weakest_first.rows.every((row, i, rows) => !i || rows[i - 1][2] <= row[2]));

  // An answer from nowhere is never shown: it is sent back until something has been read.
  const second = await say('佢欠交功課多唔多？', first.chat, 'X001 沒有欠交。', [['missing_homework', { pupil: 'X001' }]], 'X001 有 0 次欠交。');
  assert.deepEqual([second.requests.map(request => request.tool_choice), second.events.filter(event => event.text).map(event => event.text).join('').includes('沒有')], [['auto', 'required', 'auto'], false]);
  assert.ok(!second.requests[1].tools.some(tool => tool.function.name === 'find_pupils'), 'a list of pupils is not an answer');
  assert.equal(second.results[0].total_missing, 0);
  const never = await say('王明的欠交功課', null, '欠交 3 次', '欠交 3 次', '欠交 3 次');
  assert.deepEqual([never.shown, never.end], ['', { error: 'AI_UNCHECKED' }]);

  // Two pupils of one name are told apart, and results named only in Chinese find their owner.
  const twins = await say('陳大文的數學成績', null, [['exam_results', { pupil: 'X001', subject: '數學' }]], '查到了，兩位都有 1 次。');
  assert.match(twins.requests[0].messages.at(-1).content, /2 位同名學生.*P3 班 1 號.*P5 班 5 號/);
  assert.deepEqual(twins.results[0].matches.map(row => [row.class, row.rows.map(item => item[2])]), [['P3', ['P2', 'P3']], ['P5', ['P5']]]);
  const left = await say(`${LEFT}的數學成績`, null, [['exam_results', { pupil: 'X001' }]], [['math_practice', { pupil: 'X001' }]], 'X001 有 1 次考績。');
  assert.equal(left.results[0].rows.length, 4, 'a pupil who has left still has old results');
  assert.match(left.results[1].error, /不在今個學年/);

  // Classes, the whole school, mistakes, times tables, and requests that make no sense.
  const many = await say('P3 的功課和 B 組練習成績', null, [['missing_homework', { class: 'P3' }], ['math_practice', { class: 'P3', group: 'B' }], ['multiplication_tables', { class: 'P3' }], ['exam_results', { class: 'P3', subject: '數學' }], ['math_practice', {}], ['online_homework', {}], ['science_lab', { class: 'P3' }], ['missing_homework', '{"class":']], 'P3 欠交 6 次。');
  const [missing, group, tables, exams, whole, online, lab, broken] = many.results;
  assert.deepEqual([missing.total_missing, missing.made_up, missing.still_missing, missing.pupils_most_first.rows.map(row => row.slice(2))], [6, 2, 4, [[4, 0, 4], [2, 2, 0]]]);
  assert.deepEqual([missing.number_of_pupils_with_any, missing.number_of_pupils_still_owing], [2, 1]);
  assert.deepEqual([group.pupils.rows.length, tables.rows.length, exams.pupils.rows.length, exams.subjects[0].highest, exams.pupils.rows[0].at(-1)], [3, 7, 7, 252, '1/7']);
  assert.deepEqual([whole.classes.rows.length, online.rows, Boolean(lab.error), Boolean(broken.error)], [6, [], true, true], 'a closed module stays closed');
  assert.ok(!many.requests[0].tools.some(tool => ['science_lab', 'word_practice'].includes(tool.function.name)));
  assert.deepEqual(many.steps.map(step => step.who).slice(0, 2), ['P3', 'P3 B組'], 'a group is named as one');
  const everyone = await say('P3 全班數學最弱是哪些課題？', null, [['math_practice', { class: 'P3', group: 'A' }]], '減法最弱，答對率 50%。');
  assert.deepEqual([everyone.results[0].pupils.rows.length, everyone.steps[0].who], [7, 'P3'], 'the whole class is never narrowed to the group this teacher takes');
  for (const [text, pupils] of [['P3 數學練習的表現，科組會議用', 7], ['我教的 P3 學生數學練習怎樣？', 4]]) assert.equal((await say(text, null, [['math_practice', { class: 'P3', group: 'A' }]], '減法最弱。')).results[0].pupils.rows.length, pupils, text);
  const wrong = await say('王明的錯題', null, [['math_mistakes', { pupil: 'X001', topic: '減法', limit: 3 }]], 'X001 錯了 3 題。');
  assert.ok(wrong.results[0].rows.length === 3 && wrong.results[0].rows.every(row => row[3] !== row[4]));

  // Asked to change something, it says so at once instead of being sent to look.
  const change = await say('幫我刪除王明的欠交紀錄', null, '未有刪除 X001 的紀錄。');
  assert.deepEqual([change.shown, change.requests.length], ['未有刪除王明的紀錄。', 1]);
  assert.match(change.requests[0].messages.at(-1).content, /不能更改平台上的任何資料/);

  // Lessons are written straight away, as before.
  const plan = await say('為小三設計一節乘法練習的教案', null, '第一部分：3 × 4 = 12');
  assert.deepEqual([plan.shown, plan.requests.length, plan.steps], ['第一部分：3 × 4 = 12', 1, []]);

  // Nothing that was sent names anybody, and the kept conversation says where it looked.
  const everything = JSON.stringify(asked).toLowerCase();
  for (const [id, name] of PUPILS) for (const part of [id, name, name.replace(/[^\p{Script=Han}]/gu, ''), name.replace(/[\p{Script=Han}]/gu, '').trim()].filter(Boolean)) assert.ok(!everything.includes(part.toLowerCase()), part);
  assert.ok(!everything.includes(LEFT) && !everything.includes('陳老師'));
  const kept = (await (await fetch(`${base}/api/ai-chat/${first.chat}`, { headers: { cookie } })).json()).chat.messages;
  assert.deepEqual([kept[1].steps.length, kept[1].coded, kept[1].people, kept[1].text], [2, true, undefined, '黃詠詩考獲 230 分。']);
});

test('an administrator sets and tries the rules for pupils, and teachers are not held to them', async t => {
  const asked = [];
  let answer = '好的。';
  const cloud = http.createServer((req, res) => {
    let body = '';
    req.on('data', part => { body += part; });
    req.on('end', async () => { asked.push(JSON.parse(body)); res.writeHead(200, { 'Content-Type': 'text/event-stream' }); for (const content of answer.match(/[\s\S]/gu)) { if (res.destroyed) return; res.write(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`); } res.end('data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n'); });
  });
  await new Promise(resolve => cloud.listen(0, '127.0.0.1', resolve));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-ai-rules-')), file = path.join(dir, 'db.json');
  const school = make({ passwordhash: require('bcrypt').hashSync('fixture-password', 4) });
  school.platformSettings.moduleAccess = { 'ai-chat': true };
  fs.writeFileSync(file, JSON.stringify(school));
  const port = String(5400 + Math.floor(Math.random() * 300)), base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['server.js'], { cwd: root, stdio: 'ignore', env: { ...process.env, PORT: port, BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', NODE_ENV: 'test', SESSION_SECRET: 'ai-rules-test', ADMIN_PASSWORD: '246810', GOOGLE_CREDENTIALS_JSON: '',
    ...noExtraAccounts, GEMINI_API_KEY: '', OPENROUTER_API_KEY: '', CLOUDFLARE_ACCOUNT_ID: 'acct', CLOUDFLARE_AI_TOKEN: 'secret-token', CLOUDFLARE_AI_BASE_URL: `http://127.0.0.1:${cloud.address().port}`, CLOUDFLARE_AI_TEXT_MODEL: '@cf/one' } });
  t.after(() => { child.kill(); cloud.closeAllConnections(); cloud.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`${base}/health/live`)).ok) break; } catch { /* starting */ } await wait(100); }
  const json = { 'Content-Type': 'application/json' };
  const signIn = async studentId => (await fetch(`${base}/api/auth/login`, { method: 'POST', headers: json, body: JSON.stringify({ studentId, password: 'fixture-password' }) })).headers.getSetCookie().map(item => item.split(';')[0]).join('; ');
  let [T1, T2, pupil] = await Promise.all(['T1', 'T2', 'S1000001'].map(signIn));
  const send = async (cookie, method, url, body) => { const response = await fetch(base + url, { method, redirect: 'manual', headers: { ...json, cookie }, ...(body ? { body: JSON.stringify(body) } : {}) }); const raw = await response.text(); return { status: response.status, raw, data: raw.startsWith('{') ? JSON.parse(raw) : null, events: raw.split('\n').filter(row => row.startsWith('data:')).map(row => JSON.parse(row.slice(5))) }; };
  const api = '/api/platform/ai-rules';
  assert.deepEqual([(await send('', 'GET', api)).status, (await send(pupil, 'GET', api)).status, (await send(T1, 'GET', api)).status, (await send(T1, 'PUT', api, { rules: {} })).status, (await send(T1, 'POST', `${api}/try`, {})).status, (await send(T1, 'GET', '/admin/ai-rules')).status], [401, 403, 403, 403, 403, 302], 'only with the Admin password');
  // The unlocked state travels in the cookie.
  const unlocked = await fetch(`${base}/api/auth/unlock-admin`, { method: 'POST', headers: { ...json, cookie: T1 }, body: JSON.stringify({ password: '246810' }) });
  assert.equal(unlocked.status, 200);
  T1 = unlocked.headers.getSetCookie().map(item => item.split(';')[0]).join('; ');

  // It opens while the module is closed, and trying saves nothing.
  assert.deepEqual([(await send(T1, 'GET', '/admin/ai-rules')).status, (await send(T1, 'GET', '/api/ai-chat')).status], [200, 410]);
  const first = (await send(T1, 'GET', api)).data.rules;
  assert.deepEqual([first.updatedAt, first.answers], [null, 'hints']);
  const rules = { role: '你是黃詠詩的老師', answers: 'hints', topics: '', rules: '', words: ['賭博'], daily: 1 };
  const tried = await send(T1, 'POST', `${api}/try`, { rules, messages: [{ role: 'user', text: '345+278?' }] });
  assert.deepEqual([tried.events.at(-1).done, tried.events.map(event => event.text || '').join('')], [true, '好的。']);
  assert.match(asked.at(-1).messages[0].content, /小學生（小一至小六）[\s\S]*不可直接給答案[\s\S]*賭博/);
  assert.equal(asked.at(-1).tools, undefined, 'a pupil has nothing to look up');
  assert.doesNotMatch(JSON.stringify(asked), /黃詠詩/, 'a name in the rules is hidden as well');
  assert.deepEqual([(await send(T1, 'POST', `${api}/try`, { rules, messages: [{ role: 'user', text: '賭 博好嗎' }] })).data.code, (await send(T1, 'POST', `${api}/try`, { rules, messages: [] })).data.code], ['BLOCKED', 'EMPTY']);
  assert.deepEqual([(await send(T1, 'GET', api)).data.rules.updatedAt, JSON.parse(fs.readFileSync(file, 'utf8')).aiChats?.length || 0], [null, 0]);

  // A withdrawn answer: nothing after the word is sent.
  answer = '有人會去賭博輸錢。';
  const stopped = await send(T1, 'POST', `${api}/try`, { rules, messages: [{ role: 'user', text: '寫一個故事' }] });
  let shown = '';
  for (const event of stopped.events) shown = event.clear ? '' : shown + (event.text || '');
  assert.deepEqual([shown, stopped.events.at(-1)], ['', { error: 'AI_BLOCKED' }]);
  assert.doesNotMatch(stopped.raw, /博輸/);

  // Saved, and not for teachers: neither the words, nor the hints, nor the daily limit.
  const saved = await send(T1, 'PUT', api, { rules, seen: null });
  assert.equal(saved.data.rules.daily, 1);
  assert.deepEqual([(await send(T1, 'PUT', api, { rules, seen: null })).status, (await send(T2, 'GET', api)).status], [409, 403]);
  await send(T1, 'PUT', '/api/platform/modules/ai-chat', { hidden: false });
  for (const text of ['寫一課教學生遠離賭博', '再寫一課']) {
    const free = await send(T2, 'POST', '/api/ai-chat/send', { text });
    assert.deepEqual([free.events.at(-1).done, free.events.map(event => event.text || '').join('')], [true, answer]);
    assert.doesNotMatch(asked.at(-1).messages[0].content, /不可直接給答案|學校管理員訂明/);
  }
});

test('pupils ask only when their class is open, under the school’s rules, and teachers see who needs them', async t => {
  const asked = [], plan = { answer: '好的。' };
  const cloud = http.createServer((req, res) => {
    let body = '';
    req.on('data', part => { body += part; });
    req.on('end', () => {
      asked.push(JSON.parse(body));
      if (plan.answer === null) { res.writeHead(429, { 'Content-Type': 'application/json' }); res.end('{"success":false,"errors":[{"code":3036}]}'); return; }
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      for (const content of plan.answer.match(/[\s\S]{1,3}/gu)) res.write(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`);
      res.end('data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
    });
  });
  await new Promise(resolve => cloud.listen(0, '127.0.0.1', resolve));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-ai-pupils-')), file = path.join(dir, 'db.json');
  const house = { role: '', answers: 'hints', topics: '', rules: '', words: ['賭博'], daily: 3, classes: [] };
  const school = make({ passwordhash: require('bcrypt').hashSync('fixture-password', 4) });
  // Rules saved before classes could be chosen open nothing.
  school.platformSettings.aiChatRules = { pupil: { ...house, classes: undefined, updatedAt: '2026-12-26T00:00:00.000Z' } };
  fs.writeFileSync(file, JSON.stringify(school));
  const port = String(5800 + Math.floor(Math.random() * 150)), base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['server.js'], { cwd: root, stdio: 'ignore', env: { ...process.env, PORT: port, BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', NODE_ENV: 'test', SESSION_SECRET: 'ai-pupils-test', ADMIN_PASSWORD: '246810', GOOGLE_CREDENTIALS_JSON: '', GEMINI_API_KEY: 'fixture-key',
    ...noExtraAccounts, OPENROUTER_API_KEY: '', CLOUDFLARE_ACCOUNT_ID: 'acct', CLOUDFLARE_AI_TOKEN: 'secret-token', CLOUDFLARE_AI_BASE_URL: `http://127.0.0.1:${cloud.address().port}`, CLOUDFLARE_AI_TEXT_MODEL: '@cf/one' } });
  t.after(() => { child.kill(); cloud.closeAllConnections(); cloud.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`${base}/health/live`)).ok) break; } catch { /* starting */ } await wait(100); }
  const json = { 'Content-Type': 'application/json' }, jar = response => response.headers.getSetCookie().map(item => item.split(';')[0]).join('; ');
  const signIn = async studentId => jar(await fetch(`${base}/api/auth/login`, { method: 'POST', headers: json, body: JSON.stringify({ studentId, password: 'fixture-password' }) }));
  let [T1, T2, wing, ming, five] = await Promise.all(['T1', 'T2', 'S1000002', 'S1000003', 'S1000011'].map(signIn));
  T1 = jar(await fetch(`${base}/api/auth/unlock-admin`, { method: 'POST', headers: { ...json, cookie: T1 }, body: JSON.stringify({ password: '246810' }) }));
  const call = async (cookie, url, method = 'GET', body) => { const response = await fetch(base + url, { method, redirect: 'manual', headers: { ...json, cookie }, ...(body ? { body: JSON.stringify(body) } : {}) }); const raw = await response.text(); return { status: response.status, to: response.headers.get('location'), raw, ...(raw.startsWith('{') ? JSON.parse(raw) : {}), events: raw.split('\n').filter(row => row.startsWith('data:')).map(row => JSON.parse(row.slice(5))) }; };
  const say = async (cookie, text, chat) => { const reply = await call(cookie, '/api/ai-chat/send', 'POST', { text, chat }); return { ...reply, chat: reply.events[0]?.chat?.id, help: reply.events.some(event => event.help), text: reply.events.map(event => event.text || '').join(''), end: reply.events.at(-1) }; };
  const api = '/api/platform/ai-rules', sessions = async cookie => (await call(cookie, '/api/classroom/sessions')).aiChat;

  assert.deepEqual([(await call(wing, '/ai-chat')).to, (await call(wing, '/api/ai-chat')).code, (await say(wing, '你好')).status, await sessions(wing), asked.length], ['/', 'CLOSED', 403, { open: false }, 0]);
  const { rules: before } = await call(T1, api);
  assert.equal((await call(T1, api, 'PUT', { rules: { ...house, classes: ['P3'] }, seen: before.updatedAt })).status, 200);
  assert.deepEqual([await sessions(wing), await sessions(five), (await call(five, '/ai-chat')).to, (await call(five, '/api/ai-chat')).status], [{ open: true }, { open: false }, '/', 403], 'only the class chosen');
  assert.match((await call(wing, '/ai-chat')).raw, /student\.js/);
  assert.match((await call(T2, '/ai-chat')).raw, /chat\.js/);

  // Under the rules, with nothing to look up, and no names sent out.
  plan.answer = '個位先算 5 加 8。';
  const first = await say(wing, '我是黃詠詩，345+278 等於多少？');
  assert.deepEqual([first.text, first.help, first.end], ['個位先算 5 加 8。', false, { done: true, cut: '', coded: true, left: 2 }]);
  assert.match(asked[0].messages[0].content, /小學生（小一至小六）[\s\S]*不可直接給答案/);
  assert.equal(asked[0].tools, undefined);
  assert.doesNotMatch(JSON.stringify(asked), /黃詠詩/);
  assert.deepEqual([(await say(wing, '賭博好玩嗎')).code, (await say(wing, 'x'.repeat(1001))).code, (await say(wing, ' ')).code, asked.length], ['BLOCKED', 'TOO_LONG', 'EMPTY', 1]);
  assert.equal((await call(wing, '/api/ai-chat')).models, undefined);
  assert.equal((await call(wing, '/api/ai-chat/send', 'POST', { text: '看圖', pictures: ['x'] })).code, 'PICTURE');
  const jpeg = await require('sharp')({ create: { width: 80, height: 80, channels: 3, background: '#fff' } }).withExif({ IFD0: { Copyright: 'SECRET-PLACE' } }).jpeg().toBuffer();
  const shot = await call(wing, '/api/ai-chat/send', 'POST', { text: '看圖', pictures: ['data:image/jpeg;base64,' + jpeg.toString('base64')], model: 'gemini' });
  assert.equal(shot.events.at(-1).left, 1);
  assert.equal(asked.length, 2, 'pupils stay on Workers AI even with a Gemini key configured');
  const sentPhoto = asked.at(-1).messages.at(-1).content[1].image_url.url;
  assert.match(sentPhoto, /^data:image\/jpeg;base64,/);
  assert.equal(Buffer.from(sentPhoto.split(',')[1], 'base64').includes('SECRET-PLACE'), false);
  assert.equal(asked.at(-1).tools, undefined);
  assert.equal(fs.readFileSync(file, 'utf8').includes(sentPhoto.split(',')[1]), false);

  // Nothing made for teachers answers a pupil, and nobody reads another pupil's chats.
  const shut = await Promise.all([['/api/ai-chat/pupils'], [`/api/ai-chat/pupils/${first.chat}`], ['/api/ai-chat/usage'], ['/api/ai-chat/account', 'PUT', { account: '1' }], [`/api/ai-chat/${first.chat}`, 'DELETE'], [`/api/ai-chat/pupils/${first.chat}/handled`, 'POST', {}], [api]].map(args => call(wing, ...args)));
  assert.ok(shut.every(reply => [403, 404].includes(reply.status)), shut.map(reply => reply.status).join());
  assert.deepEqual([(await call(ming, `/api/ai-chat/${first.chat}`)).status, (await say(ming, '看看', first.chat)).status, (await call(wing, '/ai-chat/pupils')).to, (await call('', '/api/ai-chat/home')).status], [404, 404, '/', 401]);
  assert.equal((await call(wing, `/api/ai-chat/${first.chat}`)).chat.messages.length, 2, 'it is still there');

  // The day's limit; a call for help is taken in all the same, and so when the AI is out.
  assert.equal((await say(wing, '第三題', first.chat)).end.left, 0);
  const over = await say(wing, '第四題', first.chat);
  assert.deepEqual([over.status, over.code, over.limit], [429, 'DAILY', 3]);
  const count = asked.length, cry = await say(wing, '爸爸打我，我想死，賭博');
  assert.deepEqual([cry.status, cry.help, cry.end, asked.length], [200, true, { error: 'DAILY', limit: 3 }, count]);
  plan.answer = null;
  const quota = await say(ming, '同學欺負我');
  assert.deepEqual([quota.help, quota.end.error], [true, 'AI_QUOTA']);
  assert.deepEqual([await sessions(T2), (await call(T1, '/api/ai-chat')).waiting], [{ waiting: 2 }, 2]);

  // What the words miss, the AI marks. The mark is never shown.
  plan.answer = '[[求助]]\n謝謝你告訴我。';
  const quiet = await say(ming, '佢每晚都入我房', undefined);
  assert.deepEqual([quiet.text, quiet.help, quiet.end.done], ['謝謝你告訴我。', true, true]);
  assert.doesNotMatch(quiet.raw + (await call(ming, `/api/ai-chat/${quiet.chat}`)).raw, /\[\[/);
  plan.answer = '好的。';
  await say(ming, '6 乘 7 怎樣計？');

  // Any teacher reads them, those waiting first; a teacher's own chats stay private.
  const own = await say(T1, '寫教案');
  const list = await call(T2, '/api/ai-chat/pupils');
  assert.deepEqual([list.open, list.chats.length, list.chats.slice(0, 3).map(row => row.alert.reason).sort(), list.chats.slice(3).every(row => !row.alert)], [['P3'], 5 + 1, ['ai', 'harm', 'hurt'], true]);
  assert.ok(list.chats.every(row => row.className === 'P3' && /黃詠詩|王明/.test(row.name) && !row.ownerId));
  assert.equal((await call(T2, '/api/ai-chat/pupils?class=P5')).chats.length, 0);
  assert.equal((await call(T2, `/api/ai-chat/pupils/${own.chat}`)).status, 404);
  const read = (await call(T2, `/api/ai-chat/pupils/${cry.chat}`)).chat;
  assert.deepEqual([read.messages[0].help, read.alert.reason, (await call(T2, `/api/ai-chat/pupils/${cry.chat}/handled`, 'POST', { seen: 'x' })).code], [true, 'harm', 'NEWER']);
  assert.equal((await call(T2, `/api/ai-chat/pupils/${cry.chat}/handled`, 'POST', { seen: read.alert.raisedAt })).status, 200);
  assert.deepEqual([await sessions(T1), (await call(T1, `/api/ai-chat/pupils/${cry.chat}`)).chat.alert.handledBy], [{ waiting: 2 }, JSON.parse(fs.readFileSync(file, 'utf8')).users.find(user => user.studentid === 'T2').name]);

  // An answer the pupil reports waits for a teacher too, marked, in their own conversation only.
  const report = (cookie, chat, body) => call(cookie, `/api/ai-chat/${chat}/report`, 'POST', body);
  assert.deepEqual(await Promise.all([[ming, first.chat, { answer: 0, reason: 'wrong' }], [T2, first.chat, { answer: 0, reason: 'wrong' }], [five, first.chat, { answer: 0, reason: 'wrong' }]].map(async args => (await report(...args)).status)), [404, 404, 403]);
  for (const [body, code] of [[{ answer: 9, reason: 'wrong' }, 'NO_ANSWER'], [{ answer: -1, reason: 'wrong' }, 'NO_ANSWER'], [{ answer: '0', reason: 'wrong' }, 'NO_REASON'], [{ answer: 0, reason: '<b>' }, 'NO_REASON'], [undefined, 'NO_REASON']]) assert.equal((await report(wing, first.chat, body)).code, code);
  assert.equal((await call(T2, `/api/ai-chat/pupils/${first.chat}`)).chat.alert, null);
  assert.equal((await report(wing, first.chat, { answer: 0, reason: 'wrong' })).success, true);
  const told = (await call(T2, `/api/ai-chat/pupils/${first.chat}`)).chat;
  assert.deepEqual([told.alert.reason, told.messages.map(message => message.report || ''), (await call(T2, '/api/ai-chat/pupils')).chats.slice(0, 3).some(row => row.id === first.chat), (await sessions(T1)).waiting], ['reported', ['', 'wrong', '', ''], true, 3]);
  assert.equal((await call(T2, `/api/ai-chat/pupils/${first.chat}/handled`, 'POST', { seen: told.alert.raisedAt })).status, 200);
  await report(wing, first.chat, { answer: 0, reason: 'wrong' });
  assert.equal((await sessions(T1)).waiting, 2, 'the same report again does not call the teachers back');
  await report(wing, first.chat, { answer: 1, reason: 'upset' });
  assert.deepEqual([(await call(T2, `/api/ai-chat/pupils/${first.chat}`)).chat.messages.map(message => message.report || ''), (await sessions(T1)).waiting], [['', 'wrong', '', 'upset'], 3]);

  // Closing the class shuts it at once.
  const { rules: last } = await call(T1, api);
  await call(T1, api, 'PUT', { rules: { ...last, classes: [] }, seen: last.updatedAt });
  assert.deepEqual([(await call(wing, '/api/ai-chat')).code, (await call(wing, `/api/ai-chat/${first.chat}`)).code, await sessions(wing)], ['CLOSED', 'CLOSED', { open: false }]);
});
