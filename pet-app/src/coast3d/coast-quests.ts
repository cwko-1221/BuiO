import { pickLanternWord, type LanternWord } from './lantern-words';

export type QuestDifficulty = 'low' | 'mid' | 'high';
export type PostcardLangMode = 'zh' | 'bi' | 'en';

export interface IngredientSpec {
  id: 'tangerine' | 'honey' | 'butter' | 'milk' | 'flour';
  emoji: string;
  name: { zh: string; en: string };
  unit: { zh: string; en: string };
}

export const INGREDIENTS: readonly IngredientSpec[] = [
  { id: 'tangerine', emoji: '🍊', name: { zh: '蜜柑', en: 'Honey Tangerine' }, unit: { zh: '顆', en: 'pcs' } },
  { id: 'honey', emoji: '🍯', name: { zh: '花蜜', en: 'Wild Honey' }, unit: { zh: '瓶', en: 'jars' } },
  { id: 'butter', emoji: '🧈', name: { zh: '奶油', en: 'Butter' }, unit: { zh: '塊', en: 'blocks' } },
  { id: 'milk', emoji: '🥛', name: { zh: '鮮奶', en: 'Fresh Milk' }, unit: { zh: '瓶', en: 'bottles' } },
  { id: 'flour', emoji: '🌾', name: { zh: '麵粉', en: 'Wheat Flour' }, unit: { zh: '袋', en: 'bags' } },
] as const;

export interface BakeryOrderItem {
  ingredient: IngredientSpec;
  qty: number;
  unitPrice: number;
  /** Optional pack pricing for high-grade division practice: e.g. 4 pcs for $24, buy 2 pcs. */
  pack?: { packQty: number; packPrice: number };
  lineTotal: number;
}

export interface BakeryDiscount {
  threshold: number;
  amount: number;
  label: { zh: string; en: string };
}

export interface BakeryQuest {
  id: string;
  difficulty: QuestDifficulty;
  pastryName: { zh: string; en: string };
  items: BakeryOrderItem[];
  subtotal: number;
  discount: BakeryDiscount | null;
  totalCost: number;
  budget: number;
  change: number;
  totalChoices: number[];
  changeChoices: number[];
  formulaZh: string;
  formulaEn: string;
  stage: 'go-market' | 'return-bakery';
}

export interface PostmanClueCard {
  recipientId: string;
  districtId: string;
  district: { zh: string; en: string };
  clues: {
    zh: readonly [string, string, string];
    bi: readonly [string, string, string];
    en: readonly [string, string, string];
  };
  directionHint: { zh: string; en: string };
  thankYou: { zh: string; en: string };
}

export interface PostmanQuest {
  id: string;
  card: PostmanClueCard;
  langMode: PostcardLangMode;
  hintLevel: 0 | 1 | 2;
  attempts: number;
}

export interface CoastDailyStatus {
  day: string;
  cap: number;
  completed: number;
  remaining: number;
  bakery: number;
  postman: number;
  lantern: number;
  deeds?: Record<string, number>;
}

export interface LanternQuest {
  id: string;
  difficulty: QuestDifficulty;
  clue: LanternWord;
  found: number;
  misses: number;
}

export function generateLanternQuest(difficulty: QuestDifficulty, previous?: string): LanternQuest {
  return { id: `lantern-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, difficulty, clue: pickLanternWord(difficulty, previous), found: 0, misses: 0 };
}

const PASTRIES: readonly { zh: string; en: string }[] = [
  { zh: '月牙蜜柑可頌', en: 'Crescent Citrus Croissant' },
  { zh: '海風蜂蜜布里歐', en: 'Sea-Breeze Honey Brioche' },
  { zh: '晴空奶油小餐包', en: 'Sunny Butter Dinner Roll' },
  { zh: '金橘果醬甜麵包', en: 'Golden Tangerine Jam Bun' },
];

function randInt(min: number, max: number) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function pickDistinct<T>(arr: readonly T[], count: number): T[] {
  const pool = [...arr];
  const out: T[] = [];
  while (out.length < count && pool.length > 0) {
    const idx = Math.floor(Math.random() * pool.length);
    out.push(pool.splice(idx, 1)[0]);
  }
  return out;
}

export function inferGradeDifficulty(className?: string): QuestDifficulty {
  const match = String(className || '').match(/[1-6]/);
  if (!match) return 'mid';
  const grade = Number(match[0]);
  if (grade <= 2) return 'low';
  if (grade <= 4) return 'mid';
  return 'high';
}

function makeNumericChoices(answer: number, distractors: number[], minVal = 0): number[] {
  const set = new Set<number>([answer]);
  for (const d of distractors) {
    const n = Math.round(d);
    if (n >= minVal && n !== answer) set.add(n);
    if (set.size >= 4) break;
  }
  const deltas = [1, -1, 2, -2, 3, -3, 4, -4, 5, 6];
  let guard = 0;
  while (set.size < 4 && guard < 40) {
    const delta = deltas[guard % deltas.length] * (guard >= deltas.length ? 2 : 1);
    const cand = answer + delta;
    if (cand >= minVal && cand !== answer) set.add(cand);
    guard++;
  }
  return [...set].sort((a, b) => a - b);
}

export function generateBakeryQuest(difficulty: QuestDifficulty): BakeryQuest {
  const pastryName = PASTRIES[Math.floor(Math.random() * PASTRIES.length)];
  const chosen = pickDistinct(INGREDIENTS, difficulty === 'low' ? 2 : 3);
  const items: BakeryOrderItem[] = [];
  let discount: BakeryDiscount | null = null;

  if (difficulty === 'low') {
    // P1–P2: counting + gentle addition & change from $20
    const specs = [
      { qty: randInt(1, 3), unitPrice: randInt(2, 4) },
      { qty: randInt(1, 2), unitPrice: randInt(2, 4) },
    ];
    for (let i = 0; i < 2; i++) {
      const { qty, unitPrice } = specs[i];
      items.push({ ingredient: chosen[i], qty, unitPrice, lineTotal: qty * unitPrice });
    }
    const subtotal = items.reduce((s, it) => s + it.lineTotal, 0);
    const budget = subtotal <= 15 ? 20 : 25;
    const totalCost = subtotal;
    const change = budget - totalCost;
    const parts = items.map((it) => (it.qty === 1 ? `${it.unitPrice}` : Array(it.qty).fill(it.unitPrice).join(' + ')));
    const formulaZh = `${parts.join(' + ')} = $${totalCost}；$${budget} − $${totalCost} = $${change}`;
    const formulaEn = `${parts.join(' + ')} = $${totalCost}; $${budget} − $${totalCost} = $${change}`;
    return {
      id: `bakery-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      difficulty,
      pastryName,
      items,
      subtotal,
      discount: null,
      totalCost,
      budget,
      change,
      totalChoices: makeNumericChoices(totalCost, [totalCost + 2, totalCost - 2, totalCost + 1, totalCost + items[0].unitPrice], 2),
      changeChoices: makeNumericChoices(change, [change + 2, change - 2, change + 1, change + 5], 1),
      formulaZh,
      formulaEn,
      stage: 'go-market',
    };
  }

  if (difficulty === 'mid') {
    // P3–P4: multiplication + addition + change from $30 / $40 / $50
    const itemCount = Math.random() < 0.65 ? 2 : 3;
    for (let i = 0; i < itemCount; i++) {
      const qty = randInt(2, 4);
      const unitPrice = randInt(3, 7);
      items.push({ ingredient: chosen[i], qty, unitPrice, lineTotal: qty * unitPrice });
    }
    const subtotal = items.reduce((s, it) => s + it.lineTotal, 0);
    const totalCost = subtotal;
    const budget = totalCost < 28 ? 30 : totalCost < 38 ? 40 : totalCost < 48 ? 50 : 60;
    const change = budget - totalCost;
    const expr = items.map((it) => `${it.qty}×${it.unitPrice}`).join(' + ');
    const sums = items.map((it) => `${it.lineTotal}`).join(' + ');
    const formulaZh = `${expr} = ${sums} = $${totalCost}；$${budget} − $${totalCost} = $${change}`;
    const formulaEn = `${expr} = ${sums} = $${totalCost}; $${budget} − $${totalCost} = $${change}`;
    return {
      id: `bakery-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      difficulty,
      pastryName,
      items,
      subtotal,
      discount: null,
      totalCost,
      budget,
      change,
      totalChoices: makeNumericChoices(
        totalCost,
        [totalCost + items[0].unitPrice, totalCost - items[0].unitPrice, totalCost + 3, totalCost - 2],
        4,
      ),
      changeChoices: makeNumericChoices(change, [change + 2, change - 2, change + 5, change + 10], 1),
      formulaZh,
      formulaEn,
      stage: 'go-market',
    };
  }

  // High (P5–P6): unit-price division OR bundle discount + multiplication + change
  const usePackDivision = Math.random() < 0.5;
  if (usePackDivision) {
    const packQty = randInt(3, 4);
    const unitPrice = randInt(4, 7);
    const packPrice = packQty * unitPrice;
    const buyQty = packQty === 4 ? randInt(2, 3) : 2;
    items.push({
      ingredient: chosen[0],
      qty: buyQty,
      unitPrice,
      pack: { packQty, packPrice },
      lineTotal: buyQty * unitPrice,
    });
    const q2 = randInt(2, 4);
    const p2 = randInt(4, 8);
    items.push({ ingredient: chosen[1], qty: q2, unitPrice: p2, lineTotal: q2 * p2 });
  } else {
    const q1 = randInt(3, 5);
    const p1 = randInt(5, 8);
    const q2 = randInt(2, 4);
    const p2 = randInt(4, 7);
    items.push({ ingredient: chosen[0], qty: q1, unitPrice: p1, lineTotal: q1 * p1 });
    items.push({ ingredient: chosen[1], qty: q2, unitPrice: p2, lineTotal: q2 * p2 });
  }

  const subtotal = items.reduce((s, it) => s + it.lineTotal, 0);
  if (subtotal >= 30) {
    const discAmt = subtotal >= 40 ? 6 : 5;
    const threshold = subtotal >= 40 ? 40 : 30;
    discount = {
      threshold,
      amount: discAmt,
      label: {
        zh: `市集特惠：滿 $${threshold} 折 $${discAmt}`,
        en: `Market deal: $${discAmt} off orders $${threshold}+`,
      },
    };
  }
  const totalCost = subtotal - (discount?.amount ?? 0);
  const budget = totalCost < 38 ? 40 : totalCost < 48 ? 50 : totalCost < 58 ? 60 : 80;
  const change = budget - totalCost;

  const itemExprs = items.map((it) =>
    it.pack ? `(${it.pack.packPrice}÷${it.pack.packQty}×${it.qty})` : `${it.qty}×${it.unitPrice}`,
  );
  const discZh = discount ? ` − $${discount.amount} 折扣` : '';
  const discEn = discount ? ` − $${discount.amount} off` : '';
  const formulaZh = `${itemExprs.join(' + ')} = $${subtotal}${discZh} = $${totalCost}；$${budget} − $${totalCost} = $${change}`;
  const formulaEn = `${itemExprs.join(' + ')} = $${subtotal}${discEn} = $${totalCost}; $${budget} − $${totalCost} = $${change}`;

  return {
    id: `bakery-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    difficulty,
    pastryName,
    items,
    subtotal,
    discount,
    totalCost,
    budget,
    change,
    totalChoices: makeNumericChoices(
      totalCost,
      [subtotal, totalCost + 4, totalCost - 3, totalCost + items[0].unitPrice],
      5,
    ),
    changeChoices: makeNumericChoices(
      change,
      [budget - subtotal, change + 5, change - 2, change + 3],
      1,
    ),
    formulaZh,
    formulaEn,
    stage: 'go-market',
  };
}

export const POSTMAN_CLUES: readonly PostmanClueCard[] = [
  {
    recipientId: 'owl-astronomer',
    districtId: 'observatory',
    district: { zh: '翡翠觀星台', en: 'Jade Observatory' },
    clues: {
      zh: [
        '住在全島地勢最高的山頂，要爬長長的石階才到。',
        '穿著深綠色星星花紋斗篷，戴著尖尖的帽子。',
        '白天會拿著星圖卷軸，在金色天球儀旁觀測天象。',
      ],
      bi: [
        '住在最高的山頂（highest hill），沿東北石階（stone stairs）往上走。',
        '穿著星星斗篷（starry cloak）和尖尖帽子（wizard hat）。',
        '最喜歡研究星座（constellations）和金色天球儀（orrery）。',
      ],
      en: [
        'Lives on the highest hilltop—climb the long northeast stone stairs.',
        'Wears a dark green starry cloak and a pointy hat.',
        'Holds a star scroll and studies the golden orrery.',
      ],
    },
    directionHint: {
      zh: '從松影村往北過石橋，再沿著東北邊的層層石階一路爬上最高處！',
      en: 'Head north from Pineshade Village, then climb the northeast stone stairs to the summit!',
    },
    thankYou: {
      zh: '咕呼～太準確了！這正是我等待已久的星象觀測信件，你的方向感簡直像北極星一樣可靠！',
      en: 'Hoo-hoo~ Spot on! This is the star chart letter I was waiting for—your sense of direction shines like the North Star!',
    },
  },
  {
    recipientId: 'pelican-captain',
    districtId: 'marina',
    district: { zh: '潮光碼頭', en: 'Tideglass Marina' },
    clues: {
      zh: [
        '在島嶼最東邊、踩在海面上的長長木棧橋上巡邏。',
        '戴著白色的錨形船長帽、繫著黃色水手領巾。',
        '手邊掛著一捲麻繩，常看著港灣裡的白帆船。',
      ],
      bi: [
        '在最東邊海面上的木棧橋（wooden pier）巡邏。',
        '戴著白色船長帽（captain cap）與水手領（sailor collar）。',
        '帶著纜繩（rope），守護港灣裡的帆船（sailboats）。',
      ],
      en: [
        'Patrols the long wooden pier on the eastern edge of the island.',
        'Wears a white captain cap with an anchor and a yellow neckerchief.',
        'Carries a coiled rope beside the white sailboats.',
      ],
    },
    directionHint: {
      zh: '往東北方向走過東石橋，繼續往東走到靠海的木頭棧橋！',
      en: 'Cross the east stone bridge and walk east onto the wooden pier over the sea!',
    },
    thankYou: {
      zh: '呀嗬！謝謝你把航海潮汐表送到碼頭來，小水手你的讀圖功力滿分！',
      en: 'Ahoy! Thanks for bringing this tide chart straight to the pier—top-notch navigation, little sailor!',
    },
  },
  {
    recipientId: 'dock-otter',
    districtId: 'marina',
    district: { zh: '潮光碼頭', en: 'Tideglass Marina' },
    clues: {
      zh: [
        '站在東邊海灣的木頭碼頭上，身邊有遮陽傘與帆船。',
        '毛色棕棕的、繫著小布袋與圍裙，最會游泳。',
        '退潮時喜歡在棧橋柱子旁撿亮晶晶的小貝殼。',
      ],
      bi: [
        '待在東邊木棧橋（marina pier）盡頭、遮陽傘（parasol）附近。',
        '毛色棕色、穿著圍裙（apron），天生愛游泳（swimmer）。',
        '最喜歡在海邊撿彩虹貝殼（shells）。',
      ],
      en: [
        'Stands near the end of the eastern wooden pier by the striped parasols.',
        'Has brown fur, wears a dock apron, and is a natural swimmer.',
        'Loves collecting shiny shells at low tide.',
      ],
    },
    directionHint: {
      zh: '過東石橋後一路往東走到海面上的木棧橋遠端！',
      en: 'Cross the east bridge and follow the wooden pier all the way out to the harbor!',
    },
    thankYou: {
      zh: '哇！真的是寄給我的貝殼交換信！謝謝你跑這麼遠來碼頭找我！',
      en: 'Whoa! That really is my shell-swap postcard! Thanks for running all the way out to the pier!',
    },
  },
  {
    recipientId: 'corgi-baker',
    districtId: 'square',
    district: { zh: '月灣廣場', en: 'Crescent Square' },
    clues: {
      zh: [
        '在島嶼中央有金色月牙噴水池的大石板廣場上。',
        '戴著蓬蓬的白色高廚師帽，穿紅白條紋圍裙。',
        '腰間提著裝滿法棍麵包的小籃子，耳朵大大的。',
      ],
      bi: [
        '住在島中央的大廣場（central square），靠近金色噴水池（fountain）。',
        '戴白色廚師帽（chef hat），穿紅白條紋圍裙（striped apron）。',
        '帶著剛出爐的麵包（bread），最會做可頌！',
      ],
      en: [
        'Strolls around the big central stone square beside the golden crescent fountain.',
        'Wears a puffy white chef hat and a red-and-white striped apron.',
        'Carries a small basket of fresh bread loaves.',
      ],
    },
    directionHint: {
      zh: '從松影村往北穿過樹林小徑，回到島嶼正中央的大廣場！',
      en: 'Walk north through the woodland path back to the central plaza!',
    },
    thankYou: {
      zh: '太好了，這正是橘帆市集寄來的新鮮果醬食譜！送你滿滿麵包香的感謝！',
      en: 'Hooray! That is the fresh marmalade recipe I asked for—thank you so much, little courier!',
    },
  },
  {
    recipientId: 'fox-painter',
    districtId: 'square',
    district: { zh: '月灣廣場', en: 'Crescent Square' },
    clues: {
      zh: [
        '在中央大噴水池西側的圓形石板廣場上寫生。',
        '斜戴著一頂藍綠色畫家貝雷帽，有一條蓬鬆大尾巴。',
        '穿著沾滿彩色顏料點的畫衣，手上拿著畫筆與調色盤。',
      ],
      bi: [
        '在中央噴水池（fountain）西邊的廣場散步。',
        '戴著藍綠色貝雷帽（beret），身後有橘白色大尾巴（fluffy tail）。',
        '拿著畫筆（paintbrush）和調色盤（palette）畫水彩。',
      ],
      en: [
        'Paints on the west side of the central stone plaza near the crescent fountain.',
        'Wears a tilted teal beret and has a big fluffy orange-and-white tail.',
        'Holds a paintbrush and a colorful wooden palette.',
      ],
    },
    directionHint: {
      zh: '往北回到島中央的月灣廣場，在噴水池偏西邊找找看！',
      en: 'Head north to the central plaza and look along the west side of the fountain!',
    },
    thankYou: {
      zh: '哇！是我訂的新水彩顏料到貨通知！你的觀察力跟畫家一樣敏銳喔！',
      en: 'Oh! My new watercolor pigments arrived! You have the sharp eyes of a true artist!',
    },
  },
  {
    recipientId: 'bear-explorer',
    districtId: 'square',
    district: { zh: '月灣廣場', en: 'Crescent Square' },
    clues: {
      zh: [
        '就在島中央大噴水池南側迎接每一位旅人。',
        '戴著軍綠色探險帽、穿背心，肩上斜背著小皮包。',
        '走遍七座海島，最熟悉月牙噴水池的古老傳說。',
      ],
      bi: [
        '站在中央廣場（square）噴水池南邊（south side）。',
        '戴著探險帽（explorer hat），背著小斜背包（satchel）。',
        '最喜歡分享海島冒險故事（island adventure）。',
      ],
      en: [
        'Greets travelers on the south side of the central crescent fountain.',
        'Wears an olive explorer cap, vest, and a leather satchel.',
        'Has explored seven islands and knows every local legend.',
      ],
    },
    directionHint: {
      zh: '從松影村往北回到島中央的月灣廣場南側入口附近！',
      en: 'Walk north back to the south entrance of Crescent Square!',
    },
    thankYou: {
      zh: '哈哈，是老航海夥伴寄來的探險明信片！你果然是最棒的小嚮導！',
      en: 'Haha, a postcard from my old sailing crew! You really are a top-class island guide!',
    },
  },
  {
    recipientId: 'cat-grocer',
    districtId: 'market',
    district: { zh: '橘帆市集', en: 'Tangerine Market' },
    clues: {
      zh: [
        '在島嶼西北邊有許多攤位與遮陽棚的熱鬧廣場。',
        '戴著繫有紅緞帶的大草帽，穿著綠色圍裙。',
        '手臂挽著一籃金黃色蜜柑，毛色是可愛的三花斑紋。',
      ],
      bi: [
        '在西北邊熱鬧的市集（northwest market）攤位旁。',
        '戴著紅緞帶草帽（straw hat）和綠色圍裙（green apron）。',
        '提著裝滿蜜柑（tangerines）的小籃子（basket）。',
      ],
      en: [
        'Strolls through the busy northwest square filled with striped stalls.',
        'Wears a wide straw hat with a red ribbon and a green apron.',
        'Carries a woven basket full of bright honey tangerines.',
      ],
    },
    directionHint: {
      zh: '往西北方向走到整座島左上角、有很多攤販遮陽棚的地方！',
      en: 'Head northwest to the bustling corner filled with market stalls!',
    },
    thankYou: {
      zh: '喵～這封南坡果園寄來的蜜柑採收通知我收到了！謝謝你跑這一趟！',
      en: 'Meow~ I got the harvest update from the orchard! Thank you so much for delivering it!',
    },
  },
  {
    recipientId: 'raccoon-tinker',
    districtId: 'market',
    district: { zh: '橘帆市集', en: 'Tangerine Market' },
    clues: {
      zh: [
        '在西北邊市集東側，離那台復古遊戲街機很近。',
        '臉上有招牌黑眼罩花紋，身後有黑白條紋大尾巴。',
        '穿卡其色小背心、背著裝滿齒輪與零件的工具袋。',
      ],
      bi: [
        '在西北邊市集（market）靠近復古街機（arcade machine）的位置。',
        '臉上有眼罩花紋，後面有條紋尾巴（striped tail）。',
        '背著工具包（tool satchel），最會修理齒輪（gears）。',
      ],
      en: [
        'Hangs out on the east side of the northwest market near the retro arcade.',
        'Has dark mask markings around the eyes and a ringed fluffy tail.',
        'Wears a tan vest and carries a satchel of brass gears and tools.',
      ],
    },
    directionHint: {
      zh: '前往島嶼西北邊的橘帆市集，在東邊角落找找看！',
      en: 'Head to the northwest market square and check the east side!',
    },
    thankYou: {
      zh: '太棒了！這張黃銅零件設計圖我找了好久，你送得又快又準！',
      en: 'Awesome! I have been waiting for these brass gear blueprints—speedy and accurate delivery!',
    },
  },
  {
    recipientId: 'squirrel-scout',
    districtId: 'market',
    district: { zh: '橘帆市集', en: 'Tangerine Market' },
    clues: {
      zh: [
        '在西北邊市集中央石台大鼓旁邊巡邏。',
        '戴著綠色童軍帽，有一條高高捲起的橘紅色蓬鬆尾巴。',
        '每天清點攤車招牌，還常常敬禮跟大家打招呼。',
      ],
      bi: [
        '在西北邊市集（market）中央大鼓（big drum）旁邊。',
        '戴著童軍帽（scout cap），有蓬鬆大尾巴（fluffy tail）。',
        '是精力充沛的小隊長（scout leader），喜歡敬禮！',
      ],
      en: [
        'Patrols beside the big festival drum in the center of the northwest market.',
        'Wears a green scout cap and has a big curled reddish-orange tail.',
        'Loves saluting visitors and checking every cart.',
      ],
    },
    directionHint: {
      zh: '往西北方走到橘帆市集，在中央石台與大鼓附近！',
      en: 'Go northwest to the market square right around the central drum stage!',
    },
    thankYou: {
      zh: '敬禮！收到小隊總部的最新任務明信片！授予你一枚榮譽送信章！',
      en: 'Salute! Official scout postcard received—you earned an honorary courier badge!',
    },
  },
  {
    recipientId: 'alpaca-florist',
    districtId: 'garden',
    district: { zh: '風鈴花圃', en: 'Windbell Gardens' },
    clues: {
      zh: [
        '住在島嶼西邊開滿薰衣草與藍繡球的花田裡。',
        '全身軟綿綿白絨絨的，頭上戴著紫色野花花環。',
        '穿著藍色丹寧圍裙、抱著花束，腰邊掛著金色小澆花壺。',
      ],
      bi: [
        '住在西邊開滿鮮花的花園（west flower garden）。',
        '頭戴野花花環（flower crown），穿藍色圍裙（denim apron）。',
        '手上抱著薰衣草花束（bouquet），腰間掛著澆花壺（watering can）。',
      ],
      en: [
        'Strolls through the western flower beds blooming with lavender and hydrangea.',
        'Has fluffy cream wool and wears a purple wildflower crown.',
        'Wears a blue apron, hugs a bouquet, and carries a tiny watering can.',
      ],
    },
    directionHint: {
      zh: '往西邊穿過石橋，就能到達開滿紫色與藍色花朵的區域！',
      en: 'Head west across the stone bridge to the colorful flower fields!',
    },
    thankYou: {
      zh: '哇～這張花藝配色明信片好漂亮！謝謝你，這份溫暖像春風一樣輕柔呢！',
      en: 'Aww~ What a lovely floral postcard! Thank you—your kindness feels as gentle as a spring breeze!',
    },
  },
  {
    recipientId: 'frog-gardener',
    districtId: 'garden',
    district: { zh: '風鈴花圃', en: 'Windbell Gardens' },
    clues: {
      zh: [
        '在島嶼西邊的向日葵花拱門附近巡邏照顧花苗。',
        '頭頂戴著一片大大的綠色荷葉當遮陽帽。',
        '穿著繡有向日葵的藍色吊帶褲和一雙亮黃色雨靴。',
      ],
      bi: [
        '在西邊花園（west garden）的向日葵花拱（flower arch）旁。',
        '頭上戴著大綠葉帽（leaf hat），全身綠油油的。',
        '穿向日葵吊帶褲（overalls）和黃色雨靴（yellow boots）。',
      ],
      en: [
        'Checks on sprouts near the sunflower flower arch on the west side of the island.',
        'Wears a big green leaf on top of their head like a sun hat.',
        'Dressed in sunflower overalls and bright yellow rain boots.',
      ],
    },
    directionHint: {
      zh: '往西邊走過西石橋，在花園南側的花拱門旁邊找找看！',
      en: 'Cross the west stone bridge and look beside the garden flower arch!',
    },
    thankYou: {
      zh: '呱哈！這正是新一批向日葵花籽的種植指南！你找路比我跳得還快呢！',
      en: 'Ribbit! That is my new sunflower planting guide—you found me faster than I can hop!',
    },
  },
  {
    recipientId: 'garden-deer',
    districtId: 'garden',
    district: { zh: '風鈴花圃', en: 'Windbell Gardens' },
    clues: {
      zh: [
        '在西邊花園的石噴泉與木風鈴旁邊靜靜散步。',
        '頭上有可愛的小鹿角，戴著草帽與綠色園藝圍裙。',
        '溫柔照顧著整片薰衣草與小雛菊花叢。',
      ],
      bi: [
        '在西邊花園（west garden）石噴泉（stone fountain）和木風鈴（wooden bell）旁。',
        '頭上有小小鹿角（antlers），穿綠色園藝服（green apron）。',
        '最喜歡傾聽微風吹過花叢的聲音。',
      ],
      en: [
        'Walks gently beside the stone fountain and wooden windbell in the west garden.',
        'Has small antlers peeking above a sun hat and wears a green apron.',
        'Tends the lavender and daisy beds with quiet care.',
      ],
    },
    directionHint: {
      zh: '往西走到西石橋北側的風鈴花圃石噴泉旁邊！',
      en: 'Walk west past the west bridge to the garden fountain and wooden bell!',
    },
    thankYou: {
      zh: '輕輕謝謝你把這張植物筆記明信片送過來，花朵們一定也很開心見到你！',
      en: 'Thank you so kindly for bringing this botanical postcard—the flowers are happy to see you too!',
    },
  },
  {
    recipientId: 'hedgehog-scout',
    districtId: 'observatory',
    district: { zh: '翡翠觀星台', en: 'Jade Observatory' },
    clues: {
      zh: [
        '在東北邊最高的石板觀景台西側眺望全島風景。',
        '背上有一排尖尖的小刺，穿著綠色探險背心。',
        '最喜歡在白天用筆記本記錄天上雲朵的流向。',
      ],
      bi: [
        '站在東北邊最高山頂的觀景台（summit terrace）。',
        '背上有小刺（quills），穿探險背心（scout vest）。',
        '喜歡畫星圖（star maps）與記錄雲朵（clouds）。',
      ],
      en: [
        'Looks out over the whole island from the high northeast stone terrace.',
        'Has tiny spiky quills on the back and wears a green scout vest.',
        'Loves sketching star maps and tracking drifting clouds.',
      ],
    },
    directionHint: {
      zh: '往東北方向爬上五段長長石階，到山頂觀星台圓頂前找找看！',
      en: 'Climb the five stone staircases in the northeast up to the observatory terrace!',
    },
    thankYou: {
      zh: '哇！你真的爬上這麼高幫我送信！這張雲朵觀測明信片我會好好收進筆記本！',
      en: 'Whoa, you climbed all the way up here for me! I will treasure this cloud-watching postcard!',
    },
  },
  {
    recipientId: 'redpanda-teahouse',
    districtId: 'village',
    district: { zh: '松影村', en: 'Pineshade Village' },
    clues: {
      zh: [
        '就在南邊滿是紅瓦小屋與松樹的小村莊巷子裡。',
        '額頭綁著白色布帶，有一條紅白相間的長條紋尾巴。',
        '穿著綠色背心、腰間掛著小茶壺，最會泡蜜柑花茶。',
      ],
      bi: [
        '就在南邊的小屋村莊（south village）巷道中央。',
        '綁著頭帶（headband），有紅白條紋長尾巴（striped tail）。',
        '帶著小茶壺（teapot），泡著香噴噴的下午茶（afternoon tea）。',
      ],
      en: [
        'Lives right along the cozy lane of red-roofed cottages in the south village.',
        'Wears a white headband and has a long red-and-white striped tail.',
        'Carries a tiny teapot and brews warm citrus blossom tea.',
      ],
    },
    directionHint: {
      zh: '不用跑太遠！就在你現在所在的松影村往東走幾步的村道中央！',
      en: 'Not far at all—just stroll a little east down the main lane of Pineshade Village!',
    },
    thankYou: {
      zh: '哈哈，原來鄰居的茶葉明信片就寄給我呀！來喝一杯暖暖的花茶慶祝吧！',
      en: 'Haha, the neighbor’s tea postcard was right next door for me! Let’s celebrate with a warm cup!',
    },
  },
  {
    recipientId: 'capybara-traveler',
    districtId: 'village',
    district: { zh: '松影村', en: 'Pineshade Village' },
    clues: {
      zh: [
        '在島嶼東南邊看得到大海的村莊步道上慢慢散步。',
        '頭頂穩穩頂著一顆圓圓黃黃的小柚子。',
        '披著藍白條紋彩紋披風、背著大大的旅行背包。',
      ],
      bi: [
        '在東南邊靠海的村莊步道（southeast sea promenade）慢步。',
        '頭上頂著一顆小柚子（yuzu fruit）。',
        '穿著條紋披風（striped poncho）和旅行大背包（backpack）。',
      ],
      en: [
        'Walks unhurriedly along the southeast seaside lane of the cottage village.',
        'Balances a little yellow yuzu fruit calmly on top of the head.',
        'Wears a woven striped poncho and carries a big travel backpack.',
      ],
    },
    directionHint: {
      zh: '沿著松影村的村道一路往東走，快到東邊海岸步道的地方就能遇見！',
      en: 'Follow the Pineshade Village lane all the way east toward the coastal promenade!',
    },
    thankYou: {
      zh: '慢慢地收下囉……這張溫泉明信片讓人心情暖呼呼的，謝謝你用心讀完線索！',
      en: 'Receiving this nice and slowly... What a cozy hot-spring postcard! Thank you for reading so carefully!',
    },
  },
];

export function generatePostmanQuest(
  langMode: PostcardLangMode,
  excludeRecipientId?: string,
): PostmanQuest {
  const pool = POSTMAN_CLUES.filter((c) => c.recipientId !== excludeRecipientId);
  const card = pool[Math.floor(Math.random() * pool.length)] ?? POSTMAN_CLUES[0];
  return {
    id: `postman-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    card,
    langMode,
    hintLevel: 0,
    attempts: 0,
  };
}
