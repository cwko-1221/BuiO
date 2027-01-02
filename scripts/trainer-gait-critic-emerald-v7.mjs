import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';

const version=process.argv[2] || 'v7';
if(!['v7','v8','v9','v10'].includes(version))throw Error('Known front diagnostic version required');
const reviewFolder=version==='v10'?'independent-review':'independent-gait-review';
const dir=path.resolve(`artifacts/pokemon-rpg-art-overhaul/emerald-full-front-${version}/${reviewFolder}`);
await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:960,height:600},deviceScaleFactor:1,recordVideo:{dir,size:{width:960,height:600}}});
const page=await context.newPage(),errors=[],savePosts=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/pokemon-rpg/save'))savePosts.push(r.url());});
try {
  await page.goto(`http://127.0.0.1:3188/pokemon-rpg/preview?walk-trial=emerald-full-front-${version}`,{waitUntil:'networkidle'});
  await page.getByTestId('continue-game-btn').click();
  await page.getByTestId('overworld-hud').waitFor();
  const backup=await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup'));
  await page.evaluate(()=>{
    const g=window.__POKEMON_RPG__,r=g.renderer;
    g.save.followers=[];g.clearFeedback();g.syncRendererWithSave(true);
    r._gaitCriticCaptures=[];
    const original=r.updateWorld;
    r.updateWorld=function(args){
      original.call(this,args);
      if(!this._gaitCriticSurface||args.facing!=='down')return;
      const f=this._getTrainerOverworldSprite(this.avatarId,args.facing,args.isMoving);
      if(!f?.overhaul)return;
      const phase=f.sx/256,previous=this._gaitCriticCaptures.at(-1);
      if(previous?.surface===this._gaitCriticSurface&&previous.phase===phase&&previous.moving===args.isMoving)return;
      if(args.isMoving&&this._gaitCriticCaptures.filter(c=>c.surface===this._gaitCriticSurface&&c.moving).length>=26)return;
      const root={x:(args.playerPos.x*58-this.camPx.x)*this.zoom+this.viewW*.5,y:(args.playerPos.z*48-this.camPx.y)*this.zoom+this.viewH*.54};
      const crop=document.createElement('canvas');crop.width=192;crop.height=160;
      crop.getContext('2d').drawImage(this.canvas,Math.round(root.x)-96,Math.round(root.y)-145,192,160,0,0,192,160);
      this._gaitCriticCaptures.push({surface:this._gaitCriticSurface,moving:args.isMoving,phase,time:performance.now(),world:{...args.playerPos},root,zoom:this.zoom,distance:this.walkDistance,drawHeight:f.drawHeight,src:f.img.src,png:crop.toDataURL('image/png')});
    };
  });
  for(const [surface,x,z]of [['stone',0,10],['grass',4.4,10]]) {
    await page.evaluate(({surface,x,z})=>{
      const g=window.__POKEMON_RPG__,r=g.renderer;
      r._gaitCriticSurface=null;g.save.position={zone:'dawnleaf',x,z,facing:'down'};
      g.clickTarget=null;g.clearFeedback();g.syncRendererWithSave(true);
      r._gaitCriticSurface=surface;
    },{surface,x,z});
    await page.waitForTimeout(450);
    await page.screenshot({path:path.join(dir,`${surface}-idle-before.png`)});
    await page.keyboard.down('s');await page.waitForTimeout(4200);await page.keyboard.up('s');
    await page.waitForTimeout(450);
    await page.screenshot({path:path.join(dir,`${surface}-idle-after.png`)});
  }
  const captures=await page.evaluate(()=>window.__POKEMON_RPG__.renderer._gaitCriticCaptures);
  for(const surface of ['stone','grass']) {
    const selected=captures.filter(c=>c.surface===surface),cells=[];
    for(let i=0;i<selected.length;i++) {
      const {png,...c}=selected[i],filename=`${surface}-${String(i).padStart(2,'0')}-f${c.phase}-${c.moving?'move':'idle'}.png`;
      const input=Buffer.from(png.split(',')[1],'base64');
      await fs.writeFile(path.join(dir,filename),input);
      cells.push({input,left:i%8*192,top:Math.floor(i/8)*182+22});
      cells.push({input:Buffer.from(`<svg width="192" height="22"><rect width="100%" height="100%" fill="#efe6d0"/><text x="4" y="15" font-family="Arial" font-size="10">${i} f${c.phase} ${c.moving?'move':'idle'} ${Math.round(c.time-selected[0].time)}ms z${c.world.z.toFixed(3)}</text></svg>`),left:i%8*192,top:Math.floor(i/8)*182});
    }
    await sharp({create:{width:1536,height:Math.ceil(selected.length/8)*182,channels:3,background:'#173542'}}).composite(cells).png().toFile(path.join(dir,`${surface}-chronology-native.png`));
    await sharp(path.join(dir,`${surface}-chronology-native.png`)).resize({width:3072,kernel:'nearest'}).png().toFile(path.join(dir,`${surface}-chronology-2x-diagnostic.png`));
  }
  const backupUnchanged=backup===await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup'));
  await fs.writeFile(path.join(dir,'capture-data.json'),JSON.stringify({viewport:[960,600],dpr:1,errors,savePosts,backupUnchanged,captures:captures.map(({png,...c})=>c)},null,2));
  console.log(JSON.stringify({nativeCrops:captures.length,errors,savePosts,backupUnchanged,review:dir}));
} finally {
  const video=page.video();await context.close();
  if(video)await fs.writeFile(path.join(dir,'video-path.txt'),await video.path());
  await browser.close();
}
