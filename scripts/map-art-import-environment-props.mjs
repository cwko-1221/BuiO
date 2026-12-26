import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import sharp from 'sharp';
const records=[];
for(const name of ['mosswood-bracken-v1','trail-waygate-v1']){
  const source=`pokemon-rpg-app/art-sources/overhaul/${name}.png`,input=await fs.readFile(source);
  const {data,info}=await sharp(input).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  let opaque=0,clear=0,minX=info.width,minY=info.height,maxX=0,maxY=0;
  for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++){const a=data[(y*info.width+x)*4+3];if(a===0)clear++;if(a>220)opaque++;if(a>20){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}}
  if(clear<info.width*info.height*.15)throw new Error(`${name}: genuine transparent surround is required`);
  if(minX===0||minY===0||maxX===info.width-1||maxY===info.height-1)throw new Error(`${name}: silhouette touches frame edge`);
  const output=`pokemon-rpg-app/public/assets/overhaul/world/${name}.webp`;
  await sharp(input).webp({quality:96,alphaQuality:100}).toFile(output);
  records.push({name,provider:'built-in image_gen',source,output,width:info.width,height:info.height,clearFraction:clear/(info.width*info.height),opaqueFraction:opaque/(info.width*info.height),alphaBounds:{minX,minY,maxX,maxY},sha256:crypto.createHash('sha256').update(input).digest('hex'),visualAcceptance:false});
}
await fs.writeFile('artifacts/pokemon-rpg-art-overhaul/environment-props-round26.json',JSON.stringify(records,null,2));
console.log(JSON.stringify(records));
