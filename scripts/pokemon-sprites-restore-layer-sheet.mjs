import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import sharp from 'sharp';

// Lovart returns cropped foregrounds, sometimes in a different order. Restore
// their ORIGINAL pixel positions, without fitting, warping or scaling any frame.
const spec=JSON.parse(await fs.readFile(process.argv[2],'utf8'));
const {direction,source,output}=spec;
assert(['right','down','up'].includes(direction));
const columns=spec.columns??4,rows=spec.rows??2,frameCount=columns*rows;
assert(spec.layers.length>=frameCount,'At least one foreground is required per frame');
const original=await sharp(source).removeAlpha().raw().toBuffer({resolveWithObject:true});
const cw=original.info.width/columns,ch=original.info.height/rows;
assert(Number.isInteger(cw)&&Number.isInteger(ch));
const layers=[];
for(let i=0;i<spec.layers.length;i++) {
  const filename=spec.layers[i];
  const {data,info}=await sharp(filename).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const eligible=[];
  for(let y=8;y<info.height-8;y+=15)for(let x=8;x<info.width-8;x+=15) {
    const p=(y*info.width+x)*4;
    if(data[p+3]<254)continue;
    if([[-4,0],[4,0],[0,-4],[0,4]].some(([dx,dy])=>data[((y+dy)*info.width+x+dx)*4+3]<254))continue;
    eligible.push([x,y,data[p],data[p+1],data[p+2]]);
  }
  assert(eligible.length>=8,'Too few opaque matching samples');
  const sampleCount=Math.min(64,eligible.length);
  const samples=Array.from({length:sampleCount},(_,j)=>eligible[Math.floor(j*eligible.length/sampleCount)]);
  layers.push({filename,data,info,samples});
}
const search=(layer,cell)=>{
  const bx=cell%columns*cw,by=Math.floor(cell/columns)*ch;
  // AI sheets may place a tail a few pixels across the ideal grid border.
  // Permit source-position recovery in surrounding empty gutters, never resize.
  const minX=Math.max(-Math.floor(cw*.12),-bx),minY=Math.max(-Math.floor(ch*.08),-by);
  const maxX=Math.min(cw-layer.info.width+Math.floor(cw*.12),original.info.width-bx-layer.info.width);
  const maxY=Math.min(ch-layer.info.height+Math.floor(ch*.08),original.info.height-by-layer.info.height);
  assert(maxX>=minX&&maxY>=minY,'Layer exceeds recoverable source region');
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
  // Exhaustive integer-pixel search avoids a coarse-grid local minimum when
  // linework from a small neighboring pose happens to score better at stride4.
  for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++)probe(x,y);
  const coarse={...best};
  for(let y=Math.max(0,coarse.y-4);y<=Math.min(maxY,coarse.y+4);y++)for(let x=Math.max(0,coarse.x-4);x<=Math.min(maxX,coarse.x+4);x++)probe(x,y);
  return {...best,x:bx+best.x,y:by+best.y,mean:best.sum/(layer.samples.length*3)};
};
const costs=layers.map(layer=>Array.from({length:frameCount},(_,cell)=>search(layer,cell)));
const memo=new Map();
function assign(index,mask) {
  if(index===layers.length)return {sum:0,cells:[]};
  const key=`${index}:${mask}`;if(memo.has(key))return memo.get(key);
  let best={sum:Infinity,cells:[]};
  for(let cell=0;cell<frameCount;cell++)if(!(mask&(1<<cell))) {
    const rest=assign(index+1,mask|(1<<cell)),sum=costs[index][cell].mean+rest.sum;
    if(sum<best.sum)best={sum,cells:[cell,...rest.cells]};
  }
  memo.set(key,best);return best;
}
const assignment=layers.length===frameCount?assign(0,0):{cells:costs.map(row=>row.indexOf(row.reduce((a,b)=>a.mean<b.mean?a:b)))};
assert(new Set(assignment.cells).size===frameCount,'Missing foreground in one or more frames');
const composites=[],placements=[];
for(let i=0;i<spec.layers.length;i++) {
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
await sharp({create:{width:original.info.width,height:original.info.height,channels:4,background:'#00000000'}}).composite(composites).png().toFile(output);
await fs.writeFile(spec.placementsOutput,JSON.stringify({source:path.resolve(source),sourceSha256:crypto.createHash('sha256').update(await fs.readFile(source)).digest('hex'),output,method:'restore-original-pixel-positions-no-resize',placements},null,2));
console.log(output);
