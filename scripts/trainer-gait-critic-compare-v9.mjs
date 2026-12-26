import fs from 'node:fs/promises';
import sharp from 'sharp';

const root='artifacts/pokemon-rpg-art-overhaul/';
const out=root+'emerald-full-front-v9/independent-gait-review/';
for(const [versions,phases,name]of [
  [['v8','v9'],[1,2,3],'f2-identity-v8-v9'],
  [['v7','v9'],[5,6,7],'f6-support-v7-v9'],
]) {
  const cells=[];
  for(let row=0;row<versions.length;row++) {
    const version=versions[row],dir=root+`emerald-full-front-${version}/independent-gait-review/`;
    const files=await fs.readdir(dir);
    for(let col=0;col<phases.length;col++) {
      const phase=phases[col],index=phase+1;
      const filename=files.find(n=>n.startsWith(`stone-${String(index).padStart(2,'0')}-f${phase}-`));
      if(!filename)throw Error(`Missing real phase capture ${version} f${phase}`);
      cells.push({input:dir+filename,left:col*192,top:row*182+22});
      cells.push({input:Buffer.from(`<svg width="192" height="22"><rect width="100%" height="100%" fill="#efe6d0"/><text x="4" y="15" font-family="Arial" font-size="12">${version} real f${phase} / native CSS</text></svg>`),left:col*192,top:row*182});
    }
  }
  await sharp({create:{width:576,height:364,channels:3,background:'#173542'}}).composite(cells).png().toFile(out+name+'-native.png');
  await sharp(out+name+'-native.png').resize(1152,728,{kernel:'nearest'}).png().toFile(out+name+'-2x-diagnostic.png');
}
console.log(out);
