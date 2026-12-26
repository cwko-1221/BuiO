import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import sharp from 'sharp';
const source='pokemon-rpg-app/art-sources/overhaul/cel-forest-kit-v1.png',input=await fs.readFile(source);
const meta=await sharp(input).metadata();
if(meta.width!==1536||meta.height!==1024||!meta.hasAlpha)throw new Error('Kit must be a true-alpha1536×1024 six-cell atlas');
const targets=[
  {kind:'cel_oak_a',col:0,row:0,h:315,anchor:[268,475]},
  {kind:'cel_oak_b',col:1,row:0,h:315,anchor:[244,475]},
  {kind:'cel_sign',col:2,row:0,h:110,anchor:[252,474]},
  {kind:'cel_stones',col:0,row:1,h:40,anchor:[255,394]},
  {kind:'short_grass',col:1,row:1,h:22,anchor:[255,390]},
  {kind:'tiny_flower',col:2,row:1,h:20,anchor:[255,391]},
];
const specs={},records=[];
for(const t of targets){
  const cell=await sharp(input).extract({left:t.col*512,top:t.row*512,width:512,height:512}).raw().toBuffer();
  let minX=512,minY=512,maxX=0,maxY=0,clear=0;
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){const a=cell[(y*512+x)*4+3];if(a===0)clear++;if(a>12){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}}
  if(clear<512*512*.2||minX===0||minY===0||maxX===511||maxY===511)throw new Error(`${t.kind}: missing alpha gutter or clipped prop`);
  const crop={left:Math.max(0,minX-16),top:Math.max(0,minY-16),width:Math.min(511,maxX+16)-Math.max(0,minX-16)+1,height:Math.min(511,maxY+16)-Math.max(0,minY-16)+1};
  const name=`cel-forest-${t.kind}-v1.webp`,output=`pokemon-rpg-app/public/assets/overhaul/world/${name}`;
  await sharp(input).extract({left:t.col*512+crop.left,top:t.row*512+crop.top,width:crop.width,height:crop.height}).webp({quality:98,alphaQuality:100}).toFile(output);
  specs[t.kind]={src:`/pokemon-rpg/assets/overhaul/world/${name}`,w:t.h*crop.width/crop.height,h:t.h,anchorX:(t.anchor[0]-crop.left)/crop.width,anchorY:(t.anchor[1]-crop.top)/crop.height};
  records.push({...t,crop,output,sourceCell:{left:t.col*512,top:t.row*512,width:512,height:512},clearFraction:clear/(512*512),visibleHeightAt960:(maxY-minY+1)/crop.height*t.h*.78,sourceToMaxDeviceHeight:crop.height/(t.h*1.08*2),visualAcceptance:false});
}
await fs.writeFile('pokemon-rpg-app/src/data/worldCelArt.mjs',`// Imported from ONE built-in ImageGen cel style-kit. Fixed isotropic framing.\nimport { CEL_FOREST_MATERIAL_URLS } from './worldCelMaterials.mjs';\nexport const CEL_FOREST_PROP_SPECS=${JSON.stringify(specs,null,2)};\nexport const CEL_FOREST_ASSET_URLS=[...Object.values(CEL_FOREST_PROP_SPECS).map(s=>s.src),...CEL_FOREST_MATERIAL_URLS];\n`);
const dir='artifacts/pokemon-rpg-art-overhaul/cel-forest-kit-v1';await fs.mkdir(dir,{recursive:true});
await fs.writeFile(`${dir}/import.json`,JSON.stringify({source,provider:'built-in image_gen',sha256:crypto.createHash('sha256').update(input).digest('hex'),width:meta.width,height:meta.height,records,visualAcceptance:false},null,2));
await sharp(input).flatten({background:'#a1b477'}).png().toFile(`${dir}/alpha-over-ground.png`);
console.log(JSON.stringify(records.map(r=>({kind:r.kind,crop:r.crop,visibleHeightAt960:r.visibleHeightAt960,sourceToMaxDeviceHeight:r.sourceToMaxDeviceHeight}))));
