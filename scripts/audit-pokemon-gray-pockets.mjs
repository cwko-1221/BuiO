import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import sharp from 'sharp';

const root=path.resolve('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video');
const out=path.join(root,'browser-qa','gray-pocket-audit'); await fs.mkdir(out,{recursive:true});
const source=await fs.readFile('scripts/publish-pokemon-review-crop-fixes.mjs','utf8');
const slugs=[...source.matchAll(/^\s*\['([^']+)'\s*,/gm)].map(m=>m[1]);
const records=[];
for(const slug of slugs){
 const png=execFileSync('ffmpeg',['-v','error','-i',path.join(root,slug,'original.mp4'),'-frames:v','1','-f','image2pipe','-vcodec','png','-'],{maxBuffer:40*1024*1024});
 const {data,info}=await sharp(png).removeAlpha().raw().toBuffer({resolveWithObject:true});
 const w=info.width,h=info.height,n=w*h,corners=[[2,2],[w-3,2],[2,h-3],[w-3,h-3]].map(([x,y])=>{let q=(y*w+x)*3;return [data[q],data[q+1],data[q+2]]});
 const bg=[0,1,2].map(k=>corners.reduce((a,b)=>a+b[k],0)/corners.length), mask=new Uint8Array(n),seen=new Uint8Array(n),queue=new Uint32Array(n), comps=[];
 for(let i=0;i<n;i++){let q=i*3,r=data[q],g=data[q+1],b=data[q+2];if(Math.max(r,g,b)-Math.min(r,g,b)<18&&Math.hypot(r-bg[0],g-bg[1],b-bg[2])<32)mask[i]=1;}
 for(let start=0;start<n;start++){if(!mask[start]||seen[start])continue;let head=0,tail=0,edge=false,x1=w,y1=h,x2=0,y2=0;queue[tail++]=start;seen[start]=1;
  while(head<tail){let i=queue[head++],x=i%w,y=Math.floor(i/w);x1=Math.min(x1,x);x2=Math.max(x2,x);y1=Math.min(y1,y);y2=Math.max(y2,y);if(x===0||y===0||x===w-1||y===h-1)edge=true;for(const j of [x>0?i-1:-1,x+1<w?i+1:-1,y>0?i-w:-1,y+1<h?i+w:-1])if(j>=0&&mask[j]&&!seen[j]){seen[j]=1;queue[tail++]=j;}}
  if(!edge&&tail>=25){comps.push({pixels:tail,bounds:[x1,y1,x2,y2]});for(let k=0;k<tail;k++){let q=queue[k]*3;data[q]=220;data[q+1]=30;data[q+2]=215;}}
 }
 const image=await sharp(data,{raw:{width:w,height:h,channels:3}}).resize({width:900}).png().toBuffer();
 await fs.writeFile(path.join(out,`${slug}.png`),image);
 records.push({slug,width:w,height:h,bg,components:comps}); console.log(`${slug}: ${comps.length} candidate regions`);
}
await fs.writeFile(path.join(out,'report.json'),JSON.stringify(records,null,2));
