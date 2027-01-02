import sharp from 'sharp';import fs from 'node:fs/promises';
const dir='artifacts/pokemon-rpg-art-overhaul/pokemon-video/charizard-nano-kling-batch/frames', files=(await fs.readdir(dir)).filter(f=>f.endsWith('.png')).sort();
const height=716, ranges=[[430,490],[830,920]], tables=ranges.map(([lo,hi])=>new Uint16Array(height*(hi-lo+1)));
for(const n of files){const {data,info}=await sharp(`${dir}/${n}`).removeAlpha().raw().toBuffer({resolveWithObject:true});for(let y=0;y<height;y++)for(let k=0;k<ranges.length;k++){const [lo,hi]=ranges[k],w=hi-lo+1;for(let x=lo;x<=hi;x++){const i=(y*info.width+x)*info.channels,r=data[i],g=data[i+1],b=data[i+2],max=Math.max(r,g,b),min=Math.min(r,g,b);if(max-min>30||max<80||min>210)tables[k][y*w+x-lo]++;}}}
const all=[];
for(let k=0;k<ranges.length;k++){
 const [lo,hi]=ranges[k],w=hi-lo+1,prev=new Int16Array(height*w);let prior=new Float64Array(w),next=new Float64Array(w);
 const center=k===0?462:885;
 for(let x=0;x<w;x++)prior[x]=tables[k][x]*100000+Math.abs(x+lo-center)*.01;
 for(let y=1;y<height;y++){for(let x=0;x<w;x++){let best=Infinity,bx=0;for(let j=Math.max(0,x-5);j<=Math.min(w-1,x+5);j++){const score=prior[j]+Math.abs(j-x)*.2;if(score<best){best=score;bx=j}}next[x]=best+tables[k][y*w+x]*100000+Math.abs(x+lo-center)*.01;prev[y*w+x]=bx;}[prior,next]=[next,prior];}
 let x=prior.indexOf(Math.min(...prior));const path=new Array(height);let crossed=0;for(let y=height-1;y>=0;y--){path[y]=lo+x;crossed+=tables[k][y*w+x];if(y)x=prev[y*w+x];}
 all.push(path);console.log(JSON.stringify({range:ranges[k],crossedPixels:crossed,minX:Math.min(...path),maxX:Math.max(...path)}));
}
await fs.writeFile('artifacts/pokemon-rpg-art-overhaul/pokemon-video/charizard-nano-kling-batch/seams.json',JSON.stringify({frames:files.length,paths:all,method:'static y-dependent seams optimized against all 97 frames; colors/alpha not changed'}));
