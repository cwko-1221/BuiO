import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import sharp from 'sharp';

// Explicit source rectangles and anchors account for generated sheets with
// imperfect gutters. Each entire source strip uses one fixed isotropic scale:
// independent direction sources may calibrate their units, never each frame.
const [layoutPath] = process.argv.slice(2);
assert(layoutPath, 'Usage: node scripts/pack-rpg-art-frames.mjs LAYOUT.json');
const root = path.resolve(import.meta.dirname, '..');
const spec = JSON.parse(await fs.readFile(layoutPath, 'utf8'));
const source = path.resolve(root, spec.source);
const dest = path.resolve(root, spec.output);
const qa = path.resolve(root, spec.reviewDirectory);
const sourcePaths=[...new Set([spec.source,...spec.frames.map(frame=>frame.source).filter(Boolean)])];
for(const filename of Object.keys(spec.sourceScales || {}))assert(sourcePaths.includes(filename),`Unknown scale source: ${filename}`);
assert(spec.frames.every(frame=>frame.scale===undefined),'Per-frame scales are not supported');
const sources=new Map(await Promise.all(sourcePaths.map(async filename=>{
  const resolved=path.resolve(root,filename),input=await fs.readFile(resolved),info=await sharp(input).metadata();
  assert(info.hasAlpha,`Sprite source needs genuine alpha: ${filename}`);
  const scale=spec.sourceScales?.[filename] ?? spec.scale;
  assert(scale>0 && scale<=2,`Invalid fixed source scale: ${filename}`);
  return [filename,{resolved,input,info,scale,sha256:crypto.createHash('sha256').update(input).digest('hex')}];
})));
assert(spec.scale > 0 && spec.scale <= 2 && spec.cellSize >= 64);
await fs.mkdir(path.dirname(dest), { recursive: true });
await fs.mkdir(qa, { recursive: true });
const framePngs = [], metrics = [];
function isolateCharacter(raw,w,h) {
  const labels=new Int32Array(w*h),sizes=[0],queue=new Int32Array(w*h);
  let label=0;
  for(let p=0;p<w*h;p++) {
    if(labels[p] || raw[p*4+3]<=24) continue;
    label++;let head=0,tail=1;queue[0]=p;labels[p]=label;let count=0;
    while(head<tail) {
      const at=queue[head++],x=at%w,y=Math.floor(at/w);count++;
      for(const next of [x>0?at-1:-1,x<w-1?at+1:-1,y>0?at-w:-1,y<h-1?at+w:-1]) {
        if(next<0 || labels[next] || raw[next*4+3]<=24) continue;
        labels[next]=label;queue[tail++]=next;
      }
    }
    sizes[label]=count;
  }
  const main=sizes.indexOf(Math.max(...sizes));
  let removed=0,sourceEdge=0;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const p=y*w+x,a=raw[p*4+3];
    let keep=labels[p]===main;
    if(keep && (x===0||y===0||x===w-1||y===h-1)) sourceEdge++;
    if(!keep && a>0 && a<=24) {
      for(let dy=-2;dy<=2 && !keep;dy++) for(let dx=-2;dx<=2;dx++) {
        const nx=x+dx,ny=y+dy;
        if(nx>=0&&ny>=0&&nx<w&&ny<h&&labels[ny*w+nx]===main) {keep=true;break;}
      }
    }
    if(!keep) {if(a>24)removed++;raw[p*4+3]=0;}
  }
  assert(sourceEdge===0,'Primary character touches its source extraction edge; enlarge its rectangle');
  return {removedNeighborPixels:removed,sourceEdge};
}
for (let i = 0; i < spec.frames.length; i++) {
  const frame = spec.frames[i];
  const {input,info:sourceInfo,resolved:frameSource,scale}=sources.get(frame.source || spec.source);
  const [left, top, width, height] = frame.rect;
  assert(left >= 0 && top >= 0 && left+width <= sourceInfo.width && top+height <= sourceInfo.height);
  const crop=sharp(input).extract({left,top,width,height}).ensureAlpha();
  let sourceEdgePixels;
  if(spec.rejectSourceEdge) {
    const raw=await crop.clone().raw().toBuffer();sourceEdgePixels=0;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
      if((x===0||y===0||x===width-1||y===height-1)&&raw[(y*width+x)*4+3]>24)sourceEdgePixels++;
    }
    assert(sourceEdgePixels===0,`Source frame ${i} touches its extraction edge (${sourceEdgePixels} pixels)`);
  }
  const w = Math.round(width*scale), h = Math.round(height*scale);
  const [ax, ay] = spec.anchor;
  const x = Math.round(ax-(frame.origin[0]-left)*scale);
  const y = Math.round(ay-(frame.origin[1]-top)*scale);
  const scaled = await crop.resize(w,h).raw().toBuffer();
  const isolation=spec.isolateCharacter ? isolateCharacter(scaled,w,h) : {};
  const pixels = Buffer.alloc(spec.cellSize*spec.cellSize*4);
  let clipped = 0, visible = 0;
  for(let py=0;py<h;py++) for(let px=0;px<w;px++) {
    const src=(py*w+px)*4,tx=px+x,ty=py+y;
    if(scaled[src+3]>24) visible++;
    if(tx<0||ty<0||tx>=spec.cellSize||ty>=spec.cellSize) {
      if(scaled[src+3]>24) clipped++;
      continue;
    }
    scaled.copy(pixels,(ty*spec.cellSize+tx)*4,src,src+4);
  }
  assert(visible>5, `Empty frame ${i}`);
  assert(clipped===0, `Normalization clips opaque art in frame ${i}`);
  const png=await sharp(pixels,{raw:{width:spec.cellSize,height:spec.cellSize,channels:4}}).png().toBuffer();
  framePngs.push(png);
  await fs.writeFile(path.join(qa,`frame-${String(i).padStart(2,'0')}.png`),png);
  metrics.push({frame:i,direction:frame.direction,phase:frame.phase,visible,clipped,...isolation,sourceEdgePixels,source:frameSource,sourceScale:scale,sourceRect:frame.rect,sourceOrigin:frame.origin,sha256:crypto.createHash('sha256').update(pixels).digest('hex')});
}
assert(new Set(metrics.map(m=>m.sha256)).size===metrics.length,'Repeated identical frames');
const rows=Math.ceil(spec.frames.length/spec.columns);
await sharp({create:{width:spec.columns*spec.cellSize,height:rows*spec.cellSize,channels:4,background:'#00000000'}})
  .composite(framePngs.map((input,i)=>({input,left:i%spec.columns*spec.cellSize,top:Math.floor(i/spec.columns)*spec.cellSize})))
  .webp({lossless:true}).toFile(dest);
await sharp(dest).resize(spec.columns*160,rows*160).flatten({background:'#173943'}).png().toFile(path.join(qa,'contact-sheet.png'));
const dataUrl=`data:image/webp;base64,${(await fs.readFile(dest)).toString('base64')}`;
await fs.writeFile(path.join(qa,'animation.html'),`<!doctype html><meta charset="utf-8"><title>${spec.id} candidate review</title><style>body{background:#173943;color:#f4e8c9;font:16px sans-serif}canvas{display:block;background:#284c4c}</style><h1>${spec.id} — candidate, not visually approved</h1><canvas width="320" height="320"></canvas><label><input type="checkbox" checked id="play"> Play at ${spec.fps} fps</label><script>const image=new Image();image.src='${dataUrl}';const ctx=document.querySelector('canvas').getContext('2d');let i=0;setInterval(()=>{if(!image.complete)return;ctx.clearRect(0,0,320,320);ctx.drawImage(image,(i%${spec.columns})*${spec.cellSize},Math.floor(i/${spec.columns})*${spec.cellSize},${spec.cellSize},${spec.cellSize},0,0,320,320);if(document.querySelector('#play').checked)i=(i+1)%${spec.frames.length}},${1000/spec.fps});</script>`);
await fs.writeFile(path.join(qa,'geometry.json'),JSON.stringify({id:spec.id,status:'candidate-awaiting-visual-review',fps:spec.fps,anchor:spec.anchor,source,sourceSha256:sources.get(spec.source).sha256,
  sources:[...sources.values()].map(({resolved,info,scale,sha256})=>({source:resolved,width:info.width,height:info.height,scale,sha256})),
  scalePolicy:spec.sourceScales?'one-fixed-scale-per-independent-strip':'one-shared-scale',
  sharedScale:new Set([...sources.values()].map(s=>s.scale)).size===1?sources.get(spec.source).scale:null,metrics},null,2));
console.log(JSON.stringify({output:dest,review:qa,frames:metrics.length,status:'candidate-awaiting-visual-review'}));
