import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import sharp from 'sharp';
const materials={},records=[];
for(const kind of['grass','dirt']){
  const source=`pokemon-rpg-app/art-sources/overhaul/cel-forest-${kind}-material-v2.png`,input=await fs.readFile(source),m=await sharp(input).metadata(),name=`cel-forest-${kind}-material-v2.webp`;
  await sharp(input).webp({quality:97}).toFile(`pokemon-rpg-app/public/assets/overhaul/world/${name}`);
  materials[kind]={src:`/pokemon-rpg/assets/overhaul/world/${name}`,logicalPeriodWidth:512,sourceWidth:m.width,sourceHeight:m.height};
  records.push({kind,source,width:m.width,height:m.height,logicalPeriod:[512,512*m.height/m.width],maxDeviceUpscale:512*2.16/m.width,sha256:crypto.createHash('sha256').update(input).digest('hex')});
}
const bridgeSource='pokemon-rpg-app/art-sources/overhaul/cel-forest-bridge-v2.png',bridgeInput=await fs.readFile(bridgeSource),m=await sharp(bridgeInput).metadata();
if(m.width!==1536||m.height!==1024||!m.hasAlpha)throw new Error('Registered bridge kit must be1536×1024 with genuine alpha');
const bridge={};
for(const[id,col,crop,registration]of[
  ['deck',0,{left:16,top:400,width:480,height:266},{left:16,top:20,width:448,height:190}],
  ['back',1,{left:0,top:505,width:512,height:140},{left:32,right:480,footY:115}],
  ['front',2,{left:0,top:505,width:512,height:140},{left:32,right:480,footY:115}],
]){
  const name=`cel-forest-bridge-${id}-v2.webp`,input=await sharp(bridgeInput).extract({left:col*512+crop.left,top:crop.top,width:crop.width,height:crop.height}).png().toBuffer(),{data,info}=await sharp(input).raw().toBuffer({resolveWithObject:true});
  let transparent=0;for(let i=3;i<data.length;i+=4)if(data[i]===0)transparent++;
  if(transparent<info.width*info.height*.05)throw new Error(`${id}: missing real transparent surround`);
  await sharp(input).webp({quality:98,alphaQuality:100}).toFile(`pokemon-rpg-app/public/assets/overhaul/world/${name}`);
  bridge[id]={src:`/pokemon-rpg/assets/overhaul/world/${name}`,sourceWidth:crop.width,sourceHeight:crop.height,...registration};
  records.push({kind:`bridge-${id}`,source:bridgeSource,crop:{left:col*512+crop.left,top:crop.top,width:crop.width,height:crop.height},registration,transparentFraction:transparent/(info.width*info.height),sha256:crypto.createHash('sha256').update(input).digest('hex')});
}
await fs.writeFile('pokemon-rpg-app/src/data/worldCelMaterials.mjs',`// Bounded built-in ImageGen materials and registered true-alpha bridge layers.\nexport const CEL_FOREST_MATERIALS=${JSON.stringify(materials,null,2)};\nexport const CEL_FOREST_BRIDGE_ART=${JSON.stringify(bridge,null,2)};\nexport const CEL_FOREST_MATERIAL_URLS=[...Object.values(CEL_FOREST_MATERIALS),...Object.values(CEL_FOREST_BRIDGE_ART)].map(s=>s.src);\n`);
const dir='artifacts/pokemon-rpg-art-overhaul/cel-forest-material-v2';await fs.mkdir(dir,{recursive:true});
await fs.writeFile(`${dir}/import.json`,JSON.stringify({provider:'built-in image_gen',records,geometryChanged:false,visualAcceptance:false},null,2));
await sharp(bridgeInput).flatten({background:'#72a6a8'}).png().toFile(`${dir}/bridge-alpha-over-water.png`);
console.log(JSON.stringify({materials,bridge}));
