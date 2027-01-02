import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

// Reusable direction-only comparison. This never installs a concept in the
// game map or changes gameplay/character assets. Every world element, actor
// position and contact shadow receives the SAME camera scale factor.
export async function captureMapDirectionOverlay({sourcePath,outputDir,
  baseUrl='http://127.0.0.1:3188/pokemon-rpg/preview?pokemon-trial=pikachu-v2',
  width=960,height=600,baseZoom=.78,zooms=[.78,.95],dprs=[1],
  trainerFoot=[435,462],pokemonFoot=[350,455]}={}){
  await fs.access(sourcePath);const dir=path.resolve(outputDir);await fs.mkdir(dir,{recursive:true});
  try{await fs.access(path.join(dir,'manifest.json'));throw new Error('Use a new output directory to preserve previous direction evidence');}catch(e){if(e.code!=='ENOENT')throw e;}
  const source=path.resolve(sourcePath),concept='data:image/png;base64,'+(await fs.readFile(source)).toString('base64');
  const browser=await chromium.launch({headless:true}),records=[];
  try{for(const dpr of dprs)for(const zoom of zooms){
    const setting={width,height,deviceScaleFactor:dpr,zoom,baseZoom};
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr}),errors=[],posts=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/pokemon-rpg/save'))posts.push(r.url());});
    await page.goto(baseUrl,{waitUntil:'networkidle'});await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
    await page.evaluate(()=>{const g=window.__POKEMON_RPG__;g.save.trainer.avatarId='emerald';g.renderer.avatarId='emerald';g.save.position={zone:'mosswood',x:0,z:3,facing:'down'};g.save.party[0].speciesId='pikachu';g.save.followers=[g.save.party[0].uid];g.syncRendererWithSave(true);g.renderUI(true);});
    await page.waitForTimeout(650);
    const record=await page.evaluate(async({concept,setting,trainerFoot,pokemonFoot})=>{
      const g=window.__POKEMON_RPG__,r=g.renderer,img=new Image();img.src=concept;await img.decode();
      const{width:w,height:h,deviceScaleFactor:dpr,zoom,baseZoom}=setting,factor=zoom/baseZoom,anchor={x:w*.5,y:h*.54};
      const canvas=document.createElement('canvas');canvas.width=w*dpr;canvas.height=h*dpr;canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';g.canvasMount.append(canvas);
      const c=canvas.getContext('2d');c.scale(dpr,dpr);c.save();c.translate(anchor.x,anchor.y);c.scale(factor,factor);c.translate(-anchor.x,-anchor.y);
      const fitScale=Math.max(w/img.naturalWidth,h/img.naturalHeight),fit={mode:'cover-preserve-aspect',x:(w-img.naturalWidth*fitScale)/2,y:(h-img.naturalHeight*fitScale)/2,width:img.naturalWidth*fitScale,height:img.naturalHeight*fitScale};
      c.drawImage(img,fit.x,fit.y,fit.width,fit.height);
      const trainer=r._getTrainerOverworldSprite('emerald','down',false),foot={x:trainerFoot[0],y:trainerFoot[1]};if(!trainer?.img?.complete)throw new Error('Actual current trainer source is not ready');
      c.save();c.translate(foot.x,foot.y);c.scale(baseZoom,baseZoom);
      // Same contact-shadow construction and frame geometry as updateWorld.
      c.save();c.translate(0,3);c.scale(1,6/22);const shadow=c.createRadialGradient(0,0,2.2,0,0,22);shadow.addColorStop(0,'rgba(20,29,27,.28)');shadow.addColorStop(.55,'rgba(20,29,27,.168)');shadow.addColorStop(1,'rgba(20,29,27,0)');c.fillStyle=shadow;c.fillRect(-22,-22,44,44);c.restore();
      const frame=trainer.drawHeight||115;if(trainer.flipX)c.scale(-1,1);c.drawImage(trainer.img,trainer.sx,trainer.sy,trainer.sw,trainer.sh,-frame*.5,-frame*.92,frame,frame);c.restore();
      const mon=structuredClone(g.save.party[0]),pika={x:pokemonFoot[0],y:pokemonFoot[1]};c.save();c.translate(pika.x,pika.y);c.scale(baseZoom,baseZoom);r._drawFollowerPokemon(c,mon,{x:0,z:0,facing:'down'},false,0,0);c.restore();c.restore();
      const label=document.createElement('aside');label.textContent=`方向比較 · 概念＋現有角色 · 非可玩／未驗收 · 全場景鏡頭${zoom.toFixed(2)}`;label.style.cssText='position:fixed;z-index:250;bottom:8px;left:50%;transform:translateX(-50%);padding:5px 10px;background:#f4e7bf;color:#253f37;font:600 11px sans-serif;white-space:nowrap;border:1px solid #4b6250;pointer-events:none';document.body.append(label);
      const screen=p=>({x:anchor.x+(p.x-anchor.x)*factor,y:anchor.y+(p.y-anchor.y)*factor});
      return{kind:'direction-comparison-NOT-PLAYABLE',viewport:setting,uniformCameraFactor:factor,cameraAnchor:anchor,sourceConcept:[img.naturalWidth,img.naturalHeight],conceptFit:fit,environmentDevicePixelsPerSourcePixel:fitScale*factor*dpr,
        trainer:{avatar:'emerald',source:trainer.img.src,cell:[trainer.sx,trainer.sy,trainer.sw,trainer.sh],logicalDrawHeight:frame,displayFrameHeight:frame*zoom,baseFoot:foot,displayFoot:screen(foot),flipX:Boolean(trainer.flipX)},
        pokemon:{species:'pikachu',candidate:r.artPokemonTrial,logicalDrawSize:78*.88,displayFrameSize:78*.88*zoom,baseFoot:pika,displayFoot:screen(pika)},
        scalePolicy:'One uniform world/camera transform; no per-character, per-facing or per-frame fitting'};
    },{concept,setting,trainerFoot,pokemonFoot});
    const file=`direction-actual-actors-${width}x${height}-zoom${zoom.toFixed(2)}-dpr${dpr}.png`;await page.screenshot({path:path.join(dir,file)});records.push({...record,sourcePath:source,file,errors,savePosts:posts,visualAcceptance:false});await page.close();
  }await fs.writeFile(path.join(dir,'manifest.json'),JSON.stringify(records,null,2));return records;
  }finally{await browser.close();}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  if(!process.argv[2]||!process.argv[3])throw new Error('Usage: node scripts/map-art-direction-overlay.mjs SOURCE.png OUTPUT_DIRECTORY');
  const records=await captureMapDirectionOverlay({sourcePath:process.argv[2],outputDir:process.argv[3]});
  console.log(JSON.stringify(records.map(r=>({file:r.file,zoom:r.viewport.zoom,uniformFactor:r.uniformCameraFactor,trainerFrame:r.trainer.displayFrameHeight,pokemonFrame:r.pokemon.displayFrameSize,errors:r.errors,savePosts:r.savePosts}))));
}
