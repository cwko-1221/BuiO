import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const dir='artifacts/pokemon-rpg-art-overhaul/follower-size-review';
await fs.mkdir(dir,{recursive:true});
const label=process.argv[2]||'after';
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:960,height:600}}), errors=[],posts=[],requests=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{requests.push(r.url());if(r.method()==='POST'&&r.url().includes('/api/pokemon-rpg/save'))posts.push(r.url());});
try {
  await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview?world-trial=premium-crossing-v1&pokemon-trial=growlithe-nano-kling-v3',{waitUntil:'networkidle'});
  await page.getByTestId('continue-game-btn').click();
  await page.getByTestId('overworld-hud').waitFor();
  await page.waitForTimeout(600);
  const state=await page.evaluate(()=>{const g=window.__POKEMON_RPG__;return {position:g.save.position,party:g.save.party.map(p=>({uid:p.uid,id:p.speciesId})),followers:g.save.followers};});
  assert.equal(state.position.zone,'mosswood');assert.ok(state.party.some(p=>p.id==='growlithe'&&state.followers.includes(p.uid)));
  assert.ok(requests.some(u=>u.includes('growlithe-nano-kling-v3-trial.webp')));
  await page.screenshot({path:`${dir}/${label}.png`});
  await page.keyboard.down('d');await page.waitForTimeout(500);await page.keyboard.up('d');
  await page.screenshot({path:`${dir}/${label}-walking.png`});
  assert.deepEqual(errors,[]);assert.deepEqual(posts,[]);
  console.log(JSON.stringify({label,zone:state.position.zone,errors,posts}));
}finally{await browser.close();}
