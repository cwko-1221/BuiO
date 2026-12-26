import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import sharp from 'sharp';
const source=await sharp('pokemon-rpg-app/art-sources/overhaul/premium-bridge-source-v1.png').ensureAlpha().raw().toBuffer({resolveWithObject:true});
const layers={};for(const id of ['base','back','front','footings'])layers[id]=await sharp(`pokemon-rpg-app/public/assets/overhaul/world/premium-bridge-${id}-v1.webp`).ensureAlpha().raw().toBuffer();
const counts={base:0,back:0,front:0,footings:0};let overlap=0,missing=0,changed=0;
for(let p=0;p<source.data.length;p+=4){if(!source.data[p+3])continue;const owners=Object.entries(layers).filter(([,b])=>b[p+3]);if(!owners.length){missing++;continue}if(owners.length!==1){overlap++;continue}const[id,b]=owners[0];counts[id]++;for(let k=0;k<4;k++)if(b[p+k]!==source.data[p+k]){changed++;break}}
const openings=[[700,600],[900,500],[1150,385]].map(([x,y])=>{const p=(y*source.info.width+x)*4;return{x,y,sourceAlpha:source.data[p+3],baseAlpha:layers.base[p+3],frontAlpha:layers.front[p+3]}});
assert.equal(overlap,0);assert.equal(missing,0);assert.equal(changed,0);for(const p of openings){assert.ok(p.sourceAlpha>0);assert.equal(p.baseAlpha,p.sourceAlpha);assert.equal(p.frontAlpha,0)}
const result={status:'exact-disjoint-source-partitions-pass',overlap,missing,changed,counts,openings,scope:'Exact image reconstruction and three known deck-opening pixels only. Physical masks and native whole-party occlusion require visual QA.'};
await fs.writeFile('artifacts/pokemon-rpg-art-overhaul/premium-crossing-v1/bridge-partition-qa.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
