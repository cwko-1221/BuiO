import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright';
const out='artifacts/pokemon-rpg-art-overhaul/growlithe-nano-kling-v3-trial/live';await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true}),context=await browser.newContext({viewport:{width:960,height:600},recordVideo:{dir:out,size:{width:960,height:600}}}),page=await context.newPage(),errors=[],posts=[];
page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/pokemon-rpg/save'))posts.push(r.url())});
try{
 await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview?pokemon-trial=growlithe-nano-kling-v3',{waitUntil:'networkidle'});await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
 await page.evaluate(()=>{const g=window.__POKEMON_RPG__;g.save.party[0].speciesId='growlithe';g.save.followers=[g.save.party[0].uid];g.syncRendererWithSave(true);const r=g.renderer;r._growlitheTrace=[];const original=r._getFollowerOverworldSprite;r._getFollowerOverworldSprite=function(mon,facing,moving,index){const s=original.call(this,mon,facing,moving,index);if(mon.speciesId==='growlithe'&&s)this._growlitheTrace.push({facing,moving,sx:s.sx,sy:s.sy,flipX:s.flipX,src:s.img.src});return s;};});
 for(const [facing,key,x,z]of [['down','s',0,10],['up','w',0,18],['left','a',6,10],['right','d',-6,10]]){
  await page.evaluate(({facing,x,z})=>{const g=window.__POKEMON_RPG__;g.save.position={zone:'dawnleaf',x,z,facing};g.clickTarget=null;g.clearFeedback();g.syncRendererWithSave(true);},{facing,x,z});
  await page.waitForTimeout(200);await page.keyboard.down(key);await page.waitForTimeout(1500);await page.screenshot({path:`${out}/${facing}.png`});await page.keyboard.up(key);await page.waitForTimeout(200);
 }
 const trace=await page.evaluate(()=>window.__POKEMON_RPG__.renderer._growlitheTrace),summary={};
 for(const [facing,row]of [['down',0],['up',1],['left',2],['right',2]]){const frames=trace.filter(x=>x.facing===facing&&x.moving);assert.ok(frames.length>0,`${facing}: no moving trace`);assert.ok(frames.every(x=>x.sy===row*256&&x.flipX===(facing==='left')&&x.src.endsWith('growlithe-nano-kling-v3-trial.webp')));summary[facing]={samples:frames.length,unique:new Set(frames.map(x=>x.sx)).size};assert.ok(summary[facing].unique>=16,`${facing}: too few atlas frames`);}
 assert.deepEqual(errors,[]);assert.deepEqual(posts,[]);await fs.writeFile(`${out}/result.json`,JSON.stringify({summary,errors,posts},null,2));console.log(JSON.stringify({summary,errors,posts}));
}finally{await context.close();await browser.close()}



