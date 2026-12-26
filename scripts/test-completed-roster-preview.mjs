import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:960,height:600}}),errors=[],posts=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/pokemon-rpg/save'))posts.push(r.url())});
try {
  await page.goto('http://127.0.0.1:3189/completed-roster/',{waitUntil:'networkidle'});
  for(const [trainer,id] of [['emerald','emerald-video-walk-v1'],['azure','azure-video-walk-v1'],['violet','violet-video-walk-v1'],['blaze','blaze-video-walk-v2']]) {
    await page.selectOption('#trainer',id);await page.click('#start');
    await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
    const state=await page.evaluate(()=>{const g=window.__POKEMON_RPG__;return {avatar:g.save.trainer.avatarId,zone:g.save.position.zone,party:g.save.party.map(m=>({id:m.speciesId,uid:m.uid})),box:g.save.box.map(m=>m.speciesId),followers:g.save.followers};});
    assert.equal(state.avatar,trainer);assert.equal(state.zone,'mosswood');
    assert.deepEqual(state.party.map(p=>p.id),['squirtle','charmander','eevee','bulbasaur','growlithe','riolu']);assert.deepEqual(state.box,['gengar']);
    assert.equal(state.followers.length,3);
    await page.getByTestId('open-team-btn').click();
    const growlithe=state.party.find(p=>p.id==='growlithe');
    await page.getByTestId(`toggle-follower-${growlithe.uid}`).click();
    assert.ok(await page.evaluate(uid=>window.__POKEMON_RPG__.save.followers.includes(uid),growlithe.uid),'Growlithe selectable');
    await page.goto('http://127.0.0.1:3189/completed-roster/',{waitUntil:'networkidle'});
  }
  assert.deepEqual(errors,[]);assert.deepEqual(posts,[]);console.log('Four selectable trainers, seven-monster isolated roster and follower switching passed; no errors or save writes.');
}finally{await browser.close()}
