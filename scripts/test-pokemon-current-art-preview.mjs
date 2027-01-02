import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { CURRENT_TRAINER_DRAFTS, isLocalArtPreview } from '../pokemon-rpg-app/src/data/artTrials.mjs';
import { WALK_ATLASES } from '../pokemon-rpg-app/src/data/walkAtlases.mjs';

const dir=path.resolve('artifacts/pokemon-rpg-art-overhaul/current-trainer-preview-round-22');
await fs.mkdir(dir,{recursive:true});
assert.equal(isLocalArtPreview({hostname:'127.0.0.1',pathname:'/pokemon-rpg/preview',search:''}),true);
assert.equal(isLocalArtPreview({hostname:'example.com',pathname:'/pokemon-rpg/preview',search:''}),false);
assert.equal(isLocalArtPreview({hostname:'127.0.0.1',pathname:'/pokemon-rpg/',search:''}),false);
assert.equal(isLocalArtPreview({hostname:'127.0.0.1',pathname:'/pokemon-rpg/preview',search:'?art-preview=legacy'}),false);
assert.equal(isLocalArtPreview({hostname:'127.0.0.1',pathname:'/pokemon-rpg/preview',search:'?walk-trial=emerald-full-calibration-v2'}),false);
assert.deepEqual(Object.keys(WALK_ATLASES.trainers).sort(),['azure','emerald','violet'],'Only user-confirmed video walks are installed');
assert.equal(CURRENT_TRAINER_DRAFTS.emerald.src,WALK_ATLASES.trainers.emerald.src,'Default preview must show the confirmed replacement');

const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:960,height:600}});
const page=await context.newPage(),errors=[],savePosts=[],legacyRequests=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{
  if(r.method()==='POST'&&r.url().endsWith('/api/pokemon-rpg/save'))savePosts.push(r.url());
  if(/\/sprites\/trainers\//.test(r.url()))legacyRequests.push(r.url());
});
try {
  await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview',{waitUntil:'networkidle'});
  await page.getByTestId('continue-game-btn').click();
  await page.getByTestId('overworld-hud').waitFor();
  await page.locator('[data-art-trial="current"]').waitFor();
  const backupBefore=await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup'));
  await page.evaluate(()=>{
    const g=window.__POKEMON_RPG__,r=g.renderer;
    g.save.followers=[];g.clickTarget=null;g.clearFeedback();g.syncRendererWithSave(true);
    r._currentArtTrace=[];const original=r._getTrainerOverworldSprite;
    r._getTrainerOverworldSprite=function(id,facing,moving){
      const frame=original.call(this,id,facing,moving);
      if(frame)this._currentArtTrace.push({avatar:id,facing,moving,src:frame.img.src,sx:frame.sx,sy:frame.sy,flipX:frame.flipX,overhaul:frame.overhaul});
      return frame;
    };
  });
  const summary=[];
  for(const [avatarId,atlas] of Object.entries(CURRENT_TRAINER_DRAFTS)) {
    for(const [facing,key] of [['down','s'],['up','w'],['left','a'],['right','d']]) {
      await page.evaluate(({avatarId,facing})=>{
        const g=window.__POKEMON_RPG__;
        g.save.trainer.avatarId=avatarId;g.save.position={zone:'dawnleaf',x:0,z:12,facing};
        g.clickTarget=null;g.clearFeedback();g.syncRendererWithSave(true);g.renderUI(true);
      },{avatarId,facing});
      await page.waitForTimeout(220);
      await page.keyboard.down(key);await page.waitForTimeout(1100);await page.keyboard.up(key);
      await page.waitForTimeout(150);
      await page.screenshot({path:path.join(dir,`${avatarId}-${facing}-idle.png`)});
    }
    const frames=await page.evaluate(avatarId=>window.__POKEMON_RPG__.renderer._currentArtTrace.filter(f=>f.avatar===avatarId),avatarId);
    for(const facing of ['down','up','left','right']) {
      const moving=frames.filter(f=>f.facing===facing&&f.moving);
      assert.ok(moving.length>0,`${avatarId} ${facing}: actual keyboard movement rendered`);
      assert.equal(new Set(moving.map(f=>f.sx/256)).size,atlas.frameCount,`${avatarId} ${facing}: every chronological frame used`);
      assert.ok(moving.every(f=>f.overhaul&&f.src.endsWith(atlas.src)),`${avatarId} ${facing}: current atlas, no chibi fallback`);
      if(facing==='left')assert.ok(moving.every(f=>f.flipX&&f.sy===(atlas.directions?atlas.directions.indexOf('right'):3)*256),`${avatarId}: left movement mirrors the right row`);
      const idle=frames.filter(f=>f.facing===facing&&!f.moving);
      assert.ok(idle.some(f=>f.src.endsWith(atlas.idleSrc)),`${avatarId} ${facing}: new standing pose used`);
      if(facing==='left')assert.ok(idle.every(f=>f.flipX&&f.sy===3*256),`${avatarId}: left standing mirrors right standing`);
    }
    summary.push({avatarId,atlas:atlas.id,frames:frames.length});
  }
  await page.evaluate(()=>window.__POKEMON_RPG__.persistSave(false));
  assert.equal(await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup')),backupBefore);
  assert.deepEqual(savePosts,[],'Working art preview never writes server saves');
  assert.deepEqual(legacyRequests,[],'Default art preview does not even preload obsolete trainer sprites');
  assert.deepEqual(errors,[]);
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:path.join(dir,'phone-preview.png')});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await fs.writeFile(path.join(dir,'result.json'),JSON.stringify({summary,errors,savePosts,legacyRequests,visualAcceptance:false},null,2));
  console.log('Default localhost preview uses confirmed Emerald, Azure and Violet video walks and the Blaze draft. Four directions, no legacy requests or save writes. Blaze remains unaccepted.');
} finally {await browser.close();}
