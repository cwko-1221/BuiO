import fs from 'node:fs/promises';
import sharp from 'sharp';

const base='pokemon-rpg-app/art-sources/overhaul/';
const version=process.argv[2]||'v8';
if(!['v8','v9','v10'].includes(version))throw Error('Known controlled experiment version only');
const a=JSON.parse(await fs.readFile(base+'emerald-full-front-v7.layout.json','utf8'));
a.id='emerald-full-front-'+version;
a.output='pokemon-rpg-app/public/assets/overhaul/trainers/'+a.id+'-diagnostic.webp';
a.reviewDirectory='artifacts/pokemon-rpg-art-overhaul/'+a.id;
const poses=version==='v8'?[[2,'emerald-f2-single-v2.png']]:[[2,'emerald-f2-single-v3.png'],[6,'emerald-f6-single-v2.png'],...(version==='v10'?[[3,'emerald-f3-single-v2.png'],[7,'emerald-f7-single-v2.png']]:[])];
for(const [phase,filename]of poses){
const source=base+filename,info=await sharp(source).metadata();
if(info.width!==info.height)throw Error('Single-pose reference requires a square canvas');
const canvas=info.width;
a.frames[phase]={source,direction:'down',phase,rect:[0,0,canvas,canvas],origin:[220*canvas/444,410*canvas/444]};
// This fixed canvas-unit conversion applies to every future square single-phase
// output. No alpha-bounding-box fit, body translation or limb warp is used.
a.sourceScales[source]=.515*444/canvas;
}
a.calibrationNotes='Controlled replacement keys '+poses.map(([p])=>p).join(',')+' redrawn from physical guide. Entire square canvas converts to shared444reference units, then shared down-strip .515 scale/root220,410. Actual source dimensions, never alpha-content fitting. Candidate only; new keys and whole-cycle motion require visual review. Other phases retained for comparison; full walk unaccepted.';
await fs.writeFile(base+a.id+'.layout.json',JSON.stringify(a,null,2));
console.log(base+a.id+'.layout.json');
