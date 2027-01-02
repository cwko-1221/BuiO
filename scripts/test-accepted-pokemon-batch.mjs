import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:960,height:600}}),errors=[],posts=[];
page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/pokemon-rpg/save'))posts.push(r.url())});
try{
 await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview?world-trial=premium-crossing-v1',{waitUntil:'networkidle'});
 await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
 await page.evaluate(()=>{const r=window.__POKEMON_RPG__.renderer;r._batchTrace=[];const old=r._getFollowerOverworldSprite;r._getFollowerOverworldSprite=function(mon,facing,moving,i){const frame=old.call(this,mon,facing,moving,i);if(frame&&moving)this._batchTrace.push({id:mon.speciesId,facing,sx:frame.sx,sy:frame.sy,flip:frame.flipX,src:frame.img.src});return frame;}});
 for(const id of ['growlithe','riolu','gengar']){
  await page.evaluate(id=>{const g=window.__POKEMON_RPG__;g.pokemonArtTrial=null;g.renderer.artPokemonTrial=null;const mon=structuredClone(g.save.party[0]);mon.speciesId=id;g.save.party=[mon];g.save.followers=[mon.uid];g.syncRendererWithSave(true)},id);
  await page.waitForTimeout(600);
  for(const [dir,key,x,z] of [['down','s',-5,1],['up','w',-5,5],['left','a',-4,6],['right','d',-7,6]]){
   await page.evaluate(({dir,x,z})=>{const g=window.__POKEMON_RPG__;g.save.position={zone:'mosswood',x,z,facing:dir};g.syncRendererWithSave(true)},{dir,x,z});
   await page.keyboard.down(key);await page.waitForTimeout(1650);await page.keyboard.up(key);await page.waitForTimeout(100);
  }
  const trace=await page.evaluate(()=>window.__POKEMON_RPG__.renderer._batchTrace);
  for(const [dir,row]of [['down',0],['up',1],['left',2],['right',2]]){const frames=trace.filter(x=>x.id===id&&x.facing===dir);assert.ok(new Set(frames.map(x=>x.sx)).size>=20,`${id} ${dir} frames`);assert.ok(frames.every(x=>x.sy===row*256&&x.flip===(dir==='left')&&x.src.includes('-accepted.webp')),`${id} ${dir} atlas and mirror`)}
 }
 await page.evaluate(()=>window.__POKEMON_RPG__.persistSave(false));assert.deepEqual(errors,[]);assert.deepEqual(posts,[]);console.log('Three accepted species: four directions, full frame activity and mirrored left; no errors/save writes.');
}finally{await browser.close()}
