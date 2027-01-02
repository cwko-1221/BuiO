// Contact sheets of the models, for checking the art: /pet/life-lab.html (development only).
import * as THREE from 'three';
import { Palette, loadSurfaces, shared } from './materials';
import { makeProp, SPEC } from './models';
import { lighting } from './light';
import { Actor } from './actor';
const q = new URLSearchParams(location.search), ids = Object.keys(SPEC).filter(id => !q.get('only') || q.get('only')!.split(',').some(w => id.includes(w)));
ids.sort((a, b) => a.replace(/\d+$/, '').localeCompare(b.replace(/\d+$/, '')) || parseInt(a.match(/\d+$/)?.[0] ?? '0') - parseInt(b.match(/\d+$/)?.[0] ?? '0'));
const cols = Number(q.get('cols') ?? 10), cell = Number(q.get('cell') ?? 190), rows = Math.ceil(ids.length / cols), yaw = Number(q.get('yaw') ?? 28), lite = q.has('lite');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(cols * cell, rows * cell); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; document.body.append(renderer.domElement); document.body.style.margin = '0';
await loadSurfaces(); const palette = new Palette(lite), scene = new THREE.Scene(); scene.background = new THREE.Color('#d9cdb8');
const light = lighting(renderer, scene, { lite }); light.set(Number(q.get('hour') ?? 14)); light.aim(new THREE.Vector3(), 4);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#d9cdb8' })); floor.receiveShadow = true; scene.add(floor);
const camera = new THREE.PerspectiveCamera(24, 1, .1, 60); renderer.autoClear = false; renderer.setScissorTest(true); shared.time.value = 1;
for (const [i, id] of ids.entries()) {
  const prop = await makeProp(id, palette); prop.setLit(!q.has('off')); scene.add(prop); const s = SPEC[id], wall = s.layer === 'wall';
  const size = Math.max(s.hi[0] - s.lo[0], (s.hi[1] - s.lo[1]) * 1.05, s.hi[2] - s.lo[2], .5), mid = new THREE.Vector3((s.lo[0] + s.hi[0]) / 2, (s.lo[1] + s.hi[1]) / 2, (s.lo[2] + s.hi[2]) / 2);
  floor.visible = !wall; prop.rotation.y = 0;
  const a = yaw * Math.PI / 180, pitch = wall ? .12 : .5, d = size * 3.15; camera.position.set(mid.x + Math.sin(a) * Math.cos(pitch) * d, mid.y + Math.sin(pitch) * d, mid.z + Math.cos(a) * Math.cos(pitch) * d); camera.lookAt(mid);
  const x = (i % cols) * cell, y = (rows - 1 - Math.floor(i / cols)) * cell; renderer.setViewport(x, y, cell - 2, cell - 2); renderer.setScissor(x, y, cell - 2, cell - 2);
  renderer.render(scene, camera); scene.remove(prop);
}
(window as any).__done = ids.length;
/** Catalogue pictures: one transparent square per model, for scripts/life-art/icons.mjs. */
(window as any).__icon = async (id: string, size: number) => {
  const prop = await makeProp(id, palette); prop.setLit(true); const s = SPEC[id], wall = s.layer === 'wall', rug = s.layer === 'rug', critter = s.cat === 'fish' || s.cat === 'bug';
  scene.background = null; floor.visible = false; renderer.setClearColor(0, 0); scene.add(prop); if (s.clock) { prop.parts.hour?.rotateZ(1); prop.parts.minute?.rotateZ(-1.1); }
  const box = new THREE.Box3().setFromObject(prop, true), mid = box.getCenter(new THREE.Vector3()), a = (s.cat === 'fish' ? -8 : wall ? 14 : 27) * Math.PI / 180, pitch = wall ? .08 : rug ? 1.0 : s.cat === 'bug' ? .95 : s.cat === 'fish' ? .16 : .42;
  const eye = new THREE.Vector3(Math.sin(a) * Math.cos(pitch), Math.sin(pitch), Math.cos(a) * Math.cos(pitch)), cam = new THREE.PerspectiveCamera(18, 1, .1, 200); cam.position.copy(mid).addScaledVector(eye, 40); cam.lookAt(mid); cam.updateMatrixWorld();
  // fit exactly: measure the drawn corners rather than guess from the box
  let reach = 0; const v = new THREE.Vector3(), inv = cam.matrixWorldInverse; let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  prop.updateMatrixWorld(true); prop.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += 2) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv); const k = 40 / -v.z; x0 = Math.min(x0, v.x * k); x1 = Math.max(x1, v.x * k); y0 = Math.min(y0, v.y * k); y1 = Math.max(y1, v.y * k); } });
  reach = Math.max(x1 - x0, y1 - y0) / 2 * 1.07; const flat = new THREE.OrthographicCamera(-reach, reach, reach, -reach, .1, 90); flat.position.copy(cam.position).add(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, 0).applyQuaternion(cam.quaternion)); flat.quaternion.copy(cam.quaternion);
  void critter; renderer.setScissorTest(false); renderer.setSize(size, size); renderer.setViewport(0, 0, size, size); renderer.autoClear = true; light.aim(mid, Math.max(3, reach * 2)); renderer.render(scene, flat); scene.remove(prop); return renderer.domElement.toDataURL('image/png');
};
/** A resident's face, for lists and letters: head and shoulders, turned a little, on nothing. */
(window as any).__face = async (id: string, size: number) => {
  const actor = await Actor.folk(id, 2); actor.heading = .38; for (let i = 0; i < 40; i++) actor.update(.05, null, 0); scene.background = null; floor.visible = false; renderer.setClearColor(0, 0); scene.add(actor.group); actor.group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(actor.group, true), reach = .67, at = new THREE.Vector3(0, box.max.y - reach + .05, 0), flat = new THREE.OrthographicCamera(-reach, reach, reach, -reach, .1, 90); flat.position.set(at.x, at.y + .3, at.z + 12); flat.lookAt(at); renderer.setScissorTest(false); renderer.setSize(size, size); renderer.setViewport(0, 0, size, size); renderer.autoClear = true; light.aim(at, 3); renderer.render(scene, flat); scene.remove(actor.group); return renderer.domElement.toDataURL('image/png');
};
