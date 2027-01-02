import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

// QA composition only. Runtime frames retain the packer's one shared scale.
// The master alone is fit to a stated body height for ratio comparison; every
// candidate is displayed as its untouched 256px packed cell, exposing drift.
const dir='artifacts/pokemon-rpg-art-overhaul';
const labels=['Master: 204px body / comparison only','Idle front / unchanged cell','Walk down / unchanged cell',
  'Walk up / unchanged cell','Walk left / unchanged cell','Walk right / unchanged cell'];
const layers=[];
const width=1536,height=1152;
let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#173943"/>`;
for(let col=0;col<labels.length;col++)svg+=`<text x="${col*256+12}" y="24" fill="#f4e8c9" font-family="sans-serif" font-size="12">${labels[col]}</text>`;
for(const [row,id] of ['emerald','azure','violet','blaze'].entries()) {
  const top=48+row*272;
  svg+=`<text x="12" y="${top+14}" fill="#efd49b" font-family="sans-serif" font-size="14">${id} / diagnostic, not approved</text>`;
  const file=`pokemon-rpg-app/art-sources/overhaul/${id}-user-master.png`;
  const {data,info}=await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  let left=info.width,right=0,minY=info.height,maxY=0;
  for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++)if(data[(y*info.width+x)*4+3]>24){left=Math.min(left,x);right=Math.max(right,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
  const master=await sharp(file).extract({left,top:minY,width:right-left+1,height:maxY-minY+1}).resize({height:204}).png().toBuffer();
  const masterInfo=await sharp(master).metadata();layers.push({input:master,left:Math.round(128-masterInfo.width/2),top:top+32});
  const cells=[`${dir}/${id}-idle-turnaround-v1/frame-00.png`];
  for(const frame of [0,8,16,24])cells.push(`${dir}/${id}-full-guided-v1/frame-${String(frame).padStart(2,'0')}.png`);
  if(['violet','blaze'].includes(id))cells[4]=`${dir}/${id}-right-guided-v4/frame-00.png`;
  for(const [index,filename] of cells.entries()) {
    try {layers.push({input:await fs.readFile(filename),left:(index+1)*256,top});}
    catch {svg+=`<text x="${(index+1)*256+60}" y="${top+144}" fill="#b4c1bd" font-family="sans-serif" font-size="14">Not completed</text>`;}
  }
}
svg+='</svg>';
const output=path.join(dir,`trainer-gait-proportion-review-${process.argv[2] || 'v4'}.png`);
await sharp(Buffer.from(svg)).composite(layers).png().toFile(output);
console.log(output+' — QA only, candidate cells are not resized');
