import fs from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';import {chromium} from 'playwright';
const base='http://127.0.0.1:3191',out=path.resolve('artifacts/pokemon-rpg-art-overhaul/annotation-qa');await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
const ready=()=>page.waitForFunction(()=>!document.querySelector('#play').disabled&&document.querySelector('#loading').textContent.startsWith('直接在'),null,{timeout:45000});
const records=[];
await fs.mkdir(path.join(out,'storage'),{recursive:true});await fs.writeFile(path.join(out,'storage/annotations.json'),'{}');
async function waitSaved(predicate){for(let i=0;i<120;i++){const r=await fetch(base+'/api/matte-annotations').then(r=>r.json());if(predicate(r))return r;await new Promise(resolve=>setTimeout(resolve,100));}throw Error('Server annotation persistence timeout');}
try{
 await page.goto(base+'/pokemon-matte-markup/');await ready();assert.equal(await page.locator('#roster button').count(),24);
 const data=await fetch(base+'/pokemon-matte-markup/data.json').then(r=>r.json());
 for(const s of data.species){
  await page.locator(`#roster button[data-species="${s.id}"]`).click();await ready();
  for(const v of s.versions){
   if(await page.locator('#version').inputValue()!==v.id){await page.locator('#version').selectOption(v.id);await ready();}
   const check=await page.locator('.views .sprite').evaluateAll(canvases=>canvases.map(c=>{const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let visible=0;for(let i=3;i<a.length;i+=4)if(a[i]>0)visible++;return{width:c.width,height:c.height,visible};}));
   assert.equal(check.length,4);assert.ok(check.every(c=>c.visible>500));records.push({species:s.id,version:v.id,views:check});console.log(s.id,v.id,'4 views ready');
  }
 }
 await page.locator('#roster button[data-species="gyarados"]').click();await ready();await page.locator('#play').click();await page.waitForTimeout(200);
 const canvas=page.locator('.views .ink').nth(1),box=await canvas.boundingBox();await page.mouse.move(box.x+box.width*.4,box.y+box.height*.5);await page.mouse.down();await page.mouse.move(box.x+box.width*.6,box.y+box.height*.7,{steps:8});await page.mouse.up();
 await page.locator('#note').fill('QA isolated storage: persistence and frame mapping');
 let saved=await waitSaved(r=>r['gyarados-attempt-1']?.marks?.[0]?.snapshot&&r['gyarados-attempt-1']?.note==='QA isolated storage: persistence and frame mapping'),r=saved['gyarados-attempt-1'];assert.equal(r.marks.length,1);assert.equal(r.marks[0].direction,1);assert.equal(r.marks[0].otherFramesAlso,true);assert.ok(r.marks[0].snapshot);assert.match(await page.locator('#play').textContent(),/播放/);
 assert.ok((await fs.stat(path.join(out,'storage',r.marks[0].snapshot))).size>1000);
 assert.ok(Math.abs(r.marks[0].points[0][0]-.4)<.015);assert.ok(Math.abs(r.marks[0].points[1][1]-.7)<.015);
 await page.evaluate(()=>localStorage.removeItem('pokemon-matte-marks-v1'));await page.reload();await ready();await page.locator('#roster button[data-species="gyarados"]').click();await ready();assert.match(await page.locator('#mark-count').textContent(),/1 筆/);
 await page.locator('#mark-list button').filter({hasText:'查看'}).click();await page.waitForFunction(()=>document.querySelector('#zoom').open);assert.match(await page.locator('#zoom-title').textContent(),/背面/);
 await page.screenshot({path:path.join(out,'zoom-annotation.png')});await page.locator('#close-zoom').click();
 await page.locator('#brush').click();await page.locator('.caption button').nth(1).click();const zoom=await page.locator('#zoom .ink').boundingBox();await page.mouse.move(zoom.x+zoom.width*.3,zoom.y+zoom.height*.4);await page.mouse.down();await page.mouse.move(zoom.x+zoom.width*.5,zoom.y+zoom.height*.5,{steps:8});await page.mouse.up();await page.locator('#close-zoom').click();saved=await waitSaved(r=>r['gyarados-attempt-1']?.marks?.length===2&&r['gyarados-attempt-1'].marks[1].snapshot);assert.equal(saved['gyarados-attempt-1'].marks[1].tool,'brush');assert.ok(Math.abs(saved['gyarados-attempt-1'].marks[1].points[0][0]-.3)<.015);
 const downloadPromise=page.waitForEvent('download');await page.locator('#export').click();const download=await downloadPromise;const file=await download.path();const exported=JSON.parse(await fs.readFile(file,'utf8'));assert.equal(exported.annotations['gyarados-attempt-1'].marks.length,2);
 await page.locator('#undo').click();await waitSaved(r=>r['gyarados-attempt-1']?.marks?.length===1);await page.locator('#undo').click();await waitSaved(r=>r['gyarados-attempt-1']?.marks?.length===0);
 const bad=await fetch(base+'/api/matte-annotations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:'not-real',marks:[]})});assert.equal(bad.status,400);
 await page.screenshot({path:path.join(out,'workspace.png')});assert.deepEqual(errors,[]);
 await fs.writeFile(path.join(out,'qa-report.json'),JSON.stringify({species:data.species.length,versions:records.length,records,checks:{drawing:true,autoPause:true,normalizedCoordinates:true,snapshotSaved:true,serverPersistenceAfterClearingBrowserStorage:true,zoom:true,export:true,undo:true,rejectUnknownVersion:true},errors},null,2));
 console.log('PASS: all sources, drawing, persistence, snapshot, zoom, export, undo');
}finally{await browser.close();}
