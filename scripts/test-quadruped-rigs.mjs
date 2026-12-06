import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import * as T from '../pet-app/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../pet-app/node_modules/three/examples/jsm/loaders/GLTFLoader.js';

const assets = path.resolve(process.argv[2] ?? 'pet-app/src/coast/assets');
const manifestFile = process.argv[3] ?? 'pet-app/park-3d-qa/quadruped-rig-manifest.json';
const manifest = JSON.parse(await fs.readFile(manifestFile, 'utf8'));
const pets = ['blue-puppy', 'goat', 'golden-pup', 'kitten', 'pig', 'rabbit', 'star-cat', 'sunny-golden', 'turtle'];
const clips = ['CoastWalk', 'Idle', 'JumpAir', 'JumpLand', 'JumpStart', 'Run', 'Walk'];
const parents = {
  Body: null, Head: 'Body', 'Ear.L': 'Head', 'Ear.R': 'Head', Tail: 'Body',
  HatSocket: 'Head', FaceSocket: 'Head', NeckSocket: 'Body', BackSocket: 'Body', ChestSocket: 'Body',
};
const legs = ['Fore.L', 'Fore.R', 'Hind.L', 'Hind.R'];
for (const leg of legs) {
  const paw = leg.replace('.', 'Paw.');
  parents[leg] = 'Body';
  parents[paw] = leg;
  parents[leg.replace('.', 'Pad.')] = paw;
}
const runtimeName = name => name?.replace('.', '');

test('quadruped manifest covers the nine four-legged pets', () => {
  assert.equal(manifest.version, 2);
  assert.deepEqual(Object.keys(manifest.pets).sort(), pets);
  assert.equal(manifest.pets.turtle.hasShell, true);
});

for (const id of pets) {
  test(`${id} uses the shared rig and holds its paws under load`, async () => {
    const source = await fs.readFile(path.join(assets, `${id}.glb`));
    const loader = new GLTFLoader();
    loader.register(parser => {
      parser.loadTexture = async () => null;
      return { name: 'QuadrupedAuditTextures' };
    });
    const model = await loader.parseAsync(source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength), '');
    const fit = model.parser.json.extras.quadrupedRig;
    assert.deepEqual(fit, manifest.pets[id]);
    assert.equal(fit.runStyle, 'paired-bound');
    let mesh;
    model.scene.traverse(node => { if (node.isSkinnedMesh) mesh = node; });
    assert.ok(mesh);
    model.scene.updateMatrixWorld(true);
    const bones = mesh.skeleton.bones;
    const byName = name => bones.find(bone => bone.name === runtimeName(name));
    const pos = new T.Vector3(), second = new T.Vector3(), rotation = new T.Quaternion();
    assert.equal(bones.length, Object.keys(parents).length);
    assert.deepEqual(model.animations.map(clip => clip.name).sort(), clips);
    for (const [name, parent] of Object.entries(parents)) {
      const bone = byName(name);
      assert.ok(bone, name);
      if (parent) assert.equal(bone.parent, byName(parent));
      if (name in fit.socketsThree) {
        assert.ok(bone.getWorldPosition(pos).distanceTo(second.fromArray(fit.socketsThree[name])) < .0003);
        assert.ok(bone.getWorldQuaternion(rotation).angleTo(new T.Quaternion()) < .001, name);
      }
    }
    const alongY = new T.Vector3();
    for (const leg of legs) {
      const upper = byName(leg), lower = byName(leg.replace('.', 'Paw.')), pad = byName(leg.replace('.', 'Pad.'));
      for (const [first, next] of [[upper, lower], [lower, pad]]) {
        const along = next.getWorldPosition(second).sub(first.getWorldPosition(pos)).normalize();
        alongY.set(0, 1, 0).applyQuaternion(first.getWorldQuaternion(rotation));
        assert.ok(along.dot(alongY) > .999, `${first.name} has an inconsistent local axis`);
      }
    }

    const jointIndex = mesh.geometry.getAttribute('skinIndex');
    const weight = mesh.geometry.getAttribute('skinWeight');
    const vertices = mesh.geometry.getAttribute('position');
    const socketIndices = new Set(Object.keys(fit.socketsThree).map(name => bones.indexOf(byName(name))));
    const pads = new Map(legs.map(leg => {
      const bone = byName(leg.replace('.', 'Pad.'));
      return [bones.indexOf(bone), { ...fit.coastSupport[leg], front: leg.startsWith('Fore'), vertices: [], trace: [] }];
    }));
    const influenceCounts = new Int32Array(bones.length);
    const limbLengths = legs.map(leg => {
      const hip = byName(leg), wrist = byName(leg.replace('.', 'Paw.'));
      return { hip, wrist, length: hip.getWorldPosition(pos).distanceTo(wrist.getWorldPosition(second)) };
    });
    for (let index = 0; index < vertices.count; index++) {
      let total = 0;
      for (let component = 0; component < 4; component++) {
        const j = jointIndex.getComponent(index, component), w = weight.getComponent(index, component);
        total += w;
        if (w <= 0) continue;
        influenceCounts[j]++;
        assert.ok(!socketIndices.has(j), 'A socket must never move the mesh');
        if (w > .5 && vertices.getY(index) < .045) pads.get(j)?.vertices.push(index);
      }
      assert.ok(Math.abs(total - 1) < .001);
    }
    const optional = id === 'turtle' ? ['EarL', 'EarR', 'Tail'] : [];
    for (const [i, bone] of bones.entries()) {
      if (!socketIndices.has(i) && !optional.includes(bone.name)) assert.ok(influenceCounts[i] > 0, bone.name);
    }
    for (const pad of pads.values()) assert.ok(pad.vertices.length >= 4, 'Every pad must control its sole');

    const mixer = new T.AnimationMixer(model.scene);
    for (const clip of model.animations) {
      const stride = model.parser.json.animations.find(def => def.name === clip.name).extras?.contactStrideLength;
      const action = mixer.clipAction(clip).reset().play();
      for (let step = 0; step < 60; step++) {
        const phase = step / 60;
        mixer.setTime(clip.duration * phase);
        model.scene.updateMatrixWorld(true);
        for (const { hip, wrist, length } of limbLengths) {
          const distance = hip.getWorldPosition(pos).distanceTo(wrist.getWorldPosition(second));
          assert.ok(Math.abs(distance - length) < .001, `${clip.name} changed ${wrist.name} length`);
        }
        if (clip.name === 'CoastWalk') {
          for (const pad of pads.values()) {
            const local = (phase - pad.touchdown + 1) % 1;
            if (local < .035 || local > pad.stance - .035) continue;
            let x = 0, z = 0, y = Infinity;
            for (const index of pad.vertices) {
              mesh.getVertexPosition(index, pos);
              x += pos.x;
              z += pos.z;
              y = Math.min(y, pos.y);
            }
            assert.ok(y > -.006 && y < .026, `Unsupported sole at ${phase}: ${y}`);
            pad.trace.push([x / pad.vertices.length, z / pad.vertices.length + stride * local]);
          }
        }
        if (clip.name === 'Run' && (step === 6 || step === 19 || step === 37)) {
          for (const pad of pads.values()) {
            let lowest = Infinity;
            for (const index of pad.vertices) lowest = Math.min(lowest, mesh.getVertexPosition(index, pos).y);
            const supporting = step === 6 && !pad.front || step === 37 && pad.front;
            if (supporting) assert.ok(lowest < .026, 'The paw pair should make contact together');
            if (step === 19) assert.ok(lowest > .06, 'All four paws should lift during the bound');
          }
        }
        for (let index = 0; index < vertices.count; index += 7) {
          assert.ok(mesh.getVertexPosition(index, pos).y > -.012, `${clip.name} penetrates the floor`);
        }
      }
      action.stop();
    }
    for (const pad of pads.values()) {
      assert.ok(pad.trace.length >= 20);
      for (let axis = 0; axis < 2; axis++) {
        const values = pad.trace.map(coordinate => coordinate[axis]);
        assert.ok(Math.max(...values) - Math.min(...values) < .006, 'A loaded paw should stay planted');
      }
    }
  });
}
