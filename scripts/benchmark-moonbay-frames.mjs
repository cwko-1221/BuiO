// Run against an isolated Vite production build with VITE_COAST3D_PREVIEW=1.
// node scripts/benchmark-moonbay-frames.mjs <dist> <results> [desktop,tablet,phone,lite,android]
// Leave Chrome's vsync intact. Count only frames that reached the game's present(), including gaps due to skips.
// Mobile profiles select the game's alternate rendering paths on this GPU. They are not real device results.
// MOON_MS=10000 MOON_VIEWS=harbour,walk,orbit,square MOON_CPU=4 MOON_SHOTS=1
// CPU throttling normally begins after loading. MOON_EARLY_CPU=1 includes loading and calibration.
// For a recovery run, use MOON_SEED_PIXELS=260000 MOON_VIEWS=patrol MOON_MS=100000 with phone.
// For moving classmates use MOON_VIEWS=crowd MOON_MS=10000 with Chrome and one CPU rate per run.
// For continuous walking while rotating use MOON_VIEWS=walkPan,portPan MOON_MS=11500 MOON_LIGHT=day.
// For the phone low readings use MOON_SEED_PIXELS=260000 MOON_EASE=3
// and MOON_VIEWS=skyPan,plazaPan,marketPan,airMarket,airMarina (fly last).
// MOON_FLY=1 keeps forward thrust on when rotating in the air. MOON_HEIGHT defaults to 42.
// MOON_LIGHT=rain|day|night|dusk selects the in-game weather button after entry.
import { tabsInView } from './lib/tabs-in-view.mjs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { access, mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import sharp from 'sharp';
import { chromium, devices, webkit } from 'playwright';

const [dist, out, names='desktop,tablet,phone,lite,android'] = process.argv.slice(2);
assert.ok(dist && out, 'Supply a preview build directory and a separate results directory');
await access(path.resolve(dist,'index.html'));
const root = path.resolve(import.meta.dirname, '..'), settings = process.env;
const rate = Number(settings.MOON_CPU || 1), duration = Number(settings.MOON_MS || 6000);
const safari = settings.MOON_ENGINE === 'webkit';
const early = settings.MOON_EARLY_CPU === '1';
assert.ok(Number.isFinite(rate) && rate >= 1 && (!safari || rate === 1));
assert.ok(Number.isFinite(duration) && duration >= 1000);
const profiles = {
  desktop: { viewport:{width:1920,height:1080} }, lite: {viewport:{width:1366,height:768}},
  tablet: devices['iPad (gen 7) landscape'], phone: devices['iPhone 13 landscape'],
  android: devices['Pixel 7 landscape'], split: devices['iPad Mini landscape'],
};
const views = { square:[121,112,0], village:[108,134,2.2], market:[72,58,.4], harbour:[146,256,.3],
  garden:[43,91,.5], observatory:[181,45,-.25], marina:[225,92,.8], future:[22,238,.1],
  castle:[331,81,-.75], summit:[557,90,1.2], sky:[], sea:[], walk:[121,112,0], orbit:[146,256,.3],
  walkPan:[121,112,0], portPan:[146,256,.3], spawn:null, patrol:[121,112,0], crowd:null };
Object.assign(views,{skyPan:[123,56,0],plazaPan:[123,56,0],marketPan:[67,61,0],airMarket:[67,61,.6],airMarina:[225,92,1.3]});
const selected = (settings.MOON_VIEWS || 'square,walk,harbour,orbit,market,castle,sky,sea').split(',');
const height=Number(settings.MOON_HEIGHT||42);
const fly=settings.MOON_FLY==='1';
assert.ok(Number.isFinite(height)&&height>30&&height<100,'Expected flight height between 30 and 100');
for(const name of selected)assert.ok(Object.hasOwn(views,name),'Unknown route '+name);
if(settings.MOON_LIGHT)assert.ok(['rain','night','day','dusk'].includes(settings.MOON_LIGHT));
const crowd = selected.includes('crowd') ? await import('./lib/moonbay-benchmark-crowd.mjs') : null;
if(crowd)assert.ok(selected.length===1 && !safari && !early,'Measure crowd by itself under Chromium after entry.');
const temp = await mkdtemp(path.join(os.tmpdir(), 'buio-frames-')), fixture = path.join(temp,'db.json');
await mkdir(out,{recursive:true});
// A random starter egg changes the model, shader variants, movement speed and even camera framing between runs.
const petId='01b6ca2e-3935-42e1-abe4-5647d67dce31',speciesId=settings.MOON_PET||(crowd?'pudding-pig':'cloud-ear-dog');
// Use a returning pupil. A first-time tutorial opens after 1.4 s and blocks movement.
const {fresh}=await import(pathToFileURL(path.join(root,'pet-app/lib/life-rules.mjs')).href);
const db={
  users:[{studentid:'P1',name:'測試',classname:'2A',role:'student',language:'zh-HK',passwordhash:bcrypt.hashSync('fixture',4)}],
  petLifeStates:[{studentId:'P1',state:{...fresh(Date.now()),seed:'a024ec11-21bb',taught:true}}],
  petInstances:[{petId,studentId:'P1',speciesId,xp:0,stage:1,dailyXp:0,dailyXpDate:'',equippedWearables:[],equippedSkills:[]}],
};
crowd?.addClassmates(db);
await writeFile(fixture,JSON.stringify(db));
Object.assign(settings,{BUIO_JSON_DB_FILE:fixture,SUPABASE_DB_URL:'',DATABASE_URL:''});
const require=createRequire(path.join(root,'package.json'));
await require('./pet-app/repositories/pet.repo').ensureStudent('P1');
const store=require('./db/jsonStore');
Object.assign(store.load().petProfiles.find(p=>p.studentId==='P1'),{activePetId:petId,starterEggClaimed:true});
store.save();
const free=createServer().listen(0,'127.0.0.1');
await once(free,'listening');
const port=free.address().port;
await new Promise(resolve=>free.close(resolve));
const baseURL='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['server.js'],{cwd:root,windowsHide:true,stdio:'ignore',env:{
  ...settings,NODE_ENV:'development',PORT:String(port),BUIO_JSON_DB_FILE:fixture,PET_APP_DIST_DIR:path.resolve(dist),
  MOCK_AUTH:'0',SUPABASE_DB_URL:'',DATABASE_URL:'',
}});
const round=x=>Math.round(x*100)/100;
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
function cpuCounters(){
  let idle=0,total=0;
  for(const {times} of os.cpus()){idle+=times.idle;total+=Object.values(times).reduce((a,b)=>a+b,0);}
  return {idle,total};
}
function summary(rows) {
  const gaps=rows.slice(1).map((x,i)=>x.at-rows[i].at);
  const samples=key=>rows.map(x=>x[key]);
  const pct=(a,f)=>round([...a].sort((a,b)=>a-b)[Math.ceil(a.length*f)-1]);
  let worst=null;
  for(let i=0,j=0;i<rows.length;i++){
    // Count the next second (t, t + 1000], including any stall immediately after this frame.
    if(rows.at(-1).at-rows[i].at<1000)break;
    while(j+1<rows.length && rows[j+1].at-rows[i].at<=1000)j++;
    worst=Math.min(worst??Infinity,j-i);
  }
  return {frames:rows.length,fps:round(1000/mean(gaps)),min1s:worst,
    p95:pct(gaps,.95),p99:pct(gaps,.99),max:round(gaps.reduce((a,b)=>Math.max(a,b),0)),over25:gaps.filter(x=>x>25).length,
    over50:gaps.filter(x=>x>=50).length, work:round(mean(samples('work'))),work95:pct(samples('work'),.95),
    preRender:round(mean(samples('before'))),render:round(mean(samples('render'))),
    calls:Math.round(mean(samples('calls'))),triangles:Math.round(mean(samples('tris'))),
    shadowCalls:round(mean(samples('shadowCalls'))),shadowTris:Math.round(mean(samples('shadowTris'))),
    endPixels:rows.at(-1).pixels,level:rows.at(-1).level,
    afterPresentMax:round(rows.reduce((max,r)=>Math.max(max,r.work-r.before-r.render),0))};
}
let browser;
try{
  for(let i=0;i<300;i++){
    if(await fetch(baseURL+'/health/live').then(r=>r.ok).catch(()=>false))break;
    await new Promise(r=>setTimeout(r,150));
  }
  browser=safari?await webkit.launch():tabsInView(await chromium.launch({channel:'chrome',args:['--enable-gpu','--ignore-gpu-blocklist']}));
  for(const name of names.split(',')){
    assert.ok(profiles[name],name);
    const ctx=await browser.newContext({...profiles[name],baseURL});
    let disconnect;
    try{
      assert.ok((await ctx.request.post('/api/auth/login',{data:{studentId:'P1',password:'fixture'}})).ok());
      const page=await ctx.newPage(),errors=[];
      const cdp=rate>1||crowd?await ctx.newCDPSession(page):null;
      if(early)await cdp?.send('Emulation.setCPUThrottlingRate',{rate});
      page.on('pageerror',e=>errors.push(e.message));
      page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300));});
      await page.addInitScript(({seed,memory})=>{
        if(memory>0)localStorage.setItem('moonbay-memory-level-v2',JSON.stringify({level:memory,at:Date.now()}));
        if(seed>0)for(const tier of ['phone','tablet']){
          localStorage.setItem('moonbay-pixels-v1:'+tier+':'+screen.width+'x'+screen.height,String(seed));
        }
        performance.setResourceTimingBufferSize(5000);
        window.longTasks=[];
        if(PerformanceObserver.supportedEntryTypes.includes('longtask'))new PerformanceObserver(list=>{
          for(const e of list.getEntries())window.longTasks.push([e.startTime,e.duration]);
        }).observe({type:'longtask'});
      },{seed:Number(settings.MOON_SEED_PIXELS||0),memory:Number(settings.MOON_MEMORY||0)});
      await page.goto('/pet'+(name==='lite'?'?graphics=lite':''));
      const park=page.locator('[data-tab="park"]').first();
      await park.waitFor({state:'attached'});
      const start=Date.now();
      // Small screens put the shortcut behind the room's phone menu.
      await park.evaluate(button=>button.click());
      await page.locator('.moonbay[data-ready="true"]').waitFor({timeout:120000});
      const ready=Date.now()-start;
      const info=await page.evaluate(()=>{
        const v=window.__moonbay3dView,r=v.renderer,g=r.getContext(),ext=g.getExtension('WEBGL_debug_renderer_info');
        const files=performance.getEntriesByType('resource').filter(e=>/\.glb(\?|$)/.test(e.name));
        const sum=k=>files.reduce((t,e)=>t+e[k],0);
        return {pet:v.options.definition.id,tier:v.tier,memory:v.memory,graphics:v.root.dataset.graphics,screen:[innerWidth,innerHeight,devicePixelRatio],
          activities:!!v.life,lighting:v.lightMode,
          displayed:[r.domElement.clientWidth,r.domElement.clientHeight],
          canvas:[r.domElement.width,r.domElement.height],chip:g.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:g.RENDERER),
          textures:r.info.memory.textures,programs:r.info.programs.length,geometries:r.info.memory.geometries,
          models:files.length,modelWireBytes:sum('encodedBodySize'),modelBytes:sum('decodedBodySize'),
          pixelBudget:v.pixelBudget,trial:v.root.dataset.sharpness,loaded:v.allArtLoaded,deeds:!!v.deeds,
          layers:Object.keys(v.layers),loadLongTasks:window.longTasks.splice(0)};
      });
      assert.equal(info.pet,speciesId);
      assert.ok(info.displayed.every(x=>x>0),'Coast canvas has no layout area');
      console.log(name,ready+'ms',JSON.stringify({...info,loadLongTasks:info.loadLongTasks.length}));
      if(settings.MOON_LIGHT){
        await page.locator('.moonbay [data-sky="'+settings.MOON_LIGHT+'"]').first().evaluate(button=>button.click());
        await page.waitForFunction(light=>window.__moonbay3dView.lightMode===light,settings.MOON_LIGHT);
      }
      if(crowd){
        disconnect=await crowd.movingClassmates(page,baseURL,errors);
        await cdp.send('Performance.enable');
      }
      if(!early)await cdp?.send('Emulation.setCPUThrottlingRate',{rate});
      const layouts=async()=> (await cdp.send('Performance.getMetrics')).metrics.find(m=>m.name==='LayoutCount').value;
      const results={name,engine:browser.version(),ready,info,rate,early,errors,views:{}};
      for(const label of selected){
        if(views[label])await page.evaluate(async({label,view,ease,height})=>{
          const v=window.__moonbay3dView;
          const to=label==='skyPan'?'sky':view.length?null:label;
          if(to && !v.layers[to])await v.openLayer(to);
          const [x,z,yaw=0]=view.length?view:v.layers[to].realm.places[1].at;
          v.camera.rotate(yaw-v.camera.yaw,0);
          if(label.startsWith('air')){
            if(!v.driver){
              const robot=v.fleet.rides.find(r=>r.kind==='robot'&&r.object);
              if(!robot)throw Error('Robot unavailable');
              await window.__moonbay3dPut(null,...robot.at);
              v.nearRide=robot;
              await v.takeRide();
            }
            if(!v.driver)throw Error('Robot not boarded');
            const p=v.driver.position(),y=height;
            Object.assign(v.driver,{x,y,z,aloft:true});
            v.camera.shift(x-p.x,y-p.y,z-p.z);
            v.camera.rotate(yaw-v.camera.yaw,.35-v.camera.pitch);
          }else await window.__moonbay3dPut(to,x,z);
          if(ease===3){
            v.governor.level=v.governor.worst=v.scenery=3;
            v.governor.calmSince=performance.now();
            v.reducedGraphics=true;
          }
        },{label,view:views[label],ease:Number(settings.MOON_EASE),height});
        if(views[label])await page.waitForTimeout(1300);
        const walking=label==='walk'||label.endsWith('Pan')||(fly&&label.startsWith('air'));
        if(walking)await page.keyboard.down('ArrowUp');
        const layoutsBefore=crowd?await layouts():0;
        const cpuStart=cpuCounters();
        const data=await page.evaluate(async({duration,label})=>{
          const v=window.__moonbay3dView, renderFrame=v.renderFrame,present=v.present;
          const rows=[],start=performance.now(),from=window.__moonbay3dPosition();
          const shifts=[],record=()=>shifts.push({t:Math.round(performance.now()-start),pixels:v.pixelBudget,
            level:v.governor?.level,loaded:v.allArtLoaded,deeds:!!v.deeds,held:v.governor?.held,
            textures:v.renderer.info.memory.textures,geometries:v.renderer.info.memory.geometries,
            programs:v.renderer.info.programs.length,
            saved:localStorage.getItem(v.pixelKey())});
          let key='',travelMs=0;
          function steer(code){
            if(key)window.dispatchEvent(new KeyboardEvent('keyup',{code:key}));
            if(code)window.dispatchEvent(new KeyboardEvent('keydown',{code}));
            key=code;
          }
          record();
          const poll=label==='patrol'?setInterval(record,1000):null;
          const meadow=v.island.group.getObjectsByProperty('name','coastal-meadow').at(-1)?.geometry.attributes.cell.data;
          let version=meadow?.version,rebuilds=0;
          let row,t0;
          const peers=label==='crowd'?v.classmates:null,get=peers?.models.get,drop=peers?.dropAvatar;
          let made=0,drops=0,shownTotal=0,minShown=Infinity,connected=Infinity;
          if(peers){
            peers.models.get=function(...args){const rig=get.apply(this,args);if(rig)made++;return rig;};
            peers.dropAvatar=function(id){if(this.avatars.has(id))drops++;return drop.call(this,id);};
          }
          window.longTasks.length=0;
          // Three resets renderer.info after the shadow pass. Count that pass separately.
          const shadow=v.renderer.shadowMap,renderShadow=shadow.render;
          let shadowCalls=0,shadowTris=0;
          shadow.render=function(...args){
            const info=v.renderer.info.render,c=info.calls,t=info.triangles;
            const result=renderShadow.apply(this,args);
            shadowCalls+=info.calls-c;shadowTris+=info.triangles-t;
            return result;
          };
          v.present=function(...args){
            const t=performance.now();
            const result=present.apply(this,args);
            const end=performance.now(),r=this.renderer, u=this.upscaler;
            row={at:this.last,before:t-t0,render:end-t,calls:r.info.render.calls,tris:r.info.render.triangles,
              pixels:u?.active?u.target.width*u.target.height:r.domElement.width*r.domElement.height,
              level:this.governor?.level??(this.scenery||Number(this.reducedGraphics))};
            return result;
          };
          let prev=start;
          v.renderFrame=function(at){
            if(label==='orbit'||label.endsWith('Pan')||label.startsWith('air')){
              this.camera.rotate((at-prev)*Math.PI*2/(label==='orbit'?duration:5400),0);
              prev=at;
            }
            if(label==='patrol'){
              const code=Math.floor(Math.max(0,at-start)/1500)%2?'ArrowDown':'ArrowUp';
              if(code!==key)steer(code);
              if(this.visualSpeed>.1)travelMs+=Math.max(0,at-prev);
              prev=at;
            }
            row=undefined;shadowCalls=shadowTris=0;t0=performance.now();
            renderFrame.call(this,at);
            if(row){
              row.work=performance.now()-t0;row.shadowCalls=shadowCalls;row.shadowTris=shadowTris;
              if(label.endsWith('Pan')||label.startsWith('air')){
                row.x=+this.root.dataset.x;row.z=+this.root.dataset.z;row.yaw=+this.root.dataset.yaw;
                row.height=+this.root.dataset.height;
                row.busy=window.__moonbay3dFades.busy;
              }
              rows.push(row);
              if(peers){
                connected=Math.min(connected,peers.peers.size);
                minShown=Math.min(minShown,peers.avatars.size);
                shownTotal+=peers.avatars.size;
              }
              if(meadow&&version!==meadow.version){version=meadow.version;rebuilds++;}
            }
          };
          await new Promise(resolve=>setTimeout(resolve,duration));
          v.renderFrame=renderFrame;v.present=present;shadow.render=renderShadow;
          if(poll!==null){clearInterval(poll);steer('');}
          record();
          if(peers){peers.models.get=get;peers.dropAvatar=drop;}
          const classmates=peers?{made,drops,connected,minShown,meanShown:shownTotal/rows.length,shown:peers.avatars.size}:undefined;
          return {rows,from,to:window.__moonbay3dPosition(),shifts,travelMs,rebuilds,classmates,lighting:v.lightMode,
            district:v.root.dataset.district,longTasks:window.longTasks.slice(),cuts:v.governor?.cuts,
            realm:v.realm?.id||'town',graphics:v.root.dataset.graphics};
        },{duration,label});
        const cpuEnd=cpuCounters();
        if(walking)await page.keyboard.up('ArrowUp');
        assert.ok(data.rows.length>1,label+' no frames');
        if(label==='walk')assert.ok(Math.hypot(data.to.x-data.from.x,data.to.z-data.from.z)>.2,'walk did not move');
        if(label.startsWith('air')){
          assert.ok(data.rows.every(r=>r.height>30),'robot left flight');
          assert.ok(data.rows.some(r=>Math.abs(Math.sin(r.yaw-data.rows[0].yaw))>.2),'camera did not turn');
          if(fly)assert.ok(data.rows.some(r=>Math.hypot(r.x-data.rows[0].x,r.z-data.rows[0].z)>1),'robot did not fly forward');
        }
        if(label.endsWith('Pan')){
          const first=data.rows[0];
          assert.ok(data.rows.some(r=>Math.hypot(r.x-first.x,r.z-first.z)>.2),'walk did not move');
          assert.ok(data.rows.some(r=>Math.abs(Math.sin(r.yaw-first.yaw))>.2),'camera did not turn');
        }
        if(label==='patrol')assert.ok(data.travelMs>duration*.8,'pet was not travelling');
        if(views[label]?.length===0)assert.equal(data.realm,label);
        if(label==='skyPan')assert.equal(data.realm,'sky');
        const stats=summary(data.rows);
        if(crowd){
          // A discarded avatar may still be loading at the last frame. Check actual socket
          // membership and keep the visible count as a measurement of that churn.
          assert.equal(data.classmates.connected,db.users.length-1,'Missing classmate connections');
          assert.ok(data.classmates.meanShown>=4,'Too few visible classmates to measure');
          Object.assign(stats,data.classmates,{layouts:(await layouts())-layoutsBefore});
        }
        stats.hostBusy=round(100*(1-(cpuEnd.idle-cpuStart.idle)/Math.max(1,cpuEnd.total-cpuStart.total)));
        results.views[label]={stats,...data};
        console.log(name,label,JSON.stringify(stats));
        if(settings.MOON_SHOTS==='1'){
          const shot=await page.screenshot({path:path.join(out,name+'-'+label+'.png'),scale:'css'});
          // An accelerated browser can report valid WebGL frames behind a blank compositor surface.
          const {width,height}=await sharp(shot).metadata();
          const centre=await sharp(shot).extract({left:Math.floor(width*.32),top:Math.floor(height*.3),
            width:Math.floor(width*.36),height:Math.floor(height*.36)}).toBuffer();
          stats.centreVariation=(await sharp(centre).stats()).channels.slice(0,3).map(c=>round(c.stdev));
          assert.ok(Math.max(...stats.centreVariation)>3,'Blank centre in '+name+' '+label);
        }
        await writeFile(path.join(out,name+'.json'),JSON.stringify(results));
      }
      assert.deepEqual(errors,[]);
    }finally{disconnect?.();await ctx.close();}
  }
}finally{
  await browser?.close();
  if(server.exitCode===null){const stop=once(server,'exit');server.kill();await stop;}
  await rm(temp,{recursive:true,force:true});
}
