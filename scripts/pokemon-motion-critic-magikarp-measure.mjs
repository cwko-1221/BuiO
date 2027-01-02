import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const dir='artifacts/pokemon-rpg-art-overhaul/magikarp-full-swim-v1/independent-motion-review';
const atlas='pokemon-rpg-app/public/assets/overhaul/pokemon/magikarp-full-swim-v1-diagnostic.webp';
const {data,info}=await sharp(atlas).ensureAlpha().raw().toBuffer({resolveWithObject:true});
const rows=[];
for(let frame=0;frame<8;frame++){
 let n=0,sx=0,sy=0,x0=256,y0=256,x1=0,y1=0;
 for(let y=0;y<256;y++)for(let x=0;x<=85;x++){
  const i=((512+y)*info.width+frame*256+x)*4,[r,g,b,a]=data.subarray(i,i+4);
  if(a<128||r<120||g<120||b<100||Math.max(r,g,b)-Math.min(r,g,b)>80)continue;
  n++;sx+=x;sy+=y;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
 }
 rows.push({frame,posteriorWhitePixels:n,centroid:[sx/n,sy/n],bounds:[x0,y0,x1,y1]});
}
const factor=78*.86/256*.78;
const deltas=rows.map((r,i)=>{const next=rows[(i+1)%8];return{from:i,to:(i+1)%8,
  sourceDeltaY:next.centroid[1]-r.centroid[1],nativeDeltaY:(next.centroid[1]-r.centroid[1])*factor};});
const capture=JSON.parse(await fs.readFile(path.join(dir,'capture-data.json'),'utf8'));
const cadence=capture.results.map(r=>{
 const frames=capture.captures.filter(f=>f.cadence===r.cadence&&f.facing===r.facing);
 const steady=frames.slice(1,-8).map((f,i)=>(frames[i+9].time-f.time)/1000).sort((a,b)=>a-b);
 return {stride:r.cadence,facing:r.facing,medianCompleteCycleSeconds:steady[Math.floor(steady.length/2)],min:steady[0],max:steady.at(-1)};
});
const imageRows=[];
for(const facing of ['right','left']){
 const frames=capture.captures.filter(f=>f.cadence===1.6&&f.facing===facing);
 for(const sequence of [[7,0,1],[3,4,5]]){
  const images=[];
  for(const [i,phase]of sequence.entries()){
   const index=frames.findIndex(f=>f.frame===phase),file=`stride1.6-${facing}-${String(index).padStart(2,'0')}-f${phase}.png`;
   images.push({input:await fs.readFile(path.join(dir,file)),left:i*160,top:0});
  }
  const name=`${facing}-f${sequence.join('-f')}-native.png`;
  await sharp({create:{width:480,height:120,channels:3,background:'#173943'}}).composite(images).png().toFile(path.join(dir,name));
  imageRows.push(name);
 }
}
await fs.writeFile(path.join(dir,'tail-continuity-measurements.json'),JSON.stringify({
 method:'Opaque pale posterior-fin pixels in side-source cell x0..85; alpha>=128, R/G>=120,B>=100,RGBspread<=80. Visual tail-landmark proxy, not a full anatomy fit.',
 source:atlas,nativeScale:factor,rows,deltas,cadence,nativeComparisons:imageRows,
 warning:'Counts and hashes do not approve motion. Numeric proxy supports the observed native side-tail discontinuity.'
},null,2));
console.log(JSON.stringify({rows,deltas,cadence},null,2));
