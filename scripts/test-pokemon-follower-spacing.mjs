import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const dir=path.resolve('artifacts/pokemon-rpg-art-overhaul/follower-spacing-round-23');
await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:960,height:600}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
  await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview',{waitUntil:'networkidle'});
  await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
  const evidence=[];
  for(const [facing,dx,dz] of [['down',0,1],['up',0,-1],['left',-1,0],['right',1,0]]) {
    const result=await page.evaluate(facing=>{
      const g=window.__POKEMON_RPG__,r=g.renderer,seed=g.save.party[0];
      const party=['charmander','bulbasaur','eevee'].map((speciesId,i)=>({...seed,speciesId,uid:`spacing-${i}`}));
      g.save.party=party;g.save.followers=party.map(m=>m.uid);g.save.trainer.avatarId='emerald';
      g.save.position={zone:'dawnleaf',x:0,z:12,facing};g.clickTarget=null;g.clearFeedback();g.syncRendererWithSave(true);g.renderUI(true);
      return [0,1,2].map(i=>r._sampleTrailAtDistance(2.65+i*1.8,g.save.position));
    },facing);
    for(const [i,point]of result.entries()) {
      const distance=2.65+i*1.8;
      assert.ok(Math.abs(point.x+dx*distance)<.001);
      assert.ok(Math.abs(point.z-(12-dz*distance))<.001);
      assert.equal(point.facing,facing,'Arrival companions face the trainer travel direction');
    }
    await page.waitForTimeout(300);await page.screenshot({path:path.join(dir,`${facing}-three-followers.png`)});
    evidence.push({facing,points:result});
  }
  assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(dir,'result.json'),JSON.stringify({evidence,errors,visualAcceptance:false},null,2));
  console.log('Four arrival directions place three companions behind their trainer, with 2.65-world-unit first spacing. Native screenshots captured. Art remains unfinished.');
} finally {await browser.close();}
