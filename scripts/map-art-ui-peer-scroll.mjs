import fs from 'node:fs/promises';
import { chromium } from 'playwright';
const dir='artifacts/pokemon-rpg-art-overhaul/ui-journal-v6-peer-review';
await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:844,height:390}});
const result={errors:[],savePosts:[],surfaces:[]};
page.on('pageerror',e=>result.errors.push(e.message));
page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/pokemon-rpg/save'))result.savePosts.push(r.url());});
try{
  await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview',{waitUntil:'networkidle'});
  await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
  for(const type of ['expedition_menu','bag','team','pokedex','shop','hospital']){
    await page.evaluate(type=>{const g=window.__POKEMON_RPG__;if(type==='hospital')g.save.party[0].hp=Math.max(1,g.save.party[0].maxHp-20);g.openModal({type});},type);
    const record={type,scrollers:await page.locator('.modal-window,.expedition-links,.modal-body').evaluateAll(ns=>ns.map(n=>({class:n.className,height:n.clientHeight,scroll:n.scrollHeight,overflow:getComputedStyle(n).overflowY})))};
    const selector=type==='expedition_menu'?'.expedition-links button':type==='hospital'?'[data-testid="hospital-heal-btn"]':type==='shop'?'[data-testid^="buy-1-"]':'.modal-window button';
    const targets=page.locator(selector);record.actions=[];
    for(let i=0;i<await targets.count();i++){const item=targets.nth(i);await item.scrollIntoViewIfNeeded();const box=await item.boundingBox();record.actions.push({text:(await item.innerText()).trim().slice(0,80),box,visible:box&&box.y>=0&&box.y+box.height<=390});}
    await page.screenshot({path:`${dir}/landscape-${type}-last-action.png`});result.surfaces.push(record);
    await page.locator('[data-action="close-modal"]').last().click();
  }
  await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview',{waitUntil:'networkidle'});await page.setViewportSize({width:390,height:844});
  await page.getByTestId('new-game-btn').click();await page.getByTestId('creation-screen').waitFor();
  const start=page.locator('[data-testid="start-adventure-btn"],[data-action="start-new-game"]');
  result.creation={startCount:await start.count()};
  if(await start.count()){await start.first().scrollIntoViewIfNeeded();result.creation.box=await start.first().boundingBox();await page.screenshot({path:`dir/mobile-creation-last-action.png`});}
  await fs.writeFile(`${dir}/live-scroll-review.json`,JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await browser.close();}
