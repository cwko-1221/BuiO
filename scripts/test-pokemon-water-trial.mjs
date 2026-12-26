import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { createPokemonInstance } from '../pokemon-rpg-app/src/data/pokemon.mjs';

const dir=path.resolve(process.argv[2] || 'artifacts/pokemon-rpg-art-overhaul/water-trial-round-21');
await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:960,height:600},recordVideo:{dir,size:{width:960,height:600}}});
const page=await context.newPage(),errors=[],writes=[],results=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/pokemon-rpg/save'))writes.push(r.url());});
try {
  await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview?skill-trial=water-v1',{waitUntil:'networkidle'});
  await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
  await page.evaluate(()=>{
    const g=window.__POKEMON_RPG__,r=g.renderer;
    // Deterministic combat rolls only in this disposable browser fixture.
    Math.random=()=>.5;r._waterFrames=[];
    const draw=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(img,...args){
      if(img?.src?.includes('/overhaul/skills/water-')&&args.length===8) {
        const vfx=img.src.match(/water-(jet|bubbles|cannon|wave)-/)[1];
        const fx=r.battleState?.vfxList.find(f=>f.fromSide==='player'&&f.vfx==='water_'+vfx);
        if(fx)r._waterFrames.push({vfx,frame:args[1]/256*4+args[0]/256,elapsed:fx.elapsed,
          presentedHp:g.battle.presentation?.enemyMon.hp ?? g.battle.enemyMon.hp});
      }
      return draw.call(this,img,...args);
    };
  });
  for(const [skill,vfx,species,level,viewport,impactFrame] of [
    ['water_gun','jet','squirtle',7,{width:960,height:600},2],
    ['bubble_beam','bubbles','blastoise',25,{width:390,height:844},2],
    ['hydro_pump','cannon','blastoise',25,{width:844,height:390},2],
    ['surf','wave','blastoise',25,{width:960,height:600},4],
  ]) {
    await page.setViewportSize(viewport);
    const player=createPokemonInstance(species,level),enemy=createPokemonInstance('charmander',7);
    player.maxHp=player.hp=10000;player.maxMp=player.mp=500;player.spd=999;
    enemy.maxHp=enemy.hp=10000;enemy.spd=1;
    await page.evaluate(({player,enemy})=>{
      const g=window.__POKEMON_RPG__;g.save.party=[player];g.save.followers=[];
      g.startBattle({enemyTeam:[enemy]});g.renderer._waterFrames=[];
    },{player,enemy});
    // Let the actual encounter transition finish before judging skill artwork.
    await page.waitForFunction(()=>!window.__POKEMON_RPG__.flashMount.classList.contains('active'));
    await page.waitForTimeout(220);
    await page.getByTestId('cmd-skills').click();await page.getByTestId('battle-skill-'+skill).click();
    await page.waitForFunction(vfx=>window.__POKEMON_RPG__.renderer.battleState.vfxList.some(f=>f.fromSide==='player'&&f.vfx==='water_'+vfx&&f.elapsed>.05),vfx);
    await page.screenshot({path:path.join(dir,skill+'-travel.png')});
    await page.waitForFunction(({vfx,impactFrame})=>window.__POKEMON_RPG__.renderer._waterFrames.some(f=>f.vfx===vfx&&f.frame>=impactFrame),{vfx,impactFrame});
    await page.screenshot({path:path.join(dir,skill+'-impact.png')});
    await page.waitForFunction(()=>!window.__POKEMON_RPG__.battle.busy,null,{timeout:8000});
    const result=await page.evaluate(()=>({hp:window.__POKEMON_RPG__.battle.enemyMon.hp,
      frames:window.__POKEMON_RPG__.renderer._waterFrames}));
    assert.ok(result.hp<10000,skill+' real command deals damage');
    assert.equal(new Set(result.frames.filter(f=>f.vfx===vfx).map(f=>f.frame)).size,8,skill+' renders all eight candidate drawings');
    if(vfx==='wave') {
      assert.equal(result.frames.filter(f=>f.frame<impactFrame).every(f=>f.presentedHp===10000),true,
        'Surf cannot visually damage the target before the travelling crest arrives');
      assert.ok(result.frames.some(f=>f.frame>=impactFrame&&f.presentedHp<10000),
        'Surf presents damage at its authored breaking-wave impact');
    }
    results.push({skill,viewport,...result});
  }
  await page.evaluate(()=>window.__POKEMON_RPG__.persistSave(false));
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[],'Water diagnostic cannot write saves');
  await fs.writeFile(path.join(dir,'result.json'),JSON.stringify({status:'functional-pass-visual-review-pending',results},null,2));
  console.log('Four water commands rendered eight real frames each through actual battle UI. Surf HP changes at the authored crest arrival. No save writes; visual approval remains pending.');
} finally {
  const video=page.video();await context.close();
  if(video)await fs.writeFile(path.join(dir,'video-path.txt'),await video.path());
  await browser.close();
}
