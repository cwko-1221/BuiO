'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { spawn } = require('node:child_process');
const { createRequire } = require('node:module');
const { PGlite } = require('@electric-sql/pglite');
const core = require('../online-homework-app/public/js/core.js');
const root = path.resolve(__dirname, '..');
const q = input => core.clean({ id: 'q1', prompt: '題目', ...input });

const PASSAGE_CHARS = () => [...new Set(fs.readFileSync(path.join(__dirname, '../shared/i18n/online-homework.js'), 'utf8').match(/\p{Script=Han}/gu))].join('');
test('known misreadings are given to the voice, and only where they belong', async () => {
  const speech = require('../online-homework-app/lib/speech'), { FORCED, DICTIONARY, CHECKED, found } = require('../online-homework-app/lib/word-readings');
  for (const { word, jyutping } of [...FORCED, ...DICTIONARY]) assert.equal(core.parseJyutping(jyutping)?.length, Array.from(word).length, word);
  const all = [...FORCED, ...DICTIONARY, ...CHECKED].map(item => item.word);
  assert.equal(new Set(all).size, all.length, 'no word is listed twice');
  const hits = text => found(text, [...FORCED, ...DICTIONARY]).map(hit => hit.word).join();
  for (const [text, words] of Object.entries({ '我點了一份薯片。': '薯片', '他背書包上學，回家背書。': '背書包,背書', '人的生命中有很多事。': '', '射箭命中目標': '命中', '學校對面有書店': '', '老師校對文章': '校對', '這種樹很高': '', '我們去種樹': '種樹', '勝利是甜的': '', '長輩派利是': '利是', '他請假裝病的人離開': '', '神奇數字': '', '很多人參與活動': '參與', '時間中': '' })) assert.equal(hits(text), words, text);
  const made = (text, fixes = []) => speech.plan({ id: 'h', speech: { voice: 'hiumaan', fixes }, content: { subject: 'chinese', passage: { text }, questions: [] } })[0];
  assert.match(made('我點了一份薯片。').parts[0].ssml, /ph="syu 4 pin 2">薯片</);
  assert.match(made('我點了一份薯片。', [{ word: '薯片', jyutping: 'syu4 pin3' }]).parts[0].ssml, /ph="syu 4 pin 3">薯片</, 'the teacher has the last word');
  const plain = made('今天天氣很好。'), changed = made('我點了一份薯片。');
  assert.equal(plain.clip, plain.earlier, 'nothing else has to be recorded again');
  assert.notEqual(changed.clip, changed.earlier);
  assert.deepEqual([await speech.usual('長高、數星星'), (await speech.readings('薯片'))[1].readings[0]], [{ 長高: 'zoeng2 gou1', 數星星: 'sou2 sing1 sing1' }, 'pin2']);
  // A finished homework goes on with its old recording until the teacher makes the new one.
  const repo = require('../online-homework-app/repository'), { listClips } = repo;
  try {
    repo.listClips = async () => new Map([[changed.earlier, [0]]]);
    const homework = { id: 'h', speech: { voice: 'hiumaan', fixes: [], doubts: [{ word: '點了', jyutping: 'dim2 liu5', heard: 'dim2 laa1' }, { word: '不在', jyutping: 'bat1 zoi6', heard: 'x' }] }, content: { subject: 'chinese', passage: { text: '我點了一份薯片。' }, questions: [] } };
    assert.deepEqual(await speech.current(homework), { p0: { clip: changed.earlier, marks: [0], old: true } });
    assert.deepEqual([speech.checked(homework).fixed, speech.checked(homework).doubts.map(item => item.word)], [[{ word: '薯片', jyutping: 'syu4 pin2' }], ['點了']]);
  } finally { repo.listClips = listClips; }
});
test('the check of a recording tells which of two readings was used', async () => {
  const { usedSecond } = require('../online-homework-app/lib/word-check');
  // A syllable with a level or a rising tone, as deep as a voice.
  const say = (from, to) => { const pcm = Buffer.alloc(24000 * 2 * 1.4); let turn = 0; for (let i = 0; i < 9600; i++) { turn += 2 * Math.PI * (from + (to - from) * i / 9600) / 24000; pcm.writeInt16LE(Math.round((Math.sin(turn) + Math.sin(turn * 2) / 2 + Math.sin(turn * 5) / 3) * 5000), i * 2); } return pcm; };
  const level = say(200, 200), rising = say(160, 230);
  assert.deepEqual(await usedSecond(Buffer.concat([level, level, rising, level, rising, level]), 2), [false, true]);
  assert.equal(await usedSecond(Buffer.concat([level, level]), 2), null, 'a recording that cannot be told apart says nothing');
});
test('answers are marked by meaning, not by typing style', () => {
  const fill = q({ type: 'fill', text: '爺爺從[背包|書包]裏拿出[兩個]袋子。' });
  assert.deepEqual(core.partsRight(fill, [' 書包。', '兩 個']), [true, true]);
  assert.deepEqual(core.partsRight(fill, ['', '三個']), [false, false]);
  assert.deepEqual(core.partsRight(q({ type: 'fill', text: '[Hong Kong]' }), ['hong  kong']), [true]);
  assert.deepEqual(core.partsRight(q({ type: 'fill', text: '[Hong Kong]' }), ['hongkong']), [false]);
  assert.deepEqual(core.partsRight(q({ type: 'fill', text: '[don\'t]' }), ['don’t']), [true]);
  const calc = q({ type: 'calc', answer: '1.5' });
  for (const right of ['1.5', '１．５', '3/2', '1 1/2', '1又1/2', '1.50']) assert.deepEqual(core.partsRight(calc, right), [true], right);
  for (const wrong of ['', '15', '1.5.0', 'abc', '3/0', null, undefined]) assert.deepEqual(core.partsRight(calc, wrong), [false], String(wrong));
});
test('accepted Hong Kong variants are the same word', () => {
  assert.deepEqual(core.partsRight(q({ type: 'fill', text: '[看着]他在[家裏]做[甚麼]' }), ['看著', '家裡', '什麼']), [true, true, true]);
  assert.equal(core.quoted('爺爺說：「自備水壺。」我們下山，再回家。', '爺爺說：自備水壺……再回家'), true);
  assert.equal(core.quoted('爺爺說：「自備水壺。」', '爺爺說不要'), false);
});
test('text is read a sentence at a time, with sums and gaps put into words', () => {
  const text = '爺爺說：「自備水壺。」我們下山！Mr Lee has 3.5 kg. He is happy…然後回家';
  assert.equal(core.sentences(text).join(''), text);
  assert.deepEqual(core.sentences('爺爺說：「自備水壺。」我們下山！然後回家'), ['爺爺說：「自備水壺。」', '我們下山！', '然後回家']);
  assert.deepEqual(core.sentences(''), []);
  assert.deepEqual(['你好', 'Hello', '3 + 4'].map(item => core.speechLang(item, 'chinese')), ['zh-HK', 'en-GB', 'zh-HK']);
  assert.equal(core.speechLang('你好', 'putonghua'), 'zh-CN');
  assert.equal(core.spokenText('3 + 4 × 2 = ?', 'math'), '3 加 4 乘 2 等於 ?');
  assert.equal(core.spokenText('1 3/4 − 1/2', 'math'), '1 又 4分之3 減 2分之1');
  assert.equal(core.spokenText('每罐 $8 元，共 $1,200。', 'math'), '每罐 8元，共 1,200元。');
  assert.equal(core.spokenText('What is 3/4 of 12 - 4?', 'math'), 'What is 3 over 4 of 12 minus 4?');
  assert.equal(core.spokenText('他有____。', 'chinese'), '他有 空格 。');
  assert.equal(core.spokenText('和/或 3/4', 'chinese'), '和/或 3/4', 'dates and choices outside maths are left alone');
  assert.equal(core.spokenText(' 🎉。', 'chinese'), '');
});
test('Jyutping is understood however it is typed, and nothing else is', async () => {
  assert.deepEqual(core.parseJyutping('Zoeng2 daai6'), ['zoeng2', 'daai6']);
  assert.deepEqual(core.parseJyutping('zoeng2daai6'), ['zoeng2', 'daai6']);
  for (const bad of ['', 'zoeng', 'zoeng7', 'xx1', '長大', '"/>1', 'zhang3']) assert.equal(core.parseJyutping(bad), null, bad);
  // Every reading the platform itself offers has to be one it accepts.
  const { getJyutpingCandidates } = await import('to-jyutping');
  const text = PASSAGE_CHARS();
  for (const [char, readings] of getJyutpingCandidates(text)) for (const reading of readings || []) assert.ok(core.parseJyutping(reading), `${char} ${reading}`);
});
test('one press draws the passage first, then every question that suits pictures', async t => {
  const ai = require('../online-homework-app/lib/ai'), media = require('../online-homework-app/lib/media'), repo = require('../online-homework-app/repository'), { illustrate } = require('../online-homework-app/lib/illustrate');
  const kept = { plan: ai.planPictures, review: ai.reviewPictures, draw: ai.drawScenes, cover: ai.drawCover, image: media.image, panels: media.panels, putMedia: repo.putMedia, getMedia: repo.getMedia };
  t.after(() => { Object.assign(ai, { planPictures: kept.plan, reviewPictures: kept.review, drawScenes: kept.draw, drawCover: kept.cover }); Object.assign(media, { image: kept.image, panels: kept.panels }); Object.assign(repo, { putMedia: kept.putMedia, getMedia: kept.getMedia }); });
  const drawn = [], steps = []; let n = 0, broken = () => false;
  ai.planPictures = async ({ list, look }, report) => { report(1); return { look: look.text ? look : { text: '松鼠', en: 'a squirrel' }, place: 'a forest', coverCharacter: true, cover: 'a tree', sets: list.map(item => ({ fits: !/為甚麼/.test(item.prompt), who: true, scenes: item.options.map(option => `the ${option}`) })) }; };
  ai.drawCover = async ({ sample }) => { drawn.push(['cover', Boolean(sample)]); return Buffer.from('cover'); };
  ai.reviewPictures = async () => true;
  ai.drawScenes = async ({ scenes, sample }) => { drawn.push([scenes.length, Boolean(sample)]); const error = broken(); if (error) throw error; return scenes.map(scene => Buffer.from(scene)); };
  media.image = async bytes => ({ mime: 'image/jpeg', bytes }); media.panels = async (_, __, ___, count) => Array.from({ length: count }, () => Buffer.from('p'));
  repo.putMedia = async () => `m${++n}`; repo.getMedia = async () => null;
  const questions = Array.from({ length: 8 }, (_, i) => ({ id: `q${i}`, prompt: i === 1 ? '為甚麼？' : '做甚麼？', options: ['跑', '跳', '唱', '睡'] }));
  const ask = { passage: '松鼠的故事。', title: '', cover: true, questions, look: {}, style: 'cartoon' };
  const all = await illustrate(ask, (step, percent) => steps.push([step, percent]), 'T1');
  assert.deepEqual([all.image, all.sets.length, all.skipped, all.failed], ['m1', 7, 1, 0]);
  assert.deepEqual([drawn[0], drawn.slice(1).every(([many, like]) => many === 4 && like)], [['cover', false], true], 'every question follows the people of the first picture');
  assert.ok(steps.every(([, percent], i) => percent <= 100 && (!i || percent >= steps[i - 1][1])));
  // Without a passage the first question sets the character. What is drawn before the
  // allowance runs out is kept.
  ai.reviewPictures = async ({ question }) => Boolean(question && question.id !== 'q0');
  const rejected = await illustrate(ask, () => {}, 'T1');
  assert.equal(rejected.image, null);
  assert.equal(rejected.sets.length, 6);
  assert.equal(rejected.sets.some(set => set.id === 'q0'), false);
  ai.reviewPictures = async () => true;
  drawn.length = 0; let left = 2; broken = () => left-- > 0 ? null : Object.assign(new Error('用完'), { code: 'AI_QUOTA', expected: true });
  ai.planPictures = (plan => async (...given) => ({ ...await plan(...given), cover: '' }))(ai.planPictures);
  const some = await illustrate({ ...ask, cover: false }, () => {}, 'T1');
  assert.deepEqual([drawn[0][1], some.sets.length, some.stopped], [false, 2, '用完']);
  assert.equal(some.sets.length + some.failed, 7);
  left = 0;
  await assert.rejects(illustrate({ ...ask, cover: false }, () => {}, 'T1'), /用完/);
});
test('what is recorded matches the page and gives no answer away', () => {
  const questions = [{ id: 'c', type: 'choice', prompt: '選一個', options: ['甲', '乙'], answer: 1 }, { id: 'o', type: 'order', prompt: '排列', items: ['一', '二', '三', '四'] }, { id: 'd', type: 'dictation', word: '回收', lang: 'zh' }, { id: 'e', type: 'dictation', word: 'recycle', lang: 'en', audio: 'x' }];
  const made = { subject: 'chinese', passage: { title: '題目', text: '第一句。第二句。\n第三句。' }, questions };
  const groups = core.readingGroups(made);
  assert.deepEqual(groups.map(group => group.key), ['p0', 'q:c', 'q:o', 'w:d'], 'a word the teacher recorded is not made again');
  assert.deepEqual(groups[0].parts.map(part => part.at), [undefined, '[data-s="0"]', '[data-s="1"]', '[data-s="2"]']);
  assert.deepEqual(groups[1].parts.map(part => part.say), ['選一個', '甲', '乙']);
  assert.notDeepEqual(groups[2].parts.slice(1).map(part => part.say), questions[1].items);
  assert.deepEqual(core.readingGroups({ ...made, readAloud: false }).map(group => group.key), ['w:d'], 'dictation is heard even with reading aloud turned off');
  assert.ok(core.readingGroups({ ...made, passage: { text: '這是一個頗長的句子。'.repeat(100) } }).filter(group => /^p/.test(group.key)).length > 3);
});
test('a recording is cut in the silence, never through a word', () => {
  const { pieces } = require('../online-homework-app/lib/speech');
  const make = (length, ...sounds) => { const pcm = Buffer.alloc(length * 48); for (const [from, to] of sounds) for (let i = from * 24; i < to * 24; i++) pcm.writeInt16LE(Math.round(Math.sin(i / 9) * 5000), i * 2); return pcm; };
  // The next start is reported before the pause, after it, or as the last word fades.
  for (const reported of [2050, 2650, 1900]) {
    const [first, second] = pieces(make(4000, [100, 2000], [2700, 3500]), [0, reported]);
    assert.ok(first.to >= 2000 && first.to <= 2700, `${reported}: ends at ${first.to}`);
    assert.ok(second.from >= 2000 && second.from <= 2700, `${reported}: begins at ${second.from}`);
    assert.equal(second.to, 4000);
  }
  // A short stop inside the last word is not its end.
  assert.ok(pieces(make(4000, [100, 1900], [1980, 2200], [2900, 3500]), [0, 1850])[0].to >= 2200);
});
test('a short answer may be typed, spoken or both', () => {
  const short = q({ type: 'short' }), audio = '0f8fad5b-d9cb-469f-a165-70867728950e';
  assert.equal(short.voice, true);
  assert.equal(q({ type: 'short', voice: false }).voice, false);
  for (const [answer, done] of [['因為', true], [' ', false], [{ text: '', audio }, true], [{ text: '', audio: 'x' }, false], [[1], false], [null, false]]) assert.equal(core.answered(short, [answer]), done, JSON.stringify(answer));
  assert.equal(core.answerText(short, { text: '愛護環境', audio }), '愛護環境');
});
test('each type marks its own shape and survives nonsense', () => {
  const sort = q({ type: 'sort', groups: [{ name: '可回收', items: ['膠樽', '報紙'] }, { name: '不可', items: ['果皮'] }] });
  assert.deepEqual(core.partsRight(sort, [0, 1, 1]), [true, false, true]);
  const order = q({ type: 'order', items: ['昨天', '小明', '去公園'], alternatives: [['小明', '昨天', '去公園']] });
  assert.deepEqual(core.partsRight(order, [0, 1, 2]), [true]);
  assert.deepEqual(core.partsRight(order, [1, 0, 2]), [true]);
  assert.deepEqual(core.partsRight(order, [2, 1, 0]), [false]);
  assert.deepEqual(core.partsRight(order, [0, 0, 2]), [false]);
  const match = q({ type: 'match', pairs: [['貓', 'cat'], ['狗', 'dog']] });
  assert.deepEqual(core.partsRight(match, [0, 1]), [true, true]);
  assert.deepEqual(core.partsRight(match, [1, 0]), [false, false]);
  const word = q({ type: 'dictation', word: '回收', lang: 'zh' });
  assert.deepEqual(core.partsRight(word, { strokes: [0, 2] }), [true]);
  assert.deepEqual(core.partsRight(word, { strokes: [0, 3] }), [false]);
  assert.deepEqual(core.partsRight(word, { strokes: [0] }), [false]);
  assert.deepEqual(core.partsRight(word, { text: '回收' }), [true]);
  for (const question of [sort, order, match, word, q({ type: 'choice', options: ['a', 'b'], answer: 0 })]) {
    for (const junk of [undefined, null, 'x', 5, {}, [], [null], { strokes: 'x' }]) assert.equal(core.partsRight(question, junk).every(Boolean) && !(question.type === 'choice'), false, `${question.type} ${JSON.stringify(junk)}`);
  }
});
test('first try is a full mark, a correction half, a short answer waits', () => {
  const choice = q({ type: 'choice', options: ['a', 'b', 'c'], answer: 2 });
  assert.equal(core.markOf(choice, [2]), 1);
  assert.equal(core.markOf(choice, [0, 2]), 0.5);
  assert.equal(core.markOf(choice, [0, 1]), 0);
  assert.equal(core.markOf(q({ type: 'choice', options: ['對', '錯'], answer: 0 }), [1, 0]), 0, 'a two-way choice has one try');
  assert.equal(core.answered(choice, [0]), false);
  const short = { ...q({ type: 'short' }), id: 's' };
  const result = core.markHomework([choice, short], { q1: [2], s: ['因為'] });
  assert.deepEqual([result.waiting, result.percent, result.marks.s], [1, 100, null]);
  assert.equal(core.markHomework([choice, short], { q1: [2], s: ['因為'] }, { s: 0 }).percent, 50);
});
test('sums are worked out exactly and nothing else is run', () => {
  const sum = text => { const out = core.evaluate(text); return out && core.showNumber(out); };
  assert.deepEqual(['(12 + 8) × 3', '10 − 2 × 3', '0.1 + 0.2', '7 ÷ 2', '１２÷４', '2 × (3 + (4 − 1))'].map(sum), ['60', '4', '0.3', '3.5', '3', '12']);
  assert.equal(core.showNumber(core.evaluate('1/3 + 1/6'), true), '1/2');
  for (const bad of ['', '1 ÷ 0', '2 +', '(2', '2)', 'process.exit()', '2 ** 3', '((((((((((((((((((((((1))))))))))))))))))))))']) assert.equal(core.evaluate(bad), null, bad);
});
test('unfinished questions are stopped and doubtful ones flagged', () => {
  const codes = (input, passage) => core.problems(q(input), passage).map(item => item.code);
  assert.deepEqual(codes({ type: 'choice', options: ['a', 'a'], answer: 0 }), ['sameOptions']);
  assert.deepEqual(codes({ type: 'choice', options: ['a', ''], answer: 0 }), ['options']);
  assert.deepEqual(codes({ type: 'fill', text: '沒有空格' }), ['blanks']);
  assert.deepEqual(codes({ type: 'fill', text: '他拿出[雨傘]。' }, '他拿出膠袋。'), ['notInPassage']);
  assert.deepEqual(codes({ type: 'match', pairs: [['a', 'x'], ['b', 'x']] }), ['samePairs']);
  assert.deepEqual(codes({ type: 'calc', answer: '9', expression: '2 + 3' }), ['expressionAnswer']);
  assert.deepEqual(codes({ type: 'dictation', word: 'cat', lang: 'zh' }), ['writeHan']);
  assert.deepEqual(codes({ type: 'choice', prompt: '他们去哪里', options: ['a', 'b'], answer: 0 }), ['simplified']);
  assert.deepEqual(codes({ type: 'choice', prompt: '一個人在台灣，後來只有幾隻鳥。', options: ['a', 'b'], answer: 0 }), []);
});
test('a pupil keeps the same shuffle, and it never gives the answer away', () => {
  for (let i = 0; i < 200; i++) {
    const order = core.shuffled(4, `S${i}:q`);
    assert.deepEqual(order, core.shuffled(4, `S${i}:q`));
    assert.deepEqual([...order].sort(), [0, 1, 2, 3]);
    assert.notDeepEqual(order, [0, 1, 2, 3]);
  }
});

// ------------------------------------------------------------------ storage, both kinds
async function fixture(t, mode) {
  const students = [['S001', 'P3', 'A組'], ['S002', 'P3', 'B組'], ['S003', 'P4', 'A組']];
  const data = {};
  let db, chain = Promise.resolve();
  if (mode === 'postgres') {
    db = new PGlite();
    t.after(() => db.close());
    await db.exec("CREATE TABLE Users(StudentID VARCHAR(20) PRIMARY KEY); INSERT INTO Users VALUES('S001'),('S002'),('S003'),('T001'),('T002')");
  }
  const query = async (target, text, values = []) => values.length ? target.query(text, values) : (await target.exec(text)).at(-1);
  const database = { getPool: () => ({ query: (text, values) => query(db, text, values) }), withTransaction: fn => { const work = chain.then(() => db.transaction(tx => fn({ query: (text, values) => query(tx, text, values) }))); chain = work.catch(() => {}); return work; } };
  const rows = students.map(([studentId, className, chineseGroup], i) => ({ academicYear: '2026-27', studentId, name: `同學${i + 1}`, role: 'student', className, classNo: i + 1, chineseGroup }));
  const years = { getCurrentAcademicYear: async () => '2026-27', listEnrollments: async () => rows, findEnrollment: async (_year, id) => rows.find(row => row.studentId === id) || null };
  const grants = []; const state = { failCoins: false };
  const pets = { grantCoins: async (actor, ids, amount, options) => { if (state.failCoins) throw Error('down'); if (!grants.some(item => item.key === options.idempotencyKey)) grants.push({ actor, ids, amount, key: options.idempotencyKey }); } };
  const filename = path.join(root, 'online-homework-app/repository.js'), native = createRequire(filename), module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), { module, exports: module.exports, console: { ...console, warn() {} }, Date, structuredClone, Buffer, Intl, Error, process,
    require: id => id === '../config' ? { db: { mode } } : id.endsWith('jsonStore') ? { load: () => data, save() {} } : id.endsWith('/db/database') ? database : id.endsWith('academic-years.repo') ? years : id.endsWith('pet.repo') ? pets : native(id) }, { filename });
  return { repo: module.exports, grants, state, db };
}
const teacher = { id: 'T001', name: '陳老師' };
const content = () => ({ title: '減少廢物', subject: 'chinese', grade: 'P3', passage: { title: '', text: '他從背包裏拿出膠袋。' }, questions: [
  { id: 'c', type: 'choice', prompt: '他拿出甚麼？', options: ['膠袋', '雨傘', '書本'], answer: 0 },
  { id: 'f', type: 'fill', prompt: '填充', text: '他從[背包]裏拿出膠袋。' }, { id: 's', type: 'short', prompt: '為甚麼？' }] });
const all = { c: [0], f: [['書包'], ['背包']], s: ['愛護環境'] };

for (const mode of ['json', 'postgres']) test(`${mode}: a homework from draft to re-marking`, async t => {
  const { repo, grants, state, db } = await fixture(t, mode);
  const plain = value => JSON.parse(JSON.stringify(value));
  const rejects = (work, pattern) => assert.rejects(work, error => { assert.match(error.message, pattern); return true; });
  const made = await repo.create(teacher, content());
  await rejects(repo.openForStudent(made.id, 'S001'), /找不到/);
  await rejects(repo.saveContent(made.id, 'T002', content(), 1), /只有出題老師/);
  const saved = await repo.saveContent(made.id, 'T001', { ...content(), title: '減少廢物二' }, 1);
  assert.equal(saved.revision, 2);
  await rejects(repo.saveContent(made.id, 'T001', content(), 1), /另一個分頁/);
  // Recorded readings are kept beside the homework and go when it goes.
  const clip = n => `0f8fad5b-d9cb-469f-a165-7086772895${n}0`;
  for (const n of [1, 2, 2]) await repo.putClip({ id: clip(n), ownerId: 'T001', homeworkId: made.id, mime: 'audio/mpeg', bytes: Buffer.from('sound'), marks: [0, n] });
  assert.deepEqual(plain([...await repo.listClips(made.id)]), [[clip(1), [0, 1]], [clip(2), [0, 2]]]);
  await repo.keepClips(made.id, [clip(2)]);
  assert.equal(await repo.getMedia(clip(1)), null);
  assert.equal((await repo.getMedia(clip(2))).spoken, false);
  await rejects(repo.setSpeech(made.id, 'T002', {}), /只有出題老師/);
  await repo.setSpeech(made.id, 'T001', { voice: 'wanlung', fixes: [] });
  assert.deepEqual([(await repo.get(made.id)).revision, (await repo.get(made.id)).speech.voice], [2, 'wanlung']);
  await repo.keepClips(made.id, []);
  assert.equal((await repo.listClips(made.id)).size, 0);
  const empty = await repo.create(teacher, {});
  await rejects(repo.publish(empty.id, 'T001', {}), /功課名稱/);
  await rejects(repo.publish(made.id, 'T001', { coins: 9999 }), /金幣/);
  await rejects(repo.publish(made.id, 'T001', { dueDate: '2026-13-45' }), /截止日期/);
  const rules = [{ classNames: ['P3'], groupField: 'chineseGroup', groupNames: ['A組'] }];
  await repo.publish(made.id, 'T001', { audience: rules, dueDate: '2020-01-01', coins: 50 });
  await rejects(repo.saveContent(made.id, 'T001', content(), 3), /已派發/);

  assert.deepEqual((await repo.listForStudent('S001')).map(row => [row.id, row.state, row.overdue, row.questionCount]), [[made.id, 'new', true, 3]]);
  assert.equal((await repo.listForStudent('S002')).length, 0);
  await rejects(repo.openForStudent(made.id, 'S002'), /找不到/);
  await rejects(repo.submit(made.id, 'S003', all), /找不到/);

  await repo.saveProgress(made.id, 'S001', { c: [0], f: [['書包']], junk: [1] });
  await repo.saveProgress(made.id, 'S001', { c: [0] });
  assert.deepEqual(plain((await repo.openForStudent(made.id, 'S001')).submission.answers), { c: [0], f: [['書包']] }, 'an older copy never replaces a fuller one');
  await rejects(repo.withdraw(made.id, 'T001'), /已有學生/);
  await rejects(repo.submit(made.id, 'S001', { c: [0] }), /未完成/);

  // A spoken answer counts only once the teacher can hear it.
  const voice = n => `0f8fad5b-d9cb-469f-a165-70867728950${n}`, bytes = Buffer.from('sound');
  const record = (id, studentId = 'S001') => repo.putRecording({ id, studentId, homeworkId: made.id, questionId: 's', mime: 'audio/mpeg', bytes });
  const spoken = id => ({ ...all, s: [{ text: '愛護環境', audio: id }] });
  await assert.rejects(repo.submit(made.id, 'S001', spoken(voice(1))), error => { assert.deepEqual([error.code, error.question], ['RECORDING_MISSING', 's']); return true; });
  await record(voice(9), 'S003');
  await rejects(repo.submit(made.id, 'S001', spoken(voice(9))), /錄音/);
  await record(voice(1)); await record(voice(2)); await record(voice(2));
  assert.deepEqual([await repo.getMedia(voice(1)), (await repo.getMedia(voice(2))).ownerId, Boolean(await repo.getMedia(voice(9)))], [null, 'S001', true], 'a new recording replaces only the same pupil’s last one');
  state.failCoins = true;
  const first = await repo.submit(made.id, 'S001', spoken(voice(2)));
  assert.deepEqual(plain(first.submission.answers.s), [{ text: '愛護環境', audio: voice(2) }]);
  await record(voice(3));
  assert.ok(await repo.getMedia(voice(2)), 'a recording that was handed in is never replaced');
  assert.equal(first.coins.paid, false);
  assert.deepEqual([first.submission.result.percent, first.submission.result.waiting, first.submission.late], [75, 1, true]);
  state.failCoins = false;
  const again = await Promise.all([repo.submit(made.id, 'S001', { ...all, c: [1, 2] }), repo.submit(made.id, 'S001', all)]);
  assert.deepEqual(plain(again[0].submission.answers.c), [0], 'the first copy handed in is the one that counts');
  assert.equal(grants.length, 1);
  assert.deepEqual([grants[0].amount, grants[0].actor], [50, 'T001']);

  await rejects(repo.setTeacherMarks(made.id, 'S001', { c: 1 }), /評分/);
  await rejects(repo.setTeacherMarks(made.id, 'S002', { s: 1 }), /未交/);
  assert.equal((await repo.setTeacherMarks(made.id, 'S001', { s: 1 }, { s: ' 做得好！ ', c: '不應儲存' })).result.percent, 83);
  assert.deepEqual(plain((await repo.openForStudent(made.id, 'S001')).submission.teacherMarks), { s: 1, '*': { s: '做得好！' } }, 'a comment is kept beside the mark, only for work a teacher marks');
  assert.equal((await repo.setTeacherMarks(made.id, 'S001', { s: 0.75 })).teacherMarks['*'].s, '做得好！', 'a new mark keeps the comment');
  assert.deepEqual(plain((await repo.setTeacherMarks(made.id, 'S001', { s: 1 }, { s: '' })).teacherMarks), { s: 1, '*': {} });
  await rejects(repo.setTeacherMarks(made.id, 'S001', { s: 0.6 }), /評分/);
  await rejects(repo.acceptAnswer(made.id, 'T002', { questionId: 'f', blank: 0, answer: '書包' }), /只有出題老師/);
  await repo.acceptAnswer(made.id, 'T001', { questionId: 'f', blank: 0, answer: '書包' });
  const results = await repo.results(made.id);
  assert.deepEqual(plain(results.students.map(row => [row.id, row.state, row.result?.percent])), [['S001', 'submitted', 100]]);
  assert.equal(results.homework.content.questions[1].text, '他從[背包|書包]裏拿出膠袋。');
  assert.equal('regrade' in results.homework, false);

  await repo.close(made.id, 'T001');
  assert.equal((await repo.listForStudent('S001'))[0].percent, 100, 'a closed homework still shows its result');
  const listed = await repo.listForTeacher('T001', 'mine');
  assert.deepEqual(plain(listed.find(row => row.id === made.id)).submitted, 1);
  assert.equal((await repo.listForTeacher('T002', 'all')).length, 1, 'colleagues never see a draft');
  const copy = await repo.duplicate(made.id, { id: 'T002', name: '李老師' });
  assert.deepEqual([copy.status, copy.ownerId], ['draft', 'T002']);
  const picture = await repo.putMedia('T001', 'image/jpeg', Buffer.from([1, 2, 3]));
  assert.deepEqual([...(await repo.getMedia(picture)).bytes], [1, 2, 3]);
  assert.equal(await repo.getMedia("x' OR 1=1"), null);
  if (db) assert.deepEqual((await db.query("SELECT bool_and(relrowsecurity) AS on FROM pg_class WHERE relname LIKE 'onlinehomework%' AND relkind='r'")).rows[0].on, true);
  await repo.remove(made.id, 'T001');
  assert.equal(await repo.getMedia(voice(2)), null, 'recordings go with the homework');
  assert.ok(await repo.getMedia(picture));
  assert.equal((await repo.listForStudent('S001')).length, 0);
});

// ------------------------------------------------------------------ Cloudflare, played by a local stand-in
test('AI answers are repaired, checked and refused safely', async t => {
  const { approved, solve } = require('./fixtures/homework-review.cjs');
  const calls = [], proofs = [], blind = []; let reply, verdict = approved, fits = solve;
  const server = http.createServer((req, res) => { let body = ''; req.on('data', part => { body += part; }); req.on('end', () => { if (JSON.parse(body).messages?.[0].content.includes('正在試做功課')) { blind.push(JSON.parse(body).messages[1].content); res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ success: true, result: { response: JSON.stringify({ checks: fits(blind.at(-1)) }) } })); } if (JSON.parse(body).messages?.[0].content.includes('負責校對')) { proofs.push(JSON.parse(body).messages[1].content); res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ success: true, result: { response: JSON.stringify({ checks: verdict(proofs.at(-1)) }) } })); } calls.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(body) }); const [status, data] = reply(calls.at(-1)); res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); }); });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const noExtraAccounts = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [[`CLOUDFLARE_ACCOUNT_ID${i + 2}`, ''], [`CLOUDFLARE_AI_TOKEN${i + 2}`, ''], [`CLOUDFLARE_ACCOUNT_NAME${i + 2}`, ''], [`OPENROUTER_API_KEY${i + 2}`, ''], [`OPENROUTER_ACCOUNT_NAME${i + 2}`, ''], [`GEMINI_API_KEY${i + 2}`, ''], [`GEMINI_ACCOUNT_NAME${i + 2}`, '']]).flat().concat([['CLOUDFLARE_ACCOUNT_NAME', ''], ['OPENROUTER_ACCOUNT_NAME', ''], ['GEMINI_ACCOUNT_NAME', '']]));
  Object.assign(process.env, { ...noExtraAccounts, GEMINI_API_KEY: '', OPENROUTER_API_KEY: '', CLOUDFLARE_ACCOUNT_ID: 'acct', CLOUDFLARE_AI_TOKEN: 'test', CLOUDFLARE_AI_BASE_URL: `http://127.0.0.1:${server.address().port}`, CLOUDFLARE_AI_TEXT_MODEL: '@cf/one,@cf/two' });
  t.after(() => { for (const key of Object.keys(process.env)) if (key.startsWith('CLOUDFLARE_')) delete process.env[key]; });
  const ai = require('../online-homework-app/lib/ai'), repo = require('../online-homework-app/repository'), sharp = require('sharp');
  const says = text => [200, { success: true, result: { choices: [{ message: { content: text } }] } }];
  const ask = { subject: 'chinese', grade: 'P3', level: 'normal', topic: '環保', passage: '他拿出膠袋。', counts: { choice: 2, calc: 1, fill: 1 } };
  reply = () => says(`<think>{"questions":[]}</think>好的：\n\`\`\`json\n${JSON.stringify({ questions: [
    { type: 'choice', prompt: '他拿出甚麼？', options: ['A. 膠袋', 'B. 傘', 'C. 書'], answer: '膠袋', evidence: '他拿出膠袋。' },
    { type: 'choice', prompt: '壞題', options: ['甲', '乙'], answer: '丙' }, { type: 'calc', prompt: '共有多少？', expression: '(2+3)×4', answer: '999' },
    { type: 'fill', prompt: '填', text: '他拿出[膠袋]。' }, { type: 'fill', prompt: '多出的', text: '[他]' }, { type: 'short', prompt: '沒有要求' }] })}\n\`\`\``);
  const made = await ai.questions(ask);
  assert.deepEqual([made.complete, made.questions], [false, []], 'a partial set cannot be added to the homework');
  assert.deepEqual(made.pending.map(item => item.type), ['choice', 'calc', 'fill']);
  assert.equal(made.pending[0].options[made.pending[0].answer], '膠袋');
  assert.equal(made.pending[1].answer, '20', 'the platform, not the AI, works out the answer');
  assert.equal(made.asked, 4);
  assert.equal(calls.length, 4, 'a loop of duplicate questions pauses after trying other writers');
  assert.equal(made.rounds[2].models.write, 'two');
  assert.deepEqual([made.stop, made.missing], ['stalled', { choice: 1 }]);
  assert.deepEqual(made.issues, ['duplicates']);
  assert.match(calls[1].body.messages[1].content, /請擬 1 題：choice 1 題/);
  // The first choice is asked again before the dearer one; a withdrawn model is not.
  const tried = async answer => { const from = calls.length; reply = answer; await ai.questions({ ...ask, counts: { calc: 1 } }).catch(() => {}); return calls.slice(from).map(call => call.url.split('/').pop()); };
  assert.deepEqual(await tried(() => says('not json')), ['one', 'one', 'two']);
  assert.deepEqual(await tried(() => [400, { success: false, errors: [{ code: 5028, message: 'withdrawn' }] }]), ['one', 'two']);
  // A wrong or missing verdict is not a pass.
  const pick = (...prompts) => () => says(JSON.stringify({ questions: prompts.map(prompt => ({ type: 'choice', prompt, options: ['甲', '乙'], answer: '甲' })) }));
  reply = pick('好題', '錯題'); verdict = text => text.includes('錯題') ? [{ n: 1, good: true }, { n: 2, good: false, why: '事實錯誤' }] : [{ n: 1, good: true }];
  const from = calls.length;
  assert.deepEqual((await ai.questions({ ...ask, counts: { choice: 2 } })).pending.map(item => item.prompt), ['好題']);
  assert.match(calls[from + 1].body.messages[1].content, /請擬 1 題[\s\S]*不要重複以下題目：[\s\S]*錯題/);
  assert.match(calls[from + 1].body.messages[1].content, /事實錯誤/);
  // One of each of the eight reading types. The first two batches leave only
  // 2 + 2 usable questions. A third batch must target exactly the four gaps.
  const { reading, readingBatch, decisions } = require('./fixtures/homework-review.cjs');
  const eight = { ...ask, passage: '我早上去公園做運動。我看見小鳥和小狗。', counts: Object.fromEntries(reading.map(q => [q.type, 1])) };
  const start = calls.length, progress = [];
  let batch = -1;
  reply = () => says(JSON.stringify({ questions: readingBatch(++batch) }));
  verdict = () => decisions(batch);
  const recovered = await ai.questions(eight, (step, percent, info) => progress.push([step, percent, info]));
  assert.deepEqual(recovered.questions.map(q => q.type), reading.map(q => q.type));
  assert.equal(recovered.complete, true);
  assert.deepEqual(recovered.pending, []);
  assert.deepEqual(recovered.rounds.map(r => r.kept), [2, 2, 4]);
  assert.deepEqual(recovered.missing, {});
  assert.equal(calls.length - start, 3);
  assert.match(calls[start + 1].body.messages[1].content, /請擬 6 題[\s\S]*欠缺明確線索/);
  assert.match(calls[start + 2].body.messages[1].content, /請擬 4 題：sort 1 題、order 1 題、match 1 題、mark 1 題/);
  assert.ok(progress.some(([, , info]) => info.round === 3 && info.kept === 4));
  assert.ok(progress.every(([, pc], i) => !i || pc >= progress[i - 1][1]));
  assert.deepEqual(recovered.rounds[0].models, { write: 'one', review: 'two', blind: 'two' }, 'when only two models are available both checks prefer the non-writer');
  assert.doesNotMatch(JSON.stringify(recovered.rounds), /欠缺明確線索|小狗/);
  reply = pick('好題', '錯題');
  verdict = () => null;
  await assert.rejects(ai.questions({ ...ask, counts: { choice: 2 } }), { code: 'AI_CHECK' });
  verdict = () => [{ n: 1, good: true }];
  assert.deepEqual((await ai.questions({ ...ask, counts: { choice: 2 } })).pending.map(q => q.prompt), ['好題'], 'missing verdict');
  verdict = approved;
  // A second right answer: 薯片 and 朱古力蛋糕 were both ordered. The answers are not shown
  // to this reading, and such a question is replaced.
  const letterOf = (text, option) => new RegExp(`([A-F])\\. ${option}`).exec(text.split('選項：').at(-1))?.[1];
  const menu = { type: 'choice', prompt: '「我」點了哪一樣食物？', options: ['薯片', '熱奶茶', '三文治', '朱古力蛋糕'], answer: '朱古力蛋糕' };
  const twice = { ...ask, passage: '我點了薯片和朱古力蛋糕，媽媽點了熱奶茶和三文治。', counts: { choice: 1 } };
  fits = text => text.includes('哪一樣') ? [{ n: 1, fits: ['薯片', '朱古力蛋糕'].map(item => letterOf(text, item)) }] : [{ n: 1, fits: [letterOf(text, '熱奶茶')] }];
  let turn = 0;
  reply = () => says(JSON.stringify({ questions: [turn++ ? { ...menu, prompt: '媽媽點了甚麼飲品？', options: ['熱奶茶', '橙汁', '豆漿'], answer: '熱奶茶' } : menu] }));
  assert.deepEqual((await ai.questions(twice)).questions.map(item => item.prompt), ['媽媽點了甚麼飲品？']);
  assert.ok(!/答案：/.test(blind.at(-1)) && blind.at(-1).includes('可以多於一個'));
  // With nothing better, the other right one is taken out of the choices.
  reply = () => says(JSON.stringify({ questions: [menu] }));
  const [mended] = (await ai.questions(twice)).questions;
  assert.deepEqual([[...mended.options].sort(), mended.options[mended.answer]], [['三文治', '朱古力蛋糕', '熱奶茶'].sort(), '朱古力蛋糕']);
  fits = () => null;
  await assert.rejects(ai.questions(twice), { code: 'AI_CHECK' });
  fits = solve;
  // Judging one question at a time, whatever its kind.
  const settled = (question, found) => ai.settle({ id: 'z', ...question }, found);
  const two = { type: 'multi', options: ['甲', '乙', '丙', '丁'], answers: [0, 1] };
  assert.ok(settled(two, ['A', 'B']).question);
  assert.deepEqual(settled(two, ['A', 'B', 'D']).mended.options, ['甲', '乙', '丙']);
  assert.deepEqual(settled(two, ['A']), {}, 'an answer that is not right');
  const sorting = core.clean({ id: 'z', type: 'sort', prompt: '分類', groups: [{ name: '水果', items: ['蘋果', '香蕉', '橙'] }, { name: '蔬菜', items: ['菜心', '番茄', '白菜'] }, { name: '肉', items: ['雞', '牛'] }] });
  const cards = /項目：(.*)/.exec((await ai.fitting({ subject: 'science', grade: 'P3' }, [sorting]).catch(() => null), blind.at(-1)))[1].split('　').map(item => item.replace(/^\(\d+\) /, ''));
  const homes = cards.map(card => card === '番茄' ? ['A', 'B'] : [['蘋果', '香蕉', '橙'].includes(card) ? 'A' : ['菜心', '白菜'].includes(card) ? 'B' : 'C']);
  assert.deepEqual(settled(sorting, homes).question.groups.map(group => group.items.length), [3, 2, 2], 'a card that fits two groups is taken out');
  assert.deepEqual(settled(sorting, cards.map(() => ['A', 'B'])), {});
  // Sorting two cards into two boxes is too little; it is asked for again.
  const tiny = { type: 'sort', prompt: '分類', groups: [{ name: '甲', items: ['一'] }, { name: '乙', items: ['二'] }] }, full = { ...tiny, groups: ['甲', '乙', '丙'].map((name, i) => ({ name, items: [1, 2, 3].map(n => `${name}${n + i}`) })) };
  turn = 0; reply = () => says(JSON.stringify({ questions: [turn++ ? full : tiny] }));
  const [sort] = (await ai.questions({ ...ask, passage: '', counts: { sort: 1 } })).questions;
  assert.deepEqual([turn, sort.groups.length, sort.groups.flatMap(group => group.items).length], [2, 3, 9]);
  // How much there is to sort follows the level.
  const four = { ...tiny, groups: [{ name: '甲', items: ['一', '二'] }, { name: '乙', items: ['三', '四'] }] };
  const tries = async level => { const from = calls.length; reply = () => says(JSON.stringify({ questions: [four] })); assert.equal((await ai.questions({ ...ask, level, passage: '', counts: { sort: 1 } })).questions.length, 1, 'a small one is better than none'); return [calls.length - from, /2 個類別，全題合共 4 至 6|2 至 3 個類別|3 個類別（/.exec(calls[from].body.messages[1].content)?.[0]]; };
  assert.deepEqual(await tries('easy'), [1, '2 個類別，全題合共 4 至 6']);
  assert.deepEqual(await tries('ncs'), [1, '2 個類別，全題合共 4 至 6']);
  assert.deepEqual(await tries('normal'), [2, '2 至 3 個類別']);
  assert.deepEqual(await tries('hard'), [2, '3 個類別（']);
  assert.ok(!/SORT/.test(calls.at(-1).body.messages[1].content));
  // A word bank comes with wrong words, a few of them ticked; one that fits the gap is dropped.
  const gap = { type: 'fill', prompt: '填', text: '他拿出[膠袋|袋子]。', distractors: ['雨傘', '膠袋', '袋子', '背囊', '水壺', '雨傘', '帽子'] };
  reply = () => says(JSON.stringify({ questions: [gap] }));
  fits = text => [{ n: 1, fits: [['膠袋', '背囊'].map(word => new RegExp(`([A-R])\\. ${word}`).exec(text.split('詞語：')[1])[1])] }];
  const [filled] = (await ai.questions({ ...ask, counts: { fill: 1 } })).questions;
  assert.deepEqual([filled.bank, filled.spare, filled.extras], [true, ['雨傘', '水壺', '帽子'], ['雨傘', '水壺', '帽子']]);
  reply = () => says('{"distractors":["背囊","巧克力","膠袋","書本"]}');
  assert.deepEqual((await ai.distractors({ ...ask, question: filled, avoid: ['書本'] })).words, ['朱古力'], 'for a question made by hand, too');
  fits = solve;
  const usable = raw => Boolean(ai.toQuestion(raw, [raw.type], '', false, 'science'));
  assert.equal(usable({ type: 'fill', prompt: '填充', text: '植物需要[陽光]、[水分]和泥土。' }), false, 'blanks that may change places');
  assert.equal(usable({ type: 'fill', prompt: '填充', text: '[根]吸收水分，[葉]製造養分。' }), true);
  assert.equal(usable({ type: 'fill', prompt: '填充', text: '一[____]擦膠' }), false, 'a line is no answer');
  assert.equal(usable({ type: 'order', layout: 'sentence', prompt: '重組', items: ['played', 'They', 'football'], sentence: 'They played football.' }), false);
  assert.equal(usable({ type: 'order', layout: 'sentence', prompt: '重組', items: ['They', 'played', 'football'], sentence: 'They played football.' }), true);
  assert.equal(usable({ type: 'choice', prompt: 'Choose the word to complete the sentence.', options: ['a', 'an'], answer: 'an' }), false, 'the sentence is missing');
  assert.match(ai.toQuestion({ type: 'choice', prompt: 'Complete the sentence.', text: 'I ate ____ apple.', options: ['a', 'an'], answer: 'an' }, ['choice']).prompt, /I ate ____ apple/);
  // Each subject is asked for in its own way, and none but a reading task mentions a passage.
  const asks = async (subject, passage = '') => { const from = calls.length; const question=subject==='math'?{type:'calc',prompt:'3 + 4 = ?',answer:'7',expression:'3 + 4'}:{type:'short',prompt:'為甚麼？'}; reply = () => says(JSON.stringify({ questions: [question] })); await ai.questions({ ...ask, subject, passage, counts: { [question.type]: 1 } }); return calls[from].body.messages[1].content; };
  assert.match(await asks('math'), /不是閱讀理解。考數學概念/);
  assert.match(await asks('science'), /不是閱讀理解。考科學知識/);
  assert.doesNotMatch(await asks('chinese', '他拿出膠袋。'), /不是閱讀理解/);
  assert.match(await asks('science', '植物需要陽光。'), /科學科的學習重點/);
  // How far the work is only goes up, through writing, checking and replacing.
  const seen = []; let round = 0;
  reply = () => says(JSON.stringify({ questions: round++ ? [{ type: 'choice', prompt: '第二題', options: ['甲', '乙'], answer: '甲' }] : [{ type: 'choice', prompt: '第一題', options: ['甲', '乙'], answer: '甲' }] }));
  await ai.questions({ ...ask, counts: { choice: 2 } }, (step, percent) => seen.push([step, percent]));
  assert.deepEqual([...new Set(seen.map(item => item[0]))], ['write', 'check', 'more', 'recheck']);
  assert.ok(seen.every(([, percent], i) => percent <= 100 && (!i || percent >= seen[i - 1][1])), JSON.stringify(seen));
  // Marking: the work is read as it stands, and a suggestion that makes no sense is asked for again.
  let round2 = 0;
  const work = { question: { type: 'write', prompt: '開心的事', min: 50 }, subject: 'chinese', grade: 'P3', images: [], typed: '我很高與。' };
  reply = () => says(JSON.stringify(round2++ ? { mistakes: [{ wrong: '高與', right: '高興' }, { wrong: '已經', right: '己經' }, { wrong: '我', right: '我' }], reason: '太短', level: 2, comment: '寫得真誠，可以多寫什麼事。' } : { level: 9 }));
  const said = await ai.suggestMark(work);
  assert.deepEqual([said.mark, said.mistakes, said.comment], [0.25, [{ wrong: '高與', right: '高興' }], '寫得真誠，可以多寫甚麼事。']);
  reply = () => says('{"rows":[]}');
  assert.deepEqual(await ai.suggestMark({ ...work, images: [Buffer.from('x')], typed: '' }), { text: '' }, 'nothing to read, nothing to mark');
  assert.match(calls.at(-1).url, /qwen/, 'photos are read by the model that keeps mistakes');
  assert.equal(calls.at(-1).body.temperature, 0, 'and with nothing left to chance');
  const reads = async (subject, rows) => { let first = true; reply = () => { const answer = first ? { rows } : { mistakes: [], reason: '好', level: 4, comment: '寫得好。' }; first = false; return says(JSON.stringify(answer)); }; return (await ai.suggestMark({ ...work, subject, images: [Buffer.from('x')], typed: '' })).text; };
  assert.equal(await reads('chinese', ['今天我很高', '與。', '', '明天再去。']), '今天我很高與。\n明天再去。', 'lines of the paper become sentences again');
  assert.equal(await reads('english', ['My friend is', 'Tom.', '', 'He is kind.']), 'My friend is Tom.\nHe is kind.');
  // A supporting sentence copied with a slip becomes the one in the text; an invented one is left for the teacher.
  const story = '皮皮是一隻小蜜蜂。牠每天早上都很早起牀，飛到花園採花蜜。其他蜜蜂都很欣賞牠。';
  const proof = evidence => ai.toQuestion({ type: 'choice', prompt: '皮皮怎樣？', options: ['勤勞', '懶惰'], answer: '勤勞', evidence }, ['choice'], story, false, 'chinese');
  assert.equal(proof('牠每天早上都很早起牀，飛到花園裏採花蜜。').evidence, '牠每天早上都很早起牀，飛到花園採花蜜。');
  assert.equal(proof('皮皮是一隻小蜜蜂。其他蜜蜂都很欣賞牠。').evidence, '皮皮是一隻小蜜蜂。……其他蜜蜂都很欣賞牠。');
  // The same for a question made earlier, or after the teacher changes a word in the text.
  const forest = '皮皮非常勤勞，每天都會在樹林裏收集橡果。有一天，皮皮發現大樹生病了。';
  const looks = evidence => core.problems(core.clean({ id: 'a', type: 'choice', prompt: '皮皮每天做甚麼？', options: ['收集橡果', '唱歌'], answer: 0, byAi: true, evidence }), forest).map(item => item.code);
  assert.deepEqual(looks('皮皮非常勤勞，每天都在樹林裏收集橡果。'), []);
  assert.deepEqual(looks('皮皮每天都到河邊游泳。'), ['evidence']);
  assert.equal(core.problems(proof('皮皮喜歡唱歌和跳舞。'), story).some(item => item.code === 'evidence'), true);
  // A strand narrows what is asked, and the teacher's own settings are kept.
  const strand = async (extra, made) => { const from = calls.length; reply = () => says(JSON.stringify({ questions: [made] })); const { questions } = await ai.questions({ ...ask, passage: '', ...extra }); return { said: calls[from].body.messages[1].content, question: questions[0] }; };
  const written = await strand({ category: 'writing', counts: { write: 1 }, task: { genre: '日記', min: 150, give: false } }, { type: 'write', prompt: '寫一篇日記。', words: ['開心', '難忘'], min: 20, sample: '今天很開心。' });
  assert.match(written.said, /這是寫作功課[\s\S]*文體是「日記」，字數不少於 150 字/);
  assert.deepEqual([written.question.min, written.question.words || []], [150, []]);
  const spoken = await strand({ category: 'speaking', counts: { speak: 1 }, task: { kind: 'talk' } }, { type: 'speak', prompt: '介紹你的家人。', text: '不應出現' });
  assert.match(spoken.said, /個人短講/);
  assert.ok(!spoken.question.text, 'a talk has nothing to read out');
  const answered = await strand({ category: 'speaking', counts: { speak: 1 }, task: { kind: 'answer' } }, { type: 'speak', prompt: '你最喜歡哪一科？為甚麼？', text: '不應出現' });
  assert.match(answered.said, /回答問題/);
  assert.ok(!answered.question.text);
  const word = await strand({ category: 'speaking', counts: { word: 1 } }, { type: 'word', word: '書包', meaning: 'school bag' });
  assert.deepEqual([word.question.word, word.question.jyutping], ['書包', 'syu1 baau1']);
  assert.match((await strand({ subject: 'math', category: 'measures', counts: { calc: 1 } }, { type: 'calc', prompt: '共多少？', expression: '2+3' })).said, /只考「度量」範疇[\s\S]*"expression"/);
  const chart = (grade, topic) => strand({ subject: 'math', category: 'data', grade, topic, counts: { tool: 1 } }, { type:'tool',tool:'chart',title:'水果',target:0,bars:[{name:'蘋果',value:4},{name:'梨',value:6},{name:'橙',value:8}] });
  assert.match((await chart('P3', '水果')).said, /不可考：複合棒形圖、折線圖、平均數、圓形圖/);
  await assert.rejects(chart('P3', '平均數'));
  assert.doesNotMatch((await chart('P6', '水果')).said, /不可考：/);
  const sum = (answer, expression) => ai.toQuestion({ type: 'choice', prompt: '共多少？', options: ['12 元', '15 元'], answer, expression }, ['choice'], '', false, 'math');
  assert.ok(sum('12 元', '3×4'));
  assert.equal(sum('15 元', '3×4'), null, 'an answer its own sum does not give');
  // Several answers and listening must be complete, and say nothing in advance.
  const multi = (answers, options = ['豆', '魚', '糖', '汽水']) => ai.toQuestion({ type: 'multi', prompt: '哪些含豐富蛋白質？選出所有正確答案。', options, answers }, ['multi'], '', false, 'science');
  assert.deepEqual(core.correctText(multi(['A. 豆', '魚'])).split('、').sort(), ['豆', '魚'].sort());
  for (const bad of [['豆'], ['豆', '肉'], ['豆', '魚', '糖', '汽水'], undefined]) assert.equal(multi(bad), null, String(bad));
  const hear = extra => ai.toQuestion({ type: 'listen', script: '旅行改在九時集合。', prompt: '幾時集合？', options: ['九時', '十時', '八時'], answer: '九時', ...extra }, ['listen'], '', false, 'chinese');
  assert.deepEqual([core.correctText(hear()), hear().plays, hear().script], ['九時', 2, '旅行改在九時集合。']);
  assert.equal(hear({ script: '' }), null);
  assert.equal(hear({ prompt: '旅行改在九時集合。幾時集合？' }), null, 'the question may not print what is to be heard');
  const sizes = (prompt, items) => ai.toQuestion({ type: 'order', layout: 'steps', prompt, items }, ['order'], '', false, 'math');
  assert.ok(sizes('由小至大排列', ['1/3', '1/2', '0.75']));
  assert.ok(sizes('由大至小排列', ['9', '5', '2']));
  assert.equal(sizes('由小至大排列', ['1/2', '1/3', '3/4']), null);
  assert.equal(ai.toQuestion({ type: 'choice', prompt: '下圖是甚麼？', options: ['甲', '乙'], answer: '甲' }, ['choice']), null, 'there is no picture to look at');
  // Mistakes real models made on 2026-12-26.
  const text = '中午，我們吃午餐。爺爺拿出布袋。下山後，把水樽放進回收箱。';
  const order = quotes => ai.toQuestion({ type: 'order', layout: 'steps', prompt: '排列', items: ['吃午餐', '拿出布袋', '放進回收箱'], quotes }, ['order'], text);
  assert.ok(order(['中午，我們吃午餐', '爺爺拿出布袋', '把水樽放進回收箱']));
  assert.equal(order(['中午，我們吃午餐', '把水樽放進回收箱', '爺爺拿出布袋']), null, 'steps in the wrong order');
  const calc = expression => ai.toQuestion({ type: 'calc', prompt: '找回多少元？', expression }, ['calc']);
  assert.deepEqual(core.problems(ai.toQuestion({ type: 'order', layout: 'steps', prompt: '排列', items: ['放進回收箱', '吃午餐'], evidence: '爺爺拿出布袋' }, ['order'], text), text).map(item => item.code), ['noEvidence'], 'an unchecked order is flagged');
  assert.equal(calc('1000 - (680 + 350)'), null, 'change can never be negative');
  assert.equal(calc('10 ÷ 3'), null, 'a third of a box');
  assert.equal(calc('7 ÷ 2').answer, '3.5');
  assert.equal(ai.toQuestion({ type: 'fill', prompt: '填充', text: '他有[背包|背包|書包]。' }, ['fill']).text, '他有[背包|書包]。');
  assert.equal(ai.readable('分了 $\\frac{3}{4}$ 盒，即 1\\frac{1}{2} 倍，$2 \\times 3$，每罐 $8 元，共 $16 元'), '分了 3/4 盒，即 1 1/2 倍，2 × 3，每罐 $8 元，共 $16 元');
  assert.equal(ai.readable(JSON.parse('"用了 $\\frac{2}{5}$"')), '用了 2/5');
  assert.equal(ai.toQuestion({ type: 'calc', prompt: '再買多少袋？', expression: '10 ÷ 3', unit: '袋' }, ['calc'], '', true), null);
  assert.equal(ai.toQuestion({ type: 'fill', prompt: '填充：裝了[沉重的]石頭', text: '裝了[沉重的]石頭' }, ['fill']).prompt, '填上正確的答案。');
  assert.deepEqual(core.problems(q({ type: 'fill', prompt: '找出背包', text: '[背包]' })).map(item => item.code), ['answerShown']);
  assert.deepEqual(core.problems(q({ type: 'fill', prompt: '填', text: '[背包]', bank: true })).map(item => item.code), ['bankAlone']);
  assert.deepEqual(core.problems(q({ type: 'fill', prompt: '填', text: '[背包]', bank: true, extras: ['書', '背包'] })).map(item => item.code), ['bankAnswer']);
  assert.deepEqual(core.problems(order(['中午，我們吃午餐', '爺爺拿出布袋', '把水樽放進回收箱']), text), []);
  assert.equal(ai.toQuestion({ type: 'fill', prompt: '把答案寫在方括號內，例如：爺爺', text: '[a]' }, ['fill']), null, 'the example copied back');
  assert.equal(ai.toQuestion({ type: 'fill', prompt: '填充', text: '他有[背包]。', hint: '答案是背包' }, ['fill']).hint, undefined, 'a hint that tells');
  assert.match(calls[0].url, /\/accounts\/acct\/ai\/run\/@cf\/one$/);
  assert.equal(calls[0].auth, 'Bearer test');

  reply = call => call.url.endsWith('one') ? [410, { success: false, errors: [{ code: 5028 }] }] : says('{"title":"郊遊","text":"第一段有很多很多很多很多很多字。\\n第二段也有很多很多字。"}');
  assert.equal((await ai.passage({ ...ask, length: 100, words: [] })).title, '郊遊', 'a withdrawn model hands over to the next');
  // 「生成課文」 sometimes produced the whole worksheet, with the exercises inside text.
  const diary = '今天是星期六，我早早醒來。窗外的天空已經亮了，鳥兒在樹枝上唱歌。\n回到家後，我開始溫習功課。我希望這個美好的早晨，能讓我學習得更專注。';
  const exercises = '請閱讀上面的日記，然後回答問題。\n問題一：日記的作者在星期幾寫這篇日記？\nA. 星期五\nB. 星期六';
  const generate = (extra = {}) => ai.passage({ ...ask, topic: '早上', genre: '日記', length: 200, words: [], ...extra });
  const beforeDiary = calls.length;
  reply = () => says(JSON.stringify({ title: 'P3中國語文網上功課：早上日記閱讀理解', text: diary + '\n' + exercises }));
  assert.deepEqual(await generate(), { title: '早上日記', text: diary });
  assert.equal(calls.length, beforeDiary + 1, 'a usable passage needs no second request');
  assert.doesNotMatch(calls.at(-1).body.messages[0].content, /擬寫網上功課|選擇題的錯誤選項/);
  assert.match(calls.at(-1).body.messages[0].content, /不要出題/);
  reply = () => says(JSON.stringify({ title: '早上', text: diary }));
  assert.deepEqual(await generate(), { title: '早上', text: diary });
  const speech = '「你喜歡早上跑步嗎？」小明問。「喜歡！」我答。\n讀完故事後，我終於能回答媽媽的問題了。\n我們訂了兩個目標。\n1. 早起。\n2. 做運動。';
  for (const tail of ['問題一：他們有甚麼目標？', '\n**閱讀理解**\n1. 誰喜歡跑步？', '\n誰喜歡跑步？\nA. 朋友\nB. 我']) {
    reply = () => says(JSON.stringify({ title: '早晨', text: speech + tail }));
    assert.equal((await generate({ listening: true })).text, speech);
  }
  const english = '“Is it time for breakfast?” I asked. Dad smiled and gave me a bowl of porridge.';
  reply = () => says(JSON.stringify({ title: 'Breakfast', text: english + '\nComprehension questions:\nQuestion 1: Who smiled?' }));
  assert.equal((await generate({ subject: 'english' })).text, english);
  let attempts = 0;
  reply = () => says(JSON.stringify({ title: '早上', text: ++attempts === 1 ? exercises : diary }));
  assert.equal((await generate()).text, diary, 'only questions: try the next response');
  assert.equal(attempts, 2);
  const refused = async (answer, code) => { reply = () => answer; await assert.rejects(ai.questions(ask), error => { assert.equal(error.code, code); return true; }); };
  await refused([429, { success: false, errors: [{ code: 3036 }] }], 'AI_QUOTA');
  await refused([429, { success: false, errors: [{ code: 4006 }] }], 'AI_QUOTA');
  await refused([403, { success: false, errors: [{ code: 10000 }] }], 'AI_KEY');
  await refused(says('對不起，我不能。'), 'AI_FORMAT');
  await refused([500, 'x'], 'AI_BUSY');
  reply = call => call.body.messages ? says('{"prompt":"a park"}') : [200, { success: true, result: { image: Buffer.from('jpg').toString('base64') } }];
  assert.equal((await ai.picture({ description: '公園', style: 'cartoon' })).toString(), 'jpg');
});

test('reading aloud and words to learn are never all thrown away by the check', async t => {
  let written = 0, refuse = true;
  const asked = [], proofs = [], texts = ['金像硬幣，木像大樹，水像小河，火像太陽，土像田地。這些都是大自然的好朋友。', '山上有樹木，河裏有清水。太陽溫暖大地，農夫在田裏種菜，大家都很快樂。'];
  const server = http.createServer((req, res) => { let body = ''; req.on('data', part => { body += part; }); req.on('end', () => {
    const [system, user] = JSON.parse(body).messages.map(message => message.content), proof = system.includes('負責校對');
    (proof ? proofs : asked).push(user);
    const questions = [{ type: 'speak', prompt: '請朗讀下面的文字，並錄音。', text: texts[written % 2] }, { type: 'word', word: ['火', '水'][written % 2], meaning: ['fire', 'water'][written % 2] }];
    if (!proof) written++;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ success: true, result: { response: JSON.stringify(proof ? { checks: [1, 2].map(n => ({ n, why: '沒有答案', good: !(typeof refuse === 'function' ? refuse(n, proofs.length) : refuse) })) } : { questions }) } }));
  }); });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const noExtraAccounts = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [[`CLOUDFLARE_ACCOUNT_ID${i + 2}`, ''], [`CLOUDFLARE_AI_TOKEN${i + 2}`, ''], [`CLOUDFLARE_ACCOUNT_NAME${i + 2}`, ''], [`OPENROUTER_API_KEY${i + 2}`, ''], [`OPENROUTER_ACCOUNT_NAME${i + 2}`, ''], [`GEMINI_API_KEY${i + 2}`, ''], [`GEMINI_ACCOUNT_NAME${i + 2}`, '']]).flat());
  Object.assign(process.env, { ...noExtraAccounts, GEMINI_API_KEY: '', OPENROUTER_API_KEY: '', CLOUDFLARE_ACCOUNT_ID: 'acct', CLOUDFLARE_AI_TOKEN: 'test', CLOUDFLARE_AI_BASE_URL: `http://127.0.0.1:${server.address().port}`, CLOUDFLARE_AI_TEXT_MODEL: '@cf/one' });
  t.after(() => { for (const key of Object.keys(process.env)) if (key.startsWith('CLOUDFLARE_')) delete process.env[key]; });
  const ai = require('../online-homework-app/lib/ai');
  const ask = { subject: 'chinese', category: 'speaking', grade: 'P3', level: 'normal', topic: '金木水火土', passage: '', counts: { speak: 1, word: 1 }, task: { kind: 'read', length: 60 } };
  // A check that refuses everything: the teacher still gets both, and judges for themselves.
  const made = await ai.questions(ask);
  assert.deepEqual(made.questions.map(item => item.type).sort(), ['speak', 'word']);
  assert.equal(made.questions.find(item => item.type === 'word').word, '火');
  assert.match(proofs[0], /沒有標準答案，這不是問題/);
  assert.ok(asked[1].includes(texts[0].slice(0, 20)), 'a text to read is told apart by its words, not by the sentence every such question begins with');
  // Refused once only: the new text is taken, though its question reads the same.
  written = 0; proofs.length = 0; refuse = (n, round) => round === 1 && n === 1;
  const again = await ai.questions(ask);
  assert.equal(again.questions.find(item => item.type === 'speak').text, texts[1]);
  // A question with an answer that the check calls wrong is still never given out.
  assert.equal(ai.keepable({ type: 'choice' }), false);
});

test('when Cloudflare’s allowance is gone, a free model further down still writes the questions', async t => {
  const asked = [], server = http.createServer((req, res) => { let body = ''; req.on('data', part => { body += part; }); req.on('end', () => {
    const { model = req.url.split('/').pop(), stream } = JSON.parse(body || '{}'); asked.push(model);
    if (/glm/.test(model) || /ai\/run/.test(req.url)) { res.writeHead(429, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(/glm/.test(model) ? { error: { code: 429, message: 'busy upstream' } } : { success: false, errors: [{ code: 4006 }] })); }
    res.setHeader('Content-Type', 'text/event-stream');
    res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: '{"title":"郊遊","text":"星期天，爺爺帶我去郊遊。我們在草地上吃午餐，十分快樂。"}' }, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`);
  }); });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`, names = ['OPENROUTER_API_KEY', 'OPENROUTER_BASE_URL'];
  t.after(() => { server.close(); for (const key of Object.keys(process.env)) if (key.startsWith('CLOUDFLARE_') || names.includes(key)) delete process.env[key]; });
  const noExtraAccounts = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [[`CLOUDFLARE_ACCOUNT_ID${i + 2}`, ''], [`CLOUDFLARE_AI_TOKEN${i + 2}`, ''], [`CLOUDFLARE_ACCOUNT_NAME${i + 2}`, ''], [`OPENROUTER_API_KEY${i + 2}`, ''], [`OPENROUTER_ACCOUNT_NAME${i + 2}`, ''], [`GEMINI_API_KEY${i + 2}`, ''], [`GEMINI_ACCOUNT_NAME${i + 2}`, '']]).flat());
  Object.assign(process.env, { ...noExtraAccounts, GEMINI_API_KEY: '', OPENROUTER_API_KEY: 'stand-in-key', OPENROUTER_BASE_URL: base, CLOUDFLARE_ACCOUNT_ID: 'acct', CLOUDFLARE_AI_TOKEN: 'test', CLOUDFLARE_AI_BASE_URL: base, CLOUDFLARE_AI_TEXT_MODEL: '', CLOUDFLARE_AI_READ_MODEL: '' });
  const made = await require('../online-homework-app/lib/ai').passage({ subject: 'chinese', grade: 'P3', level: 'normal', topic: '郊遊', length: 60, words: [] });
  assert.equal(made.title, '郊遊');
  assert.deepEqual(asked, ['z-ai/glm-5.3:free', 'qwen3.8-27b', 'nvidia/nemotron-3.5-super-vl:free'], 'Gemma, on the same allowance, is not asked');
});

test('pictures for all options are planned together, drawn separately with a shared reference', async t => {
  const media = require('../online-homework-app/lib/media'), ai = require('../online-homework-app/lib/ai'), repo = require('../online-homework-app/repository'), sharp = require('sharp');
  const { fetch: real } = global, before = { ...process.env };
  const noExtraAccounts = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [[`CLOUDFLARE_ACCOUNT_ID${i + 2}`, ''], [`CLOUDFLARE_AI_TOKEN${i + 2}`, ''], [`CLOUDFLARE_ACCOUNT_NAME${i + 2}`, ''], [`OPENROUTER_API_KEY${i + 2}`, ''], [`OPENROUTER_ACCOUNT_NAME${i + 2}`, ''], [`GEMINI_API_KEY${i + 2}`, ''], [`GEMINI_ACCOUNT_NAME${i + 2}`, '']]).flat().concat([['CLOUDFLARE_ACCOUNT_NAME', ''], ['OPENROUTER_ACCOUNT_NAME', ''], ['GEMINI_ACCOUNT_NAME', '']]));
  const overrides = { ...noExtraAccounts, GEMINI_API_KEY: '', OPENROUTER_API_KEY: '', CLOUDFLARE_ACCOUNT_ID: 'acct', CLOUDFLARE_AI_TOKEN: 'test', CLOUDFLARE_AI_TEXT_MODEL: '@cf/one' };
  Object.assign(process.env, overrides);
  t.after(() => { global.fetch = real; for (const key of Object.keys(overrides)) if (before[key] === undefined) delete process.env[key]; else process.env[key] = before[key]; });
  const plan = { fits: true, who: true, known: false, look: '皮皮是啡色松鼠', character: 'a brown squirrel', place: 'a forest', scenes: ['澆水', '唱歌', '找兔子', '收集橡果'].map((zh, i) => ({ zh, en: `the squirrel does ${i}` })) };
  const drawn = [], asked = [];
  global.fetch = async (url, options) => {
    if (options.body instanceof FormData) { drawn.push({ url, type: options.headers['Content-Type'], prompt: options.body.get('prompt'), size: options.body.get('width'), like: options.body.has('input_image_0') }); return Response.json({ success: true, result: { image: (await sharp({ create: { width: 32, height: 32, channels: 3, background: 'red' } }).jpeg().toBuffer()).toString('base64') } }); }
    asked.push(JSON.parse(options.body).messages[1].content);
    return Response.json({ success: true, result: { choices: [{ message: { content: JSON.stringify(plan) } }] } });
  };
  const ask = { passage: '小松鼠皮皮每天收集橡果。', prompt: '皮皮每天做甚麼？', options: ['照顧大樹', '唱歌', '找小兔子', '收集橡果'], wanted: [0, 1, 2, 3], style: 'cartoon', like: Buffer.from('old') };
  const tasks = [{ prompt: '背心是甚麼顏色？' }];
  const originalFetch = global.fetch;
  global.fetch = async (url, options) => {
    const content = JSON.parse(options.body).messages[1].content;
    const isReview = Array.isArray(content);
    assert.match(isReview ? content[0].text : content, /背心是甚麼顏色/);
    if (isReview) assert.equal(content.filter(part => part.type === 'image_url').length, 2);
    const result = isReview ? { checks: [{ ok: true }, { ok: false }] } : { cover: '', questions: [{ n: 1, fits: false }] };
    return Response.json({ success: true, result: { choices: [{ message: { content: JSON.stringify(result) } }] } });
  };
  const safe = await ai.planPictures({ passage: ask.passage, assessment: tasks, cover: true, list: [ask] });
  assert.deepEqual([safe.cover, safe.sets[0].fits, safe.model], ['', false, '@cf/one']);
  assert.equal(await ai.reviewPictures({ assessment: tasks, images: [Buffer.from('D'), Buffer.from('E')] }), false);
  global.fetch = originalFetch;
  const all = await ai.pictureSet(ask);
  assert.ok(ask.options.every(option => asked[0].includes(option)) && asked[0].includes(ask.passage), 'the text, the question and every option are read');
  assert.equal(drawn.length, 4, 'one drawing per option');
  assert.match(drawn[0].url, /flux-2-klein-4b$/);
  assert.equal(drawn[0].type, undefined, 'a form sets its own type');
  drawn.forEach(({ prompt, like }, i) => {
    assert.deepEqual(prompt.match(/the squirrel does \d/g), ['the squirrel does ' + i]);
    assert.equal(like, true);
  });
  assert.deepEqual([all.look, all.items.map(item => item.scene), all.images.length], [{ text: '皮皮是啡色松鼠', en: 'a brown squirrel' }, ['澆水', '唱歌', '找兔子', '收集橡果'], 4]);

  plan.known = true;
  const again = await ai.pictureSet({ ...ask, look: { text: '皮皮是啡色松鼠，戴紅圍巾', en: 'a brown squirrel, red scarf' }, wanted: [2], scenes: ['', '', '在樹後找兔子', ''] });
  assert.equal(drawn[4].like, true, 'one drawn again follows the others');
  assert.match(drawn[4].prompt, /the squirrel does 2.*red scarf/);
  assert.deepEqual([again.look.text, again.items], ['皮皮是啡色松鼠，戴紅圍巾', [{ i: 2, scene: '在樹後找兔子' }]], 'the teacher’s words stay');
  plan.fits = false;
  assert.equal((await ai.pictureSet(ask)).images, undefined, 'nothing is drawn, or paid for, when pictures cannot tell the options apart');
  assert.equal(drawn.length, 5);
  assert.ok((await ai.pictureSet({ ...ask, force: true })).images);

  // White lines are cut off, wherever they are, and a white thing on white keeps its picture.
  const colours = ['#c0392b', '#2980b9', '#27ae60', '#ffffff'];
  const sheet = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#ffffff' } }).composite(await Promise.all(colours.map(async (background, i) => ({ input: await sharp({ create: { width: 460, height: 470, channels: 3, background } }).png().toBuffer(), left: i % 2 ? 530 : 28, top: i > 1 ? 520 : 22 })))).png().toBuffer();
  const cut = await media.panels(sheet, 2, 2, 4);
  for (const [i, bytes] of cut.entries()) {
    const { data, info } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
    assert.deepEqual([info.width, info.height], [640, 640]);
    const want = colours[i].match(/\w\w/g).map(hex => Number.parseInt(hex, 16));
    for (const at of [0, 639 * 3, (640 * 640 - 1) * 3, 320 * 641 * 3]) assert.ok(want.every((value, c) => Math.abs(value - data[at + c]) < 14), `panel ${i} has no white edge`);
  }
  const kept = repo.cleanContent({ look: { text: '皮皮是松鼠', en: 'a squirrel', like: 'x', style: 'cartoon', other: 1 } });
  assert.deepEqual(kept.look, { text: '皮皮是松鼠', en: 'a squirrel', style: 'cartoon' });
  assert.equal(repo.cleanContent({}).look, undefined);
});

test('the running site keeps pupils, teachers and drafts apart', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-online-homework-'));
  const file = path.join(dir, 'db.json');
  const passwordhash = require('bcrypt').hashSync('fixture-password', 4);
  fs.writeFileSync(file, JSON.stringify({ users: ['T001', 'S001', 'S002'].map(studentid => ({ studentid, name: studentid, role: studentid[0] === 'T' ? 'teacher' : 'student', classname: 'P3', classno: 1, language: 'zh-HK', passwordhash })) }));
  const port = String(5100 + Math.floor(Math.random() * 400));
  const speechLog = path.join(dir, 'speech.log');
  const noExtraAccounts = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [[`CLOUDFLARE_ACCOUNT_ID${i + 2}`, ''], [`CLOUDFLARE_AI_TOKEN${i + 2}`, ''], [`CLOUDFLARE_ACCOUNT_NAME${i + 2}`, ''], [`OPENROUTER_API_KEY${i + 2}`, ''], [`OPENROUTER_ACCOUNT_NAME${i + 2}`, ''], [`GEMINI_API_KEY${i + 2}`, ''], [`GEMINI_ACCOUNT_NAME${i + 2}`, '']]).flat().concat([['CLOUDFLARE_ACCOUNT_NAME', ''], ['OPENROUTER_ACCOUNT_NAME', ''], ['GEMINI_ACCOUNT_NAME', '']]));
  const child = spawn(process.execPath, ['--require', './tests/fixtures/azure-voice-stand-in.cjs', 'server.js'], { cwd: root, stdio: 'ignore', env: { ...process.env, BUIO_SPEECH_LOG: speechLog, PORT: port, BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', NODE_ENV: 'test', SESSION_SECRET: 'online-homework-test', ...noExtraAccounts, GEMINI_API_KEY: '', OPENROUTER_API_KEY: '', CLOUDFLARE_ACCOUNT_ID: '', CLOUDFLARE_AI_TOKEN: '', GOOGLE_CREDENTIALS_JSON: '' } });
  t.after(() => { child.kill(); fs.rmSync(dir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`${base}/health/live`)).ok) break; } catch { /* starting */ } await new Promise(resolve => setTimeout(resolve, 100)); }
  const login = async id => { const response = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentId: id, password: 'fixture-password' }) }); assert.equal(response.status, 200, id); return response.headers.getSetCookie().map(item => item.split(';')[0]).join('; '); };
  const [T, S] = [await login('T001'), await login('S001')];
  const call = async (cookie, url, method = 'GET', body) => { const response = await fetch(`${base}/api/online-homework${url}`, { method, headers: { ...(cookie ? { cookie } : {}), 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: response.status, ...await response.json().catch(() => ({})) }; };
  assert.equal((await call('', '/meta')).status, 401);
  for (const [cookie, script] of [[T, 'teacher'], [S, 'student']]) {
    const page = await fetch(base + '/online-homework', { headers: { cookie } });
    assert.match(page.headers.get('cache-control'), /no-store/);
    assert.equal(page.headers.get('cloudflare-cdn-cache-control'), 'no-store');
    assert.ok((await page.text()).includes('/online-homework/js/' + script + '.js?'));
  }
  assert.equal((await call(S, '/')).status, 403);
  assert.equal((await call(S, '/ai/passage', 'POST', { topic: 'x' })).status, 403);
  const meta = await call(T, '/meta');
  assert.equal(meta.ai, false);
  assert.equal((await call(T, '/ai/passage', 'POST', { topic: 'x' })).code, 'AI_NOT_SET');
  for (const topic of meta.mathTopics) for (const question of (await call(T, '/math', 'POST', { topic: topic.id, count: 3 })).questions) {
    assert.deepEqual(core.problems(question), [], `${topic.id} ${question.prompt}`);
    assert.equal(core.sameNumber(question.prompt, question.answer), false, 'copying the question back is never an answer');
  }
  const { homework } = await call(T, '/', 'POST', { content: content() });
  assert.equal((await call(S, `/${homework.id}`)).status, 403);
  assert.equal((await call(S, `/mine/${homework.id}`)).status, 404);
  assert.equal((await call(T, `/${homework.id}/publish`, 'POST', { audience: [], coins: 5 })).status, 200);
  assert.equal((await call(S, '/mine')).homeworks.length, 1);
  assert.equal((await call(S, '/mine/' + homework.id)).homework.id, homework.id);
  assert.equal((await call(S, '/' + homework.id + '/results')).status, 403);
  const sent = await call(S, `/mine/${homework.id}/submit`, 'POST', { answers: all });
  assert.deepEqual([sent.submission.result.percent, sent.coins], [75, { amount: 5, paid: true }]);
  const sharp = require('sharp');
  const png = await sharp({ create: { width: 1600, height: 900, channels: 3, background: '#8ac' } }).png().toBuffer();
  const { id } = await call(T, '/media', 'POST', { data: `data:image/png;base64,${png.toString('base64')}` });
  const picture = await fetch(`${base}/api/online-homework/media/${id}`, { headers: { cookie: S } });
  assert.equal(picture.headers.get('content-type'), 'image/jpeg');
  assert.equal((await sharp(Buffer.from(await picture.arrayBuffer())).metadata()).width, 1024);
  assert.equal((await call(T, '/media', 'POST', { data: 'data:image/png;base64,AAAA' })).status, 400);
  const wav = Buffer.alloc(44 + 32000); wav.write('RIFF', 0); wav.writeUInt32LE(36 + 32000, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(32000, 40);
  for (let i = 0; i < 16000; i++) wav.writeInt16LE(Math.round(Math.sin(i / 6) * 9000), 44 + i * 2);
  const sound = await call(T, '/media', 'POST', { data: `data:audio/wav;base64,${wav.toString('base64')}` });
  const part = await fetch(`${base}/api/online-homework/media/${sound.id}`, { headers: { cookie: S, range: 'bytes=0-99' } });
  assert.deepEqual([part.status, part.headers.get('content-type'), (await part.arrayBuffer()).byteLength], [206, 'audio/mpeg', 100]);

  // Recorded reading: made once by the teacher, then only played.
  const spoken = () => fs.existsSync(speechLog) ? fs.readFileSync(speechLog, 'utf8').trim().split('\n') : [];
  const { homework: read } = await call(T, '/', 'POST', { content: { ...content(), passage: { title: '', text: '弟弟長大了。頭髮也長了。' }, questions: [{ id: 'q1', type: 'calc', prompt: '一加一', answer: '2' }, { id: 'q2', type: 'dictation', word: '長大', lang: 'zh' }] } });
  const make = async body => { const { job, ...rest } = await call(T, `/${read.id}/speech`, 'POST', body); if (!job) return rest; for (;;) { const state = await call(T, `/ai/${job}`); if (state.done) return state; await new Promise(resolve => setTimeout(resolve, 40)); } };
  assert.equal((await call(S, `/${read.id}/speech`, 'POST', {})).status, 403);
  const first = (await make({ voice: 'wanlung', fixes: [] })).result;
  assert.deepEqual([first.made, Object.keys(first.groups)], [3, ['p0', 'q:q1', 'w:q2']]);
  assert.match(spoken()[0], /zh-HK-WanLungNeural/);
  assert.equal(first.groups.p0.marks.length, 2);
  assert.ok(first.groups.p0.marks[1] > 0.6 && first.groups.p0.marks[1] < 0.9);
  assert.equal((await make({ voice: 'wanlung', fixes: [] })).result.made, 0, 'nothing is made twice');
  const second1 = (await make({ voice: 'wanlung', fixes: [{ word: '長大', jyutping: 'zoeng2 daai6' }, { word: '<b>', jyutping: 'zoeng2' }, { word: '頭', jyutping: '" x="1' }] })).result;
  assert.equal(second1.made, 2, 'only the pieces with that word are made again');
  assert.match(spoken().at(-1), /<phoneme alphabet="sapi" ph="zoeng 2 daai 6">長大<\/phoneme>了。.*頭髮也長了/);
  assert.equal(second1.groups['q:q1'].clip, first.groups['q:q1'].clip);
  assert.equal((await call(T, `/media/${first.groups.p0.clip}`)).status, 404, 'the replaced recording is gone');
  await call(T, `/${read.id}/publish`, 'POST', { audience: [] });
  const asked = spoken().length;
  const heard = await call(S, `/mine/${read.id}`);
  assert.deepEqual(heard.homework.speech, second1.groups);
  for (let i = 0; i < 3; i++) assert.equal((await fetch(`${base}/api/online-homework/media/${heard.homework.speech.p0.clip}`, { headers: { cookie: S } })).headers.get('content-type'), 'audio/mpeg');
  assert.equal(spoken().length, asked, 'a pupil who listens never reaches Azure');
  // A failure leaves the recordings pupils already have.
  assert.equal((await make({ voice: 'hiumaan', fixes: [{ word: '了', jyutping: 'm4' }] })).error.code, 'SPEECH_KEY');
  assert.deepEqual((await call(S, `/mine/${read.id}`)).homework.speech, second1.groups);
  assert.equal((await call(T, `/${read.id}`)).homework.speech.voice, 'wanlung');
  assert.deepEqual((await call(T, '/speech/readings?word=' + encodeURIComponent('長大'))).characters.map(item => item.readings[0]), ['zoeng2', 'daai6']);
  assert.equal((await call(T, '/speech/sample', 'POST', { voice: 'hiumaan', word: '長大', jyutping: 'zoeng9 daai6' })).status, 400);
  assert.match((await call(T, '/speech/sample', 'POST', { voice: 'hiumaan' })).sound, /^data:audio\/mpeg/);
  const { homework: unread } = await call(T, '/', 'POST', { content: { ...content(), passage: { text: '讀不到' }, questions: [] } });
  const { job } = await call(T, `/${unread.id}/speech`, 'POST', {});
  let state; do { await new Promise(resolve => setTimeout(resolve, 60)); state = await call(T, `/ai/${job}`); } while (!state.done);
  assert.equal(state.error.code, 'SPEECH_KEY');

  // Spoken answers: only that pupil and the teachers can hear one.
  const { homework: second } = await call(T, '/', 'POST', { content: { ...content(), questions: [{ id: 's', type: 'short', prompt: '為甚麼？' }, { id: 'n', type: 'short', prompt: '只可打字', voice: false }] } });
  await call(T, `/${second.id}/publish`, 'POST', { audience: [] });
  const clip = '0f8fad5b-d9cb-469f-a165-70867728950a', data = `data:audio/webm;codecs=opus;base64,${wav.toString('base64')}`;
  const upload = (question, body = data, id = clip) => call(S, `/mine/${second.id}/recordings`, 'POST', { id, question, data: body });
  assert.equal((await upload('n')).status, 409);
  assert.equal((await upload('s', 'data:audio/webm;base64,AAAA')).status, 400);
  assert.equal((await upload('s', data, 'not-an-id')).status, 400);
  assert.deepEqual([(await upload('s')).status, (await upload('s')).status], [200, 200]);
  const hear = cookie => fetch(`${base}/api/online-homework/media/${clip}`, { headers: { cookie } }).then(response => response.status);
  assert.deepEqual(await Promise.all([hear(S), hear(T), hear(await login('S002'))]), [200, 200, 404]);
  const answers = { s: [{ text: '', audio: clip }], n: ['字'] };
  assert.equal((await call(S, `/mine/${second.id}/submit`, 'POST', { answers: { ...answers, s: [{ text: '', audio: '0f8fad5b-d9cb-469f-a165-70867728950b' }] } })).question, 's');
  assert.equal((await call(S, `/mine/${second.id}/submit`, 'POST', { answers })).status, 200);
  assert.equal((await upload('s')).status, 200, 'a repeated upload after handing in is harmless');
  assert.equal((await upload('s', data, '0f8fad5b-d9cb-469f-a165-70867728950c')).code, 'SUBMITTED');
});
const PICTURE = '0f8fad5b-d9cb-469f-a165-70867728950e';
test('several answers count only when every one is chosen and nothing else', () => {
  const multi = q({ type: 'multi', options: ['貓', '狗', '枱', '椅'], answers: [1, 0, 1, 9, 'x'] });
  assert.deepEqual(multi.answers, [0, 1]);
  for (const [value, right] of [[[0, 1], true], [[1, 0], true], [[0], false], [[0, 1, 2], false], [[0, 1, 2, 3], false], [[], false], [null, false], [5, false]]) assert.deepEqual(core.partsRight(multi, value), [right], JSON.stringify(value));
  assert.equal(core.markOf(multi, [[0], [0, 1]]), 0.5);
  assert.equal(core.correctText(multi), '貓、狗');
  assert.deepEqual(core.problems(q({ type: 'multi', options: ['a', 'b'], answers: [] })).map(item => item.code), ['answers']);
  assert.deepEqual(core.problems(q({ type: 'multi', options: ['a', 'b'], answers: [0, 1] })).map(item => item.code), ['allRight']);
});
test('an option may be a picture, and is then called by its letter', () => {
  const choice = q({ type: 'choice', options: ['', '狗'], images: [PICTURE, 'not a file'], answer: 0 });
  assert.deepEqual(choice.images.map(Boolean), [true, false]);
  assert.deepEqual(core.problems(choice), []);
  assert.equal(core.correctText(choice), 'A');
  assert.equal(q({ type: 'choice', options: ['a', 'b'], answer: 0 }).images, undefined);
  assert.deepEqual(core.problems(q({ type: 'choice', options: ['', '狗'], answer: 1 })).map(item => item.code), ['options']);
});
test('places in a picture are found once each, whatever the order', () => {
  const spot = q({ type: 'spot', image: PICTURE, areas: [{ x: 10, y: 10, w: 40, h: 40 }, { x: 30, y: 30, w: 10, h: 10 }, { x: 95, y: 95, w: 50, h: 50 }] });
  assert.deepEqual(spot.areas[2], { x: 95, y: 95, w: 5, h: 5 }, 'an area stays inside the picture');
  // The first tap fits two overlapping areas and must leave the small one free.
  assert.deepEqual(core.partsRight(spot, [[35, 35], [36, 36], [97, 97]]), [true, true, true]);
  assert.deepEqual(core.partsRight(spot, [[35, 35], [20, 20], [21, 21]]), [true, true, false], 'the same place does not count twice');
  assert.deepEqual(core.partsRight(spot, [[8.5, 20], [70, 70], null]), [true, false, false], 'a fingertip just outside is accepted');
  const two = q({ type: 'spot', image: PICTURE, pick: 2, areas: spot.areas });
  assert.equal(core.partsRight(two, [[97, 97], [20, 20]]).every(Boolean), true);
  assert.equal(core.answerText(two, [[97, 97], [70, 20]]), '1 / 2');
  for (const junk of [undefined, null, 5, {}, [null], [['a', 'b']], [[1]]]) assert.equal(core.partsRight(spot, junk).some(Boolean), false);
  assert.deepEqual(core.problems(q({ type: 'spot' })).map(item => item.code), ['picture']);
  assert.deepEqual(core.problems(q({ type: 'spot', image: PICTURE })).map(item => item.code), ['areas']);
});
test('names go on the right places, and equal names may change places', () => {
  const label = q({ type: 'label', image: PICTURE, labels: [{ x: 1, y: 2, text: '葉' }, { x: 5, y: 5, text: '根' }, { x: 9, y: 9, text: '葉' }], extras: ['花'] });
  assert.deepEqual(core.partsRight(label, [2, 1, 0]), [true, true, true]);
  assert.deepEqual(core.partsRight(label, [3, 1, null]), [false, true, false]);
  assert.equal(core.answerText(label, [3, 1, null]), '1. 花\n2. 根\n3. 　');
  assert.deepEqual(core.problems(q({ type: 'label', image: PICTURE, labels: [{ x: 1, y: 1, text: '葉' }, { x: 2, y: 2, text: '根' }], extras: ['葉'] })).map(item => item.code), ['sameLabels']);
});
test('listening is recorded without being shown, whatever the reading setting', () => {
  const listen = { id: 'a', type: 'listen', prompt: '幾時集合？', script: '明天九時集合。請帶水壺。', options: ['九時', '十時'], answer: 0 };
  const groups = core.readingGroups({ subject: 'chinese', readAloud: false, passage: { mode: 'listen', title: '旅行', text: '第一句。第二句。' }, questions: [listen, { ...listen, id: 'b', audio: PICTURE }] });
  assert.deepEqual(groups.map(group => group.key), ['p0', 'l:a'], 'a sound the teacher made is not made again');
  assert.deepEqual(groups.map(group => group.parts.map(part => part.say)), [['第一句。', '第二句。'], ['明天九時集合。', '請帶水壺。']]);
  assert.ok(groups.every(group => group.parts.every(part => part.at === undefined)));
  assert.deepEqual(core.readingGroups({ passage: { mode: 'listen', text: '一。', audio: PICTURE }, questions: [] }), []);
  assert.equal(core.readingGroups({ subject: 'chinese', passage: {}, questions: [listen] }).find(group => group.key === 'q:a').parts[0].say, '幾時集合？');
  assert.deepEqual(core.problems(q({ type: 'listen', options: ['a', 'b'], answer: 0 })).map(item => item.code), ['script']);
  assert.equal(core.markOf(q(listen), [1, 0]), 0, 'two options, one try');
  const { cleanContent } = require('../online-homework-app/repository');
  assert.deepEqual(cleanContent({ passage: { mode: 'listen', plays: '9', audio: 'x', text: '一' } }).passage, { title: '', text: '一', images: [], mode: 'listen', plays: 5 });
  assert.equal(cleanContent({ passage: { text: '一' } }).passage.mode, undefined);
});

test('marking in a text: every target counts, and marking everything earns nothing', () => {
  const words = q({ type: 'mark', text: '小明/[高興]/地/跳/起來，手裏拿着/[美麗]/的/花。' });
  const at = text => core.textPieces(words).findIndex(piece => piece.text === text);
  assert.deepEqual(core.partsRight(words, [at('高興'), at('美麗')]), [true, true]);
  assert.deepEqual(core.partsRight(words, [at('高興')]), [true, false]);
  assert.deepEqual(core.partsRight(words, core.textPieces(words).map((_, i) => i)), [false, false]);
  assert.equal(core.markOf(words, [[at('高興')], [at('高興'), at('美麗')]]), 0.75);
  assert.equal(core.correctText(words), '高興、美麗');
  // Without slashes Chinese is marked by the character; a word counts once whole.
  const plain = q({ type: 'mark', text: '爺爺從[背包]裏拿出袋。' });
  assert.deepEqual([core.partsRight(plain, [3, 4]), core.partsRight(plain, [3])], [[true], [false]]);
  assert.deepEqual(core.textPieces(q({ type: 'mark', text: "The [happy] boy's kite, 3.5 m" })).filter(piece => piece.tap).map(piece => piece.text), ['The', 'happy', "boy's", 'kite', '3', '5', 'm']);
  assert.equal(core.cutWords('小明[高興]地跳。').replace(/\//g, ''), '小明[高興]地跳。', 'cutting never changes the words');
  for (const value of [null, 'x', { a: 1 }, [99], [null]]) assert.deepEqual(core.partsRight(words, value), [false, false]);
});
test('corrections need the right place and the right word', () => {
  const zh = q({ type: 'fix', text: '我[己經>已經]做完，心情[高與>高興|愉快]。' }), at = text => core.textPieces(zh).findIndex(piece => piece.text === text);
  assert.deepEqual(core.partsRight(zh, [[at('己經'), '已經'], [at('高與'), '愉快']]), [true, true]);
  assert.deepEqual(core.partsRight(zh, [[at('己經'), '己經'], [at('高與'), '高興']]), [true, false], 'one of two');
  assert.deepEqual(core.partsRight(zh, [[at('己經'), '已經'], [0, '你']]), [false, false], 'a change that was not needed takes one off');
  const en = q({ type: 'fix', text: '[monday>Monday] is [the>] fun. [家裡>家裏]' }), pieces = core.textPieces(en).filter(piece => piece.accept);
  assert.deepEqual([core.corrects(pieces[0], 'Monday'), core.corrects(pieces[0], 'monday'), core.corrects(pieces[1], ''), core.corrects(pieces[1], 'a')], [true, false, true, false], 'capital letters matter');
  assert.equal(core.corrects(pieces[2], '家裡'), false, 'an accepted variant is wrong when it is the mistake');
  assert.deepEqual(core.problems(en).map(item => item.code), ['emptyFix', 'simplified'].slice(0, 1));
  assert.deepEqual(core.problems(q({ type: 'fix', text: '沒有錯' })).map(item => item.code), ['fixes']);
  assert.deepEqual(core.problems(q({ type: 'fix', prompt: '', text: '[甲>乙]' })), []);
});
test('punctuation becomes gaps, but a decimal point stays', () => {
  const question = q({ type: 'punct', text: '他說：「有3.5元！」' });
  assert.deepEqual(core.punctMarks(question), ['：', '「', '！', '」']);
  assert.deepEqual(core.partsRight(question, ['：', '「', '。', '」']), [true, true, false, true]);
  assert.deepEqual(core.partsRight(q({ type: 'punct', text: '“Go,” he said.' }), ['"', ',', '"', '.']), [true, true, true, true]);
  assert.equal(core.answerText(question, ['：', '', '！', '」']), '他說：＿有3.5元！」');
  assert.ok(!core.punctChoices(q({ type: 'punct', text: 'Is it a dog?' })).includes('。'));
});
test('maths tools are worked out by the platform', () => {
  assert.deepEqual(['3:45', '3時45分', '15:45', '9時正', '12:00', '3點半', '25:00', '3:61', ''].map(core.parseTime), [225, 225, 225, 540, 0, 210, null, null, null]);
  const clock = q({ type: 'tool', tool: 'clock', mode: 'read', time: 225 });
  assert.deepEqual([core.partsRight(clock, '3:45'), core.partsRight(clock, '3:40'), core.partsRight({ ...clock, mode: 'set' }, 225), core.correctText(clock)], [[true], [false], [true], '3:45']);
  const line = q({ type: 'tool', tool: 'line', from: '0', to: '1', parts: 4, answer: '3/4' });
  assert.deepEqual([core.lineAnswer(line), core.partsRight(line, 3), core.partsRight(line, null), core.lineAnswer({ ...line, answer: '0.75' })], [3, [true], [false], 3]);
  assert.deepEqual(core.problems({ ...line, answer: '0.3' }).map(item => item.code), ['lineAnswer']);
  const shape = q({ type: 'tool', tool: 'fraction', parts: 8, answer: '1/2' });
  assert.deepEqual([core.partsRight(shape, [7, 1, 3, 5]), core.partsRight(shape, [1, 1, 1, 1]), core.problems({ ...shape, parts: 5 }).map(item => item.code)], [[true], [false], ['fraction']], 'any half will do');
  const bars = [{ name: '蘋果', value: 6 }, { name: '橙', value: 4 }];
  const draw = q({ type: 'tool', tool: 'chart', mode: 'draw', step: 2, bars }), read = q({ type: 'tool', tool: 'chart', mode: 'read', step: 2, bars, answer: '2' });
  assert.deepEqual([core.partsRight(draw, [6, 5]), core.partsRight(read, '2'), core.chartTop(draw), core.problems(draw)], [[true, false], [true], 6, []]);
  for (const question of [clock, line, shape, draw, read]) for (const value of [null, 'x', [], {}, -1]) assert.ok(core.partsRight(question, value).every(right => right === false));
});
test('work for the teacher waits for a mark and is given out only when complete', () => {
  const photo = '0f8fad5b-d9cb-469f-a165-708677289501';
  for (const type of ['speak', 'write', 'photo']) {
    const question = q({ type, text: '請朗讀', photos: 2 });
    assert.deepEqual([core.maxTries(question), core.markOf(question, ['x']), core.markOf(question, ['x'], 0.25), core.answered(question, ['']), core.answered(question, [{ text: '', photos: [photo] }])], [1, null, 0.25, false, true]);
  }
  const by = hand => core.photosMost(core.clean({ id: 'w', type: 'write', prompt: 'x', hand }));
  assert.deepEqual([by('photo'), by('type'), by(undefined), by('x')], [3, 0, 3, 3], 'writing from before the choice takes both');
  assert.deepEqual([core.lengthOf('我愛香港。'), core.lengthOf("It's a sunny day!"), core.lengthOf('')], [4, 4, 0]);
  const groups = content => core.readingGroups({ subject: 'chinese', readAloud: false, passage: { text: '' }, questions: [q(content)] }).map(group => group.key);
  assert.deepEqual([groups({ type: 'speak', text: '春天來了。' }), groups({ type: 'speak', text: '春天來了。', model: false }), groups({ type: 'speak', text: '' })], [['s:q1'], [], []], 'a model reading only when wanted');
});
test('a word is heard, written and said, and each part counts', () => {
  const word = q({ type: 'word', prompt: '', word: '海豚', jyutping: 'Hoi2tyun4', meaning: 'dolphin' });
  assert.deepEqual([word.jyutping, word.write, word.say], ['hoi2 tyun4', true, true]);
  assert.deepEqual(core.problems(word), []);
  const codes = input => core.problems(q({ type: 'word', prompt: '', ...input })).map(item => item.code);
  assert.deepEqual([codes({}), codes({ word: '海豚!' }), codes({ word: '海豚', jyutping: 'hoi2' }), codes({ word: '海豚', write: false, say: false })], [['word'], ['wordHan'], ['jyutping'], ['steps']]);
  // Always read in Cantonese, with the reading the pupil is scored on.
  const [group] = core.readingGroups({ subject: 'putonghua', passage: {}, readAloud: true, questions: [word] }).filter(item => item.key === 'w:q1');
  assert.deepEqual([group.parts[0].lang, group.parts[0].jyutping, group.parts[0].slow], ['zh-HK', 'hoi2 tyun4', true]);
  const mark = (value, teacher, question = word) => core.markOf(question, [value], teacher), strokes = [0, 2], audio = '11111111-1111-4111-8111-111111111111';
  assert.deepEqual([90, 70, 69, 50, 49].map(score => mark({ strokes, audio, score })), [1, 1, 0.75, 0.75, 0.5]);
  assert.equal(mark({ strokes, audio }), null, 'without a score it waits for the teacher');
  assert.equal(mark({ strokes, audio }, 0.75), 0.875);
  assert.equal(mark({ strokes, audio, score: 20 }, 1), 1, 'the teacher has the last word');
  assert.equal(mark({ skipped: true, audio, score: 80 }), 1, 'strokes that could not load are left out');
  assert.equal(mark({ strokes }, undefined, { ...word, say: false }), 1);
  assert.deepEqual([core.answered(word, [{ strokes, audio }]), core.answered(word, [{ strokes }]), core.answered(word, [{ audio }]), core.answered(word, [{ strokes: [0], audio }]), core.answered(word, [])], [true, false, false, false, false]);
  assert.deepEqual([core.levelOf(word, { answers: { q1: [{ score: 60 }] } }), core.levelOf(word, { answers: { q1: [{ score: 60 }] }, teacherMarks: { q1: 1 } })], [0.5, 1]);
  const made = require('../online-homework-app/lib/ai.js').toQuestion({ type: 'word', word: '銀行', meaning: 'bank', jyutping: 'wrong1' }, ['word'], '', false, 'chinese');
  assert.deepEqual([made.jyutping, made.meaning, made.write, made.say], ['ngan4 hong4', 'bank', true, true], 'the reading is never the AI\'s');
});
for (const mode of ['json', 'postgres']) test(`${mode}: a score for saying a word comes only from the platform`, async t => {
  const { repo } = await fixture(t, mode);
  const plain = value => JSON.parse(JSON.stringify(value));
  const words = { title: '動物', subject: 'chinese', grade: 'P3', passage: {}, questions: [{ id: 'a', type: 'word', prompt: '', word: '海豚', jyutping: 'hoi2 tyun4' }, { id: 'b', type: 'word', prompt: '', word: '難', jyutping: 'naan4' }] };
  const made = await repo.create(teacher, words);
  await repo.publish(made.id, 'T001', { audience: [], dueDate: '', coins: 0 });
  await repo.openForStudent(made.id, 'S001');
  const id = n => `0000000${n}-1111-4111-8111-111111111111`, keep = (n, questionId, saying) => repo.putRecording({ id: id(n), studentId: 'S001', homeworkId: made.id, questionId, mime: 'audio/mpeg', bytes: Buffer.from('sound'), most: 10, saying });
  await keep(1, 'a', { score: 55, heard: '海豹', sounds: [] });
  await keep(2, 'a', { score: 92, heard: '海豚', sounds: [] });
  await keep(3, 'b', { score: null, why: 'down' });
  assert.deepEqual([await repo.countSayings(made.id, 'S001', 'a'), await repo.countSayings(made.id, 'S001', 'b')], [2, 0], 'only a real score uses up a go');
  assert.equal((await repo.sayingOf(id(2))).score, 92);
  const answers = { a: [{ strokes: [0, 1], audio: id(1), score: 100 }], b: [{ strokes: [3], audio: id(3), score: 100 }] };
  await repo.saveProgress(made.id, 'S001', answers);
  assert.equal(plain((await repo.openForStudent(made.id, 'S001')).submission.answers).a[0].score, 55, 'a score sent by the page is ignored');
  // A recording of one word cannot stand for another.
  await repo.saveProgress(made.id, 'S001', { ...answers, b: [{ strokes: [3], audio: id(2) }] });
  assert.equal(plain((await repo.openForStudent(made.id, 'S001')).submission.answers).b[0].score, undefined);
  await repo.submit(made.id, 'S001', answers);
  let row = plain((await repo.results(made.id)).students.find(item => item.id === 'S001'));
  assert.deepEqual([row.result.marks, row.result.waiting], [{ a: 0.75, b: null }, 1]);
  await repo.setTeacherMarks(made.id, 'S001', { a: 1, b: 0.5 });
  row = plain((await repo.results(made.id)).students.find(item => item.id === 'S001'));
  assert.deepEqual([row.result.marks, row.result.waiting], [{ a: 1, b: 0.75 }, 0]);
});
test('AI texts to mark or correct are kept only when they match exactly', () => {
  const ai = require('../online-homework-app/lib/ai.js'), make = (raw, subject = 'chinese') => ai.toQuestion({ prompt: '圈出形容詞', ...raw }, [raw.type], '', false, subject);
  assert.deepEqual(core.targetsText(make({ type: 'mark', text: '美麗的花園裏有可愛的小貓。', answers: ['美麗', '可愛'] })), ['美麗', '可愛']);
  assert.equal(make({ type: 'mark', text: '花園裏有小貓。', answers: ['美麗'] }), null);
  assert.equal(make({ type: 'fix', text: '我已經做完功課，十分興奮。', fixes: [{ right: '已經', wrong: '己經' }, { right: '功課', wrong: '功課' }, { right: '興奮', wrong: '興憤' }] }).text, '我[己經>已經]做完功課，十分[興憤>興奮]。', 'the platform puts the mistakes into a correct text');
  assert.equal(make({ type: 'fix', text: 'He go home by bus.', fixes: [{ wrong: 'go', right: 'goes' }] }, 'english').text, 'He [go>goes] home by bus.');
  assert.equal(make({ type: 'fix', text: 'He go home. She goes too.', fixes: [{ wrong: 'go', right: 'goes' }] }, 'english'), null, 'which one is wrong is not clear');
  assert.equal(make({ type: 'fix', text: 'He go home and eat.', fixes: [{ wrong: 'go', right: 'goes' }, { wrong: 'eats', right: 'eats' }] }, 'english'), null, 'no mistake is left unmarked');
  assert.equal(make({ type: 'fix', text: '我己經去，他己經來。', fixes: [{ wrong: '己經', right: '已經' }] }), null, 'a mistake found twice is not clear');
  assert.equal(make({ type: 'fix', text: '我去。', fixes: [{ wrong: '去', right: '去' }] }), null);
  assert.equal(make({ type: 'punct', text: '你好' }), null);
});

test('homework keeps its strand, and older homework is placed by what is in it', () => {
  const areas = require('../online-homework-app/public/js/areas.js'), { cleanContent } = require('../online-homework-app/repository');
  const of = extra => cleanContent({ subject: 'chinese', ...extra }).category;
  assert.equal(of({}), 'reading');
  assert.equal(of({ category: 'writing' }), 'writing');
  assert.equal(of({ category: 'measures' }), 'reading', 'a strand of another subject');
  assert.equal(of({ category: 'constructor' }), 'reading');
  assert.equal(of({ passage: { text: '課文' } }), 'reading');
  assert.equal(of({ passage: { text: '錄音', mode: 'listen' } }), 'listening');
  assert.equal(of({ questions: [{ type: 'short', prompt: '為甚麼？' }] }), 'mixed');
  assert.equal(of({ subject: 'science', passage: { text: '資料' } }), 'mixed');
  assert.ok(!areas.get('chinese', 'listening').types.includes('calc'));
  assert.equal(of({ category: 'cantonese', questions: [{ type: 'word', word: '人' }] }), 'speaking', 'a strand that moved');
  // Every kind offered practises the strand itself.
  const subjects = ['chinese', 'english', 'math', 'science', 'humanities', 'general-studies', 'putonghua', 'computer', 'visual-arts', 'music', 'pe'];
  const where = type => subjects.flatMap(subject => areas.idsOf(subject).filter(id => id !== 'mixed' && areas.get(subject, id).types.includes(type)).map(id => `${subject}/${id}`));
  assert.deepEqual(where('listen'), ['chinese/listening', 'english/listening', 'putonghua/listening', 'putonghua/pinyin', 'music/instruments', 'music/appreciation']);
  assert.deepEqual(where('speak'), ['chinese/speaking', 'english/speaking', 'putonghua/speaking', 'music/performing']);
  assert.deepEqual([where('word'), where('write')], [['chinese/speaking'], ['chinese/writing', 'english/writing']]);
  assert.deepEqual(where('dictation'), ['chinese/dictation', 'english/vocabulary', 'english/dictation', 'putonghua/pinyin']);
  assert.deepEqual([...where('calc'), ...where('tool')].filter(at => !at.startsWith('math/')), []);
  for (const subject of subjects) for (const id of areas.idsOf(subject)) {
    const { types, ai = types, counts, list } = areas.get(subject, id), at = `${subject}/${id}`;
    assert.deepEqual([new Set(types).size, types.filter(type => !core.TYPES.includes(type))], [types.length, []], at);
    assert.deepEqual(Object.keys(counts).filter(type => !ai.includes(type) || !core.AI_TYPES.includes(type)), [], `${at}: the AI starts only from kinds of the strand`);
    assert.ok(!list || types.includes(list), at);
    if (id !== 'mixed') assert.deepEqual(types.filter(type => !areas.get(subject, 'mixed').types.includes(type)), [], `${at}: the mixed strand has them all`);
  }
  assert.deepEqual(areas.focusFor(areas.get('math', 'measures'), 'P6').map(item => item[0]), ['單位換算', '量角器', '周界', '面積', '體積', '速率']);
});

for (const mode of ['json', 'postgres']) test(`${mode}: Chinese, English and Maths A/B groups only reach their own group`, async t => {
  const roster = [
    { academicYear: '2026-27', studentId: 'S001', name: '同學甲', role: 'student', className: 'P4', classNo: 1, chineseGroup: 'A組', englishGroup: 'B組', mathGroup: 'A組' },
    { academicYear: '2026-27', studentId: 'S002', name: '同學乙', role: 'student', className: 'P4', classNo: 2, chineseGroup: 'B組', englishGroup: 'A組', mathGroup: 'B組' },
    { academicYear: '2026-27', studentId: 'S003', name: '同學丙', role: 'student', className: 'P4', classNo: 3, chineseGroup: '', englishGroup: '', mathGroup: '' },
    { academicYear: '2026-27', studentId: 'S004', name: '同學丁', role: 'student', className: 'P1', classNo: 1, chineseGroup: '', englishGroup: '', mathGroup: '' },
  ];
  const data = {};
  let db, chain = Promise.resolve();
  if (mode === 'postgres') {
    db = new PGlite();
    t.after(() => db.close());
    await db.exec("CREATE TABLE Users(StudentID VARCHAR(20) PRIMARY KEY); INSERT INTO Users VALUES('S001'),('S002'),('S003'),('S004'),('T001')");
  }
  const query = async (target, text, values = []) => values.length ? target.query(text, values) : (await target.exec(text)).at(-1);
  const database = { getPool: () => ({ query: (text, values) => query(db, text, values) }), withTransaction: fn => { const work = chain.then(() => db.transaction(tx => fn({ query: (text, values) => query(tx, text, values) }))); chain = work.catch(() => {}); return work; } };
  const years = { getCurrentAcademicYear: async () => '2026-27', listEnrollments: async () => roster, findEnrollment: async (_year, id) => roster.find(row => row.studentId === id) || null };
  const pets = { grantCoins: async () => {} };
  const filename = path.join(root, 'online-homework-app/repository.js'), native = createRequire(filename), mod = { exports: {} };
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), { module: mod, exports: mod.exports, console: { ...console, warn() {} }, Date, structuredClone, Buffer, Intl, Error, process,
    require: id => id === '../config' ? { db: { mode } } : id.endsWith('jsonStore') ? { load: () => data, save() {} } : id.endsWith('/db/database') ? database : id.endsWith('academic-years.repo') ? years : id.endsWith('pet.repo') ? pets : native(id) }, { filename });
  const repo = mod.exports;

  // Non-grouped subjects never keep a group; Chinese/English/Maths drafts keep theirs.
  assert.equal(repo.cleanContent({ subject: 'chinese', grade: 'P4', group: ' A組 ' }).group, 'A組');
  assert.equal(repo.cleanContent({ subject: 'science', grade: 'P4', group: 'A組' }).group, '');

  const makeHw = async (title, subject, grade, group) => repo.create(teacher, {
    title, subject, grade, group, passage: {}, questions: [{ id: 'q1', type: 'choice', prompt: '選甲', options: ['甲', '乙'], answer: 0 }],
  });
  const zhA = await makeHw('P4中文A組', 'chinese', 'P4', 'A組');
  const enA = await makeHw('P4英文A組', 'english', 'P4', 'A組');
  const maB = await makeHw('P4數學B組', 'math', 'P4', 'B組');
  const p1Zh = await makeHw('P1中文全班', 'chinese', 'P1', '');
  assert.equal((await repo.listForTeacher('T001', 'mine')).find(row => row.id === zhA.id).group, 'A組');

  await repo.publish(zhA.id, 'T001', { audience: [{ classNames: ['P4'], groupField: 'chineseGroup', groupNames: ['A組'] }], coins: 0 });
  await repo.publish(enA.id, 'T001', { audience: [{ classNames: ['P4'], groupField: 'englishGroup', groupNames: ['A組'] }], coins: 0 });
  await repo.publish(maB.id, 'T001', { audience: [{ classNames: ['P4'], groupField: 'mathGroup', groupNames: ['B組'] }], coins: 0 });
  await repo.publish(p1Zh.id, 'T001', { audience: [{ classNames: ['P1'], groupField: '', groupNames: [] }], coins: 0 });

  const idsOf = async sid => (await repo.listForStudent(sid)).map(row => row.id);
  assert.deepEqual(await idsOf('S001'), [zhA.id], 'S001 is P4 Chinese A, English B, Math A');
  assert.deepEqual((await idsOf('S002')).sort(), [enA.id, maB.id].sort(), 'S002 is P4 Chinese B, English A, Math B');
  assert.deepEqual(await idsOf('S003'), [], 'ungrouped P4 student does not receive group-only homework');
  assert.deepEqual(await idsOf('S004'), [p1Zh.id], 'ungrouped P1 student receives P1 whole-class homework');

  await assert.rejects(repo.openForStudent(zhA.id, 'S002'), /找不到/);
  await assert.rejects(repo.openForStudent(enA.id, 'S001'), /找不到/);
  await assert.rejects(repo.submit(maB.id, 'S001', { q1: [0] }), /找不到/);

  const zhResults = await repo.results(zhA.id);
  assert.deepEqual(zhResults.students.map(row => [row.id, row.group]), [['S001', 'A組']]);
  assert.equal(zhResults.audienceText, 'P4 · 中文 A組');
  const maResults = await repo.results(maB.id);
  assert.deepEqual(maResults.students.map(row => [row.id, row.group]), [['S002', 'B組']]);

  // Changing the published audience updates content.group to stay in sync.
  const updated = await repo.publish(zhA.id, 'T001', { audience: [{ classNames: ['P4'], groupField: 'chineseGroup', groupNames: ['B組'] }], coins: 0 });
  assert.equal(updated.content.group, 'B組');
  assert.deepEqual((await repo.results(zhA.id)).students.map(row => [row.id, row.group]), [['S002', 'B組']]);
  const wholeClass = await repo.publish(zhA.id, 'T001', { audience: [{ classNames: ['P4'], groupField: 'chineseGroup', groupNames: [] }], coins: 0 });
  assert.equal(wholeClass.content.group, '');
  assert.deepEqual((await repo.results(zhA.id)).students.map(row => row.id), ['S001', 'S002', 'S003']);
});
