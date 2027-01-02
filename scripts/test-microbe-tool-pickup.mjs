import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const out=path.join(root,'exports/google-sites/microbe-lab'),evidence=path.join(out,'verification');
await mkdir(evidence,{recursive:true});
const browser=await chromium.launch({channel:'msedge',headless:true}),checks=[];
try{
  for(const mobile of [false,true]){
    const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:960},isMobile:mobile,hasTouch:mobile});
    await context.addInitScript(()=>window.__MICROBE_LAB_QA__=true);
    const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.join(out,'microbe-lab.html')).href);
    for(const selector of ['[data-action="wonder"]','[data-action="hypothesis"]','[data-prediction="0"]','[data-action="begin"]'])await page.locator(selector).click();
    await page.locator('#stage').waitFor({state:'hidden'});
    const state=()=>page.evaluate(()=>window.__microbeLabTest.state().tools);
    function assertSideways(t){
      const [x,y,z,w]=t.toolPoses.spoon.rotation;
      assert.ok(2*(x*z+w*y)>.98,'The spoon handle must face right');
      assert.ok(Math.abs(2*(y*z-w*x))<.025,'The scoop must stay level before pouring');
    }
    const client=mobile?await context.newCDPSession(page):null;
    async function down(p){if(client)await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y}]});else{await page.mouse.move(p.x,p.y);await page.mouse.down();}}
    async function up(){if(client)await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await page.mouse.up();}
    async function move(p){if(client)await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[p]});else await page.mouse.move(p.x,p.y);}
    async function stationaryPickup(tool,loaded,portion=.5){
      await page.waitForFunction(()=>!window.__microbeLabTest.state().tools.settling);
      const before=await state(),p=await page.evaluate(({tool,portion})=>window.__microbeLabTest.toolPoint(tool,portion),{tool,portion});
      await down(p);await page.waitForTimeout(700);
      const after=await state();
      await page.screenshot({path:path.join(evidence,`26-pickup-${mobile?'touch':'mouse'}-${loaded?'loaded':tool}.png`)});
      assert.equal(after.dragging,tool,'The actual model must be picked up');
      assert.deepEqual(after.spoonPosition,before.spoonPosition,'Pressing without moving must keep the scoop in place');
      if(before.toolPoses)assert.deepEqual(after.toolPoses,before.toolPoses,'Pressing must preserve tool positions and angles');
      assert.equal(after.loaded,loaded?'flour':null);assert.equal(after.loadFraction,loaded?1:0);
      if('loadVisible' in after)assert.equal(after.loadVisible,loaded,'The empty scoop must not show powder');
      assert.equal(after.scooping,null);assert.equal(after.action,null);
      await up();
    }
    await stationaryPickup('spoon',false);
    await stationaryPickup('jug',false);
    for(const portion of [.07,.5,.93])await stationaryPickup('stirrer',false,portion);
    const spoon=await page.evaluate(()=>window.__microbeLabTest.toolPoint('spoon')),flour=await page.evaluate(()=>window.__microbeLabTest.sourcePoint('flour'));
    await down(spoon);
    if(client)await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[flour]});else await page.mouse.move(flour.x,flour.y,{steps:20});
    await page.waitForFunction(()=>{const t=window.__microbeLabTest.state().tools;return t.loaded==='flour'&&t.loadFraction>.1&&t.loadFraction<.65;});
    const rim=await page.evaluate(()=>window.__microbeLabTest.rimPoint('A'));
    await move(rim);
    await up();
    await page.waitForFunction(()=>{const t=window.__microbeLabTest.state().tools;return t.loadFraction===1&&!t.busy&&!t.settling;});
    assert.equal(await page.evaluate(()=>window.__microbeLabTest.state().samples[0].ingredients.flour),0,'Releasing during the scoop must finish the load without pouring');
    await stationaryPickup('spoon',true);
    // A real movement must still carry the tool and preserve its contents.
    const p=await page.evaluate(()=>window.__microbeLabTest.toolPoint('spoon')),before=await state();await down(p);
    const q={x:p.x-35,y:p.y-65};
    if(client)await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[q]});else await page.mouse.move(q.x,q.y,{steps:12});
    await page.waitForTimeout(300);const moved=await state();assert.notDeepEqual(moved.spoonPosition,before.spoonPosition);assert.equal(moved.loadFraction,1);
    await move(rim);
    await page.waitForFunction(()=>window.__microbeLabTest.state().tools.pourPreview?.capture>=.85);
    await page.waitForTimeout(220);
    assertSideways(await state());
    await page.screenshot({path:path.join(evidence,`29-horizontal-scoop-${mobile?'touch':'mouse'}.png`)});
    await up();
    await page.waitForFunction(()=>{const s=window.__microbeLabTest.state();return s.samples[0].ingredients.flour===50&&!s.tools.settling;});
    await page.locator('[data-tool="rest"]').click();await page.waitForFunction(()=>!window.__microbeLabTest.state().tools.settling);
    const yeast=await page.locator('[data-source="yeast"]').boundingBox();await down({x:yeast.x+yeast.width/2,y:yeast.y+yeast.height/2});
    await page.waitForTimeout(180);const approach=await state();assert.ok(approach.scooping.elapsed>.10,'Approach must progress continuously without an alignment pause');
    await page.screenshot({path:path.join(evidence,`28-scoop-approach-${mobile?'touch':'mouse'}.png`)});
    await page.waitForFunction(()=>{const t=window.__microbeLabTest.state().tools;return t.loaded==='yeast'&&t.loadFraction>.20;});
    const sweepStart=await state();
    const clearance=await page.evaluate(()=>window.__microbeLabTest.scoopClearance());assert.ok(clearance.wall===null||clearance.wall>.01,JSON.stringify(clearance));assert.ok(clearance.bottom===null||clearance.bottom>.01,JSON.stringify(clearance));
    await page.screenshot({path:path.join(evidence,`27-yeast-scoop-${mobile?'touch':'mouse'}.png`)});
    await page.waitForFunction(()=>window.__microbeLabTest.state().tools.scooping?.stage==='lift');
    const liftStart=await state();
    assert.equal(liftStart.loadFraction,1,'Lift starts only after a full scoop');
    await page.waitForFunction(()=>window.__microbeLabTest.state().tools.scooping?.stage==='full');
    const sweepEnd=await state();
    assert.ok(sweepEnd.spoonPosition[0]<sweepStart.spoonPosition[0]-.12,'At a fixed pointer the scoop must sweep from right to left');
    assert.ok(sweepEnd.spoonPosition[1]>liftStart.spoonPosition[1]+.3,'The full scoop must automatically lift above the bowl');
    assertSideways(sweepEnd);
    await up();
    assert.deepEqual(errors,[]);checks.push({input:mobile?'touch':'mouse',emptyScoop:true,loadedScoop:true,jug:true,stirrerPaddleShaftAndTip:true,dragAfterPress:true,completesAfterRelease:true,automaticLift:true,rightToLeftSweep:true,horizontalBeforePour:true,yeastBowlClearance:clearance});
    await context.close();
  }
  const result={passed:true,checks,htmlSha256:createHash('sha256').update(await readFile(path.join(out,'microbe-lab.html'))).digest('hex'),verifiedAt:new Date().toISOString()};
  await writeFile(path.join(evidence,'pickup-verification-report.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}
