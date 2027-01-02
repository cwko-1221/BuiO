import assert from 'node:assert/strict';
import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath,pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),out=path.join(root,'exports/google-sites/microbe-lab'),evidence=path.join(out,'verification');await mkdir(evidence,{recursive:true});
const html=await readFile(path.join(out,'microbe-lab.html'),'utf8');assert.equal(html,await readFile(path.join(out,'microbe-lab-embed.txt'),'utf8'));
const build=JSON.parse(await readFile(path.join(out,'build-report.json'),'utf8'));assert.equal(build.sha256,createHash('sha256').update(html).digest('hex'));
const wrapper='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0}iframe{display:block;width:100%;height:100dvh;border:0}</style><iframe title="Sites sandbox" sandbox="allow-scripts" src="/experiment"></iframe>';
const server=createServer((req,res)=>{res.setHeader('Content-Type','text/html; charset=utf-8');res.end(req.url==='/sandbox'?wrapper:html);});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}`,browser=await chromium.launch({channel:'msedge',headless:true}),checks=[];
const touchPages=new WeakSet();
async function open({width=1440,height=960,sandbox=false,file=false,mobile=false,webgl=true}={}){
  const context=await browser.newContext({viewport:{width,height},hasTouch:mobile,isMobile:mobile});
  await context.addInitScript(({webgl})=>{window.__MICROBE_LAB_QA__=true;if(!webgl){const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return /webgl/.test(type)?null:original.call(this,type,...args);};}},{webgl});
  const page=await context.newPage(),errors=[],network=[];if(mobile)touchPages.add(page);page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',route=>{const req=route.request();if(req.isNavigationRequest()&&(req.url().startsWith(base)||req.url().startsWith('file:')))return route.continue();if(/^(data|blob):/.test(req.url()))return route.continue();network.push(req.url());return route.abort();});
  await page.goto(file?pathToFileURL(path.join(out,'microbe-lab.html')).href:base+(sandbox?'/sandbox':'/experiment'));
  const frame=sandbox?page.frames().find(f=>f!==page.mainFrame()):page.mainFrame();await frame.waitForFunction(()=>window.__microbeLabTest);
  return{context,page,frame,errors,network};
}
const state=f=>f.evaluate(()=>window.__microbeLabTest.state());
async function shot(p,name){await p.waitForTimeout(300);await p.screenshot({path:path.join(evidence,name)});}
async function click(f,selector){const loc=f.locator(selector);await loc.waitFor({state:'visible'});await loc.scrollIntoViewIfNeeded();if(touchPages.has(f.page())){await f.waitForFunction(selector=>{const e=document.querySelector(selector);return e&&!e.disabled;},selector);const rect=await loc.boundingBox();assert.ok(rect);await f.page().touchscreen.tap(rect.x+rect.width/2,rect.y+rect.height/2);}else await loc.click();}
async function language(f,value){await click(f,'#settingsButton');await f.locator('#languageSelect').selectOption(value);await click(f,'[data-action="close"]');}
async function start(f,prediction=1){await f.locator('.observation-figure img').waitFor({state:'visible'});await click(f,'[data-action="wonder"]');await click(f,'[data-action="hypothesis"]');await f.locator('[data-prediction]').first().waitFor({state:'visible'});await click(f,`[data-prediction="${prediction}"]`);assert.equal(await f.locator('#reasonInput').count(),0);await click(f,'[data-action="begin"]');await f.locator('#stage').waitFor({state:'hidden'});}
async function holdSource(f,key){
  const loc=f.locator(`[data-source="${key}"]`);await loc.waitFor({state:'visible'});await f.waitForFunction(k=>!document.querySelector(`[data-source="${k}"]`).disabled,key);await loc.scrollIntoViewIfNeeded();const r=await loc.boundingBox();assert.ok(r);
  let client;if(touchPages.has(f.page())){client=await f.page().context().newCDPSession(f.page());await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]});}
  else{await f.page().mouse.move(r.x+r.width/2,r.y+r.height/2);await f.page().mouse.down();}
  await f.waitForFunction(k=>{const t=window.__microbeLabTest.state().tools;return t.loaded===k&&t.loadFraction===1;},key);
  if(client){await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await client.detach();}else await f.page().mouse.up();
}
async function prepare(f,{drag=false}={}){
  const samples=(await state(f)).samples;
  for(const s of samples){
    for(const key of ['flour','water','sugar',...(s.needsYeast?['yeast']:[])]){
      if(drag&&s.id==='A'&&key==='flour'){
        const p=await f.evaluate(()=>window.__microbeLabTest.toolPoint('spoon')),q=await f.evaluate(()=>window.__microbeLabTest.sourcePoint('flour'));
        await f.page().mouse.move(p.x,p.y);await f.page().mouse.down();await f.page().mouse.move(q.x,q.y,{steps:24});
        await f.waitForFunction(()=>{const t=window.__microbeLabTest.state().tools;return t.loadFraction>.15&&t.loadFraction<.80;});
        await shot(f.page(),'25-automatic-scoop.png');
        await f.page().mouse.up();
        await f.waitForFunction(()=>{const t=window.__microbeLabTest.state().tools;return t.loadFraction===1&&!t.busy&&!t.settling;});
      }else if(key==='water')await click(f,'[data-source="water"]');
      else await holdSource(f,key);
      if(key!=='water')await f.waitForFunction(k=>{const s=window.__microbeLabTest.state();return!s.tools.busy&&s.tools.loaded===k&&s.tools.loadFraction===1&&!s.tools.settling;},key);
      if(drag&&s.id==='A'&&['flour','water'].includes(key)){
        const tool=key==='water'?'jug':'spoon',p=await f.evaluate(t=>window.__microbeLabTest.toolPoint(t),tool),q=await f.evaluate(id=>window.__microbeLabTest.rimPoint(id),s.id);
        await f.page().mouse.move(p.x,p.y);await f.page().mouse.down();await f.page().mouse.move(q.x,q.y,{steps:24});await f.page().waitForTimeout(220);
        assert.ok((await state(f)).tools.pourPreview?.capture>=.85,'Near the rim the tool must align while still held');
        assert.equal((await state(f)).tools.action,null,'Alignment must not pour before release');
        assert.equal((await state(f)).samples.find(x=>x.id===s.id).ingredients[key],0);
        if(key==='water'){
          await f.page().mouse.move(q.x+180,q.y-100,{steps:14});await f.page().waitForTimeout(220);
          assert.equal((await state(f)).tools.pourPreview,null,'Player can withdraw the jug during alignment');
          assert.equal((await state(f)).samples.find(x=>x.id===s.id).ingredients.water,0);
          await f.page().mouse.move(q.x,q.y,{steps:18});await f.page().waitForTimeout(200);
        }
        await f.page().mouse.up();
      }else await click(f,`[data-sample="${s.id}"]`);
      if(drag&&s.id==='A'&&key==='water'){
        await f.waitForFunction(()=>window.__microbeLabTest.pourGeometry()?.tool==='jug');
        const flow=await f.evaluate(()=>window.__microbeLabTest.pourGeometry());
        assert.ok(Math.hypot(flow.nozzle[0]-flow.rim[0],flow.nozzle[2]-flow.rim[2])<.02,'Actual jug lip must be over the cup opening');
        assert.ok(flow.nozzle[1]-flow.rim[1]>.10&&flow.nozzle[1]-flow.rim[1]<.25,'Lip must be close to the rim');
        for(const axis of [0,2]){assert.ok(Math.abs(flow.streamStart[axis]-flow.nozzle[axis])<1e-5);assert.ok(Math.abs(flow.streamEnd[axis]-flow.nozzle[axis])<1e-5,'Water must fall vertically from the modeled lip');}
        await shot(f.page(),'24-water-spout-alignment.png');
      }
      await f.waitForFunction(({id,key})=>{const s=window.__microbeLabTest.state();return!s.tools.busy&&s.samples.find(s=>s.id===id).ingredients[key]>0;},{id:s.id,key});
      if(drag&&s.id==='A'&&key==='flour')await shot(f.page(),'20-real-flour-pile.png');
      if(drag&&s.id==='A'&&key==='water')await shot(f.page(),'21-water-and-wet-clumps.png');
    }
    if(drag&&s.id==='A'){
      await click(f,'[data-tool="stirrer"]');const first=await f.evaluate(id=>window.__microbeLabTest.stirPoint({id,angle:0}),s.id);
      await f.page().mouse.move(first.x,first.y);await f.page().mouse.down();
      for(let i=1;i<=180;i++){const p=await f.evaluate(({id,angle})=>window.__microbeLabTest.stirPoint({id,angle}),{id:s.id,angle:i/180*Math.PI*6.4});await f.page().mouse.move(p.x,p.y);if(i===45)await shot(f.page(),'22-hand-stirring-progress.png');}
      await f.page().mouse.up();await f.waitForFunction(id=>window.__microbeLabTest.state().samples.find(s=>s.id===id).mixed,s.id);
      await shot(f.page(),'23-mixed-dough.png');assert.equal(await f.locator('[data-sample="B"]').isDisabled(),true,'B stays locked until A is placed');
      const locked=await f.evaluate(()=>window.__microbeLabTest.screenPoint('B'));await f.page().mouse.click(locked.x,locked.y);assert.ok((await state(f)).samples[1].ingredients.flour===0);
    }else{await click(f,`[data-sample="${s.id}"]`);await click(f,'#mixButton');await f.waitForFunction(id=>window.__microbeLabTest.state().samples.find(s=>s.id===id).mixed&&!window.__microbeLabTest.state().tools.busy,s.id);}
    if(drag&&s.id==='A'){
      await f.page().waitForTimeout(500);const p=await f.evaluate(id=>window.__microbeLabTest.screenPoint(id),s.id),q=await f.evaluate(()=>window.__microbeLabTest.stationPoint(0));
      await f.page().mouse.move(p.x,p.y);await f.page().mouse.down();await f.page().mouse.move(q.x,q.y,{steps:30});await f.page().mouse.up();
      await f.waitForFunction(()=>window.__microbeLabTest.state().samples[0].placed);
    }else await click(f,'#placeButton');
  }
  assert.equal((await state(f)).samples.every(s=>s.mixed&&s.placed),true);assert.equal(await f.locator('#startButton').isEnabled(),true);
  // Check the rendered mesh positions, not just the simulation's placed flag.
  // This catches a stale two-station layout after switching to three samples.
  await f.waitForFunction(()=>window.__microbeLabTest.layout().every(s=>s.placed&&s.vessel.every((v,i)=>Math.abs(v-s.stationTop[i])<1e-5)));
  const layout=await f.evaluate(()=>window.__microbeLabTest.layout());
  assert.deepEqual(layout.map(s=>s.station[0]),samples.length===2?[-1.5,1.5]:[-2.9,0,2.9]);
  assert.ok(layout.every(s=>Math.abs(s.vessel[1]-.32)<1e-5),'Vessel bottoms must rest on the actual station surfaces');
}
async function run(f,{pauseChecks=false}={}){
  await click(f,'#settingsButton');await f.locator('#speedSelect').selectOption('120');await click(f,'[data-action="close"]');await click(f,'#startButton');
  if(pauseChecks){
    await f.page().waitForTimeout(900);await click(f,'#pauseButton');const before=(await state(f)).elapsed;await f.page().waitForTimeout(600);assert.equal((await state(f)).elapsed,before);await click(f,'#pauseButton');
    await click(f,'#settingsButton');const paused=(await state(f)).elapsed;await f.locator('#languageSelect').selectOption('en');await f.page().waitForTimeout(550);assert.equal((await state(f)).elapsed,paused);assert.equal((await state(f)).prediction,1);await f.locator('#languageSelect').selectOption('zh');await click(f,'[data-action="close"]');
  }
  await f.waitForFunction(()=>window.__microbeLabTest.state().done,null,{timeout:45000});assert.equal((await state(f)).elapsed,1800);
}
async function record(f,expected,{wrong=false}={}){await click(f,'#recordButton');assert.equal(await f.locator('[data-action="save-record"]').isDisabled(),true);if(wrong){await click(f,'[data-record-choice="A"]');assert.equal(await f.locator('.answer-feedback.incorrect').count(),1);assert.equal(Object.keys((await state(f)).records).length,0);}await click(f,`[data-record-choice="${expected}"]`);await click(f,'[data-action="save-record"]');}
async function second(f){await click(f,'[data-action="next-round"]');assert.equal((await state(f)).samples.length,3);await click(f,'[data-temperature-prediction="0"]');await click(f,'[data-action="temperature-begin"]');}
try{
  const d=await open({sandbox:true});await d.frame.locator('.observation-figure img').waitFor({state:'visible'});await shot(d.page,'01-observation-desktop.png');
  await click(d.frame,'[data-action="wonder"]');await click(d.frame,'[data-action="hypothesis"]');await d.frame.waitForFunction(()=>window.__microbeLabTest.state().chapterTarget==='hypothesis');
  await click(d.frame,'#settingsButton');await d.frame.locator('#languageSelect').selectOption('en');await d.page.waitForTimeout(2100);assert.equal((await state(d.frame)).chapterTarget,'hypothesis');await d.frame.locator('#languageSelect').selectOption('zh');await click(d.frame,'[data-action="close"]');await d.frame.locator('[data-prediction]').first().waitFor({state:'visible'});
  await click(d.frame,'[data-prediction="1"]');assert.equal(await d.frame.locator('#reasonInput').count(),0);assert.doesNotMatch(await d.frame.locator('#stageContent').innerText(),/我的原因|假說不按猜對/);await shot(d.page,'18-hypothesis-simplified.png');await click(d.frame,'[data-action="begin"]');
  assert.equal(await d.frame.locator('#analyseButton').isDisabled(),true);assert.equal(await d.frame.locator('#ingredientDock img').count(),0);assert.equal(await d.frame.locator('[data-tool]').count(),4);assert.equal(await d.frame.locator('[data-scoop]').count(),0);await shot(d.page,'02-lab-desktop.png');await prepare(d.frame,{drag:true});await run(d.frame,{pauseChecks:true});await shot(d.page,'03-yeast-result.png');
  await click(d.frame,'#sectionButton');await shot(d.page,'04-cross-section.png');await click(d.frame,'#microButton');await shot(d.page,'05-microscopic-explanation.png');await click(d.frame,'[data-action="close"]');
  await record(d.frame,'B',{wrong:true});await second(d.frame);await prepare(d.frame,{drag:true});await run(d.frame);await shot(d.page,'06-temperature-result.png');await record(d.frame,'C');assert.equal(Object.keys((await state(d.frame)).records).length,2);
  await click(d.frame,'#analyseButton');await d.frame.locator('[data-analysis-choice]').first().waitFor({state:'visible'});await shot(d.page,'07-evidence-analysis.png');
  for(const correct of [0,1,2]){await click(d.frame,`[data-analysis-choice="${correct}"]`);await click(d.frame,'[data-action="analysis-next"]');}
  assert.equal(await d.frame.locator('[data-card],[data-category]').count(),0);assert.equal((await state(d.frame)).phase,'complete');await shot(d.page,'09-investigation-complete.png');await click(d.frame,'[data-action="report"]');assert.match(await d.frame.locator('#reportText').inputValue(),/我的最初假說: 差不多/);assert.doesNotMatch(await d.frame.locator('#reportText').inputValue(),/原因:/);assert.match(await d.frame.locator('#reportText').inputValue(),/100 → 225/);assert.doesNotMatch(await d.frame.locator('#reportText').inputValue(),/分類|抗生素/);await shot(d.page,'10-research-report.png');await click(d.frame,'[data-action="close"]');
  await language(d.frame,'en');assert.equal((await state(d.frame)).phase,'complete');await shot(d.page,'11-complete-english.png');assert.deepEqual(d.errors,[]);assert.deepEqual(d.network,[]);checks.push({case:'desktop opaque-origin sandbox, full inquiry, real 3D drag, clock pause, bilingual state, three-question analysis directly to completion, report',passed:true});await d.context.close();
  const mobile=await open({width:390,height:844,mobile:true});await start(mobile.frame);await shot(mobile.page,'12-mobile-lab.png');await prepare(mobile.frame);await run(mobile.frame);await shot(mobile.page,'13-mobile-yeast-result.png');await record(mobile.frame,'B');await second(mobile.frame);await prepare(mobile.frame);await run(mobile.frame);await record(mobile.frame,'C');await shot(mobile.page,'14-mobile-record.png');await language(mobile.frame,'en');await shot(mobile.page,'15-mobile-english.png');assert.deepEqual(mobile.errors,[]);assert.deepEqual(mobile.network,[]);checks.push({case:'390×844 phone, actual touchscreen taps, both rounds, English',passed:true});await mobile.page.setViewportSize({width:844,height:390});await shot(mobile.page,'17-rotated-phone.png');assert.equal((await state(mobile.frame)).records.temperature.samples.length,3);await mobile.context.close();
  for(const [width,height,label]of [[844,390,'landscape'],[1024,768,'tablet']]){const p=await open({width,height});await start(p.frame);await language(p.frame,'en');await shot(p.page,`16-${label}-english.png`);assert.equal(await p.frame.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(p.errors,[]);checks.push({case:`${width}×${height} ${label}, English, no horizontal overflow`,passed:true});await p.context.close();}
  const file=await open({file:true});await file.frame.locator('.observation-figure img').waitFor({state:'visible'});assert.deepEqual(file.errors,[]);assert.deepEqual(file.network,[]);checks.push({case:'direct file:// opening with blocked network',passed:true});await file.context.close();
  const noGL=await open({webgl:false});await noGL.frame.waitForFunction(()=>window.__microbeLabTest.state().phase==='error');assert.equal(await noGL.frame.locator('[data-action="reload"]').isVisible(),true);checks.push({case:'WebGL failure shows a readable recovery screen',passed:true});await noGL.context.close();
  const result={passed:true,checks,htmlSha256:build.sha256,googleSitesAccountPasteVerified:false,verifiedAt:new Date().toISOString()};await writeFile(path.join(evidence,'verification-report.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
}catch(error){
  const lastPage=browser.contexts().flatMap(c=>c.pages()).at(-1);
  if(lastPage&&!lastPage.isClosed()){
    await lastPage.screenshot({path:path.join(evidence,'debug-failure.png')}).catch(()=>{});
    for(const f of lastPage.frames()){try{const s=await f.evaluate(()=>window.__microbeLabTest?.state()??null);if(s)await writeFile(path.join(evidence,'debug-failure.json'),JSON.stringify({error:String(error),state:s},null,2));}catch{}}
  }
  throw error;
}finally{await browser.close();await new Promise(r=>server.close(r));}
