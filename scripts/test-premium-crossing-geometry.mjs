import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {MAP_ZONES,isPositionWalkable} from '../pokemon-rpg-app/src/data/world.mjs';
import {applyPremiumCrossingPrototype,PREMIUM_BRIDGE,PREMIUM_CROSSING_SPAWN} from '../pokemon-rpg-app/src/data/worldPremiumPrototype.mjs';
const mapBefore=MAP_ZONES.mosswood;
assert.equal(applyPremiumCrossingPrototype(MAP_ZONES,{hostname:'example.com',pathname:'/pokemon-rpg/preview',search:'?world-trial=premium-crossing-v1'}),null);
assert.equal(MAP_ZONES.mosswood,mapBefore);
applyPremiumCrossingPrototype(MAP_ZONES,{hostname:'127.0.0.1',pathname:'/pokemon-rpg/preview',search:'?world-trial=premium-crossing-v1'});
assert.ok(isPositionWalkable(PREMIUM_CROSSING_SPAWN.x,PREMIUM_CROSSING_SPAWN.z,'mosswood'));
const [a,b]=PREMIUM_BRIDGE.centerline,samples=[];
for(let i=0;i<=100;i++){const t=i/100,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;const walkable=isPositionWalkable(x,z,'mosswood');samples.push({x,z,walkable});assert.ok(walkable,`Bridge centreline blocked at ${t}`)}
for(const p of [{x:1,z:0},{x:2,z:-5},{x:2,z:9}])assert.equal(isPositionWalkable(p.x,p.z,'mosswood'),false,'Stream outside deck must remain blocked');
for(const edge of [PREMIUM_BRIDGE.farEdge,PREMIUM_BRIDGE.nearEdge]){const x=(edge[0].x+edge[1].x)/2,z=(edge[0].z+edge[1].z)/2;assert.equal(isPositionWalkable(x,z,'mosswood'),false,'Image-derived rail is solid')}
const result={functionalGeometry:true,visualAcceptance:false,scope:'Node collision proof only; actual centred-player route, camera, material density and native occlusion remain required.',sourceDerivedDeck:PREMIUM_BRIDGE,samples};
await fs.writeFile('artifacts/pokemon-rpg-art-overhaul/premium-crossing-v1/geometry-qa.json',JSON.stringify(result,null,2));console.log('101 centreline samples walkable; water outside deck and both actual rail edges blocked. Non-local maps unchanged. Native art review remains pending.');
