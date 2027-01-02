import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { TRAINER_VIDEO_WALKS } from '../pokemon-rpg-app/src/data/trainerVideoWalk.mjs';

const trialId=process.argv[2] || 'emerald-right-guided-v4';
const video=Object.values(TRAINER_VIDEO_WALKS).find(v=>v.id===trialId),isVideo=Boolean(video);
assert.ok(isVideo || ['emerald-right-guided-v4','emerald-full-guided-v1','azure-full-guided-v1','violet-right-guided-v4','blaze-right-guided-v4','blaze-full-guided-v1','violet-full-guided-v1','emerald-full-calibration-v2','azure-full-calibration-v2','emerald-full-front-v6','emerald-full-front-v7','emerald-full-front-v8','emerald-full-front-v9','emerald-full-front-v10'].includes(trialId));
const full=trialId.includes('-full-') || isVideo;
const expectedFrames=video?.frameCount || 8;
const dir=path.resolve(`artifacts/pokemon-rpg-art-overhaul/${trialId}/live`);
await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:960,height:600},recordVideo:{dir,size:{width:960,height:600}}});
const page=await context.newPage(),savePosts=[],errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/pokemon-rpg/save'))savePosts.push(r.url());});
try {
  await page.goto(`http://127.0.0.1:3188/pokemon-rpg/preview?walk-trial=${trialId}`,{waitUntil:'networkidle'});
  await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
  await page.evaluate(()=>{
    const g=window.__POKEMON_RPG__,r=g.renderer;
    g.save.followers=[];g.clickTarget=null;g.clearFeedback();g.syncRendererWithSave(true);
    r._trialTrace=[];const original=r._getTrainerOverworldSprite;
    r._getTrainerOverworldSprite=function(id,facing,moving){
      const frame=original.call(this,id,facing,moving);
      if(moving&&frame?.overhaul)this._trialTrace.push({time:performance.now(),direction:facing,
        frame:this.artWalkTrial.sequence?frame.sy/256*4+frame.sx/256:frame.sx/256,
        x:g.save.position.x,z:g.save.position.z,distance:this.walkDistance});
      return frame;
    };
  });
  const directions=full?[['down','s',0,10],['up','w',0,18],['left','a',5,10],['right','d',-5,10]]:[['right','d',-5,10]];
  for(const [facing,key,x,z] of directions) {
    await page.evaluate(({x,z,facing})=>{const g=window.__POKEMON_RPG__;g.save.position={zone:'dawnleaf',x,z,facing};g.syncRendererWithSave(true);}, {x,z,facing});
    await page.waitForTimeout(400);await page.screenshot({path:path.join(dir,`${facing}-before.png`)});
    await page.keyboard.down(key);await page.waitForTimeout(1600);
    await page.screenshot({path:path.join(dir,`${facing}-moving.png`)});
    await page.waitForTimeout(2900);await page.keyboard.up(key);
    await page.waitForTimeout(300);await page.screenshot({path:path.join(dir,`${facing}-after.png`)});
  }
  await page.evaluate(()=>window.__POKEMON_RPG__.persistSave(false));
  const trace=await page.evaluate(()=>window.__POKEMON_RPG__.renderer._trialTrace);
  for(const [direction] of directions) {
    const samples=trace.filter(t=>t.direction===direction);
    assert.equal(new Set(samples.map(t=>t.frame)).size,expectedFrames,`${direction}: native renderer consumes every chronological trial frame`);
    assert.ok(Math.hypot(samples.at(-1).x-samples[0].x,samples.at(-1).z-samples[0].z)>6,`${direction}: keyboard input moves the actual game character`);
  }
  assert.deepEqual(savePosts,[],'Local diagnostic trial cannot write server saves');
  assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(dir,'movement-trace.json'),JSON.stringify({kind:isVideo?'user-confirmed-video-walk-runtime':full?'four-direction-unapproved-trial':'single-direction-unapproved-trial',trace},null,2));
  console.log(`${directions.length} direction(s), ${expectedFrames} real frames each recorded at native game size. No save writes. ${isVideo ? 'User-approved motion source; runtime rendering recorded.' : 'Gait approval remains pending.'}`);
} finally {
  const video=page.video();await context.close();
  if(video)await fs.writeFile(path.join(dir,'video-path.txt'),await video.path());
  await browser.close();
}
