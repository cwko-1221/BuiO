import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import sharp from 'sharp';

const tempDir = await fs.mkdtemp(path.join(os.tmpdir(),'buio-pet-test-'));
process.env.BUIO_JSON_DB_FILE = path.join(tempDir,'db.json');
delete process.env.SUPABASE_DB_URL;
await fs.writeFile(process.env.BUIO_JSON_DB_FILE,JSON.stringify({
  users:[
    {studentId:'S001',name:'學生一',role:'student'},
    {studentId:'S002',name:'學生二',role:'student'},
    {studentId:'S003',name:'未進入學生',role:'student'},
    {studentId:'S004',name:'禰豆子測試學生',role:'student'},
    {studentId:'S005',name:'配件測試學生',role:'student'},
    {studentId:'T001',name:'老師',role:'teacher'},
  ],studentStats:[],questionLogs:[],_logId:0,
},null,2));

const require = createRequire(import.meta.url);
const { catalog } = require('../pet-app/lib/catalog.js');
const repo = require('../pet-app/repositories/pet.repo.js');
const store = require('../db/jsonStore.js');
const pass = (label) => console.log(`✓ ${label}`);
const PREMIUM_PET_IDS = [
  'nezuko-kamado', 'dragon-ball-goku', 'crayon-shin-chan', 'doraemon',
  'hello-kitty', 'argentina-number-10', 'portugal-number-7', 'pikachu',
  'dragon-ball-frieza', 'one-piece-luffy', 'spy-family-anya', 'one-punch-saitama', 'naruto-uzumaki',
  'monchhichi',
  'dynasty-warriors-zhao-yun', 'sword-art-online-kirito',
  'gundam-rx-78-2',
];
const FIXED_RIG_PET_IDS = new Set(['pikachu','dragon-ball-frieza','one-piece-luffy',
  'spy-family-anya','one-punch-saitama','naruto-uzumaki','monchhichi',
  'dynasty-warriors-zhao-yun','sword-art-online-kirito','gundam-rx-78-2']);
const EXPECTED_PET_IDS = [
  'starpatch-cat', 'cloud-ear-dog', 'golden-retriever-dog', 'pudding-pig',
  'crescent-rabbit', 'bubble-otter', 'mossback-turtle', 'spark-hamster',
  'leaftail-fox', 'snowfeather-penguin', 'thunderhorn-goat', 'coral-seal',
  'sunny-golden-retriever', 'rosy-pig', 'butterfly-fairy', 'demon-warrior', 'fantasy-dragon', 'ice-dragon', 'executive-suit', 'circus-clown',
  'angelic-warrior', 'anime-fox-girl', 'wooden-humanoid', 'skeleton-warrior', 'mystic-hooded',
  ...PREMIUM_PET_IDS,
];

assert.deepEqual(catalog.pets.map((pet)=>pet.id),EXPECTED_PET_IDS);
assert.equal(catalog.pets.flatMap((pet)=>pet.art).length,EXPECTED_PET_IDS.length*4);
assert.equal(catalog.rooms.length,10);
assert.equal(catalog.foods.length,12);
assert.deepEqual(catalog.wearables.map((item)=>item.id),['01','02','13','14','04','05','06','15','16','07','08','17','09','10','18','11','12','19','20'].map((id)=>`gear-${id}`));
assert.equal(catalog.furniture.length,124);
assert.equal(new Set(catalog.furniture.map(item=>item.id)).size,124);
for (const item of catalog.furniture) {
  assert.match(item.art, /^\/pet\/assets\//);
  await fs.access(path.join('pet-app/dist', item.art.slice('/pet/'.length).split('?')[0]));
}
assert.equal(new Set(catalog.pets.map((pet)=>pet.id)).size,EXPECTED_PET_IDS.length);
for(const petId of PREMIUM_PET_IDS) {
  assert.equal(catalog.pets.find((pet)=>pet.id===petId).directPrice,9999,`${petId} premium price`);
  assert.equal(catalog.wearablePetIds.includes(petId),false,`${petId} outfit system stays closed`);
}
for(const petId of ['butterfly-fairy','demon-warrior','fantasy-dragon','ice-dragon','executive-suit','circus-clown','angelic-warrior','anime-fox-girl','wooden-humanoid','skeleton-warrior','mystic-hooded']) {
  const pet=catalog.pets.find((item)=>item.id===petId);
  assert.deepEqual([pet.rarity,pet.directPrice],['epic',4800],petId);
}
assert.deepEqual(catalog.evolutionThresholds,[0,400,1100,2100]);
assert.deepEqual(catalog.egg.odds,{common:1,rare:0,epic:0});
assert.equal(catalog.egg.pityAt,0);
for(const group of [catalog.pets,catalog.rooms,catalog.foods,catalog.wearables,catalog.furniture]) {
  for(const item of group) {
    const values = item.names?.['zh-HK'] || item.name?.['zh-HK'];
    assert.ok(values && (Array.isArray(values) ? values.every(Boolean) : true));
    assert.ok(!JSON.stringify(item).includes('\uFFFD'));
  }
}
pass('catalogue counts, evolution rules and bilingual content');

const artRoot=path.resolve('pet-app/public/assets/art');
for(const pet of catalog.pets) for(const publicPath of pet.art) {
  const file=path.join(artRoot,publicPath.split('?')[0].split('/art/')[1]); const metadata=await sharp(file).metadata();
  assert.equal(metadata.width,640); assert.equal(metadata.height,640); assert.equal(metadata.hasAlpha,true);
}
for(const room of catalog.rooms) {
  const metadata=await sharp(path.join(artRoot,room.art.split('?')[0].split('/art/')[1])).metadata();
  assert.equal(metadata.width,1600); assert.equal(metadata.height,900);
  const backdrop=await sharp(path.join(artRoot,room.backdrop.split('?')[0].split('/art/')[1])).metadata();
  assert.equal(backdrop.width,2048); assert.equal(backdrop.height,2048);
}

assert.equal((await fs.readdir(path.join(artRoot,'items'))).filter((name)=>name.endsWith('.webp')).length,15);
const assetManifest=JSON.parse(await fs.readFile(path.join(artRoot,'manifest.json'),'utf8'));
const spriteManifest=JSON.parse(await fs.readFile(path.join(artRoot,'sprites/manifest.json'),'utf8'));
// One atlas per species per stage, laid out as poses: a row per direction the creature is drawn
// facing, plus a row of one-off poses that only read from the front. Importing a pet sheet
// rewrites this manifest, so it describes the art that is actually there.
assert.deepEqual(spriteManifest.directions,['front','right','back'],'the atlas rows are no longer the directions the game plays');
assert.equal(spriteManifest.columns*spriteManifest.rows,20,'an atlas is five poses across and four down');
assert.ok(spriteManifest.clips.length>=6,'the manifest carries no clips for the game to play');
for(const clip of spriteManifest.clips) {
  assert.ok(clip.frames.length&&clip.frames.every((frame)=>Number.isInteger(frame)&&frame>=0&&frame<spriteManifest.columns*spriteManifest.rows),
    `clip ${clip.name}/${clip.facing} points outside the atlas`);
}
// 4096 is the smallest MAX_TEXTURE_SIZE still in the field; above it the sheet cannot be
// uploaded and the pet does not render at all, which is worse than loading slowly.
assert.ok(spriteManifest.frameWidth*spriteManifest.columns<=4096,`atlas too wide for older tablets`);
assert.ok(spriteManifest.frameHeight*spriteManifest.rows<=4096,`atlas too tall for older tablets`);
for(const petId of PREMIUM_PET_IDS) {
  const layout=spriteManifest.petLayouts?.[petId];
  assert.ok(layout,`${petId} must publish its premium animation layout`);
  assert.equal(layout.columns,8,`${petId} uses eight cells per row`);
  assert.equal(layout.rows,5,`${petId} separates walk, idle and special poses`);
  assert.equal(layout.fps,10,`${petId} uses the premium walk playback rate`);
  const walk=layout.clips.filter((clip)=>clip.name==='walk');
  assert.equal(walk.length,3,`${petId} has front, side and back walk clips`);
  assert.ok(walk.every((clip)=>new Set(clip.frames).size===8),`${petId} walk clips need eight gait phases`);
  const idle=layout.clips.filter((clip)=>clip.name==='idle');
  assert.equal(idle.length,1,`${petId} uses one coherent front idle set`);
  assert.deepEqual(idle[0].frames,[24,25,26,27,28,29,30,31],`${petId} keeps all idle phases`);
  assert.deepEqual(idle[0].durations,[900,100,700,0,0,0,100,500],`${petId} keeps natural blink pauses`);
  assert.deepEqual(layout.clips.find((clip)=>clip.name==='sleep')?.frames,[34],`${petId} keeps its sleep pose`);
  assert.equal(catalog.animationByPet?.[petId]?.columns,8,`bootstrap exposes ${petId} premium layout`);
}
// Every atlas the catalogue names is the size the manifest says a frame grid should be, and
// keeps its alpha — a pet drawn on an opaque square would show its own tile over the floor.
const atlasWidth=spriteManifest.frameWidth*spriteManifest.columns;
const atlasHeight=spriteManifest.frameHeight*spriteManifest.rows;
// Only the creatures whose pose sheets are in: one manifest describes the layout of every
// atlas, so the rest are published unplayable and fall back to their still art.
const animated=catalog.pets.filter((pet)=>pet.animated);
const atlases=animated.flatMap((pet)=>pet.atlas||[]).filter(Boolean);
assert.equal(atlases.length,animated.length*4,'an animated species needs an atlas for each of its four stages');
for(const sheet of atlases){
  const petId=sheet.match(/\/([^/]+)-[1-4]-atlas-/)?.[1] ?? '';
  const layout=spriteManifest.petLayouts?.[petId] ?? spriteManifest;
  const atlasWidth=layout.frameWidth*layout.columns;
  const atlasHeight=layout.frameHeight*layout.rows;
  const metadata=await sharp(path.join(artRoot,sheet.split('?')[0].split('/art/')[1])).metadata();
  assert.equal(metadata.width,atlasWidth,`${sheet} width`);
  assert.equal(metadata.height,atlasHeight,`${sheet} height`);
  assert.equal(metadata.hasAlpha,true,`${sheet} lost its transparency`);
}

// Premium atlases share a fixed coordinate system. Clearance catches neighbour leakage,
// upper-body drift catches the "sliding picture" look, and the lower-body hashes ensure that
// an eight-frame clip contains real footwork rather than eight facial variations.
for(const petId of PREMIUM_PET_IDS) {
  const pet=catalog.pets.find((entry)=>entry.id===petId);
  const atlas=path.join(artRoot,pet.atlas[0].split('?')[0].split('/art/')[1]);
  for(const [facing,row] of [['front',0],['right',1],['back',2]]) {
    const hashes=new Set(),lowerHashes=new Set(),centres=[],bottoms=[];
    for(let column=0;column<8;column+=1) {
      const frame=await sharp(atlas).extract({left:column*160,top:row*160,width:160,height:160})
        .ensureAlpha().raw().toBuffer({resolveWithObject:true});
      const {data,info}=frame; let left=160,right=-1,top=160,bottom=-1;
      for(let y=0;y<160;y+=1) for(let x=0;x<160;x+=1) {
        if(data[(y*160+x)*info.channels+3]<=16) continue;
        left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      }
      assert.ok(right>=left,`${petId} ${facing} frame ${column+1} is empty`);
      assert.ok(Math.min(left,top,159-right,159-bottom)>=3,
        `${petId} ${facing} frame ${column+1} reaches a neighbouring cell`);
      let weightedX=0,weight=0;const upperLimit=Math.floor(top+(bottom-top+1)*.68);
      for(let y=top;y<=upperLimit;y+=1) for(let x=left;x<=right;x+=1) {
        const alpha=data[(y*160+x)*info.channels+3];if(alpha<=16) continue;
        weightedX+=x*alpha;weight+=alpha;
      }
      centres.push(weightedX/weight);bottoms.push(bottom);
      hashes.add(createHash('sha256').update(data).digest('hex'));
      const lower=Buffer.alloc(160*48);
      for(let y=112;y<160;y+=1) for(let x=0;x<160;x+=1) {
        lower[(y-112)*160+x]=data[(y*160+x)*info.channels+3]>32?1:0;
      }
      lowerHashes.add(createHash('sha256').update(lower).digest('hex'));
    }
    assert.equal(hashes.size,8,`${petId} ${facing} walk contains duplicate stills`);
    assert.ok(lowerHashes.size>=4,`${petId} ${facing} walk lacks lower-body gait variation`);
    assert.ok(Math.max(...centres)-Math.min(...centres)<4,`${petId} ${facing} upper body drifts sideways`);
    assert.ok(Math.max(...bottoms)-Math.min(...bottoms)<=6,`${petId} ${facing} bounces too far vertically`);
    assert.ok(bottoms[1]>bottoms[0]&&bottoms[3]<bottoms[0]
      &&bottoms[5]>bottoms[4]&&bottoms[7]<bottoms[4],
    `${petId} ${facing} does not follow contact/down/pass/up timing`);
  }

  const idleHashes=new Set(),idleCentres=[],idleBottoms=[],idleHeights=[];
  const idleBootAreas=[],idleBootWidths=[],idleHeadWidths=[];
  for(let column=0;column<8;column+=1) {
    const frame=await sharp(atlas).extract({left:column*160,top:3*160,width:160,height:160})
      .ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const {data,info}=frame;let left=160,right=-1,top=160,bottom=-1,weightedX=0,weight=0;
    for(let y=0;y<160;y+=1) for(let x=0;x<160;x+=1) {
      const alpha=data[(y*160+x)*info.channels+3];if(alpha<=16) continue;
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
    const upperLimit=Math.floor(top+(bottom-top+1)*.7);
    for(let y=top;y<=upperLimit;y+=1) for(let x=left;x<=right;x+=1) {
      const alpha=data[(y*160+x)*info.channels+3];if(alpha<=16) continue;
      weightedX+=x*alpha;weight+=alpha;
    }
    idleCentres.push(weightedX/weight);idleBottoms.push(bottom);idleHeights.push(bottom-top+1);
    idleHashes.add(createHash('sha256').update(data).digest('hex'));
    // Equal total heights alone can hide a truncated pose that was enlarged afterwards.
    // Argentina's old row split removed the boots from 24-27 but still passed that check.
    if(petId==='argentina-number-10' || FIXED_RIG_PET_IDS.has(petId)) {
      let bootArea=0,bootWidth=0,headWidth=0;
      for(let y=top;y<=bottom;y+=1) {
        let rowWidth=0;
        for(let x=left;x<=right;x+=1) if(data[(y*160+x)*info.channels+3]>16) rowWidth+=1;
        if(y>=bottom-9) {bootArea+=rowWidth;bootWidth=Math.max(bootWidth,rowWidth);}
        if(y<top+(bottom-top+1)*.35) headWidth=Math.max(headWidth,rowWidth);
      }
      idleBootAreas.push(bootArea);idleBootWidths.push(bootWidth);idleHeadWidths.push(headWidth);
    }
  }
  assert.ok(idleHashes.size>=6,`${petId} idle lacks a breathe/blink progression`);
  assert.ok(Math.max(...idleCentres)-Math.min(...idleCentres)<4,`${petId} idle sways sideways`);
  assert.equal(Math.max(...idleBottoms)-Math.min(...idleBottoms),0,`${petId} idle feet move vertically`);
  assert.ok(Math.max(...idleHeights)-Math.min(...idleHeights)<=3,`${petId} idle changes character scale`);
  if(petId==='argentina-number-10' || FIXED_RIG_PET_IDS.has(petId)) {
    assert.ok(Math.max(...idleBootAreas)/Math.min(...idleBootAreas)<=1.2,
      `${petId} idle loses boot pixels between frames: ${idleBootAreas}`);
    assert.ok(Math.max(...idleBootWidths)-Math.min(...idleBootWidths)<=3,
      `${petId} idle changes footwear silhouette: ${idleBootWidths}`);
    assert.ok(Math.max(...idleHeadWidths)-Math.min(...idleHeadWidths)<=2,
      `${petId} idle changes head/body proportions: ${idleHeadWidths}`);
  }
}
pass('premium eight-phase walks and idle cycles preserve clearance, gait and locked baselines');
const redrawManifest=JSON.parse(await fs.readFile(path.join(artRoot,'outfit-atlases/manifest.json'),'utf8'));
const releasedPetIds=new Set(catalog.pets.map((pet)=>pet.id));
const releasedWearableIds=new Set(catalog.wearables.map((item)=>item.id));
// The flat redraws were retired with the outfits they belonged to; only a piece still on sale may publish one.
assert.deepEqual(catalog.redrawnWearables,Object.fromEntries(Object.entries(redrawManifest.modular||{}).filter(([key])=>releasedWearableIds.has(key.split(':')[2]))),
  'bootstrap redraw catalogue differs from its manifest');
for(const [key,url] of Object.entries(catalog.outfitAtlases)){
  const match=/^([^:]+):([1-4]):([^:]+)$/.exec(key);
  assert.ok(match,`${key} is not a valid complete-outfit key`);
  const [,petId,,signature]=match;
  const ids=signature.split('+');
  assert.ok(releasedPetIds.has(petId),`${key} exposes a withdrawn pet`);
  assert.ok(ids.length<=5&&new Set(ids).size===ids.length,`${key} has an invalid outfit signature`);
  assert.ok(ids.every((id)=>releasedWearableIds.has(id)&&!id.startsWith('aura-')),`${key} contains a non-physical or unknown item`);
  assert.equal(typeof url,'string',`${key} has no atlas URL`);
}
for(const [key,layers] of Object.entries(catalog.redrawnWearables)){
  assert.match(key,/^[a-z0-9-]+:[1-4]:(?:head|face|neck|back)-\d{2}$/);
  assert.ok(['head','face','neck','back'].includes(layers.slot),`${key} has an invalid redraw slot`);
  assert.ok(layers.patch||layers.front||layers.rear,`${key} publishes no visible redraw layer`);
  for(const url of [layers.patch,layers.erase,layers.rear,layers.frontErase,layers.front].filter(Boolean)){
    const file=path.join(artRoot,url.split('/art/')[1]);
    const metadata=await sharp(file).metadata();
    assert.equal(metadata.width,atlasWidth,`${key} layer width`);
    assert.equal(metadata.height,atlasHeight,`${key} layer height`);
    assert.equal(metadata.hasAlpha,true,`${key} layer lost transparency`);
  }
}
// Every accessory has a picture for the shop, a model to wear, and a measured place on every species that may wear it.
const gearFiles=(await fs.readdir(path.join(artRoot,'collectibles/gear3d'))).filter((name)=>name.endsWith('.webp')).sort();
assert.deepEqual(gearFiles,catalog.wearables.map((item)=>item.art.split('?')[0].split('/').pop()).sort(),'the shop pictures and the catalogue differ');
const gearRoot=path.resolve('pet-app/src/coast'),gearFits=JSON.parse(await fs.readFile(path.join(gearRoot,'gear-fit.json'),'utf8'));
const {hasWalker,walkerModelId}=await import('../pet-app/src/coast/pet-model-ids.ts');
for(const item of catalog.wearables){
  const model=await fs.readFile(path.join(gearRoot,'wearables',`${item.id.slice(5)}.glb`));
  assert.equal(model.toString('latin1',0,4),'glTF',`${item.id} has no model`);
  assert.ok(['head','face','neck','chest','back','aura'].includes(item.slot),`${item.id} has no slot`);
}
for(const petId of catalog.wearablePetIds){
  assert.ok(releasedPetIds.has(petId)&&hasWalker(petId),`${petId} may dress but has no 3D model`);
  const fits=gearFits[walkerModelId(petId)];
  for(const item of catalog.wearables){
    const fit=fits?.[item.id.slice(5)];
    assert.ok(fit&&[...fit.center,...fit.size].every(Number.isFinite)&&fit.size.every((length)=>length>0),`${petId} has no place for ${item.id}`);
  }
}
pass(`${catalog.wearables.length} accessories have a shop picture, a model and a fitted place on ${catalog.wearablePetIds.length} species`);

assert.equal((await fs.readdir(path.join(artRoot,'collectibles/furniture'))).filter((name)=>name.endsWith('.webp')).length,100);

assert.equal((await fs.readdir(path.join(artRoot,'effects'))).filter((name)=>name.endsWith('.webp')).length,16);

assert.deepEqual(assetManifest.audio,{musicThemes:12,petVoiceVariants:20,sfxEvents:15,generator:'WebAudio note events; no third-party audio'});
pass(`${catalog.pets.length} released transparent forms, ${animated.length} animated species (${spriteManifest.clips.length} default clips, ${spriteManifest.columns} x ${spriteManifest.rows} default poses @ ${spriteManifest.frameWidth}px)`);
pass('10 layered rooms, 124 published furniture items, effects and audio');

const grant=await repo.grantCoins('T001',['S001','S002'],10000,{note:'測試獎勵',idempotencyKey:'grant-1'});
const repeatedGrant=await repo.grantCoins('T001',['S001','S002'],10000,{note:'測試獎勵',idempotencyKey:'grant-1'});
assert.equal(grant.batchId,repeatedGrant.batchId);
assert.equal((await repo.getBootstrap('S001')).wallet.balance,10000);
assert.equal(store.load().petCurrencyLedger.filter((row)=>row.kind==='teacher_grant').length,2);
const studentOneGrants=await repo.listUnseenTeacherGrants('S001');
const studentTwoGrants=await repo.listUnseenTeacherGrants('S002');
assert.equal(studentOneGrants.length,1);assert.equal(studentOneGrants[0].actorId,'T001');
assert.equal(studentOneGrants[0].amount,10000);assert.equal(studentOneGrants[0].reason,'測試獎勵');
assert.deepEqual(await repo.acknowledgeTeacherGrants('S001',[studentTwoGrants[0].transactionId]),{count:0},'a student cannot acknowledge another student grant');
assert.deepEqual(await repo.acknowledgeTeacherGrants('S001',[studentOneGrants[0].transactionId]),{count:1});
assert.deepEqual(await repo.listUnseenTeacherGrants('S001'),[]);
assert.equal((await repo.listUnseenTeacherGrants('S002')).length,1,'acknowledging one student must not hide another student notification');
await repo.walletBalances(['S003']); assert.equal(store.load().petProfiles.some((row)=>row.studentId==='S003'),false);
pass('teacher grant is immutable, whole-class-ready, idempotent and individually acknowledged');

const deduction=await repo.grantCoins('T001',['S001','S002'],-250,{note:'測試扣款',idempotencyKey:'deduct-1'});
const repeatedDeduction=await repo.grantCoins('T001',['S001','S002'],-250,{note:'測試扣款',idempotencyKey:'deduct-1'});
assert.equal(deduction.batchId,repeatedDeduction.batchId);
assert.equal(deduction.action,'deduction');assert.equal(deduction.total,-500);
assert.equal((await repo.getBootstrap('S001')).wallet.balance,9750);
const ledgerBeforeBlockedDeduction=store.load().petCurrencyLedger.length;
await assert.rejects(()=>repo.grantCoins('T001',['S001','S002'],-10000,{note:'不應部分扣款',idempotencyKey:'deduct-blocked'}),/餘額不足/);
assert.equal((await repo.getBootstrap('S001')).wallet.balance,9750);
assert.equal((await repo.getBootstrap('S002')).wallet.balance,9750);
assert.equal(store.load().petCurrencyLedger.length,ledgerBeforeBlockedDeduction,'an insufficient group deduction must not change any wallet or ledger row');
await assert.rejects(()=>repo.grantCoins('T001',['S001'],0,{idempotencyKey:'deduct-zero'}),/Invalid coin adjustment/);
pass('teacher deductions are idempotent, ledgered and atomic without negative wallet balances');

const starter=await repo.hatchStarter('S001',{idempotencyKey:'starter-1',random:()=>.99});
const starterRetry=await repo.hatchStarter('S001',{idempotencyKey:'starter-1',random:()=>.01});
assert.equal(starter.speciesId,starterRetry.speciesId); assert.equal(starter.rarity,'common');
await assert.rejects(()=>repo.hatchStarter('S001',{idempotencyKey:'starter-2',random:()=>.99}),/already claimed/);
await assert.rejects(()=>repo.purchaseEgg('S001',{kind:'direct',speciesId:'emberwing-dragon',idempotencyKey:'epic-direct'}),/cannot be bought directly/);
await repo.grantCoins('T001',['S004'],9999,{note:'禰豆子測試金幣',idempotencyKey:'grant-nezuko'});
const nezuko=await repo.purchaseEgg('S004',{kind:'direct',speciesId:'nezuko-kamado',idempotencyKey:'direct-nezuko'});
assert.equal(nezuko.rarity,'epic'); assert.equal(nezuko.balance,0); assert.ok(nezuko.pet);
await assert.rejects(()=>repo.setOutfit('S004',nezuko.pet.id,['gear-01']),/cannot wear outfits yet/);
pass('starter egg, special direct-purchase price and closed Nezuko outfit system');
{
  // A dressable pet, put in directly: which species an egg gives is not this test's business.
  const petId='gear-test-pet',now=new Date().toISOString(),data=store.load();
  data.petInstances.push({petId,studentId:'S005',speciesId:'starpatch-cat',xp:0,stage:1,dailyXp:0,dailyXpDate:'',equippedWearables:['head-03','neck-01'],createdAt:now,updatedAt:now});store.save();
  const worn=async()=>(await repo.getBootstrap('S005')).pets.find((pet)=>pet.id===petId).equippedWearables;
  assert.deepEqual(await worn(),[],'retired outfits are no longer worn');
  await assert.rejects(()=>repo.setOutfit('S005',petId,['gear-01']),/not owned/);
  for(const item of catalog.wearables){
    await repo.grantCoins('T001',['S005'],item.price,{note:'配件測試',idempotencyKey:`gear-grant-${item.id}`});
    await repo.purchaseItem('S005',{itemId:item.id,idempotencyKey:`gear-buy-${item.id}`});
    await assert.rejects(()=>repo.purchaseItem('S005',{itemId:item.id,idempotencyKey:`gear-again-${item.id}`}),/already owned/);
    assert.deepEqual((await repo.setOutfit('S005',petId,[item.id])).equippedWearables,[item.id]);assert.deepEqual(await worn(),[item.id]);
  }
  assert.equal((await repo.getBootstrap('S005')).wallet.balance,0,'each accessory costs its own price once');
  const full=['head','face','neck','chest','back','aura'].map((slot)=>catalog.wearables.find((item)=>item.slot===slot&&!item.covers.length).id);
  await repo.setOutfit('S005',petId,full);assert.deepEqual(await worn(),full);
  await assert.rejects(()=>repo.setOutfit('S005',petId,['gear-01','gear-02']),/slots must be unique/);
  await assert.rejects(()=>repo.setOutfit('S005',petId,['gear-05','gear-07']),/slots must be unique/,'a chest guard leaves no room for a collar');
  await assert.rejects(()=>repo.setOutfit('S005',petId,['head-03']),/Outfit/);
  assert.deepEqual(await worn(),full,'a refused outfit changes nothing');
  await repo.setOutfit('S005',petId,[]);assert.deepEqual(await worn(),[]);
  pass('every accessory can be bought once, worn, combined one to a slot and taken off');
}
for(const petId of FIXED_RIG_PET_IDS) {
  await repo.grantCoins('T001',['S004'],9999,{note:'隱藏角色測試',idempotencyKey:`hidden-grant-${petId}`});
  const result=await repo.purchaseEgg('S004',{kind:'direct',speciesId:petId,idempotencyKey:`hidden-buy-${petId}`});
  assert.equal(result.pet.speciesId,petId);
  assert.equal(result.balance,0,`${petId} did not charge exactly 9999`);
  await assert.rejects(()=>repo.setOutfit('S004',result.pet.id,['gear-01']),/cannot wear outfits yet/);
}
pass(`${FIXED_RIG_PET_IDS.size} hidden characters purchase for 9999 and reject outfits through the real repository`);

const draws=[];
for(let index=0;index<10;index+=1) draws.push(await repo.purchaseEgg('S002',{kind:'random',idempotencyKey:`release-draw-${index}`,random:()=>.99}));
assert.ok(draws.every((draw)=>draw.rarity==='common'));
assert.ok(draws.every((draw)=>draw.eggPity===0));
// A duplicate now pays coins straight back into the wallet, and the refund is ledgered under
// its own key so the draw's own key stays free for the purchase row.
assert.ok(draws.slice(1,9).some((draw)=>draw.duplicateCoins===10),'a repeat of an owned species should refund coins');
const refunds=store.load().petCurrencyLedger.filter((row)=>row.kind==='egg_duplicate'&&row.studentId==='S002');
assert.equal(refunds.length,draws.filter((draw)=>draw.duplicateCoins>0).length);
assert.ok(refunds.every((row)=>row.delta>0));
pass('released-pet-only draw path and duplicate refund in coins');

const beforeFood=(await repo.getBootstrap('S001')).wallet.balance;
await repo.purchaseItem('S001',{itemId:'apple-slice',quantity:7,idempotencyKey:'food-buy'});
const pet=(await repo.getBootstrap('S001')).pets[0];
for(let index=0;index<6;index+=1) await repo.feedPet('S001',pet.id,'apple-slice',{idempotencyKey:`feed-${index}`});
const retryFeed=await repo.feedPet('S001',pet.id,'apple-slice',{idempotencyKey:'feed-5'});
assert.equal(retryFeed.pet.dailyXp,90);
await assert.rejects(()=>repo.feedPet('S001',pet.id,'apple-slice',{idempotencyKey:'feed-over'}),/Daily XP limit/);
const afterFeed=await repo.getBootstrap('S001');
assert.equal(afterFeed.pets[0].dailyXp,90); assert.equal(afterFeed.inventory.find((row)=>row.itemId==='apple-slice').quantity,1);
assert.equal(afterFeed.wallet.balance,beforeFood-175);
assert.deepEqual([399,400,1099,1100,2099,2100].map(repo.stageForXp),[1,2,2,3,3,4]);
// Shared visual consumers are temporarily pinned to the first form, without changing the
// evolution value stored for the student's pet.
const storedPet=store.load().petInstances.find((row)=>row.studentId==='S001'&&row.petId===pet.id);
const storedStage=storedPet.stage; storedPet.stage=4; store.save();
const displayLook=(await repo.activePetLooks(['S001'])).get('S001');
assert.ok(displayLook); assert.equal(displayLook.stage,1);
assert.equal((await repo.getBootstrap('S001')).pets.find((row)=>row.id===pet.id).stage,4);
storedPet.stage=storedStage; store.save();
pass('food consumption, idempotency, Hong Kong daily XP cap and four stages');
pass('evolution progress stays stored while shared pet art is pinned to Stage 1');

const second=await repo.purchaseEgg('S001',{kind:'direct',speciesId:'starpatch-cat',idempotencyKey:'direct-second'});
assert.ok(second.pet);

const bootstrap=await repo.getBootstrap('S001');
await repo.saveRoom('S001',{themeId:'sunny-oak',visibility:'class',placements:bootstrap.room.placements});
await assert.rejects(()=>repo.saveRoom('S001',{themeId:'sunny-oak',visibility:'class',placements:[{id:'bad',itemId:'sunny-oak-furniture-1',x:11,y:9,rotation:0,layer:'furniture'}]}),/outside the room grid/);
await repo.addReaction('S001','S002','heart'); await repo.addReaction('S001','S002','star');
assert.deepEqual((await repo.getRoomSnapshot('S001')).reactions,{star:1});
pass('room ownership, grid bounds, visibility and one anonymous reaction per day');

const visitable=await repo.listVisitableRooms(['S001','S002','S003']);
assert.equal(visitable.length,1);
assert.equal(visitable[0].ownerStudentId,'S001');
assert.equal(visitable[0].visibility,'class');
assert.deepEqual(visitable[0].reactions,{star:1});
assert.ok(visitable[0].activePet?.speciesId);
assert.deepEqual(await repo.listVisitableRooms([]),[]);
assert.equal(store.load().petProfiles.some((row)=>row.studentId==='S003'),false);
pass('class visit listing batches in fixed queries without materialising absent students');

const serverSource=await fs.readFile(path.resolve('server.js'),'utf8'); const configSource=await fs.readFile(path.resolve('src/config.js'),'utf8');
assert.match(serverSource,/app\.use\('\/api\/pet'/); assert.match(serverSource,/app\.get\(\[?'\/pet'/); assert.match(configSource,/id: 'pet'/);
const css=await fs.readFile(path.resolve('pet-app/src/styles/main.css'),'utf8'); assert.doesNotMatch(css,/@import\s+url\(['"]https?:/);
await fs.access(path.resolve('pet-app/dist/index.html')); await fs.access(path.resolve('pet-app/dist/assets/art/manifest.json'));
pass('protected platform integration, self-hosted UI and production build');

const grantsBefore=store.load().petCurrencyLedger.filter((row)=>row.kind==='teacher_grant').length;
repo.purgeJsonStudent('T001');
const grantsAfterTeacher=store.load().petCurrencyLedger.filter((row)=>row.kind==='teacher_grant');
assert.equal(grantsAfterTeacher.length,grantsBefore);
assert.ok(grantsAfterTeacher.every((row)=>row.actorId==='T001'));
repo.purgeJsonStudent('S002');
const after=store.load();
assert.equal(after.petWallets.filter((row)=>row.studentId==='S002').length,0);
assert.equal(after.petCurrencyLedger.filter((row)=>row.studentId==='S002').length,0);
assert.equal(after.petInstances.filter((row)=>row.studentId==='S002').length,0);
assert.equal(after.petRoomReactions.filter((row)=>row.visitorStudentId==='S002').length,0);
assert.ok(after.petCurrencyLedger.some((row)=>row.studentId==='S001'&&row.kind==='teacher_grant'));
assert.ok(after.petInstances.some((row)=>row.studentId==='S001'));
pass('student deletion clears own data while preserving other students ledger history');

async function tonalBuckets(file) {
  const { data, info }=await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const histogram=new Array(32).fill(0); let opaque=0;
  for(let pixel=0;pixel<data.length;pixel+=info.channels) {
    if(data[pixel+3]<200) continue;
    opaque+=1;
    const luma=0.2126*data[pixel]+0.7152*data[pixel+1]+0.0722*data[pixel+2];
    histogram[Math.min(31,Math.floor(luma/8))]+=1;
  }
  return histogram.filter((count)=>count>opaque*0.005).length;
}
const flat=[];
for(const pet of catalog.pets) {
  const buckets=await tonalBuckets(path.join(artRoot,pet.art[3].split('?')[0].split('/art/')[1]));
  // Hello Kitty's canonical visual language is deliberately flatter than the rendered animals.
  const minimumBuckets=pet.id==='hello-kitty'?14:20;
  if(buckets<minimumBuckets) flat.push(`${pet.id} (${buckets}/32, needs ${minimumBuckets})`);
}
assert.equal(flat.length,0,`these forms lack the tonal range required by their art direction: ${flat.join(', ')}`);
pass('creature forms carry a continuous shading ramp rather than flat fills');

// Worn items are anchored to landmarks measured off each creature's idle frame. If those go
// missing or come back out of order the avatar silently falls back to whole-cell proportions,
// which puts hats in mid-air, so assert the shape of every published set.
const unanchored=[];
// Only the creatures whose pose sheets are in. The rest are on placeholder art the manifest
// does not describe, so they carry no anchors and the runtime falls back to whole-cell
// proportions for anything they wear — which is what they had before any of this art arrived.
for(const pet of catalog.pets.filter((entry)=>entry.animated)) {
  pet.anchors.forEach((anchor,stage)=>{
    if(!anchor) return void unanchored.push(`${pet.id}-${stage+1} missing`);
    const ordered=anchor.top<anchor.eye&&anchor.eye<anchor.bottom;
    const sized=anchor.face>0&&anchor.head>=anchor.face&&anchor.width>=anchor.head;
    if(!ordered||!sized) unanchored.push(`${pet.id}-${stage+1} ${JSON.stringify(anchor)}`);
  });
}
assert.equal(unanchored.length,0,`wearable anchors must run skull < eye < feet with face <= head <= body: ${unanchored.join(', ')}`);
pass('every creature stage publishes ordered anchors');

// Everything on sale has to be payable in something the interface actually shows. Twenty pieces
// were priced in stardust after stardust was taken out of the topbar, so the shop offered them,
// the server refused every purchase, and the button was left dead with no message — which is
// what a child reads as the page having stopped.
const unpayable=[...catalog.wearables,...catalog.furniture,...catalog.foods,...catalog.rooms.map((room)=>({...room,id:`room:${room.id}`}))]
  .filter((item)=>item.currency&&item.currency!=='coins');
assert.equal(unpayable.length,0,`priced in a currency the player cannot see: ${unpayable.map((item)=>item.id).join(', ')}`);
assert.ok(catalog.wearables.every((item)=>Number.isInteger(item.price)&&item.price>0),'every wearable needs a positive price');
pass('every purchasable item is priced in the one currency the interface shows');

await fs.rm(tempDir,{recursive:true,force:true});
console.log('\nPet module checks passed.');
