import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import sharp from 'sharp';
import {MAP_ZONES} from '../pokemon-rpg-app/src/data/world.mjs';
const dir='artifacts/pokemon-rpg-art-overhaul/mosswood-release-v1';await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1440,height:900}});
const errors=[],missing=[],posts=[];
page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)missing.push(r.url())});page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/pokemon-rpg/save'))posts.push(r.url())});
async function position(zone,x,z,facing='down'){
  await page.evaluate(({zone,x,z,facing})=>{const g=window.__POKEMON_RPG__;g.save.position={zone,x,z,facing};g.clickTarget=null;g.clearFeedback();g.syncRendererWithSave(true);g.renderUI(true)},{zone,x,z,facing});await page.waitForTimeout(450);
}
try{
  // Normal entry, with no world-trial parameter, must contain the new forest.
  await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview',{waitUntil:'networkidle'});await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
  const backup=await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup'));
  await position('dawnleaf',-22,0,'left');await page.screenshot({path:dir+'/town-trail-exit.png'});
  assert.match(await page.evaluate(()=>window.__POKEMON_RPG__.getNearbyInteraction()?.label||''),/沿路前往/);
  await position('meadow',54.8,0,'right');await page.keyboard.down('d');await page.waitForFunction(()=>window.__POKEMON_RPG__.save.position.zone==='mosswood');await page.keyboard.up('d');
  const arrival=await page.evaluate(()=>({...window.__POKEMON_RPG__.save.position}));assert.ok(arrival.x< -28);await page.waitForTimeout(400);await page.screenshot({path:dir+'/forest-arrival.png'});
  await position('mosswood',-3.6,7.25,'up');await page.screenshot({path:dir+'/forest-bridge-desktop.png'});
  await page.getByTestId('open-map-btn').click();await page.getByRole('button',{name:'區域路線',exact:true}).click();await page.waitForTimeout(800);await page.screenshot({path:dir+'/forest-atlas-desktop.png'});
  if(process.argv.includes('--guide')){
    const data=await page.locator('#rpg-fullmap-canvas').evaluate(c=>({data:c.toDataURL().split(',')[1],w:c.width,h:c.height}));
    const b=MAP_ZONES.mosswood.bounds,scale=Math.min((data.w-104)/(b.maxX-b.minX),(data.h-104)/(b.maxZ-b.minZ));
    const width=Math.round((b.maxX-b.minX)*scale),height=Math.round((b.maxZ-b.minZ)*scale),left=Math.round((data.w-width)/2),top=Math.round((data.h-height)/2);
    await sharp(Buffer.from(data.data,'base64')).extract({left,top,width,height}).png().toFile(dir+'/forest-atlas-geometry-guide.png');
  }
  await page.getByTestId('close-modal-btn').click();
  for(const [name,x,z]of [['west-fern-trail',-24,-24],['ancient-tree-ruins',24,-33],['south-lookout',24,32]]){await position('mosswood',x,z);await page.screenshot({path:dir+'/'+name+'.png'});}
  await page.setViewportSize({width:390,height:844});await position('mosswood',-3.6,7.25,'up');await page.screenshot({path:dir+'/forest-bridge-phone.png'});
  await page.getByTestId('open-map-btn').click();await page.getByRole('button',{name:'區域路線',exact:true}).click();await page.waitForTimeout(250);await page.screenshot({path:dir+'/forest-atlas-phone.png'});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.getByTestId('close-modal-btn').click();
  await page.waitForTimeout(900);await position('mosswood',-32.5,0,'left');await page.keyboard.down('a');await page.waitForFunction(()=>window.__POKEMON_RPG__.save.position.zone==='meadow');await page.keyboard.up('a');
  const returned=await page.evaluate(()=>({...window.__POKEMON_RPG__.save.position}));assert.ok(returned.x>50);
  assert.equal(await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup')),backup);assert.deepEqual(errors,[]);assert.deepEqual(missing,[]);assert.deepEqual(posts,[]);
  const result={passed:true,normalWorldEntry:true,arrival,returned,errors,missing,posts,backupUnchanged:true};await fs.writeFile(dir+'/result.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await browser.close()}
