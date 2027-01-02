import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true});
try { for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
  const page=await browser.newPage({viewport}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`)});
  await page.goto('http://127.0.0.1:3189/trainer-video-production/blaze-grounded-v1/',{waitUntil:'networkidle'});
  await page.locator('#play').click();await page.locator('#scrub').fill('9');await page.waitForTimeout(100);
  assert.equal(await page.locator('#frame').innerText(),'10 / 24 格');assert.equal(await page.locator('.view canvas').count(),4);
  assert.deepEqual(errors,[]);await page.close();
 } console.log('Blaze grounded preview: desktop/mobile, four directions and frame controls pass; no page errors.');
} finally {await browser.close()}
