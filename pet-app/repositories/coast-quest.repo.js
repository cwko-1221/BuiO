'use strict';

const { randomUUID } = require('node:crypto');
const config = require('../../config');
const store = require('../../db/jsonStore');
const { getPool, withTransaction } = require('../../math-app/db/database');
const petRepo = require('./pet.repo');
const access = require('./access-lock.repo');

const DAILY_REWARD_CAP = 6;
const REWARD_TABLE = {
  low: { coins: 10, xp: 12 },
  mid: { coins: 12, xp: 15 },
  high: { coins: 15, xp: 18 },
};
// Hands-on quests that change the town for the whole class until the day is over.
const DEEDS = new Set(['paint', 'treasure', 'planting', 'stones', 'circuit', 'cargo', 'recycle', 'planets', 'braziers', 'foodchain', 'bearings', 'sundial', 'orchard', 'diving', 'pearls', 'reef', 'sails', 'silk', 'starChart', 'tides']);
const VALID_TYPES = new Set(['bakery', 'postman', 'lantern', ...DEEDS]);
// Words a class must spell in one day to light the harbour lighthouse.
const CLASS_LIGHT_GOAL = 20;

let schemaReady;
async function ensureSchema() {
  await petRepo.ensureSchema();
  if (config.db.mode === 'postgres') {
    schemaReady ??= getPool().query(`
      CREATE TABLE IF NOT EXISTS PetCoastDailyRewards (
        StudentID VARCHAR(20) NOT NULL REFERENCES Users(StudentID) ON DELETE CASCADE,
        RewardDay VARCHAR(10) NOT NULL,
        CompletedCount INTEGER NOT NULL DEFAULT 0 CHECK (CompletedCount >= 0),
        BakeryCount INTEGER NOT NULL DEFAULT 0 CHECK (BakeryCount >= 0),
        PostmanCount INTEGER NOT NULL DEFAULT 0 CHECK (PostmanCount >= 0),
        UpdatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (StudentID, RewardDay)
      );
      ALTER TABLE PetCoastDailyRewards ADD COLUMN IF NOT EXISTS LanternCount INTEGER NOT NULL DEFAULT 0 CHECK (LanternCount >= 0);
      ALTER TABLE PetCoastDailyRewards ADD COLUMN IF NOT EXISTS Deeds JSONB NOT NULL DEFAULT '{}'::jsonb;
      CREATE TABLE IF NOT EXISTS PetCoastQuestReceipts (
        StudentID VARCHAR(20) NOT NULL REFERENCES Users(StudentID) ON DELETE CASCADE,
        IdempotencyKey VARCHAR(120) NOT NULL,
        Response JSONB NOT NULL,
        CreatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (StudentID, IdempotencyKey)
      );
    `).catch((err) => { schemaReady = null; throw err; });
    await schemaReady;
  } else {
    const data = store.load();
    data.petCoastDailyRewards ??= [];
    data.petCoastQuestReceipts ??= [];
  }
}

async function classLights(studentId) {
  await ensureSchema();
  const ids = await access.classmateIds(studentId), day = petRepo.hkDay();
  let count;
  if (config.db.mode === 'postgres') {
    count = Number((await getPool().query(
      'SELECT COALESCE(SUM(LanternCount), 0) AS lights FROM PetCoastDailyRewards WHERE RewardDay=$1 AND StudentID = ANY($2::varchar[])', [day, ids],
    )).rows[0].lights);
  } else {
    const inClass = new Set(ids);
    count = store.load().petCoastDailyRewards.filter(r => r.day === day && inClass.has(r.studentId)).reduce((sum, r) => sum + (r.lantern || 0), 0);
  }
  return { count, goal: CLASS_LIGHT_GOAL };
}

/** What the class has done for the town today, as { deed: times }. */
async function classDeeds(studentId) {
  await ensureSchema();
  const ids = await access.classmateIds(studentId), day = petRepo.hkDay(), total = {};
  const rows = config.db.mode === 'postgres'
    ? (await getPool().query("SELECT Deeds AS deeds FROM PetCoastDailyRewards WHERE RewardDay=$1 AND StudentID = ANY($2::varchar[]) AND Deeds <> '{}'::jsonb", [day, ids])).rows
    : store.load().petCoastDailyRewards.filter(r => r.day === day && ids.includes(r.studentId));
  for (const { deeds } of rows) for (const [deed, times] of Object.entries(deeds || {})) if (DEEDS.has(deed)) total[deed] = (total[deed] || 0) + Number(times || 0);
  return total;
}

async function getDailyStatus(studentId) {
  await petRepo.ensureStudent(studentId);
  await ensureSchema();
  const day = petRepo.hkDay();
  if (config.db.mode === 'postgres') {
    const row = (await getPool().query(
      'SELECT CompletedCount AS "completed", BakeryCount AS "bakery", PostmanCount AS "postman", LanternCount AS "lantern", Deeds AS "deeds" FROM PetCoastDailyRewards WHERE StudentID=$1 AND RewardDay=$2',
      [studentId, day],
    )).rows[0];
    const completed = Number(row?.completed || 0);
    return {
      day,
      cap: DAILY_REWARD_CAP,
      completed,
      remaining: Math.max(0, DAILY_REWARD_CAP - completed),
      bakery: Number(row?.bakery || 0),
      postman: Number(row?.postman || 0),
      lantern: Number(row?.lantern || 0),
      deeds: row?.deeds || {},
    };
  }
  const data = store.load();
  const row = data.petCoastDailyRewards.find((r) => r.studentId === studentId && r.day === day);
  const completed = Number(row?.completed || 0);
  return {
    day,
    cap: DAILY_REWARD_CAP,
    completed,
    remaining: Math.max(0, DAILY_REWARD_CAP - completed),
    bakery: Number(row?.bakery || 0),
    postman: Number(row?.postman || 0),
    lantern: Number(row?.lantern || 0),
    deeds: { ...row?.deeds },
  };
}

async function completeQuest(studentId, { questType, difficulty = 'mid', petId = '', idempotencyKey = '' } = {}) {
  if (!VALID_TYPES.has(questType)) {
    throw Object.assign(new Error('不支援的小鎮任務類型。'), { status: 400 });
  }
  const diff = REWARD_TABLE[difficulty] ? difficulty : 'mid';
  const key = String(idempotencyKey || '').trim().slice(0, 120);
  if (!key) {
    throw Object.assign(new Error('缺少防重複提交識別碼。'), { status: 400 });
  }

  await petRepo.ensureStudent(studentId);
  await ensureSchema();
  const day = petRepo.hkDay();
  const baseReward = REWARD_TABLE[diff];

  if (config.db.mode === 'postgres') {
    return withTransaction(async (client) => {
      const existing = (await client.query(
        'SELECT Response AS response FROM PetCoastQuestReceipts WHERE StudentID=$1 AND IdempotencyKey=$2',
        [studentId, key],
      )).rows[0];
      if (existing) return existing.response;

      const wallet = (await client.query(
        'SELECT Balance AS balance FROM PetWallets WHERE StudentID=$1 FOR UPDATE',
        [studentId],
      )).rows[0];
      const dailyRow = (await client.query(
        'SELECT CompletedCount AS completed, BakeryCount AS bakery, PostmanCount AS postman, LanternCount AS lantern, Deeds AS deeds FROM PetCoastDailyRewards WHERE StudentID=$1 AND RewardDay=$2 FOR UPDATE',
        [studentId, day],
      )).rows[0];
      const completed = Number(dailyRow?.completed || 0);
      const bakery = Number(dailyRow?.bakery || 0);
      const postman = Number(dailyRow?.postman || 0);
      const rewarded = completed < DAILY_REWARD_CAP;

      let balance = Number(wallet?.balance || 0);
      let coinsGranted = 0;
      let xpGranted = 0;
      let evolved = false;

      if (rewarded) {
        coinsGranted = baseReward.coins;
        balance += coinsGranted;
        await client.query('UPDATE PetWallets SET Balance=$2, UpdatedAt=NOW() WHERE StudentID=$1', [studentId, balance]);
        await client.query(
          `INSERT INTO PetCurrencyLedger (TransactionID, StudentID, ActorID, Delta, Kind, IdempotencyKey, Metadata)
           VALUES ($1, $2, $2, $3, 'coast_quest', $4, $5::jsonb)`,
          [randomUUID(), studentId, coinsGranted, `coast:${key}`, JSON.stringify({ questType, difficulty: diff })],
        );

        const pets = (await client.query(
          `SELECT PetID AS "petId", XP AS xp, Stage AS stage, DailyXP AS "dailyXp", DailyXPDate AS "dailyXpDate"
           FROM PetInstances WHERE StudentID=$1 ORDER BY CreatedAt FOR UPDATE`,
          [studentId],
        )).rows;
        const targetPet = (petId && pets.find((p) => p.petId === petId)) || pets[0];
        if (targetPet) {
          const usedToday = targetPet.dailyXpDate === day ? Number(targetPet.dailyXp) : 0;
          xpGranted = Math.min(baseReward.xp, Math.max(0, 100 - usedToday));
          if (xpGranted > 0) {
            const nextXp = Number(targetPet.xp) + xpGranted;
            const nextStage = petRepo.stageForXp(nextXp);
            evolved = nextStage > Number(targetPet.stage);
            await client.query(
              'UPDATE PetInstances SET XP=$3, Stage=$4, DailyXP=$5, DailyXPDate=$6, UpdatedAt=NOW() WHERE StudentID=$1 AND PetID=$2',
              [studentId, targetPet.petId, nextXp, nextStage, usedToday + xpGranted, day],
            );
          }
        }
      }

      const nextCompleted = completed + (rewarded ? 1 : 0);
      const nextBakery = bakery + (questType === 'bakery' ? 1 : 0);
      const nextPostman = postman + (questType === 'postman' ? 1 : 0);
      const nextLantern = Number(dailyRow?.lantern || 0) + (questType === 'lantern' ? 1 : 0);
      const nextDeeds = { ...dailyRow?.deeds };
      if (DEEDS.has(questType)) nextDeeds[questType] = Number(nextDeeds[questType] || 0) + 1;
      await client.query(
        `INSERT INTO PetCoastDailyRewards (StudentID, RewardDay, CompletedCount, BakeryCount, PostmanCount, LanternCount, Deeds, UpdatedAt)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, NOW())
         ON CONFLICT (StudentID, RewardDay) DO UPDATE
         SET CompletedCount=EXCLUDED.CompletedCount, BakeryCount=EXCLUDED.BakeryCount, PostmanCount=EXCLUDED.PostmanCount, LanternCount=EXCLUDED.LanternCount, Deeds=EXCLUDED.Deeds, UpdatedAt=NOW()`,
        [studentId, day, nextCompleted, nextBakery, nextPostman, nextLantern, JSON.stringify(nextDeeds)],
      );

      const response = {
        questType,
        difficulty: diff,
        rewarded,
        coins: coinsGranted,
        xp: xpGranted,
        evolved,
        balance,
        daily: {
          day,
          cap: DAILY_REWARD_CAP,
          completed: nextCompleted,
          remaining: Math.max(0, DAILY_REWARD_CAP - nextCompleted),
          bakery: nextBakery,
          postman: nextPostman,
          lantern: nextLantern,
          deeds: nextDeeds,
        },
      };
      await client.query(
        'INSERT INTO PetCoastQuestReceipts (StudentID, IdempotencyKey, Response) VALUES ($1, $2, $3::jsonb)',
        [studentId, key, JSON.stringify(response)],
      );
      return response;
    });
  }

  // JSON fallback mode (local dev / preview)
  const data = store.load();
  const prev = data.petCoastQuestReceipts.find((r) => r.studentId === studentId && r.key === key);
  if (prev) return JSON.parse(JSON.stringify(prev.response));

  let dailyRow = data.petCoastDailyRewards.find((r) => r.studentId === studentId && r.day === day);
  if (!dailyRow) {
    dailyRow = { studentId, day, completed: 0, bakery: 0, postman: 0, lantern: 0 };
    data.petCoastDailyRewards.push(dailyRow);
  }
  const rewarded = dailyRow.completed < DAILY_REWARD_CAP;
  const wallet = data.petWallets.find((w) => w.studentId === studentId);
  let coinsGranted = 0;
  let xpGranted = 0;
  let evolved = false;
  const now = new Date().toISOString();

  if (rewarded) {
    coinsGranted = baseReward.coins;
    if (wallet) {
      wallet.balance += coinsGranted;
      wallet.updatedAt = now;
    }
    data.petCurrencyLedger.push({
      transactionId: randomUUID(),
      studentId,
      actorId: studentId,
      delta: coinsGranted,
      kind: 'coast_quest',
      idempotencyKey: `coast:${key}`,
      metadata: { questType, difficulty: diff },
      createdAt: now,
    });
    const pets = data.petInstances.filter((p) => p.studentId === studentId);
    const targetPet = (petId && pets.find((p) => p.petId === petId)) || pets[0];
    if (targetPet) {
      const usedToday = targetPet.dailyXpDate === day ? Number(targetPet.dailyXp || 0) : 0;
      xpGranted = Math.min(baseReward.xp, Math.max(0, 100 - usedToday));
      if (xpGranted > 0) {
        const prevStage = Number(targetPet.stage || 1);
        targetPet.xp = Number(targetPet.xp || 0) + xpGranted;
        targetPet.stage = petRepo.stageForXp(targetPet.xp);
        targetPet.dailyXp = usedToday + xpGranted;
        targetPet.dailyXpDate = day;
        targetPet.updatedAt = now;
        evolved = targetPet.stage > prevStage;
      }
    }
    dailyRow.completed += 1;
  }
  if (questType === 'bakery') dailyRow.bakery += 1;
  if (questType === 'postman') dailyRow.postman += 1;
  if (questType === 'lantern') dailyRow.lantern = (dailyRow.lantern || 0) + 1;
  if (DEEDS.has(questType)) (dailyRow.deeds ??= {})[questType] = (dailyRow.deeds[questType] || 0) + 1;

  const response = {
    questType,
    difficulty: diff,
    rewarded,
    coins: coinsGranted,
    xp: xpGranted,
    evolved,
    balance: wallet ? wallet.balance : 0,
    daily: {
      day,
      cap: DAILY_REWARD_CAP,
      completed: dailyRow.completed,
      remaining: Math.max(0, DAILY_REWARD_CAP - dailyRow.completed),
      bakery: dailyRow.bakery,
      postman: dailyRow.postman,
      lantern: dailyRow.lantern || 0,
      deeds: { ...dailyRow.deeds },
    },
  };
  data.petCoastQuestReceipts.push({ studentId, key, response, createdAt: now });
  if (data.petCoastQuestReceipts.length > 500) data.petCoastQuestReceipts.splice(0, data.petCoastQuestReceipts.length - 500);
  store.save();
  return JSON.parse(JSON.stringify(response));
}

module.exports = { getDailyStatus, classLights, classDeeds, DEEDS, completeQuest, DAILY_REWARD_CAP };
