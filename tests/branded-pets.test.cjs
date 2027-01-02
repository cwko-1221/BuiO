'use strict';

// The switch that takes pets owned by others out of the released version, and the
// tool that gives the pupils who had one an original pet instead.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');
const { BRANDED_PET_IDS, isBrandedArt } = require('../pet-app/lib/branded-pets.cjs');
const { json, plan, postgres } = require('../scripts/replace-branded-pets.cjs');
const { catalog } = require('../pet-app/lib/catalog');

const root = path.join(__dirname, '..');
const lists = value => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `
  import { FIGHTERS } from './pet-app/lib/brawl/catalog.mjs';
  import { createRequire } from 'node:module';
  const { catalog } = createRequire(process.cwd() + '/x.js')('./pet-app/lib/catalog.js');
  console.log(JSON.stringify({ pets: catalog.pets.map(p => p.id), fighters: FIGHTERS.map(f => f.id), whole: JSON.stringify(catalog) }));`],
{ cwd: root, encoding: 'utf8', maxBuffer: 1e8, env: { ...process.env, ORIGINAL_PETS_ONLY: value } }));

test('the switch removes exactly the 20 branded/excluded pets, everywhere at once', () => {
  assert.equal(BRANDED_PET_IDS.size, 20);
  for (const id of ['circus-clown', 'wooden-humanoid', 'executive-suit']) assert.ok(BRANDED_PET_IDS.has(id), id);
  const all = lists(''), originals = lists('1');
  assert.equal(all.pets.length, 42);
  assert.equal(all.fighters.length, 29);
  assert.deepEqual(originals.pets, all.pets.filter(id => !BRANDED_PET_IDS.has(id)));
  assert.deepEqual(originals.fighters, all.fighters.filter(id => !BRANDED_PET_IDS.has(id)));
  for (const id of BRANDED_PET_IDS) assert.ok(!originals.whole.includes(id), id);
});

test('pictures are recognised by name without catching original pets', () => {
  assert.ok(isBrandedArt('pikachu-1-0123456789.webp') && isBrandedArt('goku-kamehameha-poses-012345678901.webp'));
  for (const pet of catalog.pets) assert.equal(isBrandedArt(`${pet.id}-1-0123456789.webp`), BRANDED_PET_IDS.has(pet.id), pet.id);
});

const pet = (studentId, speciesId, xp = 0) => ({ petId: randomUUID(), studentId, speciesId, xp });

test('each pupil gets an original pet they do not own, and the rest stay hidden', () => {
  const originals = catalog.pets.filter(p => !BRANDED_PET_IDS.has(p.id));
  const rows = [pet('A', 'pikachu', 5), pet('A', 'doraemon', 90), pet('A', originals.find(p => p.rarity === 'epic').id), pet('B', 'pudding-pig'),
    ...originals.slice(1).map(p => pet('C', p.id)), pet('C', 'pikachu', 1), pet('C', 'hello-kitty', 9)];
  const { changes, left } = plan(rows);
  assert.equal(changes.length, 3);
  assert.equal(changes[0].from, 'doraemon', 'the most trained pet chooses first');
  assert.deepEqual(changes.filter(c => c.studentId === 'C').map(c => [c.from, c.to]), [['hello-kitty', originals[0].id]]);
  assert.deepEqual(left.map(p => p.speciesId), ['pikachu']);
  const after = new Map(rows.map(p => [p.petId, p.speciesId]));
  for (const c of changes) after.set(c.petId, c.to);
  const seen = rows.map(p => p.studentId + after.get(p.petId));
  assert.equal(new Set(seen).size, seen.length, 'no pupil has the same pet twice');
});

test('PostgreSQL: counting changes nothing, applying keeps experience, undoing restores', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`CREATE TABLE PetInstances (PetID UUID PRIMARY KEY, StudentID VARCHAR(20) NOT NULL, SpeciesID VARCHAR(80) NOT NULL, XP INTEGER NOT NULL, UNIQUE(StudentID,SpeciesID))`);
  for (const p of [pet('A', 'pikachu', 5), pet('A', 'doraemon', 90), pet('A', 'cloud-ear-dog', 3), pet('B', 'pikachu', 7)]) {
    await db.query('INSERT INTO PetInstances VALUES ($1,$2,$3,$4)', [p.petId, p.studentId, p.speciesId, p.xp]);
  }
  const transaction = fn => db.transaction(fn);
  const read = async () => (await db.query('SELECT * FROM PetInstances ORDER BY PetID')).rows;
  const before = await read();
  assert.deepEqual(await postgres(transaction, 'undo'), { undone: 0 });
  assert.equal((await postgres(transaction, 'count')).changes.length, 3);
  assert.deepEqual(await read(), before);
  assert.equal((await postgres(transaction, 'apply')).changes.length, 3);
  const after = await read();
  assert.ok(after.every(row => !BRANDED_PET_IDS.has(row.speciesid)));
  assert.deepEqual(after.map(row => [row.petid, row.xp]), before.map(row => [row.petid, row.xp]));
  assert.equal((await postgres(transaction, 'apply')).changes.length, 0, 'a second run finds nothing');
  assert.deepEqual(await postgres(transaction, 'undo'), { undone: 3 });
  assert.deepEqual(await read(), before);
});

test('the local JSON store follows the same rules', () => {
  const data = { petInstances: [pet('A', 'pikachu', 5), pet('A', 'cloud-ear-dog')] }, store = { load: () => data, save() {} };
  const before = structuredClone(data.petInstances);
  json(store, 'count');
  assert.deepEqual(data.petInstances, before);
  json(store, 'apply');
  assert.ok(!BRANDED_PET_IDS.has(data.petInstances[0].speciesId));
  assert.deepEqual(json(store, 'undo'), { undone: 1 });
  assert.deepEqual(data.petInstances, before);
});
