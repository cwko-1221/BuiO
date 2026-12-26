import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import sharp from 'sharp';
const version=process.argv[2] || 'v2';
if(!/^v[2-9]$/.test(version))throw new Error('Expected a version like v2 or v3');
const source=`pokemon-rpg-app/art-sources/overhaul/mosswood-authored-floor-${version}.png`;
const input=await fs.readFile(source),bounds={minX:-45,maxX:45,minZ:-54.375,maxZ:54.375};
const native=await sharp(input).metadata();
const {data,info}=await sharp(input).resize(1254,1254).removeAlpha().blur(2).raw().toBuffer({resolveWithObject:true});
const {width:w,height:h}=info,mask=new Uint8Array(w*h);
for(let i=0;i<w*h;i++) {const r=data[i*3],g=data[i*3+1],b=data[i*3+2];mask[i]=Number(g-r>5&&b-r>-10&&b>38);}
const world=(x,y)=>({x:Number((bounds.minX+x/w*90).toFixed(4)),z:Number((bounds.minZ+y/h*108.75).toFixed(4))});
const simplify=(points,tolerance)=>{
  if(points.length<3)return points;const a=points[0],b=points.at(-1),dx=b[0]-a[0],dy=b[1]-a[1],len=dx*dx+dy*dy||1;
  let max=0,index=0;
  for(let i=1;i<points.length-1;i++){const p=points[i],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/len));const d=Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);if(d>max){max=d;index=i;}}
  return max>tolerance?[...simplify(points.slice(0,index+1),tolerance).slice(0,-1),...simplify(points.slice(index),tolerance)]:[a,b];
};
const outlines=[];
for(const [cx,cy]of [[.24,.326],[.78,.75]]){
  const connected=new Uint8Array(w*h),seed=Math.round(cy*h)*w+Math.round(cx*w),queue=[seed];connected[seed]=1;
  for(let head=0;head<queue.length;head++){const i=queue[head],x=i%w,y=Math.floor(i/w);for(const n of [x?i-1:-1,x<w-1?i+1:-1,y?i-w:-1,y<h-1?i+w:-1])if(n>=0&&mask[n]&&!connected[n]){connected[n]=1;queue.push(n);}}
  if(queue.length<1000)throw new Error('Painted pool seed missed its water');
  // Fill tiny ripples and reflected leaves enclosed by the continuous pool.
  const outside=new Uint8Array(w*h),q=[0];outside[0]=1;
  for(let head=0;head<q.length;head++){const i=q[head],x=i%w,y=Math.floor(i/w);for(const n of [x?i-1:-1,x<w-1?i+1:-1,y?i-w:-1,y<h-1?i+w:-1])if(n>=0&&!connected[n]&&!outside[n]){outside[n]=1;q.push(n);}}
  for(let i=0;i<w*h;i++)if(!outside[i])connected[i]=1;
  const edges=new Map(),key=(x,y)=>`${x},${y}`,edge=(a,b,c,d)=>edges.set(key(a,b),[c,d]);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(connected[y*w+x]){if(!y||!connected[(y-1)*w+x])edge(x,y,x+1,y);if(x===w-1||!connected[y*w+x+1])edge(x+1,y,x+1,y+1);if(y===h-1||!connected[(y+1)*w+x])edge(x+1,y+1,x,y+1);if(!x||!connected[y*w+x-1])edge(x,y+1,x,y);}
  const loops=[];while(edges.size){const start=edges.keys().next().value;let at=start,loop=[];do{loop.push(at.split(',').map(Number));const n=edges.get(at);if(!n)break;edges.delete(at);at=key(...n);}while(at!==start);loops.push(loop);}
  const loop=loops.sort((a,b)=>b.length-a.length)[0],half=Math.floor(loop.length/2);
  const points=[...simplify(loop.slice(0,half+1),3).slice(0,-1),...simplify([...loop.slice(half),loop[0]],3).slice(0,-1)];
  outlines.push(points.map(([x,y])=>world(x,y)));
}
const src=`/pokemon-rpg/assets/overhaul/world/mosswood-authored-floor-${version}.webp`;
await sharp(input).webp({quality:96}).toFile(`pokemon-rpg-app/public/assets/overhaul/world/mosswood-authored-floor-${version}.webp`);
const asset={src,bounds,feather:.025,pools:outlines};
await fs.writeFile('pokemon-rpg-app/src/data/mosswoodPaintedFloor.mjs',`// Actual water silhouettes imported from the built-in ImageGen painting.\nexport const MOSSWOOD_PAINTED_FLOOR = ${JSON.stringify(asset,null,2)};\n`);
const review=`artifacts/pokemon-rpg-art-overhaul/mosswood-authored-floor-${version}`;await fs.mkdir(review,{recursive:true});
const paths=outlines.map(points=>`<polygon points="${points.map(p=>`${(p.x+45)/90*w},${(p.z+54.375)/108.75*h}`).join(' ')}" fill="none" stroke="#ff36d0" stroke-width="3"/>`).join('');
await sharp(input).resize(w,h).composite([{input:Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${paths}</svg>`)}]).png().toFile(`${review}/collision-overlay.png`);
await fs.writeFile(`${review}/geometry.json`,JSON.stringify({source,sha256:crypto.createHash('sha256').update(input).digest('hex'),width:native.width,height:native.height,geometryWorkingSize:[w,h],...asset,visualAcceptance:false},null,2));
console.log(JSON.stringify({width:w,height:h,pools:outlines.map(p=>p.length),asset:src}));

