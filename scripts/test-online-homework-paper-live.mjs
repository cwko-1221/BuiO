// Writing by hand in 網上功課: the worksheet a teacher prints, the photo a pupil sends
// or pastes, and the marking screen that shows it. Add --safari to use Safari's engine.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { start, safari } from './lib-online-homework-live.mjs';

const { base, asked, errors, open, shot, wide, finish, shots, folder } = await start('online-homework-paper');
const sheet = async () => (await sharp({ create: { width: 1500, height: 2000, channels: 3, background: '#fffbe8' } }).jpeg().toBuffer()).toString('base64');
const q = (id, type, more) => ({ id, type, prompt: `第 ${id} 題`, ...more });
let failure;
try {
  const { page: teacher } = await open('T1', { viewport: { width: 1280, height: 900 } });
  await teacher.goto(`${base}/online-homework`);
  const make = content => teacher.evaluate(async body => (await (await fetch('/api/online-homework/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: body }) })).json()).homework.id, content);
  const seen = async page => page.evaluate(() => document.querySelector('.paper').innerText);

  // ---------------------------------------------------------------- writing, as in class
  const id = await make({ title: '開心的一天', subject: 'chinese', category: 'writing', grade: 'P3', passage: {}, questions: [] });
  await teacher.goto(`${base}/online-homework#edit/${id}`);
  await teacher.click('[data-add="write"]');
  assert.equal(await teacher.inputValue('[data-f="hand"]'), 'photo', 'new writing is done by hand');
  await teacher.fill('[data-f="prompt"]', '請寫一篇記敘文，分享一件令你感到「開心」的事情。你的文章要包括：1. 發生了甚麼事；2. 你當時的感受；3. 你為甚麼覺得開心。請寫 50 字以上。');
  await teacher.fill('[data-f="min"]', '50');
  await teacher.fill('[data-f="words"]', '開心、高興、快樂、笑');
  await teacher.fill('[data-f="sample"]', '今天是我最開心的日子。');
  await shot(teacher, 'teacher-writing');
  await teacher.click('a[href^="#print/"]'); // Saves first.
  await teacher.waitForSelector('.paper .squares');
  assert.equal(await teacher.locator('.paper .squares > div').first().locator('i').count(), 15);
  assert.ok(await teacher.locator('.paper .squares i').count() >= 75);
  assert.ok(!(await seen(teacher)).includes('最開心的日子'), 'the sample is for the teacher');
  const box = await teacher.locator('.paper .squares > div').first().boundingBox(), page = await teacher.locator('.paper').boundingBox();
  assert.ok(box.x + box.width <= page.x + page.width - 50, 'the squares stay inside the margins');
  await teacher.screenshot({ path: `${shots}/sheet-writing.png`, fullPage: true });
  await teacher.selectOption('[data-set="size"]', 'big');
  assert.equal(await teacher.locator('.paper .squares > div').first().locator('i').count(), 12);
  await teacher.selectOption('[data-set="paper"]', 'lines');
  assert.ok(await teacher.locator('.paper .rules i').count() >= 6);
  await teacher.selectOption('[data-set="paper"]', 'squares');
  await teacher.selectOption('[data-set="size"]', 'middle');
  await teacher.check('[data-set="answers"]');
  assert.match(await seen(teacher), /最開心的日子/);
  await teacher.uncheck('[data-set="answers"]');
  await teacher.evaluate(() => { window.printed = 0; window.print = () => { window.printed++; }; });
  await teacher.click('[data-print]');
  assert.equal(await teacher.evaluate(() => window.printed), 1);
  if (!safari) { const pdf = await teacher.pdf({ preferCSSPageSize: true }); fs.writeFileSync(path.join(folder, 'writing.pdf'), pdf); assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length, 1, 'one sheet'); }
  await teacher.setViewportSize({ width: 390, height: 844 });
  assert.ok(await wide(teacher) <= 0);
  await shot(teacher, 'sheet-phone');
  await teacher.setViewportSize({ width: 1280, height: 900 });
  await teacher.click('.top a');
  await teacher.click('[data-do="publish"]');
  await teacher.click('#go');
  await teacher.waitForSelector('.stats');
  await teacher.click('a[href^="#print/"]');
  await teacher.click('.top a');
  await teacher.waitForSelector('.stats');

  // ---------------------------------------------------------------- the pupil's photo
  const { page: pupil } = await open('S1', { viewport: { width: 1180, height: 820 } });
  await pupil.goto(`${base}/online-homework`);
  await pupil.click('.hw');
  await pupil.waitForSelector('[data-photos]');
  assert.equal(await pupil.locator('textarea').count(), 0, 'nothing to type');
  assert.ok(await pupil.isDisabled('[data-check]'));
  await shot(pupil, 'pupil-empty');
  const paste = async () => pupil.evaluate(async data => {
    const blob = await (await fetch(`data:image/jpeg;base64,${data}`)).blob(), event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: { files: [new File([blob], 'work.jpg', { type: 'image/jpeg' })] } });
    document.body.dispatchEvent(event);
  }, await sheet());
  await paste();
  await pupil.waitForSelector('.photos figure');
  await pupil.locator('[data-photos]').setInputFiles({ name: 'two.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(await sheet(), 'base64') });
  await pupil.waitForSelector('.photos figure:nth-child(2)');
  await pupil.reload();
  await pupil.waitForSelector('.photos figure:nth-child(2)');
  await pupil.waitForFunction(() => [...document.querySelectorAll('[data-photo]')].every(node => node.naturalWidth));
  await shot(pupil, 'pupil-photos');
  await pupil.click('[data-check]');
  await pupil.click('[data-forward]');
  await pupil.click('[data-send]');
  await pupil.waitForSelector('.review .photos img', { timeout: 30000 });

  // ---------------------------------------------------------------- marking
  await teacher.click('[data-do="refresh"]');
  await teacher.click('.markcall button');
  await teacher.waitForFunction(() => [...document.querySelectorAll('.handedwork img')].length === 2 && [...document.querySelectorAll('.handedwork img')].every(node => node.naturalWidth));
  assert.equal(await teacher.locator('[data-m="turn"]').count(), 1);
  // The AI reads the photos and suggests; only the teacher's click stores anything.
  await shot(teacher, 'marking-before');
  const calls = asked.length;
  await teacher.fill('[data-m="note"]', '寫到一半');
  await teacher.click('[data-m="advise"]');
  await teacher.waitForSelector('.suggested', { timeout: 30000 });
  assert.equal(await teacher.inputValue('[data-m="note"]'), '寫到一半', 'a comment being typed is left alone');
  const sentOut = asked.slice(calls).join('');
  assert.equal((asked[calls].match(/data:image\/jpeg;base64/g) || []).length, 2, 'both photos are read');
  assert.ok(!/小明|S1|陳老師/.test(sentOut), 'no name goes out');
  assert.match(await teacher.locator('.suggested').innerText(), /內容切題[\s\S]*高與 → 高興/);
  assert.ok(!(await teacher.locator('.suggested').innerText()).includes('沒有的字'), 'a mistake that is not in the work is dropped');
  await teacher.click('.suggested summary');
  await teacher.locator('.advice').scrollIntoViewIfNeeded();
  await teacher.screenshot({ path: `${shots}/marking.png`, fullPage: true });
  await teacher.setViewportSize({ width: 390, height: 844 });
  assert.ok(await wide(teacher) <= 0);
  await teacher.screenshot({ path: `${shots}/marking-phone.png`, fullPage: true });
  await teacher.setViewportSize({ width: 1280, height: 900 });
  const marks = () => teacher.evaluate(async id => { const { students } = await (await fetch(`/api/online-homework/${id}/results`)).json(); return students.find(item => item.state === 'submitted'); }, id);
  assert.equal((await marks()).result.waiting, 1, 'nothing is stored yet');
  await teacher.click('[data-m="take"]');
  await teacher.waitForFunction(() => /全部改好/.test(document.querySelector('.saved').textContent));
  await teacher.click('[data-m="back"]');
  await teacher.waitForSelector('.stats');
  const stored = await marks();
  assert.equal(stored.result.waiting, 0);
  assert.match(JSON.stringify(stored.teacherMarks), /寫出了收到新書的快樂/);
  const refused = await pupil.context().request.post(`${base}/api/online-homework/${id}/suggest/S1`, { data: { questionId: 'x' } });
  assert.equal(refused.status(), 403);
  await pupil.reload();
  await pupil.waitForSelector('.review .comment');
  assert.match(await pupil.locator('.review').first().innerText(), /最開心的日子/, 'the sample shows once handed in');

  // ---------------------------------------------------------------- every kind on paper
  const mixed = await make({ title: '綜合工作紙', subject: 'chinese', category: 'mixed', grade: 'P5', passage: { mode: 'read', title: '郊遊', text: '星期天，爺爺帶我去郊遊。\n回家前，我們把膠樽放進回收箱。' }, questions: [
    q('a', 'choice', { options: ['膠袋', '雨傘', '三本書', '水壺'], answer: 0 }), q('b', 'multi', { options: ['第一個很長很長很長很長很長的選項', '二', '三'], answers: [0, 1] }),
    q('c', 'fill', { text: '爺爺帶我去[郊遊]，把[膠樽]回收。', bank: true, extras: ['雨傘'] }), q('d', 'sort', { groups: [{ name: '可以回收', items: ['膠樽', '報紙'] }, { name: '不可回收', items: ['果皮'] }] }),
    q('e', 'match', { pairs: [['春', '溫暖'], ['夏', '炎熱'], ['冬', '寒冷']] }), q('f', 'order', { items: ['我', '喜歡', '看書'], layout: 'sentence' }), q('g', 'order', { items: ['起牀', '刷牙', '上學'], layout: 'steps' }),
    q('h', 'dictation', { word: '郊遊', lang: 'zh', meaning: '到郊外遊玩' }), q('i', 'calc', { answer: '60', expression: '20*3', unit: '元' }), q('j', 'mark', { text: '[美麗]的花園' }), q('k', 'fix', { text: '我[己經>已經]做完' }), q('l', 'punct', { text: '你好嗎？我很好。' }),
    q('m', 'tool', { tool: 'clock', mode: 'set', time: 225 }), q('n', 'tool', { tool: 'line', from: '0', to: '10', parts: 10, answer: '4' }), q('o', 'tool', { tool: 'chart', mode: 'draw', step: 2, title: '水果', bars: [{ name: '蘋果', value: 6 }, { name: '橙', value: 4 }] }),
    q('p', 'speak', { text: '春天來了。' }), q('r', 'short', { sample: '答案甲' }), q('s', 'photo', { photos: 1 }), q('t', 'write', { min: 100, words: [] })] });
  await teacher.goto(`${base}/online-homework#print/${mixed}/edit`);
  await teacher.waitForSelector('.paper .ask:nth-of-type(19)');
  const text = await seen(teacher);
  assert.ok(!/oh\.|undefined|NaN|\[|答案甲|已經/.test(text), text);
  assert.equal(await teacher.locator('.paper .mathtool').count(), 3);
  if (!safari) fs.writeFileSync(path.join(folder, 'mixed.pdf'), await teacher.pdf({ preferCSSPageSize: true }));
  await teacher.selectOption('[data-set="only"]', 'hand');
  assert.equal(await teacher.locator('.paper .ask').count(), 2);
  assert.match(await seen(teacher), /18\.[\s\S]*19\./, 'the numbers stay those of the homework');

  const english = await make({ title: 'My best friend', subject: 'english', category: 'writing', grade: 'P1', passage: {}, questions: [{ id: 'e1', type: 'write', prompt: 'Write about your best friend.', min: 30, words: ['kind', 'play'] }] });
  await teacher.goto(`${base}/online-homework#print/${english}/edit`);
  await teacher.waitForSelector('.paper .fours');
  assert.match(await seen(teacher), /Name[\s\S]*take a photo/);
  await teacher.screenshot({ path: `${shots}/sheet-english.png`, fullPage: true });
  await teacher.context().addCookies([{ name: 'buiLang', value: 'en-US', url: base }]);
  await teacher.reload();
  await teacher.waitForSelector('.paper .fours');
  assert.ok(!/oh\./.test(await teacher.locator('#app').innerText()));
  assert.deepEqual(errors, []);
  console.log(`Worksheets and photos of handwriting work in the browser${safari ? ' (Safari engine)' : ''}. Pictures: ${shots}`);
} catch (error) { failure = error; console.error(error); process.exitCode = 1; } finally { await finish(failure); }
