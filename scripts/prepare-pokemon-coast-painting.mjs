import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import sharp from 'sharp';

// Extract the actual painted shore, rather than placing a new painting over
// unrelated collision. This is a reproducible ground-material/geometry import.
const source='pokemon-rpg-app/art-sources/overhaul/coast-floor-v1.png';
const input=await fs.readFile(source),guide=JSON.parse(await fs.readFile('pokemon-rpg-app/art-sources/overhaul/coast-floor-guide-v1.json','utf8'));
// Average narrow white foam/caustic filaments before classifying the shore;
// individual wave highlights must not become invisible collision teeth.
const {data,info}=await sharp(input).removeAlpha().blur(8).raw().toBuffer({resolveWithObject:true});
const step=4,cols=Math.ceil(info.width/step),rows=Math.ceil(info.height/step),count=cols*rows;
let mask=new Uint8Array(count);
for(let y=0;y<rows;y++)for(let x=0;x<cols;x++) {
  let r=0,g=0,b=0,n=0;
  for(let py=y*step;py<Math.min(info.height,(y+1)*step);py++)for(let px=x*step;px<Math.min(info.width,(x+1)*step);px++) {
    const at=(py*info.width+px)*3;r+=data[at];g+=data[at+1];b+=data[at+2];n++;
  }
  // Shallow turquoise is mixed with warm sand and can have B<R. Requiring
  // blue to exceed red incorrectly allowed walking far into the shallows.
  mask[y*cols+x]=Number(g/n-r/n>3 && b/Math.max(1,r)>.72 && g/n>100);
}
const morph=(input,dilate)=>{
  const out=new Uint8Array(count);
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++) {
    let value=dilate?0:1;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++) {
      const sample=input[Math.max(0,Math.min(rows-1,y+dy))*cols+Math.max(0,Math.min(cols-1,x+dx))];
      value=dilate?Math.max(value,sample):Math.min(value,sample);
    }
    out[y*cols+x]=value;
  }
  return out;
};
mask=morph(morph(mask,true),false);
// Fill tiny foam/caustic holes enclosed within the sea; retain the connected
// dry land reaching the top/left boundaries.
const outside=new Uint8Array(count),queue=[];
const seed=i=>{if(!mask[i]&&!outside[i]){outside[i]=1;queue.push(i);}};
for(let x=0;x<cols;x++){seed(x);seed((rows-1)*cols+x);}
for(let y=0;y<rows;y++){seed(y*cols);seed(y*cols+cols-1);}
for(let head=0;head<queue.length;head++) {
  const i=queue[head],x=i%cols,y=Math.floor(i/cols);
  for(const next of [x?i-1:-1,x<cols-1?i+1:-1,y?i-cols:-1,y<rows-1?i+cols:-1])if(next>=0)seed(next);
}
for(let i=0;i<count;i++)if(!outside[i])mask[i]=1;
const edges=new Map(),key=(x,y)=>`${x},${y}`;
const edge=(ax,ay,bx,by)=>{
  const at=key(ax,ay);if(!edges.has(at))edges.set(at,[]);edges.get(at).push([bx,by]);
};
for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)if(mask[y*cols+x]) {
  if(!y||!mask[(y-1)*cols+x])edge(x,y,x+1,y);
  if(x===cols-1||!mask[y*cols+x+1])edge(x+1,y,x+1,y+1);
  if(y===rows-1||!mask[(y+1)*cols+x])edge(x+1,y+1,x,y+1);
  if(!x||!mask[y*cols+x-1])edge(x,y+1,x,y);
}
const loops=[];
while(edges.size) {
  const start=edges.keys().next().value;let at=start,loop=[];
  do {
    const [x,y]=at.split(',').map(Number);loop.push([x,y]);
    const ends=edges.get(at);if(!ends?.length)throw new Error('Open water contour');
    const next=ends.pop();if(!ends.length)edges.delete(at);at=key(...next);
  }while(at!==start);
  loops.push(loop);
}
const area=points=>Math.abs(points.reduce((sum,a,i)=>{const b=points[(i+1)%points.length];return sum+a[0]*b[1]-b[0]*a[1];},0));
const outline=loops.sort((a,b)=>area(b)-area(a))[0];
const border=(a,b)=>a[0]===b[0]&&(a[0]===0||a[0]===cols)||a[1]===b[1]&&(a[1]===0||a[1]===rows);
const chains=[];
for(let i=0;i<outline.length;i++)if(!border(outline[i],outline[(i+1)%outline.length])&&border(outline[(i-1+outline.length)%outline.length],outline[i])) {
  const chain=[outline[i]];let j=i;
  while(!border(outline[j],outline[(j+1)%outline.length])) {j=(j+1)%outline.length;chain.push(outline[j]);}
  chains.push(chain);
}
let shore=chains.sort((a,b)=>b.length-a.length)[0];
if(!shore?.length)throw new Error('No painted shoreline');
if(shore[0][0]===0)shore.reverse();
const simplify=(points,tolerance)=>{
  const a=points[0],b=points.at(-1),dx=b[0]-a[0],dy=b[1]-a[1],len=dx*dx+dy*dy;
  let max=0,index=0;
  for(let i=1;i<points.length-1;i++) {
    const p=points[i],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/len));
    const distance=Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);
    if(distance>max){max=distance;index=i;}
  }
  return max>tolerance?[...simplify(points.slice(0,index+1),tolerance).slice(0,-1),...simplify(points.slice(index),tolerance)]:[a,b];
};
shore=simplify(shore,1.15);
const bounds=guide.bounds;
const shoreline=shore.map(([x,y])=>({x:Number((bounds.minX+x/cols*(bounds.maxX-bounds.minX)).toFixed(4)),z:Number((bounds.minZ+y/rows*(bounds.maxZ-bounds.minZ)).toFixed(4))}));
const asset={src:'/pokemon-rpg/assets/overhaul/world/coast-floor-v1.webp',bounds,shoreline};
await sharp(input).webp({quality:94}).toFile('pokemon-rpg-app/public/assets/overhaul/world/coast-floor-v1.webp');
await fs.writeFile('pokemon-rpg-app/src/data/coastPaintedFloor.mjs',`// Generated by scripts/prepare-pokemon-coast-painting.mjs from the actual source.
export const COAST_PAINTED_FLOOR = ${JSON.stringify(asset,null,2)};
`);
const review='artifacts/pokemon-rpg-art-overhaul/coast-painted-floor-v1';await fs.mkdir(review,{recursive:true});
await fs.writeFile(`${review}/geometry.json`,JSON.stringify({source,sha256:crypto.createHash('sha256').update(input).digest('hex'),width:info.width,height:info.height,grid:{cols,rows,step},threshold:'8px color blur; G-R>3, B/R>.72, G>100;3x3 close, enclosed-hole fill',...asset},null,2));
const points=shore.map(([x,y])=>`${x/cols*info.width},${y/rows*info.height}`).join(' ');
await sharp(input).composite([{input:Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${info.width}" height="${info.height}"><polyline points="${points}" fill="none" stroke="#c800ac" stroke-width="3"/></svg>`)}]).png().toFile(`${review}/collision-overlay.png`);
console.log(JSON.stringify({review,shoreVertices:shore.length,start:shoreline[0],end:shoreline.at(-1)}));
