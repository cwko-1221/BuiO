// Remove residual light neutral background in the central leg gap. Keep source
// images unchanged and restrict treatment to the lower body, away from shirts.
import sharp from 'sharp';
import fs from 'node:fs/promises';
const dir='pokemon-rpg-app/public/assets/overhaul/trainers/';
const out='artifacts/pokemon-rpg-art-overhaul/trainer-alpha-cleanup';
await fs.mkdir(out,{recursive:true});
const jobs=[['emerald',25,'emerald-video-walk-v1.webp'],['azure',23,'azure-video-walk-v1.webp'],['violet',26,'violet-video-walk-v1.webp'],['blaze-calibration',8,'blaze-full-calibration-v3-diagnostic.webp'],['blaze-guided',8,'blaze-full-guided-v1-diagnostic.webp']];
for(const [name,cols,file] of jobs){
 const {data,info}=await sharp(dir+file).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const before=Buffer.from(data), rows=info.height/256,counts=[];
 for(let row=0;row<Math.min(rows,2);row++)for(let col=0;col<cols;col++){
  let removed=0;const marked=new Uint8Array(256*256);
  for(let y=155;y<230;y++)for(let x=115;x<143;x++){
   const i=(((row*256+y)*info.width)+(col*256+x))*4;
   const [r,g,b,a]=[data[i],data[i+1],data[i+2],data[i+3]];
   // The source backdrop is light, near-neutral grey. The narrow, lower-body
   // region avoids faces and shirts; darker coloured leg and boot pixels stay.
   if(a>0 && Math.min(r,g,b)>=158 && Math.max(r,g,b)-Math.min(r,g,b)<=18){marked[y*256+x]=1;}
  }
  // Include neutral antialiasing touching those confirmed background pixels;
  // retain darker, colourful outlines of trousers, boots and accessories.
  for(let pass=0;pass<3;pass++){
   const next=marked.slice();
   for(let y=155;y<230;y++)for(let x=115;x<143;x++){
    const p=y*256+x;if(marked[p]||!(marked[p-1]||marked[p+1]||marked[p-256]||marked[p+256]))continue;
    const i=(((row*256+y)*info.width)+(col*256+x))*4,[r,g,b,a]=[data[i],data[i+1],data[i+2],data[i+3]];
    if(a>0 && Math.min(r,g,b)>=105 && Math.max(r,g,b)-Math.min(r,g,b)<=34)next[p]=1;
   }
   marked.set(next);
  }
  for(let y=155;y<230;y++)for(let x=115;x<143;x++)if(marked[y*256+x]){
   const i=(((row*256+y)*info.width)+(col*256+x))*4;data[i+3]=0;removed++;
  }
  counts.push({row,col,removed});
 }
 const nameOut=file.replace('.webp','-bg-cleaned.webp');
 await sharp(data,{raw:{width:info.width,height:info.height,channels:4}}).webp({lossless:true}).toFile(dir+nameOut);
 // Four samples per direction, on dark and light backdrops for review.
 for(const bg of ['#1b222b','#e2e6ea']){
  const samples=[];for(let row=0;row<Math.min(rows,2);row++)for(let j=0;j<4;j++){
   const col=Math.floor(j*(cols-1)/3);
   for(let variant=0;variant<2;variant++){
    const png=await sharp(variant?data:before,{raw:{width:info.width,height:info.height,channels:4}})
     .extract({left:col*256,top:row*256,width:256,height:256}).png().toBuffer();
    samples.push({input:png,left:(j*2+variant)*256,top:row*256});
   }
  }
  await sharp({create:{width:2048,height:512,channels:4,background:bg}}).composite(samples).png().toFile(`${out}/${name}-${bg==='#1b222b'?'dark':'light'}.png`);
 }
 await fs.writeFile(`${out}/${name}-counts.json`,JSON.stringify({source:file,output:nameOut,counts},null,2));
 console.log(JSON.stringify({name,output:nameOut,total:counts.reduce((s,c)=>s+c.removed,0),affected:counts.filter(c=>c.removed).length}));
}
