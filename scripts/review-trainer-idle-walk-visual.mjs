import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';
const dir=path.resolve('artifacts/pokemon-rpg-art-overhaul/trainer-idle-walk-size-review');
await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:960,height:600}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 for(const avatar of ['emerald','azure','violet']){
  await page.goto(`http://127.0.0.1:3188/pokemon-rpg/preview?walk-trial=${avatar}-video-walk-v1`,{waitUntil:'networkidle'});
  await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
  await page.evaluate(()=>{const g=window.__POKEMON_RPG__;g.save.followers=[];g.clickTarget=null;g.clearFeedback();g.syncRendererWithSave(true)});
  const composites=[];
  for(const [idx,[facing,key]] of [['down','s'],['up','w'],['left','a'],['right','d']].entries()){
   await page.evaluate(facing=>{const g=window.__POKEMON_RPG__;g.save.position={zone:'dawnleaf',x:0,z:12,facing};g.syncRendererWithSave(true);},facing);
   await page.waitForTimeout(300);
   const idle=await page.screenshot();
   await page.keyboard.down(key);await page.waitForTimeout(500);const moving=await page.screenshot();await page.keyboard.up(key);
   for(const [state,bytes,x] of [['idle',idle,0],['walk',moving,150]]){
    const cropped=await sharp(bytes).extract({left:405,top:225,width:150,height:150}).png().toBuffer();
    await fs.writeFile(path.join(dir,`${avatar}-${facing}-${state}.png`),cropped);
    composites.push({input:cropped,left:x,top:idx*150});
   }
  }
  await sharp({create:{width:300,height:600,channels:4,background:'#ffffff'}}).composite(composites).png().toFile(path.join(dir,`${avatar}-comparison.png`));
 }
 if(errors.length)throw new Error(errors.join('; '));
 console.log(`Native game screenshots; left idle, right walking; rows down/up/left/right. ${dir}`);
}finally{await browser.close()}
