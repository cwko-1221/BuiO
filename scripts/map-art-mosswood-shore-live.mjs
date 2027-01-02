import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { isPositionWalkable } from '../pokemon-rpg-app/src/data/world.mjs';
const dir=path.resolve(process.argv[2] || 'artifacts/pokemon-rpg-art-overhaul/mosswood-shore-current');
await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1440,height:900}});
const errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/pokemon-rpg/save'))writes.push(r.url());});
try{
  await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview',{waitUntil:'networkidle'});
  await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
  await page.evaluate(()=>{const g=window.__POKEMON_RPG__;g.save.position={zone:'mosswood',x:-23,z:-10,facing:'up'};g.save.followers=[];g.clickTarget=null;g.syncRendererWithSave(true);g.renderUI(true);});
  await page.waitForTimeout(500);await page.screenshot({path:path.join(dir,'shore-approach.png')});
  await page.keyboard.down('w');await page.waitForTimeout(3000);await page.keyboard.up('w');
  const stopped=await page.evaluate(()=>({...window.__POKEMON_RPG__.save.position}));
  assert.equal(stopped.zone,'mosswood');assert.ok(stopped.z < -12,'The input actually moves toward the pool');
  assert.equal(isPositionWalkable(stopped.x,stopped.z,'mosswood'),true,'The player remains on visible bank');
  assert.equal(isPositionWalkable(stopped.x,stopped.z-.25,'mosswood'),false,'The next walking step is blocked by actual painted water');
  await page.screenshot({path:path.join(dir,'stopped-at-painted-water.png')});
  await page.keyboard.down('d');await page.waitForTimeout(1300);await page.keyboard.up('d');
  const around=await page.evaluate(()=>({...window.__POKEMON_RPG__.save.position}));
  assert.ok(around.x>stopped.x+2,'The player can turn and walk along the bank');
  await page.screenshot({path:path.join(dir,'walk-along-bank.png')});
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  await fs.writeFile(path.join(dir,'result.json'),JSON.stringify({stopped,around,errors,writes,visualAcceptance:false},null,2));
  console.log('Actual keyboard movement stops at the painted pool and can continue along its bank. No save writes.');
}finally{await browser.close();}
