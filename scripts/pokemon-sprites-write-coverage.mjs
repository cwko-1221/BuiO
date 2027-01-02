import fs from 'node:fs/promises';
import path from 'node:path';
const dir='pokemon-rpg-app/art-sources/overhaul/lovart/';
const seed=JSON.parse(await fs.readFile(dir+'all20-seed-self-review.json','utf8'));
const species=['pikachu','squirtle','charmander','bulbasaur',...seed.species.map(x=>x.species)];
const manifests=await fs.readdir(dir),jobs=[],layouts=[];
for(const f of manifests){
 if(!f.endsWith('.json'))continue;
 if(/^round-(?:2[7-9]|[3-9]\d)-/.test(f)){
  const value=JSON.parse(await fs.readFile(dir+f,'utf8'));
  if(Array.isArray(value.jobs))for(const j of value.jobs)if(j.species)jobs.push({...j,manifest:f});
 }
 if(f.endsWith('.layout.json')){
  const value=JSON.parse(await fs.readFile(dir+f,'utf8'));
  if(Array.isArray(value.frames)&&value.frames.length===24)layouts.push({file:f,species:species.find(s=>f.startsWith(s+'-')),id:value.id,output:value.output});
 }
}
const rows=species.map(s=>{
 const sources=jobs.filter(j=>j.species===s&&j.direction&&j.stage!=='opposed-keypose-controls'&&j.prompt?.includes('EIGHT-FRAME')&&j.result?.status==='completed'&&j.result.artifacts?.length);
 return {species:s,seed:'painted native-alpha source available',whole8DirectionSources:[...new Set(sources.map(j=>j.direction))],complete24FrameDiagnosticLayouts:layouts.filter(j=>j.species===s),accepted:false,acceptanceGate:'Source identity/direction/anatomy, full-cycle articulation/continuity, native runtime evidence and root acceptance remain required; files alone do not pass.'};
});
const value={scope:'All24 Pokemon sprite coverage; artifact inventory, never approval',updatedAt:new Date().toISOString(),speciesCount:rows.length,acceptedCount:0,diagnosticSpeciesCount:rows.filter(r=>r.complete24FrameDiagnosticLayouts.length).length,rows};
try{const triage=JSON.parse(await fs.readFile(dir+'round-45-all24-source-triage.json','utf8'));value.sourceQualityTriage={report:'round-45-all24-source-triage.json',counts:triage.counts};}catch(error){if(error.code!=='ENOENT')throw error;}
await fs.writeFile(dir+'all24-coverage-current.json',JSON.stringify(value,null,2));
console.log(JSON.stringify({speciesCount:value.speciesCount,acceptedCount:0,diagnosticSpeciesCount:value.diagnosticSpeciesCount,file:path.resolve(dir+'all24-coverage-current.json')}));
