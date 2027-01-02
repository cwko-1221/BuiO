import sharp from 'sharp';
import fs from 'node:fs/promises';
const dir='pokemon-rpg-app/art-sources/overhaul/lovart';
const out='pokemon-rpg-app/art-sources/overhaul/pokemon-video/bulbasaur-front-back-left-reference-v1.webp';
let pieces=[];
for(const [i,d] of ['down','up','right'].entries()){
 let p=sharp(`${dir}/bulbasaur-${d}-walk-alpha-v3.png`).extract({left:688,top:0,width:688,height:768});
 if(d==='right')p=p.flop();
 const input=await p.resize({width:440,height:492,fit:'fill'}).png().toBuffer();
 pieces.push({input,left:[100,740,1380][i],top:d==='right'?478:446});
}
await sharp({create:{width:1920,height:1080,channels:3,background:'#c7cfd1'}}).composite(pieces).webp({quality:96}).toFile(out);
console.log(out)
