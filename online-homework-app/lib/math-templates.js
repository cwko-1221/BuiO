'use strict';

// Dynamic Parameterized P1-P6 HK EDB Math Templates (calc, fill, tool, order, match).
// Every instance has a deterministic self-describing bankId:
//   "T-P<grade>-<CODE>[-<OPT>][-<LVL>[<MODE>]]-<SEED>" (<=40 chars, [A-Z0-9-]).
// That enables:
//   1. Practically unlimited fresh non-repeating variations across calc, fill, tool, order & match.
//   2. True 4-tier difficulty scaling (easy / normal / hard / ncs) in numbers, steps, wording & distractors.
//   3. Rich Hong Kong everyday story shell pools (5-6 contexts per operation + NCS short-sentence mode).
//   4. Authoritative server-side re-verification & rescuePlan hydration on save/create
//      (zero DB schema changes, backward-compatible with untagged T-* IDs, auto-invalidates on teacher edit).

const core = require('../public/js/core.js');
const mathVisual = require('./math-visual.js');
const { understand } = require('../../shared/rescue/understand.js');
const { prepareStored, renderBoard, questionHash, questionContentHash, validateBankPlan } = require('../../shared/rescue/guide.js');
const { UNIT_BY_CODE } = require('../../scripts/math-bank/catalog.cjs');
const { makeVerify, questionDisplayText, conceptPlan } = require('../../scripts/math-bank/hint-builder.cjs');
const { registerExtraTemplates } = require('./math-templates-extra');

// Seeded PRNG (Mulberry32) — 100% deterministic for a given integer seed
function makeRng(seed) {
  let a = (Number(seed) >>> 0) || 1;
  const next = () => {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: arr => arr[Math.floor(next() * arr.length)],
    shuffle: arr => {
      const out = [...arr];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
}

const gcd = (a, b) => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1;
};
const lcm = (a, b) => (a * b) / gcd(a, b);
const fracStr = (n, d) => {
  const g = gcd(n, d);
  return d / g === 1 ? String(n / g) : `${n / g}/${d / g}`;
};
const fmtDec = (n, dp = 2) => {
  const s = Number(n).toFixed(dp);
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
};

const VALID_LEVELS = new Set(['easy', 'normal', 'hard', 'ncs']);
const LEVEL_TO_CODE = { easy: 'E', normal: 'N', hard: 'H', ncs: 'S' };
const CODE_TO_LEVEL = { E: 'easy', N: 'normal', H: 'hard', S: 'ncs' };
const MODE_TO_CODE = { bare: 'B', story: 'W' };
const CODE_TO_MODE = { B: 'bare', W: 'story' };

function lvlOf(opts = {}) {
  return VALID_LEVELS.has(opts?.level) ? opts.level : 'normal';
}

function wantStory(rng, opts = {}, defaultProb = 0.55) {
  if (opts?.storyMode === 'bare') return false;
  if (opts?.storyMode === 'story') return true;
  return rng.next() < defaultProb;
}

function makeNumericExtras(rng, ansNum, stepCandidates = [1, 2, 10, -1, -2, -10]) {
  const target = Number(ansNum);
  const out = new Set();
  for (const d of rng.shuffle(stepCandidates)) {
    const v = target + d;
    if (v > 0 && v !== target) out.add(String(Math.round(v * 1000) / 1000));
    if (out.size >= 3) break;
  }
  let bump = 1;
  while (out.size < 3) {
    const v = target + bump++;
    if (v > 0 && v !== target) out.add(String(Math.round(v * 1000) / 1000));
  }
  return [...out].slice(0, 3);
}

// ============================================================================
// RICH HONG KONG EVERYDAY STORY SHELL POOLS (5-6 contexts + NCS short mode)
// ============================================================================
const KIDS = ['小明', '小美', '小華', '志明', '家欣', '樂軒', '思穎', '子朗', '心怡', '俊傑', '凱晴', '栢熙'];
const FRUITS = [['蘋果', '個'], ['橙', '個'], ['雪梨', '個'], ['芒果', '個'], ['奇異果', '個'], ['士多啤梨', '粒']];
const STATIONERY = [['鉛筆', '枝'], ['原子筆', '枝'], ['擦膠', '塊'], ['故事書', '本'], ['練習簿', '本'], ['貼紙', '張'], ['文件夾', '個']];
const SNACKS = [['朱古力', '粒'], ['曲奇', '塊'], ['糖果', '粒'], ['紙杯蛋糕', '個'], ['提子包', '個'], ['鬆餅', '個']];
const ITEMS_BUY = [['故事書', '本'], ['顏色筆', '盒'], ['筆記簿', '本'], ['水彩盒', '盒'], ['拼圖', '盒'], ['文具袋', '個'], ['羽毛球拍', '塊']];

function storyAdd(rng, a, b, lv, pool = [...FRUITS, ...STATIONERY]) {
  const [item, u] = rng.pick(pool);
  const k1 = rng.pick(KIDS), k2 = rng.pick(KIDS.filter(x => x !== k1));
  if (lv === 'ncs') {
    const shells = [
      `${k1}有 ${a} ${u}${item}。${k2}有 ${b} ${u}。兩人共有多少${u}？`,
      `箱內有 ${a} ${u}${item}，又放入 ${b} ${u}。現在共有多少${u}？`,
      `上午賣了 ${a} ${u}${item}，下午賣了 ${b} ${u}。共賣了多少${u}？`,
    ];
    return { prompt: rng.pick(shells), unit: u };
  }
  const shells = [
    `${k1}有 ${a} ${u}${item}，${k2}有 ${b} ${u}${item}。兩人一共有多少${u}${item}？`,
    `圖書角原有 ${a} ${u}${item}，老師今天再添置了 ${b} ${u}。現在一共有多少${u}${item}？`,
    `文具店上午售出 ${a} ${u}${item}，下午售出 ${b} ${u}。全日合共售出多少${u}${item}？`,
    `環保週甲組收集了 ${a} ${u}${item}，乙組收集了 ${b} ${u}。兩組共收集了多少${u}${item}？`,
    `烘焙班第一盤烤了 ${a} ${u}${item}，第二盤烤了 ${b} ${u}。兩盤共有多少${u}${item}？`,
    `校慶義賣攤位原有 ${a} ${u}${item}，義工又送來 ${b} ${u}。攤位現在共有多少${u}${item}？`,
  ];
  return { prompt: rng.pick(shells), unit: u };
}

function storySub(rng, a, b, lv, allowSell = true, pool = [...FRUITS, ...SNACKS]) {
  const [item, u] = rng.pick(pool);
  const kid = rng.pick(KIDS);
  if (lv === 'ncs') {
    const shells = [
      `${kid}有 ${a} ${u}${item}。吃了 ${b} ${u}。還剩多少${u}？`,
      `盒內有 ${a} ${u}${item}。拿走 ${b} ${u}。還剩多少${u}？`,
      `架上有 ${a} ${u}${item}。分給同學 ${b} ${u}。還剩多少${u}？`,
    ];
    return { prompt: rng.pick(shells), unit: u };
  }
  const shells = allowSell
    ? [
        `${kid}原有 ${a} ${u}${item}，送了 ${b} ${u}給朋友。還剩多少${u}${item}？`,
        `果欄原有 ${a} ${u}${item}，今日售出 ${b} ${u}後，還剩多少${u}${item}？`,
        `禮堂原有 ${a} ${u}${item}，活動後派發了 ${b} ${u}，還剩多少${u}${item}？`,
        `書架上放了 ${a} ${u}${item}，同學借走了 ${b} ${u}，書架上還剩多少${u}${item}？`,
        `小食部預備了 ${a} ${u}${item}，小息時賣出 ${b} ${u}，還剩多少${u}${item}？`,
      ]
    : [
        `${kid}原有 ${a} ${u}${item}，吃了 ${b} ${u}。還剩多少${u}${item}？`,
        `籃內原有 ${a} ${u}${item}，拿走了 ${b} ${u}。籃內還剩多少${u}${item}？`,
        `課室原有 ${a} ${u}${item}，分給同學 ${b} ${u}後，還剩多少${u}${item}？`,
        `桌上放了 ${a} ${u}${item}，收起了 ${b} ${u}，桌上還剩多少${u}${item}？`,
      ];
  return { prompt: rng.pick(shells), unit: u };
}

function storyMul(rng, a, b, lv, pool = [...SNACKS, ...STATIONERY]) {
  const [item, u] = rng.pick(pool);
  if (lv === 'ncs') {
    const shells = [
      `每盒有 ${a} ${u}${item}。有 ${b} 盒。共有多少${u}？`,
      `每排有 ${a} 張椅子。有 ${b} 排。共有多少張椅子？`,
    ];
    const picked = rng.pick(shells);
    return { prompt: picked, unit: picked.includes('椅子') ? '張' : u };
  }
  const shells = [
    [`每盒有 ${a} ${u}${item}，學校訂購了 ${b} 盒，一共有多少${u}${item}？`, u],
    [`每箱裝有 ${a} ${u}${item}，貨車運來 ${b} 箱，合共有多少${u}${item}？`, u],
    [`禮堂每行擺放了 ${a} 張椅子，共有 ${b} 行，禮堂合共有多少張椅子？`, '張'],
    [`每包有 ${a} ${u}${item}，老師預備了 ${b} 包作獎品，共有多少${u}${item}？`, u],
    [`社區中心每場工作坊可容納 ${a} 名參加者，今月舉辦了 ${b} 場，合共可容納多少名參加者？`, '名'],
  ];
  const [prompt, unit] = rng.pick(shells);
  return { prompt, unit };
}

function storyDiv(rng, n, d, lv, pool = [...FRUITS, ...SNACKS, ...STATIONERY]) {
  const [item, u] = rng.pick(pool);
  if (lv === 'ncs') {
    const shells = [
      `有 ${n} ${u}${item}。平均分給 ${d} 人。每人分得多少${u}？`,
      `有 ${n} ${u}${item}。平均裝入 ${d} 盒。每盒有多少${u}？`,
    ];
    return { prompt: rng.pick(shells), unit: u };
  }
  const shells = [
    `把 ${n} ${u}${item}平均分給 ${d} 名同學，每名同學分得多少${u}？`,
    `烘焙店把 ${n} ${u}${item}平均裝進 ${d} 個禮盒，每個禮盒有多少${u}？`,
    `圖書館把 ${n} ${u}${item}平均放在 ${d} 個書架上，每個書架放了多少${u}？`,
    `老師將 ${n} ${u}${item}平均分給 ${d} 組參加比賽的同學，每組分得多少${u}？`,
    `義工隊把 ${n} ${u}${item}平均放進 ${d} 個禮物袋，每個禮物袋有多少${u}？`,
  ];
  return { prompt: rng.pick(shells), unit: u };
}

const CLOCK_CONTEXTS = [
  '早會開始了，鐘面顯示的是甚麼時間？',
  '小息鐘聲響起，鐘面顯示的是甚麼時間？',
  '數學堂開始時，鐘面顯示的是甚麼時間？',
  '午膳時間到了，鐘面顯示的是甚麼時間？',
  '放學鈴聲響起，鐘面顯示的是甚麼時間？',
  '圖書館開放時，鐘面顯示的是甚麼時間？',
  '音樂班下課時，鐘面顯示的是甚麼時間？',
  '爸爸回家吃晚飯，鐘面顯示的是甚麼時間？',
  '校車準時開出，鐘面顯示的是甚麼時間？',
  '游泳練習開始，鐘面顯示的是甚麼時間？',
  '美術課結束時，鐘面顯示的是甚麼時間？',
  '體育堂集合了，鐘面顯示的是甚麼時間？',
];

const POLY_CONTEXTS = [
  '數一數，圖中的多邊形標誌共有多少條邊？',
  '從標記點出發沿外框數一圈，圖中多邊形有多少條邊？',
  '觀察這塊地磚形狀的平面圖形，它有多少條直邊？',
  '沿着圖中多邊形的外框逐條數，共有幾條直邊？',
  '看一看這個幾何圖案，它的外框一共有多少條邊？',
  '圖中這塊七巧板拼出的多邊形有多少條直邊？',
  '仔細數清外圍每條直邊，這個多邊形有多少條邊？',
  '圖中路牌外框形狀的多邊形共有多少條邊？',
];

function safeMetaFor(q) {
  return {
    type: q.type,
    tool: q.tool || '',
    mode: q.mode || '',
    step: q.step,
    tick: q.tick,
    start: q.start,
    time: q.time,
    sides: q.sides,
    unit: q.unit || '',
    parts: q.parts,
    shape: q.shape || '',
    from: q.from,
    to: q.to,
    chartKind: q.chartKind || '',
    title: q.title || '',
    bars: Array.isArray(q.bars) ? q.bars.map(b => ({ name: b.name, value: b.value })) : undefined,
    major: q.major,
    minor: q.minor,
    options: q.options,
    items: q.items,
    pairs: q.pairs,
    groups: q.groups,
  };
}

// ============================================================================
// TEMPLATE REGISTRY (130+ parameterized templates across P1-P6, 5 question types)
// ============================================================================
const TEMPLATES = [];

function register(def) {
  const unit = UNIT_BY_CODE[def.unitCode];
  if (!unit) throw new Error(`Unknown EDB unitCode in math-templates: ${def.unitCode}`);
  const id = `T-${unit.grade}-${def.code}`;
  if (!/^[A-Z0-9-]{4,28}$/.test(id)) throw new Error(`Invalid template id: ${id}`);
  TEMPLATES.push({
    id,
    code: def.code,
    grade: unit.grade,
    category: def.category || unit.category,
    unitCode: def.unitCode,
    unitName: unit.name,
    type: def.type,
    tool: def.tool || '',
    toolKeys: def.toolKeys || (def.tool ? [def.tool] : []),
    chartKinds: def.chartKinds || [],
    focus: [...new Set(def.focus || unit.focus)],
    keywords: [...new Set([...(unit.keywords || []), ...(def.keywords || [])])],
    levels: def.levels || ['easy', 'normal', 'hard', 'ncs'],
    supportsStoryMode: def.supportsStoryMode === true,
    generate: def.generate,
  });
}

// ----------------------------------------------------------------------------
// P1 TEMPLATES (Strict P1: no borrowing, no 2-step sub, no mul/div, no change,
// clock whole/half hours only, ruler whole cm from 0)
// ----------------------------------------------------------------------------
register({
  code: '1N2-ADD', unitCode: '1N2', type: 'calc', focus: ['加法', '應用題'], levels: ['easy', 'normal', 'hard', 'ncs'], supportsStoryMode: true,
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const story = wantStory(rng, opts, 0.65);
    if (lv === 'hard') {
      const a = rng.int(3, 7), b = rng.int(3, 7), c = rng.int(2, 18 - a - b);
      if (c < 2) return null;
      const ans = a + b + c;
      if (!story) {
        return { q: { type: 'calc', prompt: `計算：${a} + ${b} + ${c} = ?`, expression: `${a}+${b}+${c}`, answer: String(ans), hint: '先把前兩個數相加，再加上第三個數（可先找能湊成 10 的兩個數）。', explain: `${a} + ${b} + ${c} = ${ans}。` } };
      }
      const [item, u] = rng.pick(FRUITS);
      return {
        q: { type: 'calc', prompt: `果籃原有 ${a} ${u}${item}，媽媽放入 ${b} ${u}，爸爸再放入 ${c} ${u}。果籃現共有多少${u}${item}？`, expression: `${a}+${b}+${c}`, answer: String(ans), unit: u, hint: '把三次的數量依次相加（連加）。', explain: `${a} + ${b} + ${c} = ${ans}（${u}）。` },
      };
    }
    const a = lv === 'easy' || lv === 'ncs' ? rng.int(1, 5) : rng.int(4, 9);
    const b = lv === 'easy' || lv === 'ncs' ? rng.int(1, 9 - a) : rng.int(4, 9);
    if (!story) {
      return { q: { type: 'calc', prompt: `計算：${a} + ${b} = ?`, expression: `${a}+${b}`, answer: String(a + b), hint: a + b > 10 ? '可以用「湊十法」先把較大的數湊成 10 再加。' : '從較大的數開始往後順數。', explain: `${a} + ${b} = ${a + b}。` } };
    }
    const s = storyAdd(rng, a, b, lv, [...FRUITS, ...STATIONERY]);
    return { q: { type: 'calc', prompt: s.prompt, expression: `${a}+${b}`, answer: String(a + b), unit: s.unit, hint: '把兩部分合起來，用加法。', explain: `${a} + ${b} = ${a + b}（${s.unit}）。` } };
  },
});

register({
  code: '1N2-SUB', unitCode: '1N2', type: 'calc', focus: ['減法', '應用題'], levels: ['easy', 'normal', 'hard', 'ncs'], supportsStoryMode: true,
  generate(rng, opts) {
    const lv = lvlOf(opts);
    // Strictly NO borrowing: a % 10 >= b % 10
    const tens = lv === 'easy' || lv === 'ncs' ? 0 : lv === 'hard' ? 10 : rng.pick([0, 10]);
    const a1 = rng.int(tens ? 4 : 5, 9);
    const b1 = rng.int(1, a1 - 1);
    const a = tens + a1, b = b1;
    if (!wantStory(rng, opts, 0.65)) {
      return { q: { type: 'calc', prompt: `計算：${a} − ${b} = ?`, expression: `${a}-${b}`, answer: String(a - b), hint: '個位減個位，十位不變。', explain: `${a} − ${b} = ${a - b}。` } };
    }
    const s = storySub(rng, a, b, lv, false, SNACKS);
    return { q: { type: 'calc', prompt: s.prompt, expression: `${a}-${b}`, answer: String(a - b), unit: s.unit, hint: '拿走或吃掉一部分求餘下，用減法。', explain: `${a} − ${b} = ${a - b}（${s.unit}）。` } };
  },
});

register({
  code: '1N4-ADD2', unitCode: '1N4', type: 'calc', focus: ['加法', '應用題'], levels: ['easy', 'normal', 'hard', 'ncs'], supportsStoryMode: true,
  generate(rng, opts) {
    const lv = lvlOf(opts);
    let a, b;
    if (lv === 'easy' || lv === 'ncs') {
      // No carrying: ones sum <= 9
      const aT = rng.int(1, 5), bT = rng.int(1, 8 - aT);
      const aO = rng.int(1, 5), bO = rng.int(1, 9 - aO);
      a = aT * 10 + aO; b = bT * 10 + bO;
    } else if (lv === 'hard') {
      // Guaranteed carrying across tens: ones sum >= 10
      const aT = rng.int(2, 5), bT = rng.int(2, 8 - aT);
      const aO = rng.int(5, 9), bO = rng.int(10 - aO, 9);
      a = aT * 10 + aO; b = bT * 10 + bO;
    } else {
      a = rng.int(14, 58); b = rng.int(11, 95 - a);
    }
    if (!wantStory(rng, opts, 0.55)) {
      return { q: { type: 'calc', prompt: `計算：${a} + ${b} = ?`, expression: `${a}+${b}`, answer: String(a + b), hint: '列直式對齊個位和十位，從個位開始加起，滿十進一。', explain: `${a} + ${b} = ${a + b}。` } };
    }
    const s = storyAdd(rng, a, b, lv, STATIONERY);
    return { q: { type: 'calc', prompt: s.prompt, expression: `${a}+${b}`, answer: String(a + b), unit: s.unit, hint: '把兩部分的數量相加。', explain: `${a} + ${b} = ${a + b}（${s.unit}）。` } };
  },
});

register({
  code: '1N4-SUB2', unitCode: '1N4', type: 'calc', focus: ['減法', '應用題'], levels: ['easy', 'normal', 'hard', 'ncs'], supportsStoryMode: true,
  generate(rng, opts) {
    const lv = lvlOf(opts);
    // Strictly NO borrowing in P1
    const aT = lv === 'easy' || lv === 'ncs' ? rng.int(3, 6) : lv === 'hard' ? rng.int(6, 9) : rng.int(4, 9);
    const bT = rng.int(1, aT - 1);
    const aO = rng.int(lv === 'hard' ? 4 : 2, 9);
    const bO = rng.int(1, aO);
    const a = aT * 10 + aO, b = bT * 10 + bO;
    if (!wantStory(rng, opts, 0.55)) {
      return { q: { type: 'calc', prompt: `計算：${a} − ${b} = ?`, expression: `${a}-${b}`, answer: String(a - b), hint: '對齊個位和十位，個位減個位，十位減十位。', explain: `${a} − ${b} = ${a - b}。` } };
    }
    const s = storySub(rng, a, b, lv, false, FRUITS);
    return { q: { type: 'calc', prompt: s.prompt, expression: `${a}-${b}`, answer: String(a - b), unit: s.unit, hint: '原有減去拿走的數量就是還剩。', explain: `${a} − ${b} = ${a - b}（${s.unit}）。` } };
  },
});

register({
  code: '1N4-FILL', unitCode: '1N4', type: 'fill', focus: ['加法', '減法'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const isAdd = rng.next() < 0.55;
    let a, b, ans, disp;
    if (isAdd) {
      if (lv === 'easy' || lv === 'ncs') { a = rng.int(11, 34); b = rng.int(11, 24); }
      else if (lv === 'hard') { const aO = rng.int(5, 9), bO = rng.int(10 - aO, 9); a = rng.int(2, 5) * 10 + aO; b = rng.int(2, 3) * 10 + bO; }
      else { a = rng.int(12, 55); b = rng.int(11, 39); }
      ans = a + b; disp = `${a} + ${b}`;
    } else {
      const aT = rng.int(3, 9), bT = rng.int(1, aT - 1), aO = rng.int(2, 9), bO = rng.int(1, aO);
      a = aT * 10 + aO; b = bT * 10 + bO; ans = a - b; disp = `${a} − ${b}`;
    }
    return {
      q: { type: 'fill', prompt: lv === 'ncs' ? '填上答案。' : '填上正確的得數。', text: `${disp} = [${ans}]`, bank: true, extras: makeNumericExtras(rng, ans, [1, 2, 10, -1, -10]), hint: '對齊個位與十位小心計算。', explain: `${disp} = ${ans}。` },
    };
  },
});

register({
  code: '1M3-RUL', unitCode: '1M3', type: 'tool', tool: 'ruler', focus: ['長度和距離'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const tick = lv === 'easy' || lv === 'ncs' ? rng.int(3, 9) : lv === 'hard' ? rng.int(11, 18) : rng.int(4, 15);
    return {
      q: { type: 'tool', tool: 'ruler', mode: 'read', step: 1, start: 0, tick, unit: 'cm', answer: String(tick), prompt: lv === 'ncs' ? '這枝鉛筆長多少厘米？' : '圖中的鉛筆長多少厘米？', hint: '鉛筆左端對齊 0 刻度，直接讀出右端指向的刻度。', explain: `鉛筆長 ${tick} 厘米。` },
    };
  },
});

register({
  code: '1M4-CLK', unitCode: '1M4', type: 'tool', tool: 'clock', focus: ['時間'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const hour = rng.int(1, 11);
    const half = lv === 'easy' || lv === 'ncs' ? 0 : lv === 'hard' ? 30 : rng.next() < 0.5 ? 30 : 0;
    const time = hour * 60 + half;
    const mode = lv === 'hard' ? 'set' : lv === 'easy' || lv === 'ncs' ? 'read' : rng.next() < 0.55 ? 'read' : 'set';
    const label = `${hour} 時${half ? '半' : '正'}`;
    const prompt = mode === 'set' ? `把時鐘撥到 ${label}。` : lv === 'ncs' ? '鐘面是幾時？' : rng.pick(CLOCK_CONTEXTS);
    return {
      q: { type: 'tool', tool: 'clock', mode, time, prompt, hint: half ? '半時分針指着 6（30 分），時針在兩數中間。' : '整時分針指着 12，時針對準對應數字。', explain: `鐘面時間是 ${label}。` },
    };
  },
});

register({
  code: '1S2-POLY', unitCode: '1S2', type: 'tool', tool: 'polygon', focus: ['平面圖形'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const sides = lv === 'easy' || lv === 'ncs' ? rng.int(3, 4) : lv === 'hard' ? rng.int(5, 6) : rng.int(3, 6);
    return {
      q: { type: 'tool', tool: 'polygon', mode: 'read', sides, answer: String(sides), prompt: lv === 'ncs' ? '圖中的多邊形有多少條邊？' : rng.pick(POLY_CONTEXTS), hint: '選一個起點，沿外框逐條數一圈，回到起點就停。', explain: `這個多邊形有 ${sides} 條邊。` },
    };
  },
});

// ----------------------------------------------------------------------------
// P2 TEMPLATES (2N2-2N6, 2M1-2M3, 2S4, 2D1)
// ----------------------------------------------------------------------------
register({
  code: '2N2-ADD3', unitCode: '2N2', type: 'calc', focus: ['加法', '應用題'], levels: ['easy', 'normal', 'hard', 'ncs'], supportsStoryMode: true,
  generate(rng, opts) {
    const lv = lvlOf(opts);
    let a, b;
    if (lv === 'easy' || lv === 'ncs') { a = rng.int(110, 340); b = rng.int(20, 140); }
    else if (lv === 'hard') {
      // Force double carrying!
      const aO = rng.int(5, 9), bO = rng.int(10 - aO, 9);
      const aT = rng.int(5, 9), bT = rng.int(10 - aT, 9);
      a = rng.int(2, 4) * 100 + aT * 10 + aO;
      b = rng.int(1, 4) * 100 + bT * 10 + bO;
    } else { a = rng.int(125, 580); b = rng.int(48, 390); }
    if (!wantStory(rng, opts, 0.55)) {
      return { q: { type: 'calc', prompt: `計算：${a} + ${b} = ?`, expression: `${a}+${b}`, answer: String(a + b), hint: '列直式對齊數位，由個位加起，滿十向前一位進一。', explain: `${a} + ${b} = ${a + b}。` } };
    }
    const s = storyAdd(rng, a, b, lv, STATIONERY);
    return { q: { type: 'calc', prompt: s.prompt, expression: `${a}+${b}`, answer: String(a + b), unit: s.unit, hint: '把兩部分的數量相加，小心進位。', explain: `${a} + ${b} = ${a + b}（${s.unit}）。` } };
  },
});

register({
  code: '2N3-MUL', unitCode: '2N3', type: 'calc', focus: ['乘法', '應用題'], levels: ['easy', 'normal', 'hard', 'ncs'], supportsStoryMode: true,
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const lo = lv === 'hard' ? 6 : 2, hi = lv === 'easy' || lv === 'ncs' ? 5 : 9;
    const a = rng.int(lo, hi), b = rng.int(lo, hi);
    if (!wantStory(rng, opts, 0.6)) {
      return { q: { type: 'calc', prompt: `計算：${a} × ${b} = ?`, expression: `${a}×${b}`, answer: String(a * b), hint: `背誦 ${a} 的乘數表求積。`, explain: `${a} × ${b} = ${a * b}。` } };
    }
    const s = storyMul(rng, a, b, lv, SNACKS);
    return { q: { type: 'calc', prompt: s.prompt, expression: `${a}×${b}`, answer: String(a * b), unit: s.unit, hint: `每組數量相同，求 ${b} 個 ${a} 是多少，用乘法。`, explain: `${a} × ${b} = ${a * b}（${s.unit}）。` } };
  },
});

register({
  code: '2N5-SUB3', unitCode: '2N5', type: 'calc', focus: ['減法', '應用題'], levels: ['easy', 'normal', 'hard', 'ncs'], supportsStoryMode: true,
  generate(rng, opts) {
    const lv = lvlOf(opts);
    let a, b;
    if (lv === 'easy' || lv === 'ncs') {
      const aH = rng.int(3, 7), bH = rng.int(1, aH - 1);
      const aT = rng.int(4, 9), bT = rng.int(1, aT);
      const aO = rng.int(4, 9), bO = rng.int(1, aO);
      a = aH * 100 + aT * 10 + aO; b = bH * 100 + bT * 10 + bO;
    } else if (lv === 'hard') {
      // Force borrowing across zero (e.g. 503 - 178)
      a = rng.int(4, 9) * 100 + rng.int(0, 5);
      b = rng.int(1, Math.floor(a / 100) - 1) * 100 + rng.int(3, 8) * 10 + rng.int(6, 9);
    } else {
      a = rng.int(240, 860); b = rng.int(65, a - 45);
    }
    if (!wantStory(rng, opts, 0.55)) {
      return { q: { type: 'calc', prompt: `計算：${a} − ${b} = ?`, expression: `${a}-${b}`, answer: String(a - b), hint: '對齊數位由個位減起，不夠減時向高一位借 1 當 10。', explain: `${a} − ${b} = ${a - b}。` } };
    }
    const s = storySub(rng, a, b, lv, true, [...STATIONERY, ...FRUITS]);
    return { q: { type: 'calc', prompt: s.prompt, expression: `${a}-${b}`, answer: String(a - b), unit: s.unit, hint: '原有減去售出或用去就是剩餘。', explain: `${a} − ${b} = ${a - b}（${s.unit}）。` } };
  },
});

register({
  code: '2N6-DIV', unitCode: '2N6', type: 'calc', focus: ['除法', '應用題'], levels: ['easy', 'normal', 'hard', 'ncs'], supportsStoryMode: true,
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const lo = lv === 'hard' ? 6 : 2, hi = lv === 'easy' || lv === 'ncs' ? 5 : 9;
    const d = rng.int(lo, hi), q = rng.int(lo, hi), n = d * q;
    if (!wantStory(rng, opts, 0.6)) {
      return { q: { type: 'calc', prompt: `計算：${n} ÷ ${d} = ?`, expression: `${n}÷${d}`, answer: String(q), hint: `想一想 ${d} 乘以幾多等於 ${n}？`, explain: `${n} ÷ ${d} = ${q}。` } };
    }
    const s = storyDiv(rng, n, d, lv, FRUITS);
    return { q: { type: 'calc', prompt: s.prompt, expression: `${n}÷${d}`, answer: String(q), unit: s.unit, hint: '平均分用除法計算。', explain: `${n} ÷ ${d} = ${q}（${s.unit}）。` } };
  },
});

register({
  code: '2N3-FILL', unitCode: '2N3', type: 'fill', focus: ['乘法', '除法', '減法'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const kind = rng.pick(['mul', 'div', 'sub']);
    const lo = lv === 'hard' ? 6 : 2, hi = lv === 'easy' || lv === 'ncs' ? 5 : 9;
    let disp, ans;
    if (kind === 'mul') { const a = rng.int(lo, hi), b = rng.int(lo, hi); disp = `${a} × ${b}`; ans = a * b; }
    else if (kind === 'div') { const d = rng.int(lo, hi), q = rng.int(lo, hi); disp = `${d * q} ÷ ${d}`; ans = q; }
    else { const a = lv === 'hard' ? rng.int(61, 95) : rng.int(35, 82), b = rng.int(14, a - 12); disp = `${a} − ${b}`; ans = a - b; }
    return {
      q: { type: 'fill', prompt: lv === 'ncs' ? '填上答案。' : '填上正確的計算結果。', text: `${disp} = [${ans}]`, bank: true, extras: makeNumericExtras(rng, ans, [1, 2, 3, -1, -2, 10]), hint: '小心計算再選擇正確數值。', explain: `${disp} = ${ans}。` },
    };
  },
});

register({
  code: '2M1-RUL', unitCode: '2M1', type: 'tool', tool: 'ruler', focus: ['長度和距離'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const start = lv === 'easy' || lv === 'ncs' ? 0 : lv === 'hard' ? rng.int(2, 6) : rng.int(0, 4);
    const len = rng.int(4, Math.min(13, 19 - start)), tick = start + len;
    return {
      q: { type: 'tool', tool: 'ruler', mode: 'read', step: 1, start, tick, unit: 'cm', answer: String(len), prompt: lv === 'ncs' ? '鉛筆長多少厘米？' : '圖中的鉛筆長多少厘米？', hint: start ? '非零起點量度，用右端刻度減去左端起點刻度。' : '左端對齊 0，直接讀出右端刻度。', explain: `${tick} − ${start} = ${len} 厘米。` },
    };
  },
});

register({
  code: '2M1-CONV', unitCode: '2M1', type: 'calc', focus: ['單位換算', '長度和距離'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const m = lv === 'easy' || lv === 'ncs' ? rng.int(1, 5) : rng.int(2, 8);
    const cm = lv === 'easy' || lv === 'ncs' ? rng.int(1, 8) * 10 : lv === 'hard' ? rng.int(1, 9) : rng.int(12, 95);
    return {
      q: { type: 'calc', prompt: `${m} 米 ${cm} 厘米等於多少厘米？`, expression: `${m}×100+${cm}`, answer: String(m * 100 + cm), unit: '厘米', hint: '1 米 ＝ 100 厘米，先換算米再加厘米（小心十位是否要補 0）。', explain: `${m} × 100 + ${cm} = ${m * 100 + cm}（厘米）。` },
    };
  },
});

register({
  code: '2M2-CLK', unitCode: '2M2', type: 'tool', tool: 'clock', focus: ['時間'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const hour = rng.int(1, 11);
    const min = lv === 'easy' || lv === 'ncs' ? rng.pick([15, 30, 45]) : lv === 'hard' ? rng.pick([35, 40, 45, 50, 55]) : rng.int(1, 11) * 5;
    const time = hour * 60 + min;
    const mode = lv === 'hard' ? 'set' : lv === 'easy' || lv === 'ncs' ? 'read' : rng.next() < 0.55 ? 'read' : 'set';
    const label = `${hour} 時 ${min} 分`;
    return {
      q: { type: 'tool', tool: 'clock', mode, time, prompt: mode === 'set' ? `把時鐘撥到 ${label}。` : lv === 'ncs' ? '鐘面是幾時幾分？' : rng.pick(CLOCK_CONTEXTS), hint: '短針看剛走過的數字，長針每大格代表 5 分鐘。', explain: `時間是 ${label}。` },
    };
  },
});

register({
  code: '2M3-CHG', unitCode: '2M3', type: 'calc', focus: ['貨幣'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const pay = lv === 'easy' || lv === 'ncs' ? rng.pick([20, 50]) : lv === 'hard' ? 100 : rng.pick([50, 100]);
    const price = lv === 'easy' || lv === 'ncs' ? rng.int(6, pay - 5) : lv === 'hard' ? rng.int(27, 89) : rng.int(14, pay - 8);
    const kid = rng.pick(KIDS);
    const [item] = rng.pick(ITEMS_BUY);
    const prompt = lv === 'ncs'
      ? `${item}售 ${price} 元。付 ${pay} 元。應找回多少元？`
      : `${kid}買了一份售 ${price} 元的${item}，付了一張 ${pay} 元紙幣，應找回多少元？`;
    return {
      q: { type: 'calc', prompt, expression: `${pay}-${price}`, answer: String(pay - price), unit: '元', hint: '用所付金額減去貨品價錢。', explain: `${pay} − ${price} = ${pay - price}（元）。` },
    };
  },
});

register({
  code: '2S4-POLY', unitCode: '2S4', type: 'tool', tool: 'polygon', focus: ['平面圖形'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const sides = lv === 'easy' || lv === 'ncs' ? rng.int(3, 5) : rng.int(4, 7);
    return { q: { type: 'tool', tool: 'polygon', mode: 'read', sides, answer: String(sides), prompt: lv === 'ncs' ? '圖中的多邊形有多少條邊？' : rng.pick(POLY_CONTEXTS), hint: '由標記角沿外框逐條數一圈。', explain: `共有 ${sides} 條邊。` } };
  },
});

register({
  code: '2D1-ICON', unitCode: '2D1', type: 'tool', tool: 'chart', toolKeys: ['chart:icons'], chartKinds: ['icons'], focus: ['象形圖'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const themes = [
      ['二丙班最喜歡的水果（人）', '人', ['蘋果', '香蕉', '橙']],
      ['二丁班最喜歡的動物（人）', '人', ['小狗', '小貓', '小兔']],
      ['班內圖書角藏書（本）', '本', ['童話', '漫畫', '繪本']],
      ['校園花盆數目（盆）', '盆', ['紅花', '黃花', '白花']],
    ];
    const [title, unit, names] = rng.pick(themes);
    const vals = [rng.int(3, 12), rng.int(3, 12), rng.int(3, 12)];
    if (vals[0] === vals[1]) vals[1] = vals[0] + 2;
    const bars = names.map((name, i) => ({ name, value: vals[i] }));
    if (lv === 'easy' || lv === 'ncs') {
      return { q: { type: 'tool', tool: 'chart', mode: 'read', chartKind: 'icons', step: 1, title, unit, bars, prompt: `「${bars[0].name}」有多少${unit}？`, answer: String(vals[0]), hint: `數一數「${bars[0].name}」一欄有多少個圖案。`, explain: `共有 ${vals[0]} ${unit}。` } };
    }
    const isDiff = lv === 'hard' ? true : rng.next() < 0.5;
    const prompt = isDiff ? `「${bars[0].name}」和「${bars[1].name}」相差多少${unit}？` : `「${bars[0].name}」和「${bars[2].name}」合共有多少${unit}？`;
    const ans = isDiff ? Math.abs(vals[0] - vals[1]) : vals[0] + vals[2];
    return { q: { type: 'tool', tool: 'chart', mode: 'read', chartKind: 'icons', step: 1, title, unit, bars, prompt, answer: String(ans), hint: '每個圖案代表 1，數清對應兩行再相加或相減。', explain: isDiff ? `相差 ${ans} ${unit}。` : `合共 ${ans} ${unit}。` } };
  },
});

// ----------------------------------------------------------------------------
// P3 TEMPLATES (3N2-3N5, 3M1-3M5, 3S1, 3D1)
// ----------------------------------------------------------------------------
register({
  code: '3N2-MUL1', unitCode: '3N2', type: 'calc', focus: ['乘法', '應用題'], levels: ['easy', 'normal', 'hard', 'ncs'], supportsStoryMode: true,
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const a = lv === 'easy' || lv === 'ncs' ? rng.int(12, 34) : lv === 'hard' ? rng.int(136, 489) : rng.int(28, 195);
    const b = lv === 'easy' || lv === 'ncs' ? rng.int(2, 4) : lv === 'hard' ? rng.int(6, 9) : rng.int(3, 8);
    if (!wantStory(rng, opts, 0.55)) {
      return { q: { type: 'calc', prompt: `計算：${a} × ${b} = ?`, expression: `${a}×${b}`, answer: String(a * b), hint: '用直式由個位起逐位乘以一位數，記得加上進位。', explain: `${a} × ${b} = ${a * b}。` } };
    }
    const s = storyMul(rng, a, b, lv, STATIONERY);
    return { q: { type: 'calc', prompt: s.prompt, expression: `${a}×${b}`, answer: String(a * b), unit: s.unit, hint: '求多組總數用乘法。', explain: `${a} × ${b} = ${a * b}（${s.unit}）。` } };
  },
});

register({
  code: '3N3-DIV1', unitCode: '3N3', type: 'calc', focus: ['除法', '應用題'], levels: ['easy', 'normal', 'hard', 'ncs'], supportsStoryMode: true,
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const d = lv === 'easy' || lv === 'ncs' ? rng.int(2, 4) : lv === 'hard' ? rng.int(6, 9) : rng.int(3, 8);
    const q = lv === 'easy' || lv === 'ncs' ? rng.int(11, 24) : lv === 'hard' ? rng.int(45, 138) : rng.int(16, 85);
    const n = d * q;
    if (!wantStory(rng, opts, 0.55)) {
      return { q: { type: 'calc', prompt: `計算：${n} ÷ ${d} = ?`, expression: `${n}÷${d}`, answer: String(q), hint: '用長除法從最高位開始試商。', explain: `${n} ÷ ${d} = ${q}。` } };
    }
    const s = storyDiv(rng, n, d, lv, SNACKS);
    return { q: { type: 'calc', prompt: s.prompt, expression: `${n}÷${d}`, answer: String(q), unit: s.unit, hint: '平均分裝用除法計算。', explain: `${n} ÷ ${d} = ${q}（${s.unit}）。` } };
  },
});

register({
  code: '3N3-REM', unitCode: '3N3', type: 'calc', focus: ['除法', '應用題'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const cap = lv === 'easy' || lv === 'ncs' ? rng.int(3, 5) : lv === 'hard' ? rng.int(6, 9) : rng.int(4, 8);
    const q = lv === 'easy' || lv === 'ncs' ? rng.int(3, 7) : lv === 'hard' ? rng.int(8, 15) : rng.int(4, 11);
    const rem = rng.int(1, cap - 1), tot = cap * q + rem;
    const ceilMode = opts?.remMode === 'ceil' ? true : opts?.remMode === 'floor' ? false : rng.next() < 0.55;
    if (ceilMode) {
      const shells = lv === 'ncs'
        ? [`有 ${tot} 人坐小巴。每輛最多坐 ${cap} 人。最少要多少輛小巴？`]
        : [
            `${tot} 名學生乘坐小巴去參觀，每輛小巴最多可坐 ${cap} 人。最少需要多少輛小巴？`,
            `工作坊有 ${tot} 份材料需要裝箱，每個紙箱最多放 ${cap} 份。最少需要多少個紙箱？`,
            `${tot} 位團友乘搭觀光船，每艘船最多載 ${cap} 人。最少需要安排多少艘船？`,
          ];
      const prompt = rng.pick(shells);
      const unit = prompt.includes('紙箱') ? '個' : prompt.includes('艘') ? '艘' : '輛';
      return { q: { type: 'calc', prompt, expression: '', answer: String(q + 1), unit, hint: `先算 ${tot} ÷ ${cap} 的商和餘數，剩下的 ${rem} 個也要多用 1 ${unit}（進一法）。`, explain: `${tot} ÷ ${cap} = ${q} 餘 ${rem}，進一法需 ${q + 1} ${unit}。` } };
    }
    const shells = lv === 'ncs'
      ? [`有 ${tot} 塊曲奇。每盒裝 ${cap} 塊。最多可裝滿多少盒？`]
      : [
          `烘焙坊有 ${tot} 粒曲奇，每盒最多裝 ${cap} 粒，最多可裝滿多少盒？`,
          `一條絲帶長 ${tot} 厘米，每 ${cap} 厘米剪成一段用來裝飾，最多可剪成多少段？`,
          `花店有 ${tot} 枝康乃馨，每 ${cap} 枝紮成一束，最多可紮成多少束？`,
        ];
    const prompt = rng.pick(shells);
    const unit = prompt.includes('段') ? '段' : prompt.includes('束') ? '束' : '盒';
    return { q: { type: 'calc', prompt, expression: '', answer: String(q), unit, hint: `先算 ${tot} ÷ ${cap}，餘下的不足一${unit}不能算滿（去尾法）。`, explain: `${tot} ÷ ${cap} = ${q} 餘 ${rem}，最多可完成 ${q} ${unit}。` } };
  },
});

register({
  code: '3N4-MIX', unitCode: '3N4', type: 'calc', focus: ['四則混合計算', '乘法', '加法', '減法'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const form = lv === 'easy' || lv === 'ncs' ? 'addMul' : lv === 'hard' ? rng.pick(['parMul', 'subMul']) : rng.pick(['addMul', 'subMul', 'parMul']);
    let disp, expr, ans;
    if (form === 'addMul') {
      const a = lv === 'easy' || lv === 'ncs' ? rng.int(6, 25) : rng.int(15, 75);
      const b = lv === 'easy' || lv === 'ncs' ? rng.int(2, 6) : rng.int(4, 14);
      const c = rng.int(2, lv === 'easy' || lv === 'ncs' ? 5 : 9);
      disp = `${a} + ${b} × ${c}`; expr = `${a}+${b}×${c}`; ans = a + b * c;
    } else if (form === 'subMul') {
      const b = rng.int(lv === 'hard' ? 7 : 4, 14), c = rng.int(4, 9), a = b * c + rng.int(12, 65);
      disp = `${a} − ${b} × ${c}`; expr = `${a}-${b}×${c}`; ans = a - b * c;
    } else {
      const a = rng.int(12, 38), b = rng.int(6, 26), c = rng.int(4, 9);
      disp = `(${a} + ${b}) × ${c}`; expr = `(${a}+${b})×${c}`; ans = (a + b) * c;
    }
    return {
      q: { type: 'calc', prompt: `計算：${disp} = ?`, expression: expr, answer: String(ans), hint: '有括號先算括號內；無括號先乘除後加減。', explain: `${disp} = ${ans}。` },
    };
  },
});

register({
  code: '3N4-FILL', unitCode: '3N4', type: 'fill', focus: ['四則混合計算', '乘法', '除法'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const kind = lv === 'hard' ? 'mix' : rng.pick(['mix', 'mul', 'div']);
    let disp, ans;
    if (kind === 'mix') {
      const a = rng.int(10, lv === 'hard' ? 60 : 35), b = rng.int(3, 9), c = rng.int(2, lv === 'hard' ? 9 : 6);
      if (lv === 'hard') { disp = `(${a} + ${b}) × ${c}`; ans = (a + b) * c; }
      else { disp = `${a} + ${b} × ${c}`; ans = a + b * c; }
    } else if (kind === 'mul') { const a = rng.int(14, 48), b = rng.int(3, 8); disp = `${a} × ${b}`; ans = a * b; }
    else { const d = rng.int(3, 9), q = rng.int(12, 45); disp = `${d * q} ÷ ${d}`; ans = q; }
    return {
      q: { type: 'fill', prompt: lv === 'ncs' ? '填上答案。' : '填上正確的計算結果。', text: `${disp} = [${ans}]`, bank: true, extras: makeNumericExtras(rng, ans, [2, 5, 10, -2, -5, -10]), hint: '留意運算次序與進位。', explain: `${disp} = ${ans}。` },
    };
  },
});

register({
  code: '3N5-FRAC', unitCode: '3N5', type: 'calc', focus: ['分數', '加法', '減法'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const den = lv === 'easy' || lv === 'ncs' ? rng.pick([4, 5, 6]) : lv === 'hard' ? rng.pick([8, 9, 10, 12]) : rng.pick([5, 6, 7, 8, 9]);
    const isAdd = lv === 'hard' ? false : rng.next() < 0.55;
    let a, b, disp, expr, ans;
    if (isAdd) {
      a = rng.int(1, den - 2); b = rng.int(1, den - a);
      disp = `${a}/${den} + ${b}/${den}`; expr = `${a}/${den}+${b}/${den}`; ans = fracStr(a + b, den);
    } else {
      a = lv === 'hard' ? den : rng.int(2, den); b = rng.int(1, a - 1);
      disp = a === den ? `1 − ${b}/${den}` : `${a}/${den} − ${b}/${den}`;
      expr = a === den ? `1-${b}/${den}` : `${a}/${den}-${b}/${den}`;
      ans = fracStr(a - b, den);
    }
    return {
      q: { type: 'calc', prompt: `${disp} = ?（用最簡分數作答）`, expression: expr, answer: ans, hint: '同分母分數加減，分母不變，分子相加減並約成最簡分數。', explain: `${disp} = ${ans}。` },
    };
  },
});

register({
  code: '3N5-FTOOL', unitCode: '3N5', type: 'tool', tool: 'fraction', focus: ['分數'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const shape = rng.pick(['bar', 'circle']);
    const parts = lv === 'easy' || lv === 'ncs' ? rng.pick([3, 4, 5]) : lv === 'hard' ? rng.pick([8, 10, 12]) : rng.pick([4, 5, 6, 8]);
    const num = rng.int(1, parts - 1);
    const ans = fracStr(num, parts);
    const sh = shape === 'circle' ? '圓形' : '長方形';
    return {
      q: { type: 'tool', tool: 'fraction', shape, parts, answer: ans, prompt: `把${sh}的 ${ans} 塗上顏色。`, hint: `看清圖形共分成 ${parts} 份，塗出對應份數。`, explain: `塗出 ${num} 份即代表 ${ans}。` },
    };
  },
});

register({
  code: '3N5-LTOOL', unitCode: '3N5', type: 'tool', tool: 'line', focus: ['分數'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const parts = lv === 'easy' || lv === 'ncs' ? rng.pick([4, 5]) : lv === 'hard' ? rng.pick([8, 10, 12]) : rng.pick([5, 6, 8]);
    const num = rng.int(1, parts - 1);
    const ans = fracStr(num, parts);
    return {
      q: { type: 'tool', tool: 'line', from: '0', to: '1', parts, answer: ans, ends: true, prompt: `在數線上標出 ${ans}。`, hint: `0 到 1 平分成 ${parts} 小格，從 0 開始向右數格。`, explain: `從 0 數到第 ${num} 格即為 ${ans}。` },
    };
  },
});

register({
  code: '3M1-RUL', unitCode: '3M1', type: 'tool', tool: 'ruler', focus: ['長度和距離'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const start = lv === 'easy' || lv === 'ncs' ? 0 : lv === 'hard' ? rng.int(2, 6) : rng.int(0, 4);
    const len = rng.int(4, Math.min(13, 19 - start)), tick = start + len;
    return { q: { type: 'tool', tool: 'ruler', mode: 'read', step: 1, start, tick, unit: 'cm', answer: String(len), prompt: '圖中的鉛筆長多少厘米？', hint: '終點刻度減去起點刻度即為長度。', explain: `${tick} − ${start} = ${len} 厘米。` } };
  },
});

register({
  code: '3M3-JUG', unitCode: '3M3', type: 'tool', tool: 'jug', focus: ['容量'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const step = lv === 'easy' || lv === 'ncs' ? 50 : lv === 'hard' ? rng.pick([10, 25]) : rng.pick([25, 50]);
    const tick = rng.int(lv === 'easy' || lv === 'ncs' ? 2 : 5, lv === 'easy' || lv === 'ncs' ? 10 : 19);
    const ans = step * tick;
    return { q: { type: 'tool', tool: 'jug', mode: 'read', step, tick, start: 0, unit: 'mL', answer: String(ans), prompt: '量杯裏有多少毫升水？', hint: '先算出每小格代表多少毫升，再從下方數到水面。', explain: `${tick} × ${step} = ${ans} 毫升。` } };
  },
});

register({
  code: '3M5-SCL', unitCode: '3M5', type: 'tool', tool: 'scale', focus: ['重量'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const step = lv === 'easy' || lv === 'ncs' ? rng.pick([50, 100]) : lv === 'hard' ? rng.pick([10, 25]) : rng.pick([25, 50, 100]);
    const tick = rng.int(lv === 'easy' || lv === 'ncs' ? 2 : 5, lv === 'easy' || lv === 'ncs' ? 10 : 19);
    const ans = step * tick;
    return { q: { type: 'tool', tool: 'scale', mode: 'read', step, tick, start: 0, unit: 'g', answer: String(ans), prompt: '磅上的物件重多少克？', hint: '先算出每小格代表多少克，再數到指針位置。', explain: `${tick} × ${step} = ${ans} 克。` } };
  },
});

register({
  code: '3M4-CLK', unitCode: '3M4', type: 'tool', tool: 'clock', focus: ['時間'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const hour = rng.int(1, 11);
    const min = lv === 'easy' || lv === 'ncs' ? rng.int(1, 11) * 5 : rng.int(1, 58);
    const time = hour * 60 + min;
    const mode = lv === 'hard' ? 'set' : rng.next() < 0.6 ? 'read' : 'set';
    const label = `${hour} 時 ${String(min).padStart(2, '0')} 分`;
    return { q: { type: 'tool', tool: 'clock', mode, time, prompt: mode === 'set' ? `把時鐘撥到 ${label}。` : rng.pick(CLOCK_CONTEXTS), hint: '時針看剛走過的數字；分針每大格 5 分鐘，每小格 1 分鐘。', explain: `時間是 ${label}。` } };
  },
});

register({
  code: '3M1-CONV', unitCode: '3M1', type: 'calc', focus: ['單位換算', '長度和距離', '容量', '重量'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const kind = rng.pick(['km', 'cm', 'L', 'kg']);
    const small1000 = lv === 'easy' || lv === 'ncs' ? rng.int(1, 9) * 100 : lv === 'hard' ? rng.int(15, 95) : rng.int(50, 950);
    if (kind === 'km') { const a = rng.int(1, 6); return { q: { type: 'calc', prompt: `${a} 公里 ${small1000} 米等於多少米？`, expression: `${a}×1000+${small1000}`, answer: String(a * 1000 + small1000), unit: '米', hint: '1 公里 ＝ 1000 米。', explain: `${a * 1000 + small1000} 米。` } }; }
    if (kind === 'cm') { const a = rng.int(2, lv === 'hard' ? 25 : 15), b = rng.int(1, 9); return { q: { type: 'calc', prompt: `${a} 厘米 ${b} 毫米等於多少毫米？`, expression: `${a}×10+${b}`, answer: String(a * 10 + b), unit: '毫米', hint: '1 厘米 ＝ 10 毫米。', explain: `${a * 10 + b} 毫米。` } }; }
    if (kind === 'L') { const a = rng.int(1, 5); return { q: { type: 'calc', prompt: `${a} 公升 ${small1000} 毫升等於多少毫升？`, expression: `${a}×1000+${small1000}`, answer: String(a * 1000 + small1000), unit: '毫升', hint: '1 公升 ＝ 1000 毫升。', explain: `${a * 1000 + small1000} 毫升。` } }; }
    const a = rng.int(1, 6);
    return { q: { type: 'calc', prompt: `${a} 公斤 ${small1000} 克等於多少克？`, expression: `${a}×1000+${small1000}`, answer: String(a * 1000 + small1000), unit: '克', hint: '1 公斤 ＝ 1000 克。', explain: `${a * 1000 + small1000} 克。` } };
  },
});

register({
  code: '3S1-POLY', unitCode: '3S1', type: 'tool', tool: 'polygon', focus: ['平面圖形'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const sides = lv === 'easy' || lv === 'ncs' ? rng.int(3, 5) : lv === 'hard' ? rng.int(6, 9) : rng.int(4, 8);
    return { q: { type: 'tool', tool: 'polygon', mode: 'read', sides, answer: String(sides), prompt: rng.pick(POLY_CONTEXTS), hint: '由標記點順着外框數一圈。', explain: `共有 ${sides} 條邊。` } };
  },
});

register({
  code: '3D1-BAR', unitCode: '3D1', type: 'tool', tool: 'chart', toolKeys: ['chart:bar', 'chart:bar:draw'], chartKinds: ['bar'], focus: ['棒形圖'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const step = lv === 'easy' || lv === 'ncs' ? rng.pick([1, 2]) : lv === 'hard' ? 5 : rng.pick([2, 5]);
    const themes = [
      ['三年級借書數量（本）', '本', ['故事', '漫畫', '科普']],
      ['小賣部午息銷量（份）', '份', ['燒賣', '麵包', '果汁']],
      ['三年級環保回收（個）', '個', ['膠樽', '鋁罐', '紙盒']],
    ];
    const [title, unit, names] = rng.pick(themes);
    const vals = names.map(() => rng.int(2, 12) * step);
    if (vals[0] === vals[1]) vals[1] = vals[0] + step * 2;
    const bars = names.map((name, i) => ({ name, value: vals[i] }));
    const mode = opts?.wantDraw ? 'draw' : lv === 'hard' && rng.next() < 0.4 ? 'draw' : rng.next() < 0.25 ? 'draw' : 'read';
    if (mode === 'draw') {
      return { q: { type: 'tool', tool: 'chart', mode: 'draw', chartKind: 'bar', step, title, unit, bars, prompt: `根據「${title.replace(/（.*）/, '')}」的數據，完成棒形圖。`, hint: `留意每格代表 ${step} ${unit}，把每條棒拉至對應高度。`, explain: bars.map(b => `${b.name}${b.value}`).join('、') + '。' } };
    }
    if (lv === 'easy' || lv === 'ncs') {
      return { q: { type: 'tool', tool: 'chart', mode: 'read', chartKind: 'bar', step, title, unit, bars, prompt: `「${bars[1].name}」有多少${unit}？`, answer: String(vals[1]), hint: `看清每格代表 ${step} ${unit}，讀出「${bars[1].name}」的高度。`, explain: `答案是 ${vals[1]} ${unit}。` } };
    }
    const isDiff = lv === 'hard' ? true : rng.next() < 0.5;
    const ans = isDiff ? Math.abs(vals[0] - vals[1]) : vals[0] + vals[2];
    const prompt = isDiff ? `「${bars[0].name}」和「${bars[1].name}」相差多少${unit}？` : `「${bars[0].name}」和「${bars[2].name}」合共有多少${unit}？`;
    return { q: { type: 'tool', tool: 'chart', mode: 'read', chartKind: 'bar', step, title, unit, bars, prompt, answer: String(ans), hint: `先看縱軸每格代表 ${step} ${unit}，讀準兩條棒再計算。`, explain: `答案是 ${ans} ${unit}。` } };
  },
});

// ----------------------------------------------------------------------------
// P4 TEMPLATES (4N1-4N8, 4M1-4M2, 4S1, 4D1)
// ----------------------------------------------------------------------------
register({
  code: '4N1-MUL2', unitCode: '4N1', type: 'calc', focus: ['乘法', '應用題'], levels: ['easy', 'normal', 'hard', 'ncs'], supportsStoryMode: true,
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const a = lv === 'easy' || lv === 'ncs' ? rng.int(12, 35) : lv === 'hard' ? rng.int(125, 348) : rng.int(24, 98);
    const b = lv === 'easy' || lv === 'ncs' ? rng.pick([10, 12, 15, 20]) : lv === 'hard' ? rng.int(24, 59) : rng.int(13, 39);
    if (!wantStory(rng, opts, 0.55)) {
      return { q: { type: 'calc', prompt: `計算：${a} × ${b} = ?`, expression: `${a}×${b}`, answer: String(a * b), hint: '兩位數乘法先用十位乘（個位補 0），再用個位乘，最後相加。', explain: `${a} × ${b} = ${a * b}。` } };
    }
    const [item, u] = rng.pick(ITEMS_BUY);
    const prompt = lv === 'ncs'
      ? `每${u}${item}售 ${a} 元。買 ${b} ${u}要付多少元？`
      : rng.pick([
          `每${u}${item}售 ${a} 元，學校訂購 ${b} ${u}共要付多少元？`,
          `科學館入場券每張 ${a} 元，四年級 ${b} 位師生一同參觀，購票共需多少元？`,
          `每套運動服售 ${a} 元，籃球隊訂製了 ${b} 套，合共要付多少元？`,
        ]);
    return { q: { type: 'calc', prompt, expression: `${a}×${b}`, answer: String(a * b), unit: '元', hint: '單價 × 數量 ＝ 總價。', explain: `${a} × ${b} = ${a * b}（元）。` } };
  },
});

register({
  code: '4N2-DIV2', unitCode: '4N2', type: 'calc', focus: ['除法', '應用題'], levels: ['easy', 'normal', 'hard', 'ncs'], supportsStoryMode: true,
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const d = lv === 'easy' || lv === 'ncs' ? rng.pick([10, 12, 15, 20]) : lv === 'hard' ? rng.int(22, 46) : rng.int(13, 28);
    const q = lv === 'easy' || lv === 'ncs' ? rng.int(4, 12) : lv === 'hard' ? rng.int(16, 42) : rng.int(9, 26);
    const n = d * q;
    if (!wantStory(rng, opts, 0.55)) {
      return { q: { type: 'calc', prompt: `計算：${n} ÷ ${d} = ?`, expression: `${n}÷${d}`, answer: String(q), hint: '把兩位除數估算成整十數試商，再逐位做長除法。', explain: `${n} ÷ ${d} = ${q}。` } };
    }
    const s = storyDiv(rng, n, d, lv, STATIONERY);
    return { q: { type: 'calc', prompt: s.prompt, expression: `${n}÷${d}`, answer: String(q), unit: s.unit, hint: '總數除以組數求每組數量。', explain: `${n} ÷ ${d} = ${q}（${s.unit}）。` } };
  },
});

register({
  code: '4N3-FSUM', unitCode: '4N3', type: 'calc', focus: ['倍數和因數'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const pool = lv === 'easy' || lv === 'ncs' ? [12, 16, 18, 20] : lv === 'hard' ? [36, 42, 48, 54, 56, 60] : [20, 24, 28, 30, 32, 40, 45];
    const n = rng.pick(pool);
    const factors = [];
    for (let d = 1; d <= n; d++) if (n % d === 0) factors.push(d);
    const sum = factors.reduce((s, x) => s + x, 0);
    return {
      q: { type: 'calc', prompt: `${n} 的所有因數的總和是多少？`, expression: factors.join('+'), answer: String(sum), hint: `用成對乘法找出 ${n} 的全部因數（別忘了 1 和 ${n}），再相加。`, explain: `${n} 的因數為 ${factors.join('、')}，總和是 ${sum}。` },
    };
  },
});

register({
  code: '4N3-INTV', unitCode: '4N3', type: 'calc', focus: ['倍數和因數'], levels: ['normal', 'hard'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const d = lv === 'hard' ? rng.pick([6, 7, 8, 9]) : rng.pick([3, 4, 5, 6]);
    const firstK = lv === 'hard' ? rng.int(4, 8) : rng.int(2, 5);
    const count = rng.int(3, 5);
    const first = d * firstK, last = d * (firstK + count - 1);
    const lo = first - rng.int(0, d - 1), hi = last + rng.int(0, d - 1);
    const isDiff = rng.next() < 0.5;
    if (isDiff) {
      const diff = last - first;
      if (diff === lo || diff === hi || diff === d) return null;
      return { q: { type: 'calc', prompt: `在 ${lo} 至 ${hi} 之間，${d} 的最大倍數與最小倍數相差多少？`, expression: `${last}-${first}`, answer: String(diff), hint: `找出範圍內第一個和最後一個 ${d} 的倍數再相減。`, explain: `最大 ${last}，最小 ${first}，相差 ${diff}。` } };
    }
    const mults = Array.from({ length: count }, (_, i) => first + i * d);
    const sum = mults.reduce((s, x) => s + x, 0);
    return { q: { type: 'calc', prompt: `在 ${lo} 至 ${hi} 之間，${d} 的所有倍數的總和是多少？`, expression: mults.join('+'), answer: String(sum), hint: `先列出 ${lo} 至 ${hi} 之間全部 ${d} 的倍數，再相加。`, explain: `倍數為 ${mults.join('、')}，總和是 ${sum}。` } };
  },
});

register({
  code: '4N5-MIX', unitCode: '4N5', type: 'calc', focus: ['四則混合計算', '除法', '乘法', '應用題'], levels: ['easy', 'normal', 'hard', 'ncs'], supportsStoryMode: true,
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const forceStory = opts?.storyMode === 'story';
    const forceBare = opts?.storyMode === 'bare';
    const form = forceStory ? 'change' : forceBare ? rng.pick(['divAdd', 'divSub', 'parDiv']) : lv === 'easy' || lv === 'ncs' ? rng.pick(['divAdd', 'change']) : lv === 'hard' ? rng.pick(['parDiv', 'change', 'divSub']) : rng.pick(['divAdd', 'divSub', 'parDiv', 'change']);
    if (form === 'divAdd') {
      const d = rng.int(4, lv === 'easy' || lv === 'ncs' ? 6 : 12), q = rng.int(4, 18), a = rng.int(15, 75), n = d * q;
      return { q: { type: 'calc', prompt: `計算：${a} + ${n} ÷ ${d} = ?`, expression: `${a}+${n}÷${d}`, answer: String(a + q), hint: '先乘除，後加減：先算除法。', explain: `${n} ÷ ${d} = ${q}，${a} + ${q} = ${a + q}。` } };
    }
    if (form === 'divSub') {
      const d = rng.int(4, 12), q = rng.int(5, 18), n = d * q, a = q + rng.int(15, 95);
      return { q: { type: 'calc', prompt: `計算：${a} − ${n} ÷ ${d} = ?`, expression: `${a}-${n}÷${d}`, answer: String(a - q), hint: '先算除法，再用被減數減去商。', explain: `${a} − ${q} = ${a - q}。` } };
    }
    if (form === 'parDiv') {
      const d = rng.int(5, 12), sum = d * rng.int(8, 26), a = rng.int(15, sum - 15), b = sum - a;
      return { q: { type: 'calc', prompt: `計算：(${a} + ${b}) ÷ ${d} = ?`, expression: `(${a}+${b})÷${d}`, answer: String(sum / d), hint: '有括號先算括號內，再除以除數。', explain: `${sum} ÷ ${d} = ${sum / d}。` } };
    }
    const count = lv === 'easy' || lv === 'ncs' ? rng.int(2, 3) : lv === 'hard' ? rng.int(4, 7) : rng.int(2, 5);
    const price = lv === 'easy' || lv === 'ncs' ? rng.int(10, 20) : lv === 'hard' ? rng.int(18, 38) : rng.int(12, 28);
    const spent = count * price;
    const pay = spent < 90 ? 100 : spent < 190 ? 200 : 300;
    const kid = rng.pick(KIDS);
    const [item, u] = rng.pick(ITEMS_BUY);
    const prompt = lv === 'ncs'
      ? `${kid}有 ${pay} 元。買了 ${count} ${u}每${u} ${price} 元的${item}。還剩多少元？`
      : rng.pick([
          `${kid}有 ${pay} 元，他買了 ${count} ${u}每${u} ${price} 元的${item}，還餘多少元？`,
          `班會活動經費有 ${pay} 元，買了 ${count} ${u}每${u} ${price} 元的${item}後，還餘多少元？`,
          `媽媽帶了 ${pay} 元去書展，買了 ${count} ${u}每${u} ${price} 元的${item}，還剩多少元？`,
        ]);
    return {
      q: { type: 'calc', prompt, expression: `${pay}-${count}×${price}`, answer: String(pay - spent), unit: '元', hint: '先用乘法算出總價，再用原有金額減去總價。', explain: `${pay} − ${count} × ${price} = ${pay - spent}（元）。` },
    };
  },
});

register({
  code: '4N5-FILL', unitCode: '4N5', type: 'fill', focus: ['四則混合計算', '乘法', '除法', '小數'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const kind = lv === 'hard' ? rng.pick(['mix', 'mul', 'div']) : rng.pick(['mix', 'mul', 'div', 'dec']);
    if (kind === 'mix') {
      const d = rng.int(4, 9), q = rng.int(4, 15), a = rng.int(20, 80);
      const ans = lv === 'hard' ? a - q + 20 : a + q;
      const exprText = lv === 'hard' ? `${a + 20} − ${d * q} ÷ ${d}` : `${a} + ${d * q} ÷ ${d}`;
      return { q: { type: 'fill', prompt: '計算下列算式的結果。', text: `${exprText} = [${ans}]`, bank: true, extras: makeNumericExtras(rng, ans, [3, 6, 10, -3, -6]), hint: '先算除法，再算加減。', explain: `${exprText} = ${ans}。` } };
    }
    if (kind === 'mul') {
      const a = lv === 'hard' ? rng.int(35, 78) : rng.int(14, 38), b = rng.int(12, lv === 'hard' ? 35 : 24), ans = a * b;
      return { q: { type: 'fill', prompt: '計算下列算式的結果。', text: `${a} × ${b} = [${ans}]`, bank: true, extras: makeNumericExtras(rng, ans, [10, 20, -10, 12]), hint: '用兩位數直式乘法分兩層計算後相加。', explain: `${a} × ${b} = ${ans}。` } };
    }
    if (kind === 'div') {
      const d = rng.int(12, 25), q = rng.int(8, 28), ans = q;
      return { q: { type: 'fill', prompt: '計算下列算式的結果。', text: `${d * q} ÷ ${d} = [${ans}]`, bank: true, extras: makeNumericExtras(rng, ans, [1, 2, 4, -1, -2]), hint: '用長除法逐位試商。', explain: `${d * q} ÷ ${d} = ${ans}。` } };
    }
    const a10 = rng.int(25, 145), b100 = rng.int(115, 685);
    const ans = fmtDec(a10 / 10 + b100 / 100);
    return { q: { type: 'fill', prompt: '計算下列算式的結果。', text: `${fmtDec(a10 / 10)} + ${fmtDec(b100 / 100)} = [${ans}]`, bank: true, extras: makeNumericExtras(rng, Number(ans), [0.1, 1, -0.1, 0.5]), hint: '對齊小數點相加，位數不足可補 0。', explain: `結果是 ${ans}。` } };
  },
});

register({
  code: '4N6-FRAC', unitCode: '4N6', type: 'calc', focus: ['分數', '加法', '減法'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const den = lv === 'easy' || lv === 'ncs' ? rng.pick([6, 8]) : lv === 'hard' ? rng.pick([10, 12, 15]) : rng.pick([6, 8, 9, 10, 12]);
    const a = rng.int(3, den - 1), b = rng.int(2, den - 1), c = rng.int(1, a + b - 1);
    const ans = fracStr(a + b - c, den);
    return {
      q: { type: 'calc', prompt: `${a}/${den} + ${b}/${den} − ${c}/${den} = ?（用最簡分數作答）`, expression: `${a}/${den}+${b}/${den}-${c}/${den}`, answer: ans, hint: '同分母加減，分母不變，分子由左至右加減後約成最簡分數。', explain: `化簡後為 ${ans}。` },
    };
  },
});

register({
  code: '4N6-FTOOL', unitCode: '4N6', type: 'tool', tool: 'fraction', focus: ['分數'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const combos = lv === 'easy' || lv === 'ncs'
      ? [['bar', 8, '1/2'], ['bar', 8, '3/4'], ['bar', 10, '3/5'], ['circle', 8, '1/4']]
      : [['bar', 8, '3/4'], ['bar', 10, '3/5'], ['bar', 10, '4/5'], ['bar', 12, '2/3'], ['bar', 12, '5/6'], ['circle', 12, '1/3'], ['circle', 12, '3/4'], ['bar', 12, '1/4']];
    const [shape, parts, answer] = rng.pick(combos);
    const sh = shape === 'circle' ? '圓形' : '長方形';
    return {
      q: { type: 'tool', tool: 'fraction', shape, parts, answer, prompt: `把這個分成 ${parts} 份的${sh}塗上 ${answer} 的顏色。`, hint: `先把 ${answer} 擴分成以 ${parts} 為分母的等值分數，再塗出對應格數。`, explain: `擴分成以 ${parts} 為分母後塗色即可。` },
    };
  },
});

register({
  code: '4N6-LTOOL', unitCode: '4N6', type: 'tool', tool: 'line', focus: ['分數', '小數'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    if (rng.next() < 0.5) {
      const parts = lv === 'easy' || lv === 'ncs' ? rng.pick([4, 6, 8]) : rng.pick([8, 10, 12]);
      const n = rng.int(1, parts - 1);
      const ans = fracStr(n, parts);
      return { q: { type: 'tool', tool: 'line', from: '0', to: '1', parts, answer: ans, ends: true, prompt: `在 0 至 1 的數線上標出 ${ans}。`, hint: `數線上每小格是 1/${parts}，把 ${ans} 擴分成分母 ${parts} 再數格。`, explain: `數到第 ${n} 格即為 ${ans}。` } };
    }
    const base = lv === 'easy' || lv === 'ncs' ? 0 : rng.int(0, 4), tenth = rng.int(1, 9);
    const ans = `${base}.${tenth}`;
    return { q: { type: 'tool', tool: 'line', from: String(base), to: String(base + 1), parts: 10, answer: ans, ends: true, prompt: `在 ${base} 至 ${base + 1} 的數線上標出 ${ans}。`, hint: '每小格代表 0.1，從左端開始向右數格。', explain: `從 ${base} 數 ${tenth} 小格即為 ${ans}。` } };
  },
});

register({
  code: '4N8-DEC', unitCode: '4N8', type: 'calc', focus: ['小數', '加法', '減法', '應用題'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const isAdd = lv === 'easy' || lv === 'ncs' ? true : lv === 'hard' ? false : rng.next() < 0.5;
    if (isAdd) {
      const a = lv === 'easy' || lv === 'ncs' ? rng.int(12, 85) / 10 : rng.int(125, 1650) / 100;
      const b = lv === 'easy' || lv === 'ncs' ? rng.int(11, 55) / 10 : rng.int(15, 95) / 10;
      const sa = fmtDec(a), sb = fmtDec(b), ans = fmtDec(a + b);
      return { q: { type: 'calc', prompt: `計算：${sa} + ${sb} = ?`, expression: `${sa}+${sb}`, answer: ans, hint: '列小數直式務必對齊小數點，空位可補 0。', explain: `${sa} + ${sb} = ${ans}。` } };
    }
    const a = lv === 'hard' ? rng.int(10, 28) + rng.int(1, 4) / 10 : rng.int(65, 220) / 10;
    const b = rng.int(155, Math.floor(a * 100) - 85) / 100;
    const sa = fmtDec(a), sb = fmtDec(b), ans = fmtDec(a - b);
    return { q: { type: 'calc', prompt: `計算：${sa} − ${sb} = ?`, expression: `${sa}-${sb}`, answer: ans, hint: '對齊小數點，百分位不足先補 0 再借位減。', explain: `${sa} − ${sb} = ${ans}。` } };
  },
});

register({
  code: '4M1-PERIM', unitCode: '4M1', type: 'calc', focus: ['周界', '長度和距離'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    if (lv === 'hard' && rng.next() < 0.5) {
      // Reverse: given perimeter & length, find width!
      const w = rng.int(7, 19), l = w + rng.int(4, 15), p = (l + w) * 2;
      const place = rng.pick(['花圃', '操場', '畫框', '羽毛球場']);
      return {
        q: { type: 'calc', prompt: `一個長方形${place}的周界是 ${p} 米，長是 ${l} 米。它的闊是多少米？`, expression: `${p}÷2-${l}`, answer: String(w), unit: '米', hint: '先用周界除以 2 求出「長 ＋ 闊」，再減去長就是闊。', explain: `${p} ÷ 2 − ${l} = ${w}（米）。` },
        hintSpec: conceptPlan('', 'format', [{
          ask: '已知長方形周界和長，第一步要先算甚麼？', accept: 'half',
          tip: '長方形周界 ＝ (長 ＋ 闊) × 2，所以先把周界除以 2 得到「長 ＋ 闊」，再減長！',
          example: '例如周界 36 米、長 11 米：36 ÷ 2 − 11 ＝ 7 米。', why: '周界的一半才等於一條長加一條闊。',
          mistakes: { sub: '直接用周界減去長會多出一條長和一條闊！' },
          choices: [['half', '先用周界 ÷ 2 得「長 ＋ 闊」，再減去長'], ['sub', '直接用周界減去長']],
        }], '先將周界除以 2，再減去長求出闊。', { banner: '已知周界求闊', diagramNote: '闊 ＝ 周界 ÷ 2 − 長' }),
      };
    }
    if (lv === 'easy' || lv === 'ncs' || rng.next() < 0.45) {
      const s = lv === 'easy' || lv === 'ncs' ? rng.int(4, 12) : rng.int(8, 35);
      const obj = rng.pick(['花圃', '手帕', '相框', '地磚', '廣場']);
      return { q: { type: 'calc', prompt: `正方形${obj}的邊長是 ${s} 米，它的周界是多少米？`, expression: `${s}×4`, answer: String(s * 4), unit: '米', hint: '正方形周界 ＝ 邊長 × 4。', explain: `${s} × 4 = ${s * 4}（米）。` } };
    }
    const w = rng.int(5, 24), l = w + rng.int(3, 18);
    const obj = rng.pick(['操場', '花園', '告示板', '泳池']);
    return { q: { type: 'calc', prompt: `長方形${obj}長 ${l} 米、闊 ${w} 米，它的周界是多少米？`, expression: `(${l}+${w})×2`, answer: String((l + w) * 2), unit: '米', hint: '長方形周界 ＝ (長 ＋ 闊) × 2。', explain: `(${l} + ${w}) × 2 = ${(l + w) * 2}（米）。` } };
  },
});

register({
  code: '4M2-AREA', unitCode: '4M2', type: 'calc', focus: ['面積'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    if (lv === 'hard' && rng.next() < 0.45) {
      const w = rng.int(6, 15), l = w + rng.int(3, 12), area = l * w;
      return {
        q: { type: 'calc', prompt: `一塊長方形木板的面積是 ${area} 平方厘米，長是 ${l} 厘米。它的闊是多少厘米？`, expression: `${area}÷${l}`, answer: String(w), unit: '厘米', hint: '因為 長 × 闊 ＝ 面積，所以用「面積 ÷ 長」求闊。', explain: `${area} ÷ ${l} = ${w}（厘米）。` },
        hintSpec: conceptPlan('', 'format', [{
          ask: '已知長方形的面積和長，怎樣求它的闊？', accept: 'div',
          tip: '長 × 闊 ＝ 面積，反推得 闊 ＝ 面積 ÷ 長。',
          example: '例如面積 72 平方厘米、長 9 厘米 → 闊 ＝ 72 ÷ 9 ＝ 8 厘米。', why: '乘法逆運算用除法。',
          mistakes: { sub: '面積不是相加得來，不能用減法！' },
          choices: [['div', '面積 ÷ 長'], ['sub', '面積 − 長']],
        }], '用面積除以長算出闊。', { banner: '已知面積求闊', diagramNote: '闊 ＝ 面積 ÷ 長' }),
      };
    }
    if (lv === 'easy' || lv === 'ncs' || rng.next() < 0.4) {
      const s = lv === 'easy' || lv === 'ncs' ? rng.int(3, 9) : rng.int(6, 18);
      return { q: { type: 'calc', prompt: `正方形地磚的邊長是 ${s} 厘米，它的面積是多少平方厘米？`, expression: `${s}×${s}`, answer: String(s * s), unit: '平方厘米', hint: '正方形面積 ＝ 邊長 × 邊長。', explain: `${s} × ${s} = ${s * s}（平方厘米）。` } };
    }
    const w = rng.int(4, 15), l = w + rng.int(2, 16);
    const obj = rng.pick(['海報', '書桌桌面', '畫紙', '毛巾']);
    return { q: { type: 'calc', prompt: `一張長方形${obj}長 ${l} 厘米、闊 ${w} 厘米，它的面積是多少平方厘米？`, expression: `${l}×${w}`, answer: String(l * w), unit: '平方厘米', hint: '長方形面積 ＝ 長 × 闊。', explain: `${l} × ${w} = ${l * w}（平方厘米）。` } };
  },
});

register({
  code: '4M1-SCL', unitCode: '4M1', type: 'tool', tool: 'scale', toolKeys: ['scale', 'scale:kg'], focus: ['重量', '單位換算'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts = {}) {
    const lv = lvlOf(opts);
    const wantKg = opts.instrument === 'scale:kg' ? true : opts.instrument === 'scale' ? false : lv === 'easy' || lv === 'ncs' ? false : lv === 'hard' ? true : rng.next() < 0.65;
    const step = lv === 'easy' || lv === 'ncs' ? rng.pick([50, 100]) : lv === 'hard' ? rng.pick([25, 50]) : rng.pick([25, 50, 100]);
    const tick = rng.int(4, 19);
    const g = step * tick;
    const ans = wantKg ? fmtDec(g / 1000, 3) : String(g);
    return {
      q: { type: 'tool', tool: 'scale', mode: 'read', step, tick, start: 0, unit: wantKg ? 'kg' : 'g', answer: ans, prompt: wantKg ? '磅上的物件重多少公斤？' : '磅上的物件重多少克？', hint: wantKg ? '先讀出克數，再除以 1000 換算成公斤。' : '先看每小格多少克，再數到指針。', explain: wantKg ? `${g} 克 = ${ans} 公斤。` : `${g} 克。` },
    };
  },
});

register({
  code: '4M1-JUG', unitCode: '4M1', type: 'tool', tool: 'jug', toolKeys: ['jug', 'jug:L'], focus: ['容量', '單位換算'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts = {}) {
    const lv = lvlOf(opts);
    const wantL = opts.instrument === 'jug:L' ? true : opts.instrument === 'jug' ? false : lv === 'easy' || lv === 'ncs' ? false : lv === 'hard' ? true : rng.next() < 0.65;
    const step = lv === 'easy' || lv === 'ncs' ? 50 : rng.pick([25, 50]), tick = rng.int(4, 19);
    const ml = step * tick;
    const ans = wantL ? fmtDec(ml / 1000, 3) : String(ml);
    return {
      q: { type: 'tool', tool: 'jug', mode: 'read', step, tick, start: 0, unit: wantL ? 'L' : 'mL', answer: ans, prompt: wantL ? '量杯裏有多少公升水？' : '量杯裏有多少毫升水？', hint: wantL ? '先讀毫升水位，再除以 1000 換成公升。' : '先算每小格多少毫升，再讀水面。', explain: wantL ? `${ml} 毫升 = ${ans} 公升。` : `${ml} 毫升。` },
    };
  },
});

register({
  code: '4M1-RUL', unitCode: '4M1', type: 'tool', tool: 'ruler', toolKeys: ['ruler', 'ruler:mm', 'ruler:m'], focus: ['長度和距離', '單位換算'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts = {}) {
    const lv = lvlOf(opts);
    const unit = opts.instrument === 'ruler:mm' ? 'mm' : opts.instrument === 'ruler:m' ? 'm' : opts.instrument === 'ruler' ? 'cm' : lv === 'easy' || lv === 'ncs' ? 'cm' : lv === 'hard' ? rng.pick(['m', 'mm']) : rng.pick(['cm', 'mm', 'm']);
    if (unit === 'cm') {
      const start = lv === 'easy' || lv === 'ncs' ? 0 : rng.int(0, 4);
      const lenHalf = rng.int(5, 19 - start);
      const tick = start + lenHalf;
      const cm = fmtDec(lenHalf * 0.5, 1);
      return { q: { type: 'tool', tool: 'ruler', mode: 'read', step: 0.5, start, tick, unit: 'cm', answer: cm, prompt: '圖中的鉛筆長多少厘米？', hint: '留意每小格代表 0.5 厘米，終點減起點。', explain: `鉛筆長 ${cm} 厘米。` } };
    }
    const start = lv === 'hard' ? rng.int(2, 5) : rng.int(0, 4), len = rng.int(5, 19 - start), tick = start + len;
    const ans = unit === 'mm' ? String(len * 10) : fmtDec(len / 100, 2);
    return {
      q: { type: 'tool', tool: 'ruler', mode: 'read', step: 1, start, tick, unit, answer: ans, prompt: unit === 'mm' ? '圖中的鉛筆長多少毫米？' : '圖中的鉛筆長多少米？', hint: unit === 'mm' ? '先量厘米，再乘 10 化成毫米。' : '先量厘米，再除以 100 化成米。', explain: `${len} 厘米 = ${ans} ${unit}。` },
    };
  },
});

register({
  code: '4M1-CLK', unitCode: '4M1', type: 'tool', tool: 'clock', focus: ['時間'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const hour = rng.int(1, 11), min = lv === 'easy' || lv === 'ncs' ? rng.int(1, 11) * 5 : rng.int(1, 58);
    const time = hour * 60 + min;
    const mode = lv === 'hard' ? 'set' : rng.next() < 0.55 ? 'read' : 'set';
    const label = `${hour} 時 ${String(min).padStart(2, '0')} 分`;
    return { q: { type: 'tool', tool: 'clock', mode, time, prompt: mode === 'set' ? `把時鐘撥到 ${label}。` : rng.pick(CLOCK_CONTEXTS), hint: '時針看剛走過的數字；分針每大格 5 分鐘。', explain: `鐘面顯示 ${label}。` } };
  },
});

register({
  code: '4S1-POLY', unitCode: '4S1', type: 'tool', tool: 'polygon', focus: ['平面圖形'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const sides = lv === 'easy' || lv === 'ncs' ? rng.int(4, 6) : lv === 'hard' ? rng.int(7, 10) : rng.int(4, 9);
    return { q: { type: 'tool', tool: 'polygon', mode: 'read', sides, answer: String(sides), prompt: rng.pick(POLY_CONTEXTS), hint: '從標記點順時針逐條邊數。', explain: `共有 ${sides} 條邊。` } };
  },
});

register({
  code: '4D1-BAR', unitCode: '4D1', type: 'tool', tool: 'chart', toolKeys: ['chart:bar', 'chart:icons'], chartKinds: ['bar', 'icons'], focus: ['棒形圖', '象形圖'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts = {}) {
    const lv = lvlOf(opts);
    const wantIcons = opts.chartKind === 'icons';
    const step = wantIcons ? 1 : lv === 'easy' || lv === 'ncs' ? 10 : lv === 'hard' ? rng.pick([50, 100]) : rng.pick([10, 50, 100]);
    const themes = [
      ['學校書展各類銷量（本）', '本', ['故事', '科普', '漫畫']],
      ['四年級環保籌款（元）', '元', ['四甲', '四乙', '四丙']],
      ['圖書館本週借書（本）', '本', ['中文', '英文', '圖畫']],
    ];
    const [title, unit, names] = rng.pick(themes);
    const vals = names.map(() => rng.int(3, 15) * step);
    if (vals[0] === vals[1]) vals[1] = vals[0] + step * 2;
    const bars = names.map((name, i) => ({ name, value: vals[i] }));
    if (lv === 'easy' || lv === 'ncs') {
      return { q: { type: 'tool', tool: 'chart', mode: 'read', chartKind: wantIcons ? 'icons' : 'bar', step, title, unit, bars, prompt: `「${bars[0].name}」有多少${unit}？`, answer: String(vals[0]), hint: wantIcons ? '數清對應圖案數目。' : `每格代表 ${step} ${unit}，讀準棒頂刻度。`, explain: `答案是 ${vals[0]} ${unit}。` } };
    }
    const isDiff = lv === 'hard' ? true : rng.next() < 0.5;
    const ans = isDiff ? Math.abs(vals[0] - vals[1]) : vals[0] + vals[2];
    const prompt = isDiff ? `「${bars[0].name}」和「${bars[1].name}」相差多少${unit}？` : `「${bars[0].name}」和「${bars[2].name}」合共有多少${unit}？`;
    return {
      q: { type: 'tool', tool: 'chart', mode: 'read', chartKind: wantIcons ? 'icons' : 'bar', step, title, unit, bars, prompt, answer: String(ans), hint: wantIcons ? '每個圖案代表 1，數清兩行再計算。' : `注意每格代表 ${step} ${unit}，讀準兩條棒再計算。`, explain: `答案是 ${ans} ${unit}。` },
    };
  },
});

// ----------------------------------------------------------------------------
// P5 TEMPLATES (5N2-5N5, 5A2, 5M1-5M2, 5S1, 5D1)
// ----------------------------------------------------------------------------
register({
  code: '5N2-HFRAC', unitCode: '5N2', type: 'calc', focus: ['分數', '加法', '減法'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const pairs = lv === 'easy' || lv === 'ncs' ? [[2, 4], [2, 6], [3, 6], [4, 8], [3, 9]]
      : lv === 'hard' ? [[4, 9], [5, 6], [6, 8], [8, 12], [4, 5], [3, 8]]
      : [[2, 3], [2, 5], [3, 4], [3, 5], [4, 6], [6, 9]];
    const [d1, d2] = rng.pick(pairs);
    const n1 = rng.int(1, d1 - 1), n2 = rng.int(1, d2 - 1);
    const v1 = n1 * d2, v2 = n2 * d1;
    const isAdd = v1 === v2 || (lv === 'easy' || lv === 'ncs' ? true : lv === 'hard' ? rng.next() < 0.45 : rng.next() < 0.55);
    const aStr = `${n1}/${d1}`, bStr = `${n2}/${d2}`;
    if (isAdd) {
      const ans = fracStr(v1 + v2, d1 * d2);
      return { q: { type: 'calc', prompt: `${aStr} + ${bStr} = ?（用最簡分數作答）`, expression: `${aStr}+${bStr}`, answer: ans, hint: `先找 ${d1} 和 ${d2} 的最小公倍數（${lcm(d1, d2)}）通分，再把分子相加並約簡。`, explain: `通分相加約簡得 ${ans}。` } };
    }
    const big = v1 > v2 ? [n1, d1, v1] : [n2, d2, v2];
    const small = v1 > v2 ? [n2, d2, v2] : [n1, d1, v1];
    const disp = `${big[0]}/${big[1]} − ${small[0]}/${small[1]}`;
    const ans = fracStr(big[2] - small[2], d1 * d2);
    return { q: { type: 'calc', prompt: `${disp} = ?（用最簡分數作答）`, expression: `${big[0]}/${big[1]}-${small[0]}/${small[1]}`, answer: ans, hint: `先通分成同分母（${lcm(d1, d2)}），分子相減再約成最簡分數。`, explain: `${disp} = ${ans}。` } };
  },
});

register({
  code: '5N3-FMUL', unitCode: '5N3', type: 'calc', focus: ['分數', '乘法', '應用題'], levels: ['easy', 'normal', 'hard', 'ncs'], supportsStoryMode: true,
  generate(rng, opts) {
    const lv = lvlOf(opts);
    if (!wantStory(rng, opts, 0.5)) {
      const dPool = lv === 'easy' || lv === 'ncs' ? [2, 3, 4, 5] : [3, 4, 5, 6, 8, 9, 10];
      const d1 = rng.pick(dPool), n1 = rng.int(1, d1 - 1);
      const d2 = rng.pick(dPool), n2 = rng.int(1, d2 - 1);
      const a = fracStr(n1, d1), b = fracStr(n2, d2);
      if (!a.includes('/') || !b.includes('/')) return null;
      const ans = fracStr(n1 * n2, d1 * d2);
      return { q: { type: 'calc', prompt: `${a} × ${b} = ?（用最簡分數作答）`, expression: `(${a})×(${b})`, answer: ans, hint: '分數乘法先交叉約分，再分子乘分子、分母乘分母。', explain: `${a} × ${b} = ${ans}。` } };
    }
    const den = lv === 'easy' || lv === 'ncs' ? rng.pick([3, 4, 5]) : rng.pick([4, 5, 6, 8]);
    const num = lv === 'easy' || lv === 'ncs' ? 1 : rng.int(1, den - 1);
    const mult = rng.int(3, lv === 'hard' ? 12 : 8);
    const total = den * mult, ans = num * mult;
    const shells = lv === 'ncs'
      ? [[`全班有 ${total} 人。其中 ${num}/${den} 是男生。男生有多少人？`, '人']]
      : [
          [`全班有 ${total} 名學生，其中 ${num}/${den} 是男生，男生有多少名？`, '名'],
          [`圖書角有 ${total} 本課外書，其中 ${num}/${den} 是科普書，科普書有多少本？`, '本'],
          [`果園採收了 ${total} 個橙，把其中 ${num}/${den} 送給護老院，送出了多少個橙？`, '個'],
          [`合唱團共有 ${total} 名成員，其中 ${num}/${den} 是高年級學生，高年級學生有多少名？`, '名'],
        ];
    const [prompt, unit] = rng.pick(shells);
    return {
      q: { type: 'calc', prompt, expression: `${total}×(${num}/${den})`, answer: String(ans), unit, hint: `先把 ${total} 平分成 ${den} 份求 1 份，再乘以 ${num}。`, explain: `${total} × ${num}/${den} = ${ans}（${unit}）。` },
    };
  },
});

register({
  code: '5N4-DMUL', unitCode: '5N4', type: 'calc', focus: ['小數', '乘法'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const a = lv === 'easy' || lv === 'ncs' ? rng.int(12, 48) / 10 : lv === 'hard' ? rng.int(125, 685) / 100 : rng.int(14, 85) / 10;
    const b = lv === 'easy' || lv === 'ncs' ? rng.int(2, 6) : lv === 'hard' ? rng.int(14, 48) / 10 : rng.next() < 0.5 ? rng.int(3, 9) : rng.int(12, 45) / 10;
    const sa = fmtDec(a, 2), sb = fmtDec(b, 1), ans = fmtDec(a * b, 3);
    return {
      q: { type: 'calc', prompt: `計算：${sa} × ${sb} = ?`, expression: `${sa}×${sb}`, answer: ans, hint: '先當作整數相乘，再數兩個乘數的小數位數總和點上小數點。', explain: `${sa} × ${sb} = ${ans}。` },
    };
  },
});

register({
  code: '5N5-FDIV', unitCode: '5N5', type: 'calc', focus: ['分數', '除法'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const dPool = lv === 'easy' || lv === 'ncs' ? [2, 3, 4] : lv === 'hard' ? [4, 5, 6, 8, 9] : [3, 4, 5, 6, 8];
    const d1 = rng.pick(dPool), n1 = rng.int(1, d1 - 1);
    const d2 = rng.pick(dPool), n2 = rng.int(1, d2 - 1);
    const a = fracStr(n1, d1), b = fracStr(n2, d2);
    if (!a.includes('/') || !b.includes('/')) return null;
    const ans = fracStr(n1 * d2, d1 * n2);
    return {
      q: { type: 'calc', prompt: `${a} ÷ ${b} = ?（用最簡分數作答）`, expression: `(${a})÷(${b})`, answer: ans, hint: '除以分數等於乘以它的倒數，先交叉約分再相乘。', explain: `${a} ÷ ${b} = ${ans}。` },
    };
  },
});

register({
  code: '5N2-FTOOL', unitCode: '5N2', type: 'tool', tool: 'fraction', focus: ['分數'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const combos = lv === 'easy' || lv === 'ncs'
      ? [['bar', 8, '5/8'], ['circle', 8, '3/4'], ['bar', 10, '3/5']]
      : [['bar', 12, '5/6'], ['bar', 12, '7/12'], ['circle', 12, '3/4'], ['circle', 10, '3/5'], ['bar', 10, '7/10'], ['circle', 8, '5/8']];
    const [shape, parts, answer] = rng.pick(combos);
    const sh = shape === 'circle' ? '圓形' : '長方形';
    return { q: { type: 'tool', tool: 'fraction', shape, parts, answer, prompt: `把這個分成 ${parts} 份的${sh}塗上 ${answer} 的顏色。`, hint: `將 ${answer} 擴分成以 ${parts} 為分母後塗色。`, explain: `塗出對應份數即為 ${answer}。` } };
  },
});

register({
  code: '5N2-LTOOL', unitCode: '5N2', type: 'tool', tool: 'line', focus: ['分數', '小數'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const parts = lv === 'easy' || lv === 'ncs' ? 8 : lv === 'hard' ? 12 : rng.pick([8, 10, 12]);
    const i = rng.int(1, parts - 1);
    const ans = fracStr(2 * i, parts);
    return { q: { type: 'tool', tool: 'line', from: '0', to: '2', parts, answer: ans, ends: true, prompt: `在 0 至 2 的數線上標出 ${ans}。`, hint: `先算出 0 到 2 平分成 ${parts} 格時每小格代表多少，再從 0 向右數格。`, explain: `數到第 ${i} 格即為 ${ans}。` } };
  },
});

register({
  code: '5A2-EQ1', unitCode: '5A2', type: 'calc', focus: ['簡易方程'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const sym = rng.pick(['x', 'y', 'm', 'k', 'a']);
    const form = lv === 'easy' || lv === 'ncs' ? rng.pick(['add', 'sub', 'mul']) : lv === 'hard' ? rng.pick(['twoAdd', 'twoSub']) : rng.pick(['add', 'mul', 'twoAdd', 'twoSub']);
    if (form === 'add') {
      const x = rng.int(6, 35), b = rng.int(5, 28), c = x + b;
      return { q: { type: 'calc', prompt: `解方程：${sym} + ${b} = ${c}，求 ${sym}。`, expression: `${c}-${b}`, answer: String(x), hint: `等式兩邊同時減去 ${b}。`, explain: `${sym} = ${c} − ${b} = ${x}。` } };
    }
    if (form === 'sub') {
      const x = rng.int(14, 55), b = rng.int(5, x - 4), c = x - b;
      return { q: { type: 'calc', prompt: `解方程：${sym} − ${b} = ${c}，求 ${sym}。`, expression: `${c}+${b}`, answer: String(x), hint: `等式兩邊同時加上 ${b}。`, explain: `${sym} = ${c} + ${b} = ${x}。` } };
    }
    if (form === 'mul') {
      const a = rng.int(2, 8), x = rng.int(3, 14), c = a * x;
      return { q: { type: 'calc', prompt: `解方程：${a}${sym} = ${c}，求 ${sym}。`, expression: `${c}÷${a}`, answer: String(x), hint: `等式兩邊同時除以 ${a}。`, explain: `${sym} = ${c} ÷ ${a} = ${x}。` } };
    }
    if (form === 'twoAdd') {
      const a = rng.int(lv === 'hard' ? 4 : 2, 9), x = rng.int(4, 15), b = rng.int(6, 28), c = a * x + b;
      return { q: { type: 'calc', prompt: `解方程：${a}${sym} + ${b} = ${c}，求 ${sym}。`, expression: `(${c}-${b})÷${a}`, answer: String(x), hint: `先兩邊減去 ${b}，再兩邊同除以 ${a}。`, explain: `${a}${sym} = ${c - b}，${sym} = ${x}。` } };
    }
    const a = rng.int(lv === 'hard' ? 4 : 2, 9), x = rng.int(5, 16), b = rng.int(5, a * x - 4), c = a * x - b;
    return { q: { type: 'calc', prompt: `解方程：${a}${sym} − ${b} = ${c}，求 ${sym}。`, expression: `(${c}+${b})÷${a}`, answer: String(x), hint: `先兩邊加上 ${b}，再兩邊同除以 ${a}。`, explain: `${a}${sym} = ${c + b}，${sym} = ${x}。` } };
  },
});

register({
  code: '5A2-FILL', unitCode: '5A2', type: 'fill', focus: ['簡易方程'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const sym = rng.pick(['x', 'y', 'n']);
    if (lv === 'easy' || lv === 'ncs') {
      const a = rng.int(2, 6), x = rng.int(3, 10), c = a * x;
      return { q: { type: 'fill', prompt: '解方程，填上未知數的值。', text: `已知 ${a}${sym} = ${c}，則 ${sym} = [${x}]。`, bank: true, extras: makeNumericExtras(rng, x, [1, 2, -1, -2]), hint: `等式兩邊同除以 ${a}。`, explain: `${sym} = ${c} ÷ ${a} = ${x}。` } };
    }
    const a = rng.int(2, lv === 'hard' ? 8 : 6), x = rng.int(3, 14), b = rng.int(3, 22);
    const isSub = lv === 'hard' && a * x > b + 4;
    const c = isSub ? a * x - b : a * x + b;
    const eq = isSub ? `${a}${sym} − ${b} = ${c}` : `${a}${sym} + ${b} = ${c}`;
    return {
      q: { type: 'fill', prompt: '解簡易方程，填上未知數的值。', text: `已知 ${eq}，則 ${sym} = [${x}]。`, bank: true, extras: makeNumericExtras(rng, x, [1, 2, 3, -1, -2]), hint: `兩邊先${isSub ? '加' : '減'} ${b}，再除以 ${a}。`, explain: `${sym} = ${x}。` },
    };
  },
});

register({
  code: '5M1-AREA', unitCode: '5M1', type: 'calc', focus: ['面積'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const shape = lv === 'easy' || lv === 'ncs' ? 'para' : lv === 'hard' ? 'trap' : rng.pick(['para', 'tri', 'trap']);
    if (shape === 'para') {
      const b = rng.int(5, lv === 'easy' || lv === 'ncs' ? 12 : 22), h = rng.int(4, 15);
      return { q: { type: 'calc', prompt: `一個平行四邊形的底是 ${b} 厘米，對應的高是 ${h} 厘米，它的面積是多少平方厘米？`, expression: `${b}×${h}`, answer: String(b * h), unit: '平方厘米', hint: '平行四邊形面積 ＝ 底 × 高。', explain: `${b} × ${h} = ${b * h}（平方厘米）。` } };
    }
    if (shape === 'tri') {
      const b = rng.int(4, 14) * 2, h = rng.int(5, 17);
      return { q: { type: 'calc', prompt: `一個三角形的底是 ${b} 厘米，高是 ${h} 厘米，它的面積是多少平方厘米？`, expression: `${b}×${h}÷2`, answer: String((b * h) / 2), unit: '平方厘米', hint: '三角形面積 ＝ 底 × 高 ÷ 2（切勿忘記除以 2）。', explain: `${b} × ${h} ÷ 2 = ${(b * h) / 2}（平方厘米）。` } };
    }
    const top = rng.int(5, 14), bot = top + rng.int(3, 12), h = rng.int(3, 9) * 2;
    const ans = ((top + bot) * h) / 2;
    return {
      q: { type: 'calc', prompt: `一個梯形的上底是 ${top} 厘米、下底是 ${bot} 厘米、高是 ${h} 厘米，面積是多少平方厘米？`, expression: `(${top}+${bot})×${h}÷2`, answer: String(ans), unit: '平方厘米', hint: '梯形面積 ＝ (上底 ＋ 下底) × 高 ÷ 2。', explain: `(${top} + ${bot}) × ${h} ÷ 2 = ${ans}（平方厘米）。` },
      hintSpec: conceptPlan('', 'format', [{
        ask: '計算梯形面積時，把上底和下底相加再乘高之後，最後還要做甚麼？', accept: 'div2',
        tip: '兩個相同梯形可拼成一個平行四邊形，所以一個梯形的面積是 (上底 ＋ 下底) × 高 ÷ 2。',
        example: '例如上底 4、下底 6、高 5：面積 ＝ (4 + 6) × 5 ÷ 2 ＝ 25。', why: '最後必須除以 2。',
        mistakes: { no: '忘記除以 2 會算出兩個梯形的面積！' },
        choices: [['div2', '再除以 2'], ['no', '不用除以 2']],
      }], '套用 (上底 ＋ 下底) × 高 ÷ 2 計算面積。', { banner: '梯形面積公式', diagramNote: '面積 ＝ (上底 ＋ 下底) × 高 ÷ 2' }),
    };
  },
});

register({
  code: '5M2-VOL', unitCode: '5M2', type: 'calc', focus: ['體積'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const l = lv === 'easy' || lv === 'ncs' ? rng.int(3, 8) : lv === 'hard' ? rng.int(10, 18) : rng.int(5, 14);
    const w = lv === 'easy' || lv === 'ncs' ? rng.int(2, 5) : rng.int(4, 11);
    const h = lv === 'easy' || lv === 'ncs' ? rng.int(2, 4) : rng.int(3, 9);
    const ans = l * w * h;
    return {
      q: { type: 'calc', prompt: `一個長方體木盒長 ${l} 厘米、闊 ${w} 厘米、高 ${h} 厘米，它的體積是多少立方厘米？`, expression: `${l}×${w}×${h}`, answer: String(ans), unit: '立方厘米', hint: '長方體體積 ＝ 長 × 闊 × 高。', explain: `${l} × ${w} × ${h} = ${ans}（立方厘米）。` },
      hintSpec: conceptPlan('', 'format', [{
        ask: '計算長方體的體積，要把哪三個量相乘？', accept: 'lwh',
        tip: '長方體體積 ＝ 長 × 闊 × 高，單位是立方厘米（cm³）。',
        example: '例如長 5 cm、闊 4 cm、高 3 cm，體積 ＝ 5 × 4 × 3 ＝ 60 cm³。', why: '先算底面積（長 × 闊），再乘層數（高）。',
        mistakes: { add: '求體積要用連乘，不是把長、闊、高相加！' },
        choices: [['lwh', '長 × 闊 × 高'], ['add', '長 ＋ 闊 ＋ 高']],
      }], '把長、闊、高連乘求出體積。', { banner: '長方體體積', diagramNote: '體積 ＝ 長 × 闊 × 高' }),
    };
  },
});

register({
  code: '5M2-SCL', unitCode: '5M2', type: 'tool', tool: 'scale', toolKeys: ['scale', 'scale:kg'], focus: ['重量', '單位換算'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts = {}) {
    const lv = lvlOf(opts);
    const wantKg = opts.instrument === 'scale:kg' ? true : opts.instrument === 'scale' ? false : lv === 'easy' || lv === 'ncs' ? false : rng.next() < 0.7;
    const step = rng.pick([25, 50, 100]), tick = rng.int(4, 19), g = step * tick;
    const ans = wantKg ? fmtDec(g / 1000, 3) : String(g);
    return { q: { type: 'tool', tool: 'scale', mode: 'read', step, tick, start: 0, unit: wantKg ? 'kg' : 'g', answer: ans, prompt: wantKg ? '磅上的物件重多少公斤？' : '磅上的物件重多少克？', hint: wantKg ? '讀出克數再除以 1000。' : '看清每小格克數再讀指針。', explain: `${ans} ${wantKg ? '公斤' : '克'}。` } };
  },
});

register({
  code: '5M2-JUG', unitCode: '5M2', type: 'tool', tool: 'jug', toolKeys: ['jug', 'jug:L'], focus: ['容量', '單位換算'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts = {}) {
    const lv = lvlOf(opts);
    const wantL = opts.instrument === 'jug:L' ? true : opts.instrument === 'jug' ? false : lv === 'easy' || lv === 'ncs' ? false : rng.next() < 0.7;
    const step = rng.pick([25, 50]), tick = rng.int(4, 19), ml = step * tick;
    const ans = wantL ? fmtDec(ml / 1000, 3) : String(ml);
    return { q: { type: 'tool', tool: 'jug', mode: 'read', step, tick, start: 0, unit: wantL ? 'L' : 'mL', answer: ans, prompt: wantL ? '量杯裏有多少公升水？' : '量杯裏有多少毫升水？', hint: wantL ? '讀出毫升數再除以 1000。' : '算清每小格毫升數再讀水面。', explain: `${ans} ${wantL ? '公升' : '毫升'}。` } };
  },
});

register({
  code: '5M1-RUL', unitCode: '5M1', type: 'tool', tool: 'ruler', toolKeys: ['ruler', 'ruler:mm', 'ruler:m'], focus: ['長度和距離', '單位換算'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts = {}) {
    const lv = lvlOf(opts);
    const unit = opts.instrument === 'ruler:mm' ? 'mm' : opts.instrument === 'ruler:m' ? 'm' : opts.instrument === 'ruler' ? 'cm' : lv === 'hard' ? rng.pick(['m', 'mm']) : 'cm';
    if (unit === 'cm') {
      const start = rng.int(0, 4), lenHalf = rng.int(5, 19 - start), tick = start + lenHalf;
      const cm = fmtDec(lenHalf * 0.5, 1);
      return { q: { type: 'tool', tool: 'ruler', mode: 'read', step: 0.5, start, tick, unit: 'cm', answer: cm, prompt: '圖中的鉛筆長多少厘米？', hint: '每小格 0.5 厘米，終點減起點。', explain: `${cm} 厘米。` } };
    }
    const start = rng.int(0, 4), len = rng.int(5, 19 - start), tick = start + len;
    const ans = unit === 'mm' ? String(len * 10) : fmtDec(len / 100, 2);
    return { q: { type: 'tool', tool: 'ruler', mode: 'read', step: 1, start, tick, unit, answer: ans, prompt: unit === 'mm' ? '圖中的鉛筆長多少毫米？' : '圖中的鉛筆長多少米？', hint: '先量厘米再換算指定單位。', explain: `${len} 厘米 = ${ans} ${unit}。` } };
  },
});

register({
  code: '5M2-CLK', unitCode: '5M2', type: 'tool', tool: 'clock', focus: ['時間'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const hour = rng.int(1, 11), min = lv === 'easy' || lv === 'ncs' ? rng.int(1, 11) * 5 : rng.int(1, 58), time = hour * 60 + min;
    const mode = lv === 'hard' ? 'set' : rng.next() < 0.55 ? 'read' : 'set';
    const label = `${hour} 時 ${String(min).padStart(2, '0')} 分`;
    return { q: { type: 'tool', tool: 'clock', mode, time, prompt: mode === 'set' ? `把時鐘撥到 ${label}。` : rng.pick(CLOCK_CONTEXTS), hint: '先讀時針小時，再按分針每大格 5 分鐘加小格。', explain: `${label}。` } };
  },
});

register({
  code: '5S1-POLY', unitCode: '5S1', type: 'tool', tool: 'polygon', focus: ['平面圖形'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const sides = lv === 'easy' || lv === 'ncs' ? rng.int(4, 6) : rng.int(5, 10);
    return { q: { type: 'tool', tool: 'polygon', mode: 'read', sides, answer: String(sides), prompt: rng.pick(POLY_CONTEXTS), hint: '從標記點順時針數一圈。', explain: `共有 ${sides} 條邊。` } };
  },
});

register({
  code: '5D1-GRP', unitCode: '5D1', type: 'tool', tool: 'chart', toolKeys: ['chart:grouped'], chartKinds: ['grouped'], focus: ['複合棒形圖'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const themes = [
      ['兩間連鎖書店月銷量（本）', '本', ['港島', '九龍'], ['小說', '科普']],
      ['兩個泳池今月入場數（人）', '人', ['東區', '南區'], ['成人', '小童']],
      ['兩區圖書館本月借書（本）', '本', ['沙田', '屯門'], ['中文', '英文']],
    ];
    const [title, unit, groups, series] = rng.pick(themes);
    const v = [rng.int(3, 14) * 1000, rng.int(3, 14) * 1000, rng.int(3, 14) * 1000, rng.int(3, 14) * 1000];
    if (v[0] === v[2]) v[2] += 2000;
    const bars = [
      { name: `${groups[0]}·${series[0]}`, value: v[0] },
      { name: `${groups[0]}·${series[1]}`, value: v[1] },
      { name: `${groups[1]}·${series[0]}`, value: v[2] },
      { name: `${groups[1]}·${series[1]}`, value: v[3] },
    ];
    if (lv === 'easy' || lv === 'ncs') {
      return { q: { type: 'tool', tool: 'chart', mode: 'read', chartKind: 'grouped', step: 1000, title, unit, bars, prompt: `「${bars[0].name}」有多少${unit}？`, answer: String(v[0]), hint: '每格代表 1000，看清圖例找出對應直棒讀數。', explain: `答案是 ${v[0]} ${unit}。` } };
    }
    const isDiff = lv === 'hard' ? true : rng.next() < 0.5;
    const ans = isDiff ? Math.abs(v[0] - v[2]) : v[1] + v[3];
    const prompt = isDiff ? `${groups[0]}與${groups[1]}的「${series[0]}」相差多少${unit}？` : `兩個地方的「${series[1]}」合共有多少${unit}？`;
    return { q: { type: 'tool', tool: 'chart', mode: 'read', chartKind: 'grouped', step: 1000, title, unit, bars, prompt, answer: String(ans), hint: '留意每格代表 1000，先對應清楚兩條棒再計算。', explain: `答案是 ${ans} ${unit}。` } };
  },
});

// ----------------------------------------------------------------------------
// P6 TEMPLATES (6N1-6N4, 6A1, 6M1-6M5, 6S1, 6D1-6D4)
// Strictly NO discounts (折扣/打折) or interest (利息) in 6N4!
// ----------------------------------------------------------------------------
register({
  code: '6N1-DDIV', unitCode: '6N1', type: 'calc', focus: ['小數', '四則混合計算'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const d = lv === 'easy' || lv === 'ncs' ? rng.pick([0.2, 0.5]) : lv === 'hard' ? rng.pick([1.2, 1.5, 2.5, 0.8]) : rng.pick([0.4, 0.5, 0.6, 0.8]);
    const q = lv === 'easy' || lv === 'ncs' ? rng.int(3, 12) : lv === 'hard' ? rng.int(7, 29) / 2 : rng.int(4, 24) / (rng.next() < 0.5 ? 1 : 2);
    const a = fmtDec(d * q, 3), sb = fmtDec(d, 2), ans = fmtDec(q, 2);
    return {
      q: { type: 'calc', prompt: `計算：${a} ÷ ${sb} = ?`, expression: `${a}÷${sb}`, answer: ans, hint: '把被除數和除數同乘 10（或 100），使除數變成整數再做長除法。', explain: `${a} ÷ ${sb} = ${ans}。` },
    };
  },
});

register({
  code: '6N3-FTOOL', unitCode: '6N3', type: 'tool', tool: 'fraction', focus: ['百分數', '分數'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const combos = lv === 'easy' || lv === 'ncs'
      ? [['bar', 10, '3/10', '30%'], ['bar', 8, '1/2', '50%'], ['circle', 8, '1/4', '25%'], ['circle', 8, '3/4', '75%']]
      : [['bar', 10, '7/10', '70%'], ['bar', 10, '2/5', '40%'], ['bar', 10, '4/5', '80%'], ['circle', 10, '3/5', '60%'], ['circle', 8, '3/4', '75%']];
    const [shape, parts, answer, pct] = rng.pick(combos);
    const sh = shape === 'circle' ? '圓形' : '長方形';
    return { q: { type: 'tool', tool: 'fraction', shape, parts, answer, prompt: `把這個分成 ${parts} 份的${sh}塗上 ${pct} 的顏色。`, hint: `先把 ${pct} 化成分數 ${answer}，再按 ${parts} 份塗色。`, explain: `${pct} = ${answer}。` } };
  },
});

register({
  code: '6N2-LTOOL', unitCode: '6N2', type: 'tool', tool: 'line', focus: ['分數', '小數'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const parts = lv === 'easy' || lv === 'ncs' ? 10 : lv === 'hard' ? 8 : rng.pick([8, 10]);
    const n = rng.int(1, parts - 1);
    const dec = fmtDec(n / parts, 3);
    return { q: { type: 'tool', tool: 'line', from: '0', to: '1', parts, answer: dec, ends: true, prompt: `在 0 至 1 的數線上標出 ${dec}。`, hint: `每小格是 1/${parts}（即 ${fmtDec(1 / parts, 3)}），從 0 數出對應格數。`, explain: `標記在第 ${n} 格即為 ${dec}。` } };
  },
});

register({
  code: '6N4-PCT', unitCode: '6N4', type: 'calc', focus: ['百分數', '應用題'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const pct = lv === 'easy' || lv === 'ncs' ? rng.pick([10, 20, 25, 50]) : lv === 'hard' ? rng.pick([15, 35, 45, 65, 75]) : rng.pick([20, 25, 30, 40, 60, 75, 80]);
    const step = pct % 25 === 0 ? 4 : pct % 10 === 0 ? 10 : 20;
    const whole = step * rng.int(lv === 'easy' || lv === 'ncs' ? 2 : 4, lv === 'hard' ? 22 : 16);
    const mode = lv === 'easy' || lv === 'ncs' ? 'part' : lv === 'hard' ? rng.pick(['inc', 'dec']) : rng.pick(['part', 'inc', 'dec']);
    if (mode === 'part') {
      const ans = (whole * pct) / 100;
      const shells = lv === 'ncs'
        ? [[`全校有 ${whole} 人。${pct}% 坐校車。多少人坐校車？`, '人']]
        : [
            [`全級有 ${whole} 名學生，其中 ${pct}% 參加了合唱團，參加合唱團的學生有多少名？`, '名'],
            [`圖書館共有 ${whole} 本新書，其中 ${pct}% 是圖畫故事書，圖畫故事書有多少本？`, '本'],
            [`社區種植了 ${whole} 棵樹苗，其中 ${pct}% 是洋紫荊，洋紫荊有多少棵？`, '棵'],
          ];
      const [prompt, unit] = rng.pick(shells);
      return { q: { type: 'calc', prompt, expression: `${whole}×${pct}÷100`, answer: String(ans), unit, hint: `求整體的 ${pct}%，用總數乘 ${pct}%。`, explain: `${whole} × ${pct}% = ${ans}（${unit}）。` } };
    }
    if (mode === 'inc') {
      const ans = whole + (whole * pct) / 100;
      const shells = [
        [`圖書館原有 ${whole} 本科學書，本學期增加了 ${pct}%，現在共有多少本科學書？`, '本'],
        [`泳池去年每日平均有 ${whole} 人次入場，今年增加了 ${pct}%，今年每日平均有多少人次？`, '人次'],
        [`環保站上月收集了 ${whole} 個膠樽，本月比上月多收集了 ${pct}%，本月收集了多少個膠樽？`, '個'],
      ];
      const [prompt, unit] = rng.pick(shells);
      return { q: { type: 'calc', prompt, expression: `${whole}+${whole}×${pct}÷100`, answer: String(ans), unit, hint: `先算增加的數量（${whole} × ${pct}%），再加上原有數量。`, explain: `${whole} + ${(whole * pct) / 100} = ${ans}（${unit}）。` } };
    }
    const ans = whole - (whole * pct) / 100;
    const shells = [
      [`農場原有 ${whole} 個有機番茄，賣出了 ${pct}% 後，還剩多少個？`, '個'],
      [`倉庫原有 ${whole} 包大米，運走了 ${pct}% 後，還剩多少包？`, '包'],
      [`展館預備了 ${whole} 份紀念冊，派發了 ${pct}% 後，還剩多少份？`, '份'],
    ];
    const [prompt, unit] = rng.pick(shells);
    return { q: { type: 'calc', prompt, expression: `${whole}-${whole}×${pct}÷100`, answer: String(ans), unit, hint: `先算減少的數量（${whole} × ${pct}%），再從原量減去。`, explain: `${whole} − ${(whole * pct) / 100} = ${ans}（${unit}）。` } };
  },
});

register({
  code: '6A1-EQ2', unitCode: '6A1', type: 'calc', focus: ['簡易方程'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const sym = rng.pick(['x', 'y', 'm']);
    const form = lv === 'easy' || lv === 'ncs' ? 'combine' : lv === 'hard' ? rng.pick(['parSub', 'dec']) : rng.pick(['par', 'combine', 'dec']);
    if (form === 'par' || form === 'parSub') {
      const a = rng.int(2, 6), x = rng.int(form === 'parSub' ? 5 : 3, 15), b = rng.int(2, form === 'parSub' ? x - 2 : 9);
      const isSub = form === 'parSub';
      const c = a * (isSub ? x - b : x + b);
      const op = isSub ? '−' : '+';
      const invOp = isSub ? '+' : '-';
      return { q: { type: 'calc', prompt: `解方程：${a}(${sym} ${op} ${b}) = ${c}，求 ${sym}。`, expression: `${c}÷${a}${invOp}${b}`, answer: String(x), hint: `兩邊先同除以 ${a} 去掉括號，再${isSub ? '加上' : '減去'} ${b}。`, explain: `${sym} ${op} ${b} = ${isSub ? x - b : x + b}，${sym} = ${x}。` } };
    }
    if (form === 'combine') {
      const a = rng.int(2, 5), b = rng.int(2, 4), x = rng.int(3, 12), c = (a + b) * x;
      return { q: { type: 'calc', prompt: `解方程：${a}${sym} + ${b}${sym} = ${c}，求 ${sym}。`, expression: `${c}÷(${a}+${b})`, answer: String(x), hint: `先合併同類項（${a} + ${b} = ${a + b} 個 ${sym}），再除以係數。`, explain: `${a + b}${sym} = ${c}，${sym} = ${x}。` } };
    }
    const coef = rng.pick([0.2, 0.25, 0.5]), x = rng.int(4, 30) * (coef === 0.25 ? 4 : 2), c = fmtDec(coef * x);
    return { q: { type: 'calc', prompt: `解方程：${coef}${sym} = ${c}，求 ${sym}。`, expression: `${c}÷${coef}`, answer: String(x), hint: `等式兩邊同除以 ${coef}。`, explain: `${sym} = ${c} ÷ ${coef} = ${x}。` } };
  },
});

register({
  code: '6M1-ANG', unitCode: '6M1', type: 'tool', tool: 'angle', focus: ['量角器'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    // easy/ncs: multiples of 10°; hard: non-multiples of 10° (25°, 35°, 65°, 115°, 135°, 155°, 165°)
    let tick;
    if (lv === 'easy' || lv === 'ncs') tick = rng.int(3, 15) * 2;
    else if (lv === 'hard') tick = rng.int(2, 16) * 2 + 1;
    else tick = rng.int(4, 33);
    const deg = tick * 5;
    return {
      q: { type: 'tool', tool: 'angle', mode: 'read', step: 5, tick, start: 0, unit: '°', answer: String(deg), prompt: '圖中橙色的角是多少度？', hint: '先確認角的一條邊對準 0° 刻度線（分清內圈或外圈），再讀出另一條邊所指度數。', explain: `角的大小是 ${deg}°。` },
    };
  },
});

register({
  code: '6N1-FILL', unitCode: '6N1', type: 'fill', focus: ['小數', '四則混合計算'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const d = lv === 'easy' || lv === 'ncs' ? rng.pick([0.2, 0.5]) : rng.pick([0.4, 0.6, 0.8, 1.5]);
    const q = lv === 'hard' ? rng.int(9, 25) : rng.int(3, 14), a = fmtDec(d * q, 2);
    return { q: { type: 'fill', prompt: '計算下列算式的結果。', text: `${a} ÷ ${d} = [${q}]`, bank: true, extras: makeNumericExtras(rng, q, [1, 2, 4, -1, -2]), hint: '被除數和除數同乘 10 化成整數除法。', explain: `${a} ÷ ${d} = ${q}。` } };
  },
});

register({
  code: '6A1-FILL', unitCode: '6A1', type: 'fill', focus: ['簡易方程'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const sym = rng.pick(['x', 'y', 'k']);
    const a = rng.int(2, lv === 'hard' ? 6 : 4), x = rng.int(3, 12), b = rng.int(2, 8);
    const isSub = lv === 'hard' && x > b + 1;
    const c = a * (isSub ? x - b : x + b);
    const eq = isSub ? `${a}(${sym} − ${b}) = ${c}` : `${a}(${sym} + ${b}) = ${c}`;
    return { q: { type: 'fill', prompt: '解方程並填上未知數的值。', text: `已知 ${eq}，則 ${sym} = [${x}]。`, bank: true, extras: makeNumericExtras(rng, x, [1, 2, 3, -1, -2]), hint: `等式兩邊先同除以 ${a}，再${isSub ? '加上' : '減去'} ${b}。`, explain: `${sym} = ${x}。` } };
  },
});

register({
  code: '6M2-SCL', unitCode: '6M2', type: 'tool', tool: 'scale', toolKeys: ['scale', 'scale:kg'], focus: ['單位換算'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts = {}) {
    const wantKg = opts.instrument === 'scale:kg' ? true : opts.instrument === 'scale' ? false : rng.next() < 0.7;
    const step = rng.pick([25, 50, 100]), tick = rng.int(4, 19), g = step * tick;
    const ans = wantKg ? fmtDec(g / 1000, 3) : String(g);
    return { q: { type: 'tool', tool: 'scale', mode: 'read', step, tick, start: 0, unit: wantKg ? 'kg' : 'g', answer: ans, prompt: wantKg ? '磅上的物件重多少公斤？' : '磅上的物件重多少克？', hint: wantKg ? '先讀克數再除以 1000。' : '先看每小格克數再讀指針。', explain: `${ans} ${wantKg ? '公斤' : '克'}。` } };
  },
});

register({
  code: '6M2-JUG', unitCode: '6M2', type: 'tool', tool: 'jug', toolKeys: ['jug', 'jug:L'], focus: ['體積', '單位換算'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts = {}) {
    const wantL = opts.instrument === 'jug:L' ? true : opts.instrument === 'jug' ? false : rng.next() < 0.7;
    const step = rng.pick([25, 50]), tick = rng.int(4, 19), ml = step * tick;
    const ans = wantL ? fmtDec(ml / 1000, 3) : String(ml);
    return { q: { type: 'tool', tool: 'jug', mode: 'read', step, tick, start: 0, unit: wantL ? 'L' : 'mL', answer: ans, prompt: wantL ? '量杯裏有多少公升水？' : '量杯裏有多少毫升水？', hint: wantL ? '先讀毫升數再除以 1000。' : '先看每小格毫升數再讀水位。', explain: `${ans} ${wantL ? '公升' : '毫升'}。` } };
  },
});

register({
  code: '6M3-RUL', unitCode: '6M3', type: 'tool', tool: 'ruler', toolKeys: ['ruler', 'ruler:mm', 'ruler:m'], focus: ['周界', '單位換算'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts = {}) {
    const unit = opts.instrument === 'ruler:mm' ? 'mm' : opts.instrument === 'ruler:m' ? 'm' : 'cm';
    if (unit === 'cm') {
      const start = rng.int(0, 4), lenHalf = rng.int(5, 19 - start), tick = start + lenHalf;
      const cm = fmtDec(lenHalf * 0.5, 1);
      return { q: { type: 'tool', tool: 'ruler', mode: 'read', step: 0.5, start, tick, unit: 'cm', answer: cm, prompt: '圖中的鉛筆長多少厘米？', hint: '每小格 0.5 厘米，終點減起點。', explain: `${cm} 厘米。` } };
    }
    const start = rng.int(0, 4), len = rng.int(5, 19 - start), tick = start + len;
    const ans = unit === 'mm' ? String(len * 10) : fmtDec(len / 100, 2);
    return { q: { type: 'tool', tool: 'ruler', mode: 'read', step: 1, start, tick, unit, answer: ans, prompt: unit === 'mm' ? '圖中的鉛筆長多少毫米？' : '圖中的鉛筆長多少米？', hint: '先量厘米再按進率換算。', explain: `${len} 厘米 = ${ans} ${unit}。` } };
  },
});

register({
  code: '6D4-GRP', unitCode: '6D4', type: 'tool', tool: 'chart', toolKeys: ['chart:grouped'], chartKinds: ['grouped'], focus: ['複合棒形圖'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const themes = [
      ['兩間戲院週末人次（人次）', '人次', ['甲院', '乙院'], ['週六', '週日']],
      ['兩區回收站重量（公斤）', '公斤', ['東區', '南區'], ['廢紙', '塑膠']],
      ['兩間分店兩季訂單（單）', '單', ['A店', 'B店'], ['首季', '次季']],
    ];
    const [title, unit, groups, series] = rng.pick(themes);
    const v = [rng.int(4, 15) * 1000, rng.int(4, 15) * 1000, rng.int(4, 15) * 1000, rng.int(4, 15) * 1000];
    if (v[0] === v[2]) v[2] += 2000;
    const bars = [
      { name: `${groups[0]}·${series[0]}`, value: v[0] },
      { name: `${groups[0]}·${series[1]}`, value: v[1] },
      { name: `${groups[1]}·${series[0]}`, value: v[2] },
      { name: `${groups[1]}·${series[1]}`, value: v[3] },
    ];
    const isDiff = lv === 'hard' ? true : rng.next() < 0.5;
    const ans = isDiff ? Math.abs(v[0] - v[2]) : v[1] + v[3];
    const prompt = isDiff ? `${groups[0]}與${groups[1]}的「${series[0]}」相差多少${unit}？` : `兩個地點的「${series[1]}」合共有多少${unit}？`;
    return { q: { type: 'tool', tool: 'chart', mode: 'read', chartKind: 'grouped', step: 1000, title, unit, bars, prompt, answer: String(ans), hint: '每格代表 1000，先對清兩組與項目再計算。', explain: `答案是 ${ans} ${unit}。` } };
  },
});

register({
  code: '6M3-CIRC', unitCode: '6M3', type: 'calc', focus: ['周界'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const useRad = lv === 'easy' || lv === 'ncs' ? false : lv === 'hard' ? true : rng.next() < 0.5;
    const r = lv === 'easy' || lv === 'ncs' ? rng.pick([5, 10]) : lv === 'hard' ? rng.int(6, 18) : rng.int(2, 12);
    const d = r * 2;
    const ans = fmtDec(d * 3.14, 2);
    return {
      q: {
        type: 'calc',
        prompt: useRad ? `一個圓形的半徑是 ${r} 厘米，它的圓周是多少厘米？（取 π = 3.14）` : `一個圓形花圃的直徑是 ${d} 米，它的圓周是多少米？（取 π = 3.14）`,
        expression: useRad ? `${r}×2×3.14` : `${d}×3.14`,
        answer: ans,
        unit: useRad ? '厘米' : '米',
        hint: '圓周 ＝ 直徑 × π ＝ 2 × 半徑 × π。',
        explain: `圓周 ＝ ${d} × 3.14 = ${ans}。`,
      },
      hintSpec: conceptPlan('', 'format', [{
        ask: '已知圓的半徑或直徑，計算圓周的公式是甚麼？', accept: 'piD',
        tip: '圓周 ＝ 直徑 × π（如果給了半徑，要先乘 2 變成直徑）。',
        example: '例如直徑 10 cm 的圓，圓周 ＝ 10 × 3.14 ＝ 31.4 cm。', why: '分清半徑與直徑，代入直徑 × 3.14。',
        mistakes: { area: '半徑 × 半徑 × π 是圓面積，圓周是直徑 × π！' },
        choices: [['piD', '圓周 ＝ 直徑 × π（即 2 × 半徑 × π）'], ['area', '圓周 ＝ 半徑 × 半徑 × π']],
      }], '代入公式計算圓周（取 π = 3.14）。', { banner: '圓周公式', diagramNote: '圓周 ＝ 直徑 × 3.14 ＝ 半徑 × 2 × 3.14' }),
    };
  },
});

register({
  code: '6M5-CAREA', unitCode: '6M5', type: 'calc', focus: ['面積'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const useDiam = lv === 'easy' || lv === 'ncs' ? false : lv === 'hard' ? true : rng.next() < 0.45;
    const r = lv === 'easy' || lv === 'ncs' ? rng.pick([2, 3, 4, 5, 10]) : rng.int(3, 12);
    const d = r * 2;
    const ans = fmtDec(r * r * 3.14, 2);
    return {
      q: {
        type: 'calc',
        prompt: useDiam ? `一個圓形的直徑是 ${d} 厘米，它的面積是多少平方厘米？（取 π = 3.14）` : `一個圓形的半徑是 ${r} 厘米，它的面積是多少平方厘米？（取 π = 3.14）`,
        expression: `${r}×${r}×3.14`,
        answer: ans,
        unit: '平方厘米',
        hint: '圓面積 ＝ 半徑 × 半徑 × π（已知直徑要先除以 2 求半徑）。',
        explain: `${r} × ${r} × 3.14 = ${ans}（平方厘米）。`,
      },
      hintSpec: conceptPlan('', 'format', [{
        ask: '計算圓面積時，應該用半徑還是直徑代入「× 自己 × π」？', accept: 'r',
        tip: '圓面積 ＝ 半徑 × 半徑 × π；如果題目給的是直徑，必須先除以 2 求出半徑！',
        example: '例如直徑 8 cm → 半徑 4 cm，面積 ＝ 4 × 4 × 3.14 ＝ 50.24 cm²。', why: '務必先找出半徑再平方乘 π。',
        mistakes: { d: '直接用直徑平方乘 π 會算出正確面積的 4 倍！' },
        choices: [['r', '先確定半徑，計算 半徑 × 半徑 × 3.14'], ['d', '直接用 直徑 × 直徑 × 3.14']],
      }], '先確認半徑，再算 半徑 × 半徑 × 3.14。', { banner: '圓面積公式', diagramNote: '圓面積 ＝ 半徑 × 半徑 × 3.14' }),
    };
  },
});

register({
  code: '6M4-SPD', unitCode: '6M4', type: 'calc', focus: ['速率'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const mode = lv === 'easy' || lv === 'ncs' ? rng.pick(['dist', 'speed']) : lv === 'hard' ? rng.pick(['time', 'speed']) : rng.pick(['dist', 'speed', 'time']);
    const v = lv === 'easy' || lv === 'ncs' ? rng.pick([40, 50, 60]) : lv === 'hard' ? rng.pick([48, 56, 64, 72, 75, 84]) : rng.pick([45, 55, 65, 70, 80]);
    const h = lv === 'hard' ? rng.pick([1.5, 2.5, 3.5, 4]) : rng.int(2, 5);
    const dist = v * h;
    const decHint = Number.isInteger(h) ? null : conceptPlan('', 'format', [{
      ask: mode === 'time' ? '已知距離和速率，怎樣求所需時間？' : '已知距離和時間，怎樣求平均速率？',
      accept: 'ok',
      tip: mode === 'time' ? '時間 ＝ 距離 ÷ 速率。' : '速率 ＝ 距離 ÷ 時間。',
      example: mode === 'time' ? '例如行駛 150 公里，速率每小時 60 公里：時間 = 150 ÷ 60 = 2.5 小時。' : '例如 2.5 小時行 150 公里：速率 = 150 ÷ 2.5 = 60 公里每小時。',
      why: '牢記「速率 ＝ 距離 ÷ 時間」及「時間 ＝ 距離 ÷ 速率」。',
      mistakes: { no: '不能用乘法，求速率或時間都要用距離作被除數！' },
      choices: [['ok', mode === 'time' ? '距離 ÷ 速率' : '距離 ÷ 時間'], ['no', mode === 'time' ? '距離 × 速率' : '距離 × 時間']],
    }], '分清距離、速率與時間，列出除法算式計算。', { banner: '速率、距離與時間', diagramNote: '距離 ＝ 速率 × 時間 ｜ 速率 ＝ 距離 ÷ 時間 ｜ 時間 ＝ 距離 ÷ 速率' });
    if (mode === 'dist') {
      const veh = rng.pick(['巴士', '校車', '貨車', '旅遊巴']);
      return { q: { type: 'calc', prompt: `一輛${veh}以每小時 ${v} 公里的速率行駛了 ${h} 小時，共行駛了多少公里？`, expression: `${v}×${h}`, answer: fmtDec(dist, 2), unit: '公里', hint: '距離 ＝ 速率 × 時間。', explain: `${v} × ${h} = ${fmtDec(dist, 2)}（公里）。` }, hintSpec: decHint };
    }
    if (mode === 'speed') {
      const veh = rng.pick(['私家車', '渡輪', '小巴', '列車']);
      return { q: { type: 'calc', prompt: `一輛${veh}在 ${h} 小時內行駛了 ${fmtDec(dist, 2)} 公里，它的平均速率是多少公里每小時？`, expression: `${fmtDec(dist, 2)}÷${h}`, answer: String(v), unit: '公里每小時', hint: '速率 ＝ 距離 ÷ 時間。', explain: `${fmtDec(dist, 2)} ÷ ${h} = ${v}（公里每小時）。` }, hintSpec: decHint };
    }
    return { q: { type: 'calc', prompt: `一輛列車以每小時 ${v} 公里的速率行駛 ${fmtDec(dist, 2)} 公里，需要多少小時？`, expression: `${fmtDec(dist, 2)}÷${v}`, answer: fmtDec(h, 2), unit: '小時', hint: '時間 ＝ 距離 ÷ 速率。', explain: `${fmtDec(dist, 2)} ÷ ${v} = ${fmtDec(h, 2)}（小時）。` }, hintSpec: decHint };
  },
});

register({
  code: '6M2-VOL', unitCode: '6M2', type: 'calc', focus: ['體積', '單位換算'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const l = lv === 'easy' || lv === 'ncs' ? rng.pick([10, 20]) : rng.int(12, 25);
    const w = lv === 'easy' || lv === 'ncs' ? rng.pick([5, 10]) : rng.int(8, 18);
    const h1 = rng.int(5, 10), dh = rng.int(2, 5);
    const h2 = h1 + dh, ans = l * w * dh;
    return {
      q: { type: 'calc', prompt: `一個長 ${l} 厘米、闊 ${w} 厘米的長方體水箱原有水深 ${h1} 厘米，放入一塊石頭完全浸沒後水位升至 ${h2} 厘米，這塊石頭的體積是多少立方厘米？`, expression: `${l}×${w}×(${h2}-${h1})`, answer: String(ans), unit: '立方厘米', hint: '排水法：石頭體積 ＝ 水箱底面積 × 水位上升的高度。', explain: `${l} × ${w} × (${h2} − ${h1}) = ${ans}（立方厘米）。` },
      hintSpec: conceptPlan('', 'format', [{
        ask: '用排水法求不規則物體體積時，底面積應該乘哪一個高度？', accept: 'rise',
        tip: '只乘「水位上升的高度」（新水深 − 原水深），不是總水深！',
        example: '例如水深由 6 cm 升至 9 cm，上升高度 ＝ 9 − 6 ＝ 3 cm。', why: '上升的那一層水的體積就等於浸沒物體的體積。',
        mistakes: { total: '乘總水深會把原來的水也算進去，要乘「上升高度」！' },
        choices: [['rise', '水位上升的高度（新水深 − 原水深）'], ['total', '放入後的總水深']],
      }], '先算出水位上升高度，再乘長和闊求出體積。', { banner: '排水法求體積', diagramNote: '物體體積 ＝ 長 × 闊 × (新水深 − 原水深)' }),
    };
  },
});

register({
  code: '6M4-CLK', unitCode: '6M4', type: 'tool', tool: 'clock', focus: ['速率'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const hour = rng.int(1, 11), min = lv === 'hard' ? rng.int(1, 58) : rng.int(1, 11) * 5, time = hour * 60 + min;
    const mode = lv === 'hard' ? 'set' : rng.next() < 0.55 ? 'read' : 'set';
    const label = `${hour} 時 ${String(min).padStart(2, '0')} 分`;
    return { q: { type: 'tool', tool: 'clock', mode, time, prompt: mode === 'set' ? `把時鐘撥到 ${label}。` : rng.pick(CLOCK_CONTEXTS), hint: '先認清時針和分針刻度。', explain: `${label}。` } };
  },
});

register({
  code: '6S1-POLY', unitCode: '6S1', type: 'tool', tool: 'polygon', focus: ['平面圖形', '對稱'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const sides = lv === 'easy' || lv === 'ncs' ? rng.int(3, 6) : rng.int(5, 10);
    return { q: { type: 'tool', tool: 'polygon', mode: 'read', sides, answer: String(sides), prompt: rng.pick(POLY_CONTEXTS), hint: '沿外框逐條數，正多邊形邊數等於其對稱軸數目。', explain: `共有 ${sides} 條邊。` } };
  },
});

register({
  code: '6D1-MEAN', unitCode: '6D1', type: 'tool', tool: 'chart', toolKeys: ['chart:bar'], chartKinds: ['bar'], focus: ['平均數'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const step = lv === 'easy' || lv === 'ncs' ? 2 : lv === 'hard' ? 10 : rng.pick([2, 5, 10]);
    const meanMult = rng.int(4, 12);
    const delta = rng.int(1, 3);
    const vals = [(meanMult - delta) * step, meanMult * step, (meanMult + delta) * step, meanMult * step];
    const bars = ['甲', '乙', '丙', '丁'].map((name, i) => ({ name: `${name}組`, value: vals[i] }));
    const ans = meanMult * step;
    return {
      q: { type: 'tool', tool: 'chart', mode: 'read', chartKind: 'bar', step, title: '四組閱讀積分記錄（分）', unit: '分', bars, prompt: '四組閱讀積分的平均數是多少分？', answer: String(ans), hint: '先把四組的數值全部相加求總和，再除以 4。', explain: `總和 ÷ 4 = ${ans}（分）。` },
    };
  },
});

register({
  code: '6D2-TREND', unitCode: '6D2', type: 'tool', tool: 'chart', toolKeys: ['chart:trend'], chartKinds: ['trend'], focus: ['折線圖'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const step = lv === 'easy' || lv === 'ncs' ? 2 : lv === 'hard' ? 10 : rng.pick([2, 5, 10]);
    const labels = ['1月', '2月', '3月', '4月', '5月'];
    const vals = labels.map(() => rng.int(3, 16) * step);
    if (vals[4] === vals[0]) vals[4] += step * 2;
    const bars = labels.map((name, i) => ({ name, value: vals[i] }));
    if (lv === 'easy' || lv === 'ncs') {
      return { q: { type: 'tool', tool: 'chart', mode: 'read', chartKind: 'trend', step, title: '一月至五月書店月售量（本）', unit: '本', bars, prompt: '3 月的銷量是多少本？', answer: String(vals[2]), hint: '在折線圖找出 3 月的圓點，向左讀出縱軸刻度。', explain: `3 月是 ${vals[2]} 本。` } };
    }
    const ans = Math.abs(vals[4] - vals[0]);
    return {
      q: { type: 'tool', tool: 'chart', mode: 'read', chartKind: 'trend', step, title: '一月至五月書店月售量（本）', unit: '本', bars, prompt: '5 月和 1 月的銷量相差多少本？', answer: String(ans), hint: '在折線圖讀出 5 月與 1 月對應縱軸刻度，再求差。', explain: `相差 ${ans} 本。` },
    };
  },
});

register({
  code: '6D3-PIE', unitCode: '6D3', type: 'tool', tool: 'chart', toolKeys: ['chart:pie'], chartKinds: ['pie'], focus: ['圓形圖'], levels: ['easy', 'normal', 'hard', 'ncs'],
  generate(rng, opts) {
    const lv = lvlOf(opts);
    const themes = [
      ['六年級同學最愛球類分布', ['籃球', '足球', '羽毛球']],
      ['社區中心報名課程比例', ['書法', '舞蹈', '棋藝']],
      ['圖書館藏書類別分布', ['小說', '科學', '傳記']],
    ];
    const [title, names] = rng.pick(themes);
    const bars = [{ name: names[0], value: 50 }, { name: names[1], value: 25 }, { name: names[2], value: 25 }];
    const askSum = lv === 'hard' ? true : lv === 'easy' || lv === 'ncs' ? false : rng.next() < 0.5;
    const prompt = askSum ? `「${names[0]}」和「${names[1]}」合共佔百分之幾？` : `「${names[2]}」佔全體的百分之幾？`;
    const ans = askSum ? '75' : '25';
    return {
      q: { type: 'tool', tool: 'chart', mode: 'read', chartKind: 'pie', step: 1, title, unit: '%', bars, prompt, answer: ans, hint: '整個圓形圖是 100%，半圓是 50%，四分圓是 25%。', explain: `答案是 ${ans}%。` },
    };
  },
});

// Register extended parameterized fill (22), order (12), and match (14) templates
registerExtraTemplates(register, { gcd, lcm, fracStr, fmtDec, makeNumericExtras, conceptPlan, lvlOf });

const TEMPLATE_BY_ID = new Map(TEMPLATES.map(t => [t.id, t]));

// ============================================================================
// DETERMINISTIC BANK ID ENCODING, VERIFICATION & SERVER-SIDE HYDRATION
// ============================================================================

function optTagFor(tmpl, opts = {}) {
  if (opts.instrument === 'scale:kg') return 'KG';
  if (opts.instrument === 'scale' && tmpl.toolKeys.includes('scale:kg')) return 'G';
  if (opts.instrument === 'jug:L') return 'L';
  if (opts.instrument === 'jug' && tmpl.toolKeys.includes('jug:L')) return 'ML';
  if (opts.instrument === 'ruler:mm') return 'MM';
  if (opts.instrument === 'ruler:m') return 'M';
  if (opts.instrument === 'ruler' && tmpl.toolKeys.includes('ruler:mm')) return 'CM';
  if (opts.chartKind === 'icons' && tmpl.chartKinds.includes('bar')) return 'ICONS';
  if (opts.chartKind === 'bar' && tmpl.chartKinds.includes('icons')) return 'BAR';
  return '';
}

function levelModeTagFor(tmpl, opts = {}) {
  const lv = lvlOf(opts);
  const modeCode = tmpl.supportsStoryMode && opts.storyMode && MODE_TO_CODE[opts.storyMode] ? MODE_TO_CODE[opts.storyMode] : '';
  if (lv === 'normal' && !modeCode) return '';
  return `${LEVEL_TO_CODE[lv]}${modeCode}`;
}

function composeBankId(tmpl, seed, opts = {}) {
  const segs = [tmpl.id];
  const optTag = optTagFor(tmpl, opts);
  if (optTag) segs.push(optTag);
  const lvTag = levelModeTagFor(tmpl, opts);
  if (lvTag) segs.push(lvTag);
  segs.push(String(seed));
  return segs.join('-');
}

function buildVerifiedInstance(tmpl, seed, opts = {}) {
  const rng = makeRng(seed);
  const effectiveLevel = lvlOf(opts);
  const raw = tmpl.generate(rng, { ...opts, level: effectiveLevel });
  if (!raw || !raw.q) return null;

  const bankId = composeBankId(tmpl, seed, opts);
  if (!/^[A-Z0-9-]{4,40}$/.test(bankId)) return null;

  const candidate = {
    ...raw.q,
    id: bankId.toLowerCase(),
    bankId,
    unitCode: tmpl.unitCode,
  };

  const cleaned = core.clean(candidate);
  if (!cleaned) return null;
  if (core.problems(cleaned).length > 0) return null;
  if (!mathVisual.suitable(cleaned, tmpl.category, '', tmpl.grade)) return null;

  const text = questionDisplayText(cleaned);
  const verify = makeVerify(cleaned);
  let plan = null;

  if (raw.hintSpec) {
    plan = {
      version: 2,
      kind: raw.hintSpec.kind || 'concept',
      text,
      givens: raw.hintSpec.givens || [],
      unknown: raw.hintSpec.unknown || {},
      relation: raw.hintSpec.relation || {
        visual: raw.hintSpec.visual,
        prompts: raw.hintSpec.prompts,
        finalAsk: raw.hintSpec.finalAsk,
        ...(raw.hintSpec.extra || {}),
      },
    };
  } else {
    const local = understand({
      text,
      expression: cleaned.expression || '',
      verify,
      tool: cleaned.tool || '',
      exerciseKind: cleaned.type,
      question: safeMetaFor(cleaned),
    }, core);
    if (local && local.kind !== 'organizer') {
      plan = {
        version: 2,
        kind: local.kind,
        text: local.text || text,
        givens: local.givens || [],
        unknown: local.unknown || {},
        relation: local.relation,
      };
    }
  }

  if (!plan || !validateBankPlan(plan, text)) return null;

  // Verify session actually instantiates and renders clean SVG without NaN/undefined
  const qHash = questionHash(cleaned);
  const rescuePlan = { source: 'bank', hash: qHash, plan };
  const session = prepareStored({
    text,
    verify,
    tool: cleaned.tool || '',
    exerciseKind: cleaned.type,
    question: safeMetaFor(cleaned),
    storedPlan: rescuePlan,
    questionHash: qHash,
  }, core);
  if (!session || session.plan.kind === 'organizer') return null;
  const html = renderBoard(session);
  if (typeof html !== 'string' || /\bNaN\b|\bundefined\b/.test(html)) return null;

  const qOut = { ...cleaned };
  delete qOut.id;

  const toolKey = qOut.type !== 'tool' ? ''
    : qOut.tool === 'scale' && qOut.unit === 'kg' ? 'scale:kg'
    : qOut.tool === 'jug' && qOut.unit === 'L' ? 'jug:L'
    : qOut.tool === 'ruler' && (qOut.unit === 'mm' || qOut.unit === 'm') ? `ruler:${qOut.unit}`
    : qOut.tool === 'chart' ? `chart:${qOut.chartKind || 'bar'}${qOut.mode === 'draw' ? ':draw' : ''}`
    : qOut.tool;

  return {
    bankId,
    isTemplate: true,
    templateId: tmpl.id,
    grade: tmpl.grade,
    category: tmpl.category,
    unitCode: tmpl.unitCode,
    unitName: tmpl.unitName,
    focus: tmpl.focus,
    keywords: tmpl.keywords,
    level: effectiveLevel,
    levels: [effectiveLevel],
    type: qOut.type,
    tool: qOut.type === 'tool' ? qOut.tool : '',
    toolKey,
    cue: core.questionCue(qOut),
    _cueBare: core.bare(core.questionCue(qOut)),
    _searchText: [tmpl.unitCode, tmpl.unitName, ...tmpl.focus, ...tmpl.keywords, qOut.prompt || '', qOut.text || '', qOut.title || ''].join(' ').toLowerCase(),
    contentHash: questionContentHash(qOut),
    q: qOut,
    rescuePlan: plan,
  };
}

/**
 * Parses a self-describing template bankId:
 *   "T-P4-4N1-MUL2-583921" (legacy untagged -> normal)
 *   "T-P4-4N1-MUL2-H-583921" (level hard)
 *   "T-P4-4N1-MUL2-EB-583921" (level easy, bare expression)
 *   "T-P4-4M1-SCL-KG-H-583921" (instrument scale:kg, level hard)
 * and deterministically rebuilds the exact verified instance.
 */
function instantiateByBankId(bankId) {
  if (typeof bankId !== 'string' || !bankId.startsWith('T-')) return null;
  const parts = bankId.split('-');
  if (parts.length < 3) return null;
  const seedStr = parts[parts.length - 1];
  if (!/^\d{6}$/.test(seedStr)) return null;
  const seed = Number(seedStr);

  const OPT_MAP = {
    KG: { instrument: 'scale:kg' },
    G: { instrument: 'scale' },
    L: { instrument: 'jug:L' },
    ML: { instrument: 'jug' },
    MM: { instrument: 'ruler:mm' },
    M: { instrument: 'ruler:m' },
    CM: { instrument: 'ruler' },
    ICONS: { chartKind: 'icons' },
    BAR: { chartKind: 'bar' },
  };

  let end = parts.length - 1;
  const opts = { level: 'normal' };

  // Peel optional level/storyMode tag (e.g. E, N, H, S, EB, EW, HB, HW, NB, NW, SB, SW)
  if (end > 2 && !TEMPLATE_BY_ID.has(parts.slice(0, end).join('-'))) {
    const maybeLv = parts[end - 1];
    const m = /^([ENHS])([BW])?$/.exec(maybeLv);
    if (m) {
      opts.level = CODE_TO_LEVEL[m[1]];
      if (m[2]) opts.storyMode = CODE_TO_MODE[m[2]];
      end--;
    }
  }

  // Peel optional instrument/chart variant tag (e.g. KG, L, MM, M, ICONS)
  if (end > 2 && !TEMPLATE_BY_ID.has(parts.slice(0, end).join('-'))) {
    const maybeOpt = parts[end - 1];
    if (Object.hasOwn(OPT_MAP, maybeOpt)) {
      Object.assign(opts, OPT_MAP[maybeOpt]);
      end--;
    }
  }

  const tmplId = parts.slice(0, end).join('-');
  const tmpl = TEMPLATE_BY_ID.get(tmplId);
  if (!tmpl) return null;
  const inst = buildVerifiedInstance(tmpl, seed, opts);
  if (!inst) return null;
  if (inst.bankId !== bankId) {
    inst.bankId = bankId;
    inst.q.bankId = bankId;
  }
  return inst;
}

/**
 * Authoritatively hydrates a verified bank rescuePlan for a template question ONLY if
 * the question's content matches the deterministic template output (unmodified by teacher).
 */
function hydrateRescuePlan(question) {
  if (!question || typeof question.bankId !== 'string' || !question.bankId.startsWith('T-')) return null;
  const inst = instantiateByBankId(question.bankId);
  if (!inst) return null;
  if (questionContentHash(question) !== inst.contentHash) return null;
  return {
    source: 'bank',
    hash: questionHash(question),
    plan: structuredClone(inst.rescuePlan),
  };
}

/**
 * Generates fresh verified dynamic candidates matching the hard filter criteria
 * (grade, category, type, level, storyMode, units, focus, instrument, chartKinds, freeTerms),
 * avoiding any cue in avoidSet.
 */
function sampleCandidates({
  grade,
  category,
  type,
  level = 'normal',
  storyMode = '',
  remMode = '',
  units = new Set(),
  focus = new Set(),
  freeTerms = [],
  instrument = '',
  chartKinds = new Set(),
  wantMean = false,
  wantDraw = false,
  avoidSet = new Set(),
  count = 6,
}) {
  const effectiveLevel = lvlOf({ level });
  let eligible = TEMPLATES.filter(t => {
    if (t.grade !== grade) return false;
    if (category !== 'mixed' && t.category !== category) return false;
    if (t.type !== type) return false;
    if (type === 'tool' && instrument) {
      if (instrument.includes(':')) {
        if (!t.toolKeys.includes(instrument)) return false;
      } else if (t.tool !== instrument) return false;
    }
    if (type === 'tool' && t.tool === 'chart') {
      if (wantMean && !t.focus.includes('平均數')) return false;
      if (chartKinds.size > 0 && !t.chartKinds.some(k => chartKinds.has(k))) return false;
    }
    return true;
  });
  if (!eligible.length) return [];

  // Narrow by requested EDB units, focus chips, or semantic free-text terms when templates match
  if (units && units.size > 0) {
    const unitMatched = eligible.filter(t => units.has(t.unitCode));
    if (unitMatched.length) eligible = unitMatched;
  }
  if (focus && focus.size > 0) {
    const focusMatched = eligible.filter(t => t.focus.some(f => focus.has(f)));
    if (focusMatched.length) eligible = focusMatched;
  }
  if (Array.isArray(freeTerms) && freeTerms.length > 0) {
    const termMatched = eligible.filter(t => {
      const hay = [t.unitCode, t.unitName, ...t.focus, ...t.keywords].join(' ').toLowerCase();
      return freeTerms.some(term => hay.includes(term));
    });
    if (termMatched.length) eligible = termMatched;
  }
  // Prefer templates explicitly supporting the requested difficulty tier when available
  const levelMatched = eligible.filter(t => t.levels.includes(effectiveLevel));
  if (levelMatched.length) eligible = levelMatched;

  const results = [];
  const localCues = new Set(avoidSet);
  const startOffset = Math.floor(Math.random() * eligible.length);
  const attemptsMax = Math.max(count * 8, eligible.length * 4);

  for (let i = 0; i < attemptsMax && results.length < count; i++) {
    const tmpl = eligible[(startOffset + i) % eligible.length];
    const seed = 100000 + Math.floor(Math.random() * 899999);
    const opts = { level: effectiveLevel };
    if (storyMode && tmpl.supportsStoryMode) opts.storyMode = storyMode;
    if (remMode) opts.remMode = remMode;
    if (wantDraw) opts.wantDraw = true;
    if (instrument) opts.instrument = instrument;
    if (chartKinds.size === 1) opts.chartKind = [...chartKinds][0];
    const inst = buildVerifiedInstance(tmpl, seed, opts);
    if (!inst) continue;
    if (wantDraw && inst.q.mode !== 'draw') continue;
    if (type === 'tool' && instrument) {
      if (instrument.includes(':') ? inst.toolKey !== instrument : inst.tool !== instrument) continue;
    }
    if (localCues.has(inst._cueBare)) continue;
    localCues.add(inst._cueBare);
    results.push(inst);
  }
  return results;
}

module.exports = {
  TEMPLATES,
  TEMPLATE_BY_ID,
  buildVerifiedInstance,
  instantiateByBankId,
  hydrateRescuePlan,
  sampleCandidates,
};
