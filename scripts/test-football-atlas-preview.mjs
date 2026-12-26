import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const dir=path.resolve('artifacts/football-characters-v1/argentina-10-user-v1');
const browser=await chromium.launch({headless:true,channel:'chrome'});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1200}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(pathToFileURL(path.join(dir,'preview.html')).href);
 await page.waitForFunction(()=>window.qa?.ready);
 await page.waitForFunction(()=>window.qa.states.every(s=>s.seen.size===8),{},{timeout:10000});
 const clips=await page.evaluate(()=>window.qa.states.map(s=>({id:s.clip.id,observed:[...s.seen].sort((a,b)=>a-b)})));
 await page.screenshot({path:path.join(dir,'preview-desktop.png'),fullPage:true});
 for(const direction of ['front','right','back']){
   await page.selectOption('#direction',direction);
   await page.evaluate(()=>window.qa.stageSeen.clear());
   await page.click('#move');
   await page.waitForFunction(()=>window.qa.stageSeen.size>=8);
   await page.click('#move');
   const before=await page.evaluate(()=>window.qa.worldX);
   await page.waitForFunction(()=>window.qa.idleWorldSamples.length>30);
   assert.equal(await page.evaluate(()=>window.qa.worldX),before,'World anchor drift after stopping');
 }
 await page.click('#play');
 const before=await page.evaluate(()=>window.qa.states.map(s=>s.at));
 await page.click('#next');const after=await page.evaluate(()=>window.qa.states.map(s=>s.at));
 assert.deepEqual(after,before.map(n=>(n+1)%8));
 await page.click('#prev');assert.deepEqual(await page.evaluate(()=>window.qa.states.map(s=>s.at)),before);
 await page.selectOption('#background','#243449');await page.screenshot({path:path.join(dir,'preview-dark.png'),fullPage:true});
 await page.setViewportSize({width:390,height:844});
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile horizontal overflow');
 await page.screenshot({path:path.join(dir,'preview-mobile.png'),fullPage:true});
 assert.deepEqual(errors,[]);
 await fs.writeFile(path.join(dir,'browser-report.json'),JSON.stringify({previewOnly:true,appIntegrationTested:false,clips,worldPositionStableAfterStopping:true,stepControls:true,mobileOverflow:false,errors,visualMotionAcceptance:'FAILED: see qa-report.md'},null,2));
 console.log('Preview checks passed: all 32 animated frames observed, stop anchors stable, frame-step controls, mobile layout, no page errors. Artwork is NOT approved.');
}finally{await browser.close();}
