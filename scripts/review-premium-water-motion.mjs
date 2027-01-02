import fs from 'node:fs/promises';
import {chromium} from 'playwright';
const dir='artifacts/pokemon-rpg-art-overhaul/premium-crossing-v1/water-motion-review';await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1100,height:760},recordVideo:{dir,size:{width:1100,height:760}}}),errors=[],posts=[];
page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/pokemon-rpg/save'))posts.push(r.url())});
try{
 await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview?world-trial=premium-crossing-v1&walk-trial=emerald-video-walk-v1',{waitUntil:'networkidle'});
 await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
 await page.evaluate(()=>{const g=window.__POKEMON_RPG__;g.save.position={zone:'mosswood',x:1,z:4.5,facing:'down'};g.syncRendererWithSave(true)});
 await page.waitForTimeout(2200);await page.screenshot({path:dir+'/t0.png'});await page.waitForTimeout(1500);await page.screenshot({path:dir+'/t1.png'});await page.waitForTimeout(1000);
 if(errors.length||posts.length)throw Error(JSON.stringify({errors,posts}));
 console.log(JSON.stringify({errors,posts,directory:dir}));
}finally{await page.context().close();await browser.close()}
