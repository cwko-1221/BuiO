import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright';
import {WALK_ATLASES} from '../pokemon-rpg-app/src/data/walkAtlases.mjs';
import {POKEMON_SPECIES} from '../pokemon-rpg-app/src/data/pokemon.mjs';

const dir='artifacts/pokemon-rpg-art-overhaul/all-pokemon-game-qa';await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:960,height:600}}),errors=[],writes=[];
page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/pokemon-rpg/save'))writes.push(r.url())});
try {
 await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview?world-trial=premium-crossing-v1&review-party=all',{waitUntil:'networkidle'});
 await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
 const roster=await page.evaluate(()=>{const g=window.__POKEMON_RPG__;return [...g.save.party,...g.save.box].map(m=>m.speciesId)});
 assert.equal(roster.length,24);assert.equal(new Set(roster).size,24);assert.deepEqual(new Set(roster),new Set(Object.keys(POKEMON_SPECIES)));
 await page.evaluate(()=>{const g=window.__POKEMON_RPG__;window.__allPokemonQa=[...g.save.party,...g.save.box]});
 for(const id of roster){
  const atlas=WALK_ATLASES.pokemon[id];assert.ok(atlas,id);
  await page.evaluate(({id,src})=>{const g=window.__POKEMON_RPG__;const m=window.__allPokemonQa.find(x=>x.speciesId===id);g.save.party=[m];g.save.followers=[m.uid];g.renderer.getImg(src);g.syncRendererWithSave(true)},{id,src:atlas.src});
  await page.waitForFunction(({src})=>{let x=window.__POKEMON_RPG__.renderer.getImg(src);return x?.ready},{src:atlas.src},{timeout:20000});
  const result=await page.evaluate(id=>{const g=window.__POKEMON_RPG__,m=g.save.party[0],r=g.renderer;return ['down','up','left','right'].map(d=>{const s=r._getFollowerOverworldSprite(m,d,true);return {direction:d,sy:s?.sy,flip:s?.flipX,src:s?.img?.src}})},id);
  for(const [i,s] of result.entries()){assert.equal(s.sy,[0,256,512,512][i],`${id} ${s.direction}`);assert.equal(s.flip,i===2);assert.ok(s.src.endsWith(atlas.src));}
  console.log(id,'four directions loaded');
 }
 await page.evaluate(()=>{const g=window.__POKEMON_RPG__;g.save.party=window.__allPokemonQa.slice(0,3);g.save.followers=g.save.party.map(m=>m.uid);g.syncRendererWithSave(true)});
 await page.waitForTimeout(500);await page.screenshot({path:`${dir}/game.png`});
 await page.evaluate(()=>{const g=window.__POKEMON_RPG__;g.save.party=['venusaur','charizard','blastoise'].map(id=>window.__allPokemonQa.find(m=>m.speciesId===id));g.save.followers=g.save.party.map(m=>m.uid);g.save.position={zone:'dawnleaf',x:-6,z:10,facing:'right'};g.syncRendererWithSave(true)});
 await page.keyboard.down('d');await page.waitForTimeout(3600);await page.keyboard.up('d');await page.waitForTimeout(300);await page.screenshot({path:`${dir}/evolved-party.png`});
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);console.log('24 Pokémon installed; four directions loaded; preview did not save.');
} finally {await browser.close()}
