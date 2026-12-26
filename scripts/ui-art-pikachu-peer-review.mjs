import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {chromium} from 'playwright';
const species=process.argv[2]||'pikachu',trial=species==='squirtle'?'squirtle-v4':'pikachu-v2',candidate=species==='squirtle'?'squirtle-full-walk-v4':'pikachu-full-walk-v2';
const dir=path.resolve(`artifacts/pokemon-rpg-art-overhaul/${candidate}/peer-review-ui`);
await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:960,height:600},deviceScaleFactor:1,recordVideo:{dir,size:{width:960,height:600}}});
const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto(`http://127.0.0.1:3188/pokemon-rpg/preview?pokemon-trial=${trial}`,{waitUntil:'networkidle'});
 await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
 await page.evaluate(species=>{
  const r=window.__POKEMON_RPG__.renderer;r._peerCaptures=[];r._peerDirection=null;r._peerSpecies=species;
  const original=r._drawFollowerPokemon;
  r._drawFollowerPokemon=function(ctx,mon,position,moving,tSec,index){
   original.call(this,ctx,mon,position,moving,tSec,index);
   if(mon.speciesId!==this._peerSpecies||!this._peerDirection)return;
   const f=this._getFollowerOverworldSprite(mon,position.facing,moving,index);
   const previous=this._peerCaptures.at(-1),phase=f.sx/256;
   if(previous?.direction===this._peerDirection&&previous.phase===phase&&previous.moving===moving)return;
   if(this._peerCaptures.filter(c=>c.direction===this._peerDirection&&c.moving).length>=18&&moving)return;
   const m=ctx.getTransform(),root=m.transformPoint(new DOMPoint(position.x*58,position.z*48));
   const crop=document.createElement('canvas');crop.width=160;crop.height=120;
   crop.getContext('2d').drawImage(ctx.canvas,Math.round(root.x)-80,Math.round(root.y)-90,160,120,0,0,160,120);
   this._peerCaptures.push({direction:this._peerDirection,facing:position.facing,moving,phase,time:performance.now(),world:{...position},root:{x:root.x,y:root.y},png:crop.toDataURL('image/png')});
  };
 },species);
 for(const [direction,key,x,z]of [['down','s',0,9],['up','w',0,20],['right','d',-7,10],['left','a',7,10]]){
  await page.evaluate(({direction,x,z})=>{const g=window.__POKEMON_RPG__;g.save.position={zone:'dawnleaf',x,z,facing:direction};g.clickTarget=null;g.clearFeedback();g.syncRendererWithSave(true);g.renderer._peerDirection=direction;},{direction,x,z});
  await page.waitForTimeout(250);await page.keyboard.down(key);await page.waitForTimeout(1900);await page.keyboard.up(key);await page.waitForTimeout(450);
  await page.screenshot({path:path.join(dir,`${direction}-after.png`)});
 }
 const captures=await page.evaluate(()=>window.__POKEMON_RPG__.renderer._peerCaptures);
 for(const direction of ['down','up','right','left']){
  const items=captures.filter(c=>c.direction===direction),cells=[];
  for(let i=0;i<items.length;i++){
   const {png,...data}=items[i],name=`${direction}-${String(i).padStart(2,'0')}-f${data.phase}-${data.moving?'move':'idle'}.png`;
   await fs.writeFile(path.join(dir,name),Buffer.from(png.split(',')[1],'base64'));
   const x=i%8*160,y=Math.floor(i/8)*142;
   cells.push({input:Buffer.from(png.split(',')[1],'base64'),left:x,top:y+22});
   cells.push({input:Buffer.from(`<svg width="160" height="22"><rect width="100%" height="100%" fill="#efe6d0"/><text x="4" y="15" font-family="Arial" font-size="10">${i} f${data.phase} ${data.moving?'move':'idle'} ${Math.round(data.time-items[0].time)}ms</text></svg>`),left:x,top:y});
  }
  await sharp({create:{width:1280,height:Math.ceil(items.length/8)*142,channels:3,background:'#173542'}}).composite(cells).png().toFile(path.join(dir,`${direction}-chronology-native.png`));
 }
 await fs.writeFile(path.join(dir,'capture-data.json'),JSON.stringify({errors,captures:captures.map(({png,...data})=>data)},null,2));
 console.log(`Captured ${captures.length} actual keyboard-driven native follower crops, ${errors.length} browser errors.`);
}finally{const video=page.video();await context.close();if(video)await fs.writeFile(path.join(dir,'video-path.txt'),await video.path());await browser.close();}
