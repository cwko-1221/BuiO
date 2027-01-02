import fs from 'node:fs/promises';
import {POKEMON_SPECIES} from '../pokemon-rpg-app/src/data/pokemon.mjs';
const dir='pokemon-rpg-app/art-sources/overhaul/lovart/',folder='artifacts/pokemon-rpg-art-overhaul/source-triage-r45/';
const read=async f=>JSON.parse(await fs.readFile(dir+f,'utf8'));
const evidence=await read('round-45-source-evidence-index.json'),priority=await read('round-45-priority-two-triage.json'),other=await read('round-45-other-existing-triage.json'),seed=await read('round-45-seed-only-findings.json');
const findings=[...priority.species,...other.species];
const rows=evidence.records.map(record=>{
 const finding=findings.find(r=>r.species===record.species);
 const directions=record.directions.map(e=>{
  const reviewed=finding?.directions.find(d=>d.direction===e.direction);
  if(e.source&&!reviewed)throw Error('Unreviewed source '+record.species+'/'+e.direction);
  if(reviewed)return {...e,...reviewed,accepted:false,alphaReady:false};
  return {...e,identity:'NOT ASSESSED for absent direction; recognizable static seed only',camera:'MISSING direction source',truePhaseCycle:'MISSING: no f0–f7 source exists',loop:'MISSING: no cycle exists',anatomy:'NOT ASSESSED in this direction; static seed is not motion evidence',category:'needs-direction-seed',failurePhases:[],missingPhases:[0,1,2,3,4,5,6,7],missingReason:e.taskStatus==='failed'?'Terminal provider call error produced no source; this is not an art-pose verdict':'Whole8 direction generation not submitted',next:'Establish the true-direction fullfigure body/identity seed and first loaded/support key for this species before requesting a coherent whole8 cycle',accepted:false,alphaReady:false};
 });
 return {...record,seedObservation:seed.seedNotes[record.species]||'Recognizable painted species seed; actual direction findings below take precedence',retention:finding?.retain||'Existing identity/camera/pose fragments may be retained as specifically stated; no complete source cycle is approved',directions};
});
const directions=rows.flatMap(r=>r.directions),counts={actualRoster:Object.keys(POKEMON_SPECIES).length,excludedExistingDiagnosticSpecies:7,separatelyReviewedGyarados:1,remainingSpecies:rows.length,directionSlots:directions.length,existingWhole8Sources:directions.filter(d=>d.source).length,missingDirectionSources:directions.filter(d=>!d.source).length,notSubmitted:directions.filter(d=>d.taskStatus==='not-submitted').length,terminalNoSourceErrors:directions.filter(d=>d.taskStatus==='failed').length,alphaReady:directions.filter(d=>d.alphaReady).length,needsSingleKeyControls:directions.filter(d=>d.category==='needs-single-key-controls').length,needsDirectionSeedOrMissingSource:directions.filter(d=>d.category==='needs-direction-seed').length,accepted:0,newGeneratedTasks:0,newAlphaTasks:0};
const value={scope:'All24 roster quality triage:16 remaining species,7 existing diagnostic species excluded from re-review, Gyarados separate preflight linked',updatedAt:new Date().toISOString(),accepted:false,counts,excludedDiagnostics:['pikachu','squirtle','charmander','bulbasaur','magikarp','haunter','lapras'],excludedDiagnosticMeaning:'Complete diagnostic assets only, never accepted locomotion; existing verdicts remain in force',gyaradosReview:'round-44-gyarados-source-review.json',priorityFirstDelivery:'round-45-priority-two-triage.json',method:'Direct RGB source and phase-labelled/cropped visual inspection, static seed inspection; hashes are provenance only, not motion or natural-gait evidence; no alpha spend, no new generation',rows};
await fs.writeFile(dir+'round-45-all24-source-triage.json',JSON.stringify(value,null,2));
let md='# Remaining Pokemon source quality triage\n\n';
md+='Actual roster24;7 existing diagnostic species and separately reviewed Gyarados excluded from this re-review. Remaining16 species /48 direction slots:18 existing whole8 sources,30 missing (28 not submitted,2 terminal API_CALL_ERROR). **0 directions alpha-ready;16 need key controls;32 need a direction seed or missing direction source. Accepted0. No generation/alpha credits spent.**\n\n';
md+='Eevee and Sylveon were delivered first as the most reusable full-three-direction identity/body/camera material. Retention is not locomotion approval. Source sequence/support/loop gates fail even when eight drawings differ. Existing7 diagnostic sets remain governed by their existing fail/pending verdicts.\n\n';
md+='| Species / direction | Identity | Camera | Phase cycle / loop | Anatomy or production source | Decision and exact phase defects |\n|---|---|---|---|---|---|\n';
for(const row of rows)for(const d of row.directions)if(d.source){
 const defects=d.failurePhases.map(f=>'f'+f.phases.join('/')+': '+f.detail).join(' ');
 const cells=[row.species+' / '+d.direction,d.identity,d.camera,d.truePhaseCycle+'; '+d.loop,d.anatomy,d.category+': '+defects].map(s=>s.replaceAll('|','/').replaceAll('\n',' '));
 md+='| '+cells.join(' | ')+' |\n';
}
md+='\nMissing sources are not failed drawings. No f0–f7 judgement is invented for an absent image. A standing oblique seed does not establish true-front/back or a phase cycle.\n\n| Species | Missing directions | Current seed evidence |\n|---|---|---|\n';
for(const row of rows){const absent=row.directions.filter(d=>!d.source);if(absent.length)md+='| '+row.species+' | '+absent.map(d=>d.direction+' ('+d.taskStatus+(d.error?': '+d.error:'')+')').join(', ')+' | '+row.seedObservation+' |\n';}
md+='\nAll existing direction findings, camera/anatomy/identity/cycle/loop gates, exact failed phases, next smallest control, actual source file and QA paths are in round-45-all24-source-triage.json. Human-readable evidence per species: right/down/up-phase-labelled.png,8 RGB crops per existing direction, seed-only.png. Source hashes in round-45-source-evidence-index.json record provenance only. The source crops are QA previews, not generated sprite frames or runtime assets.\n\n';
md+='The next control for each source is specified in JSON: one clean loaded or low-passing fullfigure key first, then an opposed key and connected progression; directions with camera failure need a fixed true-direction body seed first. Grounded species need visible support and stance-foot travel under a fixed body root. Creature-specific hind/fore/hock anatomy takes precedence over a human leg template. No whole8 blind rerolls, frame warps, alpha-box fitting, fps fixes or accepted registry changes were made.\n';
await fs.writeFile(folder+'SOURCE_TRIAGE.md',md);
console.log(JSON.stringify(counts));
