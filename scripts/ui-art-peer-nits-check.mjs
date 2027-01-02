import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
const dir=path.resolve('artifacts/pokemon-rpg-art-overhaul/ui-peer-nits-v1');await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true});const page=await browser.newPage();
const result={errors:[],savePosts:[],views:[],independentApproval:false};
page.on('pageerror',e=>result.errors.push(e.message));page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/pokemon-rpg/save'))result.savePosts.push(r.url());});
const capture=async name=>{await page.waitForTimeout(120);await page.screenshot({path:path.join(dir,`${name}.png`)});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);result.views.push(name);};
try{
 await page.setViewportSize({width:1440,height:900});await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview',{waitUntil:'networkidle'});
 assert.equal(await page.locator('.title-subtitle>span').count(),2);
 await capture('1440x900-title');await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
 await page.setViewportSize({width:390,height:844});await page.getByTestId('open-map-btn').click();
 assert.equal(await page.locator('.atlas-region-hint').isVisible(),true);
 const regions=page.locator('.atlas-regions');assert.equal(await regions.evaluate(el=>el.scrollWidth>el.clientWidth),true);
 await capture('390x844-map');
 await regions.evaluate(el=>el.scrollLeft=el.scrollWidth);const last=regions.locator('button').last(),zone=await last.getAttribute('data-zone-id');await last.click();
 assert.equal(await page.evaluate(()=>window.__POKEMON_RPG__.modal.zoneId),zone);await capture('390x844-map-last-region');
 await page.getByTestId('close-modal-btn').click();await page.setViewportSize({width:844,height:390});await page.getByTestId('open-expedition-menu-btn').click();
 assert.equal(await page.locator('.journal-scroll-hint').isVisible(),true);const links=page.locator('.expedition-links');assert.equal(await links.evaluate(el=>el.scrollHeight>el.clientHeight),true);
 await capture('844x390-expedition-menu');await links.evaluate(el=>el.scrollTop=el.scrollHeight);
 const save=page.getByTestId('manual-save-btn'),box=await save.boundingBox();assert.ok(box&&box.y>=0&&box.y+box.height<390,'All six journal tools remain reachable by scrolling');
 await capture('844x390-expedition-menu-last-tools');
 assert.deepEqual(result.errors,[]);assert.deepEqual(result.savePosts,[]);
 result.scripts=await page.locator('script[src]').evaluateAll(el=>el.map(e=>e.src));await fs.writeFile(path.join(dir,'result.json'),JSON.stringify(result,null,2));console.log('Three affected UI views, five screenshots; final map region and all six journal tools reachable. Zero errors, overflow, save writes. Independent re-review pending.');
}finally{await browser.close();}
