import fs from 'node:fs/promises';
import sharp from 'sharp';

// Eevee's accepted source has a smaller side panel. One fixed uniform scale
// per direction compensates for that difference; no frame-by-frame fitting.
const qa='artifacts/pokemon-rpg-art-overhaul/eevee-video-atlas-v1';
const output='pokemon-rpg-app/public/assets/overhaul/pokemon/eevee-kling-video-walk-v1.webp';
const cell=256, count=24, top=230, height=360, width=426;
const panels=[{name:'down',left:0,scale:.65,rootX:182,rootY:555},{name:'up',left:427,scale:.65,rootX:193,rootY:552},{name:'right',left:854,scale:.80,rootX:225,rootY:502,mirror:true}];
const tiles=[],sample=[],stats=[];
await fs.mkdir(`${qa}/frames`,{recursive:true});
function matte(data,w,h){
 const n=w*h,s=[];for(let y=0;y<h;y+=12)for(const x of [0,w-1])s.push((y*w+x)*4);
 const bg=[0,1,2].map(c=>s.map(i=>data[i+c]).sort((a,b)=>a-b)[Math.floor(s.length/2)]);
 const mask=new Uint8Array(n),queue=new Int32Array(n);let head=0,tail=0;
 const offer=p=>{const i=p*4,r=data[i],g=data[i+1],b=data[i+2];if(!mask[p]&&Math.hypot(r-bg[0],g-bg[1],b-bg[2])<30&&Math.max(r,g,b)-Math.min(r,g,b)<27){mask[p]=1;queue[tail++]=p;}};
 for(let x=0;x<w;x++){offer(x);offer((h-1)*w+x)}for(let y=0;y<h;y++){offer(y*w);offer(y*w+w-1)}
 while(head<tail){const p=queue[head++],x=p%w,y=Math.floor(p/w);if(x)offer(p-1);if(x<w-1)offer(p+1);if(y)offer(p-w);if(y<h-1)offer(p+w);}
 let minX=w,minY=h,maxX=-1,maxY=-1;for(let p=0;p<n;p++){const i=p*4;if(mask[p]){data[i+3]=0;continue}const x=p%w,y=Math.floor(p/w);minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y)}
 return [minX,minY,maxX,maxY];
}
for(let row=0;row<panels.length;row++)for(let f=0;f<count;f++){
 const p=panels[row],file=`${qa}/raw/frame-${String(f+1).padStart(3,'0')}.png`;
 const {data,info}=await sharp(file).extract({left:p.left,top,width,height}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const bounds=matte(data,info.width,info.height);if(bounds[0]<1||bounds[1]<1||bounds[2]>=width-1||bounds[3]>=height-1)throw Error(`${p.name} frame ${f} touches crop: ${bounds}`);
 // Use one source rectangle anchored at root for all frames in this direction.
 const half=Math.floor(cell/(2*p.scale)),above=Math.floor(220/p.scale),below=Math.floor(20/p.scale);
 const x=Math.max(0,Math.round(p.rootX-half)),y=Math.max(0,Math.round(p.rootY-top-above));
 const w=Math.min(width-x,half*2),h=Math.min(height-y,above+below);
 const scaled=await sharp(data,{raw:{width,height,channels:4}}).extract({left:x,top:y,width:w,height:h}).resize({width:Math.round(w*p.scale)}).png().toBuffer();
 const left=Math.round(128-(p.rootX-x)*p.scale),destTop=Math.round(232-(p.rootY-top-y)*p.scale);
 if(left<0||destTop<0)throw Error(`bad placement ${p.name}: ${left},${destTop}`);
 const image=await sharp({create:{width:cell,height:cell,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite([{input:scaled,left,top:destTop}]).png().toBuffer();
 const normalized=p.mirror?await sharp(image).flop().png().toBuffer():image;
 await fs.writeFile(`${qa}/frames/${p.name}-${String(f).padStart(2,'0')}.png`,normalized);
 tiles.push({input:normalized,left:f*cell,top:row*cell});if(f%3===0)sample.push({input:normalized,left:(f/3)*cell,top:row*cell});
 stats.push({direction:p.name,frame:f,bounds,scale:p.scale});
}
await sharp({create:{width:cell*count,height:cell*3,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite(tiles).webp({lossless:true}).toFile(output);
for(const [name,color] of [['light','#eef1e8'],['dark','#263943']])await sharp({create:{width:cell*8,height:cell*3,channels:4,background:color}}).composite(sample).png().toFile(`${qa}/contact-${name}.png`);
await fs.writeFile(`${qa}/geometry.json`,JSON.stringify({source:'eevee-three-view-kling-flash-4s-v1.original.mp4',sourceFrames:[24,48],fps:24,frameCount:count,cell,panels,stats,sourceVideoUserAccepted:true,sideScaleCorrectionUserRequested:true,additionalGeneration:0},null,2));
console.log(output);
