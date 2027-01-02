import assert from 'node:assert/strict';
import {paintPremiumWaterMotion} from '../pokemon-rpg-app/src/engine/worldPremiumTerrain.mjs';
import {PREMIUM_CROSSING_MAP as map} from '../pokemon-rpg-app/src/data/worldPremiumPrototype.mjs';

function draw(time,reducedMotion=false,scene=map){
 const paths=[];let p;
 const c={save(){},restore(){},beginPath(){p={}},moveTo(x,y){p.x=x;p.y=y},quadraticCurveTo(){},stroke(){p.style=this.strokeStyle;paths.push(p)}};
 paintPremiumWaterMotion(c,{map:scene,time,reducedMotion});return paths;
}
const a=draw(1),b=draw(2),stillA=draw(1,true),stillB=draw(5,true);
assert.ok(a.length>20,'visible brook has moving reflections');
assert.notDeepEqual(a,b,'reflections move as time advances');
assert.deepEqual(stillA,stillB,'reduced motion freezes all changes');
assert.deepEqual(draw(1,false,{...map,renderProfile:'other'}),[],'other maps unchanged');
const bridge=map.bridges[0],min=Math.min(...bridge.outline.map(p=>p.z))-1.1,max=Math.max(...bridge.outline.map(p=>p.z))+1.1;
for(const p of [...a,...b])assert.ok(p.y/48<=min||p.y/48>=max,'no reflection over bridge or supports');
console.log(`Water motion: ${a.length} restrained paths; changes over time, freezes for reduced motion, excludes bridge, and leaves other maps untouched.`);
