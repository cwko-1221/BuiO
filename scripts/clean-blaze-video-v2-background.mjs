// Remove source-coloured blue-grey background islands from the fixed-frame
// Blaze video atlas. The source background is [195,199,206]; preserve warm
// white clothes and shoes. Original generated atlas and video are retained.
import sharp from 'sharp';
import fs from 'node:fs/promises';
const dir='pokemon-rpg-app/public/assets/overhaul/trainers/';
const qa='artifacts/pokemon-rpg-art-overhaul/trainer-video-production/blaze/atlas-v2';
const inFile=dir+'blaze-video-walk-v2.webp',outFile=dir+'blaze-video-walk-v2-alpha.webp';
const {data,info}=await sharp(inFile).ensureAlpha().raw().toBuffer({resolveWithObject:true});
const counts=[];
for(let row=0;row<3;row++)for(let f=0;f<24;f++){
 let removed=0;for(let y=0;y<256;y++)for(let x=0;x<256;x++){
  const i=(((row*256+y)*info.width)+(f*256+x))*4;
  const [r,g,b,a]=[data[i],data[i+1],data[i+2],data[i+3]];
  // Grey backdrop is noticeably cooler than Blaze's white cloth and soles.
  if(a>0&&b-r>=4&&b-g>=2&&Math.hypot(r-195,g-199,b-206)<29){data[i+3]=0;removed++;}
 }
 counts.push({row,frame:f,removed});
}
await sharp(data,{raw:{...info,channels:4}}).webp({lossless:true}).toFile(outFile);
for(const [name,bg] of [['dark','#17242a'],['light','#eeeeea']]){
 const ims=[];for(let row=0;row<3;row++)for(let f=0;f<24;f++){
  const image=await sharp(data,{raw:{width:info.width,height:info.height,channels:4}}).extract({left:f*256,top:row*256,width:256,height:256}).png().toBuffer();
  ims.push({input:image,left:(f%8)*256,top:(row*3+Math.floor(f/8))*256});
 }
 await sharp({create:{width:2048,height:2304,channels:4,background:bg}}).composite(ims).png().toFile(`${qa}/every-frame-${name}.png`);
}
await fs.writeFile(`${qa}/alpha-cleanup-counts.json`,JSON.stringify(counts,null,2));
console.log(JSON.stringify({outFile,frames:counts.length,removed:counts.reduce((n,v)=>n+v.removed,0)}));
