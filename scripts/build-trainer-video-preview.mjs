import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const run=promisify(execFile);
const input='pokemon-rpg-app/art-sources/overhaul/video-pilot/emerald-walk-three-view-seedance-fast-v1.mp4';
const output='artifacts/pokemon-rpg-art-overhaul/user-animation-review/video-review';
await fs.mkdir(output,{recursive:true});
const analysis=JSON.parse(await fs.readFile('artifacts/pokemon-rpg-art-overhaul/emerald-video-pilot-v1/loop-review/loop-candidates.json','utf8'));
await fs.copyFile(input,path.join(output,'original.mp4'));
for(let i=0;i<analysis.selected.length;i++){
 const c=analysis.selected[i];c.id=String.fromCharCode(65+i);c.file='loop-'+c.id+'.mp4';
 await run('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',input,'-vf',`trim=start_frame=${c.startFrame}:end_frame=${c.endFrameExclusive},setpts=PTS-STARTPTS`,'-an','-c:v','libx264','-crf','18','-pix_fmt','yuv420p',path.join(output,c.file)]);
}
const chosen=analysis.selected[0];
await run('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',input,'-vf',`trim=start_frame=${chosen.startFrame}:end_frame=${chosen.endFrameExclusive},setpts=PTS-STARTPTS,crop=426:720:426:0`,'-an','-c:v','libx264','-crf','18','-pix_fmt','yuv420p',path.join(output,'back-loop.mp4')]);
await fs.writeFile(path.join(output,'candidates.json'),JSON.stringify(analysis,null,2));
await fs.copyFile('scripts/trainer-video-review.html',path.join(output,'index.html'));
console.log(JSON.stringify({url:'http://127.0.0.1:3189/video-review/',clips:analysis.selected.map(c=>({id:c.id,file:c.file,frames:c.frameCount,duration:c.duration})),newGenerationCalls:0}));
