import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const id='bulbasaur-three-view-kling-flash-4s-v1';
const source=path.resolve('artifacts/pokemon-rpg-art-overhaul/pokemon-video',id);
const base=path.resolve('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video');
const dest=path.resolve(base,id);assert(dest.startsWith(base+path.sep));
await fs.mkdir(dest,{recursive:true});await fs.cp(source,dest,{recursive:true,force:true});
console.log(JSON.stringify({source,destination:dest,url:'http://127.0.0.1:3189/pokemon-video/'+id+'/',originalUrl:'http://127.0.0.1:3189/pokemon-video/'+id+'/original.mp4',newGenerationCalls:0}));

