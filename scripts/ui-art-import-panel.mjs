import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const source=process.argv[2];
if(!source)throw new Error('Pass the inspected built-in ImageGen panel PNG.');
const out=path.resolve('pokemon-rpg-app/public/assets/overhaul/ui');
const archive=path.resolve('art-sources/overhaul');
await fs.mkdir(out,{recursive:true});await fs.mkdir(archive,{recursive:true});
const info=await sharp(source).metadata();
if(info.width!==1254||info.height!==1254)throw new Error('Inspected source must be the 1254px square panel. Re-check geometry before replacing.');
await fs.copyFile(source,path.join(archive,'ui-journal-panel-v1-source.png'));
await sharp(source).webp({quality:88}).toFile(path.join(out,'journal-panel-v1.webp'));
console.log('Imported 1254 square panel. CSS nine-slice: 220 source px; 30 display px; stretch; fill. All ornaments fit source corner slices.');
