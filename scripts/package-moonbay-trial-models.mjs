import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { packEmbeddedGlb } from './lib/pack-embedded-glb.mjs';
import { TRIAL_MODELS } from '../pet-app/src/coast3d/trial-placements.ts';
import sharp from 'sharp';

const source=new URL('../art-sources/3D model - map/',import.meta.url);
const output=new URL('../pet-app/src/coast3d/trial-assets/',import.meta.url);
await mkdir(output,{recursive:true});
for(const [id,asset] of Object.entries(TRIAL_MODELS)){
  const original=await readFile(new URL(asset.source,source));
  const {bytes}=await packEmbeddedGlb(original,{baseSize:1024,mapSize:512});
  await writeFile(new URL(id+'.glb',output),bytes);
  console.log(id,original.length,'→',bytes.length);
}
for(const kind of ['grass','soil','stone','water']){
  const input=await readFile(new URL('terrain/'+kind+'-material.png',source));
  let surface=sharp(input).resize(768,768,{fit:'cover'}).removeAlpha();
  if(kind==='soil')surface=surface.greyscale().tint('#cfac78').modulate({brightness:1.33});
  await writeFile(new URL(kind+'.webp',output),await surface.webp({quality:88}).toBuffer());
}
