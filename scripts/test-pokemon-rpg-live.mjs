#!/usr/bin/env node
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const bcrypt = require('bcryptjs');

const tempDir = await mkdtemp(path.join(tmpdir(), 'buio-pokemon-rpg-'));
const dbFile = path.join(tempDir, 'fixture-db.json');
const port = Number(process.env.POKEMON_RPG_TEST_PORT || 3179);
const base = `http://127.0.0.1:${port}`;
const qaDir = path.resolve(process.env.POKEMON_RPG_QA_DIR || 'artifacts/pokemon-rpg-qa');
await mkdir(qaDir, { recursive: true });

await writeFile(
  dbFile,
  JSON.stringify(
    {
      users: [
        {
          studentid: 'S001',
          name: '星輝測試生',
          role: 'student',
          passwordhash: bcrypt.hashSync('123456', 4),
          classname: 'P5',
          classno: 1,
          chinesegroup: '',
          englishgroup: '',
          mathgroup: '',
          language: 'zh-HK',
        },
      ],
      studentStats: [],
      questionLogs: [],
      _logId: 0,
    },
    null,
    2
  )
);

const server = spawn(process.execPath, ['server.js'], {
  cwd: path.resolve('.'),
  env: {
    ...process.env,
    PORT: String(port),
    BUIO_JSON_DB_FILE: dbFile,
    SUPABASE_DB_URL: '',
    DATABASE_URL: '',
    NODE_ENV: 'development',
    GOOGLE_API_KEY: '',
    GOOGLE_CREDENTIALS_JSON: '',
    GOOGLE_APPLICATION_CREDENTIALS: '',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let serverOutput = '';
server.stdout.on('data', (c) => { serverOutput += c; });
server.stderr.on('data', (c) => { serverOutput += c; });

async function waitForServer() {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(`${base}/health/live`);
      if (r.ok) return;
    } catch {}
    await new Promise((res) => setTimeout(res, 120));
  }
  throw new Error(`Server failed to start on port ${port}:\n${serverOutput}`);
}

let browser;
try {
  await waitForServer();
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const pageErrors = [];
  const consoleErrors = [];
  const failedAssets = [];
  let loggedIn = false;

  page.on('pageerror', (err) => {
    console.error('PAGE ERROR:', err.message);
    pageErrors.push(err.message);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      console.error('CONSOLE ERROR:', msg.text());
      if (loggedIn) consoleErrors.push(msg.text());
    }
  });
  page.on('response', (res) => {
    const url = res.url();
    if (loggedIn && res.status() >= 400 && !url.includes('favicon')) {
      failedAssets.push(`${res.status()} ${url}`);
    }
  });

  async function captureResponsive(surface) {
    for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(180);
      if (surface === 'battle') {
        const layout = await page.evaluate(() => window.__POKEMON_RPG__.renderer._getBattleLayout());
        assert.ok(layout.stage.bottom-layout.stage.top >= 110, 'Mobile battle needs a visible arena between HUD panels');
        for (const side of ['player','enemy']) {
          assert.ok(layout[`${side}Y`]-layout[`${side}Size`] >= layout.stage.top && layout[`${side}Y`] <= layout.stage.bottom,
            `${side} Pokémon must fit entirely inside the unobscured battle stage`);
        }
        for (const command of ['skills','normal-attack','capture','items','switch','escape']) {
          const box = await page.getByTestId(`cmd-${command}`).boundingBox();
          assert.ok(box && box.x >= 0 && box.y >= 0 && box.x+box.width <= viewport.width && box.y+box.height <= viewport.height,
            `Battle ${command} must fit viewport ${viewport.width}x${viewport.height}`);
          assert.ok(box.height >= 44, `Battle ${command} needs at least a 44px hit area`);
        }
      }
      await page.screenshot({ path: path.join(qaDir, `${surface}-${viewport.width}x${viewport.height}.png`), animations: 'disabled' });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(100);
  }

  // 1. Login via BuiO Portal & verify Starlight Pokémon Chronicles module card
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await page.fill('#userIdInput', 'S001');
  await page.fill('#passwordInput', '123456');
  await page.click('#loginForm button[type="submit"]');
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(500);

  const moduleBtn = page.locator('[data-open-module="pokemon-rpg"]');
  await moduleBtn.waitFor({ state: 'visible', timeout: 10000 });
  loggedIn = true;
  await page.waitForTimeout(200);
  await moduleBtn.scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(qaDir, 'live-01-portal-card.png') });

  // Navigate to /pokemon-rpg
  await Promise.all([
    page.waitForURL('**/pokemon-rpg', { timeout: 10000 }),
    moduleBtn.click(),
  ]);

  // 2. Title Screen
  await page.locator('[data-testid="title-screen"]').waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(qaDir, 'live-02-title-screen.png') });

  // 3. Character & Starter Creation
  await page.click('[data-testid="start-adventure-btn"]');
  await page.locator('[data-testid="creation-screen"]').waitFor({ state: 'visible' });

  await page.click('[data-testid="avatar-option-azure"]');
  await page.click('[data-testid="starter-option-charmander"]');
  await page.fill('[data-testid="trainer-name-input"]', '小智');
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(qaDir, 'live-03-character-creation.png') });
  await captureResponsive('creation');

  await page.click('[data-testid="confirm-creation-btn"]');
  await page.locator('[data-testid="overworld-hud"]').waitFor({ state: 'visible' });

  // Dismiss Professor Hibiscus initial welcome dialogue
  await page.locator('[data-testid="dialogue-overlay"]').waitFor({ state: 'visible' });
  for (let i = 0; i < 3; i++) {
    await page.click('[data-testid="dialogue-next-btn"]');
    await page.waitForTimeout(100);
  }
  await page.locator('[data-testid="dialogue-overlay"]').waitFor({ state: 'hidden' });

  // Exercise the installed Azure atlas through real movement input, including
  // all eight frames and the authored resting pose after releasing each key.
  const hasAzureAtlas=await page.evaluate(() => Boolean(window.__POKEMON_RPG__.renderer._getTrainerOverworldSprite('azure','down',false)?.overhaul));
  if(!hasAzureAtlas) console.log('Azure animation replacement is absent; gait acceptance remains pending.');
  if(hasAzureAtlas) {
  await page.evaluate(() => {
    const r=window.__POKEMON_RPG__.renderer;
    r._walkFramesSeen={};
    const original=r._getTrainerOverworldSprite;
    r._getTrainerOverworldSprite=function(id,facing,moving) {
      const frame=original.call(this,id,facing,moving);
      if(id==='azure' && moving && frame?.overhaul) {
        (this._walkFramesSeen[facing] ??= new Set()).add(frame.sx);
      }
      return frame;
    };
  });
  for(const [facing,key] of [['down','s'],['up','w'],['left','a'],['right','d']]) {
    await page.evaluate(() => {
      const g=window.__POKEMON_RPG__;
      g.save.position={zone:'dawnleaf',x:0,z:10,facing:'down'};
      g.clickTarget=null;g.syncRendererWithSave(true);
    });
    await page.keyboard.down(key);
    await page.waitForTimeout(1100);
    await page.screenshot({path:path.join(qaDir,`azure-walk-${facing}.png`)});
    await page.keyboard.up(key);
    await page.waitForTimeout(100);
    const frames=await page.evaluate(facing => {
      const g=window.__POKEMON_RPG__,r=g.renderer;
      return {seen:r._walkFramesSeen[facing]?.size || 0,
        resting:r._getTrainerOverworldSprite('azure',facing,false).sx,
        moving:g.isMoving};
    },facing);
    assert.equal(frames.seen,8,`Azure ${facing} movement must consume all eight authored frames`);
    assert.equal(frames.resting,512,'Stopped Azure uses the authored passing/rest pose');
    assert.equal(frames.moving,false,'Releasing movement returns to the resting pose');
  }
  }

  // 4. Walk to Professor Hibiscus & advance Main Story Quest Stage 0 -> 1
  await page.evaluate(() => {
    const g = window.__POKEMON_RPG__;
    g.save.position.x = -7.5;
    g.save.position.z = 0.6;
    g.renderUI(true);
  });
  await page.waitForTimeout(250);
  await page.locator('[data-testid="interact-nearby-btn"]').click();
  await page.locator('[data-testid="dialogue-overlay"]').waitFor({ state: 'visible' });
  await page.screenshot({ path: path.join(qaDir, 'live-04-npc-dialogue.png') });
  for (let i = 0; i < 3; i++) {
    await page.click('[data-testid="dialogue-next-btn"]');
    await page.waitForTimeout(80);
  }
  const questStageAfterProf = await page.evaluate(() => window.__POKEMON_RPG__.save.questStage);
  assert.equal(questStageAfterProf, 1, 'Talking to Professor Hibiscus must advance questStage to 1');

  // 5. Visit Merchant Adam's Shop & buy Poké Balls + Potions with Gold
  await page.evaluate(() => {
    const g = window.__POKEMON_RPG__;
    g.save.gold = 5500; // grant enough test gold to buy Master Balls & Great Balls
    g.save.position.x = 7.8;
    g.save.position.z = 0.2;
    g.renderUI(true);
  });
  await page.waitForTimeout(200);
  await page.click('[data-testid="interact-nearby-btn"]');
  await page.locator('[data-testid="shop-modal"]').waitFor({ state: 'visible' });
  await page.click('[data-testid="buy-1-greatball"]');
  await page.click('[data-testid="buy-1-masterball"]');
  await page.click('[data-testid="buy-1-potion"]');
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(qaDir, 'live-05-shop-modal.png') });
  await captureResponsive('shop');

  const afterShop = await page.evaluate(() => ({
    gold: window.__POKEMON_RPG__.save.gold,
    greatball: window.__POKEMON_RPG__.save.inventory.greatball,
    masterball: window.__POKEMON_RPG__.save.inventory.masterball,
  }));
  assert.equal(afterShop.gold, 5500 - 280 - 4200 - 70);
  assert.equal(afterShop.masterball, 1);
  await page.click('[data-testid="close-modal-btn"]');

  // 6. Test Cross Gate Portal Gate: Walk to East Gate in Dawnleaf Town -> Teleport to Emerald Breeze Meadow!
  await page.evaluate(() => {
    const g = window.__POKEMON_RPG__;
    g.save.position.zone = 'dawnleaf';
    g.save.position.x = 22.8;
    g.save.position.z = 0.0;
    g.syncRendererWithSave(true);
    g.renderUI(true);
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(qaDir, 'live-06a-portal-gate.png') });

  // Walk into the gate portal circle (move right toward x: 23.5)
  await page.keyboard.down('d');
  await page.waitForTimeout(250);
  await page.keyboard.up('d');
  await page.waitForTimeout(300);

  const zoneAfterPortal = await page.evaluate(() => window.__POKEMON_RPG__.save.position.zone);
  assert.equal(zoneAfterPortal, 'meadow', 'Walking into Portal Gate must teleport to target realm');

  // Move into Emerald Breeze Meadow Tall Grass & enter Turn-Based Wild Battle
  await page.evaluate(() => {
    const g = window.__POKEMON_RPG__;
    g.save.position.zone = 'meadow';
    g.save.position.x = 6.5;
    g.save.position.z = -6.5;
    g.syncRendererWithSave(true);
    g.renderUI(true);
  });
  // Simulate walking with keyboard D key
  await page.keyboard.down('d');
  await page.waitForTimeout(350);
  await page.keyboard.up('d');

  // If random roll didn't fire during 350ms, click the tall-grass search button
  const alreadyInBattle = await page.evaluate(() => window.__POKEMON_RPG__.screen === 'battle');
  if (!alreadyInBattle) {
    await page.click('[data-testid="search-wild-btn"]');
  }

  await page.locator('[data-testid="battle-hud"]').waitFor({ state: 'visible' });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(qaDir, 'live-06-battle-stage.png') });
  await captureResponsive('battle');

  // Prevent wild enemy from getting 1-shot so we can test Skill MP + Normal Attack + Capture in one battle!
  await page.evaluate(() => {
    const b = window.__POKEMON_RPG__.battle;
    b.enemyMon.maxHp = 500;
    b.enemyMon.hp = 500;
    b.enemyMon.spd = 1;
    b.playerMon.maxHp = 500;
    b.playerMon.hp = 500;
    b.playerMon.status = null;
    window.__POKEMON_RPG__.renderUI(true);
  });

  const mpBeforeSkill = await page.evaluate(() => window.__POKEMON_RPG__.battle.playerMon.mp);
  // Cast elemental Skill (Ember 火花) -> costs MP
  await page.click('[data-testid="cmd-skills"]');
  await page.click('[data-testid="battle-skill-ember"]');
  await page.waitForFunction(() => window.__POKEMON_RPG__.battle && !window.__POKEMON_RPG__.battle.busy, null, { timeout: 8000 });

  const afterSkill = await page.evaluate(() => {
    window.__POKEMON_RPG__.battle.playerMon.status = null;
    return {
      mp: window.__POKEMON_RPG__.battle.playerMon.mp,
      enemyHp: window.__POKEMON_RPG__.battle.enemyMon.hp,
    };
  });
  assert.ok(afterSkill.mp < mpBeforeSkill, 'Using a skill must consume MP');
  assert.ok(afterSkill.enemyHp < 500, 'Skill must deal damage to wild enemy');

  // Use Normal Attack (普攻) -> costs 0 MP & recovers MP
  await page.click('[data-testid="cmd-normal-attack"]');
  await page.waitForFunction(() => window.__POKEMON_RPG__.battle && !window.__POKEMON_RPG__.battle.busy, null, { timeout: 8000 });
  const mpAfterNormal = await page.evaluate(() => window.__POKEMON_RPG__.battle.playerMon.mp);
  assert.ok(mpAfterNormal > afterSkill.mp, 'Normal Attack must cost 0 MP and recover MP');

  // Open Capture drawer & verify higher ball tier displays higher Catch Rate %
  await page.click('[data-testid="cmd-capture"]');
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(qaDir, 'live-07-capture-drawer.png') });

  const rates = await page.evaluate(() => ({
    poke: parseInt(document.querySelector('[data-testid="catch-rate-pokeball"]').textContent, 10),
    great: parseInt(document.querySelector('[data-testid="catch-rate-greatball"]').textContent, 10),
    master: parseInt(document.querySelector('[data-testid="catch-rate-masterball"]').textContent, 10),
  }));
  assert.ok(rates.great >= rates.poke, `Great Ball rate (${rates.great}%) must be >= Poké Ball rate (${rates.poke}%)`);
  assert.equal(rates.master, 100, 'Master Ball must show 100% catch rate');

  // Throw Master Ball to deterministically verify 3D capture animation + Caught Showcase + Auto-Follower!
  await page.click('[data-testid="battle-ball-masterball"]');
  await page.locator('[data-testid="caught-showcase-modal"]').waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(qaDir, 'live-08-caught-showcase.png') });
  await page.click('[data-testid="caught-confirm-btn"]');

  // 7. Catch / add a 3rd & 4th Pokémon so we verify 3 Following Pokémon + Follower Swapping!
  await page.evaluate(() => {
    const g = window.__POKEMON_RPG__;
    const baseMon = JSON.parse(JSON.stringify(g.save.party[0]));
    const p3 = { ...baseMon, uid: 'mon_test_pikachu', speciesId: 'pikachu', nickname: '', level: 7 };
    const p4 = { ...baseMon, uid: 'mon_test_lapras', speciesId: 'lapras', nickname: '', level: 9 };
    g.save.party.push(p3, p4);
    g.save.followers.push('mon_test_pikachu');
    g.syncRendererWithSave(false);
    g.renderUI(true);
  });

  // Walk right so the 3 followers form a visible diagonal parade behind the Trainer!
  await page.keyboard.down('d');
  await page.waitForTimeout(650);
  await page.keyboard.up('d');
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(qaDir, 'live-09-three-followers-parade.png') });

  const followersBeforeSwap = await page.evaluate(() => window.__POKEMON_RPG__.save.followers.length);
  assert.equal(followersBeforeSwap, 3, 'Up to 3 Pokémon must follow behind the Trainer');

  // Open Team & Followers modal and swap Lapras into the 3-Pokémon following parade!
  await page.click('[data-testid="open-team-btn"]');
  await page.locator('[data-testid="team-modal"]').waitFor({ state: 'visible' });
  await page.click('[data-testid="toggle-follower-mon_test_lapras"]');
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(qaDir, 'live-10-team-followers-modal.png') });
  await captureResponsive('team');

  const followersAfterSwap = await page.evaluate(() => [...window.__POKEMON_RPG__.save.followers]);
  assert.equal(followersAfterSwap.length, 3);
  assert.ok(followersAfterSwap.includes('mon_test_lapras'), 'Swapped Pokémon must now be in the 3-follower list');
  await page.click('[data-testid="close-modal-btn"]');

  // 8. Overworld Backpack Healing (restore HP on map using Potion)
  const starterUid = await page.evaluate(() => {
    const m = window.__POKEMON_RPG__.save.party[0];
    m.hp = Math.max(1, m.maxHp - 35);
    m.mp = Math.max(1, m.maxMp - 20);
    window.__POKEMON_RPG__.renderUI(true);
    return m.uid;
  });

  await page.click('[data-testid="open-bag-btn"]');
  await page.locator('[data-testid="bag-modal"]').waitFor({ state: 'visible' });
  await page.click('[data-testid="bag-item-potion"]');
  await page.click(`[data-testid="apply-item-${starterUid}"]`);
  const hpAfterBag = await page.evaluate(() => window.__POKEMON_RPG__.save.party[0].hp);
  const maxHpStarter = await page.evaluate(() => window.__POKEMON_RPG__.save.party[0].maxHp);
  assert.equal(hpAfterBag, maxHpStarter, 'Using Potion from Overworld Backpack must restore Pokémon HP');
  await page.click('[data-testid="close-modal-btn"]');

  // 9. Hospital Gold Healing (restore both HP & MP for Gold)
  await page.evaluate(() => {
    const g = window.__POKEMON_RPG__;
    g.save.party[0].hp = 12;
    g.save.party[0].mp = 4;
    g.save.position.zone = 'dawnleaf';
    g.save.position.x = 0;
    g.save.position.z = -1.6;
    g.syncRendererWithSave(true);
    g.renderUI(true);
  });
  await page.waitForTimeout(250);
  const goldBeforeHospital = await page.evaluate(() => window.__POKEMON_RPG__.save.gold);
  await page.click('[data-testid="interact-nearby-btn"]');
  await page.locator('[data-testid="hospital-modal"]').waitFor({ state: 'visible' });
  await page.screenshot({ path: path.join(qaDir, 'live-11-hospital-modal.png') });
  await captureResponsive('hospital');

  await page.click('[data-testid="hospital-heal-btn"]');
  await page.waitForTimeout(300);

  const afterHospital = await page.evaluate(() => ({
    gold: window.__POKEMON_RPG__.save.gold,
    hp: window.__POKEMON_RPG__.save.party[0].hp,
    maxHp: window.__POKEMON_RPG__.save.party[0].maxHp,
    mp: window.__POKEMON_RPG__.save.party[0].mp,
    maxMp: window.__POKEMON_RPG__.save.party[0].maxMp,
  }));
  assert.ok(afterHospital.gold < goldBeforeHospital, 'Hospital healing must cost Gold');
  assert.equal(afterHospital.hp, afterHospital.maxHp, 'Hospital must restore 100% HP');
  assert.equal(afterHospital.mp, afterHospital.maxMp, 'Hospital must restore 100% MP');
  await page.click('[data-testid="close-modal-btn"]');

  // 10. Reload page and verify server save persistence
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('[data-testid="existing-save-card"]').waitFor({ state: 'visible' });
  await page.click('[data-testid="continue-game-btn"]');
  await page.locator('[data-testid="overworld-hud"]').waitFor({ state: 'visible' });

  const persisted = await page.evaluate(() => ({
    name: window.__POKEMON_RPG__.save.trainer.name,
    partyLen: window.__POKEMON_RPG__.save.party.length,
    followersLen: window.__POKEMON_RPG__.save.followers.length,
    questStage: window.__POKEMON_RPG__.save.questStage,
  }));
  assert.equal(persisted.name, '小智');
  assert.equal(persisted.partyLen, 4);
  assert.equal(persisted.followersLen, 3);
  assert.equal(persisted.questStage, 1);

  // 11. Open Pokédex modal & verify rich split showcase
  await page.click('[data-testid="open-pokedex-btn"]');
  await page.locator('[data-testid="pokedex-modal"]').waitFor({ state: 'visible' });
  await page.click('[data-testid="dex-card-charmander"]');
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(qaDir, 'live-12-pokedex-caught.png') });
  await captureResponsive('pokedex');
  await page.click('[data-testid="dex-card-pikachu"]');
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(qaDir, 'live-12-pokedex-modal.png') });
  await page.click('[data-testid="close-modal-btn"]');

  // 12. Interact with Follower Pokémon & verify companion dialogue & affection
  await page.click('[data-testid="follower-slot-0"]');
  await page.locator('[data-testid="dialogue-overlay"]').waitFor({ state: 'visible' });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(qaDir, 'live-13-companion-dialogue.png') });
  await page.click('[data-testid="dialogue-choice-pet"]');
  await page.waitForTimeout(300);

  // The redesigned exploration menu must work via keyboard and touch, and
  // must hold the player still while the field journal is open.
  await page.keyboard.press('Escape');
  await page.locator('[data-testid="expedition-menu"]').waitFor({ state: 'visible' });
  await page.screenshot({ path: path.join(qaDir, 'live-14-expedition-menu-desktop.png'), animations: 'disabled' });
  const menuPosBefore = await page.evaluate(() => ({ ...window.__POKEMON_RPG__.save.position }));
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(180);
  await page.keyboard.up('ArrowRight');
  const menuPosAfter = await page.evaluate(() => ({ ...window.__POKEMON_RPG__.save.position }));
  assert.deepEqual(menuPosAfter, menuPosBefore, 'Opening the journal must block world movement');
  await page.click('[data-testid="teleport-town-btn"]');
  await page.locator('[data-testid="expedition-menu"]').waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => window.__POKEMON_RPG__.save.position.zone), 'dawnleaf');
  await page.click('[data-testid="open-map-btn"]');
  await page.locator('[data-testid="map-modal"]').waitFor({ state: 'visible' });
  const atlasPosition=await page.evaluate(()=>({...window.__POKEMON_RPG__.save.position}));
  for(const zone of ['dawnleaf','meadow','coast','canyon','twilight']) {
    await page.click(`[data-action="select-map-zone"][data-zone-id="${zone}"]`);
    assert.equal(await page.evaluate(()=>window.__POKEMON_RPG__.modal.zoneId),zone);
    await page.screenshot({path:path.join(qaDir,`atlas-${zone}.png`)});
  }
  assert.deepEqual(await page.evaluate(()=>window.__POKEMON_RPG__.save.position),atlasPosition,'Consulting another map does not teleport the player');
  await captureResponsive('atlas');
  await page.keyboard.press('Escape');

  for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(600);
    const label = `${viewport.width}x${viewport.height}`;
    await page.screenshot({ path: path.join(qaDir, `live-15-world-${label}.png`) });
    await page.click('[data-testid="open-expedition-menu-btn"]');
    await page.locator('[data-testid="expedition-menu"]').waitFor({ state: 'visible' });
    await page.screenshot({ path: path.join(qaDir, `live-16-menu-${label}.png`), animations: 'disabled' });
    await page.click('[data-testid="close-modal-btn"]');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    assert.equal(overflow, false, `No horizontal page overflow at ${label}`);
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  // A resolved KO must remain visible through the spell's hit frame; HP may
  // already be zero, but the sprite and damage text follow the visual timeline.
  await page.evaluate(() => {
    const g=window.__POKEMON_RPG__;
    g.save.party[0].hp=g.save.party[0].maxHp;
    g.save.party[0].mp=g.save.party[0].maxMp;
    // Keep this timing fixture player-first; a faster random captured species
    // could otherwise leave its prior turn's damage number on screen.
    const enemy={...g.save.party[1],uid:'visual-ko-fixture',hp:1,maxHp:60,def:1,spd:1,level:1};
    g.startBattle({enemyTeam:[enemy]});
  });
  await page.click('[data-testid="cmd-skills"]');
  await page.click('[data-testid="battle-skill-ember"]');
  await page.waitForFunction(() => Boolean(window.__POKEMON_RPG__.renderer.battleState.fainting.enemy));
  await page.evaluate(() => cancelAnimationFrame(window.__POKEMON_RPG__._rafId));
  await page.waitForTimeout(1100);
  assert.equal(await page.evaluate(() => window.__POKEMON_RPG__.screen),'battle',
    'A paused renderer must not advance to victory before the spell finishes');
  const preImpact=await page.evaluate(() => {
    const r=window.__POKEMON_RPG__.renderer,b=r.battleState;
    return {hp:b.enemyMon.hp,opacity:r._getFaintOpacity('enemy'),numbers:b.damageNumbers.length};
  });
  assert.equal(preImpact.hp,0);
  assert.equal(preImpact.opacity,1,'A KO target stays visible before impact');
  assert.equal(preImpact.numbers,0,'Damage text is not shown before the authored hit frame');
  assert.match(await page.getByTestId('enemy-hp-text').innerText(),/^1\s*\/\s*60$/,
    'Presented HP stays unchanged while the projectile travels');
  await page.screenshot({path:path.join(qaDir,'fire-ko-before-impact.png')});
  await page.evaluate(() => {
    const g=window.__POKEMON_RPG__;
    g._lastFrameTime=performance.now();g.loop();
  });
  await page.waitForFunction(() => window.__POKEMON_RPG__.renderer.battleState.damageNumbers.some(n=>n.text.startsWith('-')));
  assert.match(await page.getByTestId('enemy-hp-text').innerText(),/^0\s*\/\s*60$/,
    'Presented HP changes with the impact');
  await page.screenshot({path:path.join(qaDir,'fire-ko-impact.png')});
  await page.waitForFunction(() => window.__POKEMON_RPG__.screen==='world',null,{timeout:8000});

  for (const zone of ['dawnleaf', 'meadow', 'coast', 'canyon', 'twilight']) {
    await page.evaluate((zone) => {
      const g = window.__POKEMON_RPG__;
      g.save.position = { zone, x: 4, z: 6, facing: 'down' };
      g.clickTarget = null;
      g.syncRendererWithSave(true);
      g.clearFeedback();
      g.renderUI(true);
    }, zone);
    await page.waitForTimeout(750);
    await page.screenshot({ path: path.join(qaDir, `world-${zone}-trial.png`), animations: 'disabled' });
    const views={dawnleaf:[[0,-2],[18,0],[-16,-30],[4,31]],meadow:[[-11,12],[15,2],[18,-33],[24,31]],coast:[[14,16],[-35,-10],[-12,-35]],canyon:[[0,15],[-39,3],[32,2]],twilight:[[12,-10],[4,-10],[0,-39],[0,35]]};
    for(let i=0;i<views[zone].length;i++) {
      await page.evaluate(([x,z])=>{
        const g=window.__POKEMON_RPG__;g.save.position.x=x;g.save.position.z=z;
        g.syncRendererWithSave(true);g.renderUI(true);
      },views[zone][i]);
      await page.waitForTimeout(450);
      await page.screenshot({path:path.join(qaDir,`world-${zone}-view-${i+2}.png`),animations:'disabled'});
    }
  }

  assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);
  assert.deepEqual(consoleErrors, [], `Unexpected console errors: ${consoleErrors.join('; ')}`);
  assert.deepEqual(failedAssets, [], `Unexpected HTTP asset failures: ${failedAssets.join('; ')}`);

  console.log('Gameplay and UI interaction checks passed. Visual art acceptance is a separate critic gate.');
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill('SIGTERM');
  await rm(tempDir, { recursive: true, force: true }).catch(() => {});
}
