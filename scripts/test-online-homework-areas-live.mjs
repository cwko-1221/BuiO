// 網上功課: the editor page follows the subject and its strand (類別), in a real browser.
// Add --safari to use Safari's engine. Uses its own data file and local stand-ins.
import assert from 'node:assert/strict';
import { start } from './lib-online-homework-live.mjs';

const { base, writing, asked, errors, open, shot, wide, finish, shots } = await start('online-homework-areas');
let failure;
try {
  const { page: teacher } = await open('T1', { viewport: { width: 1280, height: 900 } });
  await teacher.goto(`${base}/online-homework`);
  await teacher.click('[data-do="new"]');
  await teacher.waitForSelector('[data-c="category"]');
  const choose = async (subject, category) => { await teacher.selectOption('[data-c="subject"]', subject); if (category) await teacher.selectOption('[data-c="category"]', category); };
  const has = async selector => await teacher.locator(selector).count() > 0;
  const seen = selector => teacher.locator(selector).isVisible();

  // Every strand of every subject draws, offers only what suits it, and fits the page.
  const subjects = await teacher.$$eval('[data-c="subject"] option', nodes => nodes.map(node => node.value));
  let strands = 0;
  for (const subject of subjects) {
    await teacher.selectOption('[data-c="subject"]', subject);
    for (const category of await teacher.$$eval('[data-c="category"] option', nodes => nodes.map(node => node.value))) {
      await teacher.selectOption('[data-c="category"]', category);
      strands++;
      const at = `${subject} ${category}`;
      const state = await teacher.evaluate(() => ({ text: document.querySelector('#app').innerText, ai: [...document.querySelectorAll('[data-count]')].map(node => node.dataset.count), add: [...document.querySelectorAll('#adders > .types [data-add]')].map(node => node.dataset.add), all: document.querySelectorAll('[data-add]').length }));
      assert.doesNotMatch(state.text, /\boh\.|undefined|NaN|\{\w+\}/, at);
      assert.equal(state.all, 20, `${at}: every kind can still be added by hand`);
      if (subject !== 'math') assert.ok(!state.ai.includes('calc') && !state.add.includes('calc'), `${at}: no sums`);
      if (subject === 'math') assert.ok(!state.ai.some(type => ['speak', 'write', 'dictation', 'punct', 'fix', 'listen'].includes(type)), `${at}: no language work`);
      assert.ok(await wide(teacher) <= 0, at);
    }
  }
  assert.ok(strands > 50);

  // 閱讀理解: a passage first, then questions.
  await choose('chinese', 'reading');
  assert.ok(await has('[data-do="aiPassage"]') && await seen('[data-p="text"]'));
  assert.ok(await teacher.isDisabled('[data-do="aiQuestions"]'), 'the passage comes first');
  assert.match(await teacher.innerText('#asknote'), /先生成或貼上課文/);
  await shot(teacher, 'reading');
  // 聆聽: a script, never a passage.
  await choose('chinese', 'listening');
  assert.doesNotMatch(await teacher.innerText('#ai'), /課文/);
  assert.match(await teacher.innerText('[data-do="aiPassage"]'), /生成錄音內容/);
  assert.ok(await seen('#passage [data-do="recordSound"]') && await seen('[data-p="plays"]'));
  await shot(teacher, 'listening');
  await teacher.fill('[data-ai="topic"]', '學校旅行');
  // The bar shows how much the AI has written, and only goes up.
  writing.pace = 900;
  await teacher.evaluate(() => { window.seenPercent = []; new MutationObserver(() => { const bar = document.querySelector('.aiprogress'); if (bar) window.seenPercent.push([Number(bar.getAttribute('aria-valuenow')), bar.querySelector('span').textContent]); }).observe(document.querySelector('#app'), { subtree: true, childList: true, characterData: true, attributes: true }); });
  await teacher.click('[data-do="aiPassage"]');
  await teacher.waitForFunction(() => window.seenPercent.some(([percent]) => percent > 20));
  await shot(teacher, 'progress');
  await teacher.selectOption('[data-c="grade"]', 'P4'); // Drawn again in the middle of the work.
  assert.ok(await has('.aiprogress') && await teacher.isDisabled('[data-do="aiPassage"]'));
  await teacher.waitForFunction(() => document.querySelector('[data-p="text"]').value.includes('郊遊'));
  const percents = await teacher.evaluate(() => window.seenPercent);
  assert.ok(percents.every(([percent], i) => !i || percent >= percents[i - 1][0]) && new Set(percents.map(String)).size >= 3, JSON.stringify(percents));
  assert.match(percents.at(-1)[1], /正在寫錄音內容/);
  assert.ok(!await has('.aiprogress'), 'the bar goes when the work is done');
  writing.pace = 30;
  assert.match(asked.at(-1), /聆聽理解的錄音稿/);
  assert.ok(await teacher.isEnabled('[data-do="aiQuestions"]'));
  await teacher.waitForFunction(() => document.querySelector('.saved').textContent === '已儲存');
  await teacher.reload();
  await teacher.waitForSelector('[data-c="category"]');
  assert.equal(await teacher.inputValue('[data-c="category"]'), 'listening', 'the strand is kept');
  assert.equal(await teacher.inputValue('[data-ai="topic"]'), '');
  await teacher.fill('[data-p="text"]', ''); await teacher.fill('[data-p="title"]', '');

  await choose('english', 'reading');
  assert.equal(await teacher.inputValue('[data-ai="genre"]'), 'narrative', 'a new strand starts with its own text type');

  // 寫作 and 說話: a task, with no passage at all.
  await choose('chinese', 'writing');
  assert.ok(!await seen('#passage') && !await has('[data-do="aiPassage"]'));
  await teacher.fill('[data-ai="topic"]', '難忘的一天');
  await teacher.selectOption('[data-ai="writing"]', 'diary');
  await teacher.selectOption('[data-ai="min"]', '150');
  await shot(teacher, 'writing');
  const from = asked.length;
  await teacher.click('[data-do="aiQuestions"]');
  await teacher.waitForSelector('.toast.bad'); // The stand-in never writes this kind.
  assert.match(asked[from], /文體是「日記」，字數不少於 150 字/);
  assert.match(asked[from], /這是寫作功課/);
  await choose('chinese', 'speaking');
  await teacher.selectOption('[data-ai="kind"]', 'talk');
  assert.ok(!await has('[data-ai="long"]'), 'a talk has no text to read');
  await teacher.selectOption('[data-ai="kind"]', 'answer');
  assert.ok(!await has('[data-ai="long"]'));
  assert.deepEqual(await teacher.$$eval('#adders > .types [data-add]', nodes => nodes.map(node => node.dataset.add)), ['speak', 'word']);
  assert.ok(await seen('#wordlist'), 'words to say start from a list here');
  await shot(teacher, 'speaking');

  // 默書: words typed in become questions with no AI.
  await choose('chinese', 'dictation');
  await teacher.fill('#wordlist', '珍惜：愛護，不浪費\n郊外\n郊外\npicnic');
  await teacher.click('[data-do="addWords"]');
  await teacher.waitForSelector('.qcard:nth-child(3)');
  assert.deepEqual(await teacher.$$eval('.qcard [data-f="word"]', nodes => nodes.map(node => node.value)), ['珍惜', '郊外', 'picnic']);
  assert.deepEqual(await teacher.$$eval('.qcard [data-f="lang"]', nodes => nodes.map(node => node.value)), ['zh', 'zh', 'en']);
  assert.equal(await teacher.inputValue('.qcard:first-child [data-f="meaning"]'), '愛護，不浪費');
  await teacher.evaluate(() => scrollTo(0, 0));
  await shot(teacher, 'dictation');

  // 度量: points to test follow the year; the tool added is the clock. Steps up and down work.
  await choose('math', 'measures');
  assert.equal(await teacher.locator('.qcard').count(), 3, 'changing the strand keeps the questions');
  assert.ok(await has('[data-name="時間"]') && !await has('[data-name="速率"]'));
  await teacher.selectOption('[data-c="grade"]', 'P6');
  assert.ok(await has('[data-name="速率"]'));
  await teacher.click('[data-name="速率"]');
  assert.equal(await teacher.getAttribute('[data-name="速率"]', 'aria-pressed'), 'true');
  await teacher.click('[data-do="more"][data-type="calc"]');
  assert.equal(await teacher.inputValue('[data-count="calc"]'), '4');
  await teacher.click('[data-do="less"][data-type="calc"]');
  await teacher.fill('[data-ai="topic"]', '');
  await shot(teacher, 'measures');
  const next = asked.length, beforeMeasures = await teacher.locator('.qcard').count();
  await teacher.click('[data-do="aiQuestions"]');
  // The fixed stand-in has one choice, one fill and no calculation questions.
  // Two out of eight must not change the teacher's existing questions.
  await teacher.waitForSelector('[data-do="aiMissing"]');
  assert.match(await teacher.innerText('#aiResult'), /暫存 2／8 題/);
  assert.equal(await teacher.locator('.qcard').count(), beforeMeasures);
  assert.match(asked[next], /主題或要求：速率/, 'a point alone is enough');
  assert.match(asked[next], /只考「度量」範疇/);
  await choose('math', 'data');
  await teacher.click('[data-add="tool"]');
  assert.equal(await teacher.locator('.qcard').last().locator('[data-f="tool"]').inputValue(), 'chart');

  // An information text is there for the asking.
  await choose('science', 'life');
  assert.ok(!await has('[data-p="text"]'));
  await teacher.click('[data-do="addText"]');
  assert.ok(await seen('[data-p="text"]') && await has('#withtext'));
  await teacher.evaluate(() => scrollTo(0, 0));
  await shot(teacher, 'science');
  // The list names the strand.
  await teacher.waitForFunction(() => document.querySelector('.saved').textContent === '已儲存');
  await teacher.click('[data-do="leave"]');
  await teacher.waitForSelector('.hw');
  assert.match(await teacher.innerText('.hw'), /生命與環境/);

  // A question from before quotes were put right: opening the homework mends it, and nothing warns.
  const old = await teacher.evaluate(async () => {
    const send = async (path, method, body) => (await fetch(`/api/online-homework${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
    const content = { title: '舊功課', subject: 'chinese', category: 'listening', grade: 'P3', passage: { mode: 'listen', title: '', text: '皮皮非常勤勞，每天都會在樹林裏收集橡果。' }, questions: [{ id: 'old1', type: 'choice', prompt: '皮皮每天做甚麼？', options: ['收集橡果', '唱歌'], answer: 0, byAi: true, evidence: '皮皮非常勤勞，每天都在樹林裏收集橡果。' }] };
    return (await send('/', 'POST', { content })).homework.id;
  });
  await teacher.goto(`${base}/online-homework#edit/${old}`);
  await teacher.reload();
  await teacher.waitForSelector('.qcard');
  assert.equal(await teacher.locator('.problems li').count(), 0);
  assert.equal(await teacher.locator('[data-f="evidence"]').inputValue(), '皮皮非常勤勞，每天都會在樹林裏收集橡果。');
  await teacher.waitForFunction(() => document.querySelector('.saved').textContent === '已儲存');
  await teacher.click('[data-do="leave"]');
  await teacher.waitForSelector('.hw:nth-child(2)');

  // A phone: the choices, then the helper, then the work.
  await teacher.setViewportSize({ width: 375, height: 812 });
  await teacher.locator('.hw a').last().click();
  await choose('chinese', 'listening');
  assert.ok(await wide(teacher) <= 0);
  const tops = await teacher.$$eval('.setup, #ai, .maincol', nodes => nodes.map(node => [node.id || node.className, node.getBoundingClientRect().top]).sort((a, b) => a[1] - b[1]).map(item => item[0]));
  assert.deepEqual(tops, ['panel setup', 'ai', 'maincol']);
  assert.ok(await teacher.$$eval('.setup, #ai, .maincol', nodes => nodes.every(node => node.getBoundingClientRect().width > 330)), 'one full-width column');
  await teacher.evaluate(() => scrollTo(0, 0));
  await shot(teacher, 'phone');
  await teacher.locator('#ai').scrollIntoViewIfNeeded();
  await teacher.evaluate(() => document.querySelector('#ai').scrollIntoView());
  await shot(teacher, 'phone-ai');
  assert.deepEqual(errors, []);
  console.log(`Passed: ${strands} strands. Pictures: ${shots}`);
} catch (error) { failure = error; }
await finish(failure);
if (failure) { console.error(failure); process.exitCode = 1; }
