import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import sharp from 'sharp';
const source='pokemon-rpg-app/art-sources/overhaul/tideglass-harbor-floor-v1.png';
const input=await fs.readFile(source),guide=JSON.parse(await fs.readFile('pokemon-rpg-app/art-sources/overhaul/tideglass-harbor-floor-v1-guide.json','utf8'));
const {data,info}=await sharp(input).removeAlpha().blur(3).raw().toBuffer({resolveWithObject:true});
const w=info.width,h=info.height,count=w*h,mask=new Uint8Array(count);
for(let i=0;i<count;i++){const r=data[i*3],g=data[i*3+1],b=data[i*3+2];mask[i]=Number(g-r>7&&b/Math.max(1,r)>.8&&b>38);}
const morph=(a,dilate)=>{const out=new Uint8Array(count);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let value=dilate?0:1;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const sample=a[Math.max(0,Math.min(h-1,y+dy))*w+Math.max(0,Math.min(w-1,x+dx))];value=dilate?Math.max(value,sample):Math.min(value,sample);}out[y*w+x]=value;}return out;};
const closed=morph(morph(mask,true),false),sea=new Uint8Array(count),seed=Math.floor(h*.92)*w+Math.floor(w*.5),queue=[seed];sea[seed]=1;
const neighbors=i=>{const x=i%w,y=Math.floor(i/w);return[x?i-1:-1,x<w-1?i+1:-1,y?i-w:-1,y<h-1?i+w:-1];};
for(let head=0;head<queue.length;head++)for(const n of neighbors(queue[head]))if(n>=0&&closed[n]&&!sea[n]){sea[n]=1;queue.push(n);}
if(queue.length<count*.2)throw new Error('The sea extraction did not find the main bay');
// Boat hulls are in the blocked sea. The connected shore and pier stay dry.
const land=new Uint8Array(count),q=[];for(let x=0;x<w;x++)if(!sea[x]){land[x]=1;q.push(x);}
for(let head=0;head<q.length;head++)for(const n of neighbors(q[head]))if(n>=0&&!sea[n]&&!land[n]){land[n]=1;q.push(n);}
for(let i=0;i<count;i++)if(!land[i])sea[i]=1;
// The painting shows vertical timber supports below the deck. They do not
// extend its walkable top face: trim that projected underside out of the land.
const deck={left:.425,right:.695,bottom:.718,stemLeft:.529,stemRight:.576,stemBottom:.777};
for(let y=Math.floor(h*deck.bottom);y<Math.ceil(h*.8);y++)for(let x=Math.floor(w*deck.left);x<Math.ceil(w*deck.right);x++){
  const onStem=x>=w*deck.stemLeft&&x<=w*deck.stemRight&&y<=h*deck.stemBottom;
  if(!onStem)sea[y*w+x]=1;
}
const edges=new Map(),key=(x,y)=>`${x},${y}`,edge=(ax,ay,bx,by)=>{const at=key(ax,ay);if(!edges.has(at))edges.set(at,[]);edges.get(at).push([bx,by]);};
for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(sea[y*w+x]){if(!y||!sea[(y-1)*w+x])edge(x,y,x+1,y);if(x===w-1||!sea[y*w+x+1])edge(x+1,y,x+1,y+1);if(y===h-1||!sea[(y+1)*w+x])edge(x+1,y+1,x,y+1);if(!x||!sea[y*w+x-1])edge(x,y+1,x,y);}
const loops=[];while(edges.size){const start=edges.keys().next().value;let at=start,loop=[];do{loop.push(at.split(',').map(Number));const ends=edges.get(at);if(!ends?.length)throw new Error('Open sea contour');const next=ends.pop();if(!ends.length)edges.delete(at);at=key(...next);}while(at!==start);loops.push(loop);}
const simplify=(points,tolerance)=>{if(points.length<3)return points;const a=points[0],b=points.at(-1),dx=b[0]-a[0],dy=b[1]-a[1],len=dx*dx+dy*dy||1;let max=0,index=0;for(let i=1;i<points.length-1;i++){const p=points[i],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/len)),d=Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);if(d>max){max=d;index=i;}}return max>tolerance?[...simplify(points.slice(0,index+1),tolerance).slice(0,-1),...simplify(points.slice(index),tolerance)]:[a,b];};
const loop=loops.sort((a,b)=>b.length-a.length)[0],half=Math.floor(loop.length/2);
const outline=[...simplify(loop.slice(0,half+1),3).slice(0,-1),...simplify([...loop.slice(half),loop[0]],3).slice(0,-1)];
const bounds=guide.bounds,shoreline=outline.map(([x,y])=>({x:Number((bounds.minX+x/w*(bounds.maxX-bounds.minX)).toFixed(4)),z:Number((bounds.minZ+y/h*(bounds.maxZ-bounds.minZ)).toFixed(4))}));
const asset={src:'/pokemon-rpg/assets/overhaul/world/tideglass-harbor-floor-v1.webp',bounds,feather:.015,shoreline,waygateSrc:'/pokemon-rpg/assets/overhaul/world/trail-waygate-v1.webp'};
await sharp(input).webp({quality:96}).toFile('pokemon-rpg-app/public/assets/overhaul/world/tideglass-harbor-floor-v1.webp');
await fs.writeFile('pokemon-rpg-app/src/data/harborPaintedFloor.mjs',`// Actual continuous coastal floor and its physical shore, including dry T pier.\nexport const HARBOR_PAINTED_FLOOR = ${JSON.stringify(asset,null,2)};\n`);
const dir='artifacts/pokemon-rpg-art-overhaul/tideglass-harbor-floor-v1';await fs.mkdir(dir,{recursive:true});
const points=outline.map(([x,y])=>`${x},${y}`).join(' ');
await sharp(input).composite([{input:Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><polygon points="${points}" fill="none" stroke="#ff36d0" stroke-width="3"/></svg>`)}]).png().toFile(`${dir}/collision-overlay.png`);
await fs.writeFile(`${dir}/geometry.json`,JSON.stringify({source,provider:'built-in image_gen',sha256:crypto.createHash('sha256').update(input).digest('hex'),width:w,height:h,seaPixelCount:queue.length,physicalDeckUndersideTrim:deck,...asset,visualAcceptance:false},null,2));
console.log(JSON.stringify({vertices:shoreline.length,seaPixels:queue.length,asset:asset.src}));
