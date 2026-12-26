import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { TRAINER_AVATARS } from '../pokemon-rpg-app/src/data/trainers.mjs';
import { POKEMON_SPECIES } from '../pokemon-rpg-app/src/data/pokemon.mjs';
import { SKILLS } from '../pokemon-rpg-app/src/data/skills.mjs';
import { WALK_ATLASES } from '../pokemon-rpg-app/src/data/walkAtlases.mjs';
import { getSkillArt } from '../pokemon-rpg-app/src/data/skillArt.mjs';

// Installation inventory, not a visual approval. Portraits, direction stills
// and generated-but-rejected candidates cannot count as walking coverage.
const root=path.resolve(import.meta.dirname,'..');
const publicDir=path.join(root,'pokemon-rpg-app/public');
const roster=[...TRAINER_AVATARS.map(a=>({kind:'trainers',id:a.id})),
  ...Object.keys(POKEMON_SPECIES).map(id=>({kind:'pokemon',id}))];
async function inspect(src,expectedWidth,expectedHeight) {
  if(!src?.startsWith('/pokemon-rpg/assets/')) return {valid:false,reason:'missing registered atlas'};
  const file=path.join(publicDir,src.slice('/pokemon-rpg/'.length));
  try {
    const m=await sharp(file).metadata();
    const alpha=m.hasAlpha?(await sharp(file).stats()).channels.at(-1):null;
    return {valid:m.width===expectedWidth && m.height===expectedHeight && Boolean(alpha?.min===0&&alpha.max>0),
      file,width:m.width,height:m.height,alpha:m.hasAlpha,alphaRange:alpha?[alpha.min,alpha.max]:null};
  } catch(error) {return {valid:false,reason:error.message};}
}
const walking=[];
for(const entity of roster) {
  const a=WALK_ATLASES[entity.kind][entity.id];
  const directions=a?.directions||['down','up','left','right'];
  const shape=await inspect(a?.src,(a?.columns||0)*(a?.cellWidth||0),directions.length*(a?.cellHeight||0));
  const completeDirections=['down','up','right'].every(d=>directions.includes(d))&&(directions.includes('left')||a?.mirrorLeft===true);
  const fullCycle=(a?.frameCount||a?.columns||0)>=8;
  walking.push({...entity,...shape,directions,mirrorLeft:a?.mirrorLeft||false,fullCycle,
    valid:shape.valid&&completeDirections&&fullCycle});
}
const families=[...new Set(Object.values(SKILLS).map(s=>s.vfx))];
async function inspectSkill(skill){
  const a=getSkillArt(skill.vfx,skill.id);
  return {id:skill.id,nameZh:skill.nameZh,vfx:skill.vfx,description:skill.descZh,
    delivery:a?.delivery||null,actorMotion:a?.actorMotion||null,
    ...await inspect(a?.src,(a?.columns||0)*(a?.cellSize||0),Math.ceil((a?.frames||0)/(a?.columns||1))*(a?.cellSize||0))};
}
const skills=[];
for(const skill of Object.values(SKILLS))skills.push(await inspectSkill(skill));
const effects=[];
for(const id of families) {
  const members=skills.filter(s=>s.vfx===id);
  effects.push({id,skills:members.map(s=>s.id),valid:members.every(s=>s.valid),
    installedSkills:members.filter(s=>s.valid).map(s=>s.id),
    missingSkills:members.filter(s=>!s.valid).map(s=>s.id)});
}
// Inspect draft files separately: they never contribute to installed coverage
// or to --require-complete. A shared family can be only partly installed.
const previousLocation=globalThis.location,previewTrials=[];
try{
  globalThis.location={hostname:'localhost',pathname:'/pokemon-rpg/preview',search:'?skill-trial=effects-v2'};
  for(const skill of Object.values(SKILLS))previewTrials.push(await inspectSkill(skill));
}finally{if(previousLocation===undefined)delete globalThis.location;else globalThis.location=previousLocation;}
const summary={walkingRequired:roster.length,walkingInstalled:walking.filter(a=>a.valid).length,
  effectFamiliesRequired:families.length,effectFamiliesInstalled:effects.filter(a=>a.valid).length,
  skillsRequired:Object.keys(SKILLS).length,skillsWithInstalledAnimation:skills.filter(a=>a.valid).length,
  previewSkillsWithPreparedAnimation:previewTrials.filter(a=>a.valid).length,
  visualAcceptance:'not determined by this audit; independent critic evidence required'};
const output=path.join(root,'artifacts/pokemon-rpg-art-overhaul/coverage.json');
await fs.mkdir(path.dirname(output),{recursive:true});
await fs.writeFile(output,JSON.stringify({summary,walking,effects,skills,previewTrials},null,2));
console.log(JSON.stringify(summary,null,2));
if(process.argv.includes('--require-complete') && (summary.walkingInstalled!==summary.walkingRequired ||
  summary.effectFamiliesInstalled!==summary.effectFamiliesRequired)) process.exitCode=1;
