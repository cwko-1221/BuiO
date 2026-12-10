import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { coastWalkerHeight, fetchWalkerAsset, fitWalkerModel } from '../coast/pet-model';
import { disposeGroup } from '../coast/scenery';
import { createModelFetch } from './model-fetch';

export const CLASSMATE_LAYER = 3;

type Source = { id: string; scene: T.Group; animations: T.AnimationClip[] };
type Template = Source & { owned: boolean; materials: Map<T.Material, T.MeshLambertMaterial> };

export class ClassmateModels {
  private readonly controller = new AbortController();
  private readonly load;
  private readonly templates = new Map<string, Template>();
  private readonly loading = new Set<string>();
  private readonly retryAfter = new Map<string, number>();
  private readonly localId: string;

  constructor(local: Source, private readonly concurrency: number, compact: boolean, private readonly onReady?: () => void) {
    this.localId = local.id;
    this.templates.set(local.id, { ...local, owned: false, materials: new Map() });
    this.load = createModelFetch(this.controller, concurrency, { failFast: false, compact });
  }

  get(id: string) {
    const template = this.templates.get(id);
    if (template) {
      this.templates.delete(id);
      this.templates.set(id, template);
      return this.instantiate(template);
    }
    if (this.loading.has(id) || this.loading.size >= this.concurrency || performance.now() < (this.retryAfter.get(id) ?? 0)) return;
    this.loading.add(id);
    void fetchWalkerAsset(id, this.load).then(asset => {
      if (this.controller.signal.aborted) {
        disposeGroup(asset.scene);
        return;
      }
      fitWalkerModel(asset.scene, coastWalkerHeight(id));
      this.templates.set(id, { id, scene: asset.scene, animations: asset.animations, owned: true, materials: new Map() });
      this.retryAfter.delete(id);
      this.onReady?.();
    }).catch(() => {
      if (!this.controller.signal.aborted) this.retryAfter.set(id, performance.now() + 4000);
    }).finally(() => this.loading.delete(id));
  }

  private instantiate(template: Template) {
    const model = clone(template.scene);
    model.traverse(node => {
      if (!(node instanceof T.Mesh)) return;
      node.layers.set(CLASSMATE_LAYER);
      node.castShadow = node.receiveShadow = false;
      if (node instanceof T.SkinnedMesh) node.frustumCulled = false;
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
    const mixer = new T.AnimationMixer(model);
    const action = (name: string) => {
      const clip = template.animations.find(clip => clip.name === name);
      return clip && mixer.clipAction(clip);
    };
    const idle = action('Idle'), walk = action('CoastWalk') ?? action('Walk'), run = action('Run'), jump = action('JumpAir');
    let current: T.AnimationAction | undefined;
    model.name = 'classmate-' + template.id;
    mixer.time = Math.random();
    return {
      model,
      update(dt: number, gait: 'idle' | 'walk' | 'run' | 'jump', speed = 0) {
        const next = (gait === 'jump' ? jump : gait === 'run' ? run || walk : gait === 'walk' ? walk : idle) || idle;
        if (next && next !== current) {
          if (next.getEffectiveWeight() < 0.08) next.reset();
          next.enabled = true;
          next.setEffectiveWeight(1);
          next.play();
          if (current) {
            const fade = gait === 'jump' ? 0.1 : 0.16;
            next.crossFadeFrom(current, fade, false);
          }
          current = next;
        }
        if (current) {
          if (gait === 'walk' && speed > 0.05) {
            current.timeScale = Math.max(0.65, Math.min(1.55, speed / 1.85));
          } else if (gait === 'run' && speed > 0.05) {
            current.timeScale = Math.max(0.85, Math.min(1.5, speed / 3.4));
          } else {
            current.timeScale = 1;
          }
        }
        mixer.update(dt);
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
    this.templates.delete(template.id);
  }

  destroy() {
    this.controller.abort();
    for (const template of this.templates.values()) this.discard(template);
  }
}

export type ClassmateModel = NonNullable<ReturnType<ClassmateModels['get']>>;
