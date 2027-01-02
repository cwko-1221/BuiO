import fs from 'node:fs/promises';import path from 'node:path';
const id=process.argv[2];if(!['azure','violet','blaze'].includes(id))throw Error('Only authorized trainer subdirectories');
const base=path.resolve('artifacts/pokemon-rpg-art-overhaul/user-animation-review/trainer-video-production'),dest=path.resolve(base,id),source=path.resolve('artifacts/pokemon-rpg-art-overhaul/trainer-video-production',id);
if(!dest.startsWith(base+path.sep))throw Error('Destination outside authorized trainer preview root');
await fs.mkdir(dest,{recursive:true});await fs.cp(source,dest,{recursive:true,force:true});console.log(JSON.stringify({id,source,destination:dest,url:`http://127.0.0.1:3189/trainer-video-production/${id}/`}));
