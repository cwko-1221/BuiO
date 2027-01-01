'use strict';

// Pets that are characters or likenesses owned by others. ORIGINAL_PETS_ONLY=1
// takes them out of the collection, the shop, the eggs, the brawl and the
// published pictures. Set it both when the pet app is built and when the server
// runs. Without it nothing changes, so they stay available on a local machine.
// Pupils' own records are never touched here: see scripts/replace-branded-pets.cjs.
const BRANDED_PET_IDS = new Set(require('./branded-pets.json').ids);
const originalPetsOnly = () => process.env.ORIGINAL_PETS_ONLY === '1';

/** Is this file name (without folders) a picture of one of them? */
function isBrandedArt(name) {
  const file = String(name).toLowerCase();
  if (/^goku-/.test(file)) return true;
  for (const id of BRANDED_PET_IDS) if (file.startsWith(id + '-') || file.startsWith(id + '.')) return true;
  return false;
}

module.exports = { BRANDED_PET_IDS, isBrandedArt, originalPetsOnly };
