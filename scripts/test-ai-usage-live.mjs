// The daily allowance and account switching on the AI chat page, in a real browser. Add --safari for Safari's engine.
import assert from 'node:assert/strict';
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
    await page.waitForFunction(() => /9,9\d\d/.test(document.querySelector('#usage').innerText));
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
    await page.waitForFunction(() => /Cloudflare[\s\S]*59,9\d\d/.test(document.querySelector('#usage').innerText));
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
