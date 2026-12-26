import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:960,height:800}});const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{for(const id of ['jigglypuff-nano-kling-v3','meowth-nano-kling-v3']){
 await page.goto(`http://127.0.0.1:3189/pokemon-video/${id}/`,{waitUntil:'networkidle'});
 await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2);
 assert.equal(await page.locator('canvas').count(),4);
 await page.screenshot({path:`artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video/${id}/desktop-qa.png`,fullPage:true});
}assert.deepEqual(errors,[]);console.log('Two review pages loaded original videos and four direction canvases; no browser errors.');}finally{await browser.close()}
