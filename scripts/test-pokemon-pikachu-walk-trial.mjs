import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { getLocalPokemonTrial } from '../pokemon-rpg-app/src/data/artTrials.mjs';

const species=process.argv[2] || 'pikachu';
const config={pikachu:{id:'pikachu-v2',version:2,name:'皮卡丘'},squirtle:{id:'squirtle-v4',version:4,name:'傑尼龜'},magikarp:{id:'magikarp-v1',version:1,name:'鯉魚王',motion:'游動'}}[species];
assert.ok(config,'Known complete diagnostic species');
const atlas=getLocalPokemonTrial({hostname:'127.0.0.1',pathname:'/pokemon-rpg/preview',search:`?pokemon-trial=${config.id}`});
const dir=path.resolve(`artifacts/pokemon-rpg-art-overhaul/${species}-full-${species==='magikarp'?'swim':'walk'}-v${config.version}/live`);
await fs.mkdir(dir,{recursive:true});
assert.equal(getLocalPokemonTrial({hostname:'example.com',pathname:'/pokemon-rpg/preview',search:'?pokemon-trial=pikachu-v2'}),null);
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:960,height:600},recordVideo:{dir,size:{width:960,height:600}}});
const page=await context.newPage(),errors=[],savePosts=[],oldSprites=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{
  if(r.method()==='POST'&&r.url().endsWith('/api/pokemon-rpg/save'))savePosts.push(r.url());
  if(r.url().includes(`/sprites/pokemon/${species}_`))oldSprites.push(r.url());
});
try {
  await page.goto(`http://127.0.0.1:3188/pokemon-rpg/preview?pokemon-trial=${config.id}`,{waitUntil:'networkidle'});
  await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
  await page.getByText(`${config.name}${config.motion || '步行'}試作 · 未驗收／不儲存`,{exact:true}).waitFor();
  const backup=await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup'));
  assert.deepEqual(await page.evaluate(()=>window.__POKEMON_RPG__.renderer.followers.map(m=>m.speciesId)),[species],'Trial supplies the actual follower without requiring user save edits');
  await page.evaluate(species=>{
    const r=window.__POKEMON_RPG__.renderer;r._pokemonTrialTrace=[];
    const original=r._getFollowerOverworldSprite;
    r._getFollowerOverworldSprite=function(mon,facing,moving,index){
      const f=original.call(this,mon,facing,moving,index);
      if(mon.speciesId===species&&f)this._pokemonTrialTrace.push({time:performance.now(),facing,moving,sx:f.sx,sy:f.sy,flipX:f.flipX,overhaul:f.overhaul,src:f.img.src,distance:this.walkDistance});
      return f;
    };
  },species);
  for(const [facing,key,x,z]of [['down','s',0,10],['up','w',0,18],['left','a',6,10],['right','d',-6,10]]) {
    await page.evaluate(({facing,x,z})=>{
      const g=window.__POKEMON_RPG__;g.save.position={zone:'dawnleaf',x,z,facing};g.clickTarget=null;g.clearFeedback();g.syncRendererWithSave(true);
    },{facing,x,z});
    await page.waitForTimeout(200);await page.screenshot({path:path.join(dir,`${facing}-before.png`)});
    await page.keyboard.down(key);
    for(let i=0;i<6;i++) {await page.waitForTimeout(180);await page.screenshot({path:path.join(dir,`${facing}-moving-${i}.png`)});}
    await page.keyboard.up(key);await page.waitForTimeout(260);
    await page.screenshot({path:path.join(dir,`${facing}-after.png`)});
  }
  const trace=await page.evaluate(()=>window.__POKEMON_RPG__.renderer._pokemonTrialTrace);
  for(const [facing,row]of [['down',0],['up',1],['left',2],['right',2]]) {
    const frames=trace.filter(f=>f.facing===facing&&f.moving);
    assert.equal(new Set(frames.map(f=>f.sx)).size,8,`${facing}: actual movement consumes all eight drawings`);
    assert.ok(frames.every(f=>f.sy===row*256&&f.flipX===(facing==='left')&&f.overhaul),`${facing}: correct authored row/mirror`);
    assert.ok(frames.every(f=>f.src.endsWith(atlas.src)));
  }
  await page.evaluate(()=>window.__POKEMON_RPG__.persistSave(false));
  assert.equal(await page.evaluate(()=>localStorage.getItem('buio_pokerpg_backup')),backup);
  assert.deepEqual(savePosts,[]);assert.deepEqual(oldSprites,[]);assert.deepEqual(errors,[]);
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(180);await page.screenshot({path:path.join(dir,'phone-trial.png')});
  await fs.writeFile(path.join(dir,'result.json'),JSON.stringify({trace,errors,savePosts,oldSprites,visualAcceptance:false},null,2));
  console.log(`${species} trial: four real keyboard directions, eight authored frames each, mirrored left, no legacy sprite requests or save writes. Native gait review remains pending.`);
} finally {
  const video=page.video();await context.close();
  if(video)await fs.writeFile(path.join(dir,'video-path.txt'),await video.path());
  await browser.close();
}
