import fs from 'node:fs/promises';
import sharp from 'sharp';

// Local diagnostic only: all frames in every direction share the same scale.
// Boundaries follow the actual spaces between the three source characters.
const dir='artifacts/pokemon-rpg-art-overhaul/growlithe-nano-kling-v3-trial';
const out='pokemon-rpg-app/public/assets/overhaul/pokemon/growlithe-nano-kling-v3-trial.webp';
const cell=256,count=24,scale=.30,height=716;
const panels=[{name:'down',left:0,width:440,rootX:250,rootY:650},{name:'up',left:440,width:350,rootX:185,rootY:650},{name:'right',left:790,width:494,rootX:250,rootY:650,mirror:true}];
const tiles=[],samples=[],stats=[];
await fs.mkdir(`${dir}/frames`,{recursive:true});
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
 const p=panels[row],file=`${dir}/raw/frame-${String(f+1).padStart(3,'0')}.png`;
 const {data}=await sharp(file).extract({left:p.left,top:0,width:p.width,height}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const bounds=matte(data,p.width,height);
 if(bounds[0]<1||bounds[1]<1||bounds[2]>=p.width-1||bounds[3]>=height-1)throw Error(`${p.name} frame ${f} touches crop: ${bounds}`);
 const w=Math.round(p.width*scale),h=Math.round(height*scale);
 const scaled=await sharp(data,{raw:{width:p.width,height,channels:4}}).resize({width:w,height:h}).png().toBuffer();
 const left=Math.round(128-p.rootX*scale),top=Math.round(232-p.rootY*scale);
 if(left<0||top<0||left+w>cell||top+h>cell)throw Error(`bad placement ${p.name}: ${left},${top}`);
 const image=await sharp({create:{width:cell,height:cell,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite([{input:scaled,left,top}]).png().toBuffer();
 const tile=p.mirror?await sharp(image).flop().png().toBuffer():image;
 await fs.writeFile(`${dir}/frames/${p.name}-${String(f).padStart(2,'0')}.png`,tile);
 tiles.push({input:tile,left:f*cell,top:row*cell});if(f%3===0)samples.push({input:tile,left:(f/3)*cell,top:row*cell});
 stats.push({direction:p.name,frame:f,bounds,scale});
}
await sharp({create:{width:cell*count,height:cell*3,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite(tiles).webp({lossless:true}).toFile(out);
for(const [name,color] of [['light','#eef1e8'],['dark','#263943']])await sharp({create:{width:cell*8,height:cell*3,channels:4,background:color}}).composite(samples).png().toFile(`${dir}/contact-${name}.png`);
await fs.writeFile(`${dir}/geometry.json`,JSON.stringify({source:'growlithe-nano-kling-v3.original.mp4',sourceStartSeconds:1,frameCount:count,fps:24,cell,panels,scale,stats,userAccepted:false,localPreviewOnly:true},null,2));
console.log(out);
