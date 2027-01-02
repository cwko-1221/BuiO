import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import {createPokemonInstance,getUnlockedSkills,POKEMON_SPECIES} from '../pokemon-rpg-app/src/data/pokemon.mjs';

const dir=path.resolve(process.argv[2]||'artifacts/pokemon-rpg-art-overhaul/elemental-effects-trial-v3-charge');
await fs.mkdir(dir,{recursive:true});
function actorFor(skill){
  for(const species of Object.keys(POKEMON_SPECIES))for(let lv=1;lv<=60;lv++)
    if(getUnlockedSkills(species,lv).some(s=>s.id===skill))return createPokemonInstance(species,lv);
  throw Error('No skill learner: '+skill);
}
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:960,height:600},recordVideo:{dir,size:{width:960,height:600}}});
const page=await context.newPage(),errors=[],saves=[],results=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/pokemon-rpg/save'))saves.push(r.url());});
try{
  await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview?skill-trial=effects-v2',{waitUntil:'networkidle'});
  await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
  await page.getByText('技能動畫試作 · 未驗收／不儲存',{exact:true}).waitFor();
  const backup=await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup'));
  await page.evaluate(()=>{
    Math.random=()=>.5;
    const r=window.__POKEMON_RPG__.renderer;r._newEffectTrace=[];r._newEffectPictures={};r._actorDraws={};
    const draw=r.ctx.drawImage;
    r.ctx.drawImage=function(img,...args){
      const result=draw.call(this,img,...args);
      if(args.length===4&&img?.src?.includes('/assets/pokemon/'))for(const side of ['player','enemy']){
        if(img.src.endsWith('/'+r.battleState[side+'Mon']?.speciesId+'.webp')){
          const m=this.getTransform();r._actorDraws[side]={x:m.e,y:m.f};
        }
      }
      if(img?.src?.match(/overhaul\/skills\/(fire-wheel|thunder-bolt|electric-charge)-v1-/)&&args.length===8){
        const vfx=img.src.includes('fire-wheel')?'fire_wheel':'thunder_bolt';
        const fx=r.battleState.vfxList.find(f=>f.fromSide==='player'&&f.vfx===vfx);
        if(fx){
          const frame=args[1]/256*4+args[0]/256;
          const transform=this.getTransform();
          r._newEffectTrace.push({vfx,skillId:fx.skillId,frame,elapsed:fx.elapsed,source:img.src,
            caster:r._actorDraws.player,effect:{x:transform.e,y:transform.f},
            hp:window.__POKEMON_RPG__.battle.presentation?.enemyMon.hp??window.__POKEMON_RPG__.battle.enemyMon.hp});
          if(!r._newEffectPictures[frame])r._newEffectPictures[frame]=r.canvas.toDataURL('image/png');
        }
      }
      return result;
    };
  });
  for(const [skill,vfx,impactFrame]of [['flame_wheel','fire_wheel',3],['thunderbolt','thunder_bolt',2],['volt_tackle','thunder_bolt',3]].filter(([id])=>!process.argv[3]||process.argv[3]===id)){
    for(const [width,height]of [[960,600],[390,844],[844,390]]){
      await page.setViewportSize({width,height});
      const player=actorFor(skill),enemy=createPokemonInstance('squirtle',7);
      player.hp=player.maxHp=10000;player.mp=player.maxMp=500;player.spd=999;
      enemy.hp=enemy.maxHp=10000;enemy.spd=1;
      await page.evaluate(({player,enemy})=>{
        const g=window.__POKEMON_RPG__;g.save.party=[player];g.save.followers=[];g.startBattle({enemyTeam:[enemy]});
        g.renderer._newEffectTrace=[];g.renderer._newEffectPictures={};
      },{player,enemy});
      await page.waitForFunction(()=>!window.__POKEMON_RPG__.flashMount.classList.contains('active'));
      await page.waitForTimeout(160);
      await page.getByTestId('cmd-skills').click();await page.getByTestId('battle-skill-'+skill).click();
      await page.waitForFunction(i=>window.__POKEMON_RPG__.renderer._newEffectTrace.some(f=>f.frame>=i),impactFrame);
      await page.screenshot({path:path.join(dir,`${skill}-${width}x${height}-impact.png`)});
      await page.waitForFunction(()=>!window.__POKEMON_RPG__.battle.busy,null,{timeout:8000});
      const result=await page.evaluate(()=>({trace:window.__POKEMON_RPG__.renderer._newEffectTrace,pictures:window.__POKEMON_RPG__.renderer._newEffectPictures,hp:window.__POKEMON_RPG__.battle.enemyMon.hp}));
      assert.equal(new Set(result.trace.map(f=>f.frame)).size,8,`${skill} all8 drawings consumed`);
      assert.ok(result.hp<10000,`${skill} actual battle command deals damage`);
      assert.ok(result.trace.filter(f=>f.frame<impactFrame).every(f=>f.hp===10000),`${skill} HP waits for authored impact`);
      assert.ok(result.trace.some(f=>f.frame>=impactFrame&&f.hp<10000),`${skill} HP changes at authored impact`);
      assert.ok(result.trace.every(f=>f.skillId===skill),'Resolved skill identity reaches the renderer');
      if(skill!=='thunderbolt')assert.ok(result.trace.filter(f=>f.frame<impactFrame).every(f=>Math.abs(f.caster.x-f.effect.x)<1),'Charge aura follows the actual caster draw before impact');
      if(skill==='volt_tackle')assert.ok(result.trace.every(f=>f.source.includes('electric-charge')),'Volt Tackle has its own charging wreath rather than a falling bolt');
      for(const [frame,url]of Object.entries(result.pictures))await fs.writeFile(path.join(dir,`${skill}-${width}x${height}-phase${frame}.png`),Buffer.from(url.split(',')[1],'base64'));
      delete result.pictures;results.push({skill,vfx,viewport:[width,height],...result});
    }
  }
  await page.evaluate(()=>window.__POKEMON_RPG__.persistSave(false));
  assert.equal(await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup')),backup);
  assert.deepEqual(errors,[]);assert.deepEqual(saves,[]);
  await fs.writeFile(path.join(dir,'result.json'),JSON.stringify({status:'functional-pass-visual-review-pending',results,errors,saves},null,2));
  console.log(results.length+' actual battle-command cases: all8 phases, impact HP timing, no errors or save writes. Visual approval pending.');
}finally{
  const video=page.video();await context.close();
  if(video)await fs.writeFile(path.join(dir,'video-path.txt'),await video.path());
  await browser.close();
}
