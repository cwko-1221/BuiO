import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base='artifacts/pokemon-rpg-art-overhaul/pokemon-video/gengar-kling-flash-4s-v1/';
await fs.mkdir(base+'crop-review/',{recursive:true});
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1100,height:850}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto('http://127.0.0.1:3189/pokemon-video/gengar-kling-flash-4s-v1/',{waitUntil:'networkidle'});
 await page.waitForFunction(()=>window.pokemonVideoReview?.video.readyState>=2);
 assert.equal(await page.locator('canvas').count(),4);
 const meta=await page.locator('#video').evaluate(v=>({width:v.videoWidth,height:v.videoHeight,duration:v.duration}));
 assert.equal(meta.width,1284);assert.equal(meta.height,716);assert(Math.abs(meta.duration-4.041667)<.02);
 for(const time of [0,.5,1,1.5,2,2.5,3,3.5]){
  await page.locator('#video').evaluate((v,t)=>{v.currentTime=t;},time);await page.waitForTimeout(100);
  await page.locator('.views').screenshot({path:base+'crop-review/preview-'+String(time).replace('.','p')+'.png'});
 }
 await page.locator('#video').evaluate(v=>{v.currentTime=0;return v.play();});await page.waitForTimeout(450);
 assert((await page.locator('#video').evaluate(v=>v.currentTime))>.2,'Original plays');await page.locator('#video').evaluate(v=>v.pause());
 for(const [time,button,input] of [[1,'#set-start','#start'],[2,'#set-end','#end']]){
  await page.locator('#video').evaluate((v,t)=>{v.currentTime=t;},time);await page.waitForFunction(t=>!document.querySelector('#video').seeking&&Math.abs(document.querySelector('#video').currentTime-t)<.01,time);
  await page.locator(button).click();assert(Math.abs(Number(await page.locator(input).inputValue())-time)<.01,'Current frame is selectable');
 }
 // Export must reflect the typed selection even if replay has not been clicked.
 await page.locator('#start').fill('1.25');await page.locator('#end').fill('2.5');
 const downloadPromise=page.waitForEvent('download');await page.locator('#export').click();
 const download=await downloadPromise,selection=JSON.parse(await fs.readFile(await download.path(),'utf8'));
 assert.equal(selection.startSeconds,1.25);assert.equal(selection.endSeconds,2.5);assert.equal(selection.userApproved,false);
 // An inverted/out-of-bounds range is clamped into at least one actual frame.
 await page.locator('#start').fill('20');await page.locator('#end').fill('-5');await page.locator('#range').click();
 const range=await page.evaluate(()=>({start:Number(document.querySelector('#start').value),end:Number(document.querySelector('#end').value),duration:window.pokemonVideoReview.metadata.duration}));
 assert(range.start>=0&&range.start<range.end&&range.end<=range.duration+.001);
 await page.locator('#video').evaluate(v=>v.pause());
 await page.screenshot({path:base+'crop-review/desktop-preview.png',fullPage:true});
 for(const viewport of [{width:390,height:844},{width:844,height:390}]){
  await page.setViewportSize(viewport);await page.waitForTimeout(120);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:base+'crop-review/preview-'+viewport.width+'.png',fullPage:true});
 }
 for(const name of ['original','front','back','left','right'])assert.equal((await page.request.get('http://127.0.0.1:3189/pokemon-video/gengar-kling-flash-4s-v1/'+name+'.mp4')).status(),200);
 assert.deepEqual(errors,[]);
 const result={passed:true,scope:'Preview delivery/playback mechanics only, not locomotion or user acceptance',...meta,directions:4,originalPlays:true,markCurrentFrameAsRangeBoundary:true,selectionExportMatchesTypedRange:true,invalidRangeClamped:true,desktopPhoneLandscape:true,allVideoLinks200:true,pageErrors:errors,groundLineAdded:false,newGenerationCalls:0,accepted:false};
 await fs.writeFile(base+'crop-review/preview-qa.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await browser.close();}



