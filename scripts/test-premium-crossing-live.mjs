import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {chromium} from 'playwright';
import {PREMIUM_BRIDGE,PREMIUM_CROSSING_SPAWN} from '../pokemon-rpg-app/src/data/worldPremiumPrototype.mjs';
const dir=process.argv[2]||'artifacts/pokemon-rpg-art-overhaul/premium-crossing-v1/live';await fs.mkdir(dir,{recursive:true});
const url='http://127.0.0.1:3188/pokemon-rpg/preview?world-trial=premium-crossing-v1&walk-trial=emerald-video-walk-v1';
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:960,height:600},recordVideo:{dir,size:{width:960,height:600}}}),page=await context.newPage();
const errors=[],posts=[],missing=[],concept=[],route=[];
page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)missing.push({url:r.url(),status:r.status()})});
page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/pokemon-rpg/save'))posts.push(r.url());if(r.url().includes('premium-forest-direction'))concept.push(r.url())});
async function position(x,z,facing='down'){await page.evaluate(({x,z,facing})=>{const g=window.__POKEMON_RPG__;g.save.position={zone:'mosswood',x,z,facing};g.clickTarget=null;g.clearFeedback();g.syncRendererWithSave(true);},{x,z,facing});await page.waitForTimeout(220)}
async function clickWalk(target,label){const p=await page.evaluate(({x,z})=>{const r=window.__POKEMON_RPG__.renderer,box=r.canvas.getBoundingClientRect();return{x:box.left+r.viewW*.5+(x*58-r.camPx.x)*r.zoom,y:box.top+r.viewH*.54+(z*48-r.camPx.y)*r.zoom};},target);assert.ok(p.x>0&&p.x<960&&p.y>0&&p.y<600,'Authored bridge approach target visible');await page.mouse.click(p.x,p.y);await page.waitForFunction(({x,z})=>{const p=window.__POKEMON_RPG__.save.position;return Math.hypot(p.x-x,p.z-z)<.28},target,{timeout:7000});route.push({label,...await page.evaluate(()=>({...window.__POKEMON_RPG__.save.position}))});await page.screenshot({path:dir+'/'+label+'.png'});}
try{
 await page.goto(url,{waitUntil:'networkidle'});await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
 const backup=await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup'));
 await page.evaluate(()=>{const g=window.__POKEMON_RPG__;g.save.followers=[];g.syncRendererWithSave(true)});await page.waitForTimeout(500);
 assert.deepEqual(await page.evaluate(()=>window.__POKEMON_RPG__.save.position),PREMIUM_CROSSING_SPAWN);
 await page.screenshot({path:dir+'/960-spawn.png'});
 await clickWalk(PREMIUM_BRIDGE.centerline[0],'960-west-threshold');
 const midpoint={x:(PREMIUM_BRIDGE.centerline[0].x+PREMIUM_BRIDGE.centerline[1].x)/2,z:(PREMIUM_BRIDGE.centerline[0].z+PREMIUM_BRIDGE.centerline[1].z)/2};
 // Use a visible intermediate click; the far endpoint initially lies beneath
 // the existing upper-right quick-action HUD, which legitimately consumes it.
 await clickWalk(midpoint,'960-deck-midpoint');
 await clickWalk(PREMIUM_BRIDGE.centerline[1],'960-crossed-east');
 await clickWalk(PREMIUM_BRIDGE.centerline[0],'960-returned-west');
 await position(1,4.5,'up');await page.screenshot({path:dir+'/960-deck-rail-occlusion.png'});
 await position(-2,0,'right');await page.keyboard.down('d');await page.waitForTimeout(1600);await page.keyboard.up('d');
 const blocked=await page.evaluate(()=>({...window.__POKEMON_RPG__.save.position}));assert.ok(blocked.x<.1&&blocked.x>-.6,'River blocks crossing outside registered deck');await page.screenshot({path:dir+'/960-water-blocked.png'});
 await position(-3.6,8,'left');await page.keyboard.down('a');await page.waitForTimeout(2200);await page.keyboard.up('a');await page.screenshot({path:dir+'/960-chunk-follow.png'});
 await position(-8.7,3.75,'up');await page.screenshot({path:dir+'/960-tree-occlusion.png'});
 await position(-3.7,15.5,'down');await page.screenshot({path:dir+'/960-south-river-continuity.png'});
 await position(-2,6.8,'up');await page.setViewportSize({width:390,height:844});await page.waitForTimeout(200);await page.screenshot({path:dir+'/390-phone.png'});
 assert.equal(await page.evaluate(()=>window.__POKEMON_RPG__.renderer.zoom),.95);
 await page.evaluate(()=>window.__POKEMON_RPG__.persistSave(false));assert.equal(await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup')),backup);
 const hi=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2}),hp=await hi.newPage();hp.on('pageerror',e=>errors.push(e.message));hp.on('response',r=>{if(r.status()>=400)missing.push({url:r.url(),status:r.status()})});hp.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/pokemon-rpg/save'))posts.push(r.url());if(r.url().includes('premium-forest-direction'))concept.push(r.url())});await hp.goto(url,{waitUntil:'networkidle'});await hp.getByTestId('continue-game-btn').click();await hp.getByTestId('overworld-hud').waitFor();const hiBackup=await hp.evaluate(()=>localStorage.getItem('buio_pokerpg_backup'));await hp.waitForTimeout(600);await hp.screenshot({path:dir+'/1440-dpr2.png'});await hp.evaluate(()=>window.__POKEMON_RPG__.persistSave(false));assert.equal(await hp.evaluate(()=>localStorage.getItem('buio_pokerpg_backup')),hiBackup);
 const display=await hp.evaluate(()=>{const r=window.__POKEMON_RPG__.renderer;return{zoom:r.zoom,dpr:r.dpr,canvas:[r.canvas.width,r.canvas.height],cacheBytes:r.terrainChunkBytes}});assert.equal(display.dpr,2);assert.deepEqual(display.canvas,[2880,1800]);await hi.close();
 assert.deepEqual(errors,[]);assert.deepEqual(posts,[]);assert.deepEqual(missing,[]);assert.deepEqual(concept,[]);
 const bundle=await page.evaluate(()=>[...document.scripts].map(s=>s.src).find(s=>/\/assets\/index-[^/]+\.js/.test(s))||null);
 const sourceHashes={};for(const file of ['src/engine/worldPremiumTerrain.mjs','src/data/worldPremiumPrototype.mjs','src/data/worldPremiumArt.mjs'])sourceHashes[file]=crypto.createHash('sha256').update(await fs.readFile('pokemon-rpg-app/'+file)).digest('hex');
 const result={status:'functional-pass-visual-review-pending',visualAcceptance:false,incomplete:['Material joins, bank height and bridge landings require visual inspection of this exact build','Existing tree reuse/material tiling requires visual verdict'],url,bundle,sourceHashes,backupUnchanged:true,route,blocked,display,errors,posts,missing,concept,sourceDerivedBridge:PREMIUM_BRIDGE};await fs.writeFile(dir+'/result.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{const v=page.video();await context.close();if(v)await fs.writeFile(dir+'/video-path.txt',await v.path());await browser.close()}
