/// <reference types="vite/client" />
import * as T from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { canFlyPet, coastWalkerHeight, hasWalker, walkerModelId } from './pet-model-ids';
import { disposeGroup } from './scenery';
import { gearRest, setupGear } from './gear';
import type { ModelFetch } from '../coast3d/model-fetch';
import { paceOf } from '../coast3d/pace';

export { canFlyPet, coastWalkerHeight, hasWalker, walkerModelId };
const models = import.meta.glob<string>('./assets/*.glb', { eager: true, query: '?url', import: 'default' });

const strideScale = (span: number, target: number, min: number, max: number) =>
  Math.min(max, Math.max(min, target / Math.max(0.01, span)));

/**
 * Gently amplify walk leg/foot excursion around the cycle midpoint so short
 * chibi strides read cleanly on ground contact without breaking skinning.
 */
function boostWalkClip(clip: T.AnimationClip) {
  const q0 = new T.Quaternion(), inv0 = new T.Quaternion(), q = new T.Quaternion();
  const center = new T.Quaternion(), invC = new T.Quaternion(), delta = new T.Quaternion();
  const euler = new T.Euler(), axis = new T.Vector3();
  for (const track of clip.tracks) {
    const v = track.values;
    if (track instanceof T.VectorKeyframeTrack && track.name.endsWith('.position')) {
      const isFoot = /^(Foot|Flipper)\.?[LR]\.position$/i.test(track.name);
      const isBody = /^Body\.position$/i.test(track.name);
      if (!isFoot && !isBody) continue;
      let minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < v.length; i += 3) {
        minY = Math.min(minY, v[i + 1]); maxY = Math.max(maxY, v[i + 1]);
        minZ = Math.min(minZ, v[i + 2]); maxZ = Math.max(maxZ, v[i + 2]);
      }
      const spanY = maxY - minY, spanZ = maxZ - minZ;
      if (spanY > 0.004) {
        for (let i = 1; i < v.length; i += 3) v[i] = minY + (v[i] - minY) * 1.35;
      }
      if (isFoot && spanZ > 0.01) {
        const zGain = strideScale(spanZ, 0.5, 1.35, 1.75), midZ = (minZ + maxZ) * 0.5;
        for (let i = 2; i < v.length; i += 3) v[i] = midZ + (v[i] - midZ) * zGain;
      }
    } else if (track instanceof T.QuaternionKeyframeTrack && track.name.endsWith('.quaternion')) {
      const isLeg = /^(Fore|Hind)\.?[LR]\.quaternion$/i.test(track.name);
      const isBody = /^Body\.quaternion$/i.test(track.name);
      if (!isLeg && !isBody) continue;
      q0.set(v[0], v[1], v[2], v[3]);
      inv0.copy(q0).invert();
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < v.length; i += 4) {
        q.set(v[i], v[i + 1], v[i + 2], v[i + 3]);
        euler.setFromQuaternion(delta.copy(inv0).multiply(q), 'XYZ');
        minX = Math.min(minX, euler.x); maxX = Math.max(maxX, euler.x);
        minY = Math.min(minY, euler.y); maxY = Math.max(maxY, euler.y);
        minZ = Math.min(minZ, euler.z); maxZ = Math.max(maxZ, euler.z);
      }
      center.copy(q0).multiply(q.setFromEuler(euler.set((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5, 'XYZ')));
      invC.copy(center).invert();
      let halfSpan = 0;
      for (let i = 0; i < v.length; i += 4) {
        delta.copy(invC).multiply(q.set(v[i], v[i + 1], v[i + 2], v[i + 3]));
        halfSpan = Math.max(halfSpan, 2 * Math.acos(Math.min(1, Math.abs(delta.w))));
      }
      if (halfSpan < 0.015 || (isBody && halfSpan > 0.25)) continue;
      const gain = isLeg ? strideScale(halfSpan, 0.34, 1.35, 2.1) : 1.45;
      for (let i = 0; i < v.length; i += 4) {
        delta.copy(invC).multiply(q.set(v[i], v[i + 1], v[i + 2], v[i + 3]));
        if (delta.w < 0) delta.set(-delta.x, -delta.y, -delta.z, -delta.w);
        const w = Math.min(1, delta.w), angle = 2 * Math.acos(w), s = Math.sqrt(Math.max(0, 1 - w * w));
        if (s > 1e-5 && angle > 1e-5) {
          axis.set(delta.x / s, delta.y / s, delta.z / s);
          delta.setFromAxisAngle(axis, angle * gain);
          q.copy(center).multiply(delta);
          if (i >= 4 && (q.x * v[i - 4] + q.y * v[i - 3] + q.z * v[i - 2] + q.w * v[i - 1]) < 0) {
            q.set(-q.x, -q.y, -q.z, -q.w);
          }
          v[i] = q.x; v[i + 1] = q.y; v[i + 2] = q.z; v[i + 3] = q.w;
        }
      }
    }
  }
}

/** Measure grounded foot sweep speed (units/s at walkRate=1) for stride matching. */
function measureStrideSpeed(pivot: T.Group, scene: T.Object3D, walkClip: T.AnimationClip, height: number) {
  const feet: T.Object3D[] = [];
  scene.traverse(node => { if (/paw|foot|flipper/i.test(node.name)) feet.push(node); });
  if (!feet.length || walkClip.duration <= 0) return height * 0.55;
  const probe = new T.AnimationMixer(scene);
  probe.clipAction(walkClip).play();
  const samples = 24, dt = walkClip.duration / samples, pos = new T.Vector3();
  const traces = feet.map(() => [] as { y: number; z: number }[]);
  for (let s = 0; s < samples; s++) {
    probe.setTime(s * dt);
    pivot.updateMatrixWorld(true);
    feet.forEach((foot, idx) => {
      foot.getWorldPosition(pos);
      traces[idx].push({ y: pos.y, z: pos.z });
    });
  }
  probe.stopAllAction();
  probe.uncacheRoot(scene);
  let best = 0;
  for (const pts of traces) {
    let minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of pts) {
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
      minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
    }
    const thresh = minY + (maxY - minY) * 0.28;
    let sum = 0, count = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if (a.y <= thresh && b.y <= thresh && a.z > b.z) { sum += (a.z - b.z) / dt; count++; }
    }
    const stance = count ? sum / count : (maxZ - minZ) * 2 / walkClip.duration;
    best = Math.max(best, stance);
  }
  return Math.max(height * 0.35, best);
}

/** Walking by the coast takes about this many whole strides a second: an easy trot, never a scurry. */
const WALK_CYCLES = 1.6;
const LEG = /^(Fore|Hind)(Paw|Pad)?\.?[LR]\.|(UpLeg|Leg|Foot|ToeBase)\.|^[LR]_(Thigh|Calf|Foot)\.|^(Foot|Flipper)\.?[LR]\./;

/** Every named joint swings further (or less far) about its middle. Done to the whole leg, strides grow and the feet stay as level as they were. */
function scaleSwing(clip: T.AnimationClip, joints: RegExp, gain: number) {
  const first = new T.Quaternion(), middle = new T.Quaternion(), back = new T.Quaternion(), q = new T.Quaternion(), axis = new T.Vector3();
  for (const track of clip.tracks) {
    if (!joints.test(track.name)) continue;
    const v = track.values;
    if (track instanceof T.VectorKeyframeTrack && track.name.endsWith('.position')) {
      for (const k of [0, 2]) {
        let min = Infinity, max = -Infinity;
        for (let i = k; i < v.length; i += 3) { min = Math.min(min, v[i]); max = Math.max(max, v[i]); }
        for (let i = k; i < v.length; i += 3) v[i] = (min + max) / 2 + (v[i] - (min + max) / 2) * gain;
      }
    } else if (track instanceof T.QuaternionKeyframeTrack) {
      first.fromArray(v, 0); let x = 0, y = 0, z = 0, w = 0;
      for (let i = 0; i < v.length; i += 4) { q.fromArray(v, i); const s = q.dot(first) < 0 ? -1 : 1; x += q.x * s; y += q.y * s; z += q.z * s; w += q.w * s; }
      back.copy(middle.set(x, y, z, w).normalize()).invert();
      for (let i = 0; i < v.length; i += 4) {
        q.fromArray(v, i).premultiply(back); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
        const sine = Math.sqrt(Math.max(0, 1 - q.w * q.w)); if (sine < 1e-5) continue;
        axis.set(q.x / sine, q.y / sine, q.z / sine); q.setFromAxisAngle(axis, 2 * Math.acos(Math.min(1, q.w)) * gain).premultiply(middle).toArray(v, i);
      }
    }
  }
}

/** Fits a pet's walk to the pace it keeps by the coast. `strideSpeed` is how fast its feet travel when the clip plays at its own speed. */
export function fitCoastWalk(clip: T.AnimationClip, strideSpeed: number, petId: string, preserveAuthoredIK = false) {
  const maxRate = Math.min(2.5, WALK_CYCLES * clip.duration);
  const legs = !preserveAuthoredIK && clip.tracks.some(track => LEG.test(track.name));
  const gain = legs ? Math.max(1, Math.min(1.45, paceOf(petId).walk / (strideSpeed * maxRate))) : 1;
  if (gain > 1.02) scaleSwing(clip, LEG, gain);
  return { strideSpeed: strideSpeed * gain, maxRate };
}

export type WalkerPoseOptions = {
  gait?: 'idle' | 'walk' | 'run' | 'jump' | 'fly';
  runRate?: number;
  verticalSpeed?: number;
  airHeight?: number;
  landSquash?: number;
  flapping?: boolean;
  horizontalSpeed?: number;
};

export function fetchWalkerAsset(id: string, load: ModelFetch) {
  const loader = new GLTFLoader();
  // Decode embedded images through Image; the app's image policy allows blob URLs.
  loader.register(parser => {
    parser.textureLoader = new T.TextureLoader(loader.manager);
    return { name: 'MoonbayEmbeddedImages' };
  });
  return load(loader, models['./assets/' + id + '.glb']);
}

export function fitWalkerModel(scene: T.Group, height: number) {
  const bounds = new T.Box3().setFromObject(scene, true);
  const size = bounds.getSize(new T.Vector3()), middle = bounds.getCenter(new T.Vector3());
  const scale = Math.min(height / size.y, height * 1.24 / Math.max(size.x, size.z));
  scene.scale.multiplyScalar(scale);
  scene.position.set(-middle.x * scale, -bounds.min.y * scale, -middle.z * scale);
  return { size, scale };
}

/** Winged hover-gliders hold steady at run pace; graceful anime runners keep a poised cadence instead of cartoon 1.9x scurry. */
export function fitRun(clip: T.AnimationClip | undefined, modelId: string) {
  if (!clip) return;
  if (modelId === 'butterfly-fairy' || modelId === 'angelic-warrior') {
    scaleSwing(clip, /(Hips|Head)\.quaternion$/, .12);
    return 1.05;
  }
  if (modelId === 'anime-fox-girl') return 1.35;
}

/** The walk of a pet just loaded: its clip, and how fast its feet travel. `scene` already stands in `pivot`, at its final size. */
export function coastWalkOf({ animations, parser }: Pick<GLTF, 'animations' | 'parser'>, scene: T.Group, pivot: T.Group, petId: string, height: number, scale: number) {
  const clip = animations.find(clip => clip.name === 'CoastWalk') ?? animations.find(clip => clip.name === 'Walk');
  if (!clip) return;
  const stride = (parser.json.animations as { name: string; extras?: { contactStrideLength?: number } }[] | undefined)?.find(a => a.name === clip.name)?.extras?.contactStrideLength;
  const preserveIK = Boolean((parser.json.extras as { quadrupedRig?: { preserveIK?: boolean } } | undefined)?.quadrupedRig?.preserveIK);
  if (!stride) boostWalkClip(clip);
  return fitCoastWalk(clip, stride && clip.duration > 0 ? stride * scale / clip.duration : measureStrideSpeed(pivot, scene, clip, height), petId, preserveIK);
}

export async function loadWalker(
  petId: string, height = 5.0, load: ModelFetch = (loader, url) => loader.loadAsync(url),
  preferredWalk: 'Walk' | 'CoastWalk' = 'Walk', previewGear?:string[],
) {
  const id = walkerModelId(petId), companion = !hasWalker(petId);
  const { scene, animations, parser } = await fetchWalkerAsset(id, load);
  const clipByName = (name: string) => animations.find(clip => clip.name === name);
  const idleClip = clipByName('Idle');
  const walkClip = clipByName(preferredWalk) ?? clipByName('Walk');
  const runClip = clipByName('Run');
  const jumpStartClip = clipByName('JumpStart');
  const jumpAirClip = clipByName('JumpAir');
  const jumpLandClip = clipByName('JumpLand');
  let joints = 0;
  scene.traverse(node => {
    if (node instanceof T.SkinnedMesh) {
      joints += node.skeleton.bones.length;
      node.frustumCulled = false;
    }
  });
  if (!idleClip || !walkClip || !joints) { disposeGroup(scene); throw Error('Incomplete walking rig: ' + id); }
  const pivot = new T.Group();
  const stance = new T.Group();
  const gear = setupGear(petId, scene, stance, previewGear), rest = gearRest(id, scene);
  const { size, scale } = fitWalkerModel(scene, height);
  stance.add(scene);pivot.add(stance);
  const clipDefinitions: { name: string; extras?: { contactStrideLength?: number } }[] = parser.json.animations ?? [];
  const authoredSpeed = (clip: T.AnimationClip | undefined) => {
    const stride = clip && clipDefinitions.find(definition => definition.name === clip.name)?.extras?.contactStrideLength;
    return typeof stride === 'number' && Number.isFinite(stride) && stride > 0 && clip && clip.duration > 0
      ? stride * scale / clip.duration : undefined;
  };
  const runMax = fitRun(runClip, id);
  const rig: { coastWalkRate?: number; coastRunRate?: number; preserveIK?: boolean } | undefined = parser.json.extras?.quadrupedRig;
  const authoredWalkSpeed = authoredSpeed(walkClip);
  // The authored contact path already matches the stride. Amplifying it would break paw planting.
  if (!authoredWalkSpeed) boostWalkClip(walkClip);
  const ownStride = authoredWalkSpeed ?? measureStrideSpeed(pivot, scene, walkClip, height);
  const coastWalk = preferredWalk === 'CoastWalk' ? fitCoastWalk(walkClip, ownStride, petId, Boolean(rig?.preserveIK)) : undefined, strideSpeed = coastWalk?.strideSpeed ?? ownStride;
  const runStrideSpeed = authoredSpeed(runClip);
  const coastPace = walkClip.name === 'CoastWalk' && typeof rig?.coastWalkRate === 'number' && rig.coastWalkRate > 0
    ? { walkRate: rig.coastWalkRate,
        run: runStrideSpeed && typeof rig.coastRunRate === 'number' && rig.coastRunRate > 0
          ? { strideSpeed: runStrideSpeed, rate: rig.coastRunRate } : undefined }
    : undefined;
  const up=new T.Vector3(0,1,0), slope=new T.Vector3(), lean=new T.Quaternion();
  const flyEuler=new T.Euler(0,0,0,'YXZ'), flyQuat=new T.Quaternion();
  let wingL: T.Object3D | undefined, wingR: T.Object3D | undefined;
  scene.traverse(node => {
    if (node.name === 'Wing.L') wingL = node;
    else if (node.name === 'Wing.R') wingR = node;
  });
  const mixer = new T.AnimationMixer(scene);
  type AnimKey = 'idle' | 'walk' | 'run' | 'jumpStart' | 'jumpAir' | 'jumpLand';
  const makeAction = (clip: T.AnimationClip | undefined, once = false) => {
    if (!clip) return undefined;
    const act = mixer.clipAction(clip);
    if (once) {
      act.setLoop(T.LoopOnce, 1);
      act.clampWhenFinished = true;
    }
    return act;
  };
  const actions: Partial<Record<AnimKey, T.AnimationAction>> = {
    idle: makeAction(idleClip),
    walk: makeAction(walkClip),
    run: makeAction(runClip),
    jumpStart: makeAction(jumpStartClip, true),
    jumpAir: makeAction(jumpAirClip),
    jumpLand: makeAction(jumpLandClip, true),
  };
  let activeKey: AnimKey = 'idle';
  let activeAction = actions.idle!;
  activeAction.play();
  let wasAirborne = false, jumpElapsed = 0, landTimer = 0;
  let flyPhase = 0, flyHover = 0, flyPitch = 0, flyBank = 0;

  const transitionTo = (key: AnimKey, fade: number, forceReset = false) => {
    const next = actions[key] ?? actions.idle!;
    const resolvedKey: AnimKey = actions[key] ? key : 'idle';
    if (resolvedKey === activeKey && !forceReset) return;
    const prev = activeAction;
    if (forceReset || next.getEffectiveWeight() < 0.08) next.reset();
    next.enabled = true;
    next.setEffectiveWeight(1);
    next.play();
    if (prev !== next) next.crossFadeFrom(prev, fade, false);
    activeKey = resolvedKey;
    activeAction = next;
  };

  return {
    gearReady: gear?.ready,
    pivot, id, companion, joints, radius:Math.min(size.x,size.z)*scale*.44, strideSpeed, coastPace, walkMax: coastWalk?.maxRate ?? 2.5, runMax: runMax ?? 1.9,
    peerSource: { id, scene, animations, rest, walk: coastWalk, runMax },
    update(dt: number, isMoving: boolean, heading: number, walkRate = 1, supportNormal?:{x:number;y:number;z:number}, pose?: WalkerPoseOptions) {
      const gait = pose?.gait ?? (isMoving ? 'walk' : 'idle');
      const isFly = gait === 'fly';
      const isJump = gait === 'jump';
      const isAirborne = isFly || isJump;
      const isRun = gait === 'run';
      const vy = pose?.verticalSpeed ?? 0;
      const flapping = !!pose?.flapping;
      const horizSpeed = pose?.horizontalSpeed ?? 0;

      if (isFly) {
        landTimer = 0;
        if (actions.jumpAir) {
          transitionTo('jumpAir', .14);
          actions.jumpAir.setEffectiveTimeScale(
            id === 'angelic-warrior' ? (flapping ? 1.10 : .58) : (flapping ? 1.32 : .84)
          );
        }
      } else if (isJump) {
        landTimer = 0;
        if (!wasAirborne) {
          jumpElapsed = 0;
          if (actions.jumpStart) transitionTo('jumpStart', .055, true);
          else if (actions.jumpAir) transitionTo('jumpAir', .08, true);
        } else {
          jumpElapsed += dt;
          if (activeKey === 'jumpStart' && actions.jumpAir && (jumpElapsed >= .20 || vy <= 1.2)) {
            transitionTo('jumpAir', .10);
          }
        }
        if (actions.jumpAir) actions.jumpAir.setEffectiveTimeScale(1);
      } else {
        if (wasAirborne && actions.jumpLand) {
          // Crisp skeletal landing cushion (shorter when continuing straight into run/walk).
          landTimer = isMoving ? .14 : .28;
          transitionTo('jumpLand', .055, true);
        } else if (landTimer > 0) {
          landTimer = Math.max(0, landTimer - dt);
        }
        if (landTimer <= 0) {
          if (isRun && actions.run) {
            transitionTo('run', .10);
            actions.run.setEffectiveTimeScale(pose?.runRate ?? Math.max(.90, Math.min(1.30, walkRate * .62)));
          } else if (isMoving) {
            transitionTo('walk', .13);
            actions.walk!.setEffectiveTimeScale(walkRate);
          } else {
            transitionTo('idle', .16);
          }
        }
      }
      wasAirborne = isAirborne;

      const angle = Math.atan2(Math.sin(heading - pivot.rotation.y), Math.cos(heading - pivot.rotation.y));
      const yawStep = angle * (1 - Math.exp(-dt * (isFly ? 10 : 15)));
      pivot.rotation.y += yawStep;

      const blend = 1 - Math.exp(-dt * 10);
      if (isFly) {
        const angelFly = id === 'angelic-warrior';
        flyPhase += dt * (angelFly ? (flapping ? 5.2 : 2.6) : (flapping ? 11.5 : 4.2));
        const targetHover = Math.sin(flyPhase) * (angelFly ? (flapping ? .042 : .026) : (flapping ? .085 : .045));
        const speedRatio = Math.min(1, horizSpeed / 3.8);
        const climbTilt = Math.max(-.16, Math.min(.14, -vy * .035));
        const targetPitch = speedRatio * .18 + climbTilt;
        const turnRate = dt > 0.0005 ? yawStep / dt : 0;
        const targetBank = Math.max(-.26, Math.min(.26, -turnRate * .065 * (0.35 + speedRatio * 0.65)));
        flyHover += (targetHover - flyHover) * blend;
        flyPitch += (targetPitch - flyPitch) * blend;
        flyBank += (targetBank - flyBank) * blend;
        stance.position.y = flyHover;
        flyEuler.set(flyPitch, 0, flyBank, 'YXZ');
        flyQuat.setFromEuler(flyEuler);
        stance.quaternion.slerp(flyQuat, blend);
      } else {
        flyHover += (0 - flyHover) * blend;
        flyPitch += (0 - flyPitch) * blend;
        flyBank += (0 - flyBank) * blend;
        stance.position.y = Math.abs(flyHover) < 0.001 ? 0 : flyHover;
        if (supportNormal) {
          slope.set(supportNormal.x * .55, supportNormal.y, supportNormal.z * .55).applyAxisAngle(up, -pivot.rotation.y).normalize();
          lean.setFromUnitVectors(up, slope);
          stance.quaternion.slerp(lean, blend);
        }
      }
      mixer.update(dt);
      gear?.update(dt);
      // Extra lively wingbeat overlay on explicit butterfly wings during flight.
      // Angelic Warrior drives her own 2-bone articulated feathered wings (Wing -> WingTip) in JumpAir directly.
      if (isFly && wingL && wingR && id !== 'angelic-warrior') {
        const flapSweep = Math.sin(flyPhase * (flapping ? 1.35 : 1.0)) * (flapping ? .42 : .16);
        wingL.rotation.y -= flapSweep;
        wingR.rotation.y += flapSweep;
      }
    },
    release() {
      gear?.release();
      mixer.stopAllAction();
      mixer.uncacheRoot(scene);
      disposeGroup(pivot);
    },
  };
}
