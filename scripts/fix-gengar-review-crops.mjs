import fs from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import assert from 'node:assert/strict';
const root='artifacts/pokemon-rpg-art-overhaul/pokemon-video/gengar-kling-flash-4s-v1';
const served='artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video/gengar-kling-flash-4s-v1';
// Measured from the source image's gaps, rather than equal thirds. Coordinates in 1284x716 source pixels.
const boxes=[[0,448],[448,440],[888,396]];
const file=path.join(root,'index.html');let html=await fs.readFile(file,'utf8');
html=html.replace('let scale=.6,from=0','let scale=.49,from=0').replace('<option value="0.6">放大檢視','<option value="0.49">放大檢視');
const old='const w=v.videoWidth/3,h=v.videoHeight;ctx.save();ctx.translate(128,340);if(mirror)ctx.scale(-1,1);ctx.drawImage(v,panel*w,0,w,h,-w/2*scale,-metadata.rootY*scale,w*scale,h*scale);ctx.restore();';
const replacement=`const boxes=${JSON.stringify(boxes)},[sx,w]=boxes[panel],h=v.videoHeight;ctx.save();ctx.translate(128,340);if(mirror)ctx.scale(-1,1);ctx.drawImage(v,sx,0,w,h,-w/2*scale,-metadata.rootY*scale,w*scale,h*scale);ctx.restore();`;
assert(html.includes(old),'Expected original crop code before modification');html=html.replace(old,replacement);
html=html.replace('同一固定裁框與倍率，全程不追蹤','各方向使用原片實際間隙的固定裁框，所有方向共用倍率；全程不追蹤');
await fs.writeFile(file,html);
for(const [name,box,mirror] of [['front',boxes[0],false],['back',boxes[1],false],['left',boxes[2],false],['right',boxes[2],true]]){
 const [x,w]=box;const r=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',path.join(root,'original.mp4'),'-an','-vf',`crop=${w}:716:${x}:0${mirror?',hflip':''}`,'-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',path.join(root,`${name}.mp4`)],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);
}
await fs.mkdir(served,{recursive:true});for(const file of ['index.html','front.mp4','back.mp4','left.mp4','right.mp4'])await fs.copyFile(path.join(root,file),path.join(served,file));
console.log(JSON.stringify({boxes,commonScale:.49,served,sourceUnchanged:true}));

