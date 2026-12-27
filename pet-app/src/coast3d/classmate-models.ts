import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { coastWalkerHeight, coastWalkOf, fetchWalkerAsset, fitRun, fitWalkerModel } from '../coast/pet-model';
import { gearRest, type GearRest } from '../coast/gear';
import { disposeGroup } from '../coast/scenery';
import { ClassmateGear } from './classmate-gear';
import { createModelFetch } from './model-fetch';

export const CLASSMATE_LAYER = 3;

type Source = { id: string; scene: T.Group; animations: T.AnimationClip[]; rest: GearRest; walk?: { strideSpeed: number; maxRate: number }; runMax?: number };
type Template = Source & { owned: boolean; materials: Map<T.Material, T.MeshLambertMaterial>; ready: boolean };
// Compiles a rig's shaders and uploads its textures before the first classmate
// using it appears, so a classmate walking into view never stalls the frame.
export type PrepareRig = (model: T.Object3D) => Promise<void>;

export class ClassmateModels {
  private readonly controller = new AbortController();
  private readonly load;
  private readonly templates = new Map<string, Template>();
  private readonly loading = new Set<string>();
  private readonly retryAfter = new Map<string, number>();
  private readonly localId: string;
  private readonly gear: ClassmateGear;

  constructor(local: Source, private readonly concurrency: number, compact: boolean, private readonly onReady?: () => void,
    private readonly prepare?: PrepareRig) {
    this.localId = local.id;
    this.load = createModelFetch(this.controller, concurrency, { failFast: false, compact });
    this.gear = new ClassmateGear(this.load, onReady, prepare);
    this.admit({ ...local, owned: false, materials: new Map(), ready: false });
  }

  private admit(template: Template) {
    this.templates.set(template.id, template);
    if (!this.prepare) {
      template.ready = true;
      this.onReady?.();
      return;
    }
    const probe = this.instantiate(template);
    void this.prepare(probe.model).catch(() => {}).finally(() => {
      probe.release();
      if (this.controller.signal.aborted || this.templates.get(template.id) !== template) return;
      template.ready = true;
      this.onReady?.();
    });
  }

  /** A pet in its outfit, once both are here; until then nothing, so that nobody is seen half dressed. */
  get(id: string, outfit: readonly string[] = []) {
    const template = this.templates.get(id), dressed = this.gear.ready(id, outfit);
    if (template && (!template.ready || !dressed)) return;
    if (template) {
      this.templates.delete(id);
      this.templates.set(id, template);
      return this.instantiate(template, outfit);
    }
    if (this.loading.has(id) || this.loading.size >= this.concurrency || performance.now() < (this.retryAfter.get(id) ?? 0)) return;
    this.loading.add(id);
    void fetchWalkerAsset(id, this.load).then(asset => {
      if (this.controller.signal.aborted) {
        disposeGroup(asset.scene);
        return;
      }
      const rest = gearRest(id, asset.scene);
      const height = coastWalkerHeight(id), { scale } = fitWalkerModel(asset.scene, height), pivot = new T.Group(); pivot.add(asset.scene);
      const walk = coastWalkOf(asset, asset.scene, pivot, id, height, scale); asset.scene.removeFromParent();
      this.retryAfter.delete(id);
      this.admit({ id, scene: asset.scene, animations: asset.animations, rest, walk, runMax: fitRun(asset.animations.find(clip => clip.name === 'Run'), id), owned: true, materials: new Map(), ready: false });
    }).catch(() => {
      if (!this.controller.signal.aborted) this.retryAfter.set(id, performance.now() + 4000);
    }).finally(() => this.loading.delete(id));
  }

  private instantiate(template: Template, outfit: readonly string[] = []) {
    const model = clone(template.scene);
    model.traverse(node => {
      if (!(node instanceof T.Mesh)) return;
      node.layers.set(CLASSMATE_LAYER);
      node.castShadow = node.receiveShadow = false;
      if (node instanceof T.SkinnedMesh) {
        node.frustumCulled = false;
        // The renderer still asks for a centre for depth sorting. These opaque
        // remote pets are never picked or culled by their skin. Use the GLB's
        // existing bounds instead of skinning every vertex on first appearance.
        if (!node.boundingSphere && node.geometry.boundingSphere) node.boundingSphere = node.geometry.boundingSphere.clone();
      }
      // The base map and geometry are shared. A diffuse material keeps each
      // remote skin to one pass without uploading its local-only texture maps.
      const diffuse = (source: T.MeshStandardMaterial) => {
        let material = template.materials.get(source);
        if (!material) {
          material = new T.MeshLambertMaterial({ map: source.map, color: source.color, side: source.side, alphaTest: source.alphaTest });
          template.materials.set(source, material);
        }
        return material;
      };
      node.material = Array.isArray(node.material) ? node.material.map(diffuse) : diffuse(node.material);
    });
    const circle = this.gear.wear(template.id, outfit, model, template.rest, CLASSMATE_LAYER);
    const mixer = new T.AnimationMixer(model);
    const action = (name: string) => {
      const clip = template.animations.find(clip => clip.name === name);
      return clip && mixer.clipAction(clip);
    };
    const idle = action('Idle'), walk = action('CoastWalk') ?? action('Walk'), run = action('Run'), jump = action('JumpAir');
    let current: T.AnimationAction | undefined;
    const baseY = model.position.y;
    let wingL: T.Object3D | undefined, wingR: T.Object3D | undefined;
    model.traverse(node => {
      if (node.name === 'Wing.L') wingL = node;
      else if (node.name === 'Wing.R') wingR = node;
    });
    let flyPhase = Math.random() * Math.PI * 2;
    let flyHover = 0;
    let flyPitch = 0;
    model.name = 'classmate-' + template.id;
    mixer.time = Math.random();
    return {
      model,
      update(dt: number, gait: 'idle' | 'walk' | 'run' | 'jump' | 'fly', speed = 0) {
        const isFly = gait === 'fly';
        const next = ((isFly || gait === 'jump') ? jump : gait === 'run' ? run || walk : gait === 'walk' ? walk : idle) || idle;
        if (next && next !== current) {
          if (next.getEffectiveWeight() < 0.08) next.reset();
          next.enabled = true;
          next.setEffectiveWeight(1);
          next.play();
          if (current) {
            const fade = (isFly || gait === 'jump') ? 0.12 : 0.16;
            next.crossFadeFrom(current, fade, false);
          }
          current = next;
        }
        if (current) {
          if (isFly) {
            current.timeScale = template.id === 'angelic-warrior'
              ? (speed > 1.2 ? 1.05 : 0.62)
              : (speed > 1.2 ? 1.18 : 0.92);
          } else if (gait === 'walk' && speed > 0.05) {
            current.timeScale = Math.max(0.65, Math.min(template.walk?.maxRate ?? 2.1, speed / (template.walk?.strideSpeed ?? 1.85)));
          } else if (gait === 'run' && speed > 0.05) {
            current.timeScale = Math.max(0.85, Math.min(template.runMax ?? 1.85, speed / 3.6));
          } else {
            current.timeScale = 1;
          }
        }
        const blend = 1 - Math.exp(-dt * 10);
        if (isFly) {
          const angelPeer = template.id === 'angelic-warrior';
          flyPhase += dt * (angelPeer ? (speed > 1.2 ? 4.8 : 2.6) : (speed > 1.2 ? 7.2 : 4.6));
          flyHover += (Math.sin(flyPhase) * (angelPeer ? 0.036 : 0.06) - flyHover) * blend;
          flyPitch += (Math.min(1, speed / 3.8) * 0.16 - flyPitch) * blend;
        } else {
          flyHover += (0 - flyHover) * blend;
          flyPitch += (0 - flyPitch) * blend;
        }
        model.position.y = baseY + (Math.abs(flyHover) < 0.001 ? 0 : flyHover);
        model.rotation.x = Math.abs(flyPitch) < 0.001 ? 0 : flyPitch;
        mixer.update(dt);
        circle?.(dt);
        if (isFly && wingL && wingR && template.id !== 'angelic-warrior') {
          const flapSweep = Math.sin(flyPhase * 1.2) * 0.28;
          wingL.rotation.y -= flapSweep;
          wingR.rotation.y += flapSweep;
        }
      },
      release() {
        mixer.stopAllAction();
        mixer.uncacheRoot(model);
        model.removeFromParent();
        // A cloned rig owns its bones, but shares geometry and material resources.
        const skeletons = new Set<T.Skeleton>();
        model.traverse(node => {
          if (node instanceof T.SkinnedMesh) skeletons.add(node.skeleton);
        });
        for (const skeleton of skeletons) skeleton.dispose();
      },
    };
  }

  trim(inUse: Set<string>, max: number) {
    for (const [id, template] of this.templates) {
      if (this.templates.size <= max) break;
      if (id !== this.localId && !inUse.has(id)) this.discard(template);
    }
  }

  private discard(template: Template) {
    for (const material of template.materials.values()) material.dispose();
    if (template.owned) disposeGroup(template.scene);
    this.gear.drop(template.id);
    this.templates.delete(template.id);
  }

  destroy() {
    this.controller.abort();
    for (const template of this.templates.values()) this.discard(template);
    this.gear.destroy();
  }
}

export type ClassmateModel = NonNullable<ReturnType<ClassmateModels['get']>>;
