import assert from 'node:assert/strict';
import sharp from 'sharp';
import { TRAINER_VIDEO_WALKS } from '../pokemon-rpg-app/src/data/trainerVideoWalk.mjs';

// Compare visible silhouettes in the source cells after the runtime's idle
// transform; this catches differing transparent margins, not just cell sizes.
const root='pokemon-rpg-app/public';
const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
const read=async src=>sharp(root+src.replace('/pokemon-rpg','')).ensureAlpha().raw().toBuffer({resolveWithObject:true});
function bounds(image,col,row){
  let left=256,top=256,right=0,bottom=0;
  for(let y=0;y<256;y++)for(let x=0;x<256;x++)if(image.data[((row*256+y)*image.info.width+col*256+x)*4+3]>=32){
    left=Math.min(left,x);right=Math.max(right,x+1);top=Math.min(top,y);bottom=Math.max(bottom,y+1);
  }
  assert.ok(bottom>top,'frame contains visible pixels');return {left,top,right,bottom};
}
for(const [id,atlas] of Object.entries(TRAINER_VIDEO_WALKS)){
  const [idle,walk]=await Promise.all([read(atlas.idleSrc),read(atlas.src)]);
  for(const [row,direction] of ['down','up','right'].entries()){
    // Idle is a four-row turnaround (right row 3); video is three-row (right row 2).
    const ib=bounds(idle,0,direction==='right'?3:row),frames=Array.from({length:atlas.frameCount},(_,i)=>bounds(walk,i,row));
    const walkHeight=median(frames.map(b=>b.bottom-b.top)),walkBottom=median(frames.map(b=>b.bottom));
    const {scale,y}=atlas.idleCalibration[direction],idleHeight=(ib.bottom-ib.top)*scale;
    const idleBottom=235.52+(ib.bottom-235.52)*scale+y;
    assert.ok(Math.abs(idleHeight-walkHeight)<.05,`${id} ${direction} idle height differs`);
    assert.ok(Math.abs(idleBottom-walkBottom)<.05,`${id} ${direction} foot anchor differs`);
    console.log(`${id} ${direction}: walk ${walkHeight}px, calibrated idle ${idleHeight.toFixed(2)}px, foot ${idleBottom.toFixed(2)}px (target ${walkBottom}px)`);
  }
  assert.equal(atlas.mirrorLeft,true,`${id} left uses the right source and calibration`);
}
