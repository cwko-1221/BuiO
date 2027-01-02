import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const dir=path.resolve('artifacts/pokemon-rpg-art-overhaul/mosswood-live-round-23');
await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:960,height:600}}),errors=[],writes=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('response',r=>{if(r.url().includes('/pokemon-rpg/assets/')&&r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/pokemon-rpg/save'))writes.push(r.url());});
try {
  await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview',{waitUntil:'networkidle'});
  await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
  await page.evaluate(()=>{const g=window.__POKEMON_RPG__;g.save.position={zone:'meadow',x:53,z:0,facing:'right'};g.save.followers=[];g.syncRendererWithSave(true);});
  await page.keyboard.down('d');await page.waitForFunction(()=>window.__POKEMON_RPG__.save.position.zone==='mosswood',null,{timeout:8000});await page.keyboard.up('d');
  await page.waitForTimeout(1300);await page.screenshot({path:path.join(dir,'forest-arrival.png')});
  const arrival=await page.evaluate(()=>({...window.__POKEMON_RPG__.save.position}));
  assert.equal(arrival.zone,'mosswood');assert.equal(await page.getByTestId('hud-zone-name').textContent(),'苔影森林');
  await page.getByTestId('open-map-btn').click();
  assert.equal(await page.locator('[data-action="select-map-zone"]').count(),6);
  await page.click('[data-action="select-map-zone"][data-zone-id="mosswood"]');
  await page.screenshot({path:path.join(dir,'forest-atlas.png')});
  await page.keyboard.press('Escape');
  await page.keyboard.down('a');await page.waitForFunction(()=>window.__POKEMON_RPG__.save.position.zone==='meadow',null,{timeout:8000});await page.keyboard.up('a');
  await page.waitForTimeout(200);const returned=await page.evaluate(()=>({...window.__POKEMON_RPG__.save.position}));
  assert.equal(returned.zone,'meadow');
  await page.screenshot({path:path.join(dir,'return-to-meadow.png')});
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  await fs.writeFile(path.join(dir,'result.json'),JSON.stringify({arrival,returned,errors,writes,visualAcceptance:false},null,2));
  console.log('Actual keyboard crossings enter and leave the sixth region; HUD and six-region atlas agree. No missing assets, page errors or save writes.');
} finally {await browser.close();}
