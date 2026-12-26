import fs from 'node:fs/promises';
import sharp from 'sharp';
import crypto from 'node:crypto';
const root='pokemon-rpg-app/art-sources/overhaul/lovart/';
const dir='artifacts/pokemon-rpg-art-overhaul/gyarados-full-swim-v1/source-review/';
await fs.mkdir(dir,{recursive:true});
const files={right:'gyarados-right-walk-v1.jpg',down:'gyarados-down-walk-v1.jpg',up:'gyarados-up-walk-v1.png'},sources=[];
for(const [direction,file]of Object.entries(files)){
 const source=root+file,bytes=await fs.readFile(source),metadata=await sharp(bytes).metadata();
 const tags=Array.from({length:8},(_,f)=>`<rect x="${f%4*344+5}" y="${Math.floor(f/4)*384+5}" width="36" height="25" rx="3" fill="#173943"/><text x="${f%4*344+12}" y="${Math.floor(f/4)*384+24}" font-size="20" font-family="sans-serif" fill="#f7eaa5">f${f}</text>`).join('');
 const overlay=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1376" height="768">${tags}</svg>`);
 await sharp(bytes).resize(1376,768).composite([{input:overlay}]).png().toFile(dir+direction+'-phase-labelled.png');
 for(let f=0;f<8;f++)await sharp(bytes).extract({left:f%4*688,top:Math.floor(f/4)*768,width:688,height:768}).resize(344,384).png().toFile(dir+direction+'-source-f'+f+'.png');
 sources.push({direction,file:source,width:metadata.width,height:metadata.height,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
}
await fs.writeFile(dir+'sources.json',JSON.stringify({scope:'Source direction/anatomy/loop review before alpha spend; RGB QA crops only, not atlas frames',accepted:false,sources},null,2));
console.log('Saved24 labelled RGB source crops and3 phase-labelled source sheets; no alpha generation or atlas');
