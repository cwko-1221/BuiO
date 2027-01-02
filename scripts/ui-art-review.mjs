import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const dir=path.resolve(process.argv[2]||'artifacts/pokemon-rpg-art-overhaul/ui-journal-v1');
await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true});
const result={capturedAt:new Date().toISOString(),errors:[],savePosts:[],views:[],interactions:[],visualAcceptance:false};
try {
 const page=await browser.newPage();
 page.on('pageerror',e=>result.errors.push(e.message));
 page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/pokemon-rpg/save'))result.savePosts.push(r.url());});
 for(const viewport of [{width:1440,height:900},{width:390,height:844},{width:844,height:390}]) {
  await page.setViewportSize(viewport);
  await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview',{waitUntil:'networkidle'});
  await page.getByTestId('continue-game-btn').waitFor();
  const capture=async name=>{
   await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(200);
   const filename=`${viewport.width}x${viewport.height}-${name}.png`;
   await page.screenshot({path:path.join(dir,filename)});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${filename}: horizontal document overflow`);
   const broken=await page.locator('img:visible').evaluateAll(images=>images.filter(img=>img.complete&&!img.naturalWidth).map(img=>img.src));
   assert.deepEqual(broken,[],`${filename}: broken visible image`);
   result.views.push({filename,...viewport});
  };
  await capture('title');
  await page.getByTestId('new-game-btn').click();await page.getByTestId('creation-screen').waitFor();
  await page.getByTestId('avatar-option-azure').click();
  await page.getByTestId('starter-option-squirtle').click();
  await capture('creation');
  await page.locator('[data-action="back-to-title"]').click();
  await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
  await capture('world');
  for(const type of ['bag','team','pokedex','shop','hospital','map','expedition_menu','caught_showcase','evolution']) {
   await page.evaluate(type=>{
    const g=window.__POKEMON_RPG__;
    if(type==='hospital')g.save.party[0].hp=Math.max(1,g.save.party[0].maxHp-20);
    g.openModal(type==='caught_showcase'?{type,mon:g.save.party[0],placementNote:'新夥伴已加入出戰隊伍。'}:type==='evolution'?{type,fromNameZh:'小火龍',toNameZh:'噴火龍',fromId:'charmander',toId:'charizard',level:36}:{type});
   },type);
   await capture(type);
   if(type==='caught_showcase'||type==='evolution') {
    const action=page.locator('.celebration-box button').last();
    await action.scrollIntoViewIfNeeded();
    const box=await action.boundingBox();
    assert.ok(box&&box.y>=0&&box.y+box.height<=viewport.height,`${type}: result action reachable inside viewport`);
   }
   if(type==='bag') {
    await page.evaluate(()=>{const g=window.__POKEMON_RPG__;g.save.party[0].hp=Math.max(1,g.save.party[0].maxHp-20);g.renderModalUI();});
    await page.locator('[data-action="use-medicine-on-mon"]').first().click();
    assert.equal(await page.evaluate(()=>{const m=window.__POKEMON_RPG__.save.party[0];return m.hp===m.maxHp;}),true);
    result.interactions.push(`${viewport.width}: bag potion target`);
   }
   if(type==='pokedex') {
    await page.getByTestId('dex-card-bulbasaur').click();
    assert.equal(await page.evaluate(()=>window.__POKEMON_RPG__.modal.selectedDexId),'bulbasaur');
    result.interactions.push(`${viewport.width}: dex card selection`);
   }
   if(type==='shop') {
    const gold=await page.evaluate(()=>window.__POKEMON_RPG__.save.gold);
    await page.getByTestId('buy-1-pokeball').click();
    assert.equal(await page.evaluate(()=>window.__POKEMON_RPG__.save.gold),gold-100);
    result.interactions.push(`${viewport.width}: shop purchase in preview memory`);
   }
   if(type==='hospital') {
    await page.getByTestId('hospital-heal-btn').click();
    assert.equal(await page.evaluate(()=>{const m=window.__POKEMON_RPG__.save.party[0];return m.hp===m.maxHp;}),true);
    result.interactions.push(`${viewport.width}: hospital full-party treatment`);
   }
   await page.locator('[data-action="close-modal"],[data-action="close-evolution"]').last().click();
  }
  await page.evaluate(()=>{const g=window.__POKEMON_RPG__;g.dialogue={speaker:'研究員米雅',role:'星輝生態研究所',sprite:'/pokemon-rpg/assets/npcs/mia.webp',lines:['每一次相遇，都會成為旅程的一部分。帶著你的夥伴，去探索森林那端的星光吧！'],index:0};g.renderDialogue();});
  await capture('dialogue');
  await page.evaluate(()=>{const g=window.__POKEMON_RPG__;g.dialogue=null;g.renderDialogue();g.startBattle({enemyTeam:[structuredClone(g.save.party[0])]});});
  await page.waitForTimeout(800);await capture('battle');
  await page.getByTestId('cmd-skills').click();
  assert.equal(await page.evaluate(()=>window.__POKEMON_RPG__.battle.subMenu),'skills');
  await capture('battle-skills');
  result.interactions.push(`${viewport.width}: battle skill drawer`);
 }
 assert.deepEqual(result.errors,[]);assert.deepEqual(result.savePosts,[],'UI preview must not write saves');
 await fs.writeFile(path.join(dir,'manifest.json'),JSON.stringify(result,null,2));
 console.log(`Captured ${result.views.length} UI views, zero browser errors and save writes. Visual acceptance remains pending.`);
} finally {await browser.close();}
