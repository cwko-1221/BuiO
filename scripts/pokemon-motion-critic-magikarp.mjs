import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {chromium} from 'playwright';

const folder=path.resolve('artifacts/pokemon-rpg-art-overhaul/magikarp-full-swim-v1/independent-motion-review');
await fs.mkdir(folder,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:960,height:600},recordVideo:{dir:folder,size:{width:960,height:600}}});
const page=await context.newPage(),errors=[],posts=[],results=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/pokemon-rpg/save'))posts.push(r.url());});
try{
 await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview?pokemon-trial=magikarp-v1',{waitUntil:'networkidle'});
 await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
 const backup=await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup'));
 const build=await page.evaluate(()=>[...document.scripts].map(s=>s.src).find(s=>s.includes('/assets/index-')));
 await page.evaluate(()=>{
  const g=window.__POKEMON_RPG__,r=g.renderer;g.save.trainer.avatarId='emerald';g.syncRendererWithSave(true);
  r._motionCaptures=[];r._motionTrace=[];r._motionCounts={};r._motionLastKey=null;r._criticCadence=1;
  const get=r._getFollowerOverworldSprite;
  r._getFollowerOverworldSprite=function(mon,facing,moving,index){
   const sprite=get.call(this,mon,facing,moving,index);
   if(mon.speciesId==='magikarp'&&sprite)this._motionSprite={facing,moving,sx:sprite.sx,sy:sprite.sy,flipX:sprite.flipX,src:sprite.img.src};
   return sprite;
  };
  const draw=r._drawFollowerPokemon;
  r._drawFollowerPokemon=function(ctx,mon,pos,moving,t,index){
   const result=draw.call(this,ctx,mon,pos,moving,t,index),s=this._motionSprite;
   if(mon.speciesId==='magikarp'&&s){
    const cadence=this._criticCadence,dir=s.facing,id=cadence+':'+dir,key=id+':'+s.sx+':'+moving;
    const m=ctx.getTransform(),wx=pos.x*58,wz=pos.z*48,cx=m.a*wx+m.c*wz+m.e,cy=m.b*wx+m.d*wz+m.f;
    if(key!==this._motionLastKey){
     this._motionLastKey=key;
     const item={...s,cadence,frame:s.sx/256,time:performance.now(),distance:this.walkDistance,world:{x:pos.x,z:pos.z},root:[cx,cy],player:{...g.save.position}};
     this._motionTrace.push(item);
     if(moving&&(this._motionCounts[id]||0)<24){
      this._motionCounts[id]=(this._motionCounts[id]||0)+1;
      queueMicrotask(()=>{const c=document.createElement('canvas');c.width=160;c.height=120;c.getContext('2d').drawImage(ctx.canvas,Math.round(cx-80),Math.round(cy-86),160,120,0,0,160,120);this._motionCaptures.push({...item,image:c.toDataURL('image/png')});});
     }
    }
   }
   return result;
  };
 });
 await page.waitForTimeout(400);
 for(const cadence of [1,1.6]){
  await page.evaluate(c=>{const r=window.__POKEMON_RPG__.renderer;r.artPokemonTrial.strideWorld=c;r._criticCadence=c;r._motionLastKey=null;},cadence);
  for(const [facing,key,x,z]of [['down','s',4.4,10],['up','w',4.4,18],['left','a',6,17],['right','d',-6,17]]){
   await page.evaluate(({facing,x,z})=>{const g=window.__POKEMON_RPG__;g.save.position={zone:'dawnleaf',x,z,facing};g.clickTarget=null;g.clearFeedback();g.syncRendererWithSave(true);g.renderer._motionLastKey=null;},{facing,x,z});
   await page.waitForTimeout(180);await page.screenshot({path:path.join(folder,`stride${cadence}-${facing}-idle-before.png`)});
   await page.keyboard.down(key);
   try{await page.waitForFunction(({cadence,facing})=>(window.__POKEMON_RPG__.renderer._motionCounts[cadence+':'+facing]||0)>=24,{cadence,facing},{timeout:10000});}
   finally{await page.keyboard.up(key);}
   await page.waitForTimeout(180);await page.screenshot({path:path.join(folder,`stride${cadence}-${facing}-idle-after.png`)});
  }
 }
 const captures=await page.evaluate(()=>window.__POKEMON_RPG__.renderer._motionCaptures);
 const trace=await page.evaluate(()=>window.__POKEMON_RPG__.renderer._motionTrace);
 for(const cadence of [1,1.6])for(const facing of ['down','up','left','right']){
  const frames=captures.filter(f=>f.cadence===cadence&&f.facing===facing),composites=[];
  assert.equal(frames.length,24);assert.equal(new Set(frames.map(f=>f.frame)).size,8);
  assert.ok(frames.every(f=>f.flipX===(facing==='left')));
  for(let i=0;i<frames.length;i++){
   const bytes=Buffer.from(frames[i].image.split(',')[1],'base64');
   await fs.writeFile(path.join(folder,`stride${cadence}-${facing}-${String(i).padStart(2,'0')}-f${frames[i].frame}.png`),bytes);
   composites.push({input:bytes,left:i%8*160,top:Math.floor(i/8)*120});delete frames[i].image;
  }
  await sharp({create:{width:1280,height:360,channels:3,background:'#173943'}}).composite(composites).png().toFile(path.join(folder,`stride${cadence}-${facing}-chronology-native.png`));
  const intervals=frames.slice(1).map((f,i)=>(f.time-frames[i].time)/1000);
  results.push({cadence,facing,phases:frames.map(f=>f.frame),meanPhaseSeconds:intervals.reduce((a,b)=>a+b)/intervals.length,
   meanCycleSeconds:intervals.reduce((a,b)=>a+b)/intervals.length*8,worldStart:frames[0].world,worldEnd:frames.at(-1).world});
 }
 // Continuous turn/stop/start route, using real keys rather than selecting rows.
 await page.evaluate(()=>{const g=window.__POKEMON_RPG__;g.save.position={zone:'dawnleaf',x:4.4,z:13,facing:'down'};g.syncRendererWithSave(true);});
 for(const [key,ms]of [['s',700],['d',700],['w',700],['a',700]]){await page.keyboard.down(key);await page.waitForTimeout(ms);await page.keyboard.up(key);await page.waitForTimeout(250);}
 await page.screenshot({path:path.join(folder,'stride1.6-turn-loop-stopped.png')});
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(200);
 await page.keyboard.down('s');await page.waitForTimeout(450);await page.screenshot({path:path.join(folder,'phone-moving-stride1.6.png')});await page.keyboard.up('s');
 await page.screenshot({path:path.join(folder,'phone-stopped-stride1.6.png')});
 await page.evaluate(()=>window.__POKEMON_RPG__.persistSave(false));
 assert.equal(await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup')),backup);assert.deepEqual(errors,[]);assert.deepEqual(posts,[]);
 await fs.writeFile(path.join(folder,'capture-data.json'),JSON.stringify({scope:'Independent Magikarp source/native locomotion review, not whole-game approval',build,results,captures,trace,errors,savePosts:posts,backupUnchanged:true,registryWritten:false,visualAcceptance:false},null,2));
 console.log('Independent192 native phase-change crops, four directions/two cadences, true turn/stop/start route and phone captured. No errors/save writes.');
}catch(error){
 await fs.writeFile(path.join(folder,'capture-failure.json'),JSON.stringify({error:String(error),errors,posts},null,2));
 await page.screenshot({path:path.join(folder,'capture-failure.png')});throw error;
}finally{const video=page.video();await context.close();if(video)await fs.writeFile(path.join(folder,'video-path.txt'),await video.path());await browser.close();}
