import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import * as T from 'three';

const server = await createServer({
  root: fileURLToPath(new URL('../', import.meta.url)),
  configFile: false, server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
});
after(() => server.close());
const load = file => server.ssrLoadModule('/src/coast3d/' + file + '.ts');
const { SceneryGovernor, FrameCapProbe, affordable, startingLevel, PHONE_MIN_FRAME_MS } = await load('governor');
const { Fades } = await load('fade');
const { distributeGrove } = await load('grove-lod');
const { InstanceView, sameFraming, tileBindings } = await load('instance-view');
const { FrameHistory } = await load('frame-history');
const { programsReady } = await server.ssrLoadModule('/src/game/programs-ready.ts');
const { releasePictures, memoryLevel, spareMore, mayReopen } = await load('memory');
const { detectDeviceTier, wideScreen } = await load('device');
const { predictLayer, streamBudget, frameSlices, floorStrips } = await load('realms/stream');
const { bakeFloor, floorGrid, sampleFloor } = await load('realms/seabed');

test('approaching the sea anticipates a run, not parallel travel, retreat or mountain height', () => {
  const shore = (x, z) => 100 - z;
  const want = (z, heading, level = 2, snow = false) =>
    predictLayer(20, z, snow ? 120 : 2, 6, heading, false, false, false, [195,45], shore, snow, level);
  assert.equal(want(70, 0), 'sea');
  assert.equal(want(70, Math.PI), undefined);
  assert.equal(want(70, Math.PI / 2), undefined);
  assert.equal(want(70, 0, 4), undefined);
  assert.equal(want(89, 0, 4), 'sea');
  assert.equal(want(10, 0, 2, true), undefined);
  assert.equal(predictLayer(191,44,5,0,0,false,false,false,[195,45],shore,false,3),'sky');
  assert.equal(predictLayer(121,117,4,0,0,false,false,false,[195,45],()=>50,false,2),undefined);
});

test('background work shrinks on slow frames but continues at the floor', () => {
  const idle = streamBudget(4, 16.7, false, 2);
  assert.ok(streamBudget(4, 16.7, false, 4) < idle);
  assert.ok(streamBudget(11, 16.7, false, 2) < idle);
  assert.ok(streamBudget(4, 33.3, false, 2) < streamBudget(4, 33.3, true, 2));
  assert.ok(streamBudget(140, 250, false, 4) > 0);
});

test('hidden streaming waits for a visible frame and abort cancels a pending frame', async t => {
  const keys = ['document','requestAnimationFrame','cancelAnimationFrame'];
  const old = keys.map(k=>Object.getOwnPropertyDescriptor(globalThis,k));
  t.after(()=>keys.forEach((k,i)=>old[i]?Object.defineProperty(globalThis,k,old[i]):delete globalThis[k]));
  let next, advances=0;
  globalThis.document = {hidden:true};
  globalThis.requestAnimationFrame = fn => { next=fn;return 1; };
  globalThis.cancelAnimationFrame = () => { next=undefined; };
  const controller=new AbortController(), pause=frameSlices(controller.signal,()=>{advances++;return 1;});
  const work=pause();
  next();
  assert.equal(advances,0);
  document.hidden=false;
  next();await work;
  assert.equal(advances,1);
  const pending=pause(true);
  controller.abort();
  await assert.rejects(pending,{name:'AbortError'});
  assert.equal(next,undefined);
  await assert.rejects(pause(),{name:'AbortError'});
});

test('seabed collision strips preserve every indexed vertex including strip boundaries', () => {
  const vertices=Float32Array.from({length:3*12400},(_,i)=>i+.25);
  const faces=Uint16Array.from({length:3*7101},(_,i)=>Math.floor(i/3)+(i%3===2?291:i%3));
  let n=0;
  for(const part of floorStrips(vertices,faces)){
    assert.ok(part.indices.length<=3*2400);
    assert.equal(part.indices.length%3,0);
    for(const id of part.indices){
      for(let axis=0;axis<3;axis++)assert.equal(part.vertices[3*id+axis],vertices[3*faces[n]+axis]);
      n++;
    }
  }
  assert.equal(n,faces.length);
});

test('compact height and colour data match the procedural fallback at every grid point', () => {
  const {points,across,down,x0,z0,step}=floorGrid(3.2);
  const bytes=bakeFloor(), heights=new Float32Array(bytes.buffer,0,points);
  assert.equal(bytes.length,points*8);
  const paint=new Uint8Array(points*4);
  for(let j=0,n=0;j<=down;j++)for(let k=0;k<=across;k++,n++){
    assert.ok(Number.isFinite(heights[n]));
    assert.equal(heights[n],Math.fround(sampleFloor(x0+k*step,z0+j*step,paint,n*4)));
  }
  assert.deepEqual(paint,bytes.subarray(points*4));
});

function replay({ capped = false, pixels = 520000, least = 260000, base = 0 } = {}) {
  const g = new SceneryGovernor({ pixels, least, capped, base });
  let t = 0;
  return { g, now: () => t, run(ms, n = 1) { while (n-- > 0) { g.tick(ms, t += ms); if (g.wantsProbe) g.settleCap(false); } } };
}
/** A phone at play: its chip takes `rest` ms a frame and `each` ms a megapixel, and slows as it warms. Frames come on a 60 Hz beat. */
function warmPhone(g, { rest = 3, each = 8, heat = 2.5, warm = 60000, seconds = 240, cap = 16.67 } = {}) {
  let t = 0, seed = 7;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647, log = [];
  while (t < seconds * 1000) {
    const slow = 1 + (heat - 1) * Math.min(1, t / warm), place = 1 + .12 * Math.sin(t / 7000);
    const gap = Math.max(1, Math.ceil((rest + each * g.pixels / 1e6) * slow * place * (.95 + .1 * random()) / cap - .02)) * cap;
    t += gap;
    const was = g.pixels;
    g.tick(gap, t);
    assert.ok(g.pixels <= was, 'never up during a visit');
    if (g.wantsProbe) g.settleCap(cap > 20);
    log.push([t, gap]);
  }
  const rate = (a, b) => { const some = log.filter(([at]) => at >= a * 1000 && at < b * 1000); return some.length * 1000 / some.reduce((sum, [, gap]) => sum + gap, 0); };
  return { rate };
}
/** The sharpness chosen for a chip that takes `rest` ms a frame and `each` ms a megapixel. */
const choose = (rest, each, { js = 3, frame = 16.7, least = 330000, most = 1600000 } = {}) => {
  const at = pixels => ({ pixels, ms: js + rest + each * pixels / 1e6 });
  return affordable({ low: at(330000), high: at(900000), js, frame, least, most });
};

test('the sharpness for a visit leaves a third of every frame free', () => {
  for (const [rest, each] of [[2, 6], [3, 9], [4, 12]]) {
    const pixels = choose(rest, each), spent = rest + each * pixels / 1e6;
    assert.ok(pixels === 1600000 || Math.abs(spent - 16.7 * .62) < .1, `${rest}+${each}: ${pixels}`);
  }
  assert.equal(choose(1, 1), 1600000, 'a strong chip gets all that is worth shading');
  assert.equal(choose(9, 30), 330000, 'a weak one never less than can be looked at');
  assert.equal(choose(12, 1.5, { js: 30 }), 1600000, 'a slow processor is no reason for a blurred picture');
  assert.ok(choose(3, 9, { frame: 33.3 }) > choose(3, 9), 'thirty frames a second leave twice the time');
  assert.equal(affordable({ low: { pixels: 3e5, ms: 5 }, high: { pixels: 9e5, ms: 4.8 }, js: 4, frame: 16.7, least: 3e5, most: 1e6 }), 1e6, 'noise is not a cost');
});

test('a trial that cannot tell the two sizes apart never ends in the sharpest picture on a chip that is plainly too slow', () => {
  // A computer without a graphics card, timed while other things were being sent to it.
  const pixels = affordable({ low: { pixels: 330000, ms: 755 }, high: { pixels: 900000, ms: 717 }, js: 4, frame: 16.7, least: 330000, most: 1600000 });
  assert.equal(pixels, 330000);
  // The page's own time is not the chip's: an iPad with a slow processor keeps its sharpness.
  assert.equal(affordable({ low: { pixels: 420000, ms: 36.6 }, high: { pixels: 1008000, ms: 28.1 }, js: 30.3, frame: 16.7, least: 420000, most: 1900000 }), 1900000);
});

test('a slow processor starts with spare scenery', () => {
  assert.deepEqual([3, 8, 14].map(js => startingLevel(js, 16.7)), [0, 1, 2]);
  assert.equal(startingLevel(8, 33.3), 0);
});

test('an occasional double frame is not sustained overload', () => {
  const { g, run } = replay();
  for (let i = 0; i < 40; i++) { run(1000 / 60, 118); run(1000 / 30); }
  assert.equal(g.level, 0);
});

test('a shader wait follows the live programs and stops when the room is closed', async () => {
  const room = new AbortController();
  const renderer = { info: { programs: [] } };
  let checks = 0;
  const pending = { isReady() { checks++; return false; } };
  renderer.info.programs.push(pending);
  const job = programsReady(renderer,room.signal);
  assert.equal(checks,1);
  // Leaving before the parallel compiler has finished releases the material.
  room.abort();
  renderer.info.programs = [{ isReady() { assert.fail('polled after leaving'); } }];
  await job;
  assert.equal(checks,1);

  const coast = new AbortController();
  renderer.info.programs = [pending];
  const second = programsReady(renderer,coast.signal);
  renderer.info.programs = [{isReady() { checks++;return true; }}];
  await second;
  assert.equal(checks,3);
  renderer.info.programs = null;
  await programsReady(renderer,coast.signal);
});

test('the camera clips individual instances and preserves source slots, colours, shadows and fades', () => {
  const camera=new T.PerspectiveCamera(60, 1, .1, 200);
  const world=new T.Group(), tile=new T.Group(), clips=new InstanceView();
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),4);
  world.add(tile,clips.group);tile.add(mesh);
  mesh.castShadow=true;
  const place=(i,x,z)=>mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(x,0,z));
  place(0,-70,-10);place(1,0,-10);place(2,0,25);place(3,6,-10);
  mesh.setColorAt(1,new T.Color(0xff6600));
  mesh.setColorAt(3,new T.Color(0x123456));
  world.updateMatrixWorld(true);
  const source=mesh.instanceMatrix.array.slice();
  clips.add(mesh);
  const render=(shadow=false)=>{
    camera.updateMatrixWorld();
    clips.apply(camera,shadow,m=>{m.visible=false;});
    const result=mesh.visible?mesh:clips.group.children[0];
    clips.restore();mesh.visible=true;
    return result;
  };
  const visible=render(),v=visible.instanceMatrix.version;
  assert.equal(visible.count,2,'the edge of the camera has a margin');
  assert.deepEqual(visible.instanceMatrix.array.slice(0,16),source.slice(16,32));
  assert.deepEqual(visible.instanceColor.array.slice(3,6),mesh.instanceColor.array.slice(9,12));
  assert.equal(render().instanceMatrix.version,v,'still view reuses the GPU buffer');
  assert.equal(render(true),mesh,'off screen shadow casters are preserved');
  camera.rotation.y=Math.PI;
  assert.equal(render().count,1);
  assert.deepEqual(mesh.instanceMatrix.array,source);
  place(2,0,-25);mesh.instanceMatrix.needsUpdate=true;
  assert.equal(render(),undefined,'a batch can leave the frame while the camera is still');
  mesh.onBeforeRender=()=>{};
  assert.equal(render(),mesh,'a fade uses the original mesh');
  let disposed=false;
  visible.addEventListener('dispose',()=>{disposed=true;});
  clips.clear();assert.ok(disposed);
  mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();
});

test('tiles keep separate vertex array bindings without duplicating the underlying buffers', () => {
  const bind=tileBindings(), source=new T.BoxGeometry();
  source.computeBoundingSphere();
  source.setDrawRange(0,24);
  const a=bind(source),b=bind(source),c=bind(source);
  assert.equal(a,source);
  assert.equal(new Set([a.id,b.id,c.id]).size,3);
  for(const tile of [b,c]){
    assert.equal(tile.index,source.index);
    for(const [k,attr] of Object.entries(source.attributes))assert.equal(tile.getAttribute(k),attr);
    assert.deepEqual(tile.groups,source.groups);
    assert.deepEqual(tile.drawRange,source.drawRange);
    assert.deepEqual(tile.boundingSphere,source.boundingSphere);
  }
  for(const tile of [a,b,c])tile.dispose();
});

test('on-device worst second tracks submitted frames across long stalls, maps and recovery', () => {
  const h=new FrameHistory();
  const frame=(t,area='harbour')=>h.frame(t,area,{x:146.2,z:256.1},150);
  for(let t=0;t<1000;t+=16)frame(t);
  assert.equal(h.worst,undefined);
  frame(1400);
  assert.equal(h.worst.frames,38); // (400,1400] includes the frame at 1400.
  assert.equal(h.worst.district,'harbour');
  h.pause();
  for(let t=9000;t<=10200;t+=20)frame(t,'square');
  assert.equal(h.worst.frames,38);
  h.pause();
  for(let t=63000;t<=64000;t+=20)frame(t,'square');
  assert.equal(h.worst.frames,50);
  assert.equal(h.worst.district,'square');
});

test('the phone limiter does not halve 96 or 100 Hz to below 55 fps', () => {
  assert.ok(PHONE_MIN_FRAME_MS > 0);
  for (const hz of [60, 75, 90, 96, 100, 108, 110, 115, 120, 144, 165, 240]) {
    let last = 0, rendered = 0;
    for (let i = 1; i <= hz * 10; i++) {
      const at = Math.round(i * 10000 / hz) / 10;
      if (at - last >= PHONE_MIN_FRAME_MS) { rendered++; last = at; }
    }
    assert.ok(rendered >= 550, hz + ' Hz: ' + rendered / 10);
    if (hz === 120) assert.equal(rendered, 600);
  }
});

test('the follow camera can ease through small lens changes within the culling margin', () => {
  const camera=new T.PerspectiveCamera(48, 1.7, .1, 620);
  const reference=camera.projectionMatrix.clone();
  for(const aspect of [.55, 1, 1.7, 2.3]){
    camera.aspect=aspect;
    for(let i=0;i<=80;i++){
      camera.fov=48-i*.1;
      camera.updateProjectionMatrix();
      if(!sameFraming(camera.projectionMatrix,reference))continue;
      for(const k of [0,5]){
        const half=m=>Math.atan(1/m.elements[k]);
        assert.ok(Math.abs(half(camera.projectionMatrix)-half(reference))<.008);
      }
    }
  }
  camera.fov=47.9;camera.aspect=1.7;camera.updateProjectionMatrix();
  assert.ok(sameFraming(camera.projectionMatrix,reference));
  camera.fov=46;camera.updateProjectionMatrix();
  assert.ok(!sameFraming(camera.projectionMatrix,reference),'measure cumulative change from the last refresh');
  camera.fov=48;camera.far=700;camera.updateProjectionMatrix();
  assert.ok(!sameFraming(camera.projectionMatrix,reference));
});

test('persistent 48–54 fps is pressure even with no individual frame above 21 ms', () => {
  for (const fps of [48, 50, 54]) {
    const {g, run} = replay();
    run(1000/fps, 150);
    assert.ok(g.level > 0, fps + ' fps');
    assert.ok(g.pixels < 520000);
  }
  const {g, run} = replay();
  for (let i = 0; i < 500; i++) { run(19); run(14.33); }
  assert.equal(g.level, 0);
  assert.equal(g.cuts, 0);
});

test('slow CPU work lowers scenery, not the resolution of the town', () => {
  const g = new SceneryGovernor({pixels:640000,least:300000});
  let now = 0;
  for (let i = 0; i < 400; i++) g.tick(20, now+=20, true, 17);
  assert.equal(g.level, 3);
  assert.equal(g.pixels, 640000);
  for (let i = 0; i < 180; i++) g.tick(25, now+=25, true, 5);
  assert.ok(g.pixels < 640000);
});

test('over-budget CPU submissions get prompt relief, then the initial detail can return', () => {
  const g=new SceneryGovernor({pixels:640000,least:300000});
  let t=0;
  for(let i=0;i<10;i++)g.tick(25,t+=25,true,22,true);
  assert.equal(g.level,3);
  assert.equal(g.pixels,640000);
  const cold=new SceneryGovernor({pixels:520000,least:260000,base:2,initial:3});
  assert.equal(cold.level,3);
  for(let i=0;i<3700;i++)cold.tick(16.67,t+=16.67,true,8,true);
  assert.equal(cold.level,2);
});

test('persistent extra GPU time still gets relief after exhausting CPU-side options', () => {
  const g=new SceneryGovernor({pixels:520000,least:260000});
  let now=0;
  for(let i=0;i<220;i++)g.tick(40,now+=40,true,15);
  assert.equal(g.level,3);
  assert.ok(g.pixels<520000);
});

test('a crowd can saturate the CPU before the streaming average catches up', () => {
  const g=new SceneryGovernor({pixels:520000,least:260000});
  let now=0, average=5;
  function frame(gap,work) {
    g.tick(gap,now+=gap,true,average);
    g.submitted(work);average+=.08*(work-average);
  }
  for(let i=0;i<100;i++)frame(16.67,5);
  // Previous frame costs around 22–24 ms, but the long average is still ~14 ms.
  for(const gap of [16.7,16.7,16.7,33.3,33.3,16.7,33.3,33.3])frame(gap,24);
  assert.ok(average<16.7);
  assert.equal(g.level,3);
  assert.equal(g.cuts,0);
  g.pause();
  assert.equal(g.shortWork,0);
});

test('recommendations require stable travel, including after a pause or a partial load', () => {
  const g=new SceneryGovernor({pixels:520000,least:260000,recoverTo:520000});
  let now=0;
  const run=(ms,n,active=true,settled=true)=>{
    for(let i=0;i<n;i++)g.tick(ms,now+=ms,settled,4,active);
  };
  run(25,40);
  assert.ok(g.cuts>0);
  run(16.67,2000,false);
  run(16.67,2000,true,false);
  run(16.67,600);
  g.pause();now+=500000;
  run(16.67,600);
  assert.equal(g.takeRecommendation(),undefined);
  run(16.67,350);
  assert.equal(g.takeRecommendation(),g.pixels);
  assert.equal(g.takeRecommendation(),undefined,'persist only once');
  const phone=new SceneryGovernor({pixels:520000,least:260000});
  for(let i=0;i<19000;i++)phone.tick(16.67,now+=16.67,true,4,false);
  assert.equal(phone.takeRecommendation(),undefined);
  for(let i=0;i<19000;i++)phone.tick(16.67,now+=16.67,true,4,true);
  assert.equal(phone.takeRecommendation(),598000);
  assert.equal(phone.takeRecommendation(),undefined);
});

test('desktop adapts at sustained 50 fps and does not recover on slow GPU frames with light JS', () => {
  const g = new SceneryGovernor({pixels:0,least:0});
  let now = 0;
  const run = (gap, frames) => { while (frames--) g.tick(gap, now+=gap, true, 4); };
  run(16.67, 100); run(50, 1); run(16.67, 120);
  assert.equal(g.level, 0);
  run(20, 100);
  assert.ok(g.level > 0);
  run(20, 2500);
  assert.equal(g.level, 3);
  run(16.67, 4300);
  assert.equal(g.level, 0);
});

test('sharpness recovers cautiously during active play and backs off after an unsuccessful raise', () => {
  const g = new SceneryGovernor({pixels:520000,least:260000,recoverTo:520000});
  let now = 0;
  const run = (gap, frames, work = 4, active = true, settled = true) => {
    while (frames--) g.tick(gap, now+=gap, settled, work, active);
  };
  run(25, 35);
  const lowered = g.pixels;
  assert.ok(lowered < 520000);
  run(16.67, 6000, 4, false);
  run(16.67, 6000, 4, true, false);
  run(16.67, 6000, 14);
  assert.equal(g.pixels, lowered);
  run(16.67, 1200);
  g.pause(); now += 600000;
  run(16.67, 1200);
  assert.equal(g.pixels, lowered, 'time away is not evidence of headroom');
  run(16.67, 1800);
  assert.ok(g.pixels > lowered && g.pixels <= lowered * 1.16);
  run(25, 35);
  assert.ok(g.pixels <= lowered);
  run(16.67, 9000);
  assert.ok(g.pixels <= lowered, 'the failed higher setting is not retried');
});

test('one dropped frame every ten seconds does not trap a recovered phone at low quality', () => {
  const replay=every=>{
    const g=new SceneryGovernor({pixels:520000,least:260000,recoverTo:520000});
    let now=0;
    for(let i=0;i<45;i++)g.tick(25,now+=25,true,5,true);
    const low=g.pixels;
    for(let i=1;i<=10800;i++){
      const gap=i%every===0?33.33:16.67;
      g.tick(gap,now+=gap,true,5,true);
    }
    return {g,low};
  };
  const rare=replay(600),frequent=replay(60);
  assert.equal(rare.g.level,0);
  assert.ok(rare.g.pixels>rare.low);
  assert.equal(frequent.g.pixels,frequent.low);
});

test('a phone that slows as it warms keeps its pace, however sharp it began', () => {
  for (const pixels of [1600000, 520000]) {
    const { g } = replay({ pixels }), { rate } = warmPhone(g);
    assert.ok(rate(90, 240) >= 57, pixels + ' once warm: ' + rate(90, 240));
    for (let s = 10; s < 230; s += 10) assert.ok(rate(s, s + 10) >= 50, pixels + ' at ' + s + ' s: ' + rate(s, s + 10));
    assert.ok(g.cuts <= 5, 'few changes to the picture: ' + g.cuts);
    // The next visit begins where this one held, and stays there.
    const again = replay({ pixels: g.pixels }).g, second = warmPhone(again, { warm: 1 });
    assert.ok(second.rate(0, 240) >= 57, 'next time: ' + second.rate(0, 240));
    assert.ok(again.cuts <= 1);
  }
});

test('a strong phone keeps all it began with', () => {
  const { g } = replay({ pixels: 1600000 });
  assert.ok(warmPhone(g, { rest: 2, each: 2.2, heat: 1.5 }).rate(0, 240) > 59.5);
  assert.equal(g.pixels, 1600000);
  assert.equal(g.level, 0);
});

test('passing trouble thins the scenery without sacrificing pixels', () => {
  const { g, run } = replay();
  for (let i = 0; i < 3; i++) { run(33.4, 2); run(50.1); run(16.7, 4); run(33.4, 2); run(16.7, 120); }
  assert.ok(g.level > 0);
  assert.equal(g.pixels, 520000);
  // Slow throughout, yet something is still being fetched.
  let t = 1e6;
  for (let i = 0; i < 200; i++) g.tick(50, t += 50, false);
  assert.equal(g.pixels, 520000);
});

test('lateness that comes and goes but does not end costs a few pixels in the end', () => {
  const { g, run } = replay();
  for (let i = 0; i < 60 && g.pixels === 520000; i++) { run(33.4); run(16.7, 7); }
  assert.ok(g.level >= 2, 'the scenery first');
  assert.ok(g.pixels >= 520000 * .85 && g.pixels < 520000, 'then a small step: ' + g.pixels);
});

test('calm brings the scenery back, later each time it proves too soon, and never below a slow page\'s own level', () => {
  const { g, run } = replay({ pixels: 260000 });
  run(50, 200);
  assert.equal(g.level, 3);
  run(16.7, 1100);
  assert.equal(g.level, 3, 'not within eighteen seconds');
  run(16.7, 4200);
  assert.equal(g.level, 0);
  const trying = replay({ pixels: 260000 }), relieved = [];
  let was = 0;
  while (trying.now() < 900000) {
    trying.run(trying.g.level ? 16.7 : 50);
    if (trying.g.level < was) relieved.push(trying.now());
    was = trying.g.level;
  }
  assert.ok(relieved.length <= 8, 'it does not come and go: ' + relieved.length);
  const slow = replay({ base: 1 });
  slow.run(16.7, 9000);
  assert.equal(slow.g.level, 1);
  slow.run(50, 400);
  assert.equal(slow.g.level, 3);
  assert.ok(slow.g.pixels >= 520000 * .59, 'a slow page is no reason for a blur');
});

test('a display held to thirty is judged by its own beat, and by sixty again once it is free', () => {
  const { g, run } = replay({ capped: true });
  run(1000 / 30, 1900);
  assert.equal(g.level, 0);
  run(16.66, 18);
  assert.equal(g.held, false);
  assert.equal(g.level, 0);
  assert.equal(g.cuts, 0, '30 Hz samples no longer count against 60 Hz');
  run(50, 40);
  assert.ok(g.pixels < 520000);
});

test('a cap check observes five live frames without waiting for the GPU or leaking fences', t => {
  let now=0, check, pending=0, status=1;
  globals(t,{
    performance:{now:()=>now},
    setTimeout:(fn,ms)=>{assert.equal(ms,11);check=fn;return 1;},
    clearTimeout:()=>{check=undefined;},
  });
  const gl={
    ALREADY_SIGNALED:1,CONDITION_SATISFIED:2,SYNC_GPU_COMMANDS_COMPLETE:3,TIMEOUT_EXPIRED:4,
    fenceSync(){pending++;return {};},deleteSync(){pending--;},
    isContextLost:()=>false,
    clientWaitSync(sync,flags,timeout){assert.equal(timeout,0);return status;},
  };
  const run=states=>{
    const probe=new FrameCapProbe();
    for(const state of states){
      status=state;
      const at=now;
      now+=4;
      assert.equal(probe.afterFrame(gl,33.33,at),undefined);
      assert.equal(pending,1);
      now+=11;check();now=at+33.33;
      assert.equal(pending,0);
    }
    return probe.afterFrame(gl,33.33,now);
  };
  assert.equal(run([1,2,1,4,4]),true);
  assert.equal(run([4,1,4,4,1]),false);
  const probe=new FrameCapProbe();
  assert.equal(probe.afterFrame(gl,16.67,now),false);
  probe.afterFrame(gl,33.33,now-4);
  probe.dispose();
  assert.equal(pending,0);
  assert.equal(check,undefined);
});

test('a pending display check keeps quality stable and can be cancelled on navigation', () => {
  const g=new SceneryGovernor({pixels:520000,least:260000});
  let t=0;
  for(let i=0;i<16;i++)g.tick(33.33,t+=33.33,true,5);
  assert.equal(g.wantsProbe,true);
  assert.equal(g.cuts,0);
  assert.equal(g.level,0);
  g.pause();
  assert.equal(g.wantsProbe,false);
});

test('Low Power Mode begun during play is recognised before it costs anything', () => {
  let t = 0, looks = 0;
  const g = new SceneryGovernor({ pixels: 900000, least: 260000 });
  for (let i = 0; i < 400; i++) g.tick(16.67, t += 16.67);
  for (let i = 0; i < 12000; i++) { g.tick(33.33, t += 33.33); if (g.wantsProbe) { looks++; g.settleCap(true); } }
  assert.equal(looks, 1);
  assert.equal(g.pixels, 900000);
  assert.equal(g.level, 0);
});

test('time away from play proves nothing', () => {
  const { g, run } = replay();
  run(33.3, 3);
  g.pause();
  run(33.3, 3);
  assert.equal(g.level, 0);
});

test('a fast flight finishes the outgoing shadow without oscillation or a third map', async () => {
  const { ShadowFade } = await load('shadow-fade');
  const { shadowPrevFocus, installGenshinShadowFade } = await load('genshin-npr');
  installGenshinShadowFade();
  assert.match(T.ShaderChunk.shadowmap_pars_fragment, /gMapEdge/);
  assert.match(T.ShaderChunk.lights_fragment_begin, /gShadowPrevFocus\.w/);
  const sun = new T.DirectionalLight(), fade = new ShadowFade(new T.Scene(), sun);
  const a = new T.WebGLRenderTarget(8, 8), b = new T.WebGLRenderTarget(8, 8);
  sun.shadow.map = a;
  fade.previous.shadow.map = b;
  const renderer = { shadowMap: { needsUpdate: false } };
  fade.hold(renderer);
  renderer.shadowMap.needsUpdate = true;
  fade.hold(renderer);
  assert.equal(sun.shadow.map, b);
  assert.equal(fade.previous.shadow.map, a);
  let last = 1, t = 0;
  for (const travel of [0, .5, .7, .6, .95, 1]) {
    fade.step(t += 16, 0, 0, 0, travel);
    assert.ok(shadowPrevFocus[3] <= last);
    last = shadowPrevFocus[3];
  }
  assert.equal(last, 0);
  renderer.shadowMap.needsUpdate = false;
  fade.hold(renderer);
  assert.equal(sun.shadow.map, a);
  fade.reset();
  assert.equal(fade.blending, false);
  fade.dispose();
  sun.shadow.dispose();
});

test('a reversal preserves each tree mesh’s mask and a map resolves an unfinished swap', () => {
  const group = () => [0, 1, 2].map(() => {
    const g = new T.BoxGeometry();
    g.setAttribute('door', new T.InstancedBufferAttribute(new Float32Array(2), 2));
    return new T.InstancedMesh(g, new T.MeshBasicMaterial(), 1);
  });
  const trees = group(), doors = group();
  const grove = distributeGrove(trees, doors, [], () => false);
  const put = (x, overview = false) => grove.place(x, 0, overview, [15, 30]);
  const mask = () => doors.slice(0, 2).map(m => [...m.geometry.attributes.door.array]);
  put(0); put(25); grove.step(100); grove.step(200);
  const original = mask();
  put(0);
  assert.deepEqual(mask(), original);
  put(50);
  assert.equal(doors[2].count, 1);
  put(50, true);
  assert.equal(trees[2].count, 1);
  assert.ok(doors.every(o => !o.visible));
});

test('a likeness for afar loses triangles but neither its outline nor its colours', async () => {
  const { coarser, grain } = await load('coarser');
  const ball = new T.SphereGeometry(2, 48, 32), count = ball.getAttribute('position').count;
  const side = new Uint8Array(count * 3);
  for (let i = 0; i < count; i++) side[i * 3 + (ball.getAttribute('position').getX(i) < 0 ? 0 : 2)] = 255;
  ball.setAttribute('color', new T.BufferAttribute(side, 3, true));
  const far = coarser(ball, grain(ball, 10));
  assert.ok(far.index.count < ball.index.count * .5);
  assert.equal(ball.index.count, 48 * 31 * 2 * 3 - 0, 'the near shape is left alone');
  far.computeBoundingBox();
  for (const axis of ['x', 'y', 'z']) assert.ok(far.boundingBox.max[axis] > 1.8 && far.boundingBox.max[axis] < 2.05);
  const at = far.getAttribute('position'), colour = far.getAttribute('color'), n = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3();
  assert.ok(colour.normalized && colour.array instanceof Uint8Array);
  for (let i = 0; i < far.index.count; i++) assert.ok(far.index.getX(i) < at.count);
  for (let i = 0; i < far.index.count; i += 3) {
    const [p, q, r] = [0, 1, 2].map(k => new T.Vector3().fromBufferAttribute(at, far.index.getX(i + k)));
    n.crossVectors(a.subVectors(q, p), b.subVectors(r, p));
    assert.ok(n.dot(p.add(q).add(r)) > -1e-3, 'no face is turned inside out');
  }
  const flat = new T.PlaneGeometry(1, 1);
  assert.equal(coarser(flat, .01), flat, 'nothing to gain: the same shape');
});

test('near and far objects partition all 16 stencil levels during a reversal', () => {
  const fades = new Fades(), a = new T.Mesh(), b = new T.Mesh();
  const before = a.onBeforeRender;
  b.visible = false;
  const mask = mesh => {
    const m = mesh.material, args = [null, null, null, mesh.geometry, m];
    mesh.onBeforeRender(...args);
    const ref = m.stencilRef;
    mesh.onAfterRender(...args);
    assert.ok(!m.stencilWrite);
    return ref;
  };
  fades.set(a, false); fades.set(b, true, 1);
  for (let i = 0; i < 40; i++) {
    if (i === 21) { fades.set(a, true); fades.set(b, false, 1); }
    fades.update(.016);
    assert.equal(mask(a), mask(b));
  }
  fades.settle();
  assert.ok(a.visible && !b.visible && !fades.busy);
  assert.equal(a.onBeforeRender, before);
});

test('release preserves Three.js source identity, pending uploads and shared images', t => {
  class Canvas {}
  class Photo { width = 128; height = 64; }
  globals(t, { HTMLCanvasElement: Canvas, HTMLImageElement: Photo });
  const map = new T.Texture(new Photo()), other = new T.Texture(new Photo());
  map.needsUpdate = other.needsUpdate = true;
  const shared = other.clone(), source = map.source;
  const root = new T.Mesh(undefined, new T.MeshStandardMaterial({ map, normalMap: shared }));
  let uploaded = 0;
  const renderer = { properties: { get: () => ({ __version: uploaded }) } };
  releasePictures(root, renderer);
  assert.ok(map.image instanceof Photo);
  uploaded = map.version;
  releasePictures(root, renderer);
  assert.equal(map.source, source);
  assert.equal(map.source.dataReady, false);
  assert.deepEqual(map.image, { width: 128, height: 64 });
  assert.ok(shared.image instanceof Photo);
});

function globals(t, values) {
  for (const [name, value] of Object.entries(values)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => old ? Object.defineProperty(globalThis, name, old) : Reflect.deleteProperty(globalThis, name));
  }
}

test('near-tied classmates keep their rigs but yield to a closer pupil and the weighted cap', async t => {
  globals(t,{window:{}});
  const {CoastClassmates}=await load('classmates');
  const spot=(id,metres)=>({presence:{id,speciesId:'cloud-ear-dog'},position:new T.Vector3(0,0,-metres)});
  const a=spot(1,4),b=spot(2,3.8),shown=new Map([[1,{}]]),wanted=[];
  const town=Object.assign(Object.create(CoastClassmates.prototype),{
    peers:new Map([[1,a],[2,b]]),avatars:shown,marker:new T.Vector3(),
    models:{get(id){wanted.push(id);},trim(){}},dropAvatar(id){shown.delete(id);},
  });
  const eye=new T.PerspectiveCamera(50,1,.1,120);
  const choose=capacity=>town.choose(new T.Vector3(),eye,capacity);
  choose(1);
  assert.equal(shown.has(1),true);
  assert.equal(wanted.length,0);
  b.position.z=-2;
  choose(1);
  assert.equal(shown.size,0);
  assert.deepEqual(wanted,['blue-puppy']);
  b.presence.speciesId='golden-retriever-dog';
  a.position.z=-36;
  shown.set(1,{});
  choose(1);
  assert.equal(shown.size,0);
  assert.equal(wanted.length,1);
  choose(2);
  assert.deepEqual(wanted,['blue-puppy','golden-pup']);
});

test('iPad with a desktop UA, pointer, split view and disabled storage keeps its safety limits', t => {
  const screen = { width: 1024, height: 768 };
  const blocked = { getItem() { throw Error(); }, setItem() { throw Error(); } };
  globals(t, { screen, window: { screen, innerWidth: 375, innerHeight: 768 },
    navigator: { userAgent: 'Macintosh Safari', maxTouchPoints: 5 },
    matchMedia: () => ({ matches: true }), localStorage: blocked, sessionStorage: blocked });
  assert.equal(detectDeviceTier(), 'tablet');
  assert.equal(wideScreen(), false);
  assert.equal(memoryLevel('tablet'), 3);
  spareMore(3);
  assert.equal(memoryLevel('tablet'), 4);
  assert.deepEqual(Array.from({ length: 5 }, mayReopen), [true, true, true, false, false]);
});
