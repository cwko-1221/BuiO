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
const { SceneryGovernor, affordable, startingLevel } = await load('governor');
const { Fades } = await load('fade');
const { distributeGrove } = await load('grove-lod');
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

function replay(capped = false) {
  const g = new SceneryGovernor(capped);
  let t = 0;
  return { g, now: () => t, run(ms, n = 1) { while (n-- > 0) g.tick(ms, t += ms); } };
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

test('a slow processor starts with spare scenery and keeps at least that', () => {
  assert.deepEqual([3, 8, 14].map(js => startingLevel(js, 16.7)), [0, 1, 2]);
  assert.equal(startingLevel(8, 33.3), 0);
  const g = new SceneryGovernor(false, 1);
  let t = 0;
  for (let i = 0; i < 9000; i++) g.tick(16.7, t += 16.7);
  assert.equal(g.level, 1);
  for (let i = 0; i < 200; i++) g.tick(33.3, t += 33.3);
  assert.ok(g.level > 1);
});

test('an occasional double frame is not sustained overload', () => {
  const { g, run } = replay();
  for (let i = 0; i < 40; i++) { run(1000 / 60, 118); run(1000 / 30); }
  assert.equal(g.level, 0);
});

test('late frames thin the scenery step by step, and calm brings it back', () => {
  const { g, run, now } = replay();
  run(33.3, 3);
  assert.equal(g.level, 0);
  run(33.3);
  assert.equal(g.level, 1, 'at once, at the fourth');
  while (g.level < 3) { run(33.3); assert.ok(now() < 6000); }
  assert.equal(g.strained, false);
  run(16.7, 1100);
  assert.equal(g.level, 3, 'not within eighteen seconds');
  run(16.7, 4200);
  assert.equal(g.level, 0);
  assert.equal(g.worst, 3);
});

test('relief that proves too soon is given later each time', () => {
  const { g, run, now } = replay(), relieved = [];
  let was = 0;
  while (now() < 900000) {
    // Smooth only with the scenery thinned.
    run(g.level ? 16.7 : 33.3);
    if (g.level < was) relieved.push(now());
    was = g.level;
  }
  const waits = relieved.slice(1).map((t, i) => t - relieved[i]);
  assert.ok(relieved.length <= 8, 'it does not come and go: ' + relieved.length);
  assert.ok(waits.at(-1) > waits[0] * 3);
});

test('a chip that stays late with the sparest scenery is noted for the next visit', () => {
  const { g, run } = replay();
  run(50, 400);
  assert.equal(g.level, 3);
  assert.ok(g.strained);
});

test('a display held to thirty is judged by its own beat, and by sixty again once it is free', () => {
  const { g, run } = replay(true);
  run(1000 / 30, 1900);
  assert.equal(g.level, 0);
  run(16.66, 18);
  assert.equal(g.held, false);
  run(33.33, 6);
  assert.equal(g.level, 1);
});

test('Low Power Mode begun during play is recognised by a look at undrawn frames', () => {
  for (const held of [true, false]) {
    let t = 0, looks = 0;
    const g = new SceneryGovernor();
    for (let i = 0; i < 12000; i++) { g.tick(33.33, t += 33.33); if (g.wantsProbe) { looks++; g.settleCap(held); } }
    assert.ok(looks >= 1 && looks <= 3, 'rarely: ' + looks);
    assert.equal(g.held, held);
    assert.equal(g.level, held ? 0 : 3);
    assert.equal(g.strained, !held);
  }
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
