import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {chromium} from 'playwright';
const species=process.argv[2];
assert(['haunter','lapras'].includes(species));
const version=Number(process.argv[3]||1);
assert(version===1||(species==='lapras'&&version===2));
const id=species+'-full-'+(species==='haunter'?'hover':'swim')+'-v'+version;
const folder=path.resolve('artifacts/pokemon-rpg-art-overhaul/'+id+'/author-native-review');
await fs.mkdir(folder,{recursive:true});
const atlas={id:species+'-v'+version+'-author-fixture',speciesId:species,src:'/pokemon-rpg/assets/overhaul/pokemon/'+id+'-diagnostic.webp',columns:8,frameCount:8,cellWidth:256,cellHeight:256,directions:['down','up','right'],mirrorLeft:true,strideWorld:1,fps:8,idleFrame:1};
const browser=await chromium.launch({headless:true}),context=await browser.newContext({viewport:{width:960,height:600},recordVideo:{dir:folder,size:{width:960,height:600}}}),page=await context.newPage();
const errors=[],posts=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/pokemon-rpg/save'))posts.push(r.url());});
try{
 // The isolated server serves a built bundle. Supply this newly authored
 // diagnostic file to this browser context only; no build or product mutation.
 await page.route('**'+atlas.src,route=>route.fulfill({path:path.resolve('pokemon-rpg-app/public/assets/overhaul/pokemon/'+id+'-diagnostic.webp'),contentType:'image/webp'}));
 await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview?pokemon-trial=pikachu-v2',{waitUntil:'networkidle'});
 await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
 const backup=await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup'));
 await page.evaluate(atlas=>{
  const species=atlas.speciesId;
  const g=window.__POKEMON_RPG__;g.pokemonArtTrial=atlas;g._pokemonTrialPrepared=false;g.renderer.artPokemonTrial=atlas;g.syncRendererWithSave(true);
  const r=g.renderer;r._magiCaptures=[];r._magiTrace=[];r._magiDirectionCounts={};r._magiLastKey=null;
  const get=r._getFollowerOverworldSprite;r._getFollowerOverworldSprite=function(mon,facing,moving,index){const value=get.call(this,mon,facing,moving,index);if(mon.speciesId===species&&value){this._magiLastSprite={facing,moving,sx:value.sx,sy:value.sy,flipX:value.flipX,src:value.img.src};this._magiTrace.push({...this._magiLastSprite,distance:this.walkDistance,time:performance.now()});}return value;};
  const draw=r._drawFollowerPokemon;r._drawFollowerPokemon=function(ctx,mon,pos,moving,t,index){
   const result=draw.call(this,ctx,mon,pos,moving,t,index),sprite=this._magiLastSprite;
   if(mon.speciesId===species&&moving&&sprite){
    const key=sprite.facing+':'+sprite.sx,dir=sprite.facing;
    if(key!==this._magiLastKey&&(this._magiDirectionCounts[dir]||0)<20){
     this._magiLastKey=key;this._magiDirectionCounts[dir]=(this._magiDirectionCounts[dir]||0)+1;
     const m=ctx.getTransform(),wx=pos.x*58,wz=pos.z*48,cx=m.a*wx+m.c*wz+m.e,cy=m.b*wx+m.d*wz+m.f;
     const capture={...sprite,time:performance.now(),world:{x:pos.x,z:pos.z},distance:this.walkDistance,root:[cx,cy],transform:[m.a,m.b,m.c,m.d,m.e,m.f]};
     queueMicrotask(()=>{const canvas=document.createElement('canvas');canvas.width=160;canvas.height=120;canvas.getContext('2d').drawImage(ctx.canvas,Math.round(cx-80),Math.round(cy-86),160,120,0,0,160,120);capture.image=canvas.toDataURL('image/png');this._magiCaptures.push(capture);});
    }
   }
   return result;
  };
 },atlas);
 await page.waitForTimeout(350);
 assert.deepEqual(await page.evaluate(()=>window.__POKEMON_RPG__.renderer.followers.map(x=>x.speciesId)),[species]);
 for(const [facing,key,x,z]of [['down','s',0,10],['up','w',0,18],['left','a',6,10],['right','d',-6,10]]){
  await page.evaluate(({facing,x,z})=>{const g=window.__POKEMON_RPG__;g.save.position={zone:'dawnleaf',x,z,facing};g.clickTarget=null;g.clearFeedback();g.syncRendererWithSave(true);g.renderer._magiLastKey=null;},{facing,x,z});
  await page.waitForTimeout(150);await page.keyboard.down(key);
  await page.waitForFunction(facing=>(window.__POKEMON_RPG__.renderer._magiDirectionCounts[facing]||0)>=20,facing,{timeout:8000});
  await page.keyboard.up(key);await page.waitForTimeout(180);await page.screenshot({path:path.join(folder,facing+'-after-full.png')});
 }
 const captures=await page.evaluate(()=>window.__POKEMON_RPG__.renderer._magiCaptures),trace=await page.evaluate(()=>window.__POKEMON_RPG__.renderer._magiTrace);
 for(const direction of ['down','up','left','right']){
  const frames=captures.filter(x=>x.facing===direction);assert.equal(frames.length,20);assert.equal(new Set(frames.map(x=>x.sx)).size,8);
  const composites=[];
  for(let i=0;i<frames.length;i++){const bytes=Buffer.from(frames[i].image.split(',')[1],'base64'),file=path.join(folder,direction+'-'+String(i).padStart(2,'0')+'.png');await fs.writeFile(file,bytes);composites.push({input:bytes,left:i%10*160,top:Math.floor(i/10)*120});delete frames[i].image;}
  await sharp({create:{width:1600,height:240,channels:3,background:'#173943'}}).composite(composites).png().toFile(path.join(folder,direction+'-chronology-native.png'));
 }
 await page.evaluate(()=>window.__POKEMON_RPG__.persistSave(false));
 assert.equal(await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup')),backup);assert.deepEqual(posts,[]);assert.deepEqual(errors,[]);
 await fs.writeFile(path.join(folder,'capture.json'),JSON.stringify({scope:'Pokemon author self-review, actual WASD in existing no-save preview; temporary browser-memory fixture only',atlas,captures,trace,errors,savePosts:posts,registryWritten:false,visualAcceptance:false},null,2));
 console.log(species+': Captured80 actual WASD phase-change native crops, four chronologies and video; no save writes, no accepted claim');
}catch(error){
 await page.screenshot({path:path.join(folder,'incomplete-debug.png')});
 const debug=await page.evaluate(()=>{const g=window.__POKEMON_RPG__,r=g?.renderer;return {position:g?.save.position,followers:r?.followers,counts:r?._magiDirectionCounts,last:r?._magiLastSprite,trace:r?._magiTrace?.slice(-12),trial:r?.artPokemonTrial,walkDistance:r?.walkDistance};});
 await fs.writeFile(path.join(folder,'incomplete-debug.json'),JSON.stringify({error:String(error),debug,errors,savePosts:posts},null,2));
 console.error(JSON.stringify(debug));throw error;
}finally{const video=page.video();await context.close();if(video)await fs.writeFile(path.join(folder,'video-path.txt'),await video.path());await browser.close();}
