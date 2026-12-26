import fs from 'node:fs/promises';
import sharp from 'sharp';
import assert from 'node:assert/strict';

const path='artifacts/pokemon-rpg-art-overhaul/pokemon-video/jigglypuff-nano-kling-v3/crop-frames';
const files=(await fs.readdir(path)).filter(f=>f.endsWith('.png')).sort();
assert.equal(files.length,97);
const stats={450:0,842:0};
for(const name of files){
  const {data,info}=await sharp(`${path}/${name}`).removeAlpha().raw().toBuffer({resolveWithObject:true});
  assert.equal(info.width,1284);
  for(const edge of [450,842])for(let y=0;y<info.height;y++)for(let x=edge-2;x<=edge+2;x++){
    const i=(y*info.width+x)*info.channels, r=data[i],g=data[i+1],b=data[i+2];
    // Character colors are strongly pink/red against the source's neutral gray.
    if(r-g>18&&r-b>7&&r>75)stats[edge]++;
  }
}
assert.deepEqual(stats,{450:0,842:0},'Character-colored pixels must not cross crop seams');
console.log(JSON.stringify({frames:files.length,seamColoredPixels:stats,scale:.52,maxPreviewWidth:Math.max(450,392,442)*.52,canvasWidth:256}));
