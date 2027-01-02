import sharp from 'sharp';
import fs from 'node:fs/promises';

const root='artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video/browser-qa';
const {data,info}=await sharp(`${root}/arcanine-source-frame.png`).ensureAlpha().raw().toBuffer({resolveWithObject:true});
const {width:w,height:h}=info, seed=[1034,340], idx=seed[1]*w+seed[0], base=Array.from(data.subarray(idx*4,idx*4+3));
const seen=new Uint8Array(w*h), queue=new Uint32Array(w*h); let head=0,tail=0,x1=w,y1=h,x2=0,y2=0;
function add(i){if(seen[i])return;seen[i]=1;const q=i*4,r=data[q],g=data[q+1],b=data[q+2];if(Math.max(r,g,b)-Math.min(r,g,b)>18||Math.hypot(r-base[0],g-base[1],b-base[2])>32)return;queue[tail++]=i;}
add(idx);
while(head<tail){const i=queue[head++],x=i%w,y=Math.floor(i/w);x1=Math.min(x1,x);x2=Math.max(x2,x);y1=Math.min(y1,y);y2=Math.max(y2,y);if(x>0)add(i-1);if(x+1<w)add(i+1);if(y>0)add(i-w);if(y+1<h)add(i+w);}
for(let i=0;i<tail;i++)data[queue[i]*4+3]=0;
await sharp(data,{raw:{width:w,height:h,channels:4}}).png().toFile(`${root}/arcanine-pocket-prototype.png`);
const crop={left:960,top:275,width:150,height:140};
const layer=await sharp(data,{raw:{width:w,height:h,channels:4}}).extract(crop).resize(600,560).png().toBuffer();
await sharp({create:{width:600,height:560,channels:4,background:'#b23ab7'}}).composite([{input:layer}]).png().toFile(`${root}/arcanine-pocket-prototype-solid.png`);
await fs.writeFile(`${root}/arcanine-pocket-prototype.json`,JSON.stringify({seed,base,pixels:tail,bounds:[x1,y1,x2,y2]},null,2));
console.log(JSON.stringify({seed,base,pixels:tail,bounds:[x1,y1,x2,y2]}));
