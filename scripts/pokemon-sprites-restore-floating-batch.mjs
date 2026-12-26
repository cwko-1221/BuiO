import fs from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const root='pokemon-rpg-app/art-sources/overhaul/lovart/';
const manifest=process.argv[2]||'round-37-floating-alpha.json';
const version=Number(process.argv[3]||1);
assert(/^[a-z0-9-]+\.json$/.test(manifest)&&[1,2].includes(version));
const round=JSON.parse(await fs.readFile(root+manifest,'utf8'));
for(const j of round.jobs){
 const spec={species:j.species,direction:j.direction,source:root+j.source,layers:j.layers,output:root+j.species+'-'+j.direction+'-walk-alpha-v'+version+'.png',placementsOutput:root+j.species+'-'+j.direction+'-native-placements-v'+version+'.json'};
 const file=root+j.species+'-'+j.direction+'-native-restore-v'+version+'.json';
 await fs.writeFile(file,JSON.stringify(spec,null,2));
 const result=spawnSync(process.execPath,['scripts/pokemon-sprites-restore-layer-sheet.mjs',file],{encoding:'utf8',maxBuffer:1024*1024});
 await fs.writeFile(root+j.species+'-'+j.direction+'-native-restore-v'+version+'.log',result.stdout+result.stderr);
 assert.equal(result.status,0,result.stdout+result.stderr);
 console.log(j.species+' '+j.direction+': exact source alpha restored');
}
