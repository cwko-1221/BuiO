import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const dir=path.resolve(process.argv[2] || 'artifacts/pokemon-rpg-art-overhaul/locomotion-round-23');
await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:960,height:600},recordVideo:{dir,size:{width:960,height:600}}});
const page=await context.newPage(),errors=[],writes=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/pokemon-rpg/save'))writes.push(r.url());});
try {
  await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview?art-preview=legacy',{waitUntil:'networkidle'});
  await page.getByTestId('continue-game-btn').click();
  await page.getByTestId('overworld-hud').waitFor();
  await page.evaluate(()=>{
    const g=window.__POKEMON_RPG__,r=g.renderer;
    g.save.followers=[];g.save.trainer.avatarId='emerald';g.clearFeedback();
    g.save.position={zone:'dawnleaf',x:-5,z:10,facing:'right'};g.syncRendererWithSave(true);
    r._locomotionTrace=[];const draw=r._getTrainerOverworldSprite;
    r._getTrainerOverworldSprite=function(id,facing,moving){
      const f=draw.call(this,id,facing,moving);
      this._locomotionTrace.push({moving,facing,x:g.save.position.x,z:g.save.position.z,
        distance:this.walkDistance,frame:f.sx/f.sw,overhaul:Boolean(f.overhaul)});
      return f;
    };
  });
  const cameraBefore=await page.evaluate(()=>({...window.__POKEMON_RPG__.renderer.camPx}));
  for(const facing of ['up','left','down','right']) {
    await page.evaluate(facing=>{window.__POKEMON_RPG__.save.position.facing=facing;},facing);
    await page.waitForTimeout(70);
  }
  const cameraAfter=await page.evaluate(()=>({...window.__POKEMON_RPG__.renderer.camPx}));
  assert.ok(Math.hypot(cameraAfter.x-cameraBefore.x,cameraAfter.y-cameraBefore.y)<.01,
    'Facing changes without travel cannot pan the camera');
  await page.keyboard.down('d');await page.waitForTimeout(2300);await page.keyboard.up('d');
  await page.waitForTimeout(250);await page.screenshot({path:path.join(dir,'ordinary-walk-stop.png')});
  const stride=await page.evaluate(()=>window.__POKEMON_RPG__.renderer._locomotionTrace);
  const moving=stride.filter(t=>t.moving);
  assert.ok(moving.length>30,'Normal game rendered actual movement');
  assert.equal(moving.every(t=>!t.overhaul),true,'This tests the ordinary four-frame runtime, not a candidate');
  const distance=moving.at(-1).distance-moving[0].distance;
  const transitions=moving.slice(1).filter((t,i)=>t.frame!==moving[i].frame).length;
  assert.ok(Math.abs(transitions-distance*4/1.4)<2,'Ordinary cadence matches ground stride instead of the old doubled multiplier');
  const stopped=stride.filter(t=>!t.moving).slice(-8);
  assert.ok(stopped.length>=4);assert.equal(new Set(stopped.map(t=>t.distance)).size,1,'Stopping freezes travel phase');

  await page.evaluate(()=>{const g=window.__POKEMON_RPG__;
    g.save.position={zone:'dawnleaf',x:3.86,z:-7.5,facing:'right'};g.syncRendererWithSave(true);
  });
  await page.keyboard.down('a');await page.keyboard.down('w');await page.waitForTimeout(800);
  await page.keyboard.up('a');await page.keyboard.up('w');
  const slide=await page.evaluate(()=>({...window.__POKEMON_RPG__.save.position}));
  assert.equal(slide.facing,'up','Sliding north on hospital wall uses back-facing art');
  assert.ok(Math.abs(slide.x-3.86)<.02);assert.ok(slide.z<-8,'Actual movement follows the wall');
  await page.screenshot({path:path.join(dir,'collision-slide-facing.png')});
  await page.keyboard.down('a');await page.waitForTimeout(350);
  const blocked=await page.evaluate(()=>({position:{...window.__POKEMON_RPG__.save.position},
    distance:window.__POKEMON_RPG__.renderer.walkDistance,moving:window.__POKEMON_RPG__.isMoving}));
  await page.waitForTimeout(400);await page.keyboard.up('a');
  const held=await page.evaluate(()=>({position:{...window.__POKEMON_RPG__.save.position},
    distance:window.__POKEMON_RPG__.renderer.walkDistance,moving:window.__POKEMON_RPG__.isMoving}));
  assert.deepEqual(held,blocked,'Holding against a solid wall cannot animate walking in place');
  assert.equal(held.moving,false);
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[],'Short read-only review does not save its in-memory fixture changes');
  await fs.writeFile(path.join(dir,'result.json'),JSON.stringify({status:'mechanics-pass-not-art-approval',distance,transitions,slide,blocked,trace:stride},null,2));
  console.log('Ordinary walking cadence, stop, collision slide direction and blocked-foot freeze passed. Art acceptance remains pending.');
} finally {
  const video=page.video();await context.close();
  if(video)await fs.writeFile(path.join(dir,'video-path.txt'),await video.path());
  await browser.close();
}
