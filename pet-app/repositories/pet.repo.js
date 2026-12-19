'use strict';

const crypto = require('crypto');
const config = require('../../config');
const store = require('../../db/jsonStore');
const { getPool, withTransaction } = require('../../math-app/db/database');
const { catalog, indexes, WEARABLE_PET_IDS, WEARABLE_SLOTS, wearablePlaces } = require('../lib/catalog');

const JSON_KEYS = [
  'petProfiles', 'petWallets', 'petCurrencyLedger', 'petInstances',
  'petInventory', 'petRoomLayouts', 'petRoomReactions', 'petCoinPusherPlays', 'petCoinPusherPayouts',
  'petIdempotency', 'petArcadePrizes', 'petBrawlRuns', 'petBrawlProgress', 'petBrawlDailyRewards', 'petCoinPusherSettings', 'petBrawlRanks',
];

const hkDay = (date = new Date()) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(date);
const nowIso = () => new Date().toISOString();
const makeId = () => crypto.randomUUID();
const clone = (value) => JSON.parse(JSON.stringify(value));
const COIN_PUSHER_DROP_COST = 1;
const COIN_PUSHER_REWARD_PER_COIN = 1;
const COIN_PUSHER_REWARD_MAX = 100;
const COIN_PUSHER_PAYOUT_EVENT_MAX = 20;
const COIN_PUSHER_PAYOUT_CAP = 100;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// Evolution data remains authoritative in PetInstances. This value only gates artwork returned
// to visual consumers while the later-stage art release is paused.
const PET_DISPLAY_STAGE = 1;

let schemaPromise;
async function ensureSchema() {
  if (config.db.mode !== 'postgres') { ensureJsonData(); return; }
  if (!schemaPromise) schemaPromise = getPool().query(`
    CREATE TABLE IF NOT EXISTS PetProfiles (
      StudentID VARCHAR(20) PRIMARY KEY REFERENCES Users(StudentID) ON DELETE CASCADE,
      ActivePetID UUID,
      StarterEggClaimed BOOLEAN NOT NULL DEFAULT FALSE,
      EggPity INTEGER NOT NULL DEFAULT 0 CHECK (EggPity BETWEEN 0 AND 9),
      Stardust INTEGER NOT NULL DEFAULT 0 CHECK (Stardust >= 0),
      CreatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW(), UpdatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS PetWallets (
      StudentID VARCHAR(20) PRIMARY KEY REFERENCES Users(StudentID) ON DELETE CASCADE,
      Balance INTEGER NOT NULL DEFAULT 0 CHECK (Balance >= 0), UpdatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS PetCurrencyLedger (
      TransactionID UUID PRIMARY KEY, StudentID VARCHAR(20) NOT NULL REFERENCES Users(StudentID) ON DELETE CASCADE,
      ActorID VARCHAR(20), Delta INTEGER NOT NULL, Kind VARCHAR(40) NOT NULL, BatchID UUID,
      IdempotencyKey VARCHAR(120), Note VARCHAR(240) NOT NULL DEFAULT '', Metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      CreatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW(), SeenAt TIMESTAMPTZ
    );
    ALTER TABLE PetCurrencyLedger ADD COLUMN IF NOT EXISTS SeenAt TIMESTAMPTZ;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_pet_ledger_idempotency
      ON PetCurrencyLedger(StudentID, IdempotencyKey) WHERE IdempotencyKey IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_pet_ledger_unseen_grants
      ON PetCurrencyLedger(StudentID, CreatedAt) WHERE Kind='teacher_grant' AND SeenAt IS NULL;
    CREATE INDEX IF NOT EXISTS idx_pet_ledger_homework_rewards
      ON PetCurrencyLedger ((Metadata->>'academicYear'), StudentID) WHERE Kind='homework_streak';
    CREATE TABLE IF NOT EXISTS PetInstances (
      PetID UUID PRIMARY KEY, StudentID VARCHAR(20) NOT NULL REFERENCES Users(StudentID) ON DELETE CASCADE,
      SpeciesID VARCHAR(80) NOT NULL, XP INTEGER NOT NULL DEFAULT 0 CHECK (XP >= 0),
      Stage INTEGER NOT NULL DEFAULT 1 CHECK (Stage BETWEEN 1 AND 4),
      DailyXP INTEGER NOT NULL DEFAULT 0 CHECK (DailyXP BETWEEN 0 AND 100), DailyXPDate VARCHAR(10) NOT NULL DEFAULT '',
      EquippedSkills JSONB NOT NULL DEFAULT '[]'::jsonb, EquippedWearables JSONB NOT NULL DEFAULT '[]'::jsonb,
      CreatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW(), UpdatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(StudentID, SpeciesID)
    );
    CREATE TABLE IF NOT EXISTS PetInventory (
      StudentID VARCHAR(20) NOT NULL REFERENCES Users(StudentID) ON DELETE CASCADE,
      ItemID VARCHAR(120) NOT NULL, Quantity INTEGER NOT NULL DEFAULT 0 CHECK (Quantity >= 0),
      UpdatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY(StudentID, ItemID)
    );
    CREATE TABLE IF NOT EXISTS PetRoomLayouts (
      StudentID VARCHAR(20) PRIMARY KEY REFERENCES Users(StudentID) ON DELETE CASCADE,
      ThemeID VARCHAR(80) NOT NULL DEFAULT 'sunny-oak', Visibility VARCHAR(12) NOT NULL DEFAULT 'private',
      Placements JSONB NOT NULL DEFAULT '[]'::jsonb, UpdatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CHECK (Visibility IN ('private','class'))
    );
    CREATE TABLE IF NOT EXISTS PetRoomReactions (
      OwnerStudentID VARCHAR(20) NOT NULL REFERENCES Users(StudentID) ON DELETE CASCADE,
      VisitorStudentID VARCHAR(20) NOT NULL REFERENCES Users(StudentID) ON DELETE CASCADE,
      ReactionDay VARCHAR(10) NOT NULL, Reaction VARCHAR(20) NOT NULL, UpdatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY(OwnerStudentID, VisitorStudentID, ReactionDay)
    );
    CREATE TABLE IF NOT EXISTS PetIdempotency (
      ActorID VARCHAR(20) NOT NULL, IdempotencyKey VARCHAR(120) NOT NULL, Kind VARCHAR(40) NOT NULL,
      Response JSONB NOT NULL, CreatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY(ActorID, IdempotencyKey)
    );
    CREATE TABLE IF NOT EXISTS PetCoinPusherPlays (
      PlayID UUID PRIMARY KEY, StudentID VARCHAR(20) NOT NULL REFERENCES Users(StudentID) ON DELETE CASCADE,
      IdempotencyKey VARCHAR(120) NOT NULL, PayoutTotal INTEGER NOT NULL DEFAULT 0
        CHECK (PayoutTotal >= 0 AND PayoutTotal <= ${COIN_PUSHER_PAYOUT_CAP}),
      CreatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE(StudentID, IdempotencyKey)
    );
    ALTER TABLE PetCoinPusherPlays ADD COLUMN IF NOT EXISTS RewardPerCoin INTEGER NOT NULL DEFAULT ${COIN_PUSHER_REWARD_PER_COIN}
      CHECK (RewardPerCoin BETWEEN 1 AND ${COIN_PUSHER_REWARD_MAX});
    CREATE TABLE IF NOT EXISTS PetCoinPusherSettings (
      SettingID INTEGER PRIMARY KEY CHECK (SettingID=1),
      RewardPerCoin INTEGER NOT NULL CHECK (RewardPerCoin BETWEEN 1 AND ${COIN_PUSHER_REWARD_MAX}),
      UpdatedBy VARCHAR(20) NOT NULL, UpdatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS PetCoinPusherPayouts (
      PayoutID UUID PRIMARY KEY, PlayID UUID NOT NULL REFERENCES PetCoinPusherPlays(PlayID) ON DELETE CASCADE,
      StudentID VARCHAR(20) NOT NULL REFERENCES Users(StudentID) ON DELETE CASCADE, EventID VARCHAR(120) NOT NULL,
      Amount INTEGER NOT NULL CHECK (Amount >= 1 AND Amount <= ${COIN_PUSHER_PAYOUT_EVENT_MAX}),
      Response JSONB NOT NULL, CreatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE(StudentID, EventID)
    );
  `).catch((error) => { schemaPromise = null; throw error; });
  await schemaPromise;
}

function ensureJsonData() {
  const data = store.load();
  let changed = false;
  for (const key of JSON_KEYS) {
    if (!Array.isArray(data[key])) { data[key] = []; changed = true; }
  }
  if (changed) store.save();
  return data;
}

function starterInventoryRows(studentId) {
  const rows = [
    { studentId, itemId: 'room:sunny-oak', quantity: 1 },
  ];
  for (const item of catalog.furniture.filter((entry) => entry.roomId === 'sunny-oak')) {
    rows.push({ studentId, itemId: item.id, quantity: 1 });
  }
  return rows;
}

/**
 * The starter room is the first thing a child sees, so it is arranged the way a decorated room
 * actually reads rather than scattered across the floor: the bed tucked into the back corner
 * with a side table and lamp flanking it, wall art centred above, a rug defining the open
 * middle, and the toy out in the play area where the pet stands.
 *
 * Grid is ROOM_COLUMNS x ROOM_ROWS with the origin at the back-left corner of the floor.
 * Footprints must not overlap within a layer — validatePlacements() rejects the whole save
 * if they do.
 */
/**
 * The floor plan, shared with the client's BedroomScene. Seen straight on the room is wider
 * than it was isometrically, so this only ever grew — every arrangement saved under the old
 * 12 x 10 grid still fits and needs no migration.
 */
const ROOM_COLUMNS = 14;
const ROOM_ROWS = 10;

function starterPlacements() {
  return [
    // itemId,                        x, y, rotation, layer      footprint  reasoning
    ['sunny-oak-furniture-1', 0, 1, 0, 'furniture'], // [3,2] bed against the back-left wall
    ['sunny-oak-furniture-3', 3, 1, 0, 'furniture'], // [1,1] side table at the head of the bed
    ['sunny-oak-furniture-5', 0, 3, 0, 'furniture'], // [1,1] night light at the foot of the bed
    ['sunny-oak-furniture-7', 1, 0, 0, 'wall'],      // [1,1] wall art above the bed
    ['sunny-oak-furniture-2', 4, 4, 0, 'rug'],       // [4,3] rug anchoring the open middle
    ['sunny-oak-furniture-9', 6, 7, 0, 'furniture'], // [1,1] toy out in the play area
  ].map(([itemId, x, y, rotation, layer]) => ({ id: makeId(), itemId, x, y, rotation, layer }));
}

/**
 * Students already provisioned in this process. Provisioning is idempotent and only ever adds
 * rows, so a stale entry can at worst skip a no-op. Cleared on restart, which is when the
 * single provisioning statement below runs once more.
 */
const provisionedStudents = new Set();

/**
 * Ensure a student's pet records exist.
 *
 * This used to issue fourteen sequential INSERTs on EVERY call — profile, wallet, room layout,
 * then one per starter furniture item in a loop — with no guard, so a student who had played
 * for months still paid all fourteen on every request. The JSON path has always guarded itself
 * and did the work once; only the Postgres path was unprotected, which is why it never showed
 * up in local testing. With the service in Ohio and the database in Singapore, every one of
 * those round-trips costs roughly 220ms, so a single tap could spend seconds re-inserting rows
 * that were already there.
 *
 * It is now one statement (and zero after the first call in this process).
 */
async function ensureStudent(studentId, runner) {
  await ensureSchema();
  if (config.db.mode === 'postgres') {
    if (provisionedStudents.has(studentId)) return;
    const db = runner || getPool();
    // All four tables in a single round-trip. The data-modifying CTEs run unconditionally;
    // the final INSERT expands the starter items from an array rather than looping.
    await db.query(
      `WITH profile AS (
         INSERT INTO PetProfiles (StudentID) VALUES ($1) ON CONFLICT DO NOTHING
       ), wallet AS (
         INSERT INTO PetWallets (StudentID) VALUES ($1) ON CONFLICT DO NOTHING
       ), layout AS (
         INSERT INTO PetRoomLayouts (StudentID, Placements) VALUES ($1,$2::jsonb) ON CONFLICT DO NOTHING
       )
       INSERT INTO PetInventory (StudentID, ItemID, Quantity)
       SELECT $1, item, 1 FROM unnest($3::text[]) AS item
       ON CONFLICT DO NOTHING`,
      [studentId, JSON.stringify(starterPlacements()), starterInventoryRows(studentId).map((row) => row.itemId)],
    );
    // Only remember it when not inside a caller's transaction: that transaction may still roll
    // back, and a cached entry would then skip provisioning that never actually committed.
    if (!runner) provisionedStudents.add(studentId);
    return;
  }
  const data = ensureJsonData();
  if (!data.petProfiles.some((row) => row.studentId === studentId)) {
    data.petProfiles.push({ studentId, activePetId: null, starterEggClaimed: false, eggPity: 0, stardust: 0, createdAt: nowIso(), updatedAt: nowIso() });
    if (!data.petWallets.some((row) => row.studentId === studentId)) {
      data.petWallets.push({ studentId, balance: 0, updatedAt: nowIso() });
    }
    data.petRoomLayouts.push({ studentId, themeId: 'sunny-oak', visibility: 'private', placements: starterPlacements(), updatedAt: nowIso() });
    data.petInventory.push(...starterInventoryRows(studentId));
    store.save();
  }
}

const stageForXp = (xp) => {
  let stage = 1;
  catalog.evolutionThresholds.forEach((threshold, index) => { if (xp >= threshold) stage = index + 1; });
  return Math.min(4, stage);
};

function chooseRarity(pity, random) {
  if (catalog.egg.pityAt > 0 && pity >= catalog.egg.pityAt - 1) return 'epic';
  const roll = random();
  if (roll < catalog.egg.odds.epic) return 'epic';
  if (roll < catalog.egg.odds.epic + catalog.egg.odds.rare) return 'rare';
  return 'common';
}

function chooseSpecies(rarity, ownedSpecies, random) {
  const pool = catalog.pets.filter((pet) => pet.rarity === rarity);
  if (!pool.length) throw Object.assign(new Error('No released pet is available for this rarity'), { status: 409 });
  const unseen = pool.filter((pet) => !ownedSpecies.has(pet.id));
  const source = unseen.length && random() < .8 ? unseen : pool;
  return source[Math.min(source.length - 1, Math.floor(random() * source.length))];
}

function publicPet(row) {
  const equippedWearables = row.equippedWearables || row.equippedwearables || [];
  return {
    id: row.petId || row.petid, speciesId: row.speciesId || row.speciesid,
    xp: Number(row.xp) || 0, stage: Number(row.stage) || 1,
    dailyXp: Number(row.dailyXp ?? row.dailyxp) || 0,
    dailyXpDate: row.dailyXpDate || row.dailyxpdate || '',
    // Preserve the stored outfit during the pause and omit retired catalogue entries from display.
    equippedWearables: catalog.wearablesPaused ? [] : equippedWearables.filter((id) => indexes.wearables.has(id)),
  };
}

const releasedPets = (rows) => rows
  .map((row) => publicPet(row))
  .filter((pet) => indexes.pets.has(pet.speciesId));
const releasedProfile = (profile, pets) => {
  const active = pets.find((pet) => pet.id === profile?.activePetId) || pets[0] || null;
  return {
    ...profile,
    activePetId: active?.id ?? null,
    // Someone who previously owned only retired concepts must be able to claim a released pet.
    starterEggClaimed: pets.length ? Boolean(profile?.starterEggClaimed) : false,
    eggPity: catalog.egg.pityAt > 0 ? Number(profile?.eggPity) || 0 : 0,
  };
};

async function getBootstrap(studentId) {
  await ensureStudent(studentId);
  await require('./brawl-ranking.repo').distribute(Date.now(), studentId);
  if (config.db.mode === 'postgres') {
    const snapshot = await getPool().query(`SELECT
        (SELECT row_to_json(p) FROM (SELECT StudentID AS "studentId",ActivePetID AS "activePetId",StarterEggClaimed AS "starterEggClaimed",EggPity AS "eggPity",Stardust AS stardust FROM PetProfiles WHERE StudentID=$1) p) AS profile,
        (SELECT Balance FROM PetWallets WHERE StudentID=$1) AS balance,
        (SELECT COALESCE(json_agg(p), '[]'::json) FROM (SELECT PetID AS "petId",SpeciesID AS "speciesId",XP AS xp,Stage AS stage,DailyXP AS "dailyXp",DailyXPDate AS "dailyXpDate",EquippedSkills AS "equippedSkills",EquippedWearables AS "equippedWearables" FROM PetInstances WHERE StudentID=$1 ORDER BY CreatedAt) p) AS pets,
        (SELECT COALESCE(json_agg(i), '[]'::json) FROM (SELECT ItemID AS "itemId",Quantity AS quantity FROM PetInventory WHERE StudentID=$1 AND Quantity>0) i) AS inventory,
        (SELECT row_to_json(r) FROM (SELECT ThemeID AS "themeId",Visibility AS visibility,Placements AS placements,UpdatedAt AS "updatedAt" FROM PetRoomLayouts WHERE StudentID=$1) r) AS room,
        (SELECT COALESCE(SUM(Amount),0) FROM PetCoinPusherPayouts WHERE StudentID=$1) AS "returnedCoins",
        (SELECT row_to_json(s) FROM (SELECT RewardPerCoin AS "rewardPerCoin",UpdatedBy AS "updatedBy",UpdatedAt AS "updatedAt" FROM PetCoinPusherSettings WHERE SettingID=1) s) AS "coinPusherSettings"`, [studentId]);
    const row = snapshot.rows[0];
    if (row.coinPusherSettings?.updatedAt) row.coinPusherSettings.updatedAt = new Date(row.coinPusherSettings.updatedAt);
    const pets = releasedPets(row.pets);
    const profile = releasedProfile(row.profile, pets);
    const room = row.room && { ...row.room, updatedAt: new Date(row.room.updatedAt).toISOString() };
    return { profile, wallet: { balance: Number(row.balance) || 0 }, pets, inventory: row.inventory.map(item => ({ ...item, quantity: Number(item.quantity) })), room, catalog: catalogFor(pets), serverDay: hkDay(), coinPusherSettings: publicCoinPusherSettings(row.coinPusherSettings), coinPusherCollection: { returnedCoins: Number(row.returnedCoins) || 0 } };
  }
  const coinPusherSettings = await getCoinPusherSettings();
  const data = ensureJsonData();
  const storedProfile = data.petProfiles.find((row) => row.studentId === studentId);
  const pets = releasedPets(data.petInstances.filter((row) => row.studentId === studentId));
  const profile = releasedProfile(storedProfile, pets);
  return clone({
    profile,
    wallet: data.petWallets.find((row) => row.studentId === studentId),
    pets,
    inventory: data.petInventory.filter((row) => row.studentId === studentId && row.quantity > 0),
    room: data.petRoomLayouts.find((row) => row.studentId === studentId),
    catalog: catalogFor(pets), serverDay: hkDay(), coinPusherSettings,
    coinPusherCollection: { returnedCoins: data.petCoinPusherPayouts
      .filter((row) => row.studentId === studentId)
      .reduce((total, row) => total + (Number(row.amount) || 0), 0) },
  });
}

/**
 * The catalogue, with the per-frame motion tracks trimmed to the species this student owns.
 *
 * The tracks are what keep a worn hat following the head, but they are only ever read for the
 * pet standing in the room. Shipping all eighty of them costs 21 KB gzipped on every bootstrap,
 * which is real money on a class of thirty tablets waking up at once, so a student is sent the
 * handful they can actually animate. A species that arrives later simply falls back to the
 * resting anchors until the next bootstrap.
 */
function catalogFor(pets) {
  const owned = new Set(pets.map((pet) => pet.speciesId));
  return { ...catalog, pets: catalog.pets.map((pet) => (owned.has(pet.id) ? pet : { ...pet, motion: undefined })) };
}

function readJsonIdempotency(data, actorId, key, kind) {
  if (!key) return null;
  const row = data.petIdempotency.find((entry) => entry.actorId === actorId && entry.key === key);
  if (!row) return null;
  if (row.kind !== kind) throw Object.assign(new Error('Idempotency key already used'), { status: 409 });
  return clone(row.response);
}
function writeJsonIdempotency(data, actorId, key, kind, response) {
  if (key) data.petIdempotency.push({ actorId, key, kind, response: clone(response), createdAt: nowIso() });
}

function applyJsonEgg(studentId, { starter = false, directSpeciesId = null, random = Math.random, idempotencyKey }) {
  const data = ensureJsonData();
  const kind = starter ? 'starter_egg' : directSpeciesId ? 'direct_egg' : 'random_egg';
  const cached = readJsonIdempotency(data, studentId, idempotencyKey, kind);
  if (cached) return cached;
  const profile = data.petProfiles.find((row) => row.studentId === studentId);
  const wallet = data.petWallets.find((row) => row.studentId === studentId);
  const owned = new Set(data.petInstances.filter((row) => row.studentId === studentId).map((row) => row.speciesId));
  const releasedOwned = new Set([...owned].filter((id) => indexes.pets.has(id)));
  if (starter && profile.starterEggClaimed && releasedOwned.size) throw Object.assign(new Error('Starter egg already claimed'), { status: 409 });
  let species;
  let price = 0;
  let countsForPity = false;
  if (directSpeciesId) {
    species = indexes.pets.get(directSpeciesId);
    if (!species || (species.rarity === 'epic' && !species.directPrice)) throw Object.assign(new Error('This pet cannot be bought directly'), { status: 400 });
    if (owned.has(species.id)) throw Object.assign(new Error('Pet already owned'), { status: 409 });
    price = species.directPrice ?? (species.rarity === 'common' ? catalog.egg.directCommonPrice : catalog.egg.directRarePrice);
  } else {
    const rarity = chooseRarity(profile.eggPity, random);
    species = chooseSpecies(rarity, owned, random);
    price = starter ? 0 : catalog.egg.randomPrice;
    countsForPity = catalog.egg.pityAt > 0;
  }
  if (wallet.balance < price) throw Object.assign(new Error('Not enough coins'), { status: 409 });
  if (price) {
    wallet.balance -= price; wallet.updatedAt = nowIso();
    data.petCurrencyLedger.push({ transactionId: makeId(), studentId, actorId: studentId, delta: -price, kind: 'egg_purchase', idempotencyKey, metadata: { speciesId: directSpeciesId, random: !directSpeciesId }, createdAt: nowIso() });
  }
  let pet = null;
  let duplicateCoins = 0;
  if (owned.has(species.id)) {
    // A refund is a coin movement like any other, so it goes through the ledger. It needs its
    // own idempotency key: the unique index allows one row per key, and the purchase above has
    // already claimed the draw's own key.
    duplicateCoins = catalog.egg.duplicateCoins[species.rarity];
    wallet.balance += duplicateCoins; wallet.updatedAt = nowIso();
    data.petCurrencyLedger.push({ transactionId: makeId(), studentId, actorId: studentId, delta: duplicateCoins, kind: 'egg_duplicate', idempotencyKey: idempotencyKey ? `${idempotencyKey}:duplicate` : null, metadata: { speciesId: species.id, rarity: species.rarity }, createdAt: nowIso() });
  } else {
    pet = { petId: makeId(), studentId, speciesId: species.id, xp: 0, stage: 1, dailyXp: 0, dailyXpDate: '', equippedWearables: [], createdAt: nowIso(), updatedAt: nowIso() };
    data.petInstances.push(pet);
    if (!profile.activePetId || (starter && !releasedOwned.size)) profile.activePetId = pet.petId;
  }
  if (starter) profile.starterEggClaimed = true;
  if (countsForPity) profile.eggPity = species.rarity === 'epic' ? 0 : Math.min(9, profile.eggPity + 1);
  profile.updatedAt = nowIso();
  const response = { speciesId: species.id, rarity: species.rarity, pet: pet ? publicPet(pet) : null, duplicateCoins, balance: wallet.balance, eggPity: profile.eggPity };
  writeJsonIdempotency(data, studentId, idempotencyKey, kind, response);
  store.save();
  return clone(response);
}

async function applyPostgresEgg(studentId, options) {
  const { starter = false, directSpeciesId = null, random = Math.random, idempotencyKey } = options;
  const kind = starter ? 'starter_egg' : directSpeciesId ? 'direct_egg' : 'random_egg';
  return withTransaction(async (client) => {
    await ensureStudent(studentId, client);
    if (idempotencyKey) {
      const cached = await client.query(`SELECT Kind AS kind,Response AS response FROM PetIdempotency WHERE ActorID=$1 AND IdempotencyKey=$2`, [studentId, idempotencyKey]);
      if (cached.rows[0]) {
        if (cached.rows[0].kind !== kind) throw Object.assign(new Error('Idempotency key already used'), { status: 409 });
        return cached.rows[0].response;
      }
    }
    const profileResult = await client.query(`SELECT StudentID AS "studentId",ActivePetID AS "activePetId",StarterEggClaimed AS "starterEggClaimed",EggPity AS "eggPity",Stardust AS stardust FROM PetProfiles WHERE StudentID=$1 FOR UPDATE`, [studentId]);
    const walletResult = await client.query(`SELECT Balance AS balance FROM PetWallets WHERE StudentID=$1 FOR UPDATE`, [studentId]);
    const profile = profileResult.rows[0];
    let balance = Number(walletResult.rows[0].balance);
    const ownedResult = await client.query(`SELECT SpeciesID AS "speciesId" FROM PetInstances WHERE StudentID=$1`, [studentId]);
    const owned = new Set(ownedResult.rows.map((row) => row.speciesId));
    const releasedOwned = new Set([...owned].filter((id) => indexes.pets.has(id)));
    if (starter && profile.starterEggClaimed && releasedOwned.size) throw Object.assign(new Error('Starter egg already claimed'), { status: 409 });
    let species; let price = 0; let countsForPity = false;
    if (directSpeciesId) {
      species = indexes.pets.get(directSpeciesId);
      if (!species || (species.rarity === 'epic' && !species.directPrice)) throw Object.assign(new Error('This pet cannot be bought directly'), { status: 400 });
      if (owned.has(species.id)) throw Object.assign(new Error('Pet already owned'), { status: 409 });
      price = species.directPrice ?? (species.rarity === 'common' ? catalog.egg.directCommonPrice : catalog.egg.directRarePrice);
    } else {
      species = chooseSpecies(chooseRarity(Number(profile.eggPity), random), owned, random);
      price = starter ? 0 : catalog.egg.randomPrice; countsForPity = catalog.egg.pityAt > 0;
    }
    if (balance < price) throw Object.assign(new Error('Not enough coins'), { status: 409 });
    if (price) {
      balance -= price;
      await client.query(`UPDATE PetWallets SET Balance=$2,UpdatedAt=NOW() WHERE StudentID=$1`, [studentId, balance]);
      await client.query(`INSERT INTO PetCurrencyLedger (TransactionID,StudentID,ActorID,Delta,Kind,IdempotencyKey,Metadata) VALUES ($1,$2,$2,$3,'egg_purchase',$4,$5::jsonb)`, [makeId(), studentId, -price, idempotencyKey || null, JSON.stringify({ speciesId: directSpeciesId, random: !directSpeciesId })]);
    }
    let pet = null; let duplicateCoins = 0;
    if (owned.has(species.id)) {
      // As above: the refund is ledgered under its own key, since the draw's key is taken.
      duplicateCoins = catalog.egg.duplicateCoins[species.rarity];
      balance += duplicateCoins;
      await client.query(`UPDATE PetWallets SET Balance=$2,UpdatedAt=NOW() WHERE StudentID=$1`, [studentId, balance]);
      await client.query(`INSERT INTO PetCurrencyLedger (TransactionID,StudentID,ActorID,Delta,Kind,IdempotencyKey,Metadata) VALUES ($1,$2,$2,$3,'egg_duplicate',$4,$5::jsonb)`, [makeId(), studentId, duplicateCoins, idempotencyKey ? `${idempotencyKey}:duplicate` : null, JSON.stringify({ speciesId: species.id, rarity: species.rarity })]);
    } else {
      pet = { petId: makeId(), speciesId: species.id, xp: 0, stage: 1, dailyXp: 0, dailyXpDate: '' };
      await client.query(`INSERT INTO PetInstances (PetID,StudentID,SpeciesID) VALUES ($1,$2,$3)`, [pet.petId, studentId, species.id]);
    }
    const nextPity = catalog.egg.pityAt > 0
      ? (countsForPity ? (species.rarity === 'epic' ? 0 : Math.min(9, Number(profile.eggPity) + 1)) : Number(profile.eggPity))
      : 0;
    const activePetId = (starter && !releasedOwned.size ? pet?.petId : profile.activePetId) || pet?.petId || null;
    await client.query(`UPDATE PetProfiles SET ActivePetID=$2,StarterEggClaimed=CASE WHEN $3 THEN TRUE ELSE StarterEggClaimed END,EggPity=$4,UpdatedAt=NOW() WHERE StudentID=$1`, [studentId, activePetId, starter, nextPity]);
    const response = { speciesId: species.id, rarity: species.rarity, pet, duplicateCoins, balance, eggPity: nextPity };
    if (idempotencyKey) await client.query(`INSERT INTO PetIdempotency (ActorID,IdempotencyKey,Kind,Response) VALUES ($1,$2,$3,$4::jsonb)`, [studentId, idempotencyKey, kind, JSON.stringify(response)]);
    return response;
  });
}

async function hatchStarter(studentId, options = {}) {
  await ensureStudent(studentId);
  return config.db.mode === 'postgres' ? applyPostgresEgg(studentId, { ...options, starter: true }) : applyJsonEgg(studentId, { ...options, starter: true });
}
async function purchaseEgg(studentId, options = {}) {
  await ensureStudent(studentId);
  const directSpeciesId = options.kind === 'direct' ? options.speciesId : null;
  return config.db.mode === 'postgres' ? applyPostgresEgg(studentId, { ...options, directSpeciesId }) : applyJsonEgg(studentId, { ...options, directSpeciesId });
}

function publicCoinPusherSettings(row) {
  return { rewardPerCoin: Number(row?.rewardPerCoin) || COIN_PUSHER_REWARD_PER_COIN, updatedBy: row?.updatedBy || null, updatedAt: row?.updatedAt || null };
}

async function getCoinPusherSettings(runner) {
  await ensureSchema();
  const row = config.db.mode === 'postgres'
    ? (await (runner || getPool()).query(`SELECT RewardPerCoin AS "rewardPerCoin",UpdatedBy AS "updatedBy",UpdatedAt AS "updatedAt" FROM PetCoinPusherSettings WHERE SettingID=1`)).rows[0]
    : ensureJsonData().petCoinPusherSettings.find(entry => entry.settingId === 1);
  return publicCoinPusherSettings(row);
}

async function updateCoinPusherSettings(actorId, { rewardPerCoin } = {}) {
  if (!Number.isInteger(rewardPerCoin) || rewardPerCoin < 1 || rewardPerCoin > COIN_PUSHER_REWARD_MAX) {
    throw Object.assign(new Error('Reward per coin must be an integer from 1 to 100'), { status: 400 });
  }
  await ensureSchema();
  if (config.db.mode === 'postgres') {
    const result = await getPool().query(`INSERT INTO PetCoinPusherSettings (SettingID,RewardPerCoin,UpdatedBy) VALUES (1,$1,$2)
      ON CONFLICT (SettingID) DO UPDATE SET RewardPerCoin=EXCLUDED.RewardPerCoin,UpdatedBy=EXCLUDED.UpdatedBy,UpdatedAt=NOW()
      RETURNING RewardPerCoin AS "rewardPerCoin",UpdatedBy AS "updatedBy",UpdatedAt AS "updatedAt"`, [rewardPerCoin, actorId]);
    return result.rows[0];
  }
  const data = ensureJsonData();
  const row = { settingId: 1, rewardPerCoin, updatedBy: actorId, updatedAt: nowIso() };
  const index = data.petCoinPusherSettings.findIndex(entry => entry.settingId === 1);
  if (index < 0) data.petCoinPusherSettings.push(row); else data.petCoinPusherSettings[index] = row;
  store.save();
  return { rewardPerCoin, updatedBy: actorId, updatedAt: row.updatedAt };
}

async function playCoinPusher(studentId, { idempotencyKey } = {}) {
  idempotencyKey = String(idempotencyKey || '').trim();
  if (!idempotencyKey || idempotencyKey.length > 120) throw Object.assign(new Error('Idempotency key is required'), { status: 400 });
  const kind = 'coin_pusher_play';
  await ensureStudent(studentId);
  if (config.db.mode === 'postgres') return withTransaction(async (client) => {
    await ensureStudent(studentId, client);
    const cached = await client.query(`SELECT Kind AS kind,Response AS response FROM PetIdempotency WHERE ActorID=$1 AND IdempotencyKey=$2`, [studentId, idempotencyKey]);
    if (cached.rows[0]) {
      if (cached.rows[0].kind !== kind) throw Object.assign(new Error('Idempotency key already used'), { status: 409 });
      return cached.rows[0].response;
    }
    const walletResult = await client.query(`SELECT Balance AS balance FROM PetWallets WHERE StudentID=$1 FOR UPDATE`, [studentId]);
    if (!walletResult.rowCount) throw Object.assign(new Error('Student wallet not found'), { status: 404 });
    // The first idempotency read can happen before this request waits on the wallet lock.
    // Re-read after the lock so concurrent retries return the committed response instead of
    // attempting a second debit.
    const afterLock = await client.query(`SELECT Kind AS kind,Response AS response FROM PetIdempotency WHERE ActorID=$1 AND IdempotencyKey=$2`, [studentId, idempotencyKey]);
    if (afterLock.rows[0]) {
      if (afterLock.rows[0].kind !== kind) throw Object.assign(new Error('Idempotency key already used'), { status: 409 });
      return afterLock.rows[0].response;
    }
    const balance = Number(walletResult.rows[0].balance);
    if (balance < COIN_PUSHER_DROP_COST) throw Object.assign(new Error('Not enough coins'), { status: 409 });
    const { rewardPerCoin } = await getCoinPusherSettings(client);
    const nextBalance = balance - COIN_PUSHER_DROP_COST;
    const playId = makeId();
    await client.query(`UPDATE PetWallets SET Balance=$2,UpdatedAt=NOW() WHERE StudentID=$1`, [studentId, nextBalance]);
    await client.query(`INSERT INTO PetCurrencyLedger (TransactionID,StudentID,ActorID,Delta,Kind,IdempotencyKey,Metadata) VALUES ($1,$2,$2,$3,$4,$5,$6::jsonb)`, [
      makeId(), studentId, -COIN_PUSHER_DROP_COST, kind, idempotencyKey, JSON.stringify({ playId, payoutCap: COIN_PUSHER_PAYOUT_CAP, rewardPerCoin }),
    ]);
    await client.query(`INSERT INTO PetCoinPusherPlays (PlayID,StudentID,IdempotencyKey,PayoutTotal,RewardPerCoin) VALUES ($1,$2,$3,0,$4)`, [playId, studentId, idempotencyKey, rewardPerCoin]);
    const response = { cost: COIN_PUSHER_DROP_COST, balance: nextBalance, playId, payoutCap: COIN_PUSHER_PAYOUT_CAP, rewardPerCoin };
    await client.query(`INSERT INTO PetIdempotency (ActorID,IdempotencyKey,Kind,Response) VALUES ($1,$2,$3,$4::jsonb)`, [studentId, idempotencyKey, kind, JSON.stringify(response)]);
    return response;
  });
  const data = ensureJsonData();
  const cached = readJsonIdempotency(data, studentId, idempotencyKey, kind);
  if (cached) return cached;
  const wallet = data.petWallets.find((row) => row.studentId === studentId);
  if (!wallet) throw Object.assign(new Error('Student wallet not found'), { status: 404 });
  if (wallet.balance < COIN_PUSHER_DROP_COST) throw Object.assign(new Error('Not enough coins'), { status: 409 });
  // No awaits after reading the price in the synchronous JSON wallet mutation.
  const rewardPerCoin = Number(data.petCoinPusherSettings.find(entry => entry.settingId === 1)?.rewardPerCoin) || COIN_PUSHER_REWARD_PER_COIN;
  const playId = makeId();
  wallet.balance -= COIN_PUSHER_DROP_COST; wallet.updatedAt = nowIso();
  data.petCurrencyLedger.push({
    transactionId: makeId(), studentId, actorId: studentId, delta: -COIN_PUSHER_DROP_COST,
    kind, idempotencyKey, metadata: { playId, payoutCap: COIN_PUSHER_PAYOUT_CAP, rewardPerCoin }, createdAt: nowIso(),
  });
  data.petCoinPusherPlays.push({ playId, studentId, idempotencyKey, payoutTotal: 0, rewardPerCoin, createdAt: nowIso() });
  const response = { cost: COIN_PUSHER_DROP_COST, balance: wallet.balance, playId, payoutCap: COIN_PUSHER_PAYOUT_CAP, rewardPerCoin };
  writeJsonIdempotency(data, studentId, idempotencyKey, kind, response);
  store.save();
  return clone(response);
}

async function payoutCoinPusher(studentId, { playId, eventId, amount, idempotencyKey } = {}) {
  idempotencyKey = String(idempotencyKey || '').trim();
  if (!idempotencyKey || idempotencyKey.length > 120) throw Object.assign(new Error('Idempotency key is required'), { status: 400 });
  const normalizedPlayId = String(playId || '').trim();
  const normalizedEventId = String(eventId || '').trim();
  const payout = Number(amount);
  if (!UUID_RE.test(normalizedPlayId) || !normalizedEventId || normalizedEventId.length > 120 || !Number.isInteger(payout) || payout < 1 || payout > COIN_PUSHER_PAYOUT_EVENT_MAX) {
    throw Object.assign(new Error('Invalid coin-pusher payout'), { status: 400 });
  }
  const kind = 'coin_pusher_payout';
  // amount and payout limits count physical catches, not wallet currency. Keep
  // old saved events and collection progress compatible. Price comes from the
  // authorized play, never from the student request or a later teacher change.
  await ensureStudent(studentId);
  if (config.db.mode === 'postgres') return withTransaction(async (client) => {
    await ensureStudent(studentId, client);
    let cached = await client.query(`SELECT Kind AS kind,Response AS response FROM PetIdempotency WHERE ActorID=$1 AND IdempotencyKey=$2`, [studentId, idempotencyKey]);
    if (cached.rows[0]) {
      if (cached.rows[0].kind !== kind) throw Object.assign(new Error('Idempotency key already used'), { status: 409 });
      return cached.rows[0].response;
    }
    const playResult = await client.query(`SELECT PlayID AS "playId",PayoutTotal AS "payoutTotal",RewardPerCoin AS "rewardPerCoin" FROM PetCoinPusherPlays WHERE PlayID=$1 AND StudentID=$2 FOR UPDATE`, [normalizedPlayId, studentId]);
    if (!playResult.rowCount) throw Object.assign(new Error('Coin-pusher play not found'), { status: 404 });
    const walletResult = await client.query(`SELECT Balance AS balance FROM PetWallets WHERE StudentID=$1 FOR UPDATE`, [studentId]);
    if (!walletResult.rowCount) throw Object.assign(new Error('Student wallet not found'), { status: 404 });
    cached = await client.query(`SELECT Kind AS kind,Response AS response FROM PetIdempotency WHERE ActorID=$1 AND IdempotencyKey=$2`, [studentId, idempotencyKey]);
    if (cached.rows[0]) {
      if (cached.rows[0].kind !== kind) throw Object.assign(new Error('Idempotency key already used'), { status: 409 });
      return cached.rows[0].response;
    }
    const existing = await client.query(`SELECT PlayID AS "playId",Amount AS amount,Response AS response FROM PetCoinPusherPayouts WHERE StudentID=$1 AND EventID=$2 FOR UPDATE`, [studentId, normalizedEventId]);
    if (existing.rowCount) {
      const row = existing.rows[0];
      if (String(row.playId) !== normalizedPlayId || Number(row.amount) !== payout) throw Object.assign(new Error('Payout event already used'), { status: 409 });
      await client.query(`INSERT INTO PetIdempotency (ActorID,IdempotencyKey,Kind,Response) VALUES ($1,$2,$3,$4::jsonb) ON CONFLICT (ActorID,IdempotencyKey) DO NOTHING`, [studentId, idempotencyKey, kind, JSON.stringify(row.response)]);
      return row.response;
    }
    const paid = Number(playResult.rows[0].payoutTotal || 0);
    if (paid + payout > COIN_PUSHER_PAYOUT_CAP) throw Object.assign(new Error('Coin-pusher payout limit reached'), { status: 409 });
    const rewardPerCoin = Number(playResult.rows[0].rewardPerCoin) || COIN_PUSHER_REWARD_PER_COIN;
    const earned = payout * rewardPerCoin;
    const nextBalance = Number(walletResult.rows[0].balance) + earned;
    const collectionResult = await client.query(`SELECT COALESCE(SUM(Amount),0) AS "returnedCoins" FROM PetCoinPusherPayouts WHERE StudentID=$1`, [studentId]);
    const returnedCoins = (Number(collectionResult.rows[0]?.returnedCoins) || 0) + payout;
    const response = { earned, rewardPerCoin, balance: nextBalance, playId: normalizedPlayId, eventId: normalizedEventId, remainingPayout: COIN_PUSHER_PAYOUT_CAP - paid - payout, collection: { returnedCoins } };
    await client.query(`UPDATE PetWallets SET Balance=$2,UpdatedAt=NOW() WHERE StudentID=$1`, [studentId, nextBalance]);
    await client.query(`UPDATE PetCoinPusherPlays SET PayoutTotal=$2 WHERE PlayID=$1 AND StudentID=$3`, [normalizedPlayId, paid + payout, studentId]);
    await client.query(`INSERT INTO PetCurrencyLedger (TransactionID,StudentID,ActorID,Delta,Kind,IdempotencyKey,Metadata) VALUES ($1,$2,$2,$3,$4,$5,$6::jsonb)`, [makeId(), studentId, earned, kind, idempotencyKey, JSON.stringify({ playId: normalizedPlayId, eventId: normalizedEventId, caughtCoins: payout, rewardPerCoin })]);
    await client.query(`INSERT INTO PetCoinPusherPayouts (PayoutID,PlayID,StudentID,EventID,Amount,Response) VALUES ($1,$2,$3,$4,$5,$6::jsonb)`, [makeId(), normalizedPlayId, studentId, normalizedEventId, payout, JSON.stringify(response)]);
    await client.query(`INSERT INTO PetIdempotency (ActorID,IdempotencyKey,Kind,Response) VALUES ($1,$2,$3,$4::jsonb)`, [studentId, idempotencyKey, kind, JSON.stringify(response)]);
    return response;
  });
  const data = ensureJsonData();
  const cached = readJsonIdempotency(data, studentId, idempotencyKey, kind);
  if (cached) return cached;
  const play = data.petCoinPusherPlays.find((row) => row.studentId === studentId && row.playId === normalizedPlayId);
  if (!play) throw Object.assign(new Error('Coin-pusher play not found'), { status: 404 });
  const existing = data.petCoinPusherPayouts.find((row) => row.studentId === studentId && row.eventId === normalizedEventId);
  if (existing) {
    if (existing.playId !== normalizedPlayId || Number(existing.amount) !== payout) throw Object.assign(new Error('Payout event already used'), { status: 409 });
    writeJsonIdempotency(data, studentId, idempotencyKey, kind, existing.response); store.save(); return clone(existing.response);
  }
  const paid = Number(play.payoutTotal || 0);
  if (paid + payout > COIN_PUSHER_PAYOUT_CAP) throw Object.assign(new Error('Coin-pusher payout limit reached'), { status: 409 });
  const rewardPerCoin = Number(play.rewardPerCoin) || COIN_PUSHER_REWARD_PER_COIN;
  const earned = payout * rewardPerCoin;
  const wallet = data.petWallets.find((row) => row.studentId === studentId);
  if (!wallet) throw Object.assign(new Error('Student wallet not found'), { status: 404 });
  wallet.balance = Number(wallet.balance) + earned; wallet.updatedAt = nowIso(); play.payoutTotal = paid + payout;
  data.petCurrencyLedger.push({ transactionId: makeId(), studentId, actorId: studentId, delta: earned, kind, idempotencyKey, metadata: { playId: normalizedPlayId, eventId: normalizedEventId, caughtCoins: payout, rewardPerCoin }, createdAt: nowIso() });
  const returnedCoins = data.petCoinPusherPayouts
    .filter((row) => row.studentId === studentId)
    .reduce((total, row) => total + (Number(row.amount) || 0), 0) + payout;
  const response = { earned, rewardPerCoin, balance: Number(wallet.balance), playId: normalizedPlayId, eventId: normalizedEventId, remainingPayout: COIN_PUSHER_PAYOUT_CAP - paid - payout, collection: { returnedCoins } };
  data.petCoinPusherPayouts.push({ payoutId: makeId(), playId: normalizedPlayId, studentId, eventId: normalizedEventId, amount: payout, response: clone(response), createdAt: nowIso() });
  writeJsonIdempotency(data, studentId, idempotencyKey, kind, response); store.save(); return clone(response);
}

async function activatePet(studentId, petId) {
  await ensureStudent(studentId);
  if (config.db.mode === 'postgres') {
    const owned = await getPool().query(`SELECT SpeciesID AS "speciesId" FROM PetInstances WHERE PetID=$1 AND StudentID=$2`, [petId, studentId]);
    if (!owned.rowCount || !indexes.pets.has(owned.rows[0].speciesId)) throw Object.assign(new Error('Pet not found'), { status: 404 });
    await getPool().query(`UPDATE PetProfiles SET ActivePetID=$2,UpdatedAt=NOW() WHERE StudentID=$1`, [studentId, petId]);
  } else {
    const data = ensureJsonData();
    const owned = data.petInstances.find((row) => row.petId === petId && row.studentId === studentId);
    if (!owned || !indexes.pets.has(owned.speciesId)) throw Object.assign(new Error('Pet not found'), { status: 404 });
    const profile = data.petProfiles.find((row) => row.studentId === studentId); profile.activePetId = petId; profile.updatedAt = nowIso(); store.save();
  }
  return { activePetId: petId };
}

async function feedPet(studentId, petId, foodId, { idempotencyKey } = {}) {
  const food = indexes.foods.get(foodId);
  if (!food) throw Object.assign(new Error('Food not found'), { status: 404 });
  if (!idempotencyKey) throw Object.assign(new Error('Idempotency key is required'), { status: 400 });
  await ensureStudent(studentId);
  const day = hkDay();
  if (config.db.mode === 'postgres') return withTransaction(async (client) => {
    const cached = await client.query(`SELECT Kind AS kind,Response AS response FROM PetIdempotency WHERE ActorID=$1 AND IdempotencyKey=$2`, [studentId, idempotencyKey]);
    if (cached.rows[0]) {
      if (cached.rows[0].kind !== 'pet_feed') throw Object.assign(new Error('Idempotency key already used'), { status: 409 });
      return cached.rows[0].response;
    }
    const petResult = await client.query(`SELECT PetID AS "petId",SpeciesID AS "speciesId",XP AS xp,Stage AS stage,DailyXP AS "dailyXp",DailyXPDate AS "dailyXpDate",EquippedSkills AS "equippedSkills",EquippedWearables AS "equippedWearables" FROM PetInstances WHERE PetID=$1 AND StudentID=$2 FOR UPDATE`, [petId, studentId]);
    if (!petResult.rowCount) throw Object.assign(new Error('Pet not found'), { status: 404 });
    const inventory = await client.query(`SELECT Quantity AS quantity FROM PetInventory WHERE StudentID=$1 AND ItemID=$2 FOR UPDATE`, [studentId, foodId]);
    if (!inventory.rowCount || Number(inventory.rows[0].quantity) < 1) throw Object.assign(new Error('Food not owned'), { status: 409 });
    const pet = petResult.rows[0];
    const usedToday = pet.dailyXpDate === day ? Number(pet.dailyXp) : 0;
    if (usedToday + food.xp > catalog.dailyXpCap) throw Object.assign(new Error('Daily XP limit would be exceeded'), { status: 409 });
    const xp = Number(pet.xp) + food.xp; const stage = stageForXp(xp);
    await client.query(`UPDATE PetInstances SET XP=$3,Stage=$4,DailyXP=$5,DailyXPDate=$6,UpdatedAt=NOW() WHERE PetID=$1 AND StudentID=$2`, [petId, studentId, xp, stage, usedToday + food.xp, day]);
    await client.query(`UPDATE PetInventory SET Quantity=Quantity-1,UpdatedAt=NOW() WHERE StudentID=$1 AND ItemID=$2`, [studentId, foodId]);
    const response = { pet: { ...publicPet({ ...pet, xp, stage, dailyXp: usedToday + food.xp, dailyXpDate: day }), xp, stage, dailyXp: usedToday + food.xp, dailyXpDate: day }, consumed: foodId, evolved: stage > Number(pet.stage) };
    await client.query(`INSERT INTO PetIdempotency (ActorID,IdempotencyKey,Kind,Response) VALUES ($1,$2,'pet_feed',$3::jsonb)`, [studentId, idempotencyKey, JSON.stringify(response)]);
    return response;
  });
  const data = ensureJsonData();
  const cached = readJsonIdempotency(data, studentId, idempotencyKey, 'pet_feed'); if (cached) return cached;
  const pet = data.petInstances.find((row) => row.petId === petId && row.studentId === studentId);
  if (!pet) throw Object.assign(new Error('Pet not found'), { status: 404 });
  const item = data.petInventory.find((row) => row.studentId === studentId && row.itemId === foodId);
  if (!item || item.quantity < 1) throw Object.assign(new Error('Food not owned'), { status: 409 });
  const usedToday = pet.dailyXpDate === day ? pet.dailyXp : 0;
  if (usedToday + food.xp > catalog.dailyXpCap) throw Object.assign(new Error('Daily XP limit would be exceeded'), { status: 409 });
  const previousStage = pet.stage; pet.xp += food.xp; pet.stage = stageForXp(pet.xp); pet.dailyXp = usedToday + food.xp; pet.dailyXpDate = day; pet.updatedAt = nowIso(); item.quantity -= 1;
  const response = { pet: publicPet(pet), consumed: foodId, evolved: pet.stage > previousStage };
  writeJsonIdempotency(data, studentId, idempotencyKey, 'pet_feed', response); store.save(); return clone(response);
}

function purchaseDefinition(itemId) {
  if (itemId.startsWith('room:')) return { ...indexes.rooms.get(itemId.slice(5)), itemId, category: 'room_theme', currency: 'coins' };
  const found = indexes.foods.get(itemId) || indexes.wearables.get(itemId) || indexes.furniture.get(itemId);
  return found ? { ...found, itemId: found.id, currency: found.currency || 'coins' } : null;
}

async function purchaseItem(studentId, { itemId, quantity = 1, idempotencyKey }) {
  const definition = purchaseDefinition(itemId);
  if (!definition) throw Object.assign(new Error('Shop item not found'), { status: 404 });
  quantity = Number(quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > (definition.category === 'food' ? 20 : definition.category === 'furniture' ? 10 : 1)) throw Object.assign(new Error('Invalid quantity'), { status: 400 });
  await ensureStudent(studentId);
  if (config.db.mode === 'postgres') return withTransaction(async (client) => {
    if (idempotencyKey) {
      const cached = await client.query(`SELECT Kind AS kind,Response AS response FROM PetIdempotency WHERE ActorID=$1 AND IdempotencyKey=$2`, [studentId, idempotencyKey]);
      if (cached.rows[0]) {
        if (cached.rows[0].kind !== 'shop_purchase') throw Object.assign(new Error('Idempotency key already used'), { status: 409 });
        return cached.rows[0].response;
      }
    }
    const walletResult = await client.query(`SELECT Balance AS balance FROM PetWallets WHERE StudentID=$1 FOR UPDATE`, [studentId]);
    const profileResult = await client.query(`SELECT Stardust AS stardust FROM PetProfiles WHERE StudentID=$1 FOR UPDATE`, [studentId]);
    let balance = Number(walletResult.rows[0].balance); let stardust = Number(profileResult.rows[0].stardust);
    const existing = await client.query(`SELECT Quantity AS quantity FROM PetInventory WHERE StudentID=$1 AND ItemID=$2`, [studentId, itemId]);
    if (definition.category !== 'food' && definition.category !== 'furniture' && existing.rowCount) throw Object.assign(new Error('Item already owned'), { status: 409 });
    const total = Number(definition.price) * quantity;
    if (definition.currency === 'stardust') {
      if (stardust < total) throw Object.assign(new Error('Not enough stardust'), { status: 409 });
      stardust -= total; await client.query(`UPDATE PetProfiles SET Stardust=$2,UpdatedAt=NOW() WHERE StudentID=$1`, [studentId, stardust]);
    } else {
      if (balance < total) throw Object.assign(new Error('Not enough coins'), { status: 409 });
      balance -= total; await client.query(`UPDATE PetWallets SET Balance=$2,UpdatedAt=NOW() WHERE StudentID=$1`, [studentId, balance]);
      await client.query(`INSERT INTO PetCurrencyLedger (TransactionID,StudentID,ActorID,Delta,Kind,IdempotencyKey,Metadata) VALUES ($1,$2,$2,$3,'shop_purchase',$4,$5::jsonb)`, [makeId(), studentId, -total, idempotencyKey || null, JSON.stringify({ itemId, quantity })]);
    }
    await client.query(`INSERT INTO PetInventory (StudentID,ItemID,Quantity) VALUES ($1,$2,$3) ON CONFLICT (StudentID,ItemID) DO UPDATE SET Quantity=PetInventory.Quantity+EXCLUDED.Quantity,UpdatedAt=NOW()`, [studentId, itemId, quantity]);
    const response = { itemId, quantity, balance, stardust };
    if (idempotencyKey) await client.query(`INSERT INTO PetIdempotency (ActorID,IdempotencyKey,Kind,Response) VALUES ($1,$2,'shop_purchase',$3::jsonb)`, [studentId, idempotencyKey, JSON.stringify(response)]);
    return response;
  });
  const data = ensureJsonData();
  const cached = readJsonIdempotency(data, studentId, idempotencyKey, 'shop_purchase'); if (cached) return cached;
  const wallet = data.petWallets.find((row) => row.studentId === studentId); const profile = data.petProfiles.find((row) => row.studentId === studentId);
  const existing = data.petInventory.find((row) => row.studentId === studentId && row.itemId === itemId);
  if (!['food','furniture'].includes(definition.category) && existing) throw Object.assign(new Error('Item already owned'), { status: 409 });
  const total = Number(definition.price) * quantity;
  if (definition.currency === 'stardust') { if (profile.stardust < total) throw Object.assign(new Error('Not enough stardust'), { status: 409 }); profile.stardust -= total; }
  else {
    if (wallet.balance < total) throw Object.assign(new Error('Not enough coins'), { status: 409 }); wallet.balance -= total; wallet.updatedAt = nowIso();
    data.petCurrencyLedger.push({ transactionId: makeId(), studentId, actorId: studentId, delta: -total, kind: 'shop_purchase', idempotencyKey, metadata: { itemId, quantity }, createdAt: nowIso() });
  }
  if (existing) existing.quantity += quantity;
  else data.petInventory.push({ studentId, itemId, quantity });
  const response = { itemId, quantity, balance: wallet.balance, stardust: profile.stardust };
  writeJsonIdempotency(data, studentId, idempotencyKey, 'shop_purchase', response); store.save(); return clone(response);
}

async function setOutfit(studentId, petId, wearableIds) {
  if (!Array.isArray(wearableIds) || wearableIds.length > WEARABLE_SLOTS.length || new Set(wearableIds).size !== wearableIds.length) throw Object.assign(new Error('Invalid outfit'), { status: 400 });
  const definitions = wearableIds.map((id) => indexes.wearables.get(id));
  if (definitions.some((item) => !item) || new Set(definitions.flatMap(wearablePlaces)).size !== definitions.flatMap(wearablePlaces).length) throw Object.assign(new Error('Outfit slots must be unique'), { status: 400 });
  await ensureStudent(studentId);
  // Only species with baked wearable art may be dressed. Undressing stays open for everyone, so a
  // pet that was dressed before its species was closed can still be cleared.
  const dressable = (speciesId) => !wearableIds.length || WEARABLE_PET_IDS.has(speciesId);
  if (config.db.mode === 'postgres') {
    const inventory = await getPool().query(`SELECT ItemID AS "itemId" FROM PetInventory WHERE StudentID=$1 AND Quantity>0 AND ItemID=ANY($2::text[])`, [studentId, wearableIds]);
    if (inventory.rowCount !== wearableIds.length) throw Object.assign(new Error('Wearable not owned'), { status: 409 });
    const species = await getPool().query(`SELECT SpeciesID AS "speciesId" FROM PetInstances WHERE PetID=$1 AND StudentID=$2`, [petId, studentId]);
    if (!species.rowCount) throw Object.assign(new Error('Pet not found'), { status: 404 });
    if (!dressable(species.rows[0].speciesId)) throw Object.assign(new Error('Species cannot wear outfits yet'), { status: 409 });
    const updated = await getPool().query(`UPDATE PetInstances SET EquippedWearables=$3::jsonb,UpdatedAt=NOW() WHERE PetID=$1 AND StudentID=$2`, [petId, studentId, JSON.stringify(wearableIds)]);
    if (!updated.rowCount) throw Object.assign(new Error('Pet not found'), { status: 404 });
  } else {
    const data = ensureJsonData(); const pet = data.petInstances.find((row) => row.petId === petId && row.studentId === studentId);
    if (!pet) throw Object.assign(new Error('Pet not found'), { status: 404 });
    if (!dressable(pet.speciesId)) throw Object.assign(new Error('Species cannot wear outfits yet'), { status: 409 });
    const owned = new Set(data.petInventory.filter((row) => row.studentId === studentId && row.quantity > 0).map((row) => row.itemId));
    if (!wearableIds.every((id) => owned.has(id))) throw Object.assign(new Error('Wearable not owned'), { status: 409 });
    pet.equippedWearables = [...wearableIds]; pet.updatedAt = nowIso(); store.save();
  }
  return { petId, equippedWearables: wearableIds };
}

const { sizedFootprint, SIZE_STEPS } = require('../lib/furniture-sets');

function validatePlacements(placements, inventoryRows) {
  if (!Array.isArray(placements) || placements.length > 80) throw Object.assign(new Error('Room may contain at most 80 items'), { status: 400 });
  const owned = new Map(inventoryRows.map((row) => [row.itemId, Number(row.quantity)]));
  const used = new Map(); const occupied = new Set();
  return placements.map((placement) => {
    const item = indexes.furniture.get(placement.itemId);
    if (!item || !owned.has(item.id)) throw Object.assign(new Error('Furniture not owned'), { status: 409 });
    used.set(item.id, (used.get(item.id) || 0) + 1);
    if (used.get(item.id) > owned.get(item.id)) throw Object.assign(new Error('Too many copies of furniture placed'), { status: 409 });
    const x = Number(placement.x); const y = Number(placement.y); const rotation = Number(placement.rotation) || 0;
    const size = Math.round(Number(placement.size) || 0);
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= ROOM_COLUMNS || y >= ROOM_ROWS
      || size < SIZE_STEPS.min || size > SIZE_STEPS.max || ![0,90,180,270].includes(rotation)) throw Object.assign(new Error('Furniture is outside the room grid'), { status: 400 });
    let [width, height] = sizedFootprint(item.footprint, size); if (rotation === 90 || rotation === 270) [width, height] = [height, width];
    if (x + width > ROOM_COLUMNS || y + height > ROOM_ROWS) throw Object.assign(new Error('Furniture footprint is outside the room grid'), { status: 400 });
    if (item.layer !== 'wall') for (let px = x; px < x + width; px += 1) for (let py = y; py < y + height; py += 1) {
      const key = `${item.layer}:${px}:${py}`; if (occupied.has(key)) throw Object.assign(new Error('Furniture footprints overlap'), { status: 409 }); occupied.add(key);
    }
    return { id: String(placement.id || makeId()), itemId: item.id, x, y, rotation, size, layer: item.layer };
  });
}

async function saveRoom(studentId, { themeId, visibility, placements }) {
  if (!indexes.rooms.has(themeId) || !['private','class'].includes(visibility)) throw Object.assign(new Error('Invalid room settings'), { status: 400 });
  await ensureStudent(studentId);
  if (config.db.mode === 'postgres') {
    const inventory = await getPool().query(`SELECT ItemID AS "itemId",Quantity AS quantity FROM PetInventory WHERE StudentID=$1 AND Quantity>0`, [studentId]);
    if (!inventory.rows.some((row) => row.itemId === `room:${themeId}`)) throw Object.assign(new Error('Room theme not owned'), { status: 409 });
    const clean = validatePlacements(placements, inventory.rows);
    await getPool().query(`UPDATE PetRoomLayouts SET ThemeID=$2,Visibility=$3,Placements=$4::jsonb,UpdatedAt=NOW() WHERE StudentID=$1`, [studentId, themeId, visibility, JSON.stringify(clean)]);
    return { themeId, visibility, placements: clean };
  }
  const data = ensureJsonData(); const inventory = data.petInventory.filter((row) => row.studentId === studentId && row.quantity > 0);
  if (!inventory.some((row) => row.itemId === `room:${themeId}`)) throw Object.assign(new Error('Room theme not owned'), { status: 409 });
  const clean = validatePlacements(placements, inventory); const room = data.petRoomLayouts.find((row) => row.studentId === studentId);
  Object.assign(room, { themeId, visibility, placements: clean, updatedAt: nowIso() }); store.save(); return clone(room);
}

async function getRoomSnapshot(studentId, { create = true } = {}) {
  if (!create) {
    if (config.db.mode === 'postgres') {
      await ensureSchema();
      const exists = await getPool().query(`SELECT 1 FROM PetRoomLayouts WHERE StudentID=$1`, [studentId]);
      if (!exists.rowCount) return null;
    } else if (!ensureJsonData().petRoomLayouts.some((row) => row.studentId === studentId)) return null;
  }
  await ensureStudent(studentId);
  const bootstrap = await getBootstrap(studentId);
  const activePet = bootstrap.pets.find((pet) => pet.id === bootstrap.profile.activePetId) || bootstrap.pets[0] || null;
  return { ownerStudentId: studentId, themeId: bootstrap.room.themeId, visibility: bootstrap.room.visibility, placements: bootstrap.room.placements || [], activePet, reactions: await reactionCounts(studentId) };
}

/** Read the visible room and its active released pet together, using one pool slot per request. */
async function listVisitableRooms(studentIds) {
  const ids = [...new Set(studentIds)];
  if (!ids.length) return [];
  await ensureSchema();

  if (config.db.mode === 'postgres') {
    const { rows } = await getPool().query(`SELECT
      layout.StudentID AS "ownerStudentId", layout.ThemeID AS "themeId", layout.Visibility AS visibility, layout.Placements AS placements,
      row_to_json(active) AS "activePet",
      COALESCE((SELECT json_object_agg(reaction, count) FROM (
        SELECT Reaction AS reaction, COUNT(*)::int AS count
        FROM PetRoomReactions WHERE OwnerStudentID=layout.StudentID GROUP BY Reaction
      ) reactions), '{}'::json) AS reactions
      FROM PetRoomLayouts layout
      LEFT JOIN PetProfiles profile ON profile.StudentID=layout.StudentID
      LEFT JOIN LATERAL (
        SELECT PetID AS "petId",SpeciesID AS "speciesId",XP AS xp,Stage AS stage,DailyXP AS "dailyXp",
          DailyXPDate AS "dailyXpDate",EquippedWearables AS "equippedWearables"
        FROM PetInstances WHERE StudentID=layout.StudentID AND SpeciesID=ANY($2::text[])
        ORDER BY (PetID IS NOT DISTINCT FROM profile.ActivePetID) DESC, CreatedAt
        LIMIT 1
      ) active ON true
      WHERE layout.StudentID=ANY($1::text[]) AND layout.Visibility='class'`, [ids, [...indexes.pets.keys()]]);
    return rows.map(room => ({
      ...room,
      placements: room.placements || [],
      activePet: room.activePet ? publicPet(room.activePet) : null,
    }));
  }

  const data = ensureJsonData();
  const wanted = new Set(ids);
  return data.petRoomLayouts
    .filter((room) => wanted.has(room.studentId) && room.visibility === 'class')
    .map((room) => {
      const profile = data.petProfiles.find((row) => row.studentId === room.studentId);
      const owned = data.petInstances.filter((row) => row.studentId === room.studentId && indexes.pets.has(row.speciesId));
      const active = owned.find((pet) => pet.petId === profile?.activePetId) || owned[0] || null;
      const reactions = {};
      for (const row of data.petRoomReactions.filter((entry) => entry.ownerStudentId === room.studentId)) {
        reactions[row.reaction] = (reactions[row.reaction] || 0) + 1;
      }
      return clone({ ownerStudentId: room.studentId, themeId: room.themeId, visibility: room.visibility, placements: room.placements || [], activePet: active ? publicPet(active) : null, reactions });
    });
}

/** The school name and released active species for students joining the coast. */
/** What a pet is seen in by the coast: only what is still on sale, and only on species it is fitted to. */
const coastOutfit = (speciesId, worn) => (catalog.wearablesPaused || !WEARABLE_PET_IDS.has(speciesId) || !Array.isArray(worn)
  ? [] : worn.filter((id) => indexes.wearables.has(id)).slice(0, WEARABLE_SLOTS.length));

async function coastProfiles(studentIds) {
  if (!studentIds.length) return new Map();
  await ensureSchema();
  if (config.db.mode === 'postgres') {
    const { rows } = await getPool().query(`SELECT u.StudentID AS id, u.Name AS name, active.SpeciesID AS "speciesId", active.EquippedWearables AS outfit
      FROM Users u LEFT JOIN PetProfiles profile ON profile.StudentID=u.StudentID
      JOIN LATERAL (
        SELECT SpeciesID,EquippedWearables FROM PetInstances WHERE StudentID=u.StudentID AND SpeciesID=ANY($2::text[])
        ORDER BY (PetID IS NOT DISTINCT FROM profile.ActivePetID) DESC, CreatedAt
        LIMIT 1
      ) active ON true
      WHERE u.StudentID=ANY($1::text[]) AND u.Role='student'`, [studentIds, [...indexes.pets.keys()]]);
    return new Map(rows.map(({ id, outfit, ...profile }) => [id, { ...profile, outfit: coastOutfit(profile.speciesId, outfit) }]));
  }
  const data = ensureJsonData();
  const wanted = new Set(studentIds);
  const activeByStudent = new Map(data.petProfiles.filter(p => wanted.has(p.studentId)).map(p => [p.studentId, p.activePetId]));
  const pets = new Map();
  for (const pet of data.petInstances) {
    if (!wanted.has(pet.studentId) || !indexes.pets.has(pet.speciesId)) continue;
    if (!pets.has(pet.studentId) || pet.petId === activeByStudent.get(pet.studentId)) pets.set(pet.studentId, pet);
  }
  const profiles = new Map();
  for (const user of data.users) {
    const uid = user.studentid || user.studentId;
    const pet = pets.get(uid);
    if (pet && (user.role || 'student') === 'student') profiles.set(uid, { name: user.name, speciesId: pet.speciesId, outfit: coastOutfit(pet.speciesId, pet.equippedWearables) });
  }
  return profiles;
}

async function reactionCounts(ownerStudentId) {
  if (config.db.mode === 'postgres') {
    const result = await getPool().query(`SELECT Reaction AS reaction,COUNT(*)::int AS count FROM PetRoomReactions WHERE OwnerStudentID=$1 GROUP BY Reaction`, [ownerStudentId]);
    return Object.fromEntries(result.rows.map((row) => [row.reaction, Number(row.count)]));
  }
  const counts = {}; for (const row of ensureJsonData().petRoomReactions.filter((entry) => entry.ownerStudentId === ownerStudentId)) counts[row.reaction] = (counts[row.reaction] || 0) + 1; return counts;
}

async function addReaction(ownerStudentId, visitorStudentId, reaction) {
  if (!catalog.reactions.includes(reaction) || ownerStudentId === visitorStudentId) throw Object.assign(new Error('Invalid reaction'), { status: 400 });
  const day = hkDay();
  if (config.db.mode === 'postgres') await getPool().query(`INSERT INTO PetRoomReactions (OwnerStudentID,VisitorStudentID,ReactionDay,Reaction) VALUES ($1,$2,$3,$4) ON CONFLICT (OwnerStudentID,VisitorStudentID,ReactionDay) DO UPDATE SET Reaction=EXCLUDED.Reaction,UpdatedAt=NOW()`, [ownerStudentId, visitorStudentId, day, reaction]);
  else {
    const data = ensureJsonData(); const existing = data.petRoomReactions.find((row) => row.ownerStudentId === ownerStudentId && row.visitorStudentId === visitorStudentId && row.reactionDay === day);
    if (existing) { existing.reaction = reaction; existing.updatedAt = nowIso(); } else data.petRoomReactions.push({ ownerStudentId, visitorStudentId, reactionDay: day, reaction, updatedAt: nowIso() }); store.save();
  }
  return { reaction, reactions: await reactionCounts(ownerStudentId) };
}



async function walletBalances(studentIds) {
  await ensureSchema();
  if (config.db.mode === 'postgres') {
    const result = await getPool().query(`SELECT StudentID AS "studentId",Balance AS balance FROM PetWallets WHERE StudentID=ANY($1::text[])`, [studentIds]);
    return new Map(result.rows.map((row) => [row.studentId, Number(row.balance)]));
  }
  const rows = ensureJsonData().petWallets.filter((row) => studentIds.includes(row.studentId)); return new Map(rows.map((row) => [row.studentId, Number(row.balance)]));
}

/**
 * What each student's active pet looks like, for anywhere outside this app that wants to draw it.
 *
 * Read-only on purpose. `getBootstrap` would answer the same question, but it creates the student's
 * profile, wallet and starter room on the way past, and a child appearing in another module's
 * player list is not a reason to open a pet account for them. A student with no pet is simply
 * absent from the answer.
 *
 * The artwork is resolved here rather than by the caller: the atlas and the worn layers are
 * catalogue facts, and the release rules that keep a retired item off a pet belong with them.
 */
async function activePetLooks(studentIds) {
  const wanted = [...new Set(studentIds)].filter(Boolean);
  if (!wanted.length) return new Map();
  await ensureSchema();

  let profiles;
  let pets;
  if (config.db.mode === 'postgres') {
    const pool = getPool();
    const [profileRows, petRows] = await Promise.all([
      pool.query(`SELECT StudentID AS "studentId",ActivePetID AS "activePetId" FROM PetProfiles WHERE StudentID=ANY($1::text[])`, [wanted]),
      pool.query(`SELECT PetID AS "petId",StudentID AS "studentId",SpeciesID AS "speciesId",Stage AS stage,EquippedWearables AS "equippedWearables" FROM PetInstances WHERE StudentID=ANY($1::text[])`, [wanted]),
    ]);
    profiles = profileRows.rows;
    pets = petRows.rows;
  } else {
    const data = ensureJsonData();
    profiles = data.petProfiles.filter((row) => wanted.includes(row.studentId));
    pets = data.petInstances.filter((row) => wanted.includes(row.studentId));
  }

  const looks = new Map();
  for (const studentId of wanted) {
    const mine = pets.filter((row) => (row.studentId || row.studentid) === studentId).map(publicPet)
      .filter((pet) => indexes.pets.has(pet.speciesId));
    if (!mine.length) continue;
    const activeId = profiles.find((row) => row.studentId === studentId)?.activePetId;
    const pet = mine.find((row) => row.id === activeId) || mine[0];
    const definition = indexes.pets.get(pet.speciesId);
    const displayStage = PET_DISPLAY_STAGE;
    const atlas = definition?.atlas?.[displayStage - 1];
    if (!atlas) continue;
    // Only the pieces this species has a fitted redraw for. One without is not drawn at all rather
    // than pinned on at a guess, which is the same rule the pet's own room follows.
    const layers = pet.equippedWearables
      .map((itemId) => catalog.redrawnWearables[`${pet.speciesId}:${displayStage}:${itemId}`])
      .filter((entry) => entry?.patch)
      .map((entry) => entry.patch);
    looks.set(studentId, { speciesId: pet.speciesId, stage: displayStage, atlas, layers });
  }
  return looks;
}

async function grantCoins(actorId, studentIds, amount, { note = '', idempotencyKey } = {}) {
  const uniqueIds = [...new Set(studentIds)].sort();
  if (!uniqueIds.length || !Number.isInteger(amount) || amount === 0 || amount < -10000 || amount > 10000 || !idempotencyKey) throw Object.assign(new Error('Invalid coin adjustment request'), { status: 400 });
  // Finish schema initialization before borrowing a transaction connection.
  // Otherwise a full pool of first-time grants could wait on schema work that
  // itself needs another connection from that same pool.
  if (config.db.mode === 'postgres') await ensureSchema();
  if (config.db.mode === 'postgres') return withTransaction(async (client) => {
    // Serialize replays before any wallet changes. Concurrent requests with the
    // same key return the first committed response, even if its HTTP reply was lost.
    await client.query(`SELECT pg_advisory_xact_lock(hashtextextended($1,0))`, [`${actorId}:${idempotencyKey}`]);
    const cached = await client.query(`SELECT Response AS response FROM PetIdempotency WHERE ActorID=$1 AND IdempotencyKey=$2`, [actorId, idempotencyKey]); if (cached.rows[0]) return cached.rows[0].response;
    const missing = uniqueIds.filter(id => !provisionedStudents.has(id));
    if (missing.length) await client.query(`WITH ids AS (SELECT unnest($1::text[]) AS id),
      profile AS (INSERT INTO PetProfiles(StudentID) SELECT id FROM ids ORDER BY id ON CONFLICT DO NOTHING),
      wallet AS (INSERT INTO PetWallets(StudentID) SELECT id FROM ids ORDER BY id ON CONFLICT DO NOTHING),
      layout AS (INSERT INTO PetRoomLayouts(StudentID,Placements) SELECT id,$2::jsonb FROM ids ORDER BY id ON CONFLICT DO NOTHING)
      INSERT INTO PetInventory(StudentID,ItemID,Quantity)
      SELECT r."studentId",r."itemId",1 FROM jsonb_to_recordset($3::jsonb) AS r("studentId" text,"itemId" text)
      ORDER BY r."studentId",r."itemId" ON CONFLICT DO NOTHING`,
      [missing, JSON.stringify(starterPlacements()), JSON.stringify(missing.flatMap(id => starterInventoryRows(id).map(row => ({ studentId: id, itemId: row.itemId }))))]);
    const locked = await client.query(
      `SELECT StudentID AS "studentId", Balance AS balance
       FROM PetWallets WHERE StudentID=ANY($1::text[])
       ORDER BY StudentID FOR UPDATE`,
      [uniqueIds],
    );
    const insufficient = locked.rows
      .filter((row) => Number(row.balance) + amount < 0)
      .map((row) => String(row.studentId));
    if (insufficient.length) throw Object.assign(new Error('部分學生的金幣餘額不足，未有扣除任何金幣。'), { status: 409, insufficientStudentIds: insufficient });
    if (locked.rows.length !== uniqueIds.length) throw Object.assign(new Error('學生帳戶已變更，未有調整任何金幣。'), { status: 409 });
    const batchId = makeId(); const balances = [];
    const updated = await client.query(`UPDATE PetWallets SET Balance=Balance+$2,UpdatedAt=NOW() WHERE StudentID=ANY($1::text[]) RETURNING StudentID AS "studentId",Balance AS balance`, [uniqueIds, amount]);
    const byId = new Map(updated.rows.map(row => [row.studentId, Number(row.balance)]));
    for (const studentId of uniqueIds) balances.push({ studentId, balance: byId.get(studentId) });
    await client.query(`INSERT INTO PetCurrencyLedger(TransactionID,StudentID,ActorID,Delta,Kind,BatchID,Note,Metadata)
      SELECT gen_random_uuid(),id,$2,$3,'teacher_grant',$4,$5,$6::jsonb FROM unnest($1::text[]) AS id`,
      [uniqueIds,actorId,amount,batchId,String(note).slice(0,240),JSON.stringify({idempotencyKey,action:amount<0?'deduction':'grant'})]);
    const response = { batchId, count: uniqueIds.length, amount, total: amount * uniqueIds.length, action: amount < 0 ? 'deduction' : 'grant', balances };
    await client.query(`INSERT INTO PetIdempotency (ActorID,IdempotencyKey,Kind,Response) VALUES ($1,$2,'teacher_grant',$3::jsonb)`, [actorId, idempotencyKey, JSON.stringify(response)]); return response;
  });
  let data = ensureJsonData(); const cached = readJsonIdempotency(data, actorId, idempotencyKey, 'teacher_grant'); if (cached) return cached;
  for (const studentId of uniqueIds) await ensureStudent(studentId);
  data = ensureJsonData();
  const insufficient = uniqueIds.filter((studentId) => {
    const wallet = data.petWallets.find((row) => row.studentId === studentId);
    return !wallet || Number(wallet.balance) + amount < 0;
  });
  if (insufficient.length) throw Object.assign(new Error('部分學生的金幣餘額不足，未有扣除任何金幣。'), { status: 409, insufficientStudentIds: insufficient });
  const batchId = makeId(); const balances = [];
  for (const studentId of uniqueIds) {
    const wallet = data.petWallets.find((row) => row.studentId === studentId); wallet.balance += amount; wallet.updatedAt = nowIso(); balances.push({ studentId, balance: wallet.balance });
    data.petCurrencyLedger.push({ transactionId: makeId(), studentId, actorId, delta: amount, kind: 'teacher_grant', batchId, note: String(note).slice(0,240), metadata: { idempotencyKey, action: amount < 0 ? 'deduction' : 'grant' }, createdAt: nowIso() });
  }
  const response = { batchId, count: uniqueIds.length, amount, total: amount * uniqueIds.length, action: amount < 0 ? 'deduction' : 'grant', balances }; writeJsonIdempotency(data, actorId, idempotencyKey, 'teacher_grant', response); store.save(); return clone(response);
}

async function listUnseenTeacherGrants(studentId) {
  await ensureStudent(studentId);
  if (config.db.mode === 'postgres') {
    const { rows } = await getPool().query(
      `SELECT TransactionID AS "transactionId", ActorID AS "actorId", Delta AS amount,
              Note AS reason, CreatedAt AS "createdAt"
       FROM PetCurrencyLedger
       WHERE StudentID=$1 AND Kind='teacher_grant' AND SeenAt IS NULL
       ORDER BY CreatedAt ASC, TransactionID ASC
       LIMIT 100`,
      [studentId],
    );
    return rows.map((row) => ({ ...row, amount: Number(row.amount), reason: String(row.reason || '') }));
  }
  return ensureJsonData().petCurrencyLedger
    .filter((row) => row.studentId === studentId && row.kind === 'teacher_grant' && !row.seenAt)
    .sort((left, right) => String(left.createdAt || '').localeCompare(String(right.createdAt || '')) || String(left.transactionId).localeCompare(String(right.transactionId)))
    .slice(0, 100)
    .map((row) => ({
      transactionId: row.transactionId,
      actorId: row.actorId || null,
      amount: Number(row.delta),
      reason: String(row.note || ''),
      createdAt: row.createdAt,
    }));
}

async function acknowledgeTeacherGrants(studentId, transactionIds) {
  const ids = [...new Set((Array.isArray(transactionIds) ? transactionIds : []).map(String).filter(Boolean))].slice(0, 100);
  if (!ids.length) return { count: 0 };
  await ensureStudent(studentId);
  if (config.db.mode === 'postgres') {
    const result = await getPool().query(
      `UPDATE PetCurrencyLedger SET SeenAt=NOW()
       WHERE StudentID=$1 AND Kind='teacher_grant' AND SeenAt IS NULL
         AND TransactionID::text=ANY($2::text[])`,
      [studentId, ids],
    );
    return { count: result.rowCount || 0 };
  }
  const data = ensureJsonData();
  const wanted = new Set(ids); let count = 0; const seenAt = nowIso();
  for (const row of data.petCurrencyLedger) {
    if (row.studentId === studentId && row.kind === 'teacher_grant' && !row.seenAt && wanted.has(String(row.transactionId))) {
      row.seenAt = seenAt; count += 1;
    }
  }
  if (count) store.save();
  return { count };
}

// Ownership differs per table, so a single blanket predicate is wrong. In particular
// PetCurrencyLedger.actorId is the *teacher* who issued a grant: matching on it would delete
// the grant history of every student that teacher ever paid. Postgres does not do that
// (ActorID carries no foreign key, so those rows survive the cascade) and neither do we —
// a grant record belongs to the student who received it.
function purgeJsonStudent(studentId) {
  const data = ensureJsonData();
  if (Array.isArray(data.petRealVouchers)) data.petRealVouchers = data.petRealVouchers.filter(row => row.studentId !== studentId);
  if (Array.isArray(data.petParkProgress)) data.petParkProgress = data.petParkProgress.filter(row => row.studentId !== studentId);
  const ownedByStudentId = ['petProfiles', 'petWallets', 'petCurrencyLedger', 'petInstances', 'petInventory', 'petRoomLayouts', 'petCoinPusherPlays', 'petCoinPusherPayouts', 'petArcadePrizes', 'petBrawlRuns', 'petBrawlProgress', 'petBrawlDailyRewards', 'petBrawlRanks'];
  for (const key of ownedByStudentId) data[key] = data[key].filter((row) => row.studentId !== studentId);
  // Idempotency records are namespaced by the actor that created them.
  data.petIdempotency = data.petIdempotency.filter((row) => row.actorId !== studentId);
  // Reactions are a two-sided relationship; remove the row from either side.
  data.petRoomReactions = data.petRoomReactions.filter((row) => row.ownerStudentId !== studentId && row.visitorStudentId !== studentId);
  store.save();
}

async function grantUnlimitedMoney(studentId, amount = 999999) {
  await ensureStudent(studentId);
  if (config.db.mode === 'postgres') {
    const pool = getPool();
    await pool.query(`UPDATE PetWallets SET Balance=$2, UpdatedAt=NOW() WHERE StudentID=$1`, [studentId, amount]);
    await pool.query(`UPDATE PetProfiles SET Stardust=$2, UpdatedAt=NOW() WHERE StudentID=$1`, [studentId, amount]);
  } else {
    const data = ensureJsonData();
    const wallet = data.petWallets.find((row) => row.studentId === studentId);
    if (wallet) { wallet.balance = amount; wallet.updatedAt = nowIso(); }
    const profile = data.petProfiles.find((row) => row.studentId === studentId);
    if (profile) { profile.stardust = amount; profile.updatedAt = nowIso(); }
    store.save();
  }
  return { balance: amount, stardust: amount };
}

module.exports = {
  ensureSchema, ensureStudent, getBootstrap, coastProfiles, hatchStarter, purchaseEgg, activatePet, feedPet,
  playCoinPusher, payoutCoinPusher, purchaseItem, setOutfit, saveRoom, getRoomSnapshot, listVisitableRooms, addReaction,
  getCoinPusherSettings, updateCoinPusherSettings,
  walletBalances, activePetLooks, grantCoins, listUnseenTeacherGrants, acknowledgeTeacherGrants,
  grantUnlimitedMoney, purgeJsonStudent,
  hkDay, chooseRarity, chooseSpecies, stageForXp, validatePlacements,
};
