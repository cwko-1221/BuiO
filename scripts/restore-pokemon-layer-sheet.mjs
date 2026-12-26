import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import sharp from 'sharp';

// Lovart returns cropped foregrounds, sometimes in a different order. Restore
// their ORIGINAL pixel positions, without fitting, warping or scaling any frame.
const direction=process.argv[2];
assert(['right','down','up'].includes(direction));
const root='pokemon-rpg-app/art-sources/overhaul/lovart';
const source=`${root}/pikachu-${direction}-walk-v2.${direction==='right'?'jpg':'png'}`;
const original=await sharp(source).removeAlpha().raw().toBuffer({resolveWithObject:true});
const cw=original.info.width/4,ch=original.info.height/2;
assert(Number.isInteger(cw)&&Number.isInteger(ch));
const layers=[];
for(let i=0;i<8;i++) {
  const filename=`${root}/pikachu-${direction}-layer-${i}-v2.png`;
  const {data,info}=await sharp(filename).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const eligible=[];
  for(let y=8;y<info.height-8;y+=15)for(let x=8;x<info.width-8;x+=15) {
    const p=(y*info.width+x)*4;
    if(data[p+3]<254)continue;
    if([[-4,0],[4,0],[0,-4],[0,4]].some(([dx,dy])=>data[((y+dy)*info.width+x+dx)*4+3]<254))continue;
    eligible.push([x,y,data[p],data[p+1],data[p+2]]);
  }
  assert(eligible.length>=64,'Too few opaque matching samples');
  const samples=Array.from({length:64},(_,j)=>eligible[Math.floor(j*eligible.length/64)]);
  layers.push({filename,data,info,samples});
}
const search=(layer,cell)=>{
  const bx=cell%4*cw,by=Math.floor(cell/4)*ch;
  const maxX=cw-layer.info.width,maxY=ch-layer.info.height;
  assert(maxX>=0&&maxY>=0,'Extracted layer was resized larger than source cell');
  let best={sum:Infinity,x:0,y:0};
  const probe=(x,y)=>{
    let sum=0;
    for(const [sx,sy,r,g,b]of layer.samples) {
      const p=((by+y+sy)*original.info.width+bx+x+sx)*3;
      sum+=Math.abs(original.data[p]-r)+Math.abs(original.data[p+1]-g)+Math.abs(original.data[p+2]-b);
      if(sum>=best.sum)return;
    }
    best={sum,x,y};
  };
  for(let y=0;y<=maxY;y+=4)for(let x=0;x<=maxX;x+=4)probe(x,y);
  const coarse={...best};
  for(let y=Math.max(0,coarse.y-4);y<=Math.min(maxY,coarse.y+4);y++)for(let x=Math.max(0,coarse.x-4);x<=Math.min(maxX,coarse.x+4);x++)probe(x,y);
  return {...best,x:bx+best.x,y:by+best.y,mean:best.sum/(layer.samples.length*3)};
};
const costs=layers.map(layer=>Array.from({length:8},(_,cell)=>search(layer,cell)));
const memo=new Map();
function assign(index,mask) {
  if(index===8)return {sum:0,cells:[]};
  const key=`${index}:${mask}`;if(memo.has(key))return memo.get(key);
  let best={sum:Infinity,cells:[]};
  for(let cell=0;cell<8;cell++)if(!(mask&(1<<cell))) {
    const rest=assign(index+1,mask|(1<<cell)),sum=costs[index][cell].mean+rest.sum;
    if(sum<best.sum)best={sum,cells:[cell,...rest.cells]};
  }
  memo.set(key,best);return best;
}
const assignment=assign(0,0),composites=[],placements=[];
for(let i=0;i<8;i++) {
  const layer=layers[i],cell=assignment.cells[i],match=costs[i][cell];
  let error=0,count=0,close=0;
  for(let y=4;y<layer.info.height-4;y+=4)for(let x=4;x<layer.info.width-4;x+=4) {
    const p=(y*layer.info.width+x)*4;if(layer.data[p+3]<254)continue;
    const q=((match.y+y)*original.info.width+match.x+x)*3;
    const delta=Math.abs(original.data[q]-layer.data[p])+Math.abs(original.data[q+1]-layer.data[p+1])+Math.abs(original.data[q+2]-layer.data[p+2]);
    error+=delta;count++;if(delta<=12)close++;
  }
  const mean=error/(count*3),fraction=close/count;
  console.log({direction,layer:i,cell,position:[match.x,match.y],opaqueRgbError:mean,closeFraction:fraction});
  assert(mean<3 && fraction>.95,`Layer ${i} no longer matches original pixels at scale1; do not hide it with per-frame fitting`);
  composites.push({input:layer.filename,left:match.x,top:match.y});
  placements.push({layer:i,cell,x:match.x,y:match.y,width:layer.info.width,height:layer.info.height,scale:1,opaqueRgbError:mean,closeFraction:fraction});
}
const output=`${root}/pikachu-${direction}-walk-alpha-v2.png`;
await sharp({create:{width:original.info.width,height:original.info.height,channels:4,background:'#00000000'}}).composite(composites).png().toFile(output);
await fs.writeFile(`${root}/pikachu-${direction}-alpha-placement-v2.json`,JSON.stringify({source:path.resolve(source),sourceSha256:crypto.createHash('sha256').update(await fs.readFile(source)).digest('hex'),output,method:'restore-original-pixel-positions-no-resize',placements},null,2));
console.log(output);
