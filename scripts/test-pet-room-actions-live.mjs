import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import bcrypt from 'bcryptjs';
import {chromium} from 'playwright';

const root=path.resolve('.');
const port=await new Promise(resolve=>{const socket=net.createServer();socket.listen(0,'127.0.0.1',()=>{const port=socket.address().port;socket.close(()=>resolve(port));});});
const temp=await fs.mkdtemp(path.join(os.tmpdir(),'buio-room-actions-'));
const dbFile=path.join(temp,'db.json');
const artifacts=path.resolve(process.env.PET_PLAYTEST_DIR||'artifacts/pet-playtest/room-actions-20260928');
await fs.mkdir(artifacts,{recursive:true});
await fs.writeFile(dbFile,JSON.stringify({users:[{studentid:'S001',name:'按鈕排版測試',passwordhash:bcrypt.hashSync('test',4),role:'student',classname:'5A',language:'zh-HK'}],studentStats:[],questionLogs:[],_logId:0}));
const server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),BUIO_JSON_DB_FILE:dbFile,MOCK_AUTH:'1',NODE_ENV:'development',SUPABASE_DB_URL:''},stdio:['ignore','pipe','pipe']});
let logs='',browser,page;
server.stdout.on('data',data=>logs+=data);server.stderr.on('data',data=>logs+=data);
const errors=[],layouts=[];
try {
  const baseURL=`http://127.0.0.1:${port}`;
  const deadline=Date.now()+20000;
  while(true){try{if((await fetch(baseURL+'/health')).ok)break;}catch{}if(Date.now()>deadline)throw new Error('isolated server startup');await new Promise(resolve=>setTimeout(resolve,100));}
  browser=await chromium.launch({headless:true,channel:'chrome'});
  const context=await browser.newContext({baseURL,viewport:{width:1440,height:900}});
  page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
  await context.request.get('/api/auth/me');
  await page.goto('/pet');await page.locator('[data-action="hatch"]').click();
  await page.locator('.reveal-card').waitFor();await page.locator('[data-action="back-home"]').click();
  await page.waitForFunction(()=>window.__petLife?.at==='room');
  const buttons=page.locator('.life-side > button');
  assert.equal(await buttons.count(),7);
  const actions=await buttons.evaluateAll(nodes=>nodes.map(n=>n.dataset.action));
  assert.deepEqual(actions,[undefined,'decorate','open-feed','open-outfit','play','sleep','arcade-prize-bag']);
  for(const [width,height] of [[1440,900],[1180,820],[900,900],[877,900],[768,1024],[561,844],[560,844],[390,844],[320,740]]) {
    await page.setViewportSize({width,height});await page.waitForTimeout(150);
    const boxes=await buttons.evaluateAll(nodes=>nodes.map(node=>{const r=node.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};}));
    for(const box of boxes){assert.ok(box.width>=44&&box.height>=44,'accessible touch target');assert.ok(box.x>=0&&box.x+box.width<=width+.5&&box.y>=0&&box.y+box.height<=height,'button fits viewport');}
    boxes.push(...await page.locator('.life-bagrow > button, .life-turn > button').evaluateAll(nodes=>nodes.map(node=>{const r=node.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};})));
    for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],b=boxes[j];assert.ok(a.x+a.width<=b.x+.5||b.x+b.width<=a.x+.5||a.y+a.height<=b.y+.5||b.y+b.height<=a.y+.5,'buttons never overlap');}
    layouts.push({width,height});
    if([1440,1180,877,560,390,320].includes(width))await page.screenshot({path:path.join(artifacts,`room-actions-${width}.png`)});
  }
  await page.locator('#life-root [data-action="arcade-prize-bag"]').click();
  await page.locator('.arcade-prize-picker').first().waitFor();
  await page.keyboard.press('Escape');assert.equal(await buttons.count(),7,'closing the prize bag preserves the action grid');
  // The other pages are opened from the in-game phone, on every screen.
  assert.equal(await page.locator('.pet-nav').isVisible(),false);
  await page.setViewportSize({width:390,height:844});assert.equal(await page.locator('.pet-nav').isVisible(),false);
  const phone=async id=>{await page.locator('#life-root [data-act="phone"]').click();await page.locator(`.life-apps [data-id="${id}"]`).click();};
  await phone('collection');await page.locator('.pet-card').first().waitFor();assert.equal(await page.locator('.pet-nav').isVisible(),false);await page.locator('[data-action="go-home"]').click();await page.waitForFunction(()=>window.__petLife?.at==='room');
  // The passport carries the pet's growth, the phone the sound switch, now that the room fills the screen.
  await phone('pass');await page.locator('.life-pass').waitFor();assert.match(await page.locator('.life-panel').innerText(),/第 \d 階段/);await page.locator('.life-panel:not(.leaving) .life-x').click();
  await page.locator('#life-root [data-act="phone"]').click();await page.locator('.life-apps [data-id="sound"]').click();assert.match(await page.locator('.life-apps [data-id="sound"]').innerText(),/關/);await page.locator('.life-apps [data-id="sound"]').click();await page.locator('.life-panel:not(.leaving) .life-x').click();
  // The museum's hall is a room of its own, with the professor waiting by the door.
  await page.evaluate(()=>window.__petLife.play.open('museum'));await page.locator('[data-do="hall"]').click();await page.waitForFunction(()=>window.__petLife.museum==='home'&&!window.__petLife.moving,null,{timeout:30000});
  await page.locator('#life-root [data-act="leave"]').click();await page.waitForFunction(()=>window.__petLife.at==='room'&&!window.__petLife.museum&&!window.__petLife.moving);
  await phone('brawl');await page.locator('[data-brawl="mode"]').first().waitFor({timeout:30000});
  assert.deepEqual(errors,[]);
  const report={pass:true,layouts,errors};await fs.writeFile(path.join(artifacts,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
} catch(error){await page?.screenshot({path:path.join(artifacts,'failure.png')}).catch(()=>{});console.error(JSON.stringify({pass:false,error:error.stack,errors,logs:logs.slice(-1200)}));process.exitCode=1;}
finally{await browser?.close();server.kill();}
