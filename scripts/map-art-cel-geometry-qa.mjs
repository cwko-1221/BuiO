import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium } from 'playwright';
import { MAP_ZONES,isPositionWalkable } from '../pokemon-rpg-app/src/data/world.mjs';
import { applyCelForestPrototype } from '../pokemon-rpg-app/src/data/worldCelPrototype.mjs';
const dir=process.argv[2]||'artifacts/pokemon-rpg-art-overhaul/cel-forest-geometry-v2';await fs.mkdir(dir,{recursive:true});
assert.equal(applyCelForestPrototype(MAP_ZONES,{hostname:'example.com',pathname:'/pokemon-rpg/preview',search:'?world-trial=cel-forest-v1'}),null,'Trial cannot affect remote game');
const trial=applyCelForestPrototype(MAP_ZONES,{hostname:'127.0.0.1',pathname:'/pokemon-rpg/preview',search:'?world-trial=cel-forest-v1'}),map=trial.map;
for(const x of[-1,0,1,2,3,4,5])assert.equal(isPositionWalkable(x,4,'mosswood'),true,`Crossing centre ${x},4 stays open`);
for(const z of[0,1,2,2.8,5.2,6])assert.equal(isPositionWalkable(2,z,'mosswood'),false,`Stream ${2},${z} blocks off-deck walking`);
for(const prop of map.props.filter(p=>p.kind.startsWith('cel_oak')))assert.equal(isPositionWalkable(prop.x,prop.z,'mosswood'),false,`${prop.id}: trunk is solid`);
const step=.25,b=map.bounds,cols=Math.round((b.maxX-b.minX)/step)+1,rows=Math.round((b.maxZ-b.minZ)/step)+1,allowed=new Uint8Array(cols*rows),seen=new Uint8Array(cols*rows);
const index=(x,z)=>Math.round((z-b.minZ)/step)*cols+Math.round((x-b.minX)/step);
for(let row=0;row<rows;row++)for(let col=0;col<cols;col++)allowed[row*cols+col]=Number(isPositionWalkable(b.minX+col*step,b.minZ+row*step,'mosswood'));
const start=index(trial.spawn.x,trial.spawn.z),queue=[start];assert.equal(allowed[start],1);seen[start]=1;
for(let head=0;head<queue.length;head++){const i=queue[head],col=i%cols,row=Math.floor(i/cols);for(const n of[col?i-1:-1,col<cols-1?i+1:-1,row?i-cols:-1,row<rows-1?i+cols:-1])if(n>=0&&allowed[n]&&!seen[n]){seen[n]=1;queue.push(n);}}
for(const p of [...map.districts,{x:9,z:-2},{x:-9,z:-6},{x:6,z:6}])assert.equal(seen[index(p.x,p.z)],1,`${p.nameZh||`${p.x},${p.z}`}: reachable through shared crossing`);
const prototype=(await fs.readFile('pokemon-rpg-app/src/data/worldCelPrototype.mjs','utf8')).replaceAll('export ','');
const terrain=(await fs.readFile('pokemon-rpg-app/src/engine/worldCelTerrain.mjs','utf8')).replace(/^import .+;\r?\n/gm,'').replaceAll('export ','');
const materials=(await fs.readFile('pokemon-rpg-app/src/data/worldCelMaterials.mjs','utf8')).replaceAll('export ','');
const {CEL_FOREST_MATERIAL_URLS}=await import('../pokemon-rpg-app/src/data/worldCelMaterials.mjs');
const imageSources={};for(const src of CEL_FOREST_MATERIAL_URLS)imageSources[src]='data:image/webp;base64,'+(await fs.readFile('pokemon-rpg-app/public'+src.replace('/pokemon-rpg',''))).toString('base64');
const browser=await chromium.launch({headless:true});const seams=[];
try{
const page=await browser.newPage();await page.setContent('<html><body style="margin:0"></body></html>');
await page.addScriptTag({content:`${prototype}\nconst CEL_FOREST_PROP_SPECS={};\n${materials}\n${terrain}\nwindow.celQA={map:CEL_FOREST_PROTOTYPE_MAP,paint:paintCelForestTerrain,images:{}};`});
await page.evaluate(async sources=>{for(const[src,data]of Object.entries(sources)){const img=new Image();img.src=data;await img.decode();window.celQA.images[src]={img,ready:true};}},imageSources);
for(const density of[1,2,Math.ceil(512*2*1.08)/512]){
  const record=await page.evaluate(density=>{
    const backing=Math.ceil(512*density),d=backing/512,whole=document.createElement('canvas');whole.width=backing*3;whole.height=backing*3;const wc=whole.getContext('2d');wc.scale(d,d);wc.translate(512,512);
    for(let cy=-1;cy<=1;cy++)for(let cx=-1;cx<=1;cx++)window.celQA.paint(wc,{map:window.celQA.map,chunkX:cx*512,chunkY:cy*512,getImage:src=>window.celQA.images[src]});
    const stitched=document.createElement('canvas');stitched.width=whole.width;stitched.height=whole.height;const sc=stitched.getContext('2d');
    for(let cy=-1;cy<=1;cy++)for(let cx=-1;cx<=1;cx++){const tile=document.createElement('canvas');tile.width=tile.height=backing;const c=tile.getContext('2d');c.scale(d,d);c.translate(-cx*512,-cy*512);window.celQA.paint(c,{map:window.celQA.map,chunkX:cx*512,chunkY:cy*512,getImage:src=>window.celQA.images[src]});sc.drawImage(tile,(cx+1)*backing,(cy+1)*backing);}
    const a=wc.getImageData(0,0,whole.width,whole.height).data,b=sc.getImageData(0,0,whole.width,whole.height).data;let maxDelta=0,different=0,boundaryMaxDelta=0,maxAt=null;
    for(let i=0;i<a.length;i++){const diff=Math.abs(a[i]-b[i]),px=Math.floor(i/4)%whole.width,py=Math.floor(i/4/whole.width),nearX=Math.min(px%backing,backing-1-px%backing),nearY=Math.min(py%backing,backing-1-py%backing);if(diff>maxDelta){maxDelta=diff;maxAt={x:px,y:py,channel:i%4,a:a[i],b:b[i],nearX,nearY};}if(nearX<=2||nearY<=2)boundaryMaxDelta=Math.max(boundaryMaxDelta,diff);if(diff)different++;}
    return{density:d,backing,maxDelta,boundaryMaxDelta,different,maxAt,data:stitched.toDataURL('image/png')};
  },density);
  await fs.writeFile(`${dir}/stitched-density-${record.density.toFixed(3)}.png`,Buffer.from(record.data.split(',')[1],'base64'));delete record.data;
  // Seam strips, rather than unrelated re-tessellated vector edges, establish
  // shared-border continuity. Preserve the complete global delta measurements.
  console.log(JSON.stringify(record));
  seams.push(record);
}
}finally{await browser.close();}
await fs.writeFile(`${dir}/result.json`,JSON.stringify({trial:trial.id,reachableCells:queue.length,sharedBridgeGeometry:true,treeRootsSolid:true,remoteTrialBlocked:true,seams,visualAcceptance:false},null,2));
assert.ok(seams.every(r=>r.boundaryMaxDelta<=1),'Chunk seam strips must remain within one color level of translated Canvas sampling');
console.log(JSON.stringify({reachableCells:queue.length,seams}));
