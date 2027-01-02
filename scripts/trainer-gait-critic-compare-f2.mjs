import fs from 'node:fs/promises';
import sharp from 'sharp';

const root='artifacts/pokemon-rpg-art-overhaul/';
const out=root+'emerald-full-front-v8/independent-gait-review/';
const cells=[];
for(const [row,version]of [[0,'v7'],[1,'v8']]) {
  const dir=root+`emerald-full-front-${version}/independent-gait-review/`;
  const files=await fs.readdir(dir);
  for(let col=0;col<3;col++) {
    const index=col+2;
    const filename=files.find(n=>n.startsWith(`stone-${String(index).padStart(2,'0')}-`));
    cells.push({input:dir+filename,left:col*192,top:row*182+22});
    cells.push({input:Buffer.from(`<svg width="192" height="22"><rect width="100%" height="100%" fill="#efe6d0"/><text x="4" y="15" font-family="Arial" font-size="12">${version} real f${col+1} / native CSS</text></svg>`),left:col*192,top:row*182});
  }
}
await sharp({create:{width:576,height:364,channels:3,background:'#173542'}}).composite(cells).png().toFile(out+'v7-v8-f1-f2-f3-native-comparison.png');
await sharp(out+'v7-v8-f1-f2-f3-native-comparison.png').resize(1152,728,{kernel:'nearest'}).png().toFile(out+'v7-v8-f1-f2-f3-2x-diagnostic.png');
console.log(out+'v7-v8-f1-f2-f3-native-comparison.png');
