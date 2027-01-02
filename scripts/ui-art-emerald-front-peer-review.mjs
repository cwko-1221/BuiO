import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {chromium} from 'playwright';
const dir=path.resolve('artifacts/pokemon-rpg-art-overhaul/emerald-full-front-v6/peer-review-ui');
await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:960,height:600},deviceScaleFactor:1,recordVideo:{dir,size:{width:960,height:600}}});
const page=await context.newPage();const errors=[],savePosts=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/pokemon-rpg/save'))savePosts.push(r.url());});
try{
 await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview?walk-trial=emerald-full-front-v6',{waitUntil:'networkidle'});
 await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
 await page.evaluate(()=>{
  const g=window.__POKEMON_RPG__,r=g.renderer;g.save.followers=[];g.save.position={zone:'dawnleaf',x:0,z:10,facing:'down'};g.clickTarget=null;g.clearFeedback();g.syncRendererWithSave(true);r._peerCaptures=[];
  const original=r.updateWorld;
  r.updateWorld=function(args){
   original.call(this,args);if(args.facing!=='down')return;
   const f=this._getTrainerOverworldSprite(this.avatarId,args.facing,args.isMoving),phase=f.sx/256,previous=this._peerCaptures.at(-1);
   if(previous?.phase===phase&&previous.moving===args.isMoving)return;
   if(args.isMoving&&this._peerCaptures.filter(c=>c.moving).length>=26)return;
   const root={x:(args.playerPos.x*58-this.camPx.x)*this.zoom+this.viewW*.5,y:(args.playerPos.z*48-this.camPx.y)*this.zoom+this.viewH*.54};
   const crop=document.createElement('canvas');crop.width=192;crop.height=160;
   crop.getContext('2d').drawImage(this.ctx.canvas,Math.round(root.x)-96,Math.round(root.y)-145,192,160,0,0,192,160);
   this._peerCaptures.push({moving:args.isMoving,phase,time:performance.now(),world:{...args.playerPos},root,drawHeight:f.drawHeight,src:f.img.src,png:crop.toDataURL('image/png')});
  };
 });
 await page.waitForTimeout(350);await page.screenshot({path:path.join(dir,'down-idle-before.png')});
 await page.keyboard.down('s');await page.waitForTimeout(4100);await page.keyboard.up('s');await page.waitForTimeout(500);await page.screenshot({path:path.join(dir,'down-idle-after.png')});
 const captures=await page.evaluate(()=>window.__POKEMON_RPG__.renderer._peerCaptures),cells=[];
 for(let i=0;i<captures.length;i++){
  const {png,...data}=captures[i],filename=`down-${String(i).padStart(2,'0')}-f${data.phase}-${data.moving?'move':'idle'}.png`,x=i%8*192,y=Math.floor(i/8)*182;
  await fs.writeFile(path.join(dir,filename),Buffer.from(png.split(',')[1],'base64'));
  cells.push({input:Buffer.from(png.split(',')[1],'base64'),left:x,top:y+22});
  cells.push({input:Buffer.from(`<svg width="192" height="22"><rect width="100%" height="100%" fill="#efe6d0"/><text x="4" y="15" font-family="Arial" font-size="10">${i} f${data.phase} ${data.moving?'move':'idle'} ${Math.round(data.time-captures[0].time)}ms</text></svg>`),left:x,top:y});
 }
 await sharp({create:{width:1536,height:Math.ceil(captures.length/8)*182,channels:3,background:'#173542'}}).composite(cells).png().toFile(path.join(dir,'down-chronology-native.png'));
 await sharp(path.join(dir,'down-chronology-native.png')).resize({width:3072,kernel:'nearest'}).toFile(path.join(dir,'down-chronology-2x.png'));
 await fs.writeFile(path.join(dir,'capture-data.json'),JSON.stringify({errors,savePosts,captures:captures.map(({png,...data})=>data)},null,2));
 console.log(`Emerald front: ${captures.length} chronological native crops, ${errors.length} errors, ${savePosts.length} save posts. Art verdict pending.`);
}finally{const video=page.video();await context.close();if(video)await fs.writeFile(path.join(dir,'video-path.txt'),await video.path());await browser.close();}
