import sharp from 'sharp';
import fs from 'node:fs/promises';
const out='pokemon-rpg-app/art-sources/overhaul/pokemon-video';
for (const name of ['growlithe','jigglypuff']) {
 const parts=[];
 for (const [i,d] of ['down','up','left'].entries()) {
  const file=`pokemon-rpg-app/public/assets/sprites/pokemon/${name}_${d}.webp`;
  const img=sharp(file).ensureAlpha(); const {width,height}=await img.metadata();
  const input=await img.resize(width*3,height*3).png().toBuffer();
  parts.push({input,left:Math.round((i+.5)*640-width*1.5),top:900-height*3});
 }
 const file=`${out}/${name}-three-view-local-v1.png`;
 await sharp({create:{width:1920,height:1080,channels:4,background:'#c6ced0'}}).composite(parts).flatten({background:'#c6ced0'}).png().toFile(file);
 console.log(file);
}
