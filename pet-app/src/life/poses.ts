import * as THREE from 'three';
export type Pose = 'stand' | 'sit' | 'sleep';
type Kind = 'four' | 'two' | 'round' | 'other';
const NAMES = { fore: /^Fore[LR]$/, hind: /^Hind[LR]$/, paw: /^HindPaw[LR]$/, thigh: /(UpLeg|_Thigh|^Thigh[LR])$/, shin: /((Left|Right)Leg|_Calf|^Shin[LR])$/, arm: /((Left|Right)Arm|_Upperarm|^Arm[LR])$/, head: /^(mixamorig)?Head$/, body: /^Body$/, foot: /^Foot[LR]$/ };
/** The pets were animated to walk and jump, not to sit or lie down; this folds their own bones into those shapes. */
export class Poser {
  private bones: Record<keyof typeof NAMES, THREE.Object3D[]>; readonly kind: Kind; private rest = new Map<THREE.Object3D, THREE.Quaternion>(); private leg = .3; private hip = .5; weight = 0; private pose: Pose = 'stand'; private t = Math.random() * 9;
  constructor(private root: THREE.Object3D) {
    const all: THREE.Object3D[] = []; root.traverse(o => { if ((o as THREE.Bone).isBone) all.push(o); }); this.bones = Object.fromEntries(Object.entries(NAMES).map(([k, r]) => [k, all.filter(o => r.test(o.name))])) as typeof this.bones; const b = this.bones;
    this.kind = b.fore.length === 2 && b.hind.length === 2 ? 'four' : b.thigh.length === 2 && b.shin.length === 2 ? 'two' : b.foot.length === 2 ? 'round' : 'other';
    root.updateMatrixWorld(true); const v = new THREE.Vector3(), y = (o?: THREE.Object3D) => o ? o.getWorldPosition(v).y : 0; this.leg = Math.max(.12, y(b.fore[0])); this.hip = Math.max(.12, y(b.thigh[0] ?? b.hind[0]));
  }
  /** Put the bones back the way the animation left them. */
  before() { for (const [bone, q] of this.rest) bone.quaternion.copy(q); this.rest.clear(); }
  private side = new THREE.Vector3(); private q = new THREE.Quaternion(); private p = new THREE.Quaternion();
  private bend(bone: THREE.Object3D | undefined, degrees: number, axis = this.side) { if (!bone) return; if (!this.rest.has(bone)) this.rest.set(bone, bone.quaternion.clone()); bone.parent!.updateWorldMatrix(true, false); bone.parent!.getWorldQuaternion(this.p); this.q.setFromAxisAngle(axis, degrees * Math.PI / 180 * this.weight); bone.quaternion.premultiply(this.p.clone().invert().multiply(this.q).multiply(this.p)); bone.updateMatrixWorld(true); }
  private gaze = 0;
  /** A pet at rest lifts its face to a camera that looks down on it. */
  watch(dt: number, on: boolean, heading: number) {
    this.gaze += ((on ? 1 : 0) - this.gaze) * (1 - Math.exp(-dt * 5)); if (this.gaze < .01 || !this.bones.head[0]) return;
    const kept = this.weight; this.weight = this.gaze; this.side.set(Math.cos(heading), 0, -Math.sin(heading)); this.bend(this.bones.head[0], -17); this.weight = kept;
  }
  /** Returns how far to sink, and how far to lean the whole body back. */
  after(dt: number, pose: Pose, heading: number): { sink: number; lean: number } {
    if (pose !== 'stand') this.pose = pose; this.weight += ((pose === 'stand' ? 0 : 1) - this.weight) * (1 - Math.exp(-dt * 11)); if (this.weight < .004) { this.weight = 0; return { sink: 0, lean: 0 }; }
    this.t += dt; const w = this.weight, b = this.bones, sleep = this.pose === 'sleep'; this.side.set(Math.cos(heading), 0, -Math.sin(heading));
    if (this.kind === 'four') {
      if (sleep) { b.fore.forEach(x => this.bend(x, -82)); b.hind.forEach(x => this.bend(x, -78)); this.bend(b.head[0], 24 + Math.sin(this.t * 1.6) * 2); return { sink: this.leg * .8 * w, lean: 0 }; }
      this.bend(b.body[0], -34); b.fore.forEach(x => this.bend(x, 30)); b.hind.forEach(x => this.bend(x, -44)); this.bend(b.head[0], 26 + Math.sin(this.t * .9) * 4); return { sink: this.hip * .52 * w, lean: 0 };
    }
    if (this.kind === 'two') {
      if (sleep) { b.arm.forEach(x => this.bend(x, -6)); return { sink: 0, lean: 86 * w }; }
      b.thigh.forEach(x => this.bend(x, -82)); b.shin.forEach(x => this.bend(x, 78)); this.bend(b.head[0], Math.sin(this.t * .9) * 4); return { sink: this.hip * .86 * w, lean: 4 * w };
    }
    if (this.kind === 'round') { b.foot.forEach(x => this.bend(x, sleep ? 0 : -70)); return sleep ? { sink: 0, lean: 80 * w } : { sink: .05 * w, lean: 6 * w }; }
    return { sink: (sleep ? .16 : .08) * w, lean: 0 };
  }
}
