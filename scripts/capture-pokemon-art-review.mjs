import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { MAP_ZONES } from '../pokemon-rpg-app/src/data/world.mjs';

// Visual evidence only. The full gameplay regression lives in the live test.
const base='http://127.0.0.1:3188';
const dir=path.resolve(process.argv[2] || 'artifacts/pokemon-rpg-art-overhaul/world-review-current');
await fs.mkdir(dir,{recursive:true});
assert.equal((await fetch(`${base}/health/live`)).ok,true,'Reuse the isolated art-review fixture server');
const browser=await chromium.launch({headless:true});
try {
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`${base}/pokemon-rpg/preview`,{waitUntil:'networkidle'});
  await page.getByTestId('continue-game-btn').click();
  await page.getByTestId('overworld-hud').waitFor();
  await page.evaluate(()=>document.fonts.ready);
  const manifest={capturedAt:new Date().toISOString(),kind:'visual-evidence-only',scripts:await page.locator('script[src]').evaluateAll(nodes=>nodes.map(n=>n.src)),views:[]};
  const maps=Object.values(MAP_ZONES).filter(map=>!process.argv[3] || map.id===process.argv[3]);
  assert.ok(maps.length,'Requested capture region exists');
  for(const map of maps) {
    const points=[{nameZh:'中心',x:4,z:6},...(map.districts || [])];
    for(let i=0;i<points.length;i++) {
      const point=points[i];
      await page.evaluate(({id,x,z})=>{
        const g=window.__POKEMON_RPG__;g.save.position={zone:id,x,z,facing:'down'};
        g.clickTarget=null;g.clearFeedback();g.syncRendererWithSave(true);g.renderUI(true);
      },{id:map.id,x:point.x,z:point.z});
      await page.waitForTimeout(550);
      const filename=`world-${map.id}-${i}.png`;
      await page.screenshot({path:path.join(dir,filename)});
      manifest.views.push({zone:map.id,...point,filename});
    }
  }
  await page.getByTestId('open-map-btn').click();
  for(const id of Object.keys(MAP_ZONES)) {
    await page.click(`[data-action="select-map-zone"][data-zone-id="${id}"]`);
    await page.screenshot({path:path.join(dir,`atlas-${id}.png`)});
  }
  for(const viewport of [{width:390,height:844},{width:844,height:390}]) {
    await page.setViewportSize(viewport);await page.waitForTimeout(180);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Atlas must fit viewport width');
    await page.screenshot({path:path.join(dir,`atlas-${viewport.width}x${viewport.height}.png`)});
  }
  assert.deepEqual(errors,[],'Art review build must not throw browser errors');
  await fs.writeFile(path.join(dir,'capture-manifest.json'),JSON.stringify(manifest,null,2));
  console.log(`${manifest.views.length} world views and seven atlas views captured; visual acceptance remains with the critic.`);
} finally {await browser.close();}
