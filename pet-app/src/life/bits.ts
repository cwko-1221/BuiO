import * as THREE from 'three';
import { picture, rolled } from './materials';
export const BIT = { heart: 0, note: 1, note2: 2, zzz: 3, star: 4, puff: 5, drop: 6, leaf: 7, spark: 8, alert: 9, dust: 10, flake: 11, petal: 12, ask: 13, coin: 14, bubble: 15 } as const;
type Bit = { kind: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; g: number; life: number; age: number; size: number; grow: number; spin: number; angle: number; color: THREE.Color; fade: number };
export type Burst = Partial<{ n: number; spread: number; up: number; out: number; g: number; life: number; size: number; grow: number; spin: number; color: string; fade: number }>;
/** Hearts, notes, dust and drops: one shared picture and one draw, however many there are. */
export class Bits extends THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshBasicMaterial> {
  private list: Bit[] = []; private at: THREE.InstancedBufferAttribute; private look: THREE.InstancedBufferAttribute; private tint: THREE.InstancedBufferAttribute;
  static async make(max = 160) { const map = await picture('bits'); return new Bits(map, max); }
  private constructor(map: THREE.Texture, private max: number) {
    const quad = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv); g.instanceCount = 0;
    const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }); super(g, material);
    const make = (n: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.at = make(4); this.look = make(3); this.tint = make(3); g.setAttribute('spot', this.at); g.setAttribute('look', this.look); g.setAttribute('tint', this.tint);
    material.onBeforeCompile = shader => { rolled(shader); shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 spot;attribute vec3 look;attribute vec3 tint;varying vec4 vTint;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=(vec2(mod(look.x,4.),3.-floor(look.x/4.))+uv)*.25;vTint=vec4(tint,look.y);')
      .replace(/vec4 lifeWorld[\s\S]*?gl_Position=projectionMatrix\*mvPosition;/, `float lifeFar=max(0.,uBendAt.z-spot.z);vLifeWorld=spot.xyz;vec4 mvPosition=viewMatrix*vec4(spot.xyz-vec3(0.,uBend*lifeFar*lifeFar,0.),1.);
float c=cos(look.z),s=sin(look.z);mvPosition.xy+=mat2(c,s,-s,c)*position.xy*spot.w;gl_Position=projectionMatrix*mvPosition;`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vTint;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor*=vTint;'); };
    material.customProgramCacheKey = () => 'life-bits'; this.frustumCulled = false; this.renderOrder = 8;
  }
  burst(kind: keyof typeof BIT, at: { x: number; y: number; z: number }, o: Burst = {}) {
    const { n = 1, spread = .15, up = .8, out = .3, g = 0, life = 1.2, size = .32, grow = 0, spin = 0, color = '#fff', fade = .35 } = o;
    for (let i = 0; i < n; i++) { if (this.list.length >= this.max) this.list.shift(); const a = Math.random() * 6.283, r = Math.random();
      this.list.push({ kind: BIT[kind], x: at.x + Math.cos(a) * spread * r, y: at.y + (Math.random() - .5) * spread, z: at.z + Math.sin(a) * spread * r, vx: Math.cos(a) * out * (.4 + r), vy: up * (.7 + Math.random() * .6), vz: Math.sin(a) * out * (.4 + r), g, life: life * (.8 + Math.random() * .4), age: 0, size: size * (.8 + Math.random() * .4), grow, spin: (Math.random() - .5) * spin, angle: spin ? Math.random() * 6 : (Math.random() - .5) * .3, color: new THREE.Color(color), fade }); }
  }
  wipe() { this.list = []; this.geometry.instanceCount = 0; }
  step(dt: number) {
    this.list = this.list.filter(b => (b.age += dt) < b.life); this.list.forEach((b, i) => {
      b.vy -= b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.angle += b.spin * dt; const t = b.age / b.life, alpha = Math.min(1, b.age / .08) * Math.min(1, (1 - t) / b.fade), pop = Math.min(1, .5 + b.age / .16);
      this.at.setXYZW(i, b.x, b.y, b.z, (b.size + b.grow * b.age) * pop); this.look.setXYZ(i, b.kind, alpha, b.angle); this.tint.setXYZ(i, b.color.r, b.color.g, b.color.b); });
    this.geometry.instanceCount = this.list.length; if (this.list.length) this.at.needsUpdate = this.look.needsUpdate = this.tint.needsUpdate = true;
  }
  dispose() { this.geometry.dispose(); this.material.dispose(); }
}
