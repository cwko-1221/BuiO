// Local providers exercise fallback and retries without using the school's allowance.
import assert from 'node:assert/strict';
import http from 'node:http';
import { start } from './lib-online-homework-live.mjs';
import review from '../tests/fixtures/homework-review.cjs';

const requests = [];
const passage = '今天是星期六，我早早醒來。吃過早餐後，我和媽媽去公園散步。';
let allowFill = false, exhausted = false;
let eight = false, batch = -1;
const thirdRound = Promise.withResolvers();
const model = http.createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  const { messages = [] } = JSON.parse(body || '{}');
  const send = (value, status = 200) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(value));
  };
  if (!messages.length) return send({}, 403);
  if (req.url.endsWith('/chat/completions')) return send({ error: { code: 429, message: 'busy' } }, 429);
  if (exhausted) return send({ success: false, errors: [{ code: 4006 }] }, 429);
  const [system, user] = messages.map(m => m.content);
  const respond = value => send({ success: true, result: { response: JSON.stringify(value) } });
  if (eight) {
    if (system.includes('負責校對')) return respond({ checks: review.decisions(batch) });
    if (system.includes('正在試做功課')) return respond({ checks: review.solve(user) });
    if (++batch === 2) await thirdRound.promise;
    return respond({ questions: review.readingBatch(batch) });
  }
  if (system.includes('負責校對')) {
    const checks = [...user.matchAll(/【(\d+)】(\w+)/g)].map(([, n, type]) => ({ n: Number(n), good: type !== 'fill' || allowFill, why: '線索不足', reason: 'missingInfo' }));
    return respond({ checks });
  }
  requests.push(user);
  if (requests.length === 1) await new Promise(resolve => setTimeout(resolve, 1800));
  const answer = allowFill ? '公園' : ['早上', '下午', '晚上', '中午'][requests.length - 1];
  respond({ questions: [
    { type: 'short', prompt: '我和誰去公園？', sample: '媽媽', evidence: '吃過早餐後，我和媽媽去公園散步。' },
    { type: 'fill', prompt: '填上正確的答案。', text: allowFill ? '我和媽媽去[公園]散步。' : `我[${answer}]醒來。`, evidence: '吃過早餐後，我和媽媽去公園散步。' },
  ] });
});
await new Promise(resolve => model.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${model.address().port}`;
let failure, app;
try {
  app = await start('online-homework-refill', { extraEnv: {
    OPENROUTER_API_KEY: 'local', OPENROUTER_BASE_URL: url, GOOGLE_AI: '', CLOUDFLARE_AI_BASE_URL: url, CLOUDFLARE_AI_TEXT_MODEL: '@cf/qwen/qwen3.8-27b,@cf/google/gemma-4-26b-a4b-it',
  } });
  const { page } = await app.open('T1', { viewport: { width: 1280, height: 860 } });
  await page.goto(`${app.base}/online-homework`);
  await page.click('[data-do="new"]');
  await page.selectOption('[data-c="subject"]', 'chinese');
  const writer = page.locator('[data-ai="model"]');
  assert.equal(await writer.inputValue(), 'auto');
  await writer.selectOption('nemotron');
  assert.match(await page.innerText('#writerNote'), /保留輸入內容/);
  await writer.selectOption('auto');
  await page.fill('[data-p="text"]', passage);
  for (const field of await page.locator('[data-count]').all()) {
    await field.fill(['short', 'fill'].includes(await field.getAttribute('data-count')) ? '1' : '0');
  }
  await page.click('[data-do="aiQuestions"]');
  const progress = page.locator('[data-progress="questions"] .aiModels');
  await progress.filter({ hasText: 'GLM 5.3 → Qwen 3.8' }).waitFor({ timeout: 7000 });
  assert.equal(await writer.isDisabled(), true);
  const refill = page.locator('[data-do="aiMissing"]');
  await refill.waitFor();
  const result = page.locator('#aiResult');
  assert.equal(await page.locator('.qcard').count(), 0);
  assert.match(await result.innerText(), /尚未完成.*暫存 1／2 題[\s\S]*填充題 × 1[\s\S]*GLM 5.3 → Qwen 3.8[\s\S]*覆核\s+Gemma 4/);
  assert.equal(requests.length, 4);
  assert.match(await result.innerText(), /欠缺作答所需的資料/);
  await result.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await result.screenshot({ path: `${app.folder}/partial.png` });
  exhausted = true;
  await refill.click();
  await result.filter({ hasText: 'AI 服務已達用量上限' }).waitFor({ timeout: 7000 });
  assert.match(await result.innerText(), /暫存 1／2 題/);
  assert.doesNotMatch(await result.innerText(), /欠缺作答所需的資料/);
  assert.equal(await page.locator('.qcard').count(), 0);
  exhausted = false;
  const jobs = '**/api/online-homework/ai/*';
  await page.route(jobs, route => route.fulfill({ json: route.request().method() === 'POST'
    ? { success: true, job: 'timeout-test' }
    : { success: true, done: true, result: { questions: [], stop: 'timeout' } } }));
  await refill.click();
  await result.filter({ hasText: '未能在時限內完成' }).waitFor({ timeout: 5000 });
  assert.match(await result.innerText(), /暫存 1／2 題/);
  await page.unroute(jobs);
  await writer.selectOption('gemma');
  assert.match(await result.innerText(), /暫存 1／2 題/);
  await writer.locator('..').screenshot({ path: `${app.folder}/manual-model.png` });
  allowFill = true;
  await refill.click();
  await page.waitForSelector('.qcard:nth-child(2)');
  assert.equal(requests.length, 5);
  assert.ok(requests.slice(1).every(body => /請擬 1 題：fill 1 題/.test(body)));
  assert.equal(await refill.count(), 0);
  assert.match(await result.innerText(), /已加入 2／2 題/);
  assert.match(await result.innerText(), /出題\s+Gemma 4\s+覆核\s+Qwen 3.8/);
  assert.equal(await page.inputValue('[data-count="short"]'), '1');
  await page.fill('[data-ai="topic"]', '另一個主題');
  assert.equal(await result.isVisible(), false);
  await page.waitForFunction(() => document.querySelector('.saved')?.textContent === '已儲存');
  await page.reload();
  await writer.waitFor();
  assert.equal(await writer.inputValue(), 'gemma');
  await writer.selectOption('auto');
  // Eight different reading types. Hold the third round open while the editor
  // still has only four usable questions, then let the last four through.
  eight = true;
  const { page: reader } = await app.open('T1', { viewport: { width: 1280, height: 860 } });
  await reader.goto(`${app.base}/online-homework`);
  await reader.click('[data-do="new"]');
  await reader.selectOption('[data-c="subject"]', 'chinese');
  await reader.fill('[data-p="text"]', '我早上去公園做運動。我看見小鳥和小狗。');
  for (const { type } of review.reading) await reader.fill(`[data-count="${type}"]`, '1');
  await reader.click('[data-do="aiQuestions"]');
  await reader.locator('[data-progress="questions"] .aiModels').filter({ hasText: '已保留 4／8 題' }).waitFor({ timeout: 8000 });
  assert.equal(await reader.locator('.qcard').count(), 0, 'a partial batch is never inserted');
  thirdRound.resolve();
  await reader.waitForSelector('.qcard:nth-child(8)');
  for (const { type } of review.reading) assert.equal(await reader.locator(`.qhead .tag.${type}`).count(), 1, type);
  assert.match(await reader.locator('#aiResult').innerText(), /已加入 8／8 題[\s\S]*出題\s+Qwen 3.8[\s\S]*覆核\s+Gemma 4[\s\S]*試做\s+Gemma 4/);
  await reader.locator('#aiResult').evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await reader.locator('#aiResult').screenshot({ path: `${app.folder}/eight.png` });
  assert.deepEqual(app.errors, []);
  console.log('Passed model fallback, automatic retries, targeted refill, context reset and all eight types together.');
} catch (error) { failure = error; throw error; }
finally { thirdRound.resolve(); await app?.finish(failure); model.close(); }
