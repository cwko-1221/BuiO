import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const base='http://127.0.0.1:3189/pokemon-video/venusaur-nano-kling-batch/';
const out='artifacts/pokemon-rpg-art-overhaul/pokemon-video/venusaur-nano-kling-batch/crop-review';
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
  await page.goto(base,{waitUntil:'networkidle'});
  await page.waitForFunction(()=>window.pokemonVideoReview?.video.readyState>=2);
  assert.deepEqual(await page.evaluate(()=>window.pokemonVideoReview.metadata.boundaries),[0,442,850,1284]);
  for(const second of [0,.5,1,1.5,2,2.5,3,3.5]){
    await page.evaluate(t=>{window.pokemonVideoReview.video.currentTime=t},second);
    await page.waitForTimeout(150);
    await page.locator('.views').screenshot({path:`${out}/t${second}.png`});
  }
  await page.locator('#next').click();
  for(const name of ['front','back','left','right','original'])assert.equal((await page.request.get(`${base}${name}.mp4`)).status(),200);
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(100);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,frames:97,visualScreens:8,boundaries:[0,442,850,1284],errors}));
}finally{await browser.close()}

