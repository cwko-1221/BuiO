import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const dir=path.resolve('artifacts/pokemon-rpg-art-overhaul/terrain-display-density-v1');
await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true});
const results=[];
try {
  for(const dpr of [1,2]) {
    const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:dpr});
    const page=await context.newPage(),errors=[],saves=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/pokemon-rpg/save'))saves.push(r.url());});
    await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview',{waitUntil:'networkidle'});
    await page.getByTestId('continue-game-btn').click();
    await page.getByTestId('overworld-hud').waitFor();
    for(const [width,height]of [[1440,900],[960,600],[390,844]]) {
      await page.setViewportSize({width,height});
      await page.waitForTimeout(350);
      const before=await page.evaluate(()=>({...window.__POKEMON_RPG__.save.position}));
      await page.keyboard.down('s');await page.waitForTimeout(300);await page.keyboard.up('s');
      const sample=await page.evaluate(()=>{
        const r=window.__POKEMON_RPG__.renderer;
        const size=Math.ceil(512*Math.max(1,r.dpr*r.zoom));
        const chunk=r._getTerrainChunk(0,0,r.activeZoneId);
        // Capture actual world draw calls, rather than deriving the expected
        // footprint from the cache dimensions alone.
        const calls=[],original=r.ctx.drawImage;
        r.ctx.drawImage=function(...args){
          if(args[0]===chunk)calls.push(args.slice(1));
          return original.apply(this,args);
        };
        const g=window.__POKEMON_RPG__;
        g.save.position={zone:r.activeZoneId,x:4,z:4,facing:'down'};
        r.resetTrailAt(4,4,'down');
        r.updateWorld({playerPos:g.save.position,isMoving:false,facing:'down'});
        r.ctx.drawImage=original;
        return {dpr:r.dpr,zoom:r.zoom,size,actual:[chunk.width,chunk.height],calls,canvas:[r.canvas.width,r.canvas.height],cacheBytes:r.terrainChunkBytes,position:g.save.position};
      });
      assert.deepEqual(sample.actual,[sample.size,sample.size]);
      assert.ok(sample.calls.length,'Actual world render draws the requested terrain chunk');
      assert.ok(sample.calls.every(args=>args.length===4&&args[2]===512&&args[3]===512),'High-DPR cache retains its 512px world footprint');
      assert.ok(sample.cacheBytes<=128*1024*1024);
      assert.deepEqual(sample.canvas,[width*dpr,height*dpr]);
      await page.screenshot({path:path.join(dir,`${width}x${height}-dpr${dpr}.png`)});
      results.push({viewport:[width,height],before,...sample});
    }
    // A full-resolution desktop camera sweep must evict cached pixels, not
    // grow to the former 140 high-DPR chunk limit.
    if(dpr===2) {
      await page.setViewportSize({width:1440,height:900});
      await page.waitForTimeout(100);
      const sweep=await page.evaluate(()=>{
        const r=window.__POKEMON_RPG__.renderer;
        r.terrainChunks.clear();
        const first=r._getTerrainChunk(-8,-4,r.activeZoneId);
        for(let i=0;i<40;i++)r._getTerrainChunk(i%10-5,Math.floor(i/10)-2,r.activeZoneId);
        const chunks=[...r.terrainChunks.values()];
        return {bytes:r.terrainChunkBytes,actualBytes:chunks.reduce((n,c)=>n+c.width*c.height*4,0),count:chunks.length,firstEvicted:!chunks.includes(first)};
      });
      assert.equal(sweep.bytes,sweep.actualBytes);
      assert.ok(sweep.bytes<=128*1024*1024);
      assert.ok(sweep.firstEvicted&&sweep.count<41);
      results.push({sweep});
    }
    assert.deepEqual(errors,[]);assert.deepEqual(saves,[]);
    await context.close();
  }
  await fs.writeFile(path.join(dir,'result.json'),JSON.stringify({results,visualAcceptance:false,limitation:'This preserves source detail at display density; the rejected painted map remains visually unaccepted.'},null,2));
  console.log('DPR1/2 at three viewports: correct logical footprint, density-aware resize, bounded cache, no page errors or save POSTs. Map visual acceptance remains false.');
} finally {await browser.close();}
