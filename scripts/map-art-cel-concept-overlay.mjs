import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
const dir=path.resolve('artifacts/pokemon-rpg-art-overhaul/cel-forest-concept-v1-overlay');
await fs.mkdir(dir,{recursive:true});
const concept='data:image/png;base64,'+(await fs.readFile('pokemon-rpg-app/art-sources/overhaul/cel-forest-concept-v1.png')).toString('base64');
const browser=await chromium.launch({headless:true}),records=[];
try{
for(const setting of [{width:960,height:600,deviceScaleFactor:1},{width:1440,height:900,deviceScaleFactor:1},{width:960,height:600,deviceScaleFactor:2}]){
  const page=await browser.newPage({viewport:{width:setting.width,height:setting.height},deviceScaleFactor:setting.deviceScaleFactor}),errors=[],posts=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/pokemon-rpg/save'))posts.push(r.url());});
  await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview?pokemon-trial=pikachu-v2',{waitUntil:'networkidle'});
  await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
  await page.evaluate(()=>{const g=window.__POKEMON_RPG__;g.save.trainer.avatarId='emerald';g.renderer.avatarId='emerald';g.save.position={zone:'mosswood',x:0,z:3,facing:'down'};g.save.party[0].speciesId='pikachu';g.save.followers=[g.save.party[0].uid];g.syncRendererWithSave(true);g.renderUI(true);});
  await page.waitForTimeout(900);
  const record=await page.evaluate(async({concept,setting})=>{
    const g=window.__POKEMON_RPG__,r=g.renderer,img=new Image();img.src=concept;await img.decode();
    const canvas=document.createElement('canvas');canvas.width=setting.width*setting.deviceScaleFactor;canvas.height=setting.height*setting.deviceScaleFactor;
    canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';g.canvasMount.append(canvas);
    const c=canvas.getContext('2d');c.scale(setting.deviceScaleFactor,setting.deviceScaleFactor);c.drawImage(img,0,0,setting.width,setting.height);
    const framing=setting.width/960,zoom=r.zoom,trainer=r._getTrainerOverworldSprite('emerald','down',false),foot={x:435*framing,y:462*framing};
    if(!trainer?.img?.complete)throw new Error('Actual current trainer source is not ready');
    c.save();c.translate(foot.x,foot.y);c.scale(zoom,zoom);
    const shade=c.createRadialGradient(0,3,2,0,3,22);shade.addColorStop(0,'#243a3447');shade.addColorStop(1,'#243a3400');c.save();c.scale(1,6/22);c.fillStyle=shade;c.fillRect(-22,-22,44,44);c.restore();
    const h=trainer.drawHeight||115;if(trainer.flipX)c.scale(-1,1);c.drawImage(trainer.img,trainer.sx,trainer.sy,trainer.sw,trainer.sh,-h*.5,-h*.92,h,h);c.restore();
    const mon=structuredClone(g.save.party[0]),pikaFoot={x:350*framing,y:455*framing};c.save();c.translate(pikaFoot.x,pikaFoot.y);c.scale(zoom,zoom);r._drawFollowerPokemon(c,mon,{x:0,z:0,facing:'down'},false,0,0);c.restore();
    const label=document.createElement('aside');label.textContent='STYLE COMPARISON · 概念場景＋現有角色 · 非可玩畫面／未驗收';label.style.cssText='position:fixed;z-index:200;bottom:8px;left:50%;transform:translateX(-50%);padding:5px 10px;background:#f4e7bf;color:#253f37;font:600 11px sans-serif;white-space:nowrap;border:1px solid #4b6250;pointer-events:none';document.body.append(label);
    return {kind:'concept-with-actual-runtime-sprite-draws-NOT-PLAYABLE',viewport:setting,zoom,trainer:{avatar:'emerald',source:trainer.img.src,cell:[trainer.sx,trainer.sy,trainer.sw,trainer.sh],logicalDrawHeight:h,displayFrameHeight:h*zoom,foot},pokemon:{species:'pikachu',candidate:r.artPokemonTrial,logicalDrawSize:78*.88,displayFrameSize:78*.88*zoom,foot:pikaFoot},sourceConcept:img.naturalWidth+'x'+img.naturalHeight};
  },{concept,setting});
  const file=`concept-actual-actors-${setting.width}x${setting.height}-dpr${setting.deviceScaleFactor}.png`;await page.screenshot({path:path.join(dir,file)});records.push({...record,file,errors,savePosts:posts,visualAcceptance:false});await page.close();
}
await fs.writeFile(path.join(dir,'manifest.json'),JSON.stringify(records,null,2));console.log(JSON.stringify(records.map(r=>({file:r.file,zoom:r.zoom,trainerFrame:r.trainer.displayFrameHeight,pikaFrame:r.pokemon.displayFrameSize,errors:r.errors,posts:r.savePosts}))));
}finally{await browser.close();}
