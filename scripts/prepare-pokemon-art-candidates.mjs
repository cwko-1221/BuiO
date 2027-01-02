import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
const [manifest]=process.argv.slice(2);
if(!manifest)throw new Error('Usage: node scripts/prepare-pokemon-art-candidates.mjs MANIFEST.json');
for(const job of JSON.parse(await fs.readFile(manifest,'utf8'))) {
  const raw=path.resolve('pokemon-rpg-app/art-sources/overhaul',`${job.id}.png`);
  await fs.copyFile(job.source,raw);
  const meta=await sharp(raw).metadata();
  const qa=path.resolve('artifacts/pokemon-rpg-art-overhaul',`${job.id}-matte.png`);
  await sharp(raw).resize({width:900,withoutEnlargement:true}).flatten({background:'#496359'}).png().toFile(qa);
  // Encoding is preparation only. Registry wiring still requires critic review.
  if(job.kind==='world')await sharp(raw).resize({width:768,withoutEnlargement:true}).webp({quality:94}).toFile(path.resolve('pokemon-rpg-app/public/assets/overhaul/world',`${job.id}.webp`));
  console.log(JSON.stringify({id:job.id,width:meta.width,height:meta.height,alpha:meta.hasAlpha,status:'unreviewed'}));
}
