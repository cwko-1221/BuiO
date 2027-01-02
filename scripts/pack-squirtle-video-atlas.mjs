import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

// Fixed crops and transform, applied unchanged to every source frame. The user
// accepted the three-view source; frames 24–47 make a 24 fps one-second cycle.
const qa='artifacts/pokemon-rpg-art-overhaul/squirtle-video-atlas-v1';
const output='pokemon-rpg-app/public/assets/overhaul/pokemon/squirtle-kling-video-walk-v1.webp';
const frameCount=24,cell=256,scale=.55,top=230,height=430,width=426,anchor=[128,230],rootY=600;
const panels=[{left:0,rootX:1280/6,mirror:false},{left:427,rootX:640-427,mirror:false},{left:854,rootX:1280*5/6-854,mirror:true}];
const directions=['down','up','right'],tiles=[],sample=[],metrics=[];
await fs.mkdir(`${qa}/frames`,{recursive:true});
function matte(data,w,h){
 const n=w*h, samples=[];
 for(let y=0;y<h;y+=12)for(const x of [0,w-1])samples.push((y*w+x)*4);
 const bg=[0,1,2].map(c=>samples.map(i=>data[i+c]).sort((a,b)=>a-b)[Math.floor(samples.length/2)]);
 const mask=new Uint8Array(n),queue=new Int32Array(n);let head=0,tail=0;
 const offer=p=>{const i=p*4,r=data[i],g=data[i+1],b=data[i+2];if(!mask[p]&&Math.hypot(r-bg[0],g-bg[1],b-bg[2])<30&&Math.max(r,g,b)-Math.min(r,g,b)<27){mask[p]=1;queue[tail++]=p;}};
 for(let x=0;x<w;x++){offer(x);offer((h-1)*w+x)}for(let y=0;y<h;y++){offer(y*w);offer(y*w+w-1)}
 while(head<tail){const p=queue[head++],x=p%w,y=Math.floor(p/w);if(x)offer(p-1);if(x<w-1)offer(p+1);if(y)offer(p-w);if(y<h-1)offer(p+w);}
 let minX=w,minY=h,maxX=-1,maxY=-1,count=0;for(let p=0;p<n;p++){const i=p*4;if(mask[p]){data[i+3]=0;continue}const x=p%w,y=Math.floor(p/w);minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);count++;}
 return {background:bg,bounds:[minX,minY,maxX,maxY],pixels:count};
}
for(let row=0;row<3;row++)for(let f=0;f<frameCount;f++){
 const p=panels[row],file=`${qa}/raw/frame-${String(f+25).padStart(3,'0')}.png`;
 const {data,info}=await sharp(file).extract({left:p.left,top,width,height}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const m=matte(data,info.width,info.height);
 if(m.bounds[0]===0||m.bounds[1]===0||m.bounds[2]===width-1||m.bounds[3]===height-1)throw Error(`Source crop touched at ${row}/${f}: ${m.bounds}`);
 const scaled=await sharp(data,{raw:{width,height,channels:4}}).resize({width:Math.round(width*scale)}).png().toBuffer();
 const image=await sharp({create:{width:cell,height:cell,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite([{input:scaled,left:Math.round(anchor[0]-p.rootX*scale),top:Math.round(anchor[1]-(rootY-top)*scale)}]).png().toBuffer();
 const normalized=p.mirror?await sharp(image).flop().png().toBuffer():image;
 await fs.writeFile(`${qa}/frames/${directions[row]}-${String(f).padStart(2,'0')}.png`,normalized);
 tiles.push({input:normalized,left:f*cell,top:row*cell});
 if(f%3===0)sample.push({input:normalized,left:(f/3)*cell,top:row*cell});
 metrics.push({direction:directions[row],frame:f,sourceFrame:f+24,...m});
}
await fs.mkdir(path.dirname(output),{recursive:true});
await sharp({create:{width:cell*frameCount,height:cell*3,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite(tiles).webp({lossless:true}).toFile(output);
for(const [name,color] of [['light','#eef1e8'],['dark','#263943']])await sharp({create:{width:cell*8,height:cell*3,channels:4,background:color}}).composite(sample).png().toFile(`${qa}/contact-${name}.png`);
await fs.writeFile(`${qa}/geometry.json`,JSON.stringify({source:'squirtle-three-view-kling-flash-4s-v1.original.mp4',sourceFrames:[24,48],fps:24,frameCount,cell,scale,anchor,rootY,directions,metrics,acceptedSource:true,alphaAndInGameVerification:'pending',additionalGeneration:0},null,2));
console.log(JSON.stringify({output,frames:frameCount,directions,qa}));
