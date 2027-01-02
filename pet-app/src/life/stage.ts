import * as THREE from 'three';
import { detectDeviceTier, softwareGraphics } from '../coast3d/device';
import { Palette, forgetSurfaces, loadSurfaces, shared } from './materials';
import { forgetModels } from './models';
import { createPetWebGLRenderer } from '../game/pet-webgl';
import { programsReady } from '../game/programs-ready';
import { readPreference, writePreference } from '../preferences';

export interface View { scene: THREE.Scene; camera: THREE.PerspectiveCamera; update(dt: number, now: number): void; resize(w: number, h: number): void; dispose(): void }

/** The one canvas the house is drawn on: its size, sharpness, pace and recovery. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer; readonly palette: Palette;
  readonly lite: boolean; readonly software: boolean; readonly tier = detectDeviceTier();
  view?: View; onLost?: () => void; onFrame?: () => void;
  width = 1; height = 1; frames = 0;
  private warming?: AbortController;
  private sharp = 1; private raf = 0; private last = 0; private slow: number[] = []; private settled = 0; private watch: ResizeObserver; private gone = false; private halted = false;
  constructor(readonly host: HTMLElement) {
    this.renderer = createPetWebGLRenderer(THREE.WebGLRenderer, { antialias: true, powerPreference: 'high-performance', stencil: false });
    const gl = this.renderer.getContext(); this.software = softwareGraphics(gl); this.lite = this.software || this.tier !== 'desktop';
    this.renderer.shadowMap.enabled = !this.software; this.renderer.shadowMap.type = this.lite ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.palette = new Palette(this.lite);
    const canvas = this.renderer.domElement; canvas.className = 'life-canvas'; canvas.tabIndex = 0; canvas.setAttribute('aria-label', '3D'); host.append(canvas);
    canvas.addEventListener('webglcontextlost', this.lost);
    const saved = Number(readPreference('life-sharpness')); this.sharp = saved >= .45 && saved <= 1 ? saved : this.software ? .6 : 1;
    this.watch = new ResizeObserver(() => this.resize()); this.watch.observe(host); this.resize();
  }
  ready() { return loadSurfaces(this.lite ? 256 : 512); }
  private lost = (event: Event) => { event.preventDefault(); if (this.gone) return; this.stop(); this.onLost?.(); };
  private get ceiling() { return this.software ? 1 : this.tier === 'desktop' ? 1.6 : this.tier === 'tablet' ? 1.5 : 1.7; }
  resize() {
    if (!this.host.clientWidth || !this.host.clientHeight) return; // covered by another tab
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight); this.width = w; this.height = h;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.ceiling) * this.sharp); this.renderer.setSize(w, h); this.view?.resize(w, h);
  }
  show(view: View) { this.view = view; view.resize(this.width, this.height); }
  /** Build every shader and upload every texture before the curtain rises. */
  async warm(view: View) {
    this.warming?.abort();
    const { signal } = this.warming = new AbortController();
    view.resize(this.width, this.height); view.update(0, performance.now());
    this.renderer.compile(view.scene, view.camera);
    await programsReady(this.renderer, signal);
    if (signal.aborted || this.gone || this.view !== view) return;
    view.scene.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; for (const x of [m.material].flat()) for (const value of Object.values(x as any)) if ((value as THREE.Texture)?.isTexture) this.renderer.initTexture(value as THREE.Texture); });
    const hidden: THREE.Object3D[] = []; view.scene.traverse(o => { if (o.frustumCulled && (o as THREE.Mesh).isMesh) { o.frustumCulled = false; hidden.push(o); } });
    try { this.renderer.render(view.scene, view.camera); }
    finally { hidden.forEach(o => { o.frustumCulled = true; }); }
  }
  start() { if (this.raf || this.gone) return; this.last = performance.now(); this.slow = []; this.raf = requestAnimationFrame(this.tick); }
  stop() { this.warming?.abort(); cancelAnimationFrame(this.raf); this.raf = 0; }
  halt(on: boolean) { this.halted = on; this.last = performance.now(); this.slow = []; }
  private tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick); if (this.halted || !this.view || document.hidden) { this.last = now; return; }
    const gap = Math.max(0, now - this.last); this.last = now; const dt = Math.min(.05, gap / 1000);
    shared.time.value += dt; this.view.update(dt, now); this.renderer.render(this.view.scene, this.view.camera); this.frames++; this.onFrame?.(); this.pace(gap);
  };
  /** If a few seconds in a row are slow, draw a little softer and keep it: never sharper again in play, which would be seen as a flicker. */
  private pace(gap: number) {
    if (gap > 400) return; this.slow.push(gap); if (this.slow.length < 90) return;
    const sorted = this.slow.sort((a, b) => a - b), typical = sorted[54]; this.slow = [];
    if (this.settled++ < 1 || typical < (this.software ? 42 : 24) || this.sharp <= .5) return;
    this.sharp = Math.max(.5, this.sharp * .84); writePreference('life-sharpness', this.sharp.toFixed(2)); this.resize();
  }
  dispose() {
    this.gone = true; this.stop(); this.watch.disconnect(); const canvas = this.renderer.domElement; canvas.removeEventListener('webglcontextlost', this.lost);
    this.palette.dispose(); forgetModels(); forgetSurfaces(); this.renderer.dispose(); this.renderer.forceContextLoss(); canvas.remove();
  }
}
