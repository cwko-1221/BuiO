import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { canFlyPet, hasWalker, loadWalker } from '../coast/pet-model';
import type { AnimationLayout, Catalog, PetFacing, PetInstance } from '../types';
import { shared } from './materials';
import { Poser, type Pose } from './poses';

export type ActorPet = Pick<PetInstance, 'speciesId'> & Partial<Pick<PetInstance, 'stage' | 'equippedWearables'>>;
type Body = { object: THREE.Object3D; stride: number; max: number; height: number; act?: (name: string | null) => void; bones?: boolean; update(dt: number, moving: boolean, heading: number, rate: number, run: boolean, cameraYaw: number, pose: Pose): { sink: number; lean: number }; release(): void };
export const PET_HEIGHT = 1.5;
const TALL = new Set(['butterfly-fairy', 'demon-warrior', 'fantasy-dragon', 'ice-dragon', 'executive-suit', 'circus-clown', 'angelic-warrior', 'anime-fox-girl', 'wooden-humanoid', 'skeleton-warrior', 'mystic-hooded']);

async function modelBody(species: string, outfit: string[] | undefined): Promise<Body> {
  const height = TALL.has(species) ? 1.72 : PET_HEIGHT, walker = await loadWalker(species, height, undefined, 'Walk', outfit); await walker.gearReady;
  walker.pivot.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = false; for (const x of [m.material].flat() as THREE.MeshStandardMaterial[]) { if (x.isMeshStandardMaterial) { x.envMapIntensity = .8; x.metalness = Math.min(x.metalness, .4); } } } });
  const poser = new Poser(walker.pivot);
  return { object: walker.pivot, bones: poser.kind !== 'other', stride: walker.strideSpeed, max: walker.walkMax, height, release: walker.release,
    update: (dt, moving, heading, rate, run, yaw, pose) => { poser.before(); walker.update(dt, moving, heading, rate, undefined, { gait: moving ? run ? 'run' : 'walk' : 'idle' }); poser.watch(dt, !moving && pose === 'stand' && Math.cos(walker.pivot.rotation.y - yaw) > .3, walker.pivot.rotation.y); return poser.after(dt, pose, walker.pivot.rotation.y); } };
}

/** Friends who only exist as drawings stand in the room as a card that always faces the camera and shows the right side of itself. */
async function cardBody(pet: ActorPet, catalog: Catalog): Promise<Body> {
  const def = catalog.pets.find(p => p.id === pet.speciesId)!, stage = Math.max(0, Math.min(3, (pet.stage || 1) - 1)), layout = (catalog.animationByPet?.[pet.speciesId] ?? catalog.animation) as AnimationLayout;
  const animated = Boolean(def.atlas?.[stage] && def.animated !== false), url = (animated ? def.atlas![stage] : def.art[stage])!;
  const map = await new THREE.TextureLoader().loadAsync(url); map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter;
  const columns = animated ? layout.columns ?? layout.framesPerDirection : 1, rows = animated ? layout.rows ?? Math.round(((map.image as HTMLImageElement).naturalHeight || 1) / layout.frameHeight) : 1; map.repeat.set(1 / columns, 1 / rows);
  const height = PET_HEIGHT * 1.22, foot = def.anchors?.[stage]?.bottom ?? .96, card = new THREE.Mesh(new THREE.PlaneGeometry(height, height).translate(0, height * (foot - .5), 0), new THREE.MeshLambertMaterial({ map, transparent: true, alphaTest: .35, side: THREE.DoubleSide }));
  // the light treats a card as if it looked up a little, so it is never black from behind
  const normal = card.geometry.attributes.normal; for (let i = 0; i < 4; i++) normal.setXYZ(i, 0, .8, .6);
  const holder = new THREE.Group(), blob = new THREE.Mesh(new THREE.CircleGeometry(.42, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2a2030', transparent: true, opacity: .26, depthWrite: false })); blob.position.y = .02; holder.add(card, blob);
  let time = 0, action = 'idle', shown = -1, wanted: string | null = null;
  const pick = (name: string, facing: PetFacing) => layout.actions.find(a => a.name === name && (a.facing ?? facing) === facing) ?? layout.actions.find(a => a.name === name) ?? layout.actions[0];
  return { object: holder, stride: 2.2, max: 2.4, height: height * .86, act: name => { wanted = name; time = 0; }, release() { map.dispose(); card.geometry.dispose(); (card.material as THREE.Material).dispose(); blob.geometry.dispose(); (blob.material as THREE.Material).dispose(); },
    update(dt, moving, heading, rate, _run, cameraYaw) { const still = { sink: 0, lean: 0 };
      card.rotation.y = cameraYaw; if (!animated) { card.position.y = moving ? Math.abs(Math.sin(time * 10)) * .08 : 0; time += dt; return still; }
      const a = Math.atan2(Math.sin(heading - cameraYaw), Math.cos(heading - cameraYaw)), side = Math.abs(a) < Math.PI * .28 ? 'front' : Math.abs(a) > Math.PI * .74 ? 'back' : 'right';
      const name = moving ? 'walk' : wanted ?? 'idle'; if (name !== action) { action = name; time = 0; } time += dt * (moving ? Math.max(.7, rate) : 1);
      const clip = pick(name, side), frames = clip.frames ?? Array.from({ length: clip.length }, (_, i) => clip.start + i); let index = Math.floor(time * layout.fps) % frames.length;
      if (clip.durations) { const hold = frames.map((_, i) => 1000 / layout.fps + (clip.durations![i] ?? 0)), total = hold.reduce((s, v) => s + v, 0); let t = time * 1000 % total; index = 0; while (t > hold[index]) t -= hold[index++]; }
      const frame = frames[Math.min(index, frames.length - 1)], mirror = side === 'right' && a < 0; const key = frame + (mirror ? 1000 : 0);
      if (key !== shown) { shown = key; map.repeat.x = (mirror ? -1 : 1) / columns; map.offset.set((frame % columns + (mirror ? 1 : 0)) / columns, 1 - (Math.floor(frame / columns) + 1) / rows); }
      if (name === 'sleep' && !layout.actions.some(x => x.name === 'sleep')) card.scale.y = .92; else card.scale.y = 1; return still;
    } };
}

/** Anyone who walks about: the pupil's own pet, a neighbour or a classmate's pet. */
const folkFiles = import.meta.glob<string>('../coast3d/trial-assets/*.glb', { eager: true, query: '?url', import: 'default' });
/** The animal residents of Moonbay, walking on two legs. */
async function folkBody(id: string, height: number): Promise<Body> {
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); const { scene, animations } = await loader.loadAsync(folkFiles[`../coast3d/trial-assets/${id}.glb`]), box = new THREE.Box3().setFromObject(scene, true), size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3()), scale = height / size.y, pivot = new THREE.Group(), inner = new THREE.Group();
  scene.position.set(-centre.x, -box.min.y, -centre.z); inner.scale.setScalar(scale); inner.add(scene); pivot.add(inner); let ground = 0;
  scene.traverse(o => { if (o.userData?.walkGroundSpeed > 0) ground = o.userData.walkGroundSpeed * scale; const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; for (const x of [m.material].flat() as THREE.MeshStandardMaterial[]) if (x.isMeshStandardMaterial) { x.envMapIntensity = .8; x.metalness = Math.min(x.metalness, .3); } } });
  const mixer = new THREE.AnimationMixer(scene), clip = (name: string) => { const c = animations.find(a => a.name === name); if (!c) return null; const a = mixer.clipAction(c); a.play(); return a; }, idle = clip('Idle'), walk = clip('Walk'), poser = new Poser(scene); let blend = 0; const stride = ground || 1; mixer.update(Math.random() * 3);
  return { object: pivot, bones: true, stride, max: 3, height, release() { mixer.stopAllAction(); scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); for (const x of [m.material].flat() as any[]) { for (const v of Object.values(x)) if ((v as THREE.Texture)?.isTexture) (v as THREE.Texture).dispose(); x.dispose(); } } }); },
    update(dt, moving, heading, rate, _run, yaw, pose) { poser.before(); blend += ((moving ? 1 : 0) - blend) * (1 - Math.exp(-dt * 10)); idle?.setEffectiveWeight(1 - blend); walk?.setEffectiveWeight(blend); if (walk) walk.timeScale = rate; mixer.update(dt); const turn = Math.atan2(Math.sin(heading - pivot.rotation.y), Math.cos(heading - pivot.rotation.y)); pivot.rotation.y += turn * (1 - Math.exp(-dt * 9)); poser.watch(dt, !moving && pose === 'stand' && Math.cos(pivot.rotation.y - yaw) > .3, pivot.rotation.y); return poser.after(dt, pose, pivot.rotation.y); } };
}

export class Actor {
  readonly group = new THREE.Group(); readonly tilt = new THREE.Group(); heading = 0; speed = 0; pose: Pose = 'stand'; lift = 0; radius = .34; hop = 0; tool?: THREE.Object3D; swing = 0; carry?: THREE.Object3D;
  private hopping = 0; private breath = Math.random() * 6; private squash = 0; private swingKind: 'chop' | 'sweep' | 'cast' | 'hold' = 'hold'; private bob = 0;
  private constructor(readonly species: string, private body: Body) { this.tilt.add(body.object); this.group.add(this.tilt); }
  static async load(pet: ActorPet, catalog: Catalog) { return new Actor(pet.speciesId, hasWalker(pet.speciesId) ? await modelBody(pet.speciesId, pet.equippedWearables ?? []) : await cardBody(pet, catalog)); }
  static async folk(id: string, height = 1.45) { return new Actor(id, await folkBody(id, height)); }
  get x() { return this.group.position.x; } set x(v: number) { this.group.position.x = v; }
  get z() { return this.group.position.z; } set z(v: number) { this.group.position.z = v; }
  get height() { return this.body.height; } get flies() { return canFlyPet(this.species); }
  get head() { return { x: this.x, y: this.group.position.y + this.height * (this.pose === 'sleep' ? .7 : 1.02), z: this.z }; }
  jump(power = 1) { this.hopping = Math.max(this.hopping, .001); this.hop = power; }
  act(name: string | null) { this.body.act?.(name); }
  hold(tool?: THREE.Object3D) { if (this.tool) this.group.remove(this.tool); this.tool = tool; if (tool) this.group.add(tool); }
  use(kind: 'chop' | 'sweep' | 'cast') { this.swing = 1; this.swingKind = kind; }
  /** `wish` is where the pet wants to go this instant, in cells a second. */
  update(dt: number, wish: { x: number; z: number } | null, cameraYaw = 0) {
    const want = wish ? Math.hypot(wish.x, wish.z) : 0; if (want > .05) this.heading = Math.atan2(wish!.x, wish!.z);
    this.speed += (want - this.speed) * (1 - Math.exp(-dt * 12)); const moving = this.pose === 'stand' && this.speed > .25, run = this.speed > 3.9;
    const fold = this.body.update(dt, moving, this.heading, Math.max(.6, Math.min(this.body.max, this.speed / this.body.stride)), run, cameraYaw, this.pose), soft = this.body.bones || this.body.act ? .25 : 1;
    if (this.hopping) { this.hopping += dt / .42; if (this.hopping >= 1) { this.hopping = 0; this.squash = 1; } }
    this.squash = Math.max(0, this.squash - dt * 5); this.breath += dt; const air = this.hopping ? Math.sin(this.hopping * Math.PI) * .42 * this.hop : 0;
    const nap = this.pose === 'sleep' ? 1 : 0, sit = this.pose === 'sit' ? 1 : 0, puff = Math.sin(this.breath * (nap ? 1.6 : 2.2)) * (nap ? .022 : .006), s = Math.sin(this.squash * Math.PI) * .12;
    this.tilt.position.y += (air + this.lift - fold.sink + Math.sin(fold.lean * .0174) * this.radius * .5 - this.tilt.position.y) * (this.hopping ? 1 : 1 - Math.exp(-dt * 14));
    this.tilt.scale.set(1 + s - puff * .4 + nap * .03 * soft, 1 - s + puff - (nap * .13 + sit * .04) * soft, 1 + s - puff * .4 + nap * .03 * soft);
    // lying down on the back: lean the whole body about the feet, then slide it so its middle rests on the bed
    const lean = fold.lean * Math.PI / 180; this.tilt.quaternion.setFromAxisAngle(this.across.set(Math.cos(this.heading), 0, -Math.sin(this.heading)), -lean); const slideBy = Math.sin(lean) * this.height * .5; this.tilt.position.x = Math.sin(this.heading) * slideBy; this.tilt.position.z = Math.cos(this.heading) * slideBy;
    if (this.tool) this.moveTool(dt); if (this.carry) { this.carry.position.set(0, this.height * 1.06 + this.tilt.position.y + Math.sin(this.breath * 3) * .03, 0); if (!this.carry.userData.still) this.carry.rotation.y = Math.sin(this.breath * 1.3) * .5; }
    // far things sink a little below the rolled horizon outdoors
    const far = Math.max(0, shared.bendAt.value.z - this.z); this.group.position.y = this.ground - shared.bend.value * far * far;
  }
  ground = 0; private across = new THREE.Vector3();
  private moveTool(dt: number) {
    const t = this.tool!, h = this.heading, side = this.radius + .2; this.swing = Math.max(0, this.swing - dt * (this.swingKind === 'cast' ? 1.7 : 2.4)); const k = 1 - this.swing, arc = this.swing ? Math.sin(Math.min(1, k * 1.35) * Math.PI) : 0; this.bob += dt * (this.speed > .3 ? 11 : 2);
    const fwd = .12 + arc * .34, lift = this.height * .34 + this.tilt.position.y + Math.sin(this.bob) * .025; t.position.set(Math.cos(h) * side + Math.sin(h) * fwd, lift, -Math.sin(h) * side + Math.cos(h) * fwd);
    t.rotation.order = 'YXZ'; t.rotation.y = h + (this.swingKind === 'sweep' ? (k - .5) * 2.2 * (this.swing ? 1 : 0) : 0); t.rotation.x = .32 + (this.swingKind === 'sweep' ? arc * 1.15 : arc * 1.5 - (this.swing > .8 ? (this.swing - .8) * 3 : 0)); t.rotation.z = -.16;
  }
  dispose() { this.group.removeFromParent(); this.body.release(); }
}
