import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {POKEMON_SPECIES} from '../pokemon-rpg-app/src/data/pokemon.mjs';
const dir='pokemon-rpg-app/art-sources/overhaul/lovart/';
const latest={pikachu:'pikachu-full-walk-v2',squirtle:'squirtle-full-walk-v4',charmander:'charmander-full-walk-v5',bulbasaur:'bulbasaur-full-walk-v3',magikarp:'magikarp-full-swim-v1',haunter:'haunter-full-hover-v1',lapras:'lapras-full-swim-v2'};
const exists=async p=>{try{await fs.access(p);return true;}catch{return false;}};
const absolute=p=>path.resolve(p).replaceAll('\\','/');
const files=await fs.readdir(dir),atlases=[],sources=[],controls=[],seeds=[];
for(const file of files.filter(f=>f.endsWith('.layout.json'))){
 const spec=JSON.parse(await fs.readFile(dir+file,'utf8'));if(!Array.isArray(spec.frames)||spec.frames.length!==24)continue;
 const species=Object.keys(POKEMON_SPECIES).find(s=>file.startsWith(s+'-'));if(!species)continue;
 const output=spec.output,meta=await sharp(output).metadata(),review=spec.reviewDirectory;
 const framePaths=await Promise.all(spec.frames.map(async(_,i)=>{const p=review+'/frame-'+String(i).padStart(2,'0')+'.png';return await exists(p)?absolute(p):null;}));
 const previews=[];for(const direction of ['down','up','right','left'])for(const size of [64,128]){const p=review+'/'+direction+'-'+size+'.webp';if(await exists(p))previews.push({direction,size,path:absolute(p)});}
 atlases.push({id:spec.id,species,nameZh:POKEMON_SPECIES[species].nameZh,selectedForSeven:latest[species]===spec.id,layout:absolute(dir+file),atlas:absolute(output),atlasWebPath:'/pokemon-rpg/assets/overhaul/pokemon/'+path.basename(output),dimensions:[meta.width,meta.height],columns:spec.columns,rows:3,cellSize:spec.cellSize,frameCount:24,framesPerDirection:8,directions:['down','up','right'],mirrorLeft:true,fps:spec.fps,anchor:spec.anchor,frames:spec.frames.map((f,i)=>({phase:f.phase,direction:f.direction,atlasRect:[i%spec.columns*spec.cellSize,Math.floor(i/spec.columns)*spec.cellSize,spec.cellSize,spec.cellSize],existingCrop:framePaths[i],source:absolute(f.source||spec.source),sourceRect:f.rect,sourceOrigin:f.origin})),existingAnimatedWebPs:previews,animationHtml:await exists(review+'/animation.html')?absolute(review+'/animation.html'):null});
}
for(const file of files){
 const match=file.match(/^([a-z]+)-(right|down|up)-walk-v(\d+)\.(png|jpg|webp)$/);
 if(match&&POKEMON_SPECIES[match[1]]){
  const [,species,direction,version]=match,p=dir+file,m=await sharp(p).metadata();
  const grid={columns:4,rows:2,frameCount:8,order:'row-major',canvas:[m.width,m.height],frameWidth:m.width/4,frameHeight:m.height/2};
  const crops=[];for(let f=0;f<8;f++){
   const possible=Number(version)===1?[`artifacts/pokemon-rpg-art-overhaul/source-triage-r45/${species}/${direction}-f${f}.png`,`artifacts/pokemon-rpg-art-overhaul/gyarados-full-swim-v1/source-review/${direction}-source-f${f}.png`]:[];
   let crop=null;for(const p of possible)if(await exists(p)){crop=absolute(p);break;}
   crops.push({phase:f,rect:[f%4*grid.frameWidth,Math.floor(f/4)*grid.frameHeight,grid.frameWidth,grid.frameHeight],existingQaCrop:crop});
  }
  const alpha=dir+species+'-'+direction+'-walk-alpha-v'+version+'.png';
  sources.push({species,nameZh:POKEMON_SPECIES[species].nameZh,direction,version:Number(version),source:absolute(p),nativeAlphaSource:await exists(alpha)?absolute(alpha):null,grid,frames:crops,includeForUserReview:true});
 }
 if(/^(lapras-right-neutral-f[26]-v\d+|lapras-(right|up)-opposed-keyposes-v\d+)\.(png|jpg)$/.test(file)){
  const m=await sharp(dir+file).metadata();controls.push({path:absolute(dir+file),canvas:[m.width,m.height],kind:file.includes('opposed')?'two-pose-control':'single-pose-control',columns:file.includes('opposed')?2:1,rows:1,animation:false,includeForUserReview:true});
 }
}
for(const species of Object.keys(POKEMON_SPECIES)){
 const candidate=dir+species+'-painted-alpha-padded-v'+(species==='pikachu'?1:['bulbasaur','charmander','squirtle'].includes(species)?3:4)+'.png';
 seeds.push({species,nameZh:POKEMON_SPECIES[species].nameZh,path:await exists(candidate)?absolute(candidate):null,kind:'single-painted-identity-seed',frameCount:1,animation:false});
}
const value={scope:'Existing assets for USER visual review FIRST; no critic gate or hidden drafts; no generation/alpha spend',createdAt:new Date().toISOString(),generationStopped:true,noNewTasksAfter149:true,knownTaskCount:149,liveIds:[],queuedIds:[],selectedCompleteSeven:atlases.filter(a=>a.selectedForSeven),allCompleteAtlasesIncludingOlderDrafts:atlases,allExistingDirectionSheets:sources,existingGeneratedControls:controls,identitySeedsAll24:seeds,notes:['Source grids and QA crops retain backgrounds where no alpha exists; show them anyway for user review.','No natural-gait pass or acceptance inferred from file inventory.','Single seeds/controls are listed truthfully as static references; do not imply eight authored drawings.','Program-drawn Magikarp f1 control prep is not a generated fish pose and no f1 generation was submitted.','All existing raw directions and old atlas versions included regardless of prior critic verdict.']};
await fs.writeFile(dir+'existing-assets-user-review-inventory.json',JSON.stringify(value,null,2));
console.log(JSON.stringify({selectedSeven:value.selectedCompleteSeven.length,allCompleteAtlasVersions:atlases.length,rawDirectionSheets:sources.length,generatedControls:controls.length,seeds:seeds.length,inventory:absolute(dir+'existing-assets-user-review-inventory.json')}));
