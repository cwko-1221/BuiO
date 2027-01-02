// Isolated review integration. Feed only the demo password on stdin.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const { webkit, chromium } = createRequire(new URL('../../package.json', import.meta.url))('playwright');
const password = readFileSync(0,'utf8').trim();
assert.ok(password.length >= 10);
const origin = 'https://buio-review.onrender.com';
for (const [engine,width,height] of [[webkit,390,844],[chromium,1024,1366]]) {
  const browser = await engine.launch();
  try {
    const context = await browser.newContext({viewport:{width,height},serviceWorkers:'block'});
    let crossed = false;
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin===origin) return route.continue();
      if (url.hostname.endsWith('buioplatform.com')) crossed = true;
      return route.abort();
    });
    const page = await context.newPage();
    await page.goto(origin,{timeout:90000});
    for (const id of ['REVIEW-TEACHER','REVIEW-PUPIL']) {
      await page.locator('#userIdInput').fill(id);
      await page.locator('#passwordInput').fill(password);
      await page.locator('#loginForm button[type=submit]').click();
      await page.locator('#logoutBtn').waitFor({state:'attached'});
      assert.equal(new URL(page.url()).origin,origin);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      const logout = page.waitForResponse(r=>r.url()===origin+'/api/auth/logout');
      await page.locator('#logoutBtn').dispatchEvent('click');
      assert.ok((await logout).ok());
      await page.locator('#loginForm').waitFor();
      await page.reload();
      await page.locator('#loginForm').waitFor();
      assert.ok((await page.locator('#passwordInput').inputValue())==='');
      assert.ok(!crossed,'Unexpected request to the school domain');
      console.log(engine.name(),width,id,'login and logout OK');
    }
  } finally { await browser.close(); }
}
