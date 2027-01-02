import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:960,height:600}}),errors=[],posts=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/pokemon-rpg/save'))posts.push(r.url())});
try{
  for(const avatar of ['emerald','azure','violet']){
    await page.goto(`http://127.0.0.1:3188/pokemon-rpg/preview?walk-trial=${avatar}-video-walk-v1`,{waitUntil:'networkidle'});
    await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
    await page.waitForTimeout(350);
    const result=await page.evaluate(avatar=>{
      const r=window.__POKEMON_RPG__.renderer;
      return Object.fromEntries(['down','up','left','right'].map(direction=>{
        const idle=r._getTrainerOverworldSprite(avatar,direction,false),walk=r._getTrainerOverworldSprite(avatar,direction,true);
        return [direction,{idle:idle&&{cal:idle.idleCalibration,flip:idle.flipX,h:idle.drawHeight},walk:walk&&{cal:walk.idleCalibration,flip:walk.flipX,h:walk.drawHeight}}];
      }));
    },avatar);
    for(const [dir,state] of Object.entries(result)){
      assert.ok(state.idle?.cal?.scale>0,`${avatar} ${dir}: idle calibrated`);
      assert.equal(state.walk?.cal,undefined,`${avatar} ${dir}: walking frames retain source geometry`);
      assert.equal(state.idle.h,state.walk.h);assert.equal(state.idle.flip,dir==='left');assert.equal(state.walk.flip,dir==='left');
    }
    assert.deepEqual(result.left.idle.cal,result.right.idle.cal,`${avatar}: mirror retains right-side idle calibration`);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(posts,[]);
  console.log('Emerald, Azure and Violet: idle-to-walk source selection, four directions and mirror verified; no errors or save writes.');
}finally{await browser.close()}
