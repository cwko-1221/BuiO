import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
const source='artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video/arcanine-attempt-1/original.mp4';
const w=1284,h=716, size=w*h*3, seedX=1034,seedY=340;
const ff=spawn('ffmpeg',['-v','error','-i',source,'-f','rawvideo','-pix_fmt','rgb24','-']);
let pending=Buffer.alloc(0),frame=0;const records=[];
function inspect(p){
 const corners=[[2,2],[w-3,2],[2,h-3],[w-3,h-3]].map(([x,y])=>{let q=(y*w+x)*3;return[p[q],p[q+1],p[q+2]]});const bg=[0,1,2].map(k=>corners.reduce((a,c)=>a+c[k],0)/4);
 const isGray=i=>{let q=i*3,r=p[q],g=p[q+1],b=p[q+2];return Math.max(r,g,b)-Math.min(r,g,b)<18&&Math.hypot(r-bg[0],g-bg[1],b-bg[2])<32;};
 const s=seedY*w+seedX;if(!isGray(s))return {frame,valid:false,reason:'seed is not background gray'};
 let seen=new Uint8Array(w*h),q=new Uint32Array(w*h),a=0,b=0,x1=w,y1=h,x2=0,y2=0;q[b++]=s;seen[s]=1;
 while(a<b){const i=q[a++],x=i%w,y=Math.floor(i/w);x1=Math.min(x1,x);x2=Math.max(x2,x);y1=Math.min(y1,y);y2=Math.max(y2,y);for(const j of [x>0?i-1:-1,x+1<w?i+1:-1,y>0?i-w:-1,y+1<h?i+w:-1])if(j>=0&&!seen[j]){seen[j]=1;if(isGray(j))q[b++]=j;}}
 return {frame,valid:b>=50&&b<5000&&x1>=970&&x2<=1090&&y1>=270&&y2<=390,pixels:b,bounds:[x1,y1,x2,y2]};
}
for await(const chunk of ff.stdout){pending=Buffer.concat([pending,chunk]);while(pending.length>=size){records.push(inspect(pending.subarray(0,size)));pending=pending.subarray(size);frame++;}}
const code=await new Promise(resolve=>ff.on('close',resolve));if(code!==0)throw Error(`ffmpeg ${code}`);
const summary={frames:records.length,valid:records.filter(r=>r.valid).length,invalid:records.filter(r=>!r.valid),records};await fs.writeFile('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video/browser-qa/arcanine-pocket-video-audit.json',JSON.stringify(summary,null,2));console.log(JSON.stringify({frames:summary.frames,valid:summary.valid,invalid:summary.invalid.slice(0,8)}));
