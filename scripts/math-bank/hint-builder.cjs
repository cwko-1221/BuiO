'use strict';

// Deterministic, verified pre-built hint plan builder for every math bank entry.
// Every entry MUST end up with:
//   1. Non-leaking concise text `hint`
//   2. Clear post-answer `explain`
//   3. A validated `rescuePlan` ({ source: 'bank', hash, plan }) that instantiates cleanly in BuiGuide
//      and NEVER falls back to the generic `organizer` board!

const core = require('../../online-homework-app/public/js/core.js');

function makeVerify(q) {
  return exp => {
    const v = core.evaluate(exp);
    if (!v) return false;
    const s = core.showNumber(v, true);
    if (q.type === 'calc') return core.sameNumber(s, q.answer);
    if (q.type === 'fill') {
      const bl = core.blanksOf(q);
      return bl.length === 1 && bl[0].accept.some(x => core.sameNumber(x, s));
    }
    if (q.type === 'choice') {
      const rawOpt = core.optionText(q, q.answer).trim()
        .replace(/^(?:共|約|合共|一共|大約|[a-zA-Z□]\s*[=＝]|HK\$|\$|＄)\s*/i, '').trim();
      if (/餘|[:：]/.test(rawOpt)) return false;
      const m = rawOpt.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)\s*(%|％|°C|℃|°|cm²|m²|cm³|m³|km\/h|m\/s|mm|cm|km|kg|mL|ml|L|g|m|[一-龥]*)$/i);
      if (m) {
        if (core.sameNumber(m[1], s)) return true;
        if (m[2] === '%' || m[2] === '％') {
          const dec = core.evaluate(m[1] + '÷100');
          if (dec && core.sameNumber(core.showNumber(dec, true), s)) return true;
        }
        return false;
      }
      if (/^[\d\s.+−\-×÷*/()]+$/.test(rawOpt) && /[+−\-×÷*/]/.test(rawOpt)) {
        const ev = core.evaluate(rawOpt);
        if (ev && core.sameNumber(core.showNumber(ev, true), s)) return true;
      }
      return false;
    }
    return false;
  };
}

function questionDisplayText(q) {
  if (q.type === 'fill') {
    const fillBody = String(q.text || '').replace(/\[[^\]]+\]/g, ' ___ ');
    return [q.prompt || '', fillBody].filter(Boolean).join(' ').trim();
  }
  return String(q.prompt || '').trim();
}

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
  };
}

// Helper to create an explicit concept plan cleanly
function conceptPlan(text, visual, prompts, finalAsk, extra = {}) {
  return {
    version: 2,
    kind: 'concept',
    text,
    givens: [],
    unknown: {},
    relation: { visual, prompts, finalAsk, ...extra },
  };
}

// Domain-specific fallback builder for rich structured types (order, match, sort, multi, concept choice/fill)
// when an entry specifies a `hintSpec` or when auto-deriving from structured question data.
function buildFromSpec(q, text, spec) {
  if (!spec) return null;
  if (spec.kind === 'concept') {
    return conceptPlan(text, spec.visual, spec.prompts, spec.finalAsk, spec.extra || {});
  }
  return {
    version: 2,
    kind: spec.kind,
    text,
    givens: spec.givens || [],
    unknown: spec.unknown || {},
    relation: spec.relation,
  };
}

function buildSmartOrderPlan(q, text) {
  const asc = /由[細小][到至]大|從[細小][到至]大|最早|先到後|短[到至]長|輕[到至]重|少[到至]多|由早[到至]晚/.test(text);
  const allItems = (q.items || []).join(' ');
  const isTime = /小時|分鐘|幾時|幾分|上午|下午|晚上|整時|半時|報時|:\d\d|時正|時半|大月|小月|平年|閏年|早上|中午/.test(allItems + text);
  const isMeasure = /公里|米|厘米|毫米|公斤|克|公升|毫升|元|角|平方|立方|周界|面積|體積|速率|°/.test(allItems + text);
  const isPct = /%/.test(allItems);
  const isFrac = /\d+\/\d+/.test(allItems);
  const isDec = /\d+\.\d+/.test(allItems);

  if (isMeasure) {
    return conceptPlan(text, 'order-compare', [
      {
        ask: asc ? '「由小至大」最左邊應放哪一個量？' : '「由大至小」最左邊應放哪一個量？',
        accept: 'edge',
        tip: asc ? '最小的量放最左邊，愈往右愈大。' : '最大的量放最左邊，愈往右愈小。',
        example: asc ? '例如 20 厘米 ＜ 1 米 ＜ 2 米。' : '例如 2 米 ＞ 1 米 ＞ 20 厘米。',
        why: '先確定排列方向，才不會排成相反順序。',
        mistakes: { wrong: '看清楚題目要求的排列方向！' },
        choices: [['edge', asc ? '最小的量' : '最大的量'], ['wrong', asc ? '最大的量' : '最小的量']],
      },
      {
        ask: '不同單位的量要比較大小，第一步要做甚麼？',
        accept: 'unit',
        tip: '先把所有項目換算成同一個單位，再比較數值大小。',
        example: '例如比較 1 米 20 厘米和 105 厘米，都換成厘米：120 厘米和 105 厘米。',
        why: '單位相同才能直接比較數字大小。',
        mistakes: { num: '只看數字會把 90 厘米誤當作比 1 米大，必須先統一單位！' },
        choices: [['unit', '先全部換算成相同的單位再比較'], ['num', '不理單位，直接比較數字大小']],
      },
    ], '統一單位後按方向排列，再由左至右檢查一次。', { asc, mode: 'integer', diagramNote: '先統一單位，再按方向排列' });
  }

  if (isTime) {
    return conceptPlan(text, 'order-compare', [
      {
        ask: asc ? '把時間由早至晚排列，最左邊放哪一個？' : '把時間由晚至早排列，最左邊放哪一個？',
        accept: 'edge',
        tip: asc ? '最早的時間放最左邊，愈往右愈遲。' : '最遲的時間放最左邊，愈往右愈早。',
        example: '例如 08:30 比 11:15 早，下午 2:00 即 14:00。',
        why: '先分清早晚順序，再統一報時制比較。',
        mistakes: { wrong: '再核對題目是由早至晚還是由晚至早！' },
        choices: [['edge', asc ? '最早的時間' : '最晚的時間'], ['wrong', asc ? '最晚的時間' : '最早的時間']],
      },
      {
        ask: '比較不同時間（含上午／下午或 24 小時制）時，應怎樣比較？',
        accept: 'std',
        tip: '先統一成 24 小時制（或同一時段），先比小時，小時相同再比分鐘。',
        example: '例如下午 1:30 是 13:30，比上午 11:45（11:45）遲。',
        why: '統一時間格式後，先比小時再比分鐘最準確。',
        mistakes: { min: '不能先比分鐘，要先比較時段與小時數！' },
        choices: [['std', '先分上午／下午（或轉 24 小時制），先比小時再比分鐘'], ['min', '直接比較分鐘數字的大小']],
      },
    ], '統一格式後按次序排好，再由左至右讀一次檢查。', { asc, mode: 'integer', diagramNote: '先定早晚，先比小時再比分鐘' });
  }

  const mode = isPct ? 'percent' : isFrac ? 'fraction' : isDec ? 'decimal' : 'integer';
  const step2 = isPct
    ? {
        ask: '同時有百分數、小數或分數時，怎樣比較大小最準確？',
        accept: 'conv',
        tip: '先全部化成同一種形式（例如全部化成小數或百分數），再比較大小。',
        example: '例如 0.4 = 40%、3/10 = 30%，就可以輕鬆比較。',
        why: '統一成相同形式才能避免被不同寫法誤導。',
        mistakes: { raw: '不能直接比較 0.45 和 40% 的數字，要先化成相同形式！' },
        choices: [['conv', '全部化成小數（或百分數）再比較'], ['raw', '直接比較出現的數字大小']],
      }
    : isFrac
      ? {
          ask: '比較分數大小時，應該怎樣做？',
          accept: 'lcd',
          tip: '同分母直接比分子；異分母先通分（或和 1/2、1 比較），再比分子。',
          example: '例如 1/2 = 3/6、2/3 = 4/6，所以 2/3 較大。',
          why: '每份大小相同後，分子愈大數值愈大。',
          mistakes: { den: '分母愈大反而代表每份切得愈細，不能只看分母大小！' },
          choices: [['lcd', '化成同分母（或同分子／與 1/2 比）再比較'], ['den', '分母愈大的分數一定愈大']],
        }
      : isDec
        ? {
            ask: '比較小數大小時，應該從哪一位開始比？',
            accept: 'high',
            tip: '先對齊小數點，從整數部分和最高位逐位往右比較（空位可補 0 協助對齊）。',
            example: '例如比 0.48 和 0.50：十分位 5 ＞ 4，所以 0.5 較大。',
            why: '小數位數多不代表數值大，必須從最高位逐位比。',
            mistakes: { len: '數字較長不代表較大！例如 0.5 比 0.489 大！' },
            choices: [['high', '對齊小數點，從最高位逐位向右比較'], ['len', '小數位數愈多，數值愈大']],
          }
        : {
            ask: '比較整數大小時，第一步要先看甚麼？',
            accept: 'high',
            tip: '先數有幾多位（位數愈多愈大）；位數相同時，從最高位逐位往右比。',
            example: '例如 308 和 380 都是三位數，百位同是 3，十位 8 ＞ 0，所以 380 較大。',
            why: '高位數字代表的數值比低位大得多。',
            mistakes: { ones: '不能先看個位！十位或百位較大的數更大。' },
            choices: [['high', '先看位數多少，位數相同再從最高位逐位比'], ['ones', '先看最右邊的個位數字']],
          };

  return conceptPlan(text, 'order-compare', [
    {
      ask: asc ? '「由小至大」排列時，最左邊應放哪一個數？' : '「由大至小」排列時，最左邊應放哪一個數？',
      accept: 'edge',
      tip: asc ? '由最小的數開始排，愈往右愈大。' : '由最大的數開始排，愈往右愈小。',
      example: asc ? '例如 12 → 25 → 40。' : '例如 40 → 25 → 12。',
      why: '先確定方向，再逐對比較大小。',
      mistakes: { wrong: '看清楚題目是「由小至大」還是「由大至小」！' },
      choices: [['edge', asc ? '最小的數' : '最大的數'], ['wrong', asc ? '最大的數' : '最小的數']],
    },
    step2,
  ], '排好後由左至右重讀一遍，確認每個數都符合方向。', {
    asc,
    mode,
    diagramNote: asc ? '最小 → 較小 → 較大 → 最大' : '最大 → 較大 → 較小 → 最小',
  });
}

function buildSmartMatchPlan(q, text) {
  const all = (q.pairs || []).flat().join(' ');
  if (/小時|分鐘|幾時|幾分|上午|下午|晚上|整時|半時|報時|:\d\d|時正|時半|大月|小月|平年|閏年|早上|中午/.test(all + text)) {
    return conceptPlan(text, 'match-equiv', [
      {
        ask: '配對 12 小時制與 24 小時制（或鐘面時間）時，下午時間要怎樣換算？',
        accept: 'add12',
        tip: '上午小時不變；下午 1 時至 11 時把小時加 12，分鐘保持不變。',
        example: '例如下午 2 時 15 分 ＝ 14:15。',
        why: '先統一報時制，再逐項找出對應時間。',
        mistakes: { same: '下午時間要將小時加 12，不能照抄！' },
        choices: [['add12', '下午小時加 12，分鐘不變'], ['same', '上下午都不加 12，直接照抄']],
      },
    ], '逐一把左邊時間換算，再配對右邊相等的時間。', {
      banner: '時間等值配對', leftTitle: '左邊時間', rightTitle: '右邊等值',
      bridgeLabel: '換算小時／分鐘', exLeft: '下午 2:15', exMid: '2 + 12 ＝ 14', exRight: '14:15',
    });
  }
  if (/公里|米|厘米|毫米|公斤|克|公升|毫升|立方厘米/.test(all + text)) {
    return conceptPlan(text, 'match-equiv', [
      {
        ask: '配對不同單位的量度時，關鍵要記得甚麼？',
        accept: 'rate',
        tip: '記準進率（1 km = 1000 m、1 m = 100 cm、1 cm = 10 mm、1 kg = 1000 g、1 L = 1000 mL），統一單位再配對。',
        example: '例如 1.5 米 ＝ 1.5 × 100 ＝ 150 厘米。',
        why: '大單位換小單位乘進率，小單位換大單位除進率。',
        mistakes: { ten: '不是所有單位進率都是 10！要按長度、重量或容量核對進率。' },
        choices: [['rate', '按對應進率（10、100 或 1000）換算成同單位'], ['ten', '所有單位一律乘以 10']],
      },
    ], '把左邊逐個換算成右邊的單位，再配對。', {
      banner: '單位換算配對', leftTitle: '原單位', rightTitle: '等值量',
      bridgeLabel: '乘／除進率', exLeft: '1.5 米', exMid: '× 100', exRight: '150 厘米',
    });
  }
  if (/%/.test(all)) {
    return conceptPlan(text, 'match-equiv', [
      {
        ask: '把百分數與小數或分數配對時，可以怎樣換算？',
        accept: 'pct',
        tip: '百分數化成小數除以 100（小數點左移 2 位）；分數化成百分數先乘 100%（或化成分母 100）。',
        example: '例如 3/5 ＝ 60/100 ＝ 60% ＝ 0.6。',
        why: '統一化成百分數或小數，等值關係一目了然。',
        mistakes: { direct: '0.5 是 50%，不是 5%！必須乘或除以 100。' },
        choices: [['pct', '利用 ×100% 或 ÷100 統一形式再配對'], ['direct', '直接去掉小數點加 %']],
      },
    ], '逐個換算左邊的數，配對右邊相等的值。', {
      banner: '百分數／分數／小數配對', leftTitle: '左邊數值', rightTitle: '右邊等值',
      bridgeLabel: '÷100 或 ×100%', exLeft: '3/5', exMid: '60/100', exRight: '60%',
    });
  }
  if (/\d+\/\d+/.test(all) && /\d+\.\d+/.test(all)) {
    return conceptPlan(text, 'match-equiv', [
      {
        ask: '把分數和小數配對時，怎樣把分數化成小數？',
        accept: 'div',
        tip: '用分子除以分母，或把分母擴分成 10、100、1000。',
        example: '例如 3/5 ＝ 3 ÷ 5 ＝ 0.6（或 6/10 ＝ 0.6）。',
        why: '分數表示分子除以分母，擴分成分母 10 或 100 更快捷。',
        mistakes: { join: '不能把分子和分母用小數點直接拼起來！例如 1/2 不是 1.2。' },
        choices: [['div', '分子 ÷ 分母（或擴分成分母 10、100）'], ['join', '把分子和分母用小數點拼在一起']],
      },
    ], '逐個把左邊分數化成小數，再配對右邊。', {
      banner: '分數與小數配對', leftTitle: '分數', rightTitle: '小數',
      bridgeLabel: '分子 ÷ 分母', exLeft: '3/5', exMid: '6/10 ＝ 3 ÷ 5', exRight: '0.6',
    });
  }
  if (/[+−\-×÷]/.test(all)) {
    return conceptPlan(text, 'match-equiv', [
      {
        ask: '把算式和計算結果配對時，要特別留意甚麼？',
        accept: 'order',
        tip: '留意運算次序（先括號，再乘除，後加減），算準每一條再找右邊等值答案。',
        example: '例如 4 + 3 × 2 要先算 3 × 2 = 6，再加 4 得 10。',
        why: '逐題算出準確結果，就能一對一配齊。',
        mistakes: { guess: '不要只看第一個數估計，要按運算次序計算！' },
        choices: [['order', '按運算次序逐條算準結果再配對'], ['guess', '只看開頭數字大概猜配對']],
      },
    ], '逐一算出左邊算式的值，再連到右邊對應答案。', {
      banner: '算式與答案配對', leftTitle: '算式', rightTitle: '結果',
      bridgeLabel: '按次序計算', exLeft: '4 + 3 × 2', exMid: '先算 3 × 2 = 6', exRight: '10',
    });
  }
  if (/[a-z]/.test(all) && /代數|未知|方程|元|歲|倍|多|少/.test(all + text)) {
    return conceptPlan(text, 'match-equiv', [
      {
        ask: '把文字句子配對到代數式時，要怎樣翻譯關鍵字？',
        accept: 'kw',
        tip: '「多／加」用 ＋、「少／減」用 −、「倍／每件」用乘法（省略乘號，如 3x）、「平分」用 ÷。',
        example: '例如「比 y 多 5」是 y + 5；「4 枝每枝 y 元」是 4y。',
        why: '認清加減乘除對應的字眼，就能準確配對代數式。',
        mistakes: { swap: '小心減法次序：「比 x 少 3」是 x − 3，不是 3 − x！' },
        choices: [['kw', '看關鍵字分辨 ＋、−、×、÷ 及先後次序'], ['swap', '看到數字就一律跟字母相加']],
      },
    ], '逐句核對運算符號和次序，完成配對。', {
      banner: '文字與代數式配對', leftTitle: '文字描述', rightTitle: '代數式',
      bridgeLabel: '轉成運算符號', exLeft: 'y 的 3 倍多 2', exMid: '先乘 3 再加 2', exRight: '3y + 2',
    });
  }
  if (/對稱/.test(text + all)) {
    return conceptPlan(text, 'symmetry', [
      {
        ask: '配對各圖形與對稱軸數目時，怎樣檢驗一條線是不是對稱軸？',
        accept: 'fold',
        tip: '想像沿那條直線把圖形對摺，兩邊的邊和角必須完全重合才算一條對稱軸。',
        example: '例如非正方形的長方形有 2 條，正方形有 4 條，等邊三角形有 3 條。',
        why: '逐個圖形試沿中線和對角線對摺，數清能完全重合的摺線數。',
        mistakes: { diag: '非正方形的長方形沿對角線對摺不能完全重合，只有 2 條對稱軸！' },
        choices: [['fold', '沿直線對摺，檢查兩邊能否完全重合'], ['diag', '任何能平分面積的直線都是對稱軸']],
      },
    ], '逐個圖形數出對稱軸數目，再與右邊配對。');
  }
  if (/方向|東北|東南|西南|西北|向右轉|向左轉|相反的方向/.test(text + all) && !/算式|小數|分數|位置詞/.test(text)) {
    const eight = /東北|東南|西南|西北/.test(all + text);
    return conceptPlan(text, 'compass', [
      {
        ask: '配對方向或轉向結果時，要先畫出甚麼來幫忙判斷？',
        accept: 'map',
        tip: '先畫出「上北、下南、左西、右東」的方向標，再看相反方向或順／逆時針轉向。',
        example: eight ? '例如東北的相反方向是西南（東對西、北對南）。' : '例如面向北方時，右邊是東方、左邊是西方。',
        why: '有方向標對照，轉向和相反方向就不會搞混。',
        mistakes: { guess: '不要靠記憶猜方向，先按上北下南左西右東畫出方向標！' },
        choices: [['map', '畫出上北、下南、左西、右東的方向標核對'], ['guess', '直接按記憶猜測']],
      },
    ], '對照方向標逐項配對。', { eight });
  }
  if (/周界|圓周|面積|體積|容積|速率/.test(text + all)) {
    return conceptPlan(text, 'match-equiv', [
      {
        ask: '配對圖形／行程與計算結果時，第一步要核對甚麼？',
        accept: 'formula',
        tip: '先看清題目求周界、面積、體積還是速率，套用對應公式逐項計算。',
        example: '例如長方形周界 ＝ (長 ＋ 闊) × 2，面積 ＝ 長 × 闊，別把兩者混淆！',
        why: '認清公式與單位後逐項算出數值，就能準確配對。',
        mistakes: { mix: '切勿把周界與面積（或半徑與直徑）的公式用錯！' },
        choices: [['formula', '先確認正確公式與單位，逐項算出數值再配對'], ['mix', '把題目看到的兩個數字一律相乘']],
      },
    ], '逐一算出左邊每項的值，配對右邊相等的答案。', {
      banner: '公式計算配對', leftTitle: '左邊條件', rightTitle: '右邊結果',
      bridgeLabel: '代入公式計算', exLeft: '長 5、闊 3（面積）', exMid: '5 × 3', exRight: '15 平方厘米',
    });
  }
  if (/正方|長方|菱形|梯形|平行四邊|三角形|圓形|圓柱|圓錐|角柱|角錐|球/.test(all)) {
    const solid = /圓柱|圓錐|角柱|角錐|球|正方體|長方體/.test(all);
    return conceptPlan(text, solid ? 'solid' : 'quad', [
      solid
        ? {
            ask: '配對立體圖形與特徵時，先檢查哪兩點？',
            accept: 'feat',
            tip: '先看是柱體、錐體還是球體（有無尖頂、底面形狀、平面或曲面數目）。',
            example: '例如圓柱有 2 個圓形平面和 1 個曲面；圓錐有尖頂和 1 個圓形底面。',
            why: '底面形狀和面數特徵可以清楚區分各立體。',
            mistakes: { color: '大小和擺放方向不影響分類，要看底面、側面和尖頂！' },
            choices: [['feat', '檢查底面形狀、側面是平面還是曲面、有無尖頂'], ['color', '只看立體有多高']],
          }
        : {
            ask: '配對平面圖形與性質時，要同時核對哪兩方面？',
            accept: 'both',
            tip: '同時檢查邊的特徵（邊數、對邊平行、邊長是否相等）和角的特徵（有沒有直角）。',
            example: '例如正方形四邊等長且有四個直角；菱形四邊等長但不必有直角。',
            why: '邊和角合起來才能準確區分每種圖形。',
            mistakes: { one: '只看邊長會混淆正方形和菱形，要同時核對邊和角！' },
            choices: [['both', '同時核對邊長／平行關係和角的特徵'], ['one', '只看其中一項條件就配對']],
          },
    ], '逐一核對左邊每個圖形的特徵，再與右邊配對。');
  }
  return conceptPlan(text, 'match-equiv', [
    {
      ask: '做數學配對題時，怎樣避免配錯？',
      accept: 'check',
      tip: '逐一算出或確認左邊每一項的數值或意思，再在右邊找出完全相等的一項。',
      example: '把最有把握的先配好，最後再逐對核對一次。',
      why: '逐項驗證可確保每一對都一對一準確對應。',
      mistakes: { rush: '不要憑字面相似亂配，要核對數學意義是否相等！' },
      choices: [['check', '逐一算出或驗證左邊的意思，再配對右邊'], ['rush', '只看外觀相似就直接配對']],
    },
  ], '由左至右逐對檢查，確保全部配對正確。', {
    banner: '數學等值配對', leftTitle: '左邊項目', rightTitle: '右邊對應',
    bridgeLabel: '逐項驗證', exLeft: '3 個十', exMid: '3 × 10', exRight: '30',
  });
}

function buildSmartSortPlan(q, text) {
  const bins = (q.groups || []).map(g => g.name);
  const all = (q.groups || []).flatMap(g => [g.name, ...g.items]).join(' ');
  if (/[+−\-×÷]/.test(all) && /大於|小於|等於|以上|以下|雙數|單數|偶數|奇數/.test(bins.join(' '))) {
    return conceptPlan(text, 'sort-calc', [
      {
        ask: '把算式按結果分類時，怎樣做既準又快？',
        accept: 'calc',
        tip: '先讀清每個分類框的分界數或條件，再估算或算出每張算式卡的結果。',
        example: '例如分「大於 100」和「小於 100」：先看大概大小，接近 100 的仔細算準。',
        why: '算出結果後對照分界條件，每張卡只屬於一組。',
        mistakes: { first: '不能只看第一個數字決定，整條算式的運算結果才決定分類！' },
        choices: [['calc', '看清分界條件，算出（或估算接近時精算）每張卡的結果'], ['first', '只看算式開頭第一個數字分類']],
      },
    ], '把每張算式算準後放進對應分類框，再檢查一次。', {
      banner: '算式結果分類', bins, exText: '接近分界線的算式要先算準再分類！',
    });
  }
  if (/單數|雙數|奇數|偶數/.test(bins.join(' '))) {
    return conceptPlan(text, 'prime', [
      {
        ask: '怎樣快速判斷一個整數是雙數（偶數）還是單數（奇數）？',
        accept: 'ones',
        tip: '看最右邊的個位數字：0、2、4、6、8 是偶數；1、3、5、7、9 是奇數。',
        example: '例如 346 個位是 6（偶數），529 個位是 9（奇數）。',
        why: '只有個位數字決定整數能否被 2 整除。',
        mistakes: { high: '不要看最高位！例如 21 十位是 2 但個位是 1，所以 21 是單數！' },
        choices: [['ones', '看個位：0,2,4,6,8 是雙數，1,3,5,7,9 是單數'], ['high', '看最左邊第一位數字']],
      },
    ], '逐張檢查個位數字，放進正確的分類框。', { parity: true });
  }
  if (/質數|合成數/.test(bins.join(' '))) {
    return conceptPlan(text, 'prime', [
      {
        ask: '分類「質數」和「合成數」時，怎樣檢驗每張數卡？',
        accept: 'two',
        tip: '找這張卡的因數：大於 1 且只有 1 和自己 2 個因數是質數；有 3 個或以上因數是合成數。',
        example: '例如 13 只有 1 和 13（質數）；15 有 1, 3, 5, 15（合成數）。',
        why: '試除以 2、3、5、7 看有沒有能整除它的因數。',
        mistakes: { odd: '單數不一定是質數！例如 9 和 15 能被 3 整除，是合成數。' },
        choices: [['two', '試找因數：剛好 2 個因數是質數，多於 2 個是合成數'], ['odd', '單數全放質數，雙數全放合成數']],
      },
    ], '逐張試除 2、3、5、7 檢查有沒有其他因數，再分類。');
  }
  if (/真分數|假分數|帶分數/.test(bins.join(' '))) {
    return conceptPlan(text, 'frac-benchmark', [
      {
        ask: '怎樣分辨真分數、假分數和帶分數？',
        accept: 'def',
        tip: '真分數分子＜分母（小於 1）；假分數分子≥分母（大於或等於 1）；帶分數由整數和真分數組成。',
        example: '例如 3/5 是真分數，7/5 是假分數，1 2/5 是帶分數。',
        why: '看有沒有整數部分，再比較分子與分母的大小。',
        mistakes: { rev: '注意分子等於分母（如 4/4）也屬於假分數！' },
        choices: [['def', '真分數分子＜分母；假分數分子≥分母；帶分數含整數和真分數'], ['rev', '分子大於分母的是真分數']],
      },
    ], '逐張比較分子和分母（及有沒有整數部分），放進對應類別。', { target: '1' });
  }
  if (/大於\s*1\/2|小於\s*1\/2/.test(bins.join(' '))) {
    return conceptPlan(text, 'frac-benchmark', [
      {
        ask: '怎樣快速判斷一個分數大於還是小於 1/2？',
        accept: 'half',
        tip: '把分子乘 2，跟分母比較：大於分母就大於 1/2，小於分母就小於 1/2。',
        example: '例如 5/8：5×2=10＞8（大於 1/2）；3/8：3×2=6＜8（小於 1/2）。',
        why: '分母的一半剛好等於 1/2。',
        mistakes: { den: '不能只看分母大小，要把分子的兩倍和分母比較！' },
        choices: [['half', '把「分子 × 2」和「分母」比較'], ['den', '分母大於 2 就大於 1/2']],
      },
    ], '逐張卡用「分子 × 2 與分母比較」的方法分類。', { target: '1/2' });
  }
  if (/倍數|因數/.test(bins.join(' ') + text)) {
    const mDiv = (bins.join(' ') + ' ' + text).match(/(\d+)\s*的倍數/);
    const d = mDiv ? Number(mDiv[1]) : 0;
    if (d >= 2 && d <= 100) {
      return conceptPlan(text, 'factor', [
        {
          ask: `怎樣判斷一張卡是不是 ${d} 的倍數？`,
          accept: 'div',
          tip: `用這個數除以 ${d}，沒有餘數（整除）才是 ${d} 的倍數。`,
          example: d === 5 ? '5 的倍數個位一定是 0 或 5。' : d === 2 ? '2 的倍數個位一定是 0,2,4,6,8。' : d === 3 ? '3 的倍數各位數字之和可被 3 整除。' : `例如 ${d * 2} ÷ ${d} = 2（無餘數）。`,
          why: '倍數一定能被指定的數整除。',
          mistakes: { guess: `不要靠猜測，逐張檢查能否被 ${d} 整除！` },
          choices: [['div', `檢查能否被 ${d} 整除（餘數為 0）`], ['guess', '看哪個數字較大就放進去']],
        },
      ], `逐張檢查能否被 ${d} 整除，放進正確分類框。`, { div: d });
    }
  }
  if (/銳角|直角|鈍角/.test(bins.join(' '))) {
    return conceptPlan(text, 'angle-type', [
      {
        ask: '將角度分成銳角、直角、鈍角時，以哪個角作標準？',
        accept: 'right',
        tip: '以 90° 直角作標準：小於 90° 是銳角，等於 90° 是直角，大於 90° 且小於 180° 是鈍角。',
        example: '例如 65° 是銳角，90° 是直角，130° 是鈍角。',
        why: '與 90° 比較即可準確分辨三種角。',
        mistakes: { flip: '銳角小於 90°，鈍角大於 90°（且小於 180°）！' },
        choices: [['right', '與 90° 直角比較大小'], ['flip', '小於 90° 是鈍角，大於 90° 是銳角']],
      },
    ], '逐張角度卡與 90° 比較，放進對應類別。');
  }
  if (/周界|圓周|面積|體積|速率/.test(bins.join(' ') + text) && !/對稱/.test(text)) {
    return conceptPlan(text, 'sort-calc', [
      {
        ask: '按周界、面積、體積或速率分類時，怎樣檢驗每張卡片？',
        accept: 'rule',
        tip: '讀清每個分類框的量度概念或數值條件，必要時先用公式算出結果再放進正確類別。',
        example: '「圍住外邊一圈」是周界，「鋪滿整個表面」是面積，「佔據三維空間」是體積。',
        why: '先分清概念或算出數值，每張卡都會有明確歸屬。',
        mistakes: { guess: '不要只看字面長度，要核對是求邊線、表面、空間還是算出具體數值！' },
        choices: [['rule', '核對每個分類框的條件或先代入公式計算'], ['guess', '把卡片平均分成兩堆']],
      },
    ], '逐張卡片核對條件並放進對應分類框。', {
      banner: '度量概念與數值分類', bins, exText: '看清「圍外圈（周界）」與「鋪表面（面積）」或先算準數值！',
    });
  }
  if (/柱體|錐體|球體|平面|曲面|正方|長方|四邊形|三角形|多邊形|對稱/.test(bins.join(' ') + all)) {
    const isSolid = /柱體|錐體|球體|圓柱|圓錐|角柱|角錐/.test(bins.join(' ') + all);
    const isSym = /對稱/.test(bins.join(' ') + text);
    if (isSym) {
      return conceptPlan(text, 'symmetry', [
        {
          ask: '怎樣判斷一個圖形是否軸對稱（或有幾條對稱軸）？',
          accept: 'fold',
          tip: '想像沿一條直線對摺，如果兩邊的邊和角完全重合，這條線就是對稱軸。',
          example: '例如長方形（非正方形）沿直中線、橫中線對摺重合，但沿對角線不重合。',
          why: '對摺後必須完全重疊才算對稱軸。',
          mistakes: { area: '兩邊面積相等不一定能對摺重合！例如一般平行四邊形沒有對稱軸。' },
          choices: [['fold', '想像沿直線對摺，看兩邊能否完全重合'], ['area', '只要能平分成面積相等的兩半就可以']],
        },
      ], '逐個圖形試沿不同直線對摺，再放進對應分類框。');
    }
    return conceptPlan(text, isSolid ? 'solid' : 'quad', [
      isSolid
        ? {
            ask: '分類立體圖形時，要觀察哪幾個特徵？',
            accept: 'feat',
            tip: '柱體有上下兩個相同的底面；錐體只有一個底面和一個尖頂；球體全是曲面。',
            example: '例如直身罐頭是圓柱（柱體），雪糕筒是圓錐（錐體），籃球是球體。',
            why: '分清柱體、錐體和球體的構造特徵。',
            mistakes: { size: '立體的分類與大小無關，要看底面、側面和有沒有尖頂！' },
            choices: [['feat', '觀察底面個數、有無尖頂及平面／曲面'], ['size', '按物件原本的大小分類']],
          }
        : {
            ask: '分類平面圖形時，要檢查哪一項特徵？',
            accept: 'prop',
            tip: '對照每個分類框的名稱，數清邊數、檢查邊長是否相等、對邊是否平行或有沒有直角。',
            example: '例如四邊形有 4 條直邊，三角形有 3 條直邊。',
            why: '按題目分類框指定的幾何條件逐一核對。',
            mistakes: { rot: '圖形轉斜了仍屬同一種圖形，要檢查邊和角的性質！' },
            choices: [['prop', '對照組名，逐一數邊或核對邊與角的性質'], ['rot', '看圖形有沒有擺正來分類']],
          },
    ], '逐張卡片核對幾何特徵後，放進正確的分類框。');
  }
  if (/長度|重量|容量|時間|面積|體積/.test(bins.join(' '))) {
    return conceptPlan(text, 'choose-unit', [
      {
        ask: '將各種量度單位按類別分類時，怎樣分辨它們量度甚麼？',
        accept: 'dim',
        tip: '毫米/厘米/米/公里量長度；克/公斤量重量；毫升/公升量容量；秒/分/時量時間。',
        example: '例如「公斤」用來量重，「公升」用來量液體容量，小心不要混淆！',
        why: '分清每組單位對應的物理量。',
        mistakes: { mix: '「公斤」是重量，「公升」是容量，「公里」是長度，名字相似但類別不同！' },
        choices: [['dim', '想一想這個單位平時用來量長度、重量、容量還是時間'], ['mix', '凡是「公」字開頭的單位都放同一類']],
      },
    ], '逐張核對每個單位量度的物理量，放進對應類別。', { dim: 'length' });
  }
  return conceptPlan(text, 'sort-calc', [
    {
      ask: '把卡片分成不同組別前，第一步要先做甚麼？',
      accept: 'rule',
      tip: `先讀清楚每個分類框的條件（${bins.join('、')}），再把每張卡片逐一檢驗。`,
      example: '每張卡片只能符合其中一個分類框的條件，放入後再核對一遍。',
      why: '按每個分類框的明確條件逐一檢驗才不會放錯。',
      mistakes: { order: '卡片在下方排列的次序是打亂的，不能按位置分組！' },
      choices: [['rule', '讀清每個分類框的條件，再逐張卡核對'], ['order', '按卡片原本排在左邊還是右邊分組']],
    },
  ], '全部放好後，逐個分類框檢查每一張卡是否符合組名。', {
    banner: '按條件分類', bins, exText: '逐一檢驗每張卡片是否符合該組條件！',
  });
}

function buildSmartFillPlan(q, text) {
  // Fraction <-> Decimal <-> Percentage conversion fill questions
  if (/百分數/.test(text) && /小數|分數/.test(text)) {
    const toFrac = /分數/.test(text);
    return conceptPlan(text, 'match-equiv', [
      {
        ask: toFrac ? '把百分數化成最簡分數，第一步怎樣寫？' : '把百分數化成小數，小數點應怎樣移動？',
        accept: 'step',
        tip: toFrac ? '先寫成分母 100 的分數，再用公因數約成最簡分數。' : '去掉 % 號並除以 100，即小數點向左移 2 位（位數不足補 0）。',
        example: toFrac ? '例如 20% ＝ 20/100 ＝ 1/5。' : '例如 45% ＝ 0.45，6% ＝ 0.06。',
        why: '百分數的「%」就代表「除以 100」。',
        mistakes: { wrong: toFrac ? '分母是 100（不是 10），寫出後記得約成最簡分數！' : '除以 100 是向左移 2 位，不是向右移！' },
        choices: toFrac
          ? [['step', '先寫成分母 100 的分數，再約簡'], ['wrong', '直接寫成分母 10 的分數']]
          : [['step', '去掉 % 並把小數點向左移 2 位'], ['wrong', '把小數點向右移 2 位']],
      },
    ], '按換算步驟計算後，填上正確答案。', {
      banner: '百分數換算', leftTitle: '百分數', rightTitle: toFrac ? '最簡分數' : '小數',
      bridgeLabel: toFrac ? '寫成 /100 再約簡' : '÷ 100（左移 2 位）',
      exLeft: '20%', exMid: '20 ÷ 100', exRight: toFrac ? '1/5' : '0.2',
    });
  }
  if (/小數/.test(text) && /分數/.test(text)) {
    const toFrac = /化成.*分數/.test(text);
    return conceptPlan(text, 'match-equiv', [
      {
        ask: toFrac ? '把小數化成最簡分數，怎樣決定分母是 10、100 還是 1000？' : '把分數化成小數，可以用哪種運算？',
        accept: 'step',
        tip: toFrac ? '一位小數用 10、兩位小數用 100、三位小數用 1000 作分母，再約成最簡分數。' : '用分子除以分母，即可化成小數。',
        example: toFrac ? '例如 0.25 ＝ 25/100 ＝ 1/4。' : '例如 3/4 ＝ 3 ÷ 4 ＝ 0.75。',
        why: '按小數位數先寫成十進分數，約分就得最簡分數。',
        mistakes: { wrong: toFrac ? '一位小數分母是 10，兩位是 100，三位是 1000，不可一律用 10！' : '是分子除以分母，不是分母除以分子！' },
        choices: toFrac
          ? [['step', '按小數位數寫成分母 10/100/1000，再約簡'], ['wrong', '不論幾位小數，分母一律寫 10']]
          : [['step', '分子 ÷ 分母'], ['wrong', '分母 ÷ 分子']],
      },
    ], '按步驟換算並約簡，填上答案。', {
      banner: '小數與分數互化', leftTitle: '小數', rightTitle: '最簡分數',
      bridgeLabel: '寫成 /10、/100、/1000 約簡',
      exLeft: '0.25', exMid: '25/100', exRight: '1/4',
    });
  }
  return null;
}

function buildSmartCalcPlan(q, text) {
  // 1. Time / elapsed / minutes-seconds word problems
  if (/分鐘|小時|秒|:\d\d/.test(text)) {
    const isElapsed = /:\d\d/.test(text) || /經過|播放至|至|到達/.test(text);
    const isSec = /秒/.test(text);
    return conceptPlan(text, 'time-calc', [
      {
        ask: isElapsed ? '計算兩段時間之間經過了多少分鐘，怎樣算最不容易錯？' : (isSec ? '把分鐘換算成秒，進率是多少？' : '把小時換算成分鐘，進率是多少？'),
        accept: 'rate',
        tip: isElapsed ? '先算從開始時間到下一個整點過了幾分鐘，再加上餘下的時間（1 小時 ＝ 60 分鐘）。' : '記住時間是 60 進制：1 小時 ＝ 60 分鐘，1 分鐘 ＝ 60 秒。',
        example: isElapsed ? '例如 09:40 至 10:15：20 分 ＋ 15 分 ＝ 35 分鐘。' : (isSec ? '例如 2 分 10 秒 ＝ 2 × 60 ＋ 10 ＝ 130 秒。' : '例如 1 小時 25 分 ＝ 60 ＋ 25 ＝ 85 分鐘。'),
        why: '先統一時間單位（60 進制），再按題意加減。',
        mistakes: { wrong: '時間不是 100 進制，1 小時 ＝ 60 分鐘、1 分鐘 ＝ 60 秒！' },
        choices: isElapsed
          ? [['rate', '按 1 小時 ＝ 60 分鐘分段計算經過時間'], ['wrong', '當作 100 進制直接相減']]
          : [['rate', isSec ? '1 分鐘 ＝ 60 秒' : '1 小時 ＝ 60 分鐘'], ['wrong', isSec ? '1 分鐘 ＝ 100 秒' : '1 小時 ＝ 100 分鐘']],
      },
    ], '統一時間單位後列式計算答案。', { mode: 'elapsed' });
  }
  // 2. Fraction arithmetic word problems (e.g. "一個薄餅平均分成 8 份，小明吃了 3/8 個，妹妹吃了 2/8 個...")
  if (/\d+\/\d+/.test(text) && /[+−-]/.test(q.expression || '')) {
    const fracs = text.match(/\d+\/\d+/g) || [];
    if (fracs.length >= 2) {
      const [m, d] = fracs[0].split('/').map(Number);
      const [n, e] = fracs[1].split('/').map(Number);
      const op = /-/.test(q.expression || '') && !/\+/.test(q.expression || '') ? '-' : '+';
      const g = (a, b) => (b ? g(b, a % b) : a);
      const common = (d * e) / g(d, e);
      if (d >= m && m > 0 && e >= n && n > 0 && common <= 120) {
        return {
          version: 2,
          kind: 'fractions',
          text,
          givens: [],
          unknown: {},
          relation: { m, d, n, e, common, op, expression: `${fracs[0]}${op}${fracs[1]}` },
        };
      }
    }
  }
  // 2b. Fraction division word problems (e.g. "把 3 公升果汁平均倒進每個容量為 3/8 公升的杯子...")
  if (/\d+\/\d+/.test(text) && /÷/.test(q.expression || '')) {
    return conceptPlan(text, 'format', [
      {
        ask: '這道分數應用題要算平分或包含幾份，用甚麼運算？怎樣算分數除法？',
        accept: 'div',
        tip: '平均分或求「可分成幾段／倒滿幾杯」用除法；除以分數等於「乘以它的倒數」。',
        example: '例如 2 ÷ (1/4) ＝ 2 × 4 ＝ 8。',
        why: '把分數除法轉成乘以倒數，先約簡再相乘。',
        mistakes: { mul: '求平均每份或包含幾份要用除法，不是直接把兩數相乘！' },
        choices: [['div', '用除法，除以分數等於乘以它的倒數'], ['mul', '直接把兩個分數的分子相加']],
      },
    ], '寫出分數除法算式，轉成乘以倒數後約簡計算。', {
      banner: '分數除法應用題', diagramNote: '總量 ÷ 每份量（或份數）＝ 總量 × 倒數',
    });
  }
  // 3. Percentage word problems (when multi-number or part/decrease phrasing didn't hit 2-given percent)
  if (/%|％/.test(text)) {
    const isDec = /減少|減去|餘下|還剩/.test(text);
    const isInc = /增加|加上|加價/.test(text);
    return conceptPlan(text, 'format', [
      {
        ask: isDec ? '求「減少了某百分數後餘下多少」，先算出甚麼？' : isInc ? '求「增加了某百分數後變成多少」，先算出甚麼？' : '求「整體的百分之幾是多少」，應該用甚麼運算？',
        accept: 'pct',
        tip: isDec ? '先算出減少了的數量（原量 × 百分數），再用原量減去它（或直接乘 (1 − 百分數)）。' : '把「整體 × 百分數」（百分數化成分數或小數）即可求出部分數量。',
        example: isDec ? '例如 100 減少 20%：100 × 20% ＝ 20，餘下 100 − 20 ＝ 80。' : '例如 50 的 20% ＝ 50 × 0.2 ＝ 10。',
        why: '找準作為 100% 的「原量（整體）」，再按增減方向計算。',
        mistakes: { wrong: '百分數不能直接與整數加減，必須先乘以對應的原量！' },
        choices: [['pct', isDec ? '先算原量 × 百分數，再從原量減去' : '把整體乘以百分數'], ['wrong', '直接把兩個數字相加或相減']],
      },
    ], '找準題目中的原量與百分數，列式計算答案。', {
      banner: '百分數應用題', diagramNote: isDec ? '餘下 ＝ 原量 − 原量 × 百分數' : '部分 ＝ 整體 × 百分數',
    });
  }
  // 4. Two-item shopping / multi-step mixed calc (e.g. "一盒顏料 36 元，一枝畫筆 14 元。買 2 盒顏料和 1 枝畫筆共要付多少元？")
  if (/[×*]/.test(q.expression || '') && /[+−-]/.test(q.expression || '')) {
    const hasSub = /[-−]/.test(q.expression || '');
    return conceptPlan(text, 'format', [
      {
        ask: '這道兩步應用題應該先算哪一步，再算哪一步？',
        accept: 'step',
        tip: hasSub ? '先用乘法算出多件貨品的總價，再用所付金額減去總價求出找回金額。' : '先用乘法算出多件相同貨品的價錢，再加上另一件貨品的價錢。',
        example: hasSub ? '例如付 100 元買 3 件每件 20 元：先算 3 × 20 ＝ 60，再算 100 − 60。' : '例如買 2 件 10 元和 1 件 5 元：先算 2 × 10 ＝ 20，再加 5。',
        why: '先乘除、後加減，把兩步分清就不容易出錯。',
        mistakes: { addFirst: '未算多件貨品的總價前，不能把單價和數量直接加減！' },
        choices: [['step', hasSub ? '先用乘法算總價，再用付款減去總價' : '先用乘法算多件貨品價錢，再加上另一項'], ['addFirst', '先把所有出現的數字加起來']],
      },
    ], '按「先乘後加減」列出兩步算式並計算答案。', {
      banner: '兩步混合應用題', diagramNote: hasSub ? '第一步：單價 × 數量 ｜ 第二步：付款 − 總價' : '第一步：單價 × 數量 ｜ 第二步：加上另一項',
    });
  }
  // 5. Decimal division grouping ("把 4.5 公升果汁每 0.3 公升倒滿一杯...")
  if (/÷/.test(q.expression || '') && /\d+\.\d+/.test(text)) {
    return conceptPlan(text, 'format', [
      {
        ask: '求總量可以分成多少個相同的小份，用甚麼運算？除數是小數時怎樣計算？',
        accept: 'div',
        tip: '用「總量 ÷ 每份量」；把被除數和除數同時乘 10（或 100），使除數變成整數再除。',
        example: '例如 2.4 ÷ 0.4 ＝ 24 ÷ 4 ＝ 6。',
        why: '被除數和除數同時擴大相同倍數，商保持不變。',
        mistakes: { mul: '求可分成多少份要用除法，不是乘法！' },
        choices: [['div', '總量 ÷ 每份量，同乘 10 化成整數除法'], ['mul', '把總量乘以每份量']],
      },
    ], '列出小數除法算式，把除數化成整數後算出答案。', {
      banner: '小數除法應用題', diagramNote: '總量 ÷ 每份量（同乘 10 化整除）',
    });
  }
  return null;
}

async function createHintBuilder() {
  const { understand } = await import('../../shared/rescue/understand.js');
  const { prepareStored, renderBoard, questionHash, questionContentHash } = await import('../../shared/rescue/guide.js');

  function buildForQuestion(rawQuestion, hintSpec = null) {
    const cleaned = core.clean(rawQuestion);
    if (!cleaned) throw new Error(`core.clean failed for ${rawQuestion.bankId || rawQuestion.prompt}`);
    const text = questionDisplayText(cleaned);
    const verify = makeVerify(cleaned);
    let plan = null;

    // 1. Explicit hintSpec always wins when supplied by the question author
    if (hintSpec) {
      plan = buildFromSpec(cleaned, text, hintSpec);
    }

    // 2. Structured interactive types (order, match, sort) use our content-aware builders FIRST
    //    so they inspect actual items/pairs/groups and never fall into generic categories or false keywords
    if (!plan && cleaned.type === 'order') plan = buildSmartOrderPlan(cleaned, text);
    if (!plan && cleaned.type === 'match') plan = buildSmartMatchPlan(cleaned, text);
    if (!plan && cleaned.type === 'sort') plan = buildSmartSortPlan(cleaned, text);

    // 3. Otherwise use the deterministic local rule engine (great for calc, tool, equations, conversions, word problems)
    if (!plan) {
      const input = {
        text,
        expression: cleaned.expression || '',
        verify,
        tool: cleaned.tool || '',
        exerciseKind: cleaned.type,
        question: safeMetaFor(cleaned),
      };
      const local = understand(input, core);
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

    // 4. Structured type smart builders (fill, calc) if not already matched
    if (!plan && cleaned.type === 'fill') plan = buildSmartFillPlan(cleaned, text);
    if (!plan && cleaned.type === 'calc') plan = buildSmartCalcPlan(cleaned, text);

    if (!plan) {
      throw new Error(`No pre-built interactive hint plan generated for [${cleaned.bankId}] (${cleaned.type}): ${text}`);
    }

    // Verify by actually instantiating Session and rendering every single step's SVG board!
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

    if (!session || !Array.isArray(session.plan.steps) || !session.plan.steps.length) {
      throw new Error(`Failed to instantiate Session from rescuePlan for [${cleaned.bankId}]: ${text}`);
    }
    if (session.plan.kind === 'organizer') {
      throw new Error(`Forbidden organizer fallback for [${cleaned.bankId}]: ${text}`);
    }

    // Walk every step and verify board HTML renders cleanly without NaN / undefined
    let guard = 0;
    while (guard < 40) {
      const html = renderBoard(session);
      if (typeof html !== 'string' || /\bNaN\b|\bundefined\b/.test(html)) {
        throw new Error(`Broken board rendering on step ${session.index} for [${cleaned.bankId}] (${session.plan.kind}): ${html.slice(0, 200)}`);
      }
      if (session.finished) break;
      const s = session.step;
      const acc = session.acceptable;
      let ok = false;
      if (s.task === 'collect') {
        for (const id of acc) ok = session.attempt(id);
      } else if (s.task === 'build') {
        session.state.tokens = [Array.isArray(acc) ? acc[0] : acc];
        ok = session.attempt();
      } else if (s.task === 'balance') {
        ok = session.attempt([acc, acc]);
      } else if (s.task === 'divide') {
        ok = session.attempt(acc);
      } else {
        ok = session.attempt(Array.isArray(acc) ? acc[0] : acc);
      }
      if (!ok) {
        throw new Error(`Step ${session.index} (${s.task}: ${s.ask}) could not be completed for [${cleaned.bankId}]`);
      }
      guard++;
    }
    if (!session.finished) {
      throw new Error(`Session did not reach finished state within 40 steps for [${cleaned.bankId}]`);
    }

    return {
      cleaned,
      contentHash: questionContentHash(cleaned),
      rescuePlan,
      planKind: session.plan.kind,
      stepCount: session.plan.steps.length,
    };
  }

  return { buildForQuestion, questionHash, questionContentHash, conceptPlan };
}

module.exports = { createHintBuilder, conceptPlan, questionDisplayText, makeVerify };
