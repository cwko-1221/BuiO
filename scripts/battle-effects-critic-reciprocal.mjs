import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
import {createPokemonInstance} from '../pokemon-rpg-app/src/data/pokemon.mjs';

const dir=path.resolve('artifacts/pokemon-rpg-art-overhaul/elemental-effects-trial-v2/independent-review');
await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:960,height:600},recordVideo:{dir,size:{width:960,height:600}}});
const page=await context.newPage(),errors=[],saves=[],cases=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/pokemon-rpg/save'))saves.push(r.url());});
try{
  await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview?skill-trial=effects-v2',{waitUntil:'networkidle'});
  await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
  const backup=await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup'));
  await page.evaluate(()=>{
    Math.random=()=>.8;
    const r=window.__POKEMON_RPG__.renderer;r._criticFrames=[];r._criticImages={};
    const original=r.ctx.drawImage;
    r.ctx.drawImage=function(img,...a){
      const result=original.call(this,img,...a);
      if(a.length===8&&img?.src?.match(/overhaul\/skills\/(fire-wheel|thunder-bolt)-v1-/)){
        const vfx=img.src.includes('fire-wheel')?'fire_wheel':'thunder_bolt';
        const fx=r.battleState.vfxList.find(f=>f.fromSide==='enemy'&&f.vfx===vfx);
        if(fx){
          const frame=a[1]/256*4+a[0]/256,layout=r._getBattleLayout(),matrix=this.getTransform();
          r._criticFrames.push({vfx,frame,elapsed:fx.elapsed,layout,playerLunge:r.battleState.playerLunge,enemyLunge:r.battleState.enemyLunge,
            draw:[a[4],a[5],a[6],a[7]],matrix:{a:matrix.a,b:matrix.b,c:matrix.c,d:matrix.d,e:matrix.e,f:matrix.f},
            hp:window.__POKEMON_RPG__.battle.presentation?.playerMon.hp??window.__POKEMON_RPG__.battle.playerMon.hp});
          if(!r._criticImages[frame])r._criticImages[frame]=r.canvas.toDataURL('image/png');
        }
      }
      return result;
    };
  });
  for(const [skill,vfx,enemyId,level,playerId,impactFrame]of [
    ['flame_wheel','fire_wheel','charmander',9,'bulbasaur',3],
    ['thunderbolt','thunder_bolt','pikachu',13,'squirtle',2],
  ])for(const [width,height]of [[960,600],[390,844],[844,390]]){
    await page.setViewportSize({width,height});
    const player=createPokemonInstance(playerId,7),enemy=createPokemonInstance(enemyId,level);
    for(const mon of[player,enemy]){mon.hp=mon.maxHp=10000;mon.mp=mon.maxMp=500;}
    player.spd=999;enemy.spd=1;
    await page.evaluate(({player,enemy})=>{
      const g=window.__POKEMON_RPG__;g.save.party=[player];g.save.followers=[];g.startBattle({enemyTeam:[enemy]});
      g.renderer._criticFrames=[];g.renderer._criticImages={};
    },{player,enemy});
    await page.waitForFunction(()=>!window.__POKEMON_RPG__.flashMount.classList.contains('active'));
    await page.waitForTimeout(180);
    await page.getByTestId('cmd-normal-attack').click();
    await page.waitForFunction(frame=>window.__POKEMON_RPG__.renderer._criticFrames.some(f=>f.frame>=frame),impactFrame);
    await page.screenshot({path:path.join(dir,`${skill}-enemy-${width}x${height}-impact.png`)});
    await page.waitForFunction(()=>!window.__POKEMON_RPG__.battle.busy,null,{timeout:8000});
    const result=await page.evaluate(()=>({trace:window.__POKEMON_RPG__.renderer._criticFrames,images:window.__POKEMON_RPG__.renderer._criticImages,logs:window.__POKEMON_RPG__.battle.logs}));
    assert.equal(new Set(result.trace.map(f=>f.frame)).size,8);
    assert.ok(result.trace.some(f=>f.hp<10000));
    for(const [frame,url]of Object.entries(result.images))await fs.writeFile(path.join(dir,`${skill}-enemy-${width}x${height}-phase${frame}.png`),Buffer.from(url.split(',')[1],'base64'));
    delete result.images;cases.push({skill,vfx,viewport:[width,height],...result});
  }
  await page.evaluate(()=>window.__POKEMON_RPG__.persistSave(false));
  assert.equal(await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup')),backup);
  assert.deepEqual(errors,[]);assert.deepEqual(saves,[]);
  await fs.writeFile(path.join(dir,'reciprocal-results.json'),JSON.stringify({kind:'independent enemy-AI actual UI turn',cases,errors,saves,backupUnchanged:true},null,2));
  console.log('Independent reciprocal: enemy AI used both new effects through actual normal-attack UI turns,8 phases×3viewports; no errors/savePOST, backup unchanged.');
}finally{
  const video=page.video();await context.close();
  if(video)await fs.writeFile(path.join(dir,'video-path.txt'),await video.path());
  await browser.close();
}
