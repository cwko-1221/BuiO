import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
import {createPokemonInstance,getUnlockedSkills,POKEMON_SPECIES} from '../pokemon-rpg-app/src/data/pokemon.mjs';
import {chooseEnemySkill} from '../pokemon-rpg-app/src/engine/battleMath.mjs';

const dir=path.resolve('artifacts/pokemon-rpg-art-overhaul/water-families-independent-v1');
await fs.mkdir(dir,{recursive:true});
const profile={
  water_gun:{vfx:'water_jet',wind:.18,impactFrame:2},
  bubble_beam:{vfx:'water_bubbles',wind:.3,impactFrame:2},
  hydro_pump:{vfx:'water_cannon',wind:.28,impactFrame:2},
  surf:{vfx:'water_wave',wind:0,impactFrame:4},
  aqua_tail:{vfx:'water_wave',wind:0,impactFrame:4},
};
function actorFor(skill){
  for(const id of Object.keys(POKEMON_SPECIES))for(let level=1;level<=60;level++)
    if(getUnlockedSkills(id,level).some(s=>s.id===skill))return createPokemonInstance(id,level);
  throw Error('No learner: '+skill);
}
const cases=[
  ...Object.keys(profile).map(skill=>({skill,side:'player',w:960,h:600})),
  ...['water_gun','bubble_beam','hydro_pump','surf'].map(skill=>({skill,side:'enemy',w:960,h:600})),
  {skill:'water_gun',side:'player',w:390,h:844},
  {skill:'hydro_pump',side:'enemy',w:844,h:390},
  {skill:'surf',side:'player',w:390,h:844},
  {skill:'surf',side:'enemy',w:844,h:390},
];
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:960,height:600},recordVideo:{dir,size:{width:960,height:600}}});
const page=await context.newPage(),errors=[],saves=[],results=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/pokemon-rpg/save'))saves.push(r.url());});
try{
  await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview?skill-trial=water-v1',{waitUntil:'networkidle'});
  await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
  const build=await page.evaluate(()=>[...document.scripts].map(s=>s.src).find(s=>s.includes('/assets/index-')));
  const backup=await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup'));
  await page.evaluate(()=>{
    const r=window.__POKEMON_RPG__.renderer,draw=r.ctx.drawImage,effect=r._drawElementalSkillVfx;
    r._waterCriticTrace=[];r._waterCriticImages={};r._waterCriticDraws=[];
    r.ctx.drawImage=function(img,...a){
      const result=draw.call(this,img,...a);
      if(r._waterCriticActive&&a.length===8&&img?.src?.includes('/overhaul/skills/water-')){
        const m=this.getTransform();r._waterCriticDraws.push({source:img.src,frame:a[1]/256*4+a[0]/256,
          x:m.e,y:m.f,drawSize:[a[6],a[7]],destination:[a[4],a[5]]});
      }
      return result;
    };
    // Capture after the complete effect call so a travelling bubble chain is
    // not reduced to only its first drawImage operation in the evidence PNG.
    r._drawElementalSkillVfx=function(ctx,fx,p,sx,sy,tx,ty,tSec){
      const c=this._waterCriticCase,match=c&&fx.skillId===c.skill&&fx.fromSide===c.side;
      this._waterCriticActive=match;this._waterCriticDraws=[];
      const result=effect.call(this,ctx,fx,p,sx,sy,tx,ty,tSec);
      if(match){
        const phase=fx.elapsed<c.wind?-1:Math.min(7,Math.floor((fx.elapsed-c.wind)*12));
        const g=window.__POKEMON_RPG__,target=c.side==='player'?'enemyMon':'playerMon';
        const hp=g.battle.presentation?.[target].hp??g.battle[target].hp;
        this._waterCriticTrace.push({phase,elapsed:fx.elapsed,skillId:fx.skillId,vfx:fx.vfx,side:fx.fromSide,
          hp,emitter:{x:sx,y:sy},target:{x:tx,y:ty},draws:this._waterCriticDraws});
        const key=phase<0?'travel':String(phase);
        if(!this._waterCriticImages[key])this._waterCriticImages[key]=this.canvas.toDataURL('image/png');
      }
      this._waterCriticActive=false;return result;
    };
  });
  for(const c of cases){
    await page.setViewportSize({width:c.w,height:c.h});
    const caster=actorFor(c.skill),target=createPokemonInstance('charmander',7);
    const player=c.side==='player'?caster:target,enemy=c.side==='enemy'?caster:target;
    for(const mon of[player,enemy]){mon.hp=mon.maxHp=10000;mon.mp=mon.maxMp=500;}
    player.spd=999;enemy.spd=1;
    let rng=.5;
    if(c.side==='enemy'){
      rng=[.2,.25,.3,.35,.4,.45,.5,.55,.6,.65,.7,.75,.8,.85].find(n=>chooseEnemySkill(enemy,player,()=>n)===c.skill);
      assert.notEqual(rng,undefined,'Deterministic AI can select '+c.skill);
    }
    const active={...c,...profile[c.skill]};
    await page.evaluate(({player,enemy,active,rng})=>{
      const g=window.__POKEMON_RPG__;Math.random=()=>rng;g.save.party=[player];g.save.followers=[];
      g.startBattle({enemyTeam:[enemy]});g.renderer._waterCriticCase=active;
      g.renderer._waterCriticTrace=[];g.renderer._waterCriticImages={};
    },{player,enemy,active,rng});
    await page.waitForFunction(()=>!window.__POKEMON_RPG__.flashMount.classList.contains('active'));
    await page.waitForTimeout(160);
    if(c.side==='player'){
      await page.getByTestId('cmd-skills').click();await page.getByTestId('battle-skill-'+c.skill).click();
    }else await page.getByTestId('cmd-normal-attack').click();
    await page.waitForFunction(frame=>window.__POKEMON_RPG__.renderer._waterCriticTrace.some(f=>f.phase>=frame),active.impactFrame);
    const prefix=`${c.skill}-${c.side}-${c.w}x${c.h}`;
    await page.screenshot({path:path.join(dir,prefix+'-impact.png')});
    await page.waitForFunction(()=>!window.__POKEMON_RPG__.battle.busy,null,{timeout:8000});
    const result=await page.evaluate(()=>({trace:window.__POKEMON_RPG__.renderer._waterCriticTrace,
      images:window.__POKEMON_RPG__.renderer._waterCriticImages,logs:window.__POKEMON_RPG__.battle.logs}));
    assert.equal(new Set(result.trace.filter(f=>f.phase>=0).map(f=>f.phase)).size,8,c.skill+' eight impact phases');
    assert.ok(result.trace.every(f=>f.skillId===c.skill));
    assert.ok(result.trace.filter(f=>f.phase<active.impactFrame).every(f=>f.hp===10000),c.skill+' HP waits for impact');
    assert.ok(result.trace.some(f=>f.phase>=active.impactFrame&&f.hp<10000),c.skill+' HP changes at impact');
    for(const [phase,url]of Object.entries(result.images))await fs.writeFile(path.join(dir,prefix+'-phase'+phase+'.png'),Buffer.from(url.split(',')[1],'base64'));
    delete result.images;results.push({...active,rng,caster:{speciesId:caster.speciesId,level:caster.level},...result});
    console.log(prefix+' captured');
  }
  await page.evaluate(()=>window.__POKEMON_RPG__.persistSave(false));
  assert.equal(await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup')),backup);
  assert.deepEqual(errors,[]);assert.deepEqual(saves,[]);
  await fs.writeFile(path.join(dir,'result.json'),JSON.stringify({kind:'independent actual battle UI commands and enemy AI',build,results,errors,saves,backupUnchanged:true,visualApproval:false},null,2));
  console.log('13 independent water cases captured: five named moves, four reciprocal families, responsive beam/wave,8phases and HP timing; visual ruling pending.');
}finally{
  const video=page.video();await context.close();
  if(video)await fs.writeFile(path.join(dir,'video-path.txt'),await video.path());
  await browser.close();
}
