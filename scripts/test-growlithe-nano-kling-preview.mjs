import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true}),page=await browser.newPage(),posts=[],errors=[];
page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/pokemon-rpg/save'))posts.push(r.url())});
try{
 await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview?pokemon-trial=growlithe-nano-kling-v3',{waitUntil:'networkidle'});await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
 assert.deepEqual(await page.evaluate(()=>window.__POKEMON_RPG__.renderer.followers.map(x=>x.speciesId)),['growlithe']);
 await page.keyboard.down('s');await page.waitForTimeout(600);await page.keyboard.up('s');await page.waitForTimeout(100);
 assert.equal(await page.evaluate(()=>window.__POKEMON_RPG__.renderer.artPokemonTrial.frameCount),24);
 assert.deepEqual(posts,[]);assert.deepEqual(errors,[]);console.log('Isolated Growlithe preview shows correct 24-frame follower; no errors or save writes.');
}finally{await browser.close()}



