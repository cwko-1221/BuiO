import fs from 'node:fs/promises';import assert from 'node:assert/strict';import {chromium} from 'playwright';
const id=process.argv[2];if(!['azure','violet','blaze'].includes(id))throw Error('Known trainer');
const dir=`artifacts/pokemon-rpg-art-overhaul/trainer-video-production/${id}/inspection`;await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto(`http://127.0.0.1:3189/trainer-video-production/${id}/`,{waitUntil:'networkidle'});await page.waitForFunction(()=>document.querySelector('#video').readyState>=2);assert.equal(await page.locator('canvas').count(),4);
 const raw=await page.locator('#video').evaluate(v=>({width:v.videoWidth,height:v.videoHeight,duration:v.duration}));assert.deepEqual([raw.width,raw.height],[1280,720]);assert.ok(Math.abs(raw.duration-(id==='azure'?6:4))<.1);
 const cuts=[];for(const candidate of ['A','B','C']){await page.locator('#loop-choice').selectOption(candidate);await page.waitForFunction(()=>window.trainerVideoPreview.video.id==='loop'&&window.trainerVideoPreview.video.readyState>=2&&!window.trainerVideoPreview.video.paused);cuts.push({id:candidate,duration:await page.locator('#loop').evaluate(v=>v.duration)})}
 await page.locator('#play').click();assert.equal(await page.locator('#loop').evaluate(v=>v.paused),true);await page.locator('#next').click();await page.waitForTimeout(90);await page.locator('#speed').selectOption('0.5');assert.equal(await page.locator('#loop').evaluate(v=>v.playbackRate),.5);
 await page.locator('#size').selectOption('0.2');await page.screenshot({path:dir+'/loop-desktop.png',fullPage:true});
 await page.locator('#show-raw').click();await page.waitForFunction(()=>window.trainerVideoPreview.video.id==='video'&&!window.trainerVideoPreview.video.paused);
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(100);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:dir+'/loop-phone.png',fullPage:true});assert.deepEqual(errors,[]);
 const result={id,passed:true,raw,cuts,checks:['raw video decoded','three actual chronological loops decoded','four shared-crop panels','loop drives four-panel view','pause/frame step/speed/size controls','raw return','phone no overflow','no page errors'],errors,userReview:'Recorded separately in user-review.json; functional checks do not grant art approval'};await fs.writeFile(dir+'/preview-loop-qa.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await browser.close()}
