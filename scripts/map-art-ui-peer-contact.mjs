import fs from 'node:fs/promises';
import sharp from 'sharp';
const dir='artifacts/pokemon-rpg-art-overhaul/ui-journal-v6';
const out='artifacts/pokemon-rpg-art-overhaul/ui-journal-v6-peer-review';
await fs.mkdir(out,{recursive:true});
for(const tag of ['1440x900','390x844','844x390']){
  const files=(await fs.readdir(dir)).filter(f=>f.startsWith(tag)&&f.endsWith('.png'));
  const width=tag==='390x844'?390:480,height=tag==='390x844'?844:tag==='844x390'?222:300;
  const tiles=await Promise.all(files.map(async(f,i)=>({
    input:await sharp(`${dir}/${f}`).resize(width,height).extend({top:24,bottom:0,left:0,right:0,background:'#111'})
      .composite([{input:Buffer.from(`<svg width="${width}" height="24"><text x="8" y="17" font-size="14" fill="white">${f}</text></svg>`),top:0,left:0}]).png().toBuffer(),
    left:i%3*width,top:Math.floor(i/3)*(height+24)})));
  await sharp({create:{width:width*3,height:Math.ceil(files.length/3)*(height+24),channels:3,background:'#111'}}).composite(tiles).png().toFile(`${out}/contact-${tag}.png`);
}
console.log(out);
