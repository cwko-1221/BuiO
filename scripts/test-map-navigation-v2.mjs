import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {MAP_ZONES} from '../pokemon-rpg-app/src/data/world.mjs';
const dir='artifacts/pokemon-rpg-art-overhaul/map-navigation-v2';await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true}),context=await browser.newContext({viewport:{width:1440,height:900}}),page=await context.newPage();
const errors=[],missing=[],posts=[],measurements=[];
page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)missing.push({url:r.url(),status:r.status()})});page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/pokemon-rpg/save'))posts.push(r.url())});
async function position(zone,x,z){await page.evaluate(({zone,x,z})=>{const g=window.__POKEMON_RPG__;g.save.position={zone,x,z,facing:'down'};g.clickTarget=null;g.clearFeedback();g.syncRendererWithSave(true);g.renderUI(true);},{zone,x,z});await page.waitForTimeout(450);}
try{
  await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview',{waitUntil:'networkidle'});await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();await page.waitForTimeout(500);
  const backup=await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup'));
  await position('dawnleaf',-7,1);await page.screenshot({path:dir+'/town-npc-desktop.png'});
  const npcGeometry=await page.evaluate(async()=>{
    const calls=[],original=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(image,...args){if(image?.src?.includes('/assets/npcs/'))calls.push({src:image.src.split('/').pop(),args});return original.call(this,image,...args)};
    try{await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));}finally{CanvasRenderingContext2D.prototype.drawImage=original;}
    return calls;
  });
  assert.ok(npcGeometry.length>=2,'At least two live NPCs are checked');
  for(const {src,args}of npcGeometry){assert.equal(args.length,8,`${src}: draw the alpha-bounded source`);assert.ok(Math.abs(args[2]/args[3]-args[6]/args[7])<1e-8,`${src}: preserve body aspect ratio`);assert.equal(args[7],110,`${src}: consistent adult body height`);}
  await page.getByTestId('open-map-btn').click();await page.getByTestId('illustrated-world-atlas').waitFor();await page.waitForFunction(()=>[...document.querySelectorAll('.atlas-illustration img')].every(i=>i.complete&&i.naturalWidth>0));
  assert.equal(await page.locator('.atlas-pin').count(),Object.keys(MAP_ZONES).length);
  await page.screenshot({path:dir+'/world-atlas-desktop.png'});
  for(const id of Object.keys(MAP_ZONES)){
    await page.locator(`.atlas-regions [data-zone-id="${id}"]`).click();await page.locator('#rpg-fullmap-canvas').waitFor();await page.waitForTimeout(250);await page.screenshot({path:dir+`/survey-${id}.png`});
    if(process.argv.includes('--guides')){const data=await page.locator('#rpg-fullmap-canvas').evaluate(c=>c.toDataURL('image/png').split(',')[1]);await fs.writeFile(dir+`/guide-${id}.png`,Buffer.from(data,'base64'));}
  }
  await page.getByTestId('close-modal-btn').click();
  for(const [zone,x,z]of [['dawnleaf',0,6],['meadow',0,6],['coast',0,13],['canyon',-20,6],['twilight',0,15],['mosswood',0,0]]){
    await position(zone,x,z);await page.screenshot({path:dir+`/world-${zone}.png`});
    measurements.push(await page.evaluate(()=>{const r=window.__POKEMON_RPG__.renderer;return{zone:r.activeZoneId,cacheBytes:r.terrainChunkBytes,zoom:r.zoom,dpr:r.dpr}}));
  }
  await page.setViewportSize({width:390,height:844});await position('dawnleaf',-7,1);await page.screenshot({path:dir+'/town-phone.png'});
  await page.getByTestId('open-map-btn').click();await page.getByTestId('illustrated-world-atlas').waitFor();await page.waitForTimeout(200);await page.screenshot({path:dir+'/world-atlas-phone.png'});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.locator('.atlas-pin[data-zone-id="mosswood"]').click();await page.waitForTimeout(300);await page.screenshot({path:dir+'/survey-phone.png'});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.getByRole('button',{name:'放大區域地圖'}).click();await page.getByRole('button',{name:'放大區域地圖'}).click();
  const zoom=await page.locator('.atlas-sheet').evaluate(e=>({width:e.clientWidth,scrollWidth:e.scrollWidth,height:e.clientHeight,scrollHeight:e.scrollHeight}));
  assert.ok(zoom.scrollWidth>zoom.width*1.8,'200% survey can pan horizontally');assert.ok(zoom.scrollHeight>zoom.height,'200% survey can pan vertically');
  await page.locator('.atlas-sheet').evaluate(e=>{e.scrollLeft=120;e.scrollTop=160});await page.screenshot({path:dir+'/survey-phone-zoom.png'});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.getByTestId('close-modal-btn').click();await page.keyboard.press('m');await page.getByTestId('map-modal').waitFor();await page.keyboard.press('Escape');await page.getByTestId('map-modal').waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup')),backup);
  assert.deepEqual(errors,[]);assert.deepEqual(missing,[]);assert.deepEqual(posts,[]);
  const result={passed:true,regions:Object.keys(MAP_ZONES),measurements,npcGeometry,zoom,backupUnchanged:true,errors,missing,posts};await fs.writeFile(dir+'/result.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await browser.close()}
