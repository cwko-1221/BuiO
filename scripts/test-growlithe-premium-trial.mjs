import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const url='http://127.0.0.1:3188/pokemon-rpg/preview?world-trial=premium-crossing-v1&pokemon-trial=growlithe-nano-kling-v3';
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:960,height:600}}),errors=[],posts=[],requested=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/pokemon-rpg/save'))posts.push(r.url());requested.push(r.url());});
try {
  await page.goto(url,{waitUntil:'networkidle'});
  await page.getByTestId('continue-game-btn').click();
  await page.getByTestId('overworld-hud').waitFor();
  await page.waitForTimeout(1200);
  const state=await page.evaluate(()=>{const g=window.__POKEMON_RPG__;return {position:g.save.position,party:g.save.party.map(p=>({uid:p.uid,speciesId:p.speciesId})),followers:g.save.followers};});
  assert.equal(state.position.zone,'mosswood');
  assert.ok(state.party.some(p=>p.speciesId==='growlithe'&&state.followers.includes(p.uid)),'Growlithe follows the player');
  assert.ok(requested.some(u=>u.includes('growlithe-nano-kling-v3-trial.webp')),'Growlithe trial atlas requested');
  assert.ok(requested.some(u=>u.includes('premium-bridge')),'Premium bridge requested');
  await page.keyboard.down('d');await page.waitForTimeout(650);await page.keyboard.up('d');
  assert.deepEqual(errors,[]);assert.deepEqual(posts,[]);
  console.log(JSON.stringify({url,zone:state.position.zone,followers:state.followers.length,errors,posts}));
} finally {await browser.close();}
