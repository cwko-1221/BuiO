import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
import {CEL_FOREST_PROP_SPECS} from '../pokemon-rpg-app/src/data/worldCelArt.mjs';

assert.ok(Object.keys(CEL_FOREST_PROP_SPECS).length>=6,'Import the actual coherent prop kit before visual QA');
const dir=path.resolve(process.argv[2]||'artifacts/pokemon-rpg-art-overhaul/cel-forest-playable-v2');
await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:960,height:600},recordVideo:{dir,size:{width:960,height:600}}});
const page=await context.newPage(),errors=[],saves=[],missing=[],conceptRequests=[],route=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
page.on('response',r=>{if(r.status()>=400)missing.push({status:r.status(),url:r.url()});});
page.on('request',r=>{
  if(r.method()==='POST'&&r.url().endsWith('/api/pokemon-rpg/save'))saves.push(r.url());
  if(r.url().includes('cel-forest-concept'))conceptRequests.push(r.url());
});
async function position(x,z,facing='down'){
  await page.evaluate(({x,z,facing})=>{const g=window.__POKEMON_RPG__;g.save.position={zone:'mosswood',x,z,facing};g.clickTarget=null;g.clearFeedback();g.syncRendererWithSave(true);},{x,z,facing});
  await page.waitForTimeout(250);
}
async function move(key,predicate,arg){
  await page.keyboard.down(key);
  try{await page.waitForFunction(predicate,arg,{timeout:8000});}finally{await page.keyboard.up(key);}
  await page.waitForTimeout(100);
  route.push(await page.evaluate(()=>({...window.__POKEMON_RPG__.save.position})));
}
try{
  await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview?world-trial=cel-forest-v1&pokemon-trial=pikachu-v2',{waitUntil:'networkidle'});
  await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
  const backup=await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup'));
  assert.deepEqual(await page.evaluate(()=>window.__POKEMON_RPG__.save.position),{zone:'mosswood',x:-2,z:5.5,facing:'up'});
  await page.evaluate(()=>{const g=window.__POKEMON_RPG__;g.save.trainer.avatarId='emerald';g.syncRendererWithSave(true);});
  await page.waitForTimeout(500);
  await position(-2,11.5,'up');
  await page.screenshot({path:path.join(dir,'960-start-south-trail.png')});
  await move('w',()=>window.__POKEMON_RPG__.save.position.z<=4.05);
  await page.screenshot({path:path.join(dir,'960-fork.png')});
  await move('d',()=>window.__POKEMON_RPG__.save.position.x>=5.8);
  await page.screenshot({path:path.join(dir,'960-east-bank-after-crossing.png')});
  await move('a',()=>window.__POKEMON_RPG__.save.position.x<=-2);
  await page.screenshot({path:path.join(dir,'960-return-west-bank.png')});
  // A real blocked walk north of the bridge must stop at the visible river.
  await position(-2,2,'right');
  await page.keyboard.down('d');await page.waitForTimeout(1600);await page.keyboard.up('d');
  const blocked=await page.evaluate(()=>({...window.__POKEMON_RPG__.save.position}));
  assert.ok(blocked.x<1&&blocked.x>-1,'Water prevents walking across outside the bridge');
  await page.screenshot({path:path.join(dir,'960-water-blocks.png')});
  // These waypoints lead through a second chunk edge and behind an actual tree.
  await position(-2,7,'left');
  await move('a',()=>window.__POKEMON_RPG__.save.position.x<=-9.5);
  await page.screenshot({path:path.join(dir,'960-west-grove-chunk-crossing.png')});
  await position(-8.8,3.5,'up');
  await page.screenshot({path:path.join(dir,'960-behind-tree.png')});
  await position(-2,5.5,'up');
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(250);
  await page.screenshot({path:path.join(dir,'390-phone-clearing.png')});
  await page.evaluate(()=>window.__POKEMON_RPG__.persistSave(false));
  assert.equal(await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup')),backup);
  assert.deepEqual(errors,[]);assert.deepEqual(saves,[]);assert.deepEqual(missing,[]);assert.deepEqual(conceptRequests,[],'Concept is never installed as a map bitmap');
  // Required1440 DPR2 capture: preserve source/device size in evidence metadata.
  const hi=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2});
  const hp=await hi.newPage();hp.on('pageerror',e=>errors.push(e.message));
  await hp.goto('http://127.0.0.1:3188/pokemon-rpg/preview?world-trial=cel-forest-v1&pokemon-trial=pikachu-v2',{waitUntil:'networkidle'});
  await hp.getByTestId('continue-game-btn').click();await hp.getByTestId('overworld-hud').waitFor();
  await hp.evaluate(()=>{const g=window.__POKEMON_RPG__;g.save.trainer.avatarId='emerald';g.syncRendererWithSave(true);});
  await hp.waitForTimeout(600);await hp.screenshot({path:path.join(dir,'1440-dpr2-clearing.png')});
  const display=await hp.evaluate(()=>{const r=window.__POKEMON_RPG__.renderer;return{dpr:r.dpr,zoom:r.zoom,canvas:[r.canvas.width,r.canvas.height],cacheBytes:r.terrainChunkBytes};});
  assert.equal(display.dpr,2);assert.deepEqual(display.canvas,[2880,1800]);assert.deepEqual(errors,[]);
  await hi.close();
  await fs.writeFile(path.join(dir,'result.json'),JSON.stringify({status:'functional-pass-visual-review-pending',route,blocked,display,kit:CEL_FOREST_PROP_SPECS,errors,saves,missing,conceptRequests,visualAcceptance:false},null,2));
  console.log('Actual forest fork/bridge round trip, blocked river, chunk crossings, tree/phone/native1440DPR2 captured. No concept background, missing assets, errors or save writes. Visual acceptance pending.');
}finally{
  const video=page.video();await context.close();if(video)await fs.writeFile(path.join(dir,'video-path.txt'),await video.path());await browser.close();
}
