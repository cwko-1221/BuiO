import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = process.cwd();
const base = 'artifacts/pokemon-rpg-art-overhaul/user-animation-review';
await fs.mkdir(path.join(base, 'assets'), { recursive: true });
const read = async p => JSON.parse(await fs.readFile(p, 'utf8'));
const coverage = await read('pokemon-rpg-app/art-sources/overhaul/lovart/all24-coverage-current.json');
const triage = await read('pokemon-rpg-app/art-sources/overhaul/lovart/round-45-all24-source-triage.json');
const inventory = await read('pokemon-rpg-app/art-sources/overhaul/lovart/existing-assets-user-review-inventory.json');
const names = {pikachu:'皮卡丘',squirtle:'傑尼龜',charmander:'小火龍',bulbasaur:'妙蛙種子',venusaur:'妙蛙花',charizard:'噴火龍',blastoise:'水箭龜',magikarp:'鯉魚王',gyarados:'暴鯉龍',lapras:'拉普拉斯',haunter:'鬼斯通',gengar:'耿鬼',eevee:'伊布',vaporeon:'水伊布',jolteon:'雷伊布',flareon:'火伊布',snorlax:'卡比獸',arcanine:'風速狗',growlithe:'卡蒂狗',pidgeot:'大比鳥',butterfree:'巴大蝶',dragonite:'快龍',golem:'隆隆岩',alakazam:'胡地'};
const manifest = {createdAt:new Date().toISOString(), newGenerationCalls:0, species:[]};
let animatedCount = 0;
for (const row of coverage.rows) {
  const item = {id:row.species,name:names[row.species] || row.species,versions:[]};
  for (const entry of row.complete24FrameDiagnosticLayouts) {
    const layout = await read('pokemon-rpg-app/art-sources/overhaul/lovart/' + entry.file);
    const file = 'assets/' + path.basename(entry.output);
    await fs.copyFile(entry.output, path.join(base,file));
    const dirs = [...new Set(layout.frames.map(f=>f.direction))];
    const version = {id:entry.id,label:entry.id,kind:'atlas',file,cell:layout.cellSize,columns:layout.columns,fps:layout.fps||10,dirs,source:entry.output};
    const side = layout.cellSize;
    const buffers = [];
    for(let phase=0;phase<8;phase++) {
      const overlays=[];
      for(let d=0;d<4;d++) {
        const dir=['down','up','right','right'][d];
        const index=layout.frames.findIndex(f=>f.direction===dir&&f.phase===phase);
        if(index<0) continue;
        let img=sharp(entry.output).extract({left:(index%layout.columns)*side,top:Math.floor(index/layout.columns)*side,width:side,height:side});
        if(d===3) img=img.flop();
        overlays.push({input:await img.png().toBuffer(),left:d*side,top:0});
      }
      buffers.push(await sharp({create:{width:side*4,height:side,channels:4,background:'#dfe9e5'}}).composite(overlays).raw().toBuffer());
    }
    const gif='assets/'+entry.id+'-four-directions.gif';
    await sharp(Buffer.concat(buffers),{raw:{width:side*4,height:side*8,channels:4,pageHeight:side}}).gif({delay:Array(8).fill(Math.round(1000/version.fps)),loop:0}).toFile(path.join(base,gif));
    version.gif=gif;
    item.versions.push(version);
  }
  item.versions.reverse();
  const sheets=inventory.allExistingDirectionSheets.filter(d=>d.species===row.species);
  if(sheets.length) item.name=sheets[0].nameZh || item.name;
  const versions=[...new Set(sheets.map(d=>d.version))].sort((a,b)=>b-a);
  for(const sourceVersion of versions) {
    const rawDirs=sheets.filter(d=>d.version===sourceVersion);
    const version={id:row.species+'-source-v'+sourceVersion,label:'方向原稿 v'+sourceVersion+'（未去背）',kind:'raw',fps:8,dirs:[],frames:{},source:rawDirs.map(d=>d.source)};
    for(const dir of rawDirs) {
      version.dirs.push(dir.direction);
      version.frames[dir.direction]=[];
      const metas=dir.frames.map(f=>({width:f.rect[2],height:f.rect[3]}));
      const maxW=Math.max(...metas.map(m=>m.width)),maxH=Math.max(...metas.map(m=>m.height));
      const scale=Math.min(1,360/maxW,360/maxH),w=Math.round(maxW*scale),h=Math.round(maxH*scale);
      for(let i=0;i<8;i++) {
        const file=`assets/${row.species}-source-v${sourceVersion}-${dir.direction}-${i}.png`;
        const [left,top,width,height]=dir.frames[i].rect;
        const b=await sharp(dir.source).extract({left,top,width,height}).resize(Math.round(metas[i].width*scale),Math.round(metas[i].height*scale)).png().toBuffer();
        await sharp({create:{width:w,height:h,channels:4,background:'#eeeeea'}}).composite([{input:b,left:Math.floor((w-Math.round(metas[i].width*scale))/2),top:h-Math.round(metas[i].height*scale)}]).png().toFile(path.join(base,file));
        version.frames[dir.direction].push(file);
      }
    }
    item.versions.push(version);
  }
  const seed=triage.rows.find(r=>r.species===row.species)?.seedPreview;
  if(seed) {
    const file='assets/'+row.species+'-seed.png';
    await fs.copyFile(seed,path.join(base,file));item.seed=file;
  }
  if(item.versions.length) animatedCount++;
  manifest.species.push(item);
}
manifest.completeSpecies=manifest.species.filter(s=>s.versions.some(v=>v.kind==='atlas')).length;
manifest.animatedSpecies=animatedCount;
manifest.originalDirectionSheets=inventory.allExistingDirectionSheets.length;
await fs.writeFile(path.join(base,'manifest.json'),JSON.stringify(manifest,null,2));
await fs.copyFile('scripts/pokemon-sprite-review.html',path.join(base,'index.html'));
console.log(JSON.stringify({gallery:path.resolve(base),completeSpecies:manifest.completeSpecies,animatedSpecies:manifest.animatedSpecies,versions:manifest.species.reduce((n,s)=>n+s.versions.length,0),newGenerationCalls:0}));
