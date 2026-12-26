import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
const dir=path.resolve(process.argv[2]||'artifacts/pokemon-rpg-art-overhaul/ui-journal-v3');
for(const size of ['1440x900','390x844','844x390']) {
 const files=(await fs.readdir(dir)).filter(f=>f.startsWith(`${size}-`)&&f.endsWith('.png'));
 const width=size==='390x844'?195:422;
 const height=Math.round(width*Number(size.split('x')[1])/Number(size.split('x')[0]));
 const cols=size==='390x844'?4:3;
 const cells=[];
 for(let i=0;i<files.length;i++) {
  const x=i%cols*width,y=Math.floor(i/cols)*(height+22);
  cells.push({input:await sharp(path.join(dir,files[i])).resize(width,height).png().toBuffer(),left:x,top:y+22});
  cells.push({input:Buffer.from(`<svg width="${width}" height="22"><rect width="100%" height="100%" fill="#e5ddc9"/><text x="8" y="15" font-family="Arial" font-size="11" fill="#263c4b">${files[i]}</text></svg>`),left:x,top:y});
 }
 await sharp({create:{width:width*cols,height:Math.ceil(files.length/cols)*(height+22),channels:3,background:'#102333'}}).composite(cells).png().toFile(path.join(dir,`contact-${size}.png`));
}
console.log('Contact sheets created. These are QA screenshots, never shipped artwork.');
