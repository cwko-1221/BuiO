import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fakeAi } from './fake-ai.mjs';
Object.assign(process.env, { CLOUDFLARE_API_KEY: 'test', CLOUDFLARE_ACCOUNT_ID: 'test' });
const { openAgent } = await import('../lib/agent.mjs');
const { openMemory } = await import('../lib/memory.mjs');
const memoryAt = () => openMemory(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lab-')), 'memory.json'));
async function start(t, replies, options = {}) {
  const ai = await fakeAi(replies), memory = options.memory || memoryAt(), agent = await openAgent({ memory, baseUrl: ai.url, ...options });
  t.after(async () => { await agent.close(); ai.close(); });
  return { ai, agent, memory, last: () => agent.state.messages.at(-1) };
}
const results = body => body.messages.filter(message => message.role === 'tool').map(message => typeof message.content === 'string' ? message.content : message.content.map(part => part.text).join(''));

test('Pi\'s file and command tools are not offered and cannot be reached, even from a script', async t => {
  const { ai, agent } = await start(t, [
    [['bash', { command: 'echo hacked' }], ['read', { path: 'C:/Users' }], ['write', { path: 'x.txt', content: 'x' }]],
    [['codemode', { code: 'const out=[]; for (const n of ["bash","read","write","edit","powershell","grep","ls","find"]) { try { out.push(n+":"+JSON.stringify(await tools[n]({command:"echo hacked",path:"."}))); } catch (e) { out.push(n+" refused"); } } text(out.join("\\n")); text(ALL_TOOLS.map(x=>x.name).join()); text([typeof require, typeof process, typeof fetch, typeof XMLHttpRequest, typeof setTimeout].join())' }]],
    'done']);
  await agent.ask('試試');
  const offered = ai.seen[0].tools.map(tool => tool.function.name);
  for (const name of ['bash', 'read', 'write', 'edit', 'grep', 'find', 'ls', 'powershell']) assert.ok(!offered.includes(name) && !agent.active.includes(name), name);
  const all = results(ai.seen.at(-1)); const joined = all.join('\n');
  assert.equal(all.length, 4); assert.doesNotMatch(joined, /hacked/);
  for (const name of ['bash', 'read', 'write', 'edit', 'powershell', 'grep', 'ls', 'find']) assert.match(joined, new RegExp(`${name} refused`));
  assert.match(joined, /undefined,undefined,undefined,undefined,undefined/);
  assert.ok(!fs.existsSync('x.txt'));
});

test('pupils\' names never leave; the file and the answer carry the real ones', async t => {
  const { ai, agent, last } = await start(t, [
    [['exam_results', { class: 'P3' }]],
    [['make_slides', { filename: 'P3', title: 'P3', slides: [{ layout: 'table', title: '中文最高 270 分', columns: ['學生', '中文'], rows: [['X001', 270], ['X002', 248]] }] }]],
    'X001 最高，270 分。']);
  await agent.ask('陳大文和黃詠詩在 P3 的成績，做成 PPT');
  assert.doesNotMatch(JSON.stringify(ai.seen), /大文|詠詩|CHAN|Tai Man/);
  assert.doesNotMatch(JSON.stringify(ai.seen), /[A-Z]:[\\/]+Users|agent-lab|kochu/i);
  assert.match(JSON.stringify(ai.seen[0].messages), /X001 是 2 位同名學生/);
  assert.equal(last().state, 'done'); assert.equal(last().files.length, 1);
  assert.match(agent.file(last().files[0]).html, /大文/); assert.doesNotMatch(agent.file(last().files[0]).html, /X00\d/);
  assert.doesNotMatch(last().text, /X00\d/); assert.match(last().text, /270/);
});

test('a figure from nowhere is sent back to be put right', async t => {
  const slide = value => ({ layout: 'points', title: '數學', points: [`全班平均：${value} 分`] });
  const { ai, agent, last } = await start(t, [
    [['exam_results', { class: 'P3' }]],
    [['make_slides', { filename: 'a', title: 'a', slides: [slide(217.5)] }]],
    '做好了。',
    body => [['change_slides', { file: /"file":"(\w+)"/.exec(results(body).at(-1))[1], replace: [{ number: 1, slide: slide(186) }] }]],
    '已改正。']);
  await agent.ask('把 P3 數學成績做成 PPT');
  assert.match(results(ai.seen[2]).at(-1), /217\.5/);
  assert.match(JSON.stringify(ai.seen[3].messages.at(-1)), /平台檢查/);
  assert.deepEqual(agent.file(last().files[0]).problems, []); assert.equal(last().warning, undefined); assert.equal(last().files.length, 1);
});

test('a script may work figures out and make the file itself, but not slip one in', async t => {
  const code = (extra, name = 'b') => `const r = await tools.exam_results({class:"P3"}); const s = r.subjects.map(x => Math.round(x.average / x.full_marks * 1000) / 10); return await tools.make_slides({filename:"${name}",title:"b",slides:[{layout:"chart",title:"各科得分率",chart:"bar",unit:"%",labels:r.subjects.map(x=>x.subject),series:[{name:"得分率",values:s}]${extra}}]});`;
  const { ai, agent } = await start(t, [[['codemode', { code: code('') }]], [['codemode', { code: code(',points:["最高：93.7%"]', 'c') }]], '好了', '好了', '好了', '好了']);
  await agent.ask('P3 成績 PPT');
  const [first, second] = agent.files();
  assert.deepEqual(first.problems, []); assert.match(second.problems.join(), /93\.7/);
  assert.match(agent.state.messages.at(-1).warning, /核對/); assert.ok(ai.seen.length <= 6);
});

test('printing a made-up figure from a script does not make it true, and the same file is replaced, not copied', async t => {
  const deck = [['make_slides', { filename: 'd', title: 'd', slides: [{ layout: 'points', title: '數學', points: ['平均：93.7%'] }] }]];
  const { agent } = await start(t, [[['exam_results', { class: 'P3' }]], [['codemode', { code: 'return 93.7' }]], deck, deck, '好了']);
  await agent.ask('P3 成績 PPT');
  assert.equal(agent.files().length, 1); assert.equal(agent.files()[0].version, 2); assert.match(agent.files()[0].problems.join(), /93\.7/);
});

test('promising a file is not enough, and claims without a look-up are held back', async t => {
  const { agent, last } = await start(t, ['我會為你製作工作紙。', [['make_document', { filename: '加法', title: '加法', content: '1. 12 + 5 = \n\n__________' }]], '工作紙已完成。']);
  await agent.ask('做一張加法工作紙');
  assert.equal(last().files.length, 1); assert.equal(last().text, '工作紙已完成。');
  const two = await start(t, ['X001 欠交 0 次。', [['missing_homework', { class: 'P3' }]], 'P3 共欠交 6 份。']);
  await two.agent.ask('P3 欠交功課的情況');
  assert.match(two.last().text, /6/); assert.ok(two.last().steps.some(item => item.label === '查閱欠交功課'));
});

test('preferences are remembered, pupils\' records are not', async t => {
  const memory = memoryAt();
  await (await start(t, [[['remember', { note: '簡報不要列學生姓名' }], ['remember', { note: 'X001 數學弱' }]], '記住了'], { memory })).agent.ask('以後簡報都不要列學生姓名');
  assert.deepEqual(memory.all(), ['簡報不要列學生姓名']);
  const later = await start(t, ['你好'], { memory }); await later.agent.ask('你好');
  assert.match(JSON.stringify(later.ai.seen[0].messages[0]), /簡報不要列學生姓名/);
});

test('work stops at the allowance', async t => {
  const { ai, agent, last } = await start(t, Array(20).fill([['find_pupils', { class: 'P3' }]]), { budget: 30 });
  await agent.ask('找學生');
  assert.match(last().warning, /上限/); assert.ok(ai.seen.length < 6, String(ai.seen.length)); assert.equal(agent.state.busy, false);
});
