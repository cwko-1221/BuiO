import fs from 'node:fs/promises';
import sharp from 'sharp';
import crypto from 'node:crypto';
import {POKEMON_SPECIES} from '../pokemon-rpg-app/src/data/pokemon.mjs';
const dir='pokemon-rpg-app/art-sources/overhaul/lovart/',out='artifacts/pokemon-rpg-art-overhaul/source-triage-r45/';
const excluded=new Set(['pikachu','squirtle','charmander','bulbasaur','magikarp','haunter','lapras','gyarados']);
const round=JSON.parse(await fs.readFile(dir+'round-31-all20-walk-drafts.json','utf8'));
const records=[];
for(const species of Object.keys(POKEMON_SPECIES).filter(s=>!excluded.has(s))){
 const folder=out+species+'/';await fs.mkdir(folder,{recursive:true});
 const seed=dir+species+'-painted-alpha-padded-v4.png';
 await sharp(seed).resize(256,256,{fit:'contain',background:'#173943'}).flatten({background:'#173943'}).png().toFile(folder+'seed-only.png');
 const row={species,nameZh:POKEMON_SPECIES[species].nameZh,seed,seedPreview:folder+'seed-only.png',directions:[]};
 for(const direction of ['right','down','up']){
  const j=round.jobs.find(j=>j.species===species&&j.direction===direction),a=j?.result?.artifacts?.[0];
  const r={direction,taskStatus:j?.result?.status||j?.response?.status||'not-submitted',error:j?.result?.error?.code,source:null};
  if(a){
   const file=dir+species+'-'+direction+'-walk-v1.'+(a.format==='jpeg'?'jpg':'png');
   await fs.access(file);const data=await fs.readFile(file),meta=await sharp(data).metadata();
   r.source=file;r.sourceSha256=crypto.createHash('sha256').update(data).digest('hex');r.sourceSize=[meta.width,meta.height];
   const tags=Array.from({length:8},(_,f)=>`<rect x="${f%4*344+5}" y="${Math.floor(f/4)*384+5}" width="36" height="25" rx="3" fill="#173943"/><text x="${f%4*344+12}" y="${Math.floor(f/4)*384+24}" font-family="sans-serif" font-size="20" fill="#ffe79a">f${f}</text>`).join('');
   const overlay=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1376" height="768">${tags}</svg>`);
   r.labelledSheet=folder+direction+'-phase-labelled.png';
   await sharp(data).resize(1376,768).composite([{input:overlay}]).png().toFile(r.labelledSheet);
   r.rgbCrops=[];
   for(let phase=0;phase<8;phase++){
    const crop=folder+direction+'-f'+phase+'.png';
    await sharp(data).extract({left:phase%4*688,top:Math.floor(phase/4)*768,width:688,height:768}).resize(344,384).png().toFile(crop);r.rgbCrops.push(crop);
   }
  }
  row.directions.push(r);
 }
 records.push(row);
}
const value={scope:'Remaining actual roster excluding7 complete diagnostic species and separately reviewed Gyarados',accepted:false,excluded:[...excluded],newGenerations:0,newAlphaTasks:0,records};
await fs.writeFile(dir+'round-45-source-evidence-index.json',JSON.stringify(value,null,2));
console.log(JSON.stringify({remainingSpecies:records.length,directionSlots:records.length*3,existingWhole8Sources:records.flatMap(r=>r.directions).filter(r=>r.source).length,evidence:out}));
