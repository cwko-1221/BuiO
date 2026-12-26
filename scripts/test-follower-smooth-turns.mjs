import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {isPositionWalkable} from '../pokemon-rpg-app/src/data/world.mjs';
import {MAP_ZONES} from '../pokemon-rpg-app/src/data/world.mjs';
import {applyPremiumCrossingPrototype} from '../pokemon-rpg-app/src/data/worldPremiumPrototype.mjs';
applyPremiumCrossingPrototype(MAP_ZONES,{hostname:'127.0.0.1',pathname:'/pokemon-rpg/preview',search:'?world-trial=premium-crossing-v1'});
const b=await chromium.launch({headless:true}),p=await b.newPage({viewport:{width:960,height:600}}),errors=[],posts=[];
p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/pokemon-rpg/save'))posts.push(r.url())});
try{
await p.goto('http://127.0.0.1:3188/pokemon-rpg/preview?world-trial=premium-crossing-v1&pokemon-trial=growlithe-nano-kling-v3',{waitUntil:'networkidle'});await p.getByTestId('continue-game-btn').click();await p.getByTestId('overworld-hud').waitFor();
await p.evaluate(()=>{const g=window.__POKEMON_RPG__,r=g.renderer;window.__follow=[];const old=r._drawFollowerPokemon;r._drawFollowerPokemon=function(c,m,pos,moving,t,i){if(i===0)window.__follow.push({x:pos.x,z:pos.z,facing:pos.facing,moving});return old.call(this,c,m,pos,moving,t,i)}});
for(const key of ['d','w','a','s']){await p.keyboard.down(key);await p.waitForTimeout(1100);await p.keyboard.up(key);await p.waitForTimeout(240)}
const rows=await p.evaluate(()=>window.__follow);assert.ok(rows.length>80);assert.ok(rows.every(r=>isPositionWalkable(r.x,r.z,'mosswood')),'follower must remain on walkable positions');
const moving=rows.filter(r=>r.moving);const dirs=[...new Set(moving.map(r=>r.facing))];assert.ok(dirs.length>=2,'turns change follower facing');assert.deepEqual(errors,[]);assert.deepEqual(posts,[]);
console.log(JSON.stringify({samples:rows.length,facings:dirs,walkable:true,errors,posts}));
}finally{await b.close()}
