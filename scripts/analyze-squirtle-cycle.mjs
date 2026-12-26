import sharp from 'sharp';
import fs from 'node:fs/promises';
const dir='artifacts/pokemon-rpg-art-overhaul/squirtle-video-atlas-v1/raw';
const files=(await fs.readdir(dir)).filter(s=>s.endsWith('.png')).sort();
const frames=[];
for(const f of files)frames.push(await sharp(`${dir}/${f}`).extract({left:30,top:280,width:1210,height:350}).resize(242,70).removeAlpha().raw().toBuffer());
const dist=(a,b)=>{let d=0;for(let i=0;i<a.length;i++)d+=Math.abs(a[i]-b[i]);return d/a.length;};
const c=[];for(let s=0;s<frames.length;s++)for(let n=18;n<=36&&s+n<frames.length;n++)c.push({start:s,endExclusive:s+n,score:dist(frames[s],frames[s+n]),firstStep:dist(frames[s],frames[s+1]),lastStep:dist(frames[s+n-1],frames[s+n])});
c.sort((a,b)=>a.score-b.score);console.log(JSON.stringify(c.slice(0,20),null,2));
