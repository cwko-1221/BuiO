// The daily allowance and account switching on the AI chat page, in a real browser. Add --safari for Safari's engine.
import assert from 'node:assert/strict';
import http from 'node:http';
import { start } from './lib-online-homework-live.mjs';

// 1. Single account: same clean bar and panel without switcher clutter.
{
  const { base, chat, errors, open, shot, wide, finish, shots } = await start('ai-usage');
  let failure;
  try {
    const { page } = await open('T1', { viewport: { width: 1280, height: 800 } });
    await page.goto(`${base}/ai-chat`);
    const button = page.locator('#usage'), panel = page.locator('#usagePanel');
    await button.waitFor();
    assert.match(await button.innerText(), /今日 AI\s*剩餘 約 10,000/);
    chat.text = '這是一段較長的回答。'.repeat(120); chat.pace = 1;
    await page.fill('#text', '請寫一段文字');
    await page.click('#go');
    // The figure follows by itself once the answer is finished.
    await page.waitForFunction(() => /9,\d{3}/.test(document.querySelector('#usage').innerText));
    await button.click();
    await panel.waitFor();
    assert.equal(await panel.locator('.usage-accounts').count(), 0, 'no switcher when only one account is set');
    assert.match(await panel.innerText(), /剩餘，每日共 10,000[\s\S]*已用 約 \d+[\s\S]*(上午)?8:00 重設[\s\S]*全校共用[\s\S]*估算/);
    await shot(page, 'open');
    await page.keyboard.press('Escape');
    assert.equal(await panel.isHidden(), true);
    chat.broken = true;
    await page.fill('#text', '再寫一段');
    await page.click('#go');
    await page.waitForFunction(() => /已用完/.test(document.querySelector('#usage').innerText));
    await button.click();
    assert.match(await panel.innerText(), /Cloudflare 表示今日的免費額度已用完/);
    await shot(page, 'used-up');
    await page.mouse.click(300, 700);
    assert.equal(await panel.isHidden(), true, 'a click elsewhere closes it');

    const phone = await open('T1', { viewport: { width: 360, height: 700 }, hasTouch: true });
    await phone.page.goto(`${base}/ai-chat`);
    await phone.page.locator('#usage').waitFor();
    await shot(phone.page, 'phone');
    await phone.page.click('#usage');
    await shot(phone.page, 'phone-open');
    assert.ok(await wide(phone.page) <= 0, 'nothing sticks out on a phone');
    const title = await phone.page.locator('.bui-title').evaluate(node => [node.getBoundingClientRect().height, node.scrollWidth - node.clientWidth]);
    assert.ok(title[0] < 60 && title[1] <= 0, `the title still fits: ${title}`);
    assert.deepEqual(errors, []);
    console.log(`Single-account AI allowance works in the browser. Pictures: ${shots}`);
  } catch (error) { failure = error; } finally { await finish(failure); }
  if (failure) { console.error(failure); process.exitCode = 1; }
}

// 2. Six accounts: 2-column switcher inside AI chat & Online Homework, automatic failover, and phone + English layout.
if (!process.exitCode) {
  const { base, chat, errors, open, shot, wide, finish, shots } = await start('ai-usage-switch', {
    extraEnv: {
      GEMINI_API_KEY: '', OPENROUTER_API_KEY: '', CLOUDFLARE_ACCOUNT_ID: 'stand-in-1', CLOUDFLARE_AI_TOKEN: 'tok-1',
      CLOUDFLARE_ACCOUNT_ID2: 'stand-in-2', CLOUDFLARE_AI_TOKEN2: 'tok-2',
      CLOUDFLARE_ACCOUNT_ID3: 'stand-in-3', CLOUDFLARE_AI_TOKEN3: 'tok-3',
      CLOUDFLARE_ACCOUNT_ID4: 'stand-in-4', CLOUDFLARE_AI_TOKEN4: 'tok-4',
      CLOUDFLARE_ACCOUNT_ID5: 'stand-in-5', CLOUDFLARE_AI_TOKEN5: 'tok-5',
      CLOUDFLARE_ACCOUNT_ID6: 'stand-in-6', CLOUDFLARE_AI_TOKEN6: 'tok-6',
    },
  });
  let failure;
  try {
    const { page } = await open('T1', { viewport: { width: 1280, height: 800 } });
    await page.goto(`${base}/ai-chat`);
    const button = page.locator('#usage'), panel = page.locator('#usagePanel');
    await button.waitFor();
    assert.match(await button.innerText(), /Cloudflare\s*剩餘 約 60,000/);

    await button.click();
    await panel.waitFor();
    assert.equal(await panel.locator('.usage-account').count(), 6);
    assert.equal(await panel.locator('.usage-account-list.many').count(), 1, 'uses 2-column grid for 4+ accounts');
    assert.equal(await panel.locator('[data-account="1"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await panel.locator('[data-account="6"]').getAttribute('aria-pressed'), 'false');
    await shot(page, 'six-accounts-open');

    // Switch manually to Account 6; panel stays open so the teacher sees the confirmation.
    await panel.locator('[data-account="6"]').click();
    await page.waitForFunction(() => document.querySelector('#usagePanel [data-account="6"]')?.getAttribute('aria-pressed') === 'true');
    assert.equal(await panel.isHidden(), false, 'panel stays open after switching');
    assert.match(await button.innerText(), /Cloudflare\s*剩餘 約 60,000/);
    assert.match(await page.locator('.toast').innerText(), /已切換至帳戶 6/);
    await shot(page, 'switched-to-6');

    // Close panel and send a message: it uses Account 6 and deducts only from Account 6.
    await page.keyboard.press('Escape');
    chat.text = '第六帳戶回答。'.repeat(120); chat.pace = 1;
    await page.fill('#text', '測試第六個帳戶');
    await page.click('#go');
    await page.waitForFunction(() => /Cloudflare[\s\S]*59,\d{3}/.test(document.querySelector('#usage').innerText));
    assert.equal(chat.accounts.at(-1), 'stand-in-6');

    // Switch back to Account 1, make Accounts 1-3 run out, and verify cascading auto-failover to Account 4.
    await button.click();
    await panel.locator('[data-account="1"]').click();
    await page.waitForFunction(() => document.querySelector('#usagePanel [data-account="1"]')?.getAttribute('aria-pressed') === 'true');
    await page.keyboard.press('Escape');
    chat.brokenByAccount = { 'stand-in-1': true, 'stand-in-2': true, 'stand-in-3': true, 'stand-in-4': false, 'stand-in-5': false, 'stand-in-6': false };
    chat.text = '自動切換至帳戶四成功。'; chat.pace = 1;
    await page.fill('#text', '帳戶一至三已用完時測試自動切換');
    await page.click('#go');
    await page.waitForFunction(() => /自動切換至帳戶四成功/.test(document.querySelector('#talk').innerText));
    await page.waitForFunction(() => /Cloudflare[\s\S]*29,\d{3}/.test(document.querySelector('#usage').innerText));
    assert.deepEqual(chat.accounts.slice(-4), ['stand-in-1', 'stand-in-2', 'stand-in-3', 'stand-in-4']);
    await button.click();
    assert.match(await panel.locator('[data-account="1"]').innerText(), /已用完/);
    assert.match(await panel.locator('[data-account="3"]').innerText(), /已用完/);
    assert.equal(await panel.locator('[data-account="4"]').getAttribute('aria-pressed'), 'true');
    await shot(page, 'after-failover');

    // Phone layout + English i18n check.
    const phone = await open('T1', { viewport: { width: 360, height: 700 }, hasTouch: true });
    await phone.page.goto(`${base}/ai-chat`);
    await phone.page.locator('#usage').waitFor();
    assert.ok(await wide(phone.page) <= 0, 'six-account bar fits on a 360px phone');
    await phone.page.click('#usage');
    await phone.page.locator('#usagePanel .usage-account').first().waitFor();
    await shot(phone.page, 'phone-six-accounts');
    assert.ok(await wide(phone.page) <= 0, 'six-account panel fits on a 360px phone');

    await phone.context.addCookies([{ name: 'buiLang', value: 'en-US', url: base }]);
    await phone.page.goto(`${base}/ai-chat`);
    await phone.page.locator('#usage').waitFor();
    await phone.page.click('#usage');
    await phone.page.locator('#usagePanel .usage-account').first().waitFor();
    const enText = await phone.page.locator('#usagePanel').innerText();
    assert.match(enText, /Switch AI account[\s\S]*Account 1[\s\S]*Account 4[\s\S]*In use[\s\S]*Account 6/);
    assert.ok(!/ac\.|[\u4e00-\u9fff]/.test(enText), `English panel has no Chinese or raw keys: ${enText}`);
    assert.ok(await wide(phone.page) <= 0, 'English six-account panel fits on a phone');
    await shot(phone.page, 'phone-six-accounts-en');

    // Online Homework's AI helper also shows 6 accounts in 2 columns and lets teachers switch accounts.
    chat.brokenByAccount = null;
    await page.goto(`${base}/online-homework`);
    await page.click('[data-do="new"]');
    const hwBtn = page.locator('#aiUsageBtn'), hwPanel = page.locator('#aiUsagePanel');
    await hwBtn.waitFor();
    assert.match(await hwBtn.innerText(), /Cloudflare\s*剩餘 約 2\d,\d{3}/);
    await shot(page, 'hw-collapsed');
    await hwBtn.click();
    await hwPanel.waitFor();
    assert.equal(await hwPanel.locator('.ai-usage-account').count(), 6);
    assert.equal(await hwPanel.locator('.ai-usage-account-list.many').count(), 1);
    assert.equal(await hwPanel.locator('[data-ai-account="4"]').getAttribute('aria-pressed'), 'true');
    await shot(page, 'hw-open');
    await hwPanel.locator('[data-ai-account="5"]').click();
    await page.waitForFunction(() => document.querySelector('#aiUsagePanel [data-ai-account="5"]')?.getAttribute('aria-pressed') === 'true');
    assert.equal(await hwPanel.isHidden(), false, 'Online Homework usage panel stays open after switching');
    assert.match(await hwBtn.innerText(), /Cloudflare\s*剩餘 約 2\d,\d{3}/);
    assert.match(await page.locator('.toast').innerText(), /已切換至帳戶 5/);
    await shot(page, 'hw-switched');
    await page.keyboard.press('Escape');
    assert.equal(await hwPanel.isHidden(), true);
    await page.fill('[data-ai="topic"]', '環保郊遊');
    await page.click('[data-do="aiPassage"]');
    await page.waitForFunction(() => /減少廢物/.test(document.querySelector('[data-c="title"]')?.value || ''));
    assert.equal(chat.accounts.at(-1), 'stand-in-5', 'Online Homework AI passage used the switched account');
    await page.waitForFunction(() => /Cloudflare[\s\S]*剩餘/.test(document.querySelector('#aiUsageBtn')?.innerText || ''));

    // Online Homework phone layout + English i18n check.
    await phone.page.goto(page.url());
    await phone.page.locator('#aiUsageBtn').waitFor();
    await phone.page.click('#aiUsageBtn');
    await phone.page.locator('#aiUsagePanel .ai-usage-account').first().waitFor();
    const hwEn = await phone.page.locator('#aiUsagePanel').innerText();
    assert.match(hwEn, /Switch AI account[\s\S]*Account 1[\s\S]*Account 5[\s\S]*In use[\s\S]*Account 6/);
    assert.ok(!/oh\.|[\u4e00-\u9fff]/.test(hwEn), `Online Homework English panel has no Chinese or raw keys: ${hwEn}`);
    assert.ok(await wide(phone.page) <= 0, 'Online Homework AI usage panel fits on a 360px phone');
    await shot(phone.page, 'hw-phone-en');

    assert.deepEqual(errors, []);
    console.log(`Six-account switching & failover work in AI chat and Online Homework. Pictures: ${shots}`);
  } catch (error) { failure = error; } finally { await finish(failure); }
  if (failure) { console.error(failure); process.exitCode = 1; }
}

// 3. Five OpenRouter accounts: combined count, 2-column switcher, manual switch, auto-failover, phone + English, in AI chat & Online Homework.
if (!process.exitCode) {
  const orCalls = [];
  const orAccounts = {
    'or-key-1': { limit: 50, remaining: 29, status: 200 },
    'or-key-2': { limit: 50, remaining: 50, status: 200 },
    'or-key-3': { limit: 50, remaining: 0, status: 429, error: 'Rate limit exceeded: free-models-per-day' },
    'or-key-4': { limit: 50, remaining: 45, status: 200 },
    'or-key-5': { limit: 50, remaining: 50, status: 200 },
  };
  const orServer = http.createServer((req, res) => {
    let body = '';
    req.on('data', part => { body += part; });
    req.on('end', () => {
      const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      const slot = orAccounts[token];
      if (req.url.endsWith('/key')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ data: slot ? { free_model_daily_requests: { limit: slot.limit, remaining: slot.remaining, used: slot.limit - slot.remaining } } : {} }));
      }
      const parsed = JSON.parse(body || '{}');
      orCalls.push({ token, model: parsed.model });
      if (!slot || slot.status !== 200) {
        res.writeHead(slot?.status || 401, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: { code: slot?.status || 401, message: slot?.error || 'bad key' } }));
      }
      slot.remaining = Math.max(0, slot.remaining - 1);
      const isPassage = /輸出格式：\{"title"/.test(parsed.messages?.[1]?.content || '');
      const content = isPassage ? JSON.stringify({ title: '減少廢物', text: '今天我們一起愛護地球，帶備環保袋購物。' }) : `OpenRouter ${token} 已回答。`;
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: 'stop' }] })}\n\n`);
      return res.end('data: [DONE]\n\n');
    });
  });
  await new Promise(resolve => orServer.listen(0, '127.0.0.1', resolve));

  const { base, errors, open, shot, wide, finish, shots } = await start('ai-usage-openrouter', {
    extraEnv: {
      GEMINI_API_KEY: '',
      CLOUDFLARE_ACCOUNT_ID: 'stand-in-1', CLOUDFLARE_AI_TOKEN: 'tok-1',
      CLOUDFLARE_ACCOUNT_ID2: 'stand-in-2', CLOUDFLARE_AI_TOKEN2: 'tok-2',
      OPENROUTER_BASE_URL: `http://127.0.0.1:${orServer.address().port}`,
      OPENROUTER_API_KEY: 'or-key-1',
      OPENROUTER_API_KEY2: 'or-key-2',
      OPENROUTER_API_KEY3: 'or-key-3',
      OPENROUTER_API_KEY4: 'or-key-4',
      OPENROUTER_API_KEY5: 'or-key-5',
    },
  });
  let failure;
  try {
    const { page } = await open('T1', { viewport: { width: 1280, height: 800 } });
    await page.goto(`${base}/ai-chat`);
    const freeBtn = page.locator('#freeUsage'), freePanel = page.locator('#freePanel');
    await freeBtn.waitFor();
    await page.waitForFunction(() => /OpenRouter\s*剩 174 次/.test(document.querySelector('#freeUsage')?.innerText || ''));

    await freeBtn.click();
    await freePanel.waitFor();
    assert.equal(await freePanel.locator('.usage-account[data-openrouter-account]').count(), 5);
    assert.equal(await freePanel.locator('.usage-account-list.many').count(), 1, 'OpenRouter uses 2-column grid for 5 accounts');
    assert.match(await freePanel.innerText(), /OpenRouter · 5 個帳戶[\s\S]*174 剩餘，每日共 250 次[\s\S]*已用 76 次[\s\S]*切換 OpenRouter 帳戶/);
    assert.equal(await freePanel.locator('[data-openrouter-account="1"]').getAttribute('aria-pressed'), 'true');
    assert.match(await freePanel.locator('[data-openrouter-account="3"]').innerText(), /已用完/);
    await shot(page, 'openrouter-five-open');

    // Switch manually to OpenRouter Account 4; panel stays open and shows toast.
    await freePanel.locator('[data-openrouter-account="4"]').click();
    await page.waitForFunction(() => document.querySelector('#freePanel [data-openrouter-account="4"]')?.getAttribute('aria-pressed') === 'true');
    assert.equal(await freePanel.isHidden(), false, 'OpenRouter panel stays open after switching');
    assert.match(await page.locator('.toast').innerText(), /已切換至 OpenRouter 帳戶 4/);
    await shot(page, 'openrouter-switched-to-4');

    // Close panel and send a message: uses Account 4 and updates combined count to 173.
    await page.keyboard.press('Escape');
    assert.equal(await freePanel.isHidden(), true);
    await page.fill('#text', '測試第四個 OpenRouter 帳戶');
    await page.click('#go');
    await page.waitForFunction(() => /OpenRouter or-key-4 已回答/.test(document.querySelector('#talk')?.innerText || ''));
    await page.waitForFunction(() => /OpenRouter\s*剩 173 次/.test(document.querySelector('#freeUsage')?.innerText || ''));
    assert.equal(orCalls.at(-1).token, 'or-key-4');

    // Exhaust Account 4 and send another message: automatically fails over to Account 1.
    orAccounts['or-key-4'] = { limit: 50, remaining: 0, status: 429, error: 'Rate limit exceeded: free-models-per-day' };
    await page.fill('#text', '測試 OpenRouter 自動切換');
    await page.click('#go');
    await page.waitForFunction(() => /OpenRouter or-key-1 已回答/.test(document.querySelector('#talk')?.innerText || ''));
    await page.waitForFunction(() => /OpenRouter\s*剩 128 次/.test(document.querySelector('#freeUsage')?.innerText || ''));
    assert.deepEqual(orCalls.slice(-2).map(c => c.token), ['or-key-4', 'or-key-1']);
    await freeBtn.click();
    assert.equal(await freePanel.locator('[data-openrouter-account="1"]').getAttribute('aria-pressed'), 'true');
    assert.match(await freePanel.locator('[data-openrouter-account="4"]').innerText(), /已用完/);
    await shot(page, 'openrouter-after-failover');

    // Phone layout + English i18n check in AI chat.
    const phone = await open('T1', { viewport: { width: 360, height: 700 }, hasTouch: true });
    await phone.page.goto(`${base}/ai-chat`);
    await phone.page.locator('#freeUsage').waitFor();
    await phone.page.click('#freeUsage');
    await phone.page.locator('#freePanel [data-openrouter-account]').first().waitFor();
    assert.ok(await wide(phone.page) <= 0, 'OpenRouter 5-account panel fits on a 360px phone');
    await shot(phone.page, 'openrouter-phone');

    await phone.context.addCookies([{ name: 'buiLang', value: 'en-US', url: base }]);
    await phone.page.goto(`${base}/ai-chat`);
    await phone.page.locator('#freeUsage').waitFor();
    await phone.page.click('#freeUsage');
    await phone.page.locator('#freePanel [data-openrouter-account]').first().waitFor();
    const orEn = await phone.page.locator('#freePanel').innerText();
    assert.match(orEn, /OpenRouter · 5 accounts[\s\S]*Switch OpenRouter account[\s\S]*Account 1[\s\S]*In use[\s\S]*Used up[\s\S]*Account 5/);
    assert.ok(!/ac\.|[\u4e00-\u9fff]/.test(orEn), `OpenRouter English panel has no Chinese or raw keys: ${orEn}`);
    assert.ok(await wide(phone.page) <= 0, 'OpenRouter English panel fits on a 360px phone');
    await shot(phone.page, 'openrouter-phone-en');

    // Online Homework's AI helper also shows combined OpenRouter count + 5-account switcher.
    await page.goto(`${base}/online-homework`);
    await page.click('[data-do="new"]');
    const hwBtn = page.locator('#aiUsageBtn'), hwPanel = page.locator('#aiUsagePanel');
    await hwBtn.waitFor();
    assert.match(await hwBtn.innerText(), /OpenRouter\s*剩 128 次[\s\S]*Cloudflare\s*剩餘 約 20,000/);
    await hwBtn.click();
    await hwPanel.waitFor();
    assert.equal(await hwPanel.locator('.ai-usage-account[data-openrouter-account]').count(), 5);
    assert.equal(await hwPanel.locator('.ai-usage-free .ai-usage-account-list.many').count(), 1);
    assert.match(await hwPanel.innerText(), /OpenRouter · 5 個帳戶[\s\S]*128 剩餘，每日共 250 次[\s\S]*切換 OpenRouter 帳戶/);
    await shot(page, 'openrouter-hw-open');

    await hwPanel.locator('[data-openrouter-account="5"]').click();
    await page.waitForFunction(() => document.querySelector('#aiUsagePanel [data-openrouter-account="5"]')?.getAttribute('aria-pressed') === 'true');
    assert.equal(await hwPanel.isHidden(), false, 'Online Homework panel stays open after switching OpenRouter');
    assert.match(await page.locator('.toast').innerText(), /已切換至 OpenRouter 帳戶 5/);
    await page.keyboard.press('Escape');
    await page.fill('[data-ai="topic"]', '環保郊遊');
    await page.click('[data-do="aiPassage"]');
    await page.waitForFunction(() => /減少廢物/.test(document.querySelector('[data-c="title"]')?.value || ''));
    assert.equal(orCalls.at(-1).token, 'or-key-5', 'Online Homework AI passage used the switched OpenRouter account');

    // Online Homework phone + English layout check with 5 OpenRouter accounts.
    await phone.page.goto(page.url());
    await phone.page.locator('#aiUsageBtn').waitFor();
    await phone.page.click('#aiUsageBtn');
    await phone.page.locator('#aiUsagePanel [data-openrouter-account]').first().waitFor();
    const hwOrEn = await phone.page.locator('#aiUsagePanel').innerText();
    assert.match(hwOrEn, /OpenRouter · 5 accounts[\s\S]*Switch OpenRouter account[\s\S]*Account 5[\s\S]*In use/);
    assert.ok(!/oh\.|[\u4e00-\u9fff]/.test(hwOrEn), `Online Homework OpenRouter English panel has no Chinese or raw keys: ${hwOrEn}`);
    assert.ok(await wide(phone.page) <= 0, 'Online Homework OpenRouter panel fits on a 360px phone');
    await shot(phone.page, 'openrouter-hw-phone-en');

    assert.deepEqual(errors, []);
    console.log(`Five OpenRouter accounts switching & failover work in AI chat and Online Homework. Pictures: ${shots}`);
  } catch (error) { failure = error; } finally {
    orServer.closeAllConnections(); orServer.close();
    await finish(failure);
  }
  if (failure) { console.error(failure); process.exitCode = 1; }
}

// 4. Four Google API keys: combined per-model limits, 2-column switcher, manual switch, auto-failover, phone + English, in AI chat & Online Homework.
if (!process.exitCode) {
  const gCalls = [];
  const gAccounts = {
    'g-key-1': { status: 200 },
    'g-key-2': { status: 200 },
    'g-key-3': { status: 200 },
    'g-key-4': { status: 200 },
  };
  const gServer = http.createServer((req, res) => {
    let body = '';
    req.on('data', part => { body += part; });
    req.on('end', () => {
      const token = String(req.headers['x-goog-api-key'] || '');
      const model = /models\/([^:]+):/.exec(req.url)?.[1] || '';
      const slot = gAccounts[token];
      const parsed = JSON.parse(body || '{}');
      gCalls.push({ token, model });
      if (model === 'gemini-helium' && JSON.stringify(parsed.contents).includes('slow-google-test')) {
        return setTimeout(() => {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: { message: 'High demand' } }));
        }, 9500);
      }
      if (!slot || slot.status !== 200) {
        res.writeHead(slot?.status || 401, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: slot?.error || { message: 'API key not valid' } }));
      }
      const prompt = JSON.stringify(parsed.contents || []);
      const isPassage = /輸出格式/.test(prompt);
      const text = isPassage ? JSON.stringify({ title: '減少廢物', text: '今天我們一起愛護地球，帶備環保袋購物。' }) : `Google ${token} 已回答。`;
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      return res.end(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 30 } })}\r\n\r\n`);
    });
  });
  await new Promise(resolve => gServer.listen(0, '127.0.0.1', resolve));

  const { base, errors, open, shot, wide, finish, shots } = await start('ai-usage-google', {
    extraEnv: {
      CLOUDFLARE_ACCOUNT_ID: 'stand-in-1', CLOUDFLARE_AI_TOKEN: 'tok-1',
      OPENROUTER_API_KEY: '',
      GOOGLE_AI: 'on',
      GEMINI_BASE_URL: `http://127.0.0.1:${gServer.address().port}`,
      GEMINI_API_KEY: 'g-key-1',
      GEMINI_API_KEY2: 'g-key-2',
      GEMINI_API_KEY3: 'g-key-3',
      GEMINI_API_KEY4: 'g-key-4',
    },
  });
  let failure;
  try {
    const { page } = await open('T1', { viewport: { width: 1280, height: 800 } });
    await page.goto(`${base}/ai-chat`);
    const gBtn = page.locator('#googleUsage'), gPanel = page.locator('#googlePanel');
    await gBtn.waitFor();
    await page.waitForFunction(() => /Google\s*約剩 57,760 次/.test(document.querySelector('#googleUsage')?.innerText || ''));

    await gBtn.click();
    await gPanel.waitFor();
    assert.equal(await gPanel.locator('.usage-account[data-google-account]').count(), 4);
    assert.equal(await gPanel.locator('.usage-account-list.many').count(), 1, 'Google uses 2-column grid for 4+ accounts');
    assert.match(await gPanel.innerText(), /Google · 4 個帳戶[\s\S]*Gemma 4 31B\s*57,600 \/ 57,600[\s\S]*Gemini Helium\s*80 \/ 80[\s\S]*Gemini 3\.8 Flash\s*80 \/ 80[\s\S]*切換 Google 帳戶/);
    assert.equal(await gPanel.locator('[data-google-account="1"]').getAttribute('aria-pressed'), 'true');
    await shot(page, 'google-four-open');

    // Switch manually to Google Account 3; panel stays open and shows toast.
    await gPanel.locator('[data-google-account="3"]').click();
    await page.waitForFunction(() => document.querySelector('#googlePanel [data-google-account="3"]')?.getAttribute('aria-pressed') === 'true');
    assert.equal(await gPanel.isHidden(), false, 'Google panel stays open after switching');
    assert.match(await page.locator('.toast').innerText(), /已切換至 Google 帳戶 3/);
    await shot(page, 'google-switched-to-3');

    // Close panel, choose Gemini 3.8 Flash, send a message -> uses Account 3 and updates combined count to 57,759.
    await page.keyboard.press('Escape');
    assert.equal(await gPanel.isHidden(), true);
    await page.click('#model');
    await page.locator('#modelPanel input[value="gemini"]').click();
    await page.fill('#text', 'slow-google-test');
    await page.click('#go');
    await page.getByText(/仍在等候 Google 回覆/).waitFor({ timeout: 12000 });
    await page.locator('#talk .by').filter({ hasText: 'Qwen 3.8' }).waitFor({ timeout: 5000 });
    assert.equal(gCalls.length, 1, 'busy Google hands off without trying a different Google account');
    assert.equal(await page.locator('#talk .answer').count(), 1);
    await page.click('#model');
    await page.locator('#modelPanel input[value="flash38"]').click();
    await page.fill('#text', '測試第三個 Google 帳戶');
    await page.click('#go');
    await page.waitForFunction(() => /Google g-key-3 已回答/.test(document.querySelector('#talk')?.innerText || ''));
    assert.equal(await page.getByText('slow-google-test', { exact: true }).and(page.locator('#talk *')).count(), 1);
    await page.waitForFunction(() => /Google\s*約剩 57,759 次/.test(document.querySelector('#googleUsage')?.innerText || ''));
    assert.equal(gCalls.at(-1).token, 'g-key-3');

    // Exhaust Account 3 on daily RPD and send another message -> fails over to Account 1 automatically.
    gAccounts['g-key-3'] = { status: 429, error: { message: 'Quota exceeded', details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }] } };
    await page.fill('#text', '測試 Google 自動切換');
    await page.click('#go');
    await page.waitForFunction(() => /Google g-key-1 已回答/.test(document.querySelector('#talk')?.innerText || ''));
    assert.deepEqual(gCalls.slice(-2).map(c => c.token), ['g-key-3', 'g-key-1']);
    await gBtn.click();
    await page.waitForFunction(() => document.querySelector('#googlePanel [data-google-account="1"]')?.getAttribute('aria-pressed') === 'true');
    assert.match(await gPanel.innerText(), /Gemini 3\.8 Flash\s*59 \/ 80/);
    await shot(page, 'google-after-failover');

    // Phone layout + English i18n check in AI chat.
    const phone = await open('T1', { viewport: { width: 360, height: 700 }, hasTouch: true });
    await phone.page.goto(`${base}/ai-chat`);
    await phone.page.locator('#googleUsage').waitFor();
    await phone.page.click('#googleUsage');
    await phone.page.locator('#googlePanel [data-google-account]').first().waitFor();
    assert.ok(await wide(phone.page) <= 0, 'Google 4-account panel fits on a 360px phone');
    await shot(phone.page, 'google-phone');

    await phone.context.addCookies([{ name: 'buiLang', value: 'en-US', url: base }]);
    await phone.page.goto(`${base}/ai-chat`);
    await phone.page.locator('#googleUsage').waitFor();
    await phone.page.click('#googleUsage');
    await phone.page.locator('#googlePanel [data-google-account]').first().waitFor();
    const gEn = await phone.page.locator('#googlePanel').innerText();
    assert.match(gEn, /Google · 4 accounts[\s\S]*Switch Google account[\s\S]*Account 1[\s\S]*In use[\s\S]*Account 4/);
    assert.ok(!/ac\.|[\u4e00-\u9fff]/.test(gEn), `Google English panel has no Chinese or raw keys: ${gEn}`);
    assert.ok(await wide(phone.page) <= 0, 'Google English panel fits on a 360px phone');
    await shot(phone.page, 'google-phone-en');

    // Online Homework's AI helper also shows combined Google allowance + 4-account switcher.
    await page.goto(`${base}/online-homework`);
    await page.click('[data-do="new"]');
    const hwBtn = page.locator('#aiUsageBtn'), hwPanel = page.locator('#aiUsagePanel');
    await hwBtn.waitFor();
    assert.match(await hwBtn.innerText(), /Google\s*約剩 57,739 次[\s\S]*Cloudflare\s*剩餘 約 9,\d{3}/, 'Qwen fallback uses Cloudflare allowance');
    await hwBtn.click();
    await hwPanel.waitFor();
    assert.equal(await hwPanel.locator('.ai-usage-account[data-google-account]').count(), 4);
    assert.equal(await hwPanel.locator('.ai-usage-google .ai-usage-account-list.many').count(), 1);
    assert.match(await hwPanel.innerText(), /Google · 4 個帳戶[\s\S]*切換 Google 帳戶/);
    await shot(page, 'google-hw-open');

    await hwPanel.locator('[data-google-account="4"]').click();
    await page.waitForFunction(() => document.querySelector('#aiUsagePanel [data-google-account="4"]')?.getAttribute('aria-pressed') === 'true');
    assert.equal(await hwPanel.isHidden(), false, 'Online Homework panel stays open after switching Google');
    assert.match(await page.locator('.toast').innerText(), /已切換至 Google 帳戶 4/);
    await page.keyboard.press('Escape');
    await page.selectOption('[data-ai="model"]', 'gemma31');
    await page.fill('[data-ai="topic"]', '環保郊遊');
    await page.click('[data-do="aiPassage"]');
    await page.waitForFunction(() => /減少廢物/.test(document.querySelector('[data-c="title"]')?.value || ''));
    assert.equal(gCalls.at(-1).token, 'g-key-4', 'Online Homework AI passage used the switched Google account');

    // Online Homework phone + English layout check with 4 Google accounts.
    await phone.page.goto(page.url());
    await phone.page.locator('#aiUsageBtn').waitFor();
    await phone.page.click('#aiUsageBtn');
    await phone.page.locator('#aiUsagePanel [data-google-account]').first().waitFor();
    const hwGEn = await phone.page.locator('#aiUsagePanel').innerText();
    assert.match(hwGEn, /Google · 4 accounts[\s\S]*Switch Google account[\s\S]*Account 4[\s\S]*In use/);
    assert.ok(!/oh\.|[\u4e00-\u9fff]/.test(hwGEn), `Online Homework Google English panel has no Chinese or raw keys: ${hwGEn}`);
    assert.ok(await wide(phone.page) <= 0, 'Online Homework Google panel fits on a 360px phone');
    await shot(phone.page, 'google-hw-phone-en');

    assert.deepEqual(errors, []);
    console.log(`Four Google accounts switching & failover work in AI chat and Online Homework. Pictures: ${shots}`);
  } catch (error) { failure = error; } finally {
    gServer.closeAllConnections(); gServer.close();
    await finish(failure);
  }
  if (failure) { console.error(failure); process.exitCode = 1; }
}
