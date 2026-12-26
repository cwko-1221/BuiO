import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';

// Selected review versions; keep the user's chosen first editions and v3s.
const versions={venusaur:'venusaur-nano-kling-batch',charizard:'charizard-nano-kling-batch',blastoise:'blastoise-autonomous-batch2-v1',sylveon:'sylveon-autonomous-batch2-v1',jigglypuff:'jigglypuff-nano-kling-v3',meowth:'meowth-nano-kling-v3',magikarp:'magikarp-autonomous-batch2-v1',gyarados:'gyarados-attempt-1',lapras:'lapras-attempt-1',arcanine:'arcanine-attempt-1',lucario:'lucario-attempt-1',haunter:'haunter-attempt-1',snorlax:'snorlax-attempt-1',gardevoir:'gardevoir-attempt-1',dragonite:'dragonite-attempt-1',mewtwo:'mewtwo-attempt-1'};
const dir=path.resolve('pokemon-rpg-app/public/assets/overhaul/pokemon/reviewed-walks');await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true});const entries={};
try {
 for(const [species,slug] of Object.entries(versions)) {
  const page=await browser.newPage();page.on('pageerror',e=>console.error(slug,e));
  await page.goto(`http://127.0.0.1:3189/pokemon-video/${slug}/`,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.pokemonRenderedFrame>=0 && document.querySelectorAll('.views canvas').length===4,{timeout:30000});
  const result=await page.evaluate(async()=>{
   const v=document.querySelector('video'), views=[...document.querySelectorAll('.views canvas')];v.pause();
   const fps=window.pokemonVideoCropCalibration.source.fps||24;
   const atlas=document.createElement('canvas');atlas.width=24*256;atlas.height=3*256;const ctx=atlas.getContext('2d');
   for(let f=0;f<24;f++){
    const target=(f+.25)/fps;
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('seek timeout '+f)),5000);v.addEventListener('seeked',()=>{clearTimeout(timer);resolve()},{once:true});v.currentTime=target;});
    for(let i=0;i<120&&window.pokemonRenderedFrame!==f;i++)await new Promise(requestAnimationFrame);
    if(window.pokemonRenderedFrame!==f)throw Error(`frame mismatch ${f}: ${window.pokemonRenderedFrame}`);
    // The review has front, back, left and mirrored right. Preserve its fixed
    // scale and registration, uniformly fitting the 256x384 view into a square.
    for(const [row,index] of [[0,0],[1,1],[2,3]])ctx.drawImage(views[index],f*256+256/6,row*256,256*2/3,256);
   }
   return {data:atlas.toDataURL('image/png'),fps};
  });
  const png=Buffer.from(result.data.split(',')[1],'base64');
  await sharp(png).webp({lossless:true,effort:2}).toFile(path.join(dir,`${species}.webp`));
  entries[species]={id:slug,speciesId:species,src:`/pokemon-rpg/assets/overhaul/pokemon/reviewed-walks/${species}.webp`,columns:24,frameCount:24,cellWidth:256,cellHeight:256,directions:['down','up','right'],mirrorLeft:true,fps:result.fps,strideWorld:1.8,idleFrame:0};
  await page.close();console.log(`${species}: ${slug} installed`);
 }
} finally {await browser.close()}
await fs.writeFile('pokemon-rpg-app/src/data/reviewedPokemonWalks.mjs',`// Generated from the user-selected transparent review previews.\nexport const REVIEWED_POKEMON_WALKS = ${JSON.stringify(entries,null,2)};\n`);
