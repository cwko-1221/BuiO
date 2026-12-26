import fs from 'node:fs/promises';import path from 'node:path';import crypto from 'node:crypto';
import {WALK_ATLASES} from '../pokemon-rpg-app/src/data/walkAtlases.mjs';
const base=path.resolve('artifacts/pokemon-rpg-art-overhaul/user-animation-review'),out=path.join(base,'pokemon-matte-markup');
await fs.mkdir(path.join(out,'assets'),{recursive:true});
const inventory=JSON.parse(await fs.readFile(path.join(base,'manifest.json'),'utf8'));
const publisher=await fs.readFile('scripts/publish-pokemon-review-crop-fixes.mjs','utf8');
const candidates=[...publisher.matchAll(/^\s*\['([^']+)','([^']+)','([^']+)'/gm)].map(m=>({slug:m[1],name:m[2],label:m[3]}));
const hash=b=>crypto.createHash('sha256').update(b).digest('hex').slice(0,16);
const species=[];
for(const original of inventory.species){
 const item={id:original.id,name:({jigglypuff:'胖丁',gardevoir:'沙奈朵'})[original.id]||original.name,versions:[]};
 for(const c of candidates.filter(c=>c.slug.split('-')[0]===item.id)){
  const dir=path.join(base,'pokemon-video',c.slug),html=await fs.readFile(path.join(dir,'index.html'));
  const calibration=JSON.parse(await fs.readFile(path.join(dir,'crop-calibration.json'),'utf8'));
  const atlas=await fs.readFile(path.join(dir,'segmentation-manifest.json'),'utf8').then(JSON.parse).catch(()=>null);
  item.versions.push({id:c.slug,label:c.label,kind:'review',url:`/pokemon-video/${c.slug}/?bg=purple`,fps:calibration.source.fps,frameCount:calibration.source.expectedFrames,revision:atlas?.file||hash(html),sourceWidth:calibration.source.width,sourceHeight:calibration.source.height});
 }
 if(WALK_ATLASES.pokemon[item.id]){
  const a=WALK_ATLASES.pokemon[item.id],file=path.resolve('pokemon-rpg-app/public',a.src.replace('/pokemon-rpg/',''));
  const bytes=await fs.readFile(file),revision=hash(bytes),name=`${a.id}-${revision}.webp`;await fs.writeFile(path.join(out,'assets',name),bytes);
  item.versions.unshift({id:a.id,label:'目前遊戲圖集',kind:'atlas',file:`assets/${name}`,revision,frameCount:a.frameCount,fps:a.fps,cellWidth:a.cellWidth,cellHeight:a.cellHeight,columns:a.columns,directions:a.directions});
 }
 if(item.id==='pikachu'){
  const a=original.versions.find(v=>v.id==='pikachu-full-walk-v2'),bytes=await fs.readFile(path.join(base,a.file)),revision=hash(bytes),name=`${a.id}-${revision}.webp`;await fs.writeFile(path.join(out,'assets',name),bytes);
  item.versions.push({id:a.id,label:'現有圖片動畫（尚無影片版）',kind:'atlas',file:`assets/${name}`,revision,frameCount:a.columns,fps:a.fps,cellWidth:a.cell,cellHeight:a.cell,columns:a.columns,directions:a.dirs});
 }
 if(!item.versions.length)throw Error(`Missing source for ${item.id}`);
 species.push(item);
}
await fs.writeFile(path.join(out,'data.json'),JSON.stringify({species},null,2));
for(const file of ['index.html','app.mjs','style.css'])await fs.copyFile(path.join('tools/pokemon-matte-markup',file),path.join(out,file));
const hub=path.join(base,'pokemon-acceptance/index.html');let hubHtml=await fs.readFile(hub,'utf8');
if(!hubHtml.includes('id="matte-markup-link"')){hubHtml=hubHtml.replace('<div class="summary">','<p><a id="matte-markup-link" href="/pokemon-matte-markup/" target="_blank" rel="noopener">圈選全部 Pokémon 的灰色位置 →</a></p><div class="summary">');await fs.writeFile(hub,hubHtml);}
console.log(`${species.length} Pokemon; ${species.reduce((n,s)=>n+s.versions.length,0)} versions; ${out}`);
