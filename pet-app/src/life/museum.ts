import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CRITTERS, FOSSILS } from '../../lib/life-rules.mjs';
import { Actor } from './actor';
import type { Palette } from './materials';
import { SPEC, makeProp, type Prop } from './models';
import { block, shaped } from './shells';

/** One place in the hall: a tank, a tilted board or a stone, filled once its find has been donated. */
type Stand = { id: string; kind: 'fish' | 'bug' | 'fossil'; x: number; z: number; y: number; prop?: Prop };
export const HALL = { w: 24, d: 14 };
const KEEPER = { x: 3.3, z: 5.7 }, PITCH = 1.62, WIDE = 1.24;

/** Where everything goes: tanks on the left, boards on the right, fossils along the middle at the front. */
function plan(): Stand[] {
  const fish = CRITTERS.filter(c => c.kind === 'fish'), bugs = CRITTERS.filter(c => c.kind === 'bug'), rows = [-6.1, -3.7, -1.3, 1.1];
  const block6 = (list: { id: string }[], kind: 'fish' | 'bug', side: number) => list.map((c, i): Stand => ({ id: c.id, kind, x: side * (2.5 + (i % 6) * PITCH), z: rows[Math.floor(i / 6)], y: kind === 'fish' ? .47 : .98 }));
  return [...block6(fish, 'fish', -1), ...block6(bugs, 'bug', 1), ...FOSSILS.map((id, i): Stand => ({ id, kind: 'fossil', x: (i - (FOSSILS.length - 1) / 2) * 2.9, z: 3.9, y: .56 }))];
}

/** The museum's hall. Whatever the pupil has donated is really there. */
export class Hall {
  readonly group = new THREE.Group(); private owned: THREE.BufferGeometry[] = []; private keeper?: Actor;
  private constructor(readonly stands: Stand[]) {}
  static async build(palette: Palette, given: ReadonlySet<string>, step: () => void) {
    const hall = new Hall(plan()), solid: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [];
    for (const s of hall.stands) {
      const { x, z } = s, full = given.has(s.id), add = (w: number, h: number, d: number, dx: number, y: number, dz: number, c: string, kind = 'paint', tilt = 0) => solid.push(block({ w, h, d, x: x + dx, y, z: z + dz, c, kind, tilt, r: .035 }));
      if (s.kind === 'fish') {
        add(WIDE, .36, .82, 0, .18, 0, '#3f5f7e', 'wood'); add(WIDE + .06, .07, .88, 0, .38, 0, '#e8c987', 'wood'); add(WIDE - .08, .06, .72, 0, .44, 0, '#ecd9ae', 'stone');
        add(WIDE - .06, .86, .04, 0, .85, -.36, full ? '#74d3f0' : '#8fa9b8'); for (const dz of [-.37, .37]) add(WIDE, .05, .05, 0, 1.3, dz, '#e8c987', 'wood'); for (const dx of [-.595, .595]) { add(.05, .05, .78, dx, 1.3, 0, '#e8c987', 'wood'); add(.045, .9, .045, dx, .86, .37, '#e8c987', 'wood'); }
        if (full) for (const [dx, h, c] of [[-.45, .34, '#4f9a5a'], [-.36, .22, '#6cb36a'], [.47, .28, '#e58a77']] as const) solid.push(shaped(new THREE.CapsuleGeometry(.035, h, 3, 6).translate(x + dx, .46 + h / 2, z - .2), c, 'leafy'));
        glass.push(new THREE.BoxGeometry(WIDE - .04, .8, .74).translate(x, .86, z));
      } else if (s.kind === 'bug') {
        add(WIDE - .2, .76, .66, 0, .38, 0, '#a5714a', 'wood'); add(WIDE, .08, .84, 0, .82, 0, '#c99762', 'wood', .3); add(WIDE - .16, .05, .68, 0, .87, .02, full ? '#fdf6e3' : '#d8cdb6', 'cloth', .3);
      } else { solid.push(shaped(new THREE.CylinderGeometry(.62, .72, .5, 28).translate(x, .25, z), '#b9b2a4', 'stone')); solid.push(shaped(new THREE.CylinderGeometry(.66, .66, .07, 28).translate(x, .52, z), full ? '#7d3f45' : '#a29a8c', 'cloth')); }
      if (s.kind !== 'fossil') add(.44, .13, .03, 0, s.kind === 'fish' ? .2 : .5, s.kind === 'fish' ? .43 : .345, full ? '#e9bd5a' : '#9b9484', 'metal');
    }
    // sea blue under the fish, meadow green under the insects
    for (const [side, edge, c] of [[-1, '#2f6474', '#4a8b98'], [1, '#66824f', '#86a56a']] as const) solid.push(block({ w: 10.1, h: .02, d: 9.4, x: side * 6.55, y: .008, z: -2.5, c: edge, kind: 'cloth', r: .008 }), block({ w: 9.7, h: .022, d: 9.0, x: side * 6.55, y: .01, z: -2.5, c, kind: 'cloth', r: .008 }));
    // a long carpet from the door to the far wall, and one before the fossils
    solid.push(block({ w: 2.3, h: .03, d: HALL.d - 1.6, x: 0, y: .012, z: -.6, c: '#8c3f49', kind: 'cloth', r: .012 }), block({ w: 2.0, h: .032, d: HALL.d - 1.9, x: 0, y: .014, z: -.6, c: '#a9505a', kind: 'cloth', r: .012 }));
    for (const side of [-1, 1]) solid.push(shaped(new THREE.CylinderGeometry(.3, .36, .5, 20).translate(side * 5.4, .25, 6.3), '#c98b5e', 'wood'), shaped(new THREE.SphereGeometry(.5, 14, 10).scale(1, 1.1, 1).translate(side * 5.4, .95, 6.3), '#6f9f54', 'leafy'));
    const body = mergeGeometries(solid)!, panes = mergeGeometries(glass)!; hall.owned.push(body, panes); for (const g of [...solid, ...glass]) g.dispose();
    const mesh = new THREE.Mesh(body, palette.surface); mesh.castShadow = mesh.receiveShadow = true; const clear = new THREE.Mesh(panes, palette.glass); clear.renderOrder = 2; hall.group.add(mesh, clear); step();
    await Promise.all(hall.stands.filter(s => given.has(s.id)).map(async s => {
      const prop = await makeProp(s.id, palette), { lo, hi } = SPEC[s.id], wide = Math.max(hi[0] - lo[0], hi[2] - lo[2]), room = s.kind === 'fish' ? 1.0 : s.kind === 'bug' ? .84 : 1.0, tall = s.kind === 'fish' ? .68 : 9, k = Math.min(room / wide, tall / (hi[1] - lo[1]), 1.7);
      prop.scale.setScalar(k); prop.position.set(s.x - (lo[0] + hi[0]) / 2 * k, s.y + (s.kind === 'fish' ? .39 - (lo[1] + hi[1]) / 2 * k : -lo[1] * k), s.z - (s.kind === 'fish' ? (lo[2] + hi[2]) / 2 * k : s.kind === 'bug' ? -.02 : 0)); if (s.kind === 'bug') prop.rotation.x = .3; prop.userData.y = prop.position.y; prop.userData.x = prop.position.x; s.prop = prop; hall.group.add(prop);
    }));
    // The professor waits by the door for whatever is brought in. Without them the hall still opens.
    await Actor.folk('owl-astronomer', 1.55).then(a => { hall.keeper = a; a.x = KEEPER.x; a.z = KEEPER.z; a.heading = -.6; hall.group.add(a.group); }, () => {});
    step(); return hall;
  }
  /** Is the professor within speaking distance? */
  greets(x: number, z: number) { return Boolean(this.keeper) && Math.hypot(x - KEEPER.x, z - KEEPER.z) < 1.5; }
  /** Is somebody of this width free to stand here? */
  free(x: number, z: number, r: number) { if (this.keeper && Math.hypot(x - KEEPER.x, z - KEEPER.z) < r + .4) return false; for (const s of this.stands) { const dx = Math.max(0, Math.abs(x - s.x) - (s.kind === 'fossil' ? .5 : WIDE / 2)), dz = Math.max(0, Math.abs(z - s.z) - .42); if (dx * dx + dz * dz < r * r) return false; } return !([-1, 1].some(side => Math.hypot(x - side * 5.4, z - 6.3) < r + .4)); }
  /** The filled place somebody here is looking at. */
  near(x: number, z: number, heading: number) { let best: Stand | undefined, score = 1.5; for (const s of this.stands) { if (!s.prop) continue; const d = Math.hypot(Math.max(0, Math.abs(x - s.x) - WIDE / 2), Math.max(0, Math.abs(z - s.z) - .42)), v = d + (1 - Math.cos(Math.atan2(s.x - x, s.z - z) - heading)) * .5; if (d < 1.1 && v < score) { score = v; best = s; } } return best; }
  /** The filled place under a tap on the floor plan or the exhibit itself. */
  hit(ray: THREE.Raycaster) { const box = new THREE.Box3(), at = new THREE.Vector3(); let best: Stand | undefined, d = Infinity; for (const s of this.stands) { box.min.set(s.x - WIDE / 2, 0, s.z - .44); box.max.set(s.x + WIDE / 2, 1.35, s.z + .44); if (ray.ray.intersectBox(box, at) && at.distanceTo(ray.ray.origin) < d) { d = at.distanceTo(ray.ray.origin); best = s; } } return best; }
  update(time: number, dt: number, guest?: { x: number; z: number }) { const k = this.keeper; if (k) { if (guest && Math.hypot(guest.x - k.x, guest.z - k.z) < 4) { const turn = Math.atan2(guest.x - k.x, guest.z - k.z) - k.heading; k.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 5)); } k.update(dt, null); } for (const [i, s] of this.stands.entries()) if (s.prop && s.kind === 'fish') { const t = time * (.5 + i % 5 * .07) + i * 1.7; s.prop.position.y = s.prop.userData.y + Math.sin(t * 1.6) * .035; s.prop.position.x = s.prop.userData.x + Math.sin(t) * .05; s.prop.rotation.y = Math.sin(t * .8) * .22; } }
  dispose() { this.keeper?.dispose(); this.group.removeFromParent(); for (const g of this.owned) g.dispose(); }
}
