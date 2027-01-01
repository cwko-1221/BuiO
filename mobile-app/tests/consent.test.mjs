import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';

// The words people agree to (App Store rules 5.1.1 and 5.1.2) must say what is really sent. When one of
// these fails, first read what the button sends now, then correct every text below, then this test.
const urlOf = name => new URL('../../' + name, import.meta.url);
const read = name => readFile(urlOf(name), 'utf8');

test('"AI Help" sends only veiled maths text or one exercise picture, to Cloudflare only', async t => {
  if (!existsSync(urlOf('shared/rescue.js'))) { t.diagnostic('checked in the full repository'); return; }
  const button = await read('shared/rescue.js'), screen = await read('shared/rescue-screen.js'), hints = await read('ai-chat-app/screen-hints.js'), vision = await read('ai-chat-app/vision-plan.js');
  assert.deepEqual([...button.matchAll(/fetch\(\s*'([^']+)'/g)].map(found => found[1]), ['/api/ai-chat/screen-hints', '/api/ai-chat/screen-hints']);
  assert.ok(button.includes("body:JSON.stringify({mode:'understand',subject,texts:[text.slice(0,600)],english:false})"), 'the text-only maths understand fields have changed');
  assert.ok(button.includes('body:JSON.stringify({subject,english:!!en,snapshot:screen.capture.snapshot})'), 'the vision fields of the request have changed');
  assert.ok(button.includes("['listen','dictation','photo'].includes(root.dataset.exerciseKind)) return offline()"), 'the privacy page says these are not sent');
  // The parts of the page in the picture: the passage, the exercise, the maths answer and the scratch paper.
  assert.deepEqual([...screen.matchAll(/await add\((.+?)\);/g)].map(found => found[1]), ["document.querySelector('.passagetext')", 'root', "document.querySelector('.answer-input-wrapper')"]);
  assert.equal(screen.match(/parts\.push\(/g).length, 2); assert.ok(screen.includes("document.querySelector('#scratchpad')"));
  assert.ok(hints.includes("if (req.body.snapshot) return require('./vision-plan')(")); assert.ok(vision.includes('const {snapshot,english} = req.body;'));
  const prep=await read('online-homework-app/lib/rescue-prep.js');
  assert.ok(hints.includes("if (req.body.mode === 'understand')") && hints.includes('askAiUnderstand(texts[0],signal,req.house)') && prep.includes('const safeText = veil.hide(text)') && prep.includes("role:'user', content:safeText"), 'understand mode must veil pupil names before calling AI');
  assert.ok(prep.includes('consent!==true') && prep.includes('banned(text)') && prep.includes('usage.answersToday('));
  assert.deepEqual([...(hints+prep).matchAll(/(\w+)\.stream\(models\.forPupils/g)].map(found => found[1]), ['workers', 'workers']);
  assert.deepEqual([...vision.matchAll(/(\w+)\.stream\(models\.forPupils/g)].map(found => found[1]), ['workers']);
  for (const source of [hints, prep, vision]) assert.doesNotMatch(source, /openrouter|google-ai|exa-search|api\.exa/i);
});

test('every text about "AI Help" says so, in both languages', async t => {
  const runtime = await read('mobile-app/web/runtime.js');
  const consent = runtime.split('\n').find(line => line.includes('const RESCUE = ['));
  const cloudflare = page => page.split('\n').find(line => line.includes('<dt>Cloudflare</dt>'));
  const chinese = [consent], english = [consent];
  if (existsSync(urlOf('legal/privacy.zh.html'))) {
    const notes = await read('docs/app-store-submission.md');
    chinese.push(cloudflare(await read('legal/privacy.zh.html')));
    english.push(cloudflare(await read('legal/privacy.en.html')), notes.split('\n').find(line => line.includes('"AI Help" button')));
  } else t.diagnostic('privacy policy and submission notes checked in the full repository');
  for (const text of chinese) for (const word of ['Cloudflare', '一張圖', '答案', '步驟', '計算紙', '名', '純文字數學題', '遮蓋姓名']) assert.ok(text.includes(word), word);
  for (const text of english) for (const word of ['Cloudflare', 'picture', 'answer', 'working', 'scratch paper', 'name', 'text-only maths', 'veiled question text']) assert.ok(text.includes(word), word);
  for (const text of [...chinese, ...english]) assert.doesNotMatch(text, /不會傳送答案|答案不會傳送|(?:does|are) not sen[dt] (?:the student's |your )?answers|answers are not sent/i);
  for (const text of chinese) for (const word of ['裝置','科目','語言','閱讀文章','聆聽','默書','相片','兩次']) assert.ok(text.includes(word), word);
  for (const text of english) for (const word of ['device','subject','language','reading passage','listening','dictation','photo','twice']) assert.ok(text.includes(word), word);
  assert.match(runtime, /module === 'rescue' \? 'v5:' : module === 'ai-chat' && account.role === 'student' \? 'v4:' : ASKED/);
});
