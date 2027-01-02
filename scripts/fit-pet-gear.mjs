// Finds the place of each newer accessory on every pet that may dress, from the pet's own surface, and writes it into
// pet-app/src/coast/gear-fit.json. The older pieces (01-12) keep the places they were given by hand.
// node scripts/fit-pet-gear.mjs — run after adding a piece to PIECES or changing a pet's model.
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '../pet-app'), T = await import(pathToFileURL(createRequire(path.join(root, 'package.json')).resolve('three')));
const file = path.join(root, 'src/coast/gear-fit.json'), fits = JSON.parse(await readFile(file, 'utf8'));

/** `wide` is a share of the head for what is worn on it, and a length in the pet's own measure for the rest. */
const PIECES = {
  13: { place: 'brow', wide: .76, least: .28, lean: -.60 },
  14: { place: 'head', wide: .60, least: .22, sink: .13, back: .20 },
  15: { place: 'pendant', wide: .125, band: [0xb3262e, 0xe3af63] },
  16: { place: 'pendant', wide: .115, band: [0x27407f, 0xd5dbe4] },
  17: { place: 'chest', wide: .235, aside: .145 },
  18: { place: 'back', wide: .42 },
  19: { place: 'orbit', wide: .215 },
  20: { place: 'orbit', wide: .25 },
};

const KIND = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
async function open(name) {
  const bytes = await readFile(path.join(root, 'src/coast', name)), size = bytes.readUInt32LE(12), doc = JSON.parse(bytes.toString('utf8', 20, 20 + size)), body = bytes.subarray(28 + size);
  const read = i => {
    const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], Kind = KIND[a.componentType], wide = WIDE[a.type], each = wide * Kind.BYTES_PER_ELEMENT, out = new Kind(a.count * wide), step = v.byteStride ?? each, from = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    for (let n = 0; n < a.count; n++) new Uint8Array(out.buffer, n * each, each).set(body.subarray(from + n * step, from + n * step + each));
    return a.normalized && Kind !== Float32Array ? Float32Array.from(out, x => x / (Kind === Uint8Array ? 255 : 65535)) : out;
  };
  return { doc, read };
}
const shape = async id => { const { doc } = await open('wearables/' + id + '.glb'), a = doc.accessors[doc.meshes[0].primitives[0].attributes.POSITION]; return a.max.map((x, k) => x - a.min[k]); };

/** The pet as it stands before it first moves: its triangles, and the bone each corner mostly follows. */
async function pet(name) {
  const { doc, read } = await open('assets/' + name + '.glb'), nodes = doc.nodes.map(n => { const o = new T.Object3D(); if (n.matrix) { new T.Matrix4().fromArray(n.matrix).decompose(o.position, o.quaternion, o.scale); } else { if (n.translation) o.position.fromArray(n.translation); if (n.rotation) o.quaternion.fromArray(n.rotation); if (n.scale) o.scale.fromArray(n.scale); } return o; });
  doc.nodes.forEach((n, i) => n.children?.forEach(c => nodes[i].add(nodes[c]))); const scene = new T.Group(); for (const i of doc.scenes[doc.scene ?? 0].nodes) scene.add(nodes[i]); scene.updateMatrixWorld(true);
  const node = doc.nodes.findIndex(n => n.mesh !== undefined && n.skin !== undefined), skin = doc.skins[doc.nodes[node].skin], part = doc.meshes[doc.nodes[node].mesh].primitives[0], inverse = read(skin.inverseBindMatrices);
  const bones = skin.joints.map((j, i) => new T.Matrix4().fromArray(inverse, i * 16).premultiply(nodes[j].matrixWorld)), at = read(part.attributes.POSITION), joint = read(part.attributes.JOINTS_0), weight = read(part.attributes.WEIGHTS_0), index = read(part.indices);
  const points = [], of = [], v = new T.Vector3();
  for (let i = 0; i < at.length / 3; i++) {
    const p = new T.Vector3(); let most = 0, bone = 0;
    for (let k = 0; k < 4; k++) { const w = weight[i * 4 + k]; if (!w) continue; p.addScaledVector(v.fromArray(at, i * 3).applyMatrix4(bones[joint[i * 4 + k]]), w); if (w > most) { most = w; bone = joint[i * 4 + k]; } }
    points.push(p); of.push(doc.nodes[skin.joints[bone]].name);
  }
  const faces = []; for (let f = 0; f < index.length; f += 3) faces.push([index[f], index[f + 1], index[f + 2]]);
  return { points, of, faces };
}
const hitA = new T.Vector3();
/** Where a line first meets the pet, counting only the parts it may meet. */
function meet({ points, of, faces }, from, way, parts) {
  const ray = new T.Ray(from, way); let near = Infinity, found;
  for (const [a, b, c] of faces) { if (!parts.test(of[a])) continue; const hit = ray.intersectTriangle(points[a], points[b], points[c], false, hitA); if (hit) { const far = hit.distanceTo(from); if (far < near) { near = far; found = hit.clone(); } } }
  return found;
}
/** Where something rests on uneven ground: part of it sinks in, so that none of it hovers. */
const seated = list => (list.reduce((a, b) => a + b) / list.length + Math.min(...list)) / 2;
const middle = list => { const s = [...list].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : NaN; }, clamp = T.MathUtils.clamp;
const DOWN = new T.Vector3(0, -1, 0), INWARD = new T.Vector3(0, 0, -1), round = x => Math.round(x * 1e4) / 1e4;

/** How far to each side a collar may go: hanging ears and a shell are no part of a neck. */
const NECK = { 'blue-puppy': .25, 'golden-pup': .25, turtle: .20 };
/** Where a collar passes behind the neck, up and back from the middle of the one made by hand, if the neck is longer than that. */
const NAPE = { 'sunny-golden': [.47, -.42] };

/** A collar's line: where a leaning plane through the neck cuts the pet, drawn tight like a string. */
function collar(body, front, rear, limit = 9) {
  const mid = front.clone().add(rear).multiplyScalar(.5), along = front.clone().sub(rear).normalize(), side = new T.Vector3(1, 0, 0), normal = side.clone().cross(along).normalize().multiplyScalar(-1), flat = [];
  const plane = new T.Plane().setFromNormalAndCoplanarPoint(normal, mid), { points, of, faces } = body, reach = front.distanceTo(rear) * .5;
  for (const face of faces) {
    if (!face.every(i => /^(Body|Head|.*Socket)$/.test(of[i]))) continue;
    for (let k = 0; k < 3; k++) {
      const a = points[face[k]], b = points[face[(k + 1) % 3]], da = plane.distanceToPoint(a), db = plane.distanceToPoint(b); if (da * db >= 0) continue;
      const p = a.clone().lerp(b, da / (da - db)).sub(mid), x = p.dot(side), y = p.dot(along); if (Math.abs(y) > reach * 1.25 || Math.abs(x) > limit) continue; flat.push([x, y]);
    }
  }
  flat.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = list => { const h = []; for (const p of list) { while (h.length > 1 && turn(h.at(-2), h.at(-1), p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  const hull = [...half(flat), ...half([...flat].reverse())], lengths = hull.map((p, i) => Math.hypot(hull[(i + 1) % hull.length][0] - p[0], hull[(i + 1) % hull.length][1] - p[1])), whole = lengths.reduce((a, b) => a + b);
  let ring = Array.from({ length: 32 }, (_, n) => { let far = whole * n / 32, i = 0; while (far > lengths[i]) far -= lengths[i++]; const a = hull[i], b = hull[(i + 1) % hull.length], t = far / lengths[i]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; });
  for (let n = 0; n < 2; n++) ring = ring.map((p, i) => [0, 1].map(k => (ring[(i + 31) % 32][k] + 2 * p[k] + ring[(i + 1) % 32][k]) / 4));
  return ring.map(([x, y]) => { const far = Math.hypot(x, y), s = (far + .008) / far; return mid.clone().addScaledVector(side, x * s).addScaledVector(along, y * s); });
}

for (const [name, known] of Object.entries(fits)) {
  const body = await pet(name), cap = known['01'], tie = known['06'], log = [];
  const spot = fit => new T.Vector3(fit.center[0], fit.center[2], -fit.center[1]), give = (id, at, size, more) => { known[id] = { center: [at.x, -at.z, at.y].map(round), size: [size[0], size[2], size[1]].map(round), ...more }; };
  const ring = collar(body, spot(tie).add(new T.Vector3(0, tie.size[2] * .195, 0)), spot(tie).add(new T.Vector3(0, ...(NAPE[name] ?? [tie.size[2] * .88, -tie.size[1] * 3.45]))), NECK[name]);
  for (const [id, piece] of Object.entries(PIECES)) {
    const [w, h, d] = await shape(id), own = k => [w * k / w, h * k / w, d * k / w];
    if (piece.place === 'head') {
      // Where the top of the head is most level, no further forward than a cap sits.
      const size = own(Math.max(piece.least, piece.wide * cap.size[0])), hat = spot(cap), r = size[2] * .36, top = (z, u = 0) => meet(body, new T.Vector3(hat.x + u, 9, z), DOWN, /^(Head|HatSocket|Body)$/)?.y ?? NaN;
      let z = hat.z, best = Infinity; for (let at = hat.z - piece.back; at <= hat.z; at += .01) { const tilt = Math.abs(top(at + r) - top(at - r)) + (hat.z - at) * .2; if (tilt < best) { best = tilt; z = at; } }
      const under = [top(z), top(z + r), top(z - r), top(z, r), top(z, -r)].filter(Number.isFinite), lean = clamp(Math.atan2(top(z - r) - top(z + r), 2 * r) || 0, -.25, .25); log.push('crown ' + (z - hat.z).toFixed(2) + ' uneven by ' + (Math.max(...under) - Math.min(...under)).toFixed(2));
      give(id, new T.Vector3(hat.x, seated(under) + size[1] * (.5 - piece.sink), z), size, { bone: 'HatSocket', pitch: round(lean) });
    } else if (piece.place === 'brow') {
      // Above the eyes, where the head turns from front to top: its clip lies in the fur.
      const size = own(Math.max(piece.least, piece.wide * cap.size[0])), hat = spot(cap), core = new T.Vector3(hat.x, hat.y - cap.size[0] * .42, hat.z - cap.size[1] * .10), way = new T.Vector3(0, Math.sin(1.0), Math.cos(1.0)), p = meet(body, core.clone().addScaledVector(way, 3), way.clone().negate(), /^(Head|HatSocket|Body)$/);
      give(id, p.addScaledVector(way, size[2] * .22), size, { bone: 'HatSocket', pitch: piece.lean });
    } else if (piece.place === 'pendant') {
      const size = own(piece.wide), hook = ring.reduce((a, b) => b.z > a.z ? b : a), low = hook.y - size[1], probe = (x, y) => meet(body, new T.Vector3(x, y, 9), INWARD, /^(Body|Fore|ForePaw|NeckSocket|ChestSocket)/)?.z;
      const x = spot(tie).x, foot = middle([-.25, 0, .25].map(u => probe(x + u * size[0], low + size[1] * .35)).filter(Number.isFinite)), slope = Number.isFinite(foot) ? clamp(Math.atan2(foot - hook.z, size[1] * .65), 0, .5) : 0, lean = -slope;
      // It hangs from the band and leans on the coat, a little way into the fur.
      const hang = new T.Vector3(0, -size[1] * .5 + .016, 0).applyAxisAngle(new T.Vector3(1, 0, 0), lean), touch = Number.isFinite(foot) ? foot + size[2] * .26 - hook.z - hang.z * .7 : 0;
      hang.z += Math.max(.012, Math.min(touch, size[2] * .5));
      give(id, new T.Vector3(x, hook.y, hook.z).add(hang), size, { bone: 'NeckSocket', pitch: round(lean), band: piece.band, cord: ring.map(p => p.toArray().map(x => Math.round(x * 1e3) / 1e3)) });
    } else if (piece.place === 'chest') {
      // Pinned to one side, as a brooch is, so that a pendant can hang beside it.
      const size = own(piece.wide), chest = spot(known['07']), parts = /^(Body|Fore|ForePaw|NeckSocket|ChestSocket)/, x = chest.x + piece.aside, y = chest.y - known['07'].size[2] * .12;
      const probe = (u, v) => meet(body, new T.Vector3(x + u * size[0], y + v * size[1], 9), INWARD, parts)?.z, all = [-.24, -.12, 0, .12, .24].flatMap(u => [-.25, 0, .25].map(v => [u * size[0], v * size[1], probe(u, v)])).filter(p => Number.isFinite(p[2])), near = probe(0, 0) ?? middle(all.map(p => p[2])), seen = all.filter(p => Math.abs(p[2] - near) < .05);
      // The plane that best follows the coat there.
      const mean = [0, 1, 2].map(k => seen.reduce((sum, p) => sum + p[k], 0) / seen.length), pair = (i, j) => seen.reduce((sum, p) => sum + (p[i] - mean[i]) * (p[j] - mean[j]), 0);
      const xx = pair(0, 0), yy = pair(1, 1), xy = pair(0, 1), whole = xx * yy - xy * xy || 1, sx = (pair(0, 2) * yy - pair(1, 2) * xy) / whole, sy = (pair(1, 2) * xx - pair(0, 2) * xy) / whole, z0 = mean[2] - sx * mean[0] - sy * mean[1];
      const pitch = clamp(Math.atan(sy), -.4, .4), yaw = clamp(Math.atan(-sx), -.15, .6), out = new T.Vector3(0, 0, 1).applyEuler(new T.Euler(pitch, yaw, 0, 'YXZ')), proud = Math.max(...seen.map(p => p[2] - z0 - sx * p[0] - sy * p[1])); log.push('brooch off by ' + proud.toFixed(3));
      give(id, new T.Vector3(x, y, z0).addScaledVector(out, proud * .6 + size[2] * .28), size, { bone: 'ChestSocket', pitch: round(pitch), yaw: round(yaw) });
    } else if (piece.place === 'back') {
      const seat = spot(known['10']), parts = /^(Body|BackSocket)$/, top = (z, u = 0) => meet(body, new T.Vector3(seat.x + u, 9, z), DOWN, parts)?.y ?? NaN, level = list => { const real = list.filter(Number.isFinite), low = Math.min(...real); return real.filter(y => y < low + .1); };
      // The room between the head and the tail, and within it the flattest place.
      let front = 9, behind = Math.min(...body.points.filter((_, i) => body.of[i] === 'Body').map(p => p.z)); const ground = top(seat.z);
      body.points.forEach((p, i) => { if (p.y < ground + .03 || p.y > ground + .36 || Math.abs(p.x - seat.x) > .15) return; if (/^(Head|Ear|HatSocket|FaceSocket)/.test(body.of[i])) front = Math.min(front, p.z); if (/^Tail/.test(body.of[i])) behind = Math.max(behind, p.z); });
      front = Math.min(front, seat.z + .45); const size = own(clamp((front - behind) * 1.04, .34, piece.wide)), r = size[2] * .33; let z = (front + behind) / 2, best = Infinity;
      for (let at = behind + size[2] * .46; at <= front - size[2] * .46; at += .01) { const tilt = Math.abs(top(at + r) - top(at - r)) + Math.abs(at - seat.z) * .25; if (tilt < best) { best = tilt; z = at; } }
      const ahead = top(z + r), after = top(z - r), lean = Number.isFinite(ahead + after) ? clamp(Math.atan2(after - ahead, 2 * r), -.22, .22) : 0, under = level([ahead, after, top(z), top(z, r), top(z, -r)]), floor = seated(under); log.push('room ' + (front - behind).toFixed(2), 'uneven by ' + (Math.max(...under) - Math.min(...under)).toFixed(2));
      give(id, new T.Vector3(seat.x, floor + size[1] * .475, z), size, { bone: 'BackSocket', pitch: round(lean), saddle: round(size[1] * .49) });
    } else {
      const size = own(piece.wide), star = known['12'], half = s => Math.hypot(...s) / 2;
      give(id, spot(star), size, { radius: round(star.radius - half(star.size) + half(size)) });
    }
  }
  console.log(name, log.join(), Object.keys(PIECES).map(id => id + ':' + known[id].center.map(x => x.toFixed(2)) + '/' + known[id].size.map(x => x.toFixed(2)) + (known[id].pitch ? '@' + known[id].pitch.toFixed(2) : '')).join('  '));
}
await writeFile(file, JSON.stringify(fits, null, 2).replace(/"(cord|band)": \[[^}]*?\n {6}\]/g, part => part.replace(/\s+/g, '')));
