import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const trialId=process.argv[2] || 'east-v5';
assert.ok(['east-v4','east-v5'].includes(trialId));
const dir=path.resolve(`artifacts/pokemon-rpg-art-overhaul/${trialId}-world-trial-round-23`);
await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[],savePosts=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/pokemon-rpg/save'))savePosts.push(r.url());});
try {
  await page.goto(`http://127.0.0.1:3188/pokemon-rpg/preview?world-trial=${trialId}`,{waitUntil:'networkidle'});
  await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
  assert.deepEqual(await page.evaluate(()=>window.__POKEMON_RPG__.save.position),{zone:'dawnleaf',x:27,z:4,facing:'up'},'Opening the explicit scene preview starts beside the work, without altering saved progress');
  await page.evaluate(()=>{
    const g=window.__POKEMON_RPG__,r=g.renderer;
    g.save.trainer.avatarId='violet';g.save.position={zone:'dawnleaf',x:27,z:4,facing:'up'};
    g.clickTarget=null;g.clearFeedback();g.syncRendererWithSave(true);g.renderUI(true);
    r._trialFloorPaints=0;const paint=r._paintFloorPatch;
    r._paintFloorPatch=function(...args){if(args[1].src.includes('dawnleaf-east-ground'))this._trialFloorPaints++;return paint.apply(this,args);};
    r.terrainChunks.clear();
  });
  await page.waitForTimeout(600);
  await page.screenshot({path:path.join(dir,'desktop-with-current-companion.png')});
  await page.evaluate(()=>{const g=window.__POKEMON_RPG__;g.save.followers=[];g.syncRendererWithSave(true);});
  await page.waitForTimeout(180);await page.screenshot({path:path.join(dir,'desktop-environment-comparison.png')});
  const floorPaints=await page.evaluate(()=>window.__POKEMON_RPG__.renderer._trialFloorPaints);
  assert.ok(floorPaints>0,'New painted ground is consumed by actual terrain chunks');
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(220);
  await page.screenshot({path:path.join(dir,'phone-environment.png')});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.setViewportSize({width:960,height:600});
  await page.evaluate(()=>{const g=window.__POKEMON_RPG__;g.save.position={zone:'dawnleaf',x:23.5,z:6,facing:'up'};g.syncRendererWithSave(true);});
  await page.keyboard.down('w');await page.waitForFunction(()=>window.__POKEMON_RPG__.save.position.zone==='meadow',{timeout:6000});await page.keyboard.up('w');
  await page.waitForTimeout(1200);
  await page.screenshot({path:path.join(dir,'walk-through-gate-arrival.png')});
  await page.evaluate(()=>window.__POKEMON_RPG__.persistSave(false));
  assert.deepEqual(errors,[]);assert.deepEqual(savePosts,[]);
  await fs.writeFile(path.join(dir,'result.json'),JSON.stringify({floorPaints,errors,savePosts,realGateTransition:'dawnleaf→meadow',visualAcceptance:false},null,2));
  console.log('East scene trial renders new ground and genuine-alpha waygate; actual keyboard crossing reaches meadow. Desktop/phone captured. Not a visual approval.');
} finally {await browser.close();}
