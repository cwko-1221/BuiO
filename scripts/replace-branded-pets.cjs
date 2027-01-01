'use strict';

// Gives every pupil an original pet in place of each branded one, keeping its
// experience, stage, outfit and place as the active pet. Run it before turning on
// ORIGINAL_PETS_ONLY, so no pupil finds a pet missing.
//
//   node scripts/replace-branded-pets.cjs           count only, changes nothing
//   node scripts/replace-branded-pets.cjs --apply   make the change, in one go
//   node scripts/replace-branded-pets.cjs --undo    put the earlier pets back
//
// Each change is written down, which is what --undo reads. A pupil who already
// owns every original pet keeps the rest: they stay stored, and are only hidden.
const config = require('../config');
const { catalog } = require('../pet-app/lib/catalog');
const { BRANDED_PET_IDS } = require('../pet-app/lib/branded-pets.cjs');

const RANK = { epic: 0, rare: 1, common: 2 };
const ORIGINALS = catalog.pets.filter(pet => !BRANDED_PET_IDS.has(pet.id));

/** pets: every { petId, studentId, speciesId, xp }. The most trained pets choose first, among the rarest left. */
function plan(pets) {
  const owned = new Map(), changes = [], left = [];
  for (const pet of pets) owned.set(pet.studentId, (owned.get(pet.studentId) || new Set()).add(pet.speciesId));
  const branded = pets.filter(pet => BRANDED_PET_IDS.has(pet.speciesId))
    .sort((a, b) => Number(b.xp) - Number(a.xp) || String(a.petId).localeCompare(String(b.petId)));
  for (const pet of branded) {
    const mine = owned.get(pet.studentId);
    const free = ORIGINALS.filter(item => !mine.has(item.id)).sort((a, b) => RANK[a.rarity] - RANK[b.rarity])[0];
    if (!free) { left.push(pet); continue; }
    mine.add(free.id);
    changes.push({ petId: pet.petId, studentId: pet.studentId, from: pet.speciesId, to: free.id });
  }
  return { changes, left };
}

const LOG = `CREATE TABLE IF NOT EXISTS PetSpeciesReplacements (
  PetID UUID PRIMARY KEY, StudentID VARCHAR(50) NOT NULL, OldSpeciesID VARCHAR(100) NOT NULL,
  NewSpeciesID VARCHAR(100) NOT NULL, ReplacedAt TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
const READ = 'SELECT PetID AS "petId",StudentID AS "studentId",SpeciesID AS "speciesId",XP AS xp FROM PetInstances';

async function postgres(withTransaction, mode) {
  return withTransaction(async client => {
    if (mode === 'undo') {
      if (!(await client.query("SELECT to_regclass('petspeciesreplacements') AS name")).rows[0].name) return { undone: 0 };
      const { rows } = await client.query(`UPDATE PetInstances p SET SpeciesID=r.OldSpeciesID FROM PetSpeciesReplacements r
        WHERE p.PetID=r.PetID AND p.SpeciesID=r.NewSpeciesID RETURNING p.PetID AS id`);
      await client.query('DELETE FROM PetSpeciesReplacements WHERE PetID=ANY($1::uuid[])', [rows.map(row => row.id)]);
      return { undone: rows.length };
    }
    if (mode !== 'apply') return plan((await client.query(READ)).rows);
    // No pupil may gain a pet between choosing and changing.
    await client.query('LOCK TABLE PetInstances IN SHARE ROW EXCLUSIVE MODE');
    const result = plan((await client.query(READ)).rows);
    await client.query(LOG);
    await client.query('ALTER TABLE PetSpeciesReplacements ENABLE ROW LEVEL SECURITY');
    for (const change of result.changes) {
      await client.query('INSERT INTO PetSpeciesReplacements (PetID,StudentID,OldSpeciesID,NewSpeciesID) VALUES ($1,$2,$3,$4)',
        [change.petId, change.studentId, change.from, change.to]);
      const { rowCount, affectedRows } = await client.query('UPDATE PetInstances SET SpeciesID=$2 WHERE PetID=$1 AND SpeciesID=$3', [change.petId, change.to, change.from]);
      if ((rowCount ?? affectedRows) !== 1) throw new Error('A pet changed meanwhile; nothing was saved.');
    }
    return result;
  });
}

function json(store, mode) {
  const data = store.load(), pets = data.petInstances || [];
  const log = data.petSpeciesReplacements || [];
  if (mode === 'undo') {
    let undone = 0;
    data.petSpeciesReplacements = log.filter(row => {
      const pet = pets.find(item => item.petId === row.petId && item.speciesId === row.to);
      if (!pet) return true;
      pet.speciesId = row.from; undone++;
      return false;
    });
    store.save();
    return { undone };
  }
  const result = plan(pets);
  if (mode === 'apply') {
    for (const change of result.changes) pets.find(pet => pet.petId === change.petId).speciesId = change.to;
    data.petSpeciesReplacements = [...log, ...result.changes];
    store.save();
  }
  return result;
}

async function main() {
  const mode = process.argv.includes('--undo') ? 'undo' : process.argv.includes('--apply') ? 'apply' : 'count';
  const result = config.db.mode === 'postgres'
    ? await postgres(require('../math-app/db/database').withTransaction, mode)
    : json(require('../db/jsonStore'), mode);
  // Totals only: no pupil is named on screen or in a log.
  console.log(JSON.stringify(mode === 'undo' ? { mode, ...result } : {
    mode, store: config.db.mode, replaced: result.changes.length, pupils: new Set(result.changes.map(row => row.studentId)).size,
    keptHidden: result.left.length, pupilsWithHidden: new Set(result.left.map(row => row.studentId)).size,
  }));
}

module.exports = { json, plan, postgres };
if (require.main === module) main().then(() => process.exit(0), error => { console.error(error.message); process.exit(1); });
