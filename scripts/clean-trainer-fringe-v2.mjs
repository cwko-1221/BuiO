import sharp from 'sharp';import fs from 'node:fs/promises';
const dir='pokemon-rpg-app/public/assets/overhaul/trainers/',out='artifacts/pokemon-rpg-art-overhaul/trainer-fringe-v2';await fs.mkdir(out,{recursive:true});
const jobs=[['emerald',25],['azure',23],['violet',26]];
for(const [name,cols] of jobs){
 const file=`${name}-video-walk-v1-bg-cleaned.webp`,{data,info}=await sharp(dir+file).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const before=Buffer.from(data),changes=[],samples=[];
 for(let row=0;row<3;row++)for(let col=0;col<cols;col++){
  const mask=new Uint8Array(256*256), seen=new Uint8Array(256*256),indices=[];
  const idx=(x,y)=>((row*256+y)*info.width+col*256+x)*4;
  for(let y=120;y<235;y++)for(let x=45;x<211;x++){
   const i=idx(x,y),r=data[i],g=data[i+1],b=data[i+2],a=data[i+3];
   if(a>32&&r>=162&&g>=162&&b>=162&&b-r>=3&&g-r>=-2&&Math.max(r,g,b)-Math.min(r,g,b)<=24&&Math.hypot(r-196,g-202,b-207)<45)mask[y*256+x]=1;
  }
  for(let y=120;y<235;y++)for(let x=45;x<211;x++){
   const p=y*256+x;if(!mask[p]||seen[p])continue;let queue=[p];seen[p]=1;
   for(let i=0;i<queue.length;i++){const q=queue[i],qx=q%256,qy=Math.floor(q/256);for(const n of [qx>45?q-1:-1,qx<210?q+1:-1,qy>120?q-256:-1,qy<234?q+256:-1])if(n>=0&&mask[n]&&!seen[n]){seen[n]=1;queue.push(n)}}
   if(queue.length>=4)indices.push(...queue);
  }
  const erased=new Uint8Array(256*256);for(const p of indices)erased[p]=1;
  // Remove the cool grey antialiasing attached to confirmed backdrop areas;
  // warm skin, cream fabric and dark clothing stay outside this colour range.
  for(let pass=0;pass<4;pass++){
   const next=erased.slice();
   for(let y=120;y<235;y++)for(let x=46;x<210;x++){
    const p=y*256+x;if(erased[p]||!(erased[p-1]||erased[p+1]||erased[p-256]||erased[p+256]||erased[p-257]||erased[p-255]||erased[p+255]||erased[p+257]))continue;
    const i=idx(x,y),r=before[i],g=before[i+1],b=before[i+2],a=before[i+3];
    if(a>0&&r>=115&&g>=115&&b>=115&&Math.max(r,g,b)-Math.min(r,g,b)<=25&&Math.hypot(r-196,g-202,b-207)<125)next[p]=1;
   }
   erased.set(next);
  }
  let removed=0;for(let p=0;p<erased.length;p++)if(erased[p]){const i=idx(p%256,Math.floor(p/256));if(data[i+3]){data[i+3]=0;removed++;}}
  changes.push({row,col,removed});
  const input=await sharp(data,{raw:{width:info.width,height:info.height,channels:4}}).extract({left:col*256,top:row*256,width:256,height:256}).resize(128).png().toBuffer();samples.push({input,left:(col%9)*128,top:(row*Math.ceil(cols/9)+Math.floor(col/9))*128});
 }
 const dest=`${name}-video-walk-v1-fringe-v2.webp`;await sharp(data,{raw:{width:info.width,height:info.height,channels:4}}).webp({lossless:true}).toFile(dir+dest);
 await sharp({create:{width:1152,height:3*Math.ceil(cols/9)*128,channels:4,background:'#21372e'}}).composite(samples).png().toFile(`${out}/${name}-all.png`);
 await fs.writeFile(`${out}/${name}-changes.json`,JSON.stringify(changes,null,2));console.log(JSON.stringify({name,dest,removed:changes.reduce((s,x)=>s+x.removed,0),frames:changes.filter(x=>x.removed).length}));
}
