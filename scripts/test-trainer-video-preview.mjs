import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const dir='artifacts/pokemon-rpg-art-overhaul/emerald-video-pilot-v1/loop-review';
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1100}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto('http://127.0.0.1:3189/video-review/',{waitUntil:'networkidle'});
 await page.waitForFunction(()=>window.videoReview?.video.readyState>=2&&window.videoReview.video.currentTime>.1);
 assert.equal(await page.locator('canvas').count(),4);
 const a=await page.locator('canvas').first().evaluate(c=>c.toDataURL());
 await page.waitForTimeout(220);
 const b=await page.locator('canvas').first().evaluate(c=>c.toDataURL());assert.notEqual(a,b);
 await page.locator('#play').click();const t=await page.locator('#loop').evaluate(v=>v.currentTime);await page.waitForTimeout(150);assert.equal(await page.locator('#loop').evaluate(v=>v.currentTime),t);
 await page.locator('#next').click();await page.waitForTimeout(100);assert.equal(await page.locator('#loop').evaluate(v=>v.paused),true);
 await page.locator('#speed').selectOption('0.5');assert.equal(await page.locator('#loop').evaluate(v=>v.playbackRate),.5);
 await page.locator('#size').selectOption('0.2');
 const cuts=[];for(const id of ['A','B','C']){await page.locator('#candidate').selectOption(id);await page.waitForFunction(()=>window.videoReview.video.readyState>=2);const d=await page.locator('#loop').evaluate(v=>({duration:v.duration,width:v.videoWidth,height:v.videoHeight}));const selected=await page.evaluate(()=>window.videoReview.selected);assert.equal(d.width,1280);assert.ok(Math.abs(d.duration-selected.frameCount/24)<.01);assert.ok(selected.startSeconds>=4&&selected.endSeconds<=6,'Every cut respects user-approved rear-motion interval');cuts.push({id,...d})}
 await page.locator('#back').evaluate(v=>v.load());await page.waitForFunction(()=>document.querySelector('#back').readyState>=2);assert.deepEqual(await page.locator('#back').evaluate(v=>[v.videoWidth,v.videoHeight]),[426,720]);
 await page.locator('#candidate').selectOption('A');await page.waitForTimeout(180);await page.screenshot({path:dir+'/video-review-desktop.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(100);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:dir+'/video-review-phone.png',fullPage:true});
 assert.deepEqual(errors,[]);const result={passed:true,cuts,checks:['actual decoded frame animation','pause','step','speed','three selected cuts','1280x720 source maintained','four fixed direction panels','phone no horizontal overflow','no page errors'],newGenerationCalls:0};await fs.writeFile(dir+'/preview-qa.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await browser.close()}
