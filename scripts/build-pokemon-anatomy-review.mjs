import sharp from 'sharp';
const id=process.argv[2] || 'emerald';
if(!['emerald','azure','violet','blaze'].includes(id))throw new Error('Unknown trainer');
const root='artifacts/pokemon-rpg-art-overhaul';
const files=[`${root}/${id}-idle-turnaround-v1/frame-00.png`,
  ...[0,8,16,24].map(i=>`${root}/${id}-full-guided-v1/frame-${String(i).padStart(2,'0')}.png`)];
const layers=await Promise.all(files.map(async(file,i)=>({input:await sharp(file)
  .flatten({background:'#173943'}).resize(512,512).png().toBuffer(),left:i*512,top:0})));
let svg='<svg xmlns="http://www.w3.org/2000/svg" width="2560" height="512">';
for(let y=16;y<256;y+=16)for(let i=0;i<5;i++)svg+=`<path d="M${i*512} ${y*2}h512" stroke="white" stroke-opacity=".15"/><text x="${i*512+2}" y="${y*2-2}" fill="#e4ca8b" font-family="sans-serif" font-size="12">${y}</text>`;
svg+='</svg>';
const output=`${root}/${id}-anatomy-grid-v1.png`;
await sharp({create:{width:2560,height:512,channels:4,background:'#173943'}})
  .composite([...layers,{input:Buffer.from(svg),left:0,top:0}]).png().toFile(output);
console.log(`${output}: idle / down / up / left / right, grid labels are packed-cell y, uniform 2x display only`);
