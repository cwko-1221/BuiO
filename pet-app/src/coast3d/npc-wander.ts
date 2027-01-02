import * as T from 'three';
import { contactShadow } from '../coast/scenery';
import { GATE, fastGround, fastShore, fastTerrainY, nearestTrail } from './island';
import { restBones } from './matrix-walk';
import type { TrialModel } from './trial-models';
import type { IslandCollider } from './world';

export interface WanderAgent {
  id: string;
  object: T.Group;
  rig: T.Object3D;
  shadow: T.Mesh;
  homeX: number;
  homeZ: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  targetYaw: number;
  radius: number;
  wanderRadius: number;
  speed: number;
  pauseRange: readonly [number, number];
  deckOnly: boolean;
  realmFloor?: (x:number,z:number)=>number;
  state: 'idle' | 'walk';
  timer: number;
  targetX: number;
  targetZ: number;
  walkPhase: number;
  idlePhase: number;
  curiousYaw: number;
  greeted: boolean;
  mixer?: T.AnimationMixer;
  idleAction?: T.AnimationAction;
  walkAction?: T.AnimationAction;
  activeClip: 'idle' | 'walk';
  walkBaseSpeed: number;
  mixerAcc: number;
  aiAcc: number;
  localObstacles: IslandCollider[];
  marker?: T.Sprite;
  markerBaseY: number;
}

/** `favour`: this resident would like something fetched, a small thing beside a quest. */
export type QuestMarkerKind = 'available' | 'target' | 'turnin' | 'favour';

export interface NpcWanderSystem {
  agents: readonly WanderAgent[];
  addResidents(trials:readonly TrialModel[]):void;
  refreshStaticObstacles(): void;
  /** Where a resident is just now. */
  at(id: string): { x: number; y: number; z: number } | null;
  findNearest(x: number, z: number, maxRange: number, y?:number): { id: string; x: number; y: number; z: number; distance: number } | null;
  setTalking(id: string | null): void;
  setQuestMarkers(markers: ReadonlyMap<string, QuestMarkerKind>): void;
  update(
    dt: number,
    player: { x: number; z: number },
    syncCollider?: (id: string, x: number, y: number, z: number) => void,
    reducedMotion?: boolean,
  ): void;
  release(): void;
}

function hashSeed(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function wrapAngle(a: number) {
  let v = a;
  while (v > Math.PI) v -= Math.PI * 2;
  while (v < -Math.PI) v += Math.PI * 2;
  return v;
}

function lerpAngle(current: number, target: number, alpha: number) {
  return current + wrapAngle(target - current) * alpha;
}

function colliderHits(
  x: number,
  z: number,
  y: number,
  padRadius: number,
  obstacles: readonly IslandCollider[],
) {
  for (let i = 0; i < obstacles.length; i++) {
    const b = obstacles[i];
    if (y > b.y + b.h * 0.5 + 0.15 || y + 1.2 < b.y - b.h * 0.5) continue;
    const dx = x - b.x;
    const dz = z - b.z;
    const maxR = Math.max(b.w, b.d) * 0.5 + padRadius;
    if (dx * dx + dz * dz > maxR * maxR * 1.45) continue;
    if (b.shape === 'round') {
      const rx = b.w * 0.5 + padRadius;
      const rz = b.d * 0.5 + padRadius;
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      if ((lx * lx) / (rx * rx) + (lz * lz) / (rz * rz) < 1) return true;
    } else {
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      if (Math.abs(lx) < b.w * 0.5 + padRadius && Math.abs(lz) < b.d * 0.5 + padRadius) return true;
    }
  }
  return false;
}

function surfaceY(x: number, z: number, agent: WanderAgent) {
  if(agent.realmFloor)return agent.realmFloor(x,z);
  return agent.deckOnly ? fastGround(x, z) : fastTerrainY(x, z);
}

function isWalkablePoint(
  x: number,
  z: number,
  agent: WanderAgent,
  obstacles: readonly IslandCollider[],
  allAgents: readonly WanderAgent[],
  extraPad = 0.24,
) {
  if (Math.hypot(x - agent.homeX, z - agent.homeZ) > agent.wanderRadius + 0.1) return false;
  const y = surfaceY(x, z, agent);
  if (agent.realmFloor) {
    const floor=agent.realmFloor, r=agent.radius+.2;
    if(y < -90 || [floor(x+r,z),floor(x-r,z),floor(x,z+r),floor(x,z-r)].some(h=>Math.abs(h-y)>.42))return false;
  } else if (y < GATE + 0.35) return false;
  else if (agent.deckOnly) {
    const near = nearestTrail(x, z, true);
    if (!near.trail.deck || near.trail.surface !== 'wood') return false;
    if (near.distance > near.trail.width * 0.5 - 0.55) return false;
  } else {
    if (fastShore(x, z) < 1.15) return false;
    // Prevent wandering onto steep scarps or cliff ledges.
    const step = 0.7;
    if (
      Math.abs(fastTerrainY(x + step, z) - y) > 0.42 ||
      Math.abs(fastTerrainY(x - step, z) - y) > 0.42 ||
      Math.abs(fastTerrainY(x, z + step) - y) > 0.42 ||
      Math.abs(fastTerrainY(x, z - step) - y) > 0.42
    ) {
      return false;
    }
  }
  if (Math.abs(y - agent.y) > 0.95) return false;
  if (colliderHits(x, z, y, agent.radius + extraPad, obstacles)) return false;
  for (let i = 0; i < allAgents.length; i++) {
    const other = allAgents[i];
    if (other === agent) continue;
    const minDist = agent.radius + other.radius + 0.55;
    if (Math.hypot(x - other.x, z - other.z) < minDist) return false;
  }
  return true;
}

function isSegmentClear(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  agent: WanderAgent,
  obstacles: readonly IslandCollider[],
  allAgents: readonly WanderAgent[],
) {
  const dist = Math.hypot(x1 - x0, z1 - z0);
  const steps = Math.max(2, Math.ceil(dist / 0.65));
  let prevY = surfaceY(x0, z0, agent);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const px = x0 + (x1 - x0) * t;
    const pz = z0 + (z1 - z0) * t;
    if (!isWalkablePoint(px, pz, agent, obstacles, allAgents, 0.22)) return false;
    const py = surfaceY(px, pz, agent);
    if (Math.abs(py - prevY) > 0.34) return false;
    prevY = py;
  }
  return true;
}

function makeQuestMarkerMaterial(kind: QuestMarkerKind): T.SpriteMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const palette =
      kind === 'available'
        ? { top: '#ffe47a', bot: '#f2a929', rim: '#8a500c', glyph: '!', text: '#4a2500' }
        : kind === 'target'
          ? { top: '#7ef0d6', bot: '#2aa897', rim: '#11544b', glyph: '?', text: '#ffffff' }
          : kind === 'favour'
            ? { top: '#fffdf5', bot: '#f3e6cd', rim: '#a98b63', glyph: '…', text: '#7a5a34' }
          : { top: '#ffd280', bot: '#eb7a34', rim: '#7c340b', glyph: '★', text: '#fffdf2' };

    ctx.clearRect(0, 0, 128, 128);
    // Soft outer glow
    ctx.beginPath();
    ctx.arc(64, 60, 50, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 252, 232, 0.35)';
    ctx.fill();

    // Pointer tail
    ctx.beginPath();
    ctx.moveTo(50, 96);
    ctx.lineTo(78, 96);
    ctx.lineTo(64, 118);
    ctx.closePath();
    ctx.fillStyle = palette.rim;
    ctx.fill();

    // Main circular badge
    const grad = ctx.createLinearGradient(0, 16, 0, 102);
    grad.addColorStop(0, palette.top);
    grad.addColorStop(1, palette.bot);
    ctx.beginPath();
    ctx.arc(64, 58, 42, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#fffaf0';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(64, 58, 45, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = palette.rim;
    ctx.stroke();

    ctx.fillStyle = palette.text;
    ctx.font = kind === 'turnin' ? '900 50px system-ui, sans-serif' : '900 56px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(palette.glyph, 64, kind === 'turnin' ? 60 : 61);
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
}

export function createNpcWanderSystem(
  trials: readonly TrialModel[],
  allBoxes: readonly IslandCollider[],
  realmFloor?: (x:number,z:number)=>number,
): NpcWanderSystem {
  const readStaticObstacles = () => allBoxes.filter(b => !b.walkable && !b.dynamic);
  let staticObstacles = readStaticObstacles();
  const filterLocalObstacles = (homeX: number, homeZ: number, wanderRadius: number, radius: number) =>
    staticObstacles.filter(b => {
      const reach = wanderRadius + radius + Math.max(b.w, b.d) * 0.5 + 1.5;
      const dx = b.x - homeX, dz = b.z - homeZ;
      return dx * dx + dz * dz <= reach * reach;
    });
  const agents: WanderAgent[] = [];
  const markerMaterials = new Map<QuestMarkerKind, T.SpriteMaterial>();

  function addResident(trial:TrialModel) {
    const { id, placement, object, size, animations, walkGroundSpeed } = trial;
    if (!placement.source.startsWith('npc_done/') || !placement.wander) return;

    // Wrap child visual meshes inside a local animation rig so procedural fallback
    // never interferes with the outer world scale or world yaw.
    const rig = new T.Group();
    rig.name = `npc-rig-${id}`;
    while (object.children.length > 0) rig.add(object.children[0]);
    object.add(rig);
    restBones(rig);

    const shadow = contactShadow();
    const invScale = object.scale.x > 0.001 ? 1 / object.scale.x : 1;
    const radius = Math.max(0.28, Math.max(size.x, size.z) * 0.44);
    shadow.position.set(0, 0.015 * invScale, 0);
    shadow.scale.setScalar((radius * 0.85) * invScale);
    object.add(shadow);

    const seed = hashSeed(id);
    let mixer: T.AnimationMixer | undefined;
    let idleAction: T.AnimationAction | undefined;
    let walkAction: T.AnimationAction | undefined;
    if (animations && animations.length > 0) {
      mixer = new T.AnimationMixer(rig);
      const findClip = (re: RegExp) => animations.find((c) => re.test(c.name));
      const idleClip = findClip(/idle|stand|breath/i) ?? animations[0];
      const walkClip = findClip(/walk|run|move|stroll/i);
      if (idleClip) {
        idleAction = mixer.clipAction(idleClip);
        idleAction.time = seed * idleClip.duration;
        idleAction.play();
      }
      if (walkClip && walkClip !== idleClip) {
        walkAction = mixer.clipAction(walkClip);
      }
    }

    const pauseRange = placement.wander.pause ?? ([2.2, 4.8] as const);
    agents.push({
      id,
      object,
      rig,
      shadow,
      homeX: placement.x,
      homeZ: placement.z,
      x: object.position.x,
      y: object.position.y,
      z: object.position.z,
      yaw: placement.yaw,
      targetYaw: placement.yaw,
      radius,
      wanderRadius: placement.wander.radius,
      speed: (placement.wander.speed ?? 0.68) * 1.35,
      pauseRange,
      realmFloor,
      deckOnly: placement.ground === 'deck',
      state: 'idle',
      timer: 0.9 + seed * 2.6,
      targetX: object.position.x,
      targetZ: object.position.z,
      walkPhase: seed * Math.PI * 2,
      idlePhase: seed * Math.PI * 2,
      curiousYaw: 0,
      greeted: false,
      mixer,
      idleAction,
      walkAction,
      activeClip: 'idle',
      walkBaseSpeed: walkGroundSpeed ?? 0.34,
      mixerAcc: 0,
      aiAcc: 0,
      localObstacles: filterLocalObstacles(placement.x, placement.z, placement.wander.radius, radius),
      markerBaseY: (size.y + 0.44) * invScale,
    });
  }
  trials.forEach(addResident);

  function pickNextWaypoint(agent: WanderAgent, player: { x: number; z: number }) {
    const attempts = agent.deckOnly ? 16 : 10;
    const minStep = agent.deckOnly ? 0.85 : 1.15;
    for (let attempt = 0; attempt < attempts; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = (0.28 + Math.random() * 0.72) * agent.wanderRadius;
      const tx = agent.homeX + Math.sin(angle) * dist;
      const tz = agent.homeZ + Math.cos(angle) * dist;
      if (Math.hypot(tx - agent.x, tz - agent.z) < minStep) continue;
      if (Math.hypot(tx - player.x, tz - player.z) < agent.radius + 1.35) continue;
      if (isSegmentClear(agent.x, agent.z, tx, tz, agent, agent.localObstacles, agents)) {
        agent.targetX = tx;
        agent.targetZ = tz;
        agent.state = 'walk';
        agent.timer = 7.5;
        return true;
      }
    }
    return false;
  }

  function switchClip(agent: WanderAgent, walking: boolean, actualSpeed: number) {
    if (!agent.walkAction || !agent.idleAction) return;
    const desired: 'idle' | 'walk' = walking ? 'walk' : 'idle';
    if (desired === 'walk') {
      const rate = Math.max(0.7, Math.min(2.35, actualSpeed / Math.max(0.18, agent.walkBaseSpeed)));
      agent.walkAction.setEffectiveTimeScale(rate);
    }
    if (desired === agent.activeClip) return;
    agent.activeClip = desired;
    const next = walking ? agent.walkAction : agent.idleAction;
    const prev = walking ? agent.idleAction : agent.walkAction;
    next.enabled = true;
    next.reset().setEffectiveWeight(1).play();
    prev.crossFadeTo(next, 0.24, false);
  }

  let talkingId: string | null = null, markers: ReadonlyMap<string, QuestMarkerKind> = new Map();

  return {
    agents,
    addResidents(models) { models.forEach(addResident); },
    refreshStaticObstacles() {
      staticObstacles = readStaticObstacles();
      for (const a of agents) a.localObstacles = filterLocalObstacles(a.homeX, a.homeZ, a.wanderRadius, a.radius);
    },
    at(id) { const a = agents.find(agent => agent.id === id); return a ? { x: a.x, y: a.y, z: a.z } : null; },
    findNearest(x, z, maxRange, y) {
      let best: { id: string; x: number; y: number; z: number; distance: number } | null = null;
      for (let i = 0; i < agents.length; i++) {
        const a = agents[i];
        const d = Math.hypot(a.x - x, a.z - z, y===undefined?0:a.y-y);
        if (d <= maxRange && (!best || d < best.distance)) {
          best = { id: a.id, x: a.x, y: a.y, z: a.z, distance: d };
        }
      }
      return best;
    },
    setTalking(id) {
      talkingId = id;
      // While a resident speaks, the sign over their head has done its work.
      for (const a of agents) if (a.marker) a.marker.visible = markers.has(a.id) && a.id !== id;
    },
    setQuestMarkers(shown) {
      markers = shown;
      for (const a of agents) {
        const kind = markers.get(a.id);
        if (!kind) {
          if (a.marker) a.marker.visible = false;
          continue;
        }
        let mat = markerMaterials.get(kind);
        if (!mat) {
          mat = makeQuestMarkerMaterial(kind);
          markerMaterials.set(kind, mat);
        }
        const invScale = a.object.scale.x > 0.001 ? 1 / a.object.scale.x : 1;
        if (!a.marker) {
          a.marker = new T.Sprite(mat);
          a.marker.name = `npc-quest-marker-${a.id}`;
          a.marker.scale.setScalar(0.56 * invScale);
          a.marker.position.set(0, a.markerBaseY, 0);
          a.marker.renderOrder = 6;
          a.object.add(a.marker);
        } else {
          a.marker.material = mat;
        }
        a.marker.visible = a.id !== talkingId;
      }
    },
    update(dt, player, syncCollider, reducedMotion = false) {
      if (dt <= 0 || agents.length === 0) return;

      let pickedWaypointThisFrame = false;
      for (let i = 0; i < agents.length; i++) {
        const a = agents[i];
        a.idlePhase += dt * 1.9;

        if (reducedMotion) {
          a.mixer?.update(dt);
          continue;
        }

        const dxPlayer = player.x - a.x;
        const dzPlayer = player.z - a.z;
        const distPlayerSq = dxPlayer * dxPlayer + dzPlayer * dzPlayer;
        const isTalking = talkingId === a.id;
        // Throttle distant NPCs (>55m) to ~5 Hz logic and ~10 Hz animation to save CPU.
        if (!isTalking && distPlayerSq > 55 * 55) {
          a.aiAcc += dt;
          if (a.aiAcc < 0.2) {
            if (a.mixer) {
              a.mixerAcc += dt;
              if (a.mixerAcc >= 0.1) { a.mixer.update(a.mixerAcc); a.mixerAcc = 0; }
            }
            continue;
          }
        }
        const stepDt = a.aiAcc > 0 ? a.aiAcc : dt;
        a.aiAcc = 0;
        const playerNear = isTalking || distPlayerSq < 2.35 * 2.35;

        let moving = false;
        let actualSpeed = 0;

        if (playerNear) {
          // When entering the garden directly, the arrival can overlap a wanderer.
          // Step back only while crowded, keeping the normal greeting radius intact.
          const separation=Math.sqrt(distPlayerSq);
          if(!isTalking&&separation<a.radius+.83){
            const stride=Math.min(stepDt*a.speed,a.radius+.83-separation);
            const away=separation>.01?Math.atan2(-dxPlayer,-dzPlayer):a.yaw;
            for(const side of [0,.76,-.76,1.46,-1.46]){
              const nx=a.x+Math.sin(away+side)*stride,nz=a.z+Math.cos(away+side)*stride;
              if(!isWalkablePoint(nx,nz,a,a.localObstacles,agents,.12))continue;
              a.x=nx;a.z=nz;a.y=surfaceY(nx,nz,a);
              moving=stride>.001;actualSpeed=moving?a.speed:0;
              break;
            }
          }
          a.state = 'idle';
          a.timer = Math.max(a.timer, 1.4);
          a.targetYaw = Math.atan2(dxPlayer, dzPlayer);
          a.greeted = true;
        } else if (a.state === 'idle') {
          if (a.greeted) {
            a.greeted = false;
            a.timer = 0.7 + Math.random() * 1.1;
          }
          a.timer -= stepDt;
          if (a.timer <= 0) {
            if (pickedWaypointThisFrame) {
              a.timer = 0.05;
            } else {
              pickedWaypointThisFrame = true;
              if (!pickNextWaypoint(a, player)) {
                const [minP, maxP] = a.pauseRange;
                a.timer = minP + Math.random() * (maxP - minP);
                a.curiousYaw = (Math.random() - 0.5) * 0.55;
              }
            }
          } else {
            a.targetYaw = a.yaw + Math.sin(a.idlePhase * 0.35) * 0.002 + a.curiousYaw * 0.015;
          }
        } else {
          const dx = a.targetX - a.x;
          const dz = a.targetZ - a.z;
          const remain = Math.hypot(dx, dz);
          a.timer -= stepDt;
          if (remain < 0.24 || a.timer <= 0) {
            a.state = 'idle';
            const [minP, maxP] = a.pauseRange;
            a.timer = minP + Math.random() * (maxP - minP);
            a.curiousYaw = (Math.random() - 0.5) * 0.45;
          } else {
            const desiredYaw = Math.atan2(dx, dz);
            a.targetYaw = desiredYaw;
            const yawDiff = Math.abs(wrapAngle(desiredYaw - a.yaw));
            // Turn cleanly in place before stepping forward so NPCs never slide sideways/backward on U-turns.
            const moveFactor = yawDiff > 0.75 ? 0 : yawDiff > 0.35 ? 0.5 : 1;
            const stepDist = Math.min(remain, a.speed * moveFactor * stepDt);
            const nx = a.x + (dx / remain) * stepDist;
            const nz = a.z + (dz / remain) * stepDist;
            const playerClear = Math.hypot(nx - player.x, nz - player.z) > a.radius + 0.72;
            if (moveFactor === 0) {
              moving = false;
              actualSpeed = 0;
            } else if (playerClear && isWalkablePoint(nx, nz, a, a.localObstacles, agents, 0.16)) {
              a.x = nx;
              a.z = nz;
              const targetY = surfaceY(nx, nz, a);
              a.y = a.y + (targetY - a.y) * (1 - Math.exp(-stepDt * 14));
              moving = stepDist > 0.001;
              actualSpeed = stepDt > 0 ? stepDist / stepDt : a.speed;
            } else {
              a.state = 'idle';
              a.timer = 0.8 + Math.random() * 1.4;
            }
          }
        }

        a.yaw = lerpAngle(a.yaw, a.targetYaw, 1 - Math.exp(-stepDt * (moving ? 6.5 : 5.5)));
        a.object.position.set(a.x, a.y, a.z);
        a.object.rotation.set(0, a.yaw, 0);
        syncCollider?.(a.id, a.x, a.y, a.z);

        if (a.mixer) {
          switchClip(a, moving, actualSpeed);
          if (distPlayerSq > 48 * 48) {
            a.mixerAcc += stepDt;
            if (a.mixerAcc >= 0.08) {
              a.mixer.update(a.mixerAcc);
              a.mixerAcc = 0;
            }
          } else {
            a.mixer.update(stepDt + a.mixerAcc);
            a.mixerAcc = 0;
          }
        } else {
          // Expressive cozy figurine waddle-hop when walking; soft breathing when idle.
          const invScale = a.object.scale.x > 0.001 ? 1 / a.object.scale.x : 1;
          if (moving) {
            a.walkPhase += dt * (a.speed * 7.8);
            const hop = Math.abs(Math.sin(a.walkPhase));
            const waddle = Math.sin(a.walkPhase);
            const stretch = (hop - 0.35) * 0.055;
            a.rig.position.y = hop * 0.082 * invScale;
            a.rig.rotation.z = waddle * 0.088;
            a.rig.rotation.x = 0.045 + Math.cos(a.walkPhase * 2) * 0.018;
            a.rig.scale.set(1 - stretch * 0.45, 1 + stretch, 1 - stretch * 0.45);
            const shadowScale = (a.radius * 0.85) * (1 - hop * 0.16) * invScale;
            a.shadow.scale.setScalar(shadowScale);
          } else {
            const damp = 1 - Math.exp(-dt * 10);
            const breath = Math.sin(a.idlePhase) * 0.016;
            const greetHop = a.greeted ? Math.max(0, Math.sin(a.idlePhase * 2.4)) * 0.018 : 0;
            a.rig.position.y += (greetHop * invScale - a.rig.position.y) * damp;
            a.rig.rotation.z += (0 - a.rig.rotation.z) * damp;
            a.rig.rotation.x += (0 - a.rig.rotation.x) * damp;
            a.rig.scale.set(1 - breath * 0.4, 1 + breath, 1 - breath * 0.4);
            a.shadow.scale.setScalar((a.radius * 0.85) * invScale);
          }
        }
        if (a.marker && a.marker.visible) {
          const invScale = a.object.scale.x > 0.001 ? 1 / a.object.scale.x : 1;
          a.marker.position.y = a.markerBaseY + Math.sin(a.idlePhase * 1.9) * 0.075 * invScale;
        }
      }
    },
    release() {
      for (const a of agents) {
        a.mixer?.stopAllAction();
        a.shadow.geometry.dispose();
        (a.shadow.material as T.Material).dispose();
      }
      for (const mat of markerMaterials.values()) {
        mat.map?.dispose();
        mat.dispose();
      }
      markerMaterials.clear();
    },
  };
}
