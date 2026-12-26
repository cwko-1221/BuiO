import sharp from 'sharp';
import fs from 'node:fs/promises';
const dir='artifacts/pokemon-rpg-art-overhaul/charmander-full-walk-v5';
const output='pokemon-rpg-app/art-sources/overhaul/pokemon-video/charmander-front-back-left-reference-v1.png';
const sprites=[];
for(const [i,flip] of [[0,false],[8,false],[16,true]]) {
  let s=sharp(`${dir}/frame-${String(i).padStart(2,'0')}.png`).resize(600,600);
  if(flip)s=s.flop();
  sprites.push(await s.png().toBuffer());
}
await sharp({create:{width:1920,height:1080,channels:3,background:'#c4ccce'}}).composite(sprites.map((input,i)=>({input,left:20+i*640,top:340}))).png().toFile(output);
console.log(output);
