// 深海尋寶隊: everything that has a number or a name. Names are [Chinese, English].
export const SITES = {
  reef: { name: ['珊瑚灣', 'Coral Bay'], level: ['容易', 'Easy'], text: ['海水清澈，怪物較少。適合第一次出海。', 'Clear water and few monsters. Best for a first dive.'], rule: null, value: 1, boss: 'crab', beds: ['coral', 'kelp', 'wreck'],
    zones: [['珊瑚淺灘', 'Coral Shallows'], ['海藻森林', 'Kelp Forest'], ['沉船墓場', 'Shipwreck Graveyard']], sea: [0x3fc4e0, 0x1f8fb8, 0x155f8c, 0x0c3558], dark: [0, .12, .5],
    life: [{ jelly: 4, puffer: 3, turtle: 2 }, { jelly: 3, barracuda: 2, moray: 2, mine: 3, turtle: 1 }, { squid: 2, shark: 1, moray: 2, mine: 4, puffer: 2 }] },
  wreck: { name: ['沉船峽谷', 'Wreck Canyon'], level: ['中等', 'Medium'], text: ['有急流帶你快速前進，寶物多兩成半價值。', 'Fast currents carry you along. Treasure is worth a quarter more.'], rule: ['跟着急流，去得更快！', 'Ride the currents to go faster!'], value: 1.25, boss: 'octopus', beds: ['kelp', 'wreck', 'abyss'],
    zones: [['海藻林', 'Kelp Forest'], ['沉船走廊', 'Shipwreck Alley'], ['無光深淵', 'Lightless Abyss']], sea: [0x43b9a8, 0x21788f, 0x1c4a7c, 0x140f38], dark: [.02, .24, .7],
    life: [{ jelly: 3, puffer: 2, barracuda: 1, turtle: 2, moray: 1 }, { barracuda: 3, moray: 3, mine: 5, squid: 1, turtle: 1 }, { angler: 2, eel: 2, squid: 2, mine: 3, jelly: 2 }] },
  temple: { name: ['海神遺跡', 'Sea God Ruins'], level: ['困難', 'Hard'], text: ['黑暗中要碰亮水晶。寶物多一半價值，也最危險。', 'Touch crystals to light the dark. Treasure is worth half as much again.'], rule: ['碰一碰水晶，照亮四周！', 'Touch the crystals to light up the dark!'], value: 1.5, boss: 'guardian', beds: ['coral', 'abyss', 'temple'],
    zones: [['珊瑚高原', 'Coral Plateau'], ['水晶深淵', 'Crystal Abyss'], ['海神殿', 'Sea God Temple']], sea: [0x46b7e6, 0x3166b8, 0x2a2f86, 0x0c4a5c], dark: [.02, .58, .5],
    life: [{ jelly: 3, puffer: 3, turtle: 2, moray: 2 }, { angler: 2, squid: 2, eel: 2, mine: 3, turtle: 1 }, { shark: 2, eel: 2, moray: 3, barracuda: 2, mine: 3 }] },
};
export const LAYER = 1600, SHIP_X = 2400, METRE = 8;
/** Each team's own ship: treasure counts only there. SHIP_X stays the middle of the sea, where the boss sleeps. */
export const SHIPS = [1300, 3500], TEAMS = [{ id: 'red', name: ['紅隊', 'Red team'], color: '#e04a3a', dark: '#a8281b' }, { id: 'blue', name: ['藍隊', 'Blue team'], color: '#2f7be0', dark: '#1b55ab' }];

// [value, space in the hold]
export const ITEMS = [
  { shell: [10, 1], bottle: [12, 1], coin: [16, 1], cup: [20, 1], pearl: [26, 1] },
  { purse: [40, 1], compass: [48, 1], spyglass: [56, 1], vase: [88, 2], gem: [70, 1] },
  { idol: [120, 1], orb: [150, 1], crown: [170, 1], anchor: [250, 2], tablet: [290, 2] },
];
export const ITEM_NAMES = { shell: ['扇貝', 'Shell'], bottle: ['瓶中信', 'Message bottle'], coin: ['古錢', 'Old coin'], cup: ['銀杯', 'Silver cup'], pearl: ['珍珠', 'Pearl'], purse: ['錢袋', 'Purse'], compass: ['羅盤', 'Compass'], spyglass: ['望遠鏡', 'Spyglass'], vase: ['花瓶', 'Vase'], gem: ['寶石', 'Gem'],
  idol: ['神像', 'Idol'], orb: ['水晶球', 'Crystal orb'], crown: ['皇冠', 'Crown'], anchor: ['金錨', 'Golden anchor'], tablet: ['石碑', 'Stone tablet'] };
export const RELIC_VALUE = [100, 100, 200, 260, 400, 0];
/** Coins for getting right a question that was missed before. */
export const MENDED = 40;
/** Nine chests, three to a layer. Which hold a relic (chest: relic), and the gold vaults with three locks, where every right answer opens one. */
export const RELIC_AT = { 0: 0, 2: 1, 3: 2, 5: 3, 7: 4 }, VAULTS = [4, 7], LOCKS = 3;
/** Air at the start of a dive, by the tanks filled on the ship: one right answer fills everything. */
export const TANKS = [0, 1];
/** After a mistake on the ship a pupil may still dive, with this much of the tank: nobody is left sitting on the deck. */
export const SCRAPE = .4;
/** Prizes grow with what a dive earns: for the first, second and last third of the lesson. The server has the same numbers. */
export const STAGE = [1, 2, 3], BOSS_STAGE = [1, 1.4, 2];
/** Each refill under water gives less than the one before, so every dive has to end: one more crown, or home? */
export const REFILLS = [.6, .5, .4, .3, .2, .1];
/** Swimming home pays more than being lifted. */
export const HOMING = .25;
/** Right answers in a row raise the price of everything sold: this much for each one after the first, up to the most. One mistake starts it again. */
export const ROW = { step: .2, most: 5 };
/** A broken submarine may call classmates, but only now and then (the server decides) and only when something is at stake. */
export const SOS = { worth: 100, prize: [60, 120, 200], reach: 170 };
export const GIANT = { reach: 300, prize: [800, 1500], each: 60 };
/** The third level of every upgrade changes how the submarine plays, not only a number. */
export const PERK = 2;
/** In a boss fight a right answer fires the big cannon, which then needs loading. */
export const CANNON = { harm: 4, wait: 7 }, TORPEDO_WAIT = 1;
export const RELICS = {
  reef: [['珊瑚豎琴', 'Coral harp'], ['珍珠鏡', 'Pearl mirror'], ['海螺號角', 'Conch horn'], ['不滅燈籠', 'Everlasting lantern'], ['翡翠海龜', 'Jade turtle'], ['蟹王權杖', "Crab King's sceptre"]],
  wreck: [['黃金船鐘', 'Golden ship bell'], ['老船舵', 'Old ship wheel'], ['瓶中船', 'Ship in a bottle'], ['船長帽', "Captain's hat"], ['六分儀', 'Sextant'], ['深淵黑珍珠', 'Black pearl of the abyss']],
  temple: [['海神三叉戟', "Sea god's trident"], ['太陽面具', 'Sun mask'], ['時間沙漏', 'Hourglass of time'], ['翡翠海馬', 'Jade seahorse'], ['星象儀', 'Star globe'], ['海洋之心', 'Heart of the ocean']],
};

export const UPGRADES = {
  tank: { name: ['氧氣樽', 'Air tank'], what: ['氧氣', 'Air'], unit: ['秒', 's'], steps: [32, 39, 48, 58, 70], perk: ['後備氧氣：用完時多 10 秒', 'Reserve: 10 s more when air runs out'], levels: [['單樽', 'Single'], ['雙樽', 'Twin'], ['高壓樽', 'High pressure'], ['循環系統', 'Recycler'], ['人工魚鰓', 'Artificial gills']] },
  engine: { name: ['引擎', 'Engine'], what: ['速度', 'Speed'], unit: ['', ''], steps: [215, 240, 268, 298, 330], perk: ['載滿寶物也不減速', 'A full hold no longer slows you'], levels: [['腳踏', 'Pedals'], ['電動機', 'Electric'], ['雙螺旋槳', 'Twin screw'], ['噴射推進', 'Water jet'], ['磁力推進', 'Magnetic drive']] },
  hull: { name: ['船殼', 'Hull'], what: ['耐久', 'Hearts'], unit: ['', ''], steps: [3, 4, 5, 6, 7], perk: ['可以撞走小型怪物', 'Ram small monsters away'], levels: [['木板', 'Planks'], ['鐵皮', 'Tin'], ['鋼板', 'Steel'], ['鈦合金', 'Titanium'], ['龍鱗甲', 'Dragon scale']] },
  hold: { name: ['貨艙', 'Hold'], what: ['貨位', 'Spaces'], unit: ['', ''], steps: [6, 8, 10, 13, 16], perk: ['大盜魷魚偷不走寶物', 'The thief squid cannot steal'], levels: [['布袋', 'Sack'], ['木箱', 'Crate'], ['鐵籠', 'Cage'], ['貨櫃', 'Container'], ['無底艙', 'Bottomless']] },
  lamp: { name: ['探射燈', 'Lamp'], what: ['照明', 'Light'], unit: ['', ''], steps: [250, 310, 380, 460, 560], perk: ['燈光能嚇停怪物', 'Light stops monsters'], levels: [['蠟燭', 'Candle'], ['油燈', 'Oil lamp'], ['探照燈', 'Searchlight'], ['雷射燈', 'Laser lamp'], ['小太陽', 'Little sun']] },
  claw: { name: ['磁力爪', 'Magnet claw'], what: ['吸力', 'Reach'], unit: ['', ''], steps: [70, 92, 118, 150, 190], perk: ['隔着石頭也能吸寶物', 'Pulls treasure through rock'], levels: [['鐵鈎', 'Hook'], ['夾子', 'Clamp'], ['機械爪', 'Robot claw'], ['磁石', 'Magnet'], ['黑洞爪', 'Black hole']] },
};
export const COSTS = [120, 450, 1500, 4000];
export const MAX_ENERGY = 6;
/** Picked one of three when a dive starts and at every chest. They pile up until the submarine is back on the ship, so every dive plays differently. */
export const CARDS = {
  magnet: { name: ['大磁鐵', 'Big magnet'], text: ['吸寶物的範圍大很多', 'Pulls treasure from much farther'], most: 2 },
  drone: { name: ['小幫手', 'Little helper'], text: ['一隻機械魚替你撿寶物', 'A robot fish fetches treasure for you'], most: 3 },
  swift: { name: ['輕快引擎', 'Swift engine'], text: ['游得快三成', 'Swim a third faster'], most: 2 },
  rocket: { name: ['火箭衝刺', 'Rocket dash'], text: ['衝刺快一倍充好，威力更大', 'Dash is ready twice as fast and hits harder'], most: 1 },
  gambler: { name: ['冒險家', 'Daredevil'], text: ['寶物多六成價值，但少一顆心', 'Treasure worth 60% more, but one heart fewer'], most: 2 },
  triple: { name: ['三連魚雷', 'Triple torpedo'], text: ['魚雷一次三枚，不用能量', 'Three torpedoes at once, free of charge'], most: 1 },
  hunter: { name: ['怪物獵人', 'Monster hunter'], text: ['擊退怪物會掉下寶石', 'Beaten monsters drop gems'], most: 2 },
  bubble: { name: ['泡泡罩', 'Bubble guard'], text: ['替你擋一次傷害，之後再生', 'Takes one hit for you, then grows back'], most: 2 },
  gills: { name: ['慢呼吸', 'Slow breath'], text: ['氧氣用得慢四分一', 'Air lasts a quarter longer'], most: 2 },
  combo: { name: ['連擊王', 'Combo king'], text: ['連擊更耐，倍數更高', 'Combos last longer and climb higher'], most: 1 },
  lucky: { name: ['幸運星', 'Lucky star'], text: ['寶箱的寶物多一倍', 'Chests hold twice as much'], most: 2 },
  ghost: { name: ['隱形漆', 'Ghost paint'], text: ['怪物要很近才發現你', 'Monsters only notice you up close'], most: 1 },
};
export const DASH = { wait: 2.4, time: .3, speed: 700 };
export const COMBO = { time: 4.5, step: .06, most: 10 };
/** Fired at classmates. A hit takes some of the treasure still in the hold, never what is already on the ship. The one aimed at sees it coming and can dash, use a shield or hide. */
export const WEAPONS = {
  harpoon: { name: ['魚叉炮', 'Harpoon'], text: ['搶走 1 件寶物，每次用 1 格能量', 'Takes 1 treasure. Uses 1 energy'], energy: 1, take: 1, speed: 430, turn: 1.1, r: 26, life: 4 },
  missile: { name: ['追蹤飛彈', 'Homing missile'], text: ['會轉彎追人，搶走 2 件寶物', 'Turns to follow and takes 2 treasures'], cost: 90, take: 2, speed: 350, turn: 3.2, r: 30, life: 7 },
  ink: { name: ['墨汁彈', 'Ink bomb'], text: ['一次最多射中 3 人，各搶 1 件，並擋住視線', 'Up to 3 classmates at once: 1 treasure each, and they cannot see'], cost: 130, take: 1, many: 3, speed: 370, turn: 1.5, r: 60, life: 5 },
  net: { name: ['捕魚網', 'Fishing net'], text: ['又大又慢，搶走 3 件寶物', 'Big and slow, but takes 3 treasures'], cost: 160, take: 3, speed: 290, turn: 1.3, r: 84, life: 6 },
};
export const GUARDS = {
  decoy: { name: ['誘餌', 'Decoy'], text: ['自動引開一次攻擊', 'Draws one attack away by itself'], cost: 70 },
  mirror: { name: ['反射盾', 'Mirror shield'], text: ['自動擋一次，並射回對方', 'Blocks one attack by itself and sends it back'], cost: 140 },
  battery: { name: ['能量包', 'Battery'], text: ['即時加 3 格能量', '3 energy at once'], cost: 50 },
};
export const ARMOURY = { most: 5, range: 640, wait: 3, least: 30 };
/** About once a minute the whole sea changes. n is the worth of one prize in each layer. */
export const EVENTS = {
  shoal: { name: ['黃金魚群', 'Golden shoal'], text: ['追住金魚！捉齊一群有獎', 'Chase the golden fish! Catch a whole group for a bonus'], seconds: 38, n: [7, 13, 22] },
  frenzy: { name: ['怪物狂潮', 'Monster frenzy'], text: ['魚雷任你發射！擊退怪物換寶石', 'Free torpedoes! Turn monsters into gems'], seconds: 35, n: [18, 34, 60] },
  dark: { name: ['大停電', 'Blackout'], text: ['四周漆黑，發光的寶物價值雙倍', 'Pitch dark, and glowing treasure is worth double'], seconds: 35, n: [0, 0, 0] },
  whale: { name: ['巨鯨經過', 'The great whale'], text: ['跟着鯨魚，有氧氣和珍珠', 'Swim with the whale for air and pearls'], seconds: 40, n: [10, 18, 30] },
  volcano: { name: ['海底火山', 'Sea volcano'], text: ['避開落石，拾起火紅寶石', 'Dodge the falling rocks and grab the fire gems'], seconds: 35, n: [24, 45, 80] },
};
export const TOOLS = {
  sonar: { name: ['聲納', 'Sonar'], cost: 1, text: ['照出附近的寶物和怪物', 'Shows nearby treasure and monsters'] },
  torpedo: { name: ['魚雷', 'Torpedo'], cost: 1, text: ['擊退怪物、打首領', 'Drives off monsters and hurts bosses'] },
  shield: { name: ['護罩', 'Shield'], cost: 2, text: ['六秒內不會受傷', 'Nothing hurts you for six seconds'] },
  balloon: { name: ['救生氣球', 'Lift balloon'], cost: 3, text: ['帶着全部寶物直達水面', 'Straight up to the ship with all your treasure'] },
};
export const LIFE = {
  jelly: { name: ['水母', 'Jellyfish'], r: 40, hp: 1 }, puffer: { name: ['刺豚', 'Pufferfish'], r: 36, hp: 1 }, barracuda: { name: ['梭魚', 'Barracuda'], r: 38, hp: 1 }, moray: { name: ['海鰻', 'Moray eel'], r: 34, hp: 1 }, squid: { name: ['大盜魷魚', 'Thief squid'], r: 40, hp: 1 },
  angler: { name: ['燈籠魚', 'Anglerfish'], r: 52, hp: 2 }, eel: { name: ['電鰻', 'Electric eel'], r: 42, hp: 2 }, shark: { name: ['鯊魚', 'Shark'], r: 62, hp: 3 }, mine: { name: ['水雷', 'Mine'], r: 34, hp: 1 }, turtle: { name: ['海龜', 'Turtle'], r: 52, hp: 99 },
};
/** One boss for the whole arena: somebody challenges it, everybody may join, and damage stays between fights.
    A fight lasts `seconds`; each cannon hit pays `hit`; when it falls the team that did more gets `win` each and the other `other` each, if they hit it at all.
    `grow` is how much tougher it is for each pupil more. The server has the same numbers. */
export const BOSS = { seconds: 75, rest: 90, again: 30, hit: 80, win: 1000, other: 600, grow: .35 };
export const BOSSES = {
  crab: { name: ['蟹王', 'Crab King'], hp: 30, r: 118 }, octopus: { name: ['章魚船長', 'Captain Octopus'], hp: 36, r: 112 }, guardian: { name: ['遺跡守護者', 'Ruin Guardian'], hp: 42, r: 108 },
};
// One job at a time. n is the target; the reward goes straight to the pupil's total.
export const MISSIONS = [
  { id: 'first', kind: 'bank', n: 1, prize: 40, once: true, text: ['把第一批寶物帶回船上', 'Bring your first treasure back to the ship'] },
  { id: 'upgrade', kind: 'upgrade', n: 1, prize: 40, once: true, text: ['在船上升級一次潛艇', 'Upgrade your submarine on the ship'] },
  { id: 'depth2', kind: 'depth', n: 220, prize: 60, once: true, text: ['潛到 220 米', 'Dive to 220 m'] },
  { id: 'chest', kind: 'chest', n: 1, prize: 80, text: ['答題打開 1 個寶箱', 'Answer to open 1 chest'] },
  { id: 'streak', kind: 'streak', n: 4, prize: 80, text: ['連續答對 4 題', 'Answer 4 in a row correctly'] },
  { id: 'chase', kind: 'chase', n: 2, prize: 80, text: ['用魚雷擊退 2 隻怪物', 'Drive off 2 monsters with torpedoes'] },
  { id: 'haul', kind: 'haul', n: 200, prize: 90, text: ['一次帶回價值 200 的寶物', 'Bring back 200 worth of treasure in one trip'] },
  { id: 'depth3', kind: 'depth', n: 420, prize: 120, once: true, text: ['潛到 420 米', 'Dive to 420 m'] },
  { id: 'relic', kind: 'relic', n: 1, prize: 120, text: ['帶 1 塊珍藏碎片回船上', 'Bring 1 relic piece back to the ship'] },
  { id: 'kinds', kind: 'kinds', n: 5, prize: 100, text: ['一次帶回 5 種不同寶物', 'Bring back 5 different kinds in one trip'] },
  { id: 'haul2', kind: 'haul', n: 700, prize: 200, text: ['一次帶回價值 700 的寶物', 'Bring back 700 worth of treasure in one trip'] },
  { id: 'boss', kind: 'boss', n: 1, prize: 250, once: true, text: ['打敗海底的首領', 'Beat the boss on the sea bed'] },
];
