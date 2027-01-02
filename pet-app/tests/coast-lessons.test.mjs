import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import coast from '../repositories/coast-quest.repo.js';

test('Moonbay resident models, lessons and rewards agree', async t => {
  const server = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    configFile: false, server: { middlewareMode: true, hmr: false },
    optimizeDeps: { noDiscovery: true }
  });
  t.after(() => server.close());
  const load = file => server.ssrLoadModule('/src/coast3d/' + file + '.ts');
  const { LESSON_IDS, LESSONS, lessonRounds, lessonStories } = await load('deeds/lessons');
  const { lessonProp } = await load('deeds/lesson-props');
  const { TRIAL_MODELS, residentRealm } = await load('trial-placements');
  assert.equal(new Set(LESSON_IDS.map(id => LESSONS[id].npc)).size, 10);
  for (const id of LESSON_IDS) {
    const { npc, place, spots } = LESSONS[id], model = TRIAL_MODELS[npc];
    assert.ok(coast.DEEDS.has(id), id);
    assert.ok(model.wander.radius > 1.15 && lessonStories[npc].chapters.length);
    assert.equal(residentRealm(model.area), place);
    assert.equal(new Set(spots.map(String)).size, 3);
    const glb = readFileSync(new URL('../src/coast3d/trial-assets/' + npc + '.glb', import.meta.url));
    const gltf = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
    assert.equal(gltf.skins.length, 1);
    assert.deepEqual(gltf.animations.map(a => a.name).sort(), ['Idle', 'Walk']);
    for (const level of ['low','mid','high']) {
      const { options, questions } = lessonRounds(id, level);
      assert.equal(questions.length, 3);
      assert.deepEqual(questions.map(q => q.answer).sort(), options.map(o => o.key).sort());
      for (const lang of ['zh','en']) {
        assert.equal(new Set(options.map(o => o.label[lang])).size, 3);
        assert.equal(new Set(questions.map(q => q.question[lang])).size, 3);
        for (const q of questions) assert.ok(q.hint[lang] && !q.question[lang].includes('undefined'));
      }
      for (const { key, label } of options) {
        const mesh = lessonProp(id,key,label.en).children[0];
        const vertices = mesh.geometry.attributes.position;
        assert.ok(vertices.count && vertices.array.every(Number.isFinite));
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    }
  }
});
