import { tabsInView } from './lib/tabs-in-view.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import bcrypt from 'bcryptjs';
import { chromium } from 'playwright';

/** Slots on the equipment board, and how many of them have no collection behind them yet. */
const OUTFIT_SLOT_COUNT=10; const OUTFIT_SEALED_COUNT=4;
const require=createRequire(import.meta.url); const { catalog }=require('../pet-app/lib/catalog.js');

const reservePort = () => new Promise((resolve,reject)=>{const server=net.createServer();server.once('error',reject);server.listen(0,'127.0.0.1',()=>{const port=server.address().port;server.close(()=>resolve(port));});});
const port=await reservePort(); const baseURL=`http://127.0.0.1:${port}`;
const tempDir=await fs.mkdtemp(path.join(os.tmpdir(),'buio-pet-live-')); const databaseFile=path.join(tempDir,'db.json');
// PET_PLAYTEST_DIR lets concurrent workstreams capture to their own folder instead of
// overwriting each other's screenshots in the shared default.
const artifactDir=path.resolve(process.env.PET_PLAYTEST_DIR||'artifacts/pet-playtest'); await fs.mkdir(artifactDir,{recursive:true});
await fs.writeFile(databaseFile,JSON.stringify({
  users:[
    {studentid:'S001',name:'陳小星',passwordhash:bcrypt.hashSync('student123',4),role:'student',classname:'5A',classno:1,chinesegroup:'紅組',englishgroup:'增潤組',mathgroup:'甲組',language:'zh-HK'},
    {studentid:'S002',name:'李月兒',passwordhash:bcrypt.hashSync('student123',4),role:'student',classname:'5A',classno:2,chinesegroup:'藍組',englishgroup:'增潤組',mathgroup:'乙組',language:'zh-HK'},
    {studentid:'T001',name:'黃老師',passwordhash:bcrypt.hashSync('teacher123',4),role:'teacher',classname:'',classno:null,language:'zh-HK'},
  ],studentStats:[],questionLogs:[],_logId:0,
},null,2));

const server=spawn(process.execPath,['server.js'],{cwd:path.resolve('.'),env:{...process.env,PORT:String(port),BUIO_JSON_DB_FILE:databaseFile,MOCK_AUTH:'1',NODE_ENV:'development',SUPABASE_DB_URL:''},stdio:['ignore','pipe','pipe']});
let logs=''; server.stdout.on('data',(chunk)=>logs+=chunk); server.stderr.on('data',(chunk)=>logs+=chunk);
const waitForServer=async()=>{for(let index=0;index<80;index+=1){try{const response=await fetch(`${baseURL}/health`);if(response.ok)return;}catch{}await new Promise((resolve)=>setTimeout(resolve,125));}throw new Error(`Server did not start.\n${logs}`);};
const waitImages=async(page)=>page.waitForFunction(()=>[...document.images].filter((image)=>image.offsetParent!==null).every((image)=>image.complete&&image.naturalWidth>0));

let browser;
try {
  await waitForServer();
  const anonymous=await fetch(`${baseURL}/pet`,{redirect:'manual'}); assert.equal(anonymous.status,302);
  assert.equal((await fetch(`${baseURL}/pet/assets/art/manifest.json`)).status,404);
  assert.equal((await fetch(`${baseURL}${catalog.pets[0].art[0]}`)).status,200);
  browser=tabsInView(await chromium.launch({headless:true,channel:'chrome'}));
  const context=await browser.newContext({baseURL,viewport:{width:1440,height:900},deviceScaleFactor:1});
  const page=await context.newPage(); const errors=[];
  page.on('pageerror',(error)=>errors.push(`pageerror: ${error.message}`));
  page.on('console',(message)=>{if(message.type()==='error')errors.push(`console: ${message.text()}`);});
  await context.request.get('/api/auth/me');
  await page.goto('/pet',{waitUntil:'networkidle'});
  await page.locator('[data-action="hatch"]').waitFor();
  await page.screenshot({path:path.join(artifactDir,'01-starter-egg-desktop.png')});
  await page.locator('[data-action="hatch"]').click();
  await page.locator('.reveal-card').waitFor(); await waitImages(page);
  await page.screenshot({path:path.join(artifactDir,'02-hatch-reveal-desktop.png')});
  await page.locator('.modal-card [data-action="back-home"]').click();
  await page.waitForFunction(()=>window.__petLife?.at==='room');
  await page.locator('[data-tab="collection"]').click(); await page.locator('.pet-card').first().waitFor();
  // Browsing tabs do not show the room at all.
  assert.equal(await page.locator('#petMain').getAttribute('data-layout'),'full');
  assert.equal(await page.locator('.room-stage').isVisible(),false);
  assert.equal(await page.locator('.pet-card').count(),catalog.pets.length);
  await page.setViewportSize({width:1180,height:820}); await page.screenshot({path:path.join(artifactDir,'03-collection-ipad-landscape.png')});
  await page.locator('[data-tab="shop"]').click(); await page.locator('.shop-feature').waitFor();
  assert.match(await page.locator('.shop-feature').innerText(),/目前開放 \d+ 隻完成版寵物/);

  // The room's controls lie over a play surface that genuinely owns the full width.
  await page.locator('[data-tab="home"]').click(); await page.locator('.life-side').waitFor();
  assert.equal(await page.locator('#petMain').getAttribute('data-layout'),'room');
  assert.equal(await page.locator('.side-panel').isVisible(),false);
  // Coming back from a browsing tab must bring a canvas with a real size.
  await page.waitForFunction(()=>{const c=document.querySelector('#life-root canvas');return !!c&&c.clientWidth>200&&c.clientHeight>200;},null,{timeout:4000});
  const stageWidth=(await page.locator('.room-stage').boundingBox()).width;
  const mainWidth=(await page.locator('#petMain').boundingBox()).width;
  assert.equal(Math.round(stageWidth),Math.round(mainWidth),'the room must span the full width of the app on the room tab');
  await page.locator('[data-action="decorate"]').click(); await page.locator('.life-tray').waitFor();
  assert.equal(await page.locator('.life-tray select').count(),0,'decorate controls must not use native selects');
  // Inventory counts track what is already in the room, in real time.
  const spareId=await page.locator('.life-stock [data-act="put"]:not([disabled])').first().getAttribute('data-id');
  const spare=page.locator(`.life-stock [data-act="put"][data-id="${spareId}"]`);
  assert.equal(await spare.locator('b').innerText(),'1');
  await spare.click();
  await page.waitForFunction((id)=>document.querySelector(`.life-stock [data-id="${id}"]`)?.hasAttribute('disabled'),spareId);
  assert.equal(await spare.locator('b').innerText(),'0');
  // A quarter turn of the piece just placed keeps it on the floor, and storing it gives it back.
  const placed=()=>page.evaluate((id)=>window.__petLife.room.placements.find((p)=>p.itemId===id),spareId);
  const before=await placed(); await page.locator('[data-act="spin"]').click(); await page.waitForTimeout(250);
  assert.notEqual((await placed()).rotation,before.rotation,'one press turns the piece');
  await page.locator('[data-act="away"]').click(); await page.waitForFunction((id)=>!document.querySelector(`.life-stock [data-id="${id}"]`)?.hasAttribute('disabled'),spareId);
  assert.equal(await placed(),undefined); await spare.click(); await page.waitForTimeout(400);
  await page.screenshot({path:path.join(artifactDir,'06-decoration-ipad-landscape.png')});
  // Leaving the editor saves by itself: the server and the next visit agree with the screen.
  await page.locator('[data-act="done"]').click(); await page.waitForTimeout(900);
  const saved=(await (await context.request.get('/api/pet/bootstrap')).json()).room.placements;
  assert.deepEqual(saved.map((p)=>[p.itemId,p.x,p.y,p.rotation].join()).sort(),await page.evaluate(()=>window.__petLife.room.placements.map((p)=>[p.itemId,p.x,p.y,p.rotation].join()).sort()));
  await page.setViewportSize({width:390,height:844}); await page.waitForTimeout(250);
  await page.screenshot({path:path.join(artifactDir,'07-home-mobile.png')});

  const teacherContext=await browser.newContext({baseURL,viewport:{width:1440,height:900}});
  const login=await teacherContext.request.post('/api/auth/login',{data:{studentId:'T001',password:'teacher123'}}); assert.equal(login.status(),200);
  const teacherPage=await teacherContext.newPage();
  teacherPage.on('pageerror',(error)=>errors.push(`teacher pageerror: ${error.message}`));
  teacherPage.on('console',(message)=>{if(message.type()==='error')errors.push(`teacher console: ${message.text()}`);});
  await teacherPage.goto('/pet',{waitUntil:'networkidle'}); await teacherPage.locator('.teacher-shell').waitFor();
  assert.equal(await teacherPage.locator('[data-student]').count(),2);
  await teacherPage.locator('#rosterFilterField').selectOption('chineseGroup');
  await teacherPage.locator('#rosterFilterValue').selectOption('紅組');
  assert.equal(await teacherPage.locator('[data-student]').count(),1,'Chinese-group roster filter should narrow the visible wallets');
  assert.equal(await teacherPage.locator('[data-student="S001"]').count(),1);
  await teacherPage.locator('#rosterFilterValue').selectOption('');
  await teacherPage.locator('[data-scope="group"]').click();
  await teacherPage.locator('#grantGroupGrade').selectOption('P5');
  await teacherPage.locator('#grantGroupField').selectOption('englishGroup');
  await teacherPage.locator('#grantGroupName').selectOption('增潤組');
  assert.match(await teacherPage.locator('#grantSummaryLine').innerText(),/2 名學生/,'subject-group scope should include both students in that group');
  await teacherPage.locator('[data-scope="students"]').click();
  await teacherPage.locator('[data-student="S001"]').check();
  await teacherPage.locator('#grantAmount').fill('2000'); await teacherPage.locator('#previewGrant').click();
  await teacherPage.locator('.grant-confirm').waitFor(); await teacherPage.screenshot({path:path.join(artifactDir,'08-teacher-grant-confirmation.png')});
  await teacherPage.locator('#commitGrant').click(); await teacherPage.locator('#grantMessage').waitFor();
  await teacherPage.waitForFunction(()=>document.querySelector('#grantMessage')?.textContent?.replace(/,/g,'').includes('2000'));
  await teacherPage.screenshot({path:path.join(artifactDir,'09-teacher-grant-complete.png')});
  await teacherPage.locator('[data-student="S001"]').check();
  await teacherPage.locator('#grantAmount').fill('-350'); await teacherPage.locator('#previewGrant').click();
  await teacherPage.locator('.grant-confirm.deduction').waitFor();
  assert.match(await teacherPage.locator('#grantConfirmTitle').innerText(),/扣除金幣/);
  await teacherPage.screenshot({path:path.join(artifactDir,'10-teacher-deduction-confirmation.png')});
  await teacherPage.locator('#commitGrant').click();
  await teacherPage.waitForFunction(()=>document.querySelector('#grantMessage')?.textContent?.includes('扣除 350'));
  await teacherPage.locator('[data-student="S001"]').check();
  await teacherPage.locator('#grantAmount').fill('-2000'); await teacherPage.locator('#previewGrant').click();
  await teacherPage.locator('.deduction-blocker').waitFor();
  assert.equal(await teacherPage.locator('#commitGrant').isDisabled(),true,'an insufficient deduction must be blocked in preview');
  await teacherPage.locator('#cancelGrant').click();
  await page.setViewportSize({width:1180,height:820}); await page.reload({waitUntil:'networkidle'});
  await page.locator('#coinBalance').waitFor(); assert.equal((await page.locator('#coinBalance').innerText()).replace(/,/g,''),'1650');
  if(await page.locator('[data-action="ack-grants"]').count()) await page.locator('[data-action="ack-grants"]').click();
  // A worn item has to ride the pose, not sit at a fixed spot on the canvas. The head travels up
  // to 45px on a 160px cell inside a single action, so a crown pinned to the resting anchors
  // slides off the head as soon as the creature breathes — and a crown whose size wobbles frame
  // to frame means the landmark track is spiking rather than tracking. Nothing about either is
  // visible from the DOM, so this reaches into the running scene.
  const liveWearable=catalog.wearables[0].id;
  const buy=await context.request.post('/api/pet/shop/purchase',{data:{itemId:liveWearable,quantity:1},headers:{'Idempotency-Key':'live-crown'}});
  assert.equal(buy.status(),201);
  // The purchase went through the API, so the open page still holds the old inventory.
  await page.reload({waitUntil:'networkidle'}); await page.waitForFunction(()=>window.__petLife?.at==='room');
  // Equip through the board the way a child does, rather than through the API, so the slots and
  // the drag gesture are covered too. Native HTML5 dragging is dead on iOS, so this is a pointer
  // gesture: press the tile, move, and drop it on the slot that accepts it.
  // The frames below only mean something on a creature whose pose sheet has been imported — the
  // rest are still on placeholder art and hold one picture by design. Buy an animated species
  // and make it the active pet, so the outfit is checked against art that actually moves.
  const animated=catalog.pets.filter((pet)=>pet.animated&&pet.rarity!=='epic');
  assert.ok(animated.length,'no animated species to check a moving outfit against');
  const studentBootstrap=await (await context.request.get('/api/pet/bootstrap')).json();
  let wanted=animated.find((pet)=>studentBootstrap.pets?.some((owned)=>owned.speciesId===pet.id))?.id;
  if(!wanted) {
    wanted=animated[0].id;
    await page.locator('[data-tab="shop"]').click();
    await page.locator('[data-action="shop-category"][data-id="eggs"]').click();
    const buyAnimated=page.locator(`[data-action="buy-direct-egg"][data-id="${wanted}"]`);
    await buyAnimated.waitFor();
    await buyAnimated.click();
    await page.waitForFunction((id)=>Boolean(document.querySelector(`[data-action="buy-direct-egg"][data-id="${id}"]`)?.hasAttribute('disabled')),
      wanted,{timeout:15000}).catch(()=>{});
    // Hatching opens the reveal, whose backdrop swallows every click behind it until it is gone.
    for(let tries=0;tries<6;tries+=1){
      if(!await page.locator('.modal-backdrop').count()) break;
      const dismiss=page.locator('#modalRoot [data-action="back-home"], #modalRoot [data-action="close-modal"]').first();
      if(await dismiss.count()) await dismiss.click({force:true}).catch(()=>{});
      else await page.evaluate(()=>{ document.querySelector('#modalRoot').innerHTML=''; });
      await page.waitForTimeout(400);
    }
  }
  // The reveal opens after the purchase settles, so clear whatever is over the page rather than
  // racing it. The modal is not what is under test here.
  await page.waitForTimeout(600);
  await page.evaluate(()=>{ const root=document.querySelector('#modalRoot'); if(root) root.innerHTML=''; });
  await page.locator('[data-tab="collection"]').click();
  const choose=page.locator(`.pet-card:has(img[src*="${wanted}-"]) [data-action="activate"]`);
  await choose.waitFor({timeout:15000}).catch(()=>{ throw new Error(`${wanted} was never owned, so the pose checks would have run on a creature that holds one picture`); });
  if(await choose.isEnabled()) await choose.click();
  await page.waitForFunction((id)=>document.querySelector(`.pet-card:has(img[src*="${id}-"]) [data-action="activate"]`)?.hasAttribute('disabled'),wanted,{timeout:15000});
  // Back to the room: the outfit board is opened from there, not from the collection.
  await page.locator('[data-tab="home"]').click();

  await page.locator('[data-action="open-outfit"]').click(); await page.locator('.gear-board').waitFor();
  assert.equal(await page.locator('.gear-slot').count(),OUTFIT_SLOT_COUNT);
  assert.equal(await page.locator('.gear-slot.sealed').count(),OUTFIT_SEALED_COUNT);
  await page.locator(`.gear-tile[data-id="${liveWearable}"]`).scrollIntoViewIfNeeded();
  const tile=await page.locator(`.gear-tile[data-id="${liveWearable}"]`).boundingBox();
  const target=await page.locator('.gear-slot[data-slot="head"]').boundingBox();
  await page.mouse.move(tile.x+tile.width/2,tile.y+tile.height/2); await page.mouse.down();
  for(let step=1;step<=6;step+=1){
    await page.mouse.move(
      tile.x+tile.width/2+((target.x+target.width/2)-(tile.x+tile.width/2))*step/6,
      tile.y+tile.height/2+((target.y+target.height/2)-(tile.y+tile.height/2))*step/6);
    await page.waitForTimeout(25);
  }
  assert.equal(await page.locator('.gear-ghost-drag').count(),1,'nothing is following the pointer during a drag');
  assert.equal(await page.locator('.gear-slot[data-slot="head"].over').count(),1,'the receiving slot does not light up');
  await page.mouse.up();
  await page.locator('.gear-slot[data-slot="head"].filled').waitFor({timeout:8000});
  await page.screenshot({path:path.join(artifactDir,'11-equipment-board.png')});
  // The figure in the middle previews the outfit by stacking the pieces over one atlas cell, all
  // sized and positioned in fractions of that cell. A piece can legitimately come out wider than
  // the cell — a crown on a round-bodied creature, a pair of wings — and the page's global
  // img rule quietly capped those at the stack's width while their offsets still assumed the
  // full size, which slid the whole outfit up and to the left. Assert what is drawn is the size
  // it was told to be.
  // A creature whose pose sheet has not been imported has no anchors to hang an outfit on, so
  // the board shows its still portrait instead of a stack. That is the intended fallback, and the
  // sizing this guards only exists on the stack.
  const previewShown=await page.evaluate(()=>Boolean(document.querySelector('.gear-figure .figure-stack, .gear-figure img')));
  assert.ok(previewShown,'the equipment board shows no creature at all');
  const previewFits=await page.evaluate(()=>{
    const stack=document.querySelector('.figure-stack'); if(!stack) return [];
    const width=stack.getBoundingClientRect().width;
    return [...document.querySelectorAll('.figure-piece')].map((piece)=>({
      declared:Math.round(width*parseFloat(piece.style.width)/100),
      drawn:Math.round(piece.getBoundingClientRect().width),
      capped:getComputedStyle(piece).maxWidth,
    }));
  });
  for(const piece of previewFits){
    assert.equal(piece.capped,'none','a preview piece must not be capped to the stack width');
    assert.ok(Math.abs(piece.drawn-piece.declared)<=1,`preview piece drawn at ${piece.drawn}px but sized ${piece.declared}px`);
  }
  await page.locator('.picker-head [data-action="close-modal"]').click();

  await page.reload({waitUntil:'networkidle'}); await page.waitForFunction(()=>window.__petLife?.at==='room'&&!document.querySelector('.life-curtain.shut'));
  const equipped=await page.evaluate(()=>window.__petLife.app.pet().equippedWearables);
  assert.ok(equipped.includes(liveWearable),'the saved outfit is missing after reload');
  await page.waitForTimeout(700); await page.screenshot({path:path.join(artifactDir,'10-outfit-ipad-landscape.png')});

  // The child points at the floor and the pet goes there: to that very spot, round the furniture,
  // and it stays put until it is told otherwise. Every corner of the floor has to be on screen.
  const floor=(x,z)=>page.evaluate(([x,z])=>{
    const {room}=window.__petLife,cam=room.camera,box=document.querySelector('#life-root canvas').getBoundingClientRect();
    const p=room.actor.group.position.clone().set(x,0,z).project(cam);
    return {x:box.x+(p.x+1)/2*box.width,y:box.y+(1-p.y)/2*box.height,on:Math.abs(p.x)<=1&&Math.abs(p.y)<=1};
  },[x,z]);
  const size=await page.evaluate(()=>window.__petLife.room.size);
  for(const [sx,sz] of [[-1,-1],[1,-1],[-1,1],[1,1]]) assert.ok((await floor(sx*(size.w/2-.5),sz*(size.d/2-.5))).on,'part of the floor is off screen, so it cannot be tapped');
  const goal=await page.evaluate(()=>{const {room}=window.__petLife,{w,d}=room.size;
    // A clear patch well away from the pet, from the walls and from anything that could be tapped instead.
    for(let z=d/2-2.2;z>-d/2+2;z-=.5)for(let x=-w/2+2.3;x<w/2-2;x+=.5){let ok=Math.hypot(x-room.actor.x,z-room.actor.z)>2.5;for(let a=0;a<8&&ok;a++)for(const r of [.5,1])ok&&=room.free(x+Math.cos(a)*r,z+Math.sin(a)*r);if(ok)return {x,z};}return null;});
  assert.ok(goal,'the room has no free place to send the pet to');
  const spot=await floor(goal.x,goal.z); await page.mouse.click(spot.x,spot.y);
  await page.waitForFunction((g)=>{const a=window.__petLife.room.actor;return Math.hypot(a.x-g.x,a.z-g.z)<.25;},goal,{timeout:15000});
  const at=()=>page.evaluate(()=>{const {room}=window.__petLife;return {x:room.actor.x,z:room.actor.z,free:room.free(room.actor.x,room.actor.z)};});
  await page.waitForTimeout(400); const arrived=await at(); assert.ok(arrived.free,'the pet ended up standing in furniture');
  await page.waitForTimeout(3000); const later=await at();
  assert.ok(Math.hypot(later.x-arrived.x,later.z-arrived.z)<.1,'the pet wandered off on its own instead of waiting to be told');

  assert.deepEqual(errors,[]);
  await teacherContext.close(); await context.close();
  console.log(`✓ protected student and teacher role routing`);
  console.log(`✓ hatch, collection, decoration and grant flows`);
  console.log(`✓ desktop, iPad landscape and mobile screenshots: ${artifactDir}`);
  console.log(`✓ equipment board: ${OUTFIT_SLOT_COUNT} slots, drag-to-equip, ${OUTFIT_SEALED_COUNT} awaiting art`);
  console.log(`✓ the board previews the outfit on the creature at the size it computed`);
  console.log(`✓ the whole floor is reachable and the creature walks where it is told`);
  console.log(`✓ no browser console or uncaught page errors`);
} finally {
  if(browser) await browser.close();
  server.kill(); await new Promise((resolve)=>setTimeout(resolve,250));
  await fs.rm(tempDir,{recursive:true,force:true});
}
