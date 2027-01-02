'use strict';

// Authoring helpers for P1-P6 HK EDB math question bank modules.
// Guarantees exact rational/decimal arithmetic, clean schemas, unique IDs, and zero typos.

const core = require('../../online-homework-app/public/js/core.js');
const { UNIT_BY_CODE } = require('./catalog.cjs');

const gcd = (a, b) => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1;
};

function fracStr(n, d) {
  const g = gcd(n, d);
  const nn = n / g;
  const dd = d / g;
  return dd === 1 ? String(nn) : `${nn}/${dd}`;
}

function makeBankCollector(grade) {
  const items = [];
  const counters = new Map();

  function add(entry) {
    const unit = UNIT_BY_CODE[entry.unitCode];
    if (!unit) throw new Error(`Unknown EDB unitCode: ${entry.unitCode}`);
    if (unit.grade !== grade) throw new Error(`Unit ${entry.unitCode} belongs to ${unit.grade}, not ${grade}`);

    const q = { ...entry.q };
    const key = `${entry.unitCode}-${q.type.toUpperCase()}`;
    const seq = (counters.get(key) || 0) + 1;
    counters.set(key, seq);
    const bankId = `${grade}-${key}-${String(seq).padStart(3, '0')}`;

    q.bankId = bankId;
    q.unitCode = entry.unitCode;
    if (!q.id) q.id = bankId.toLowerCase();

    // Exact arithmetic auto-fill for calc if expression is provided and answer omitted
    if (q.type === 'calc' && q.expression && (q.answer === undefined || q.answer === '')) {
      const ev = core.evaluate(q.expression);
      if (!ev) throw new Error(`Cannot evaluate expression "${q.expression}" for ${bankId}`);
      q.answer = core.showNumber(ev, /\//.test(q.expression) && !/最簡小數|小數/.test(q.prompt));
    }

    const focus = [...new Set([...(entry.focus || unit.focus)])];
    const keywords = [...new Set([...(unit.keywords || []), ...(entry.keywords || [])])];

    items.push({
      bankId,
      grade,
      category: entry.category || unit.category,
      unitCode: entry.unitCode,
      unitName: unit.name,
      focus,
      keywords,
      level: entry.level || 'normal', // easy | normal | hard | ncs
      subtopic: entry.subtopic || unit.name,
      q,
      hintSpec: entry.hintSpec || null,
    });
    return bankId;
  }

  function calc(unitCode, { prompt, expression, answer, unit = '', hint, explain, level = 'normal', focus, keywords, subtopic, hintSpec, tool, major, minor }) {
    const q = { type: 'calc', prompt, expression, answer: answer !== undefined ? String(answer) : '', unit, hint, explain };
    if (tool) { q.tool = tool; q.major = major; q.minor = minor; }
    return add({ unitCode, level, focus, keywords, subtopic, q, hintSpec });
  }

  function choice(unitCode, { prompt, options, answer, hint, explain, level = 'normal', focus, keywords, subtopic, hintSpec, category }) {
    return add({ unitCode, category, level, focus, keywords, subtopic, q: { type: 'choice', prompt, options, answer, hint, explain }, hintSpec });
  }

  function multi(unitCode, { prompt, options, answers, hint, explain, level = 'normal', focus, keywords, subtopic, hintSpec, category }) {
    return add({ unitCode, category, level, focus, keywords, subtopic, q: { type: 'multi', prompt, options, answers, hint, explain }, hintSpec });
  }

  function fill(unitCode, { prompt, text, bank = true, extras = [], hint, explain, level = 'normal', focus, keywords, subtopic, hintSpec, category }) {
    return add({ unitCode, category, level, focus, keywords, subtopic, q: { type: 'fill', prompt, text, bank, extras, hint, explain }, hintSpec });
  }

  function order(unitCode, { prompt, items: orderItems, layout = 'steps', hint, explain, level = 'normal', focus, keywords, subtopic, hintSpec, category }) {
    return add({ unitCode, category, level, focus, keywords, subtopic, q: { type: 'order', prompt, items: orderItems, layout, hint, explain }, hintSpec });
  }

  function match(unitCode, { prompt, pairs, hint, explain, level = 'normal', focus, keywords, subtopic, hintSpec, category }) {
    return add({ unitCode, category, level, focus, keywords, subtopic, q: { type: 'match', prompt, pairs, hint, explain }, hintSpec });
  }

  function sort(unitCode, { prompt, groups, hint, explain, level = 'normal', focus, keywords, subtopic, hintSpec, category }) {
    return add({ unitCode, category, level, focus, keywords, subtopic, q: { type: 'sort', prompt, groups, hint, explain }, hintSpec });
  }

  function tool(unitCode, { prompt, tool: toolName, mode, step, tick, start, unit, time, sides, from, to, parts, shape, ends, answer, chartKind, title, bars, hint, explain, level = 'normal', focus, keywords, subtopic, hintSpec, category }) {
    const q = { type: 'tool', tool: toolName, prompt, hint, explain };
    if (mode !== undefined) q.mode = mode;
    if (step !== undefined) q.step = step;
    if (tick !== undefined) q.tick = tick;
    if (start !== undefined) q.start = start;
    if (unit !== undefined) q.unit = unit;
    if (time !== undefined) q.time = time;
    if (sides !== undefined) q.sides = sides;
    if (from !== undefined) q.from = from;
    if (to !== undefined) q.to = to;
    if (parts !== undefined) q.parts = parts;
    if (shape !== undefined) q.shape = shape;
    if (ends !== undefined) q.ends = ends;
    if (answer !== undefined) q.answer = String(answer);
    if (chartKind !== undefined) q.chartKind = chartKind;
    if (title !== undefined) q.title = title;
    if (bars !== undefined) q.bars = bars;
    return add({ unitCode, category, level, focus, keywords, subtopic, q, hintSpec });
  }

  // Helper for concept hintSpec
  function cHint(visual, prompts, finalAsk, extra = {}) {
    return { kind: 'concept', visual, prompts, finalAsk, extra };
  }

  return { items, add, calc, choice, multi, fill, order, match, sort, tool, cHint };
}

// Reusable domain concept hint helpers for clean, non-leaking question-specific interactive hints
const HINTS = {
  placeValue(numStr, targetPlace) {
    return {
      kind: 'concept',
      visual: 'place',
      prompts: [
        {
          ask: '在數位表上，最右邊第一位是甚麼位？',
          accept: 'ones',
          tip: '由最右邊開始向左數：個位、十位、百位、千位、萬位……',
          example: '例如 406：個位是 6、十位是 0、百位是 4。',
          why: '由右至左對齊數位表，就能準確找到每一位數字。',
          mistakes: { left: '數位要由最右邊的個位開始向左數，不能由左邊固定數起！' },
          choices: [['ones', '最右邊是個位，再向左依次是十、百、千、萬位'], ['left', '最左邊永遠是最高數位，不必對齊個位']],
        },
      ],
      finalAsk: `看上方數位表，找出 ${numStr} 的${targetPlace}數字作答。`,
      extra: { num: String(numStr) },
    };
  },
  countStep(numStr, forward, step = 1) {
    const dir = forward ? '順數' : '倒數';
    return {
      kind: 'concept',
      visual: 'format',
      prompts: [
        {
          ask: `「${dir}」每次跳 ${step} 格，數字會變大還是變小？`,
          accept: forward ? 'up' : 'down',
          tip: forward ? `順數是由小到大，每次加 ${step}。` : `倒數是由大到小，每次減 ${step}。`,
          example: forward ? `例如由 10 開始順數（每次加 ${step}），下一個是 ${10 + step}。` : `例如由 20 開始倒數（每次減 ${step}），下一個是 ${20 - step}。`,
          why: '先確定數數方向，再加減相應步距。',
          mistakes: { [forward ? 'down' : 'up']: forward ? '順數愈數愈大，要加法！' : '倒數愈數愈小，要減法！' },
          choices: [['up', `愈數愈大（每次 ＋${step}）`], ['down', `愈數愈小（每次 −${step}）`]],
        },
      ],
      finalAsk: `從 ${numStr} 開始按方向數出答案。`,
      extra: { num: String(numStr), fwd: forward, banner: '順數與倒數', diagramNote: forward ? `順數：每次 ＋${step}` : `倒數：每次 −${step}` },
    };
  },
  parity() {
    return {
      kind: 'concept',
      visual: 'prime',
      prompts: [
        {
          ask: '怎樣快速分辨雙數（偶數）和單數（奇數）？',
          accept: 'ones',
          tip: '看最右邊的個位數字：0、2、4、6、8 是雙數；1、3、5、7、9 是單數。',
          example: '例如 18 個位是 8（雙數），15 個位是 5（單數）。',
          why: '雙數可以兩粒一對剛好配對，沒有剩餘。',
          mistakes: { first: '要看最右邊的個位數字，不要看十位或百位！' },
          choices: [['ones', '看個位：0,2,4,6,8 是雙數，1,3,5,7,9 是單數'], ['first', '看最左邊第一位數字']],
        },
      ],
      finalAsk: '檢查各數的個位數字，選出正確答案。',
      extra: { parity: true },
    };
  },
  primeCheck() {
    return {
      kind: 'concept',
      visual: 'prime',
      prompts: [
        {
          ask: '一個大於 1 的整數要符合甚麼條件才是「質數」？',
          accept: 'two',
          tip: '質數只有 1 和它自己剛好 2 個因數；有 3 個或以上因數的是合成數。',
          example: '例如 2、3、5、7、11 是質數；1 既不是質數也不是合成數。',
          why: '試用 2、3、5、7 等小質數去除，看看有沒有其他因數。',
          mistakes: { odd: '9 和 15 都是單數但能被 3 整除，所以單數不一定是質數！而且 2 是偶數質數。' },
          choices: [['two', '只有 1 和自己剛好 2 個因數'], ['odd', '只要是單數就一定是質數']],
        },
      ],
      finalAsk: '逐個選項檢查有幾個因數（注意 1 不是質數），再作答。',
    };
  },
  divisors(n, trySizes) {
    return {
      kind: 'concept',
      visual: 'divisor',
      prompts: [
        {
          ask: `要檢查一個數是不是 ${n} 的因數，怎樣分組測試？`,
          accept: 'try',
          tip: `把 ${n} 除以候選數，如果沒有餘數（整除），它就是 ${n} 的因數。`,
          example: '例如 12 ÷ 4 = 3（餘 0），4 是 12 的因數；12 ÷ 5 = 2 餘 2，5 不是因數。',
          why: '因數必須能整除原數，且不會大於原數。',
          mistakes: { other: `總數固定是 ${n}，要用 ${n} 除以候選數看有沒有餘數！` },
          choices: [['try', `用 ${n} 除以候選數，看能否整除（餘數為 0）`], ['other', `把候選數除以 ${n}`]],
        },
      ],
      finalAsk: `逐個選項用 ${n} 試除，選出所有能整除 ${n} 的數。`,
      extra: { n, trySizes },
    };
  },
  multiples(d) {
    return {
      kind: 'concept',
      visual: 'factor',
      prompts: [
        {
          ask: `怎樣判斷一個數是不是 ${d} 的倍數？`,
          accept: 'div',
          tip: `把候選數除以 ${d}，餘數為 0 就是 ${d} 的倍數（也可想 ${d}×1, ${d}×2, ${d}×3…）。`,
          example: `例如 ${d * 2} ÷ ${d} = 2（無餘數），所以 ${d * 2} 是 ${d} 的倍數。`,
          why: '倍數一定能被原數整除，且不小於原數。',
          mistakes: { small: `${d} 的倍數是由 ${d} 乘 1、2、3… 得出，必須能被 ${d} 整除！` },
          choices: [['div', `檢查候選數能否被 ${d} 整除（無餘數）`], ['small', `看哪個數比 ${d} 小`]],
        },
      ],
      finalAsk: `逐個選項檢查能否被 ${d} 整除，選出所有正確答案。`,
      extra: { div: d },
    };
  },
  hcfLcm(mode, a, b) {
    const isHcf = mode === 'hcf';
    return {
      kind: 'concept',
      visual: 'hcf-lcm',
      prompts: [
        {
          ask: isHcf ? `求 ${a} 和 ${b} 的最大公因數（HCF），第一步怎樣做？` : `求 ${a} 和 ${b} 的最小公倍數（LCM），第一步怎樣做？`,
          accept: 'list',
          tip: isHcf ? '先分別列出兩數的所有因數，找出共同擁有的最大那個。' : '先順序寫出兩數的倍數（×1, ×2, ×3…），找第一個共同出現的數。',
          example: isHcf ? '例：4 的因數 1,2,4；6 的因數 1,2,3,6 → 最大公因數是 2。' : '例：4 的倍數 4,8,12…；6 的倍數 6,12… → 最小公倍數是 12。',
          why: isHcf ? '公因數要同時能整除兩個數。' : '公倍數要同時能被兩個數整除。',
          mistakes: { wrong: isHcf ? '把兩數相乘得出的是公倍數，不是公因數！' : '把兩數相加不一定能被兩數同時整除，要列舉倍數！' },
          choices: [['list', isHcf ? '列出兩數的因數，找出共同的最大數' : '順序寫出兩數的倍數，找出共同的最小數'], ['wrong', isHcf ? '把兩個數直接相乘' : '把兩個數直接相加']],
        },
      ],
      finalAsk: `按列表法找出 ${a} 和 ${b} 的${isHcf ? '最大公因數' : '最小公倍數'}。`,
      extra: { mode, a, b },
    };
  },
  fracCompare(target = '') {
    if (target === '1/2' || target === '1') {
      const half = target === '1/2';
      return {
        kind: 'concept',
        visual: 'frac-benchmark',
        prompts: [
          half
            ? {
                ask: '怎樣快速比較一個分數和 1/2 的大小？',
                accept: 'half',
                tip: '把「分子 × 2」跟「分母」比較：分子 × 2 大於分母，這個分數就大於 1/2。',
                example: '例如 3/5：3×2=6＞5（大於 1/2）；2/5：2×2=4＜5（小於 1/2）。',
                why: '分子是分母的一半時剛好等於 1/2。',
                mistakes: { den: '分母大不代表分數大，要比較分子的兩倍和分母！' },
                choices: [['half', '把「分子 × 2」和「分母」比較'], ['den', '直接看分母是否大於 2']],
              }
            : {
                ask: '怎樣比較一個分數和 1 的大小？',
                accept: 'cmp1',
                tip: '分子小於分母則小於 1（真分數）；分子等於分母則等於 1；分子大於分母則大於 1（假分數）。',
                example: '例如 5/6 小於 1，7/6 大於 1。',
                why: '分母是整體的份數，分子是取出的份數。',
                mistakes: { den: '要比較分子和分母的相對大小！' },
                choices: [['cmp1', '比較分子和分母的大小'], ['den', '只看分母數字大小']],
              },
        ],
        finalAsk: `逐個分數跟 ${target} 比較，小心不要漏選。`,
        extra: { target },
      };
    }
    return {
      kind: 'concept',
      visual: 'frac-compare',
      prompts: [
        {
          ask: '比較分數大小時，甚麼方法最準確？',
          accept: 'same',
          tip: '同分母直接比分子（分子大較大）；同分子比分母（分母小反而較大）；異分母先通分再比分子。',
          example: '例如 2/3 和 3/5 通分成 10/15 和 9/15，所以 2/3 較大。',
          why: '每份大小統一後，份數多的一方較大。',
          mistakes: { den: '分母愈大代表每份切得愈細，不能只看分母大就認為分數大！' },
          choices: [['same', '化為同分母（或同分子比每份大小）再比較'], ['den', '直接選分母最大的分數']],
        },
      ],
      finalAsk: '把選項分數通分或比對每份大小，選出正確答案。',
    };
  },
  decimalCompare() {
    return {
      kind: 'concept',
      visual: 'order-compare',
      prompts: [
        {
          ask: '比較小數的大小時，要先做甚麼？',
          accept: 'align',
          tip: '先對齊小數點，從整數部分開始，再逐位比較十分位、百分位、千分位。',
          example: '例如比 0.48 和 0.5：個位都是 0，十分位 5 ＞ 4，所以 0.5 較大。',
          why: '小數位數多不代表較大，對齊數位由左至右比才準確。',
          mistakes: { len: '數字寫得較長不代表較大！例如 0.5 比 0.489 大！' },
          choices: [['align', '對齊小數點，從最高位逐位向右比較'], ['len', '小數位數愈多，小數一定愈大']],
        },
      ],
      finalAsk: '把各小數對齊小數點逐位比較，選出答案。',
      extra: { asc: true, mode: 'decimal', diagramNote: '對齊小數點，由左至右逐位比' },
    };
  },
  rounding(numStr, targetPlace) {
    return {
      kind: 'concept',
      visual: 'rounding',
      prompts: [
        {
          ask: `四捨五入取至${targetPlace}，要看哪一位數字？`,
          accept: 'right',
          tip: `要看「${targetPlace}」右邊緊鄰的那一位數字來決定捨去還是進 1。`,
          example: '例如把 3478 取至百位，要看百位右邊的十位數字 7。',
          why: '由目標位右邊一位決定四捨或五入。',
          mistakes: { self: `不是看${targetPlace}本身，要看它右邊緊鄰的那一位！` },
          choices: [['right', `看${targetPlace}右邊緊鄰的那一位`], ['self', `只看${targetPlace}本身的數字`]],
        },
        {
          ask: '那一位數字是幾多時要向前進 1？',
          accept: '59',
          tip: '0、1、2、3、4 捨去（四捨）；5、6、7、8、9 向前一位進 1（五入）。',
          example: '例如 3478 十位是 7（≥5），向百位進 1 得 3500。',
          why: '記住「0–4 捨去，5–9 進 1」。',
          mistakes: { 49: '4 屬於四捨要捨去，5 或以上才進 1！' },
          choices: [['59', '5、6、7、8、9 進 1；0–4 捨去'], ['49', '4 或以上都向前進 1']],
        },
      ],
      finalAsk: `找出決定位數字，求出 ${numStr} 取至${targetPlace}的近似值。`,
      extra: { num: String(numStr), target: targetPlace },
    };
  },
  chooseUnit(dim) {
    const map = {
      length: { ask: '選擇合適的長度單位時，怎樣配合生活實物？', tip: '硬幣厚約 2 毫米，手指闊約 1 厘米，門高約 2 米，城市距離用公里。', example: '例如鉛筆長約 15 厘米，跑道長約 400 米。', choices: [['ref', '對照身邊實物大小選毫米、厘米、米或公里'], ['big', '全部物件一律選公里']] },
      weight: { ask: '選擇合適的重量單位時，怎樣分辨克和公斤？', tip: '輕小物（回形針約 1 克、蘋果約 200 克）用克；較重物（書包、一袋米、體重）用公斤。', example: '例如一個西瓜重約 3 公斤，一粒糖重約 5 克。', choices: [['ref', '輕小物用克(g)，較重物用公斤(kg)'], ['big', '所有物件都用公斤']] },
      capacity: { ask: '選擇合適的容量單位時，怎樣分辨毫升和公升？', tip: '少量液體（湯匙、細盒飲品 250 mL）用毫升；大量液體（大樽水 1 L、水桶）用公升。', example: '例如一罐汽水約 330 毫升，一個水桶約 10 公升。', choices: [['ref', '少量液體用毫升(mL)，大量液體用公升(L)'], ['big', '所有容器都用公升']] },
    }[dim];
    return {
      kind: 'concept',
      visual: 'choose-unit',
      prompts: [{ ask: map.ask, accept: 'ref', tip: map.tip, example: map.example, why: '結合數值與生活實物作參照最準確。', mistakes: { big: '要配合數值和實物大小，太大或太小都不合理！' }, choices: map.choices }],
      finalAsk: '對照上方生活實物尺標，選出最合適的單位。',
      extra: { dim },
    };
  },
  moneyBasic() {
    return {
      kind: 'concept',
      visual: 'format',
      prompts: [
        {
          ask: '在香港貨幣中，1 元等於多少角（毫）？',
          accept: '10',
          tip: '1 元 ＝ 10 角 ＝ 10 毫；1 毫就是 1 角（0.1 元）。',
          example: '例如 2 個伍毫硬幣合起來是 10 角，即 1 元。',
          why: '掌握香港硬幣與紙幣的幣值換算。',
          mistakes: { 100: '1 元是 10 角（10 毫），不是 100 角！' },
          choices: [['10', '10 角（10 毫）'], ['100', '100 角']],
        },
      ],
      finalAsk: '先分清硬幣或紙幣的面額，再點算總額。',
      extra: { banner: '香港貨幣換算', diagramNote: '1 元 ＝ 10 角（10 毫）；壹毫 ＝ 1 角' },
    };
  },
  timeCalc(mode) {
    if (mode === '24h') {
      return {
        kind: 'concept',
        visual: 'time-calc',
        prompts: [
          {
            ask: '下午時間改寫成 24 小時報時制時，小時和分鐘怎樣變？',
            accept: 'add12',
            tip: '下午 1:00 至 11:59，小時加 12，分鐘保持不變；上午 1:00 至 11:59 小時和分鐘都不變。',
            example: '例如下午 3:45 → 3 + 12 = 15 → 15:45。',
            why: '24 小時制由午夜 00:00 連續計數至 23:59。',
            mistakes: { sub: '下午轉 24 小時制要加 12；24 小時制轉下午才減 12！' },
            choices: [['add12', '小時加 12，分鐘不變'], ['sub', '小時減 12，分鐘加 12']],
          },
        ],
        finalAsk: '按上午不變、下午小時加 12（反轉則減 12）求出正確時間。',
        extra: { mode: '24h' },
      };
    }
    if (mode === 'elapsed') {
      return {
        kind: 'concept',
        visual: 'time-calc',
        prompts: [
          {
            ask: '計算經過時間時，1 小時等於多少分鐘？',
            accept: '60',
            tip: '時間是 60 進制（1 小時 = 60 分鐘、1 分鐘 = 60 秒），可先跳到下一個整點再分段相加。',
            example: '例如 2:20 到 3:10：先由 2:20 到 3:00（40 分），再加 10 分，共 50 分鐘。',
            why: '分段跳到整點最容易避免把 60 進制當 100 進制。',
            mistakes: { 100: '1 小時是 60 分鐘，不是 100 分鐘！' },
            choices: [['60', '60 分鐘（可分段跳至整點相加）'], ['100', '100 分鐘']],
          },
        ],
        finalAsk: '按 60 進制分段計算經過的時間或結束時間。',
        extra: { mode: 'elapsed' },
      };
    }
    if (mode === 'calendar') {
      return {
        kind: 'concept',
        visual: 'time-calc',
        prompts: [
          {
            ask: '怎樣分辨大月、小月和平年／閏年的二月？',
            accept: 'cal',
            tip: '大月 31 日（1,3,5,7,8,10,12 月），小月 30 日（4,6,9,11 月）；平年二月 28 日，閏年二月 29 日。',
            example: '例如 2024 ÷ 4 = 506（整除），所以 2024 年是閏年，二月有 29 日。',
            why: '用拳頭口訣記大小月，用年份除以 4 查閏年。',
            mistakes: { all30: '不是每個月都是 30 日！要分大月 31 日、小月 30 日及二月。' },
            choices: [['cal', '大月 31 日、小月 30 日；閏年二月 29 日'], ['all30', '所有月份都是 30 日']],
          },
        ],
        finalAsk: '核對月份日數或年份能否被 4 整除，選出答案。',
        extra: { mode: 'calendar' },
      };
    }
    return {
      kind: 'concept',
      visual: 'time-calc',
      prompts: [
        {
          ask: '看鐘面時，分針每走 1 大格代表多少分鐘？',
          accept: '5',
          tip: '短針（時針）看剛走過的數字；長針（分針）每走 1 大格是 5 分鐘。',
          example: '例如時針在 3 和 4 之間、分針指着 8：3 時 (8×5) 分 ＝ 3 時 40 分。',
          why: '鐘面 12 大格共 60 分鐘，所以每大格是 5 分鐘。',
          mistakes: { 1: '分針指着數字 8 是 8×5 = 40 分鐘，不是 8 分鐘！' },
          choices: [['5', '5 分鐘（數字 × 5）'], ['1', '1 分鐘']],
        },
      ],
      finalAsk: '先看時針定幾時，再用分針乘 5 算分鐘。',
      extra: { mode: 'clock' },
    };
  },
  quad(perp = false) {
    return {
      kind: 'concept',
      visual: 'quad',
      prompts: [
        perp
          ? {
              ask: '兩條直線互相垂直時，相交處形成的角是甚麼角？',
              accept: 'right',
              tip: '互相垂直的兩條直線相交成直角；若兩條直線穿過交點，四周共有 4 個直角。',
              example: '例如長方形相鄰的兩條邊互相垂直，形成直角。',
              why: '用紙角放在交點上，每邊都能完全對齊。',
              mistakes: { sharp: '互相垂直一定形成直角，不是銳角！' },
              choices: [['right', '直角（用紙角量完全吻合）'], ['sharp', '比直角小的角']],
            }
          : {
              ask: '分辨各種四邊形時，要同時檢查哪兩方面？',
              accept: 'both',
              tip: '同時檢查邊的特徵（邊長是否相等、有多少組對邊平行）和角（有沒有四個直角）。',
              example: '正方形四邊等長且有四直角；菱形四邊等長但不必有直角；長方形對邊等長且有四直角。',
              why: '把邊和角的條件合起來核對，才不會誤判。',
              mistakes: { one: '只看其中一項條件（例如只看四邊等長）分不清正方形和菱形！' },
              choices: [['both', '同時檢查邊長／平行組數和有沒有四個直角'], ['one', '只看圖形擺放的方向']],
            },
      ],
      finalAsk: '逐一核對題目要求的邊和角條件，再選出答案。',
      extra: perp ? { perp: true } : {},
    };
  },
  parallel() {
    return {
      kind: 'concept',
      visual: 'parallel',
      prompts: [
        {
          ask: '同一平面上的兩條直線怎樣才算「互相平行」？',
          accept: 'par',
          tip: '兩條直線之間處處距離相等，即使無限延長也永不相交。',
          example: '例如火車路軌的兩條鐵軌互相平行。',
          why: '平行線處處等距、永不相交。',
          mistakes: { cross: '會相交成直角的兩條線是互相垂直，不是互相平行！' },
          choices: [['par', '距離處處相等且永不相交'], ['cross', '相交並形成直角']],
        },
      ],
      finalAsk: '按平行線與四邊形對邊平行的特徵作答。',
    };
  },
  triangle(angleFocus = false) {
    return {
      kind: 'concept',
      visual: 'tri',
      prompts: [
        angleFocus
          ? {
              ask: '檢查一個三角形是不是直角三角形，要用甚麼對照它的角？',
              accept: 'corner',
              tip: '把長方形紙角對準頂點和其中一條邊，看看另一條邊是否完全重合。',
              example: '只要有一個角是直角，就是直角三角形；若同時有兩邊等長，則是等腰直角三角形。',
              why: '用紙角檢驗直角，再檢查邊長是否相等。',
              mistakes: { side: '有沒有直角要量角，只看底邊長短看不出來！' },
              choices: [['corner', '用紙角對準頂點量角，並核對邊長條件'], ['side', '只看最下面那條邊是否平放']],
            }
          : {
              ask: '按邊長分類三角形時，要數甚麼？',
              accept: 'eq',
              tip: '數一數有多少條邊等長：3 條相等是等邊、2 條相等是等腰、全不相等是不等邊。',
              example: '例如邊長 6、6、9 厘米有兩條邊相等，是等腰三角形。',
              why: '比較三條邊的長度就能準確分類。',
              mistakes: { pos: '把三角形轉斜不會改變邊長！要比較三條邊的長度。' },
              choices: [['eq', '比較三條邊，數有多少條邊長度相等'], ['pos', '看三角形尖頂朝向哪個方向']],
            },
      ],
      finalAsk: '對照三角形的邊長和直角特徵，選出答案。',
    };
  },
  solid(mode = 'basic') {
    if (mode === 'prism-cut') {
      return {
        kind: 'concept',
        visual: 'prism',
        prompts: [
          {
            ask: '用平行於底面的平面切開柱體，所得截面的形狀與哪一面相同？',
            accept: 'base',
            tip: '直柱體上下粗細一致，沿平行於底面的方向切開，截面形狀和大小與底面完全相同。',
            example: '例如橫切圓柱得圓形，橫切三角柱得三角形。',
            why: '把切面沿柱身平移，會完全重合於底面。',
            mistakes: { side: '側面是包住柱身的長方形或曲面，橫切開看到的是與底面相同的形狀！' },
            choices: [['base', '與柱體的底面形狀相同'], ['side', '一定變成圓形']],
          },
        ],
        finalAsk: '先找出立體的底面形狀，再判斷平行底面的截面。',
      };
    }
    if (mode === 'fev') {
      return {
        kind: 'concept',
        visual: 'solid',
        prompts: [
          {
            ask: 'n 邊形底的角柱和角錐，面數、稜數和頂點數有甚麼規律？',
            accept: 'rule',
            tip: '角柱（上下 2 個底面）：面 = n+2、稜 = 3n、頂點 = 2n；角錐（1 個底面 + 1 尖頂）：面 = n+1、稜 = 2n、頂點 = n+1。',
            example: '例如五角柱（n=5）：7 面、15 稜、10 頂點；四角錐（n=4）：5 面、8 稜、5 頂點。',
            why: '先確定底面邊數 n，再按柱體或錐體規律推算。',
            mistakes: { same: '角柱有兩個底面，角錐只有一個底面和一個尖頂，規律不同！' },
            choices: [['rule', '先看底面邊數 n，再分別套用角柱或角錐的規律'], ['same', '角柱和角錐的面數公式完全相同']],
          },
        ],
        finalAsk: '確認底面邊數 n 和立體種類（角柱／角錐），算出答案。',
      };
    }
    return {
      kind: 'concept',
      visual: 'solid',
      prompts: [
        {
          ask: '辨認立體圖形時，要留意哪幾個特徵？',
          accept: 'feat',
          tip: '看它有沒有尖頂（錐體）、有幾個平的底面（柱體 2 個、錐體 1 個、球 0 個）以及有沒有曲面。',
          example: '例如圓柱有 2 個圓形平面和 1 個曲面；球體只有 1 個曲面，沒有平面。',
          why: '分清平面、曲面、底面和尖頂，立體分類一目了然。',
          mistakes: { color: '立體圖形按面的形狀和構造分類，不看顏色或用途！' },
          choices: [['feat', '檢查底面形狀與個數、有無尖頂和平面／曲面'], ['color', '只看它能不能平放在桌上']],
        },
      ],
      finalAsk: '對照立體的底面、側面和尖頂特徵，選出答案。',
    };
  },
  circle(mode = 'basic') {
    if (mode === 'circumference') {
      return {
        kind: 'concept',
        visual: 'circle',
        prompts: [
          {
            ask: '求圓周時，直徑（或半徑）要怎樣與圓周率 π 計算？',
            accept: 'pid',
            tip: '圓周 ＝ π × 直徑（或 2 × π × 半徑）；若題目給半徑，記得先乘 2 變直徑！',
            example: '例如直徑 10 厘米，圓周 ≈ 3.14 × 10 = 31.4 厘米。',
            why: '圓周與直徑的比值是圓周率 π（約 3.14 或 22/7）。',
            mistakes: { area: 'π × 半徑 × 半徑 是圓面積，不是圓周！' },
            choices: [['pid', '圓周 ＝ π × 直徑（或 2 × π × 半徑）'], ['area', '圓周 ＝ π × 半徑 × 半徑']],
          },
        ],
        finalAsk: '分清題目給的是直徑還是半徑，代入公式計算。',
      };
    }
    if (mode === 'area') {
      return {
        kind: 'concept',
        visual: 'disk',
        prompts: [
          {
            ask: '求圓面積要用哪一條公式？如果題目給了直徑要先做甚麼？',
            accept: 'pir2',
            tip: '圓面積 ＝ π × 半徑 × 半徑；若已知直徑，要先除以 2 求出半徑！',
            example: '例如半徑 2 厘米，圓面積 ≈ 3.14 × 2 × 2 = 12.56 平方厘米。',
            why: '圓面積與半徑的平方成正比。',
            mistakes: { circ: '2 × π × 半徑 是圓周，面積要把半徑乘以自己再乘 π！' },
            choices: [['pir2', '先找半徑，再算 π × 半徑 × 半徑'], ['circ', '用 π × 直徑 計算面積']],
          },
        ],
        finalAsk: '確認半徑長度，按 π × 半徑 × 半徑 計算。',
      };
    }
    return {
      kind: 'concept',
      visual: 'circle',
      prompts: [
        {
          ask: '在同一個圓內，直徑和半徑有甚麼關係？',
          accept: 'double',
          tip: '直徑必須穿過圓心，長度等於半徑的 2 倍；圓心到圓周上每一點的距離都是半徑且相等。',
          example: '例如半徑 7 厘米的圓，直徑是 7 × 2 = 14 厘米。',
          why: '直徑 ＝ 半徑 × 2，半徑 ＝ 直徑 ÷ 2。',
          mistakes: { half: '直徑橫跨整個圓並穿過圓心，比半徑長一倍！' },
          choices: [['double', '直徑穿過圓心，長度是半徑的 2 倍'], ['half', '半徑是直徑的 2 倍']],
        },
      ],
      finalAsk: '按圓心、半徑和直徑的關係作答。',
    };
  },
  symmetry() {
    return {
      kind: 'concept',
      visual: 'symmetry',
      prompts: [
        {
          ask: '怎樣檢驗一條直線是不是圖形的「對稱軸」？',
          accept: 'fold',
          tip: '想像把圖形沿那條直線對摺，如果兩邊的邊和頂點完全重合，才是對稱軸。',
          example: '正方形有 4 條對稱軸；非正方形的長方形有 2 條（對角線對摺不重合）；等邊三角形有 3 條。',
          why: '面積相等不等於對稱，必須沿線對摺完全重疊。',
          mistakes: { diag: '非正方形的長方形沿對角線對摺時，角會凸出來，不能重合！' },
          choices: [['fold', '沿直線對摺後，兩邊形狀和頂點完全重合'], ['diag', '只要把圖形分成兩半面積相等就可以']],
        },
      ],
      finalAsk: '利用上方摺疊實驗，數清楚完全重合的對稱軸。',
    };
  },
  compass(eight = false) {
    return {
      kind: 'concept',
      visual: 'compass',
      prompts: [
        eight
          ? {
              ask: '問「甲在乙的哪個方向」時，要站在哪一點觀察？',
              accept: 'b',
              tip: '「的」字前面的地點是觀測中心，把方向十字畫在觀測中心再望向目標。',
              example: '例如「圖書館在公園的東北方」：站在公園望向圖書館。',
              why: '站對觀測中心，再配合上北下南、左西右東和四個斜方向。',
              mistakes: { a: '站錯位置會看到剛好相反的方向！' },
              choices: [['b', '站在「的」字前面的觀測中心望過去'], ['a', '站在目標地點反望回來']],
            }
          : {
              ask: '面向北方時，順時針向右轉一個直角會面向哪方？',
              accept: 'east',
              tip: '順時針順序是：北 → 東 → 南 → 西；每轉一個直角順時針進一格。',
              example: '面向東向右轉一個直角是南；面向北向左轉一個直角是西。',
              why: '牢記「北 → 東 → 南 → 西」的順時針排列。',
              mistakes: { west: '面向北時左手邊是西，右手邊才是東！' },
              choices: [['east', '東方（順時針：北→東→南→西）'], ['west', '西方']],
            },
      ],
      finalAsk: '轉動上方指南針箭頭，確認方向後作答。',
      extra: { eight },
    };
  },
  position(compareRibbon = false) {
    return {
      kind: 'concept',
      visual: 'position',
      prompts: [
        compareRibbon
          ? {
              ask: '直接比較兩條絲帶或物件的長短，第一步要做甚麼？',
              accept: 'align',
              tip: '先把兩條物件的左端（起點）對齊，再看右端哪一條伸得更遠。',
              example: '左端對齊後，右端伸得較遠的一條較長。',
              why: '不對齊起點會造成視覺誤差。',
              mistakes: { right: '如果左端沒對齊，不能只看右端的位置！' },
              choices: [['align', '先對齊左端起點，再比較右端位置'], ['right', '不用對齊，只看右邊伸出多少']],
            }
          : {
              ask: '判斷物品的左右、前後或「之間」位置時，應怎樣做？',
              accept: 'draw',
              tip: '照題目說的次序由左至右（或由前至後）依次排出來，再找指定位置。',
              example: '由左至右排「甲、乙、丙」，「乙」在甲和丙之間。',
              why: '把順序畫出來就不易混淆左右。',
              mistakes: { guess: '留意題目是「由左至右」還是「由右至左」，照順序排出來！' },
              choices: [['draw', '照題目順序依次排開，再找出對應位置'], ['guess', '永遠選排在最前面那一個']],
            },
      ],
      finalAsk: '對照上方位置圖，選出正確答案。',
      extra: { compareRibbon },
    };
  },
  algebraExpr(sym = 'x', isMul = true, cnt = '3') {
    return {
      kind: 'concept',
      visual: 'format',
      prompts: [
        isMul
          ? {
              ask: `用字母 ${sym} 表示單價或每份數量，多件的總量怎樣寫？`,
              accept: 'mul',
              tip: `數量乘以 ${sym}，在代數式中乘號省略，數字寫在字母前面（如 ${cnt}${sym}）。`,
              example: '例如買 4 枝每枝 y 元再加 3 元，寫成 4y + 3。',
              why: '乘法簡寫為「數字連着字母」，再視題意加減額外部分。',
              mistakes: { add: '買多件同價物品要用乘法，不是把件數加上單價！' },
              choices: [['mul', `數字乘以 ${sym}（省略乘號寫在 ${sym} 前）`], ['add', `直接把數字加上 ${sym}`]],
            }
          : {
              ask: `用字母 ${sym} 表示未知數時，「多／年後」和「少／用去」各用甚麼符號？`,
              accept: 'op',
              tip: '「多、增加、年後」用 ＋；「少、用去、年前」用 −；留意被減數在前面。',
              example: '例如原有 n 粒，吃了 5 粒，餘下 n − 5 粒。',
              why: '把題意中的加減變化直接寫成代數式。',
              mistakes: { mul: '多幾或少幾是加減關係，只有「幾倍」或「每件」才用乘法！' },
              choices: [['op', '增加／多用 ＋，減少／少用 −'], ['mul', '一律用乘法']],
            },
      ],
      finalAsk: `檢查字母 ${sym}、數字與運算符號的次序，寫出正確代數式。`,
      extra: { cnt, sym, banner: '用字母列代數式', diagramNote: isMul ? '數量 × 字母（省略 ×）' : '多／加 → ＋ ｜ 少／減 → −' },
    };
  },
  pattern(seq, kind = 'arith') {
    const isGeom = kind === 'geom';
    const d = isGeom ? seq[1] / seq[0] : seq[1] - seq[0];
    const up = d > 0;
    return {
      kind: 'concept',
      visual: 'pattern',
      prompts: [
        isGeom
          ? {
              ask: '相鄰兩數的差不同，試看後一個數是前一個數的幾倍？',
              accept: 'mul',
              tip: `計算 ${seq[1]} ÷ ${seq[0]}，再用下一對數驗證倍數是否相同。`,
              example: '例如 2, 6, 18 每次乘 3，下一個是 18 × 3 = 54。',
              why: '找出相鄰兩數的固定倍數，就能推算下一個數。',
              mistakes: { add: '先檢查相鄰兩數的差是否相同；差不同時要試找倍數！' },
              choices: [['mul', '計算相鄰兩數的倍數（後數 ÷ 前數）'], ['add', '隨意加上第一個數']],
            }
          : {
              ask: '觀察相鄰兩數，數列是愈來愈大還是愈來愈小？',
              accept: up ? 'up' : 'down',
              tip: `比較 ${seq[0]} 和 ${seq[1]}，並算出相鄰兩數相差多少。`,
              example: up ? '例如 3, 7, 11 每次加 4。' : '例如 30, 26, 22 每次減 4。',
              why: '找出每步固定加減的公差，即可推算空缺的數。',
              mistakes: { [up ? 'down' : 'up']: up ? `${seq[1]} 比 ${seq[0]} 大，數列在遞增！` : `${seq[1]} 比 ${seq[0]} 小，數列在遞減！` },
              choices: [['up', '愈來愈大（每次加上固定數）'], ['down', '愈來愈小（每次減去固定數）']],
            },
      ],
      finalAsk: '把最後一個已知數按相同規律計算，求出空缺的數。',
      extra: { seq, kind, step: d },
    };
  },
  angleType() {
    return {
      kind: 'concept',
      visual: 'angle-type',
      prompts: [
        {
          ask: '以 90° 直角作比較，怎樣分辨銳角、鈍角、平角和周角？',
          accept: 'cmp',
          tip: '小於 90° 是銳角，等於 90° 是直角，大於 90° 且小於 180° 是鈍角，180° 是平角，360° 是周角。',
          example: '例如 45° 是銳角，120° 是鈍角，180° 是平角。',
          why: '把角度與 90°、180°、360° 比較即可準確分類。',
          mistakes: { flip: '銳角小於 90°（較尖），鈍角大於 90° 且小於 180°（張得較開）！' },
          choices: [['cmp', '銳角＜90°、直角＝90°、90°＜鈍角＜180°、平角＝180°'], ['flip', '大於 90° 是銳角，小於 90° 是鈍角']],
        },
      ],
      finalAsk: '把題目的角度與 90° 及 180° 比較，選出正確名稱。',
    };
  },
  volume(mode = 'cuboid') {
    if (mode === 'water') {
      return {
        kind: 'concept',
        visual: 'capacity',
        prompts: [
          {
            ask: '計算容器容量與體積時，1 立方厘米等於多少毫升？',
            accept: '1',
            tip: '1 立方厘米 (cm³) ＝ 1 毫升 (mL)；1000 立方厘米 ＝ 1 公升 (L)。',
            example: '例如水箱內水的體積是 600 立方厘米，即 600 毫升；排水法中物件體積＝上升水的體積。',
            why: '記準 1 cm³ = 1 mL 及 1000 cm³ = 1 L，即可在體積與容量之間換算。',
            mistakes: { 1000: '1 公升才是 1000 毫升，1 立方厘米剛好等於 1 毫升！' },
            choices: [['1', '1 毫升（1000 cm³ ＝ 1 L）'], ['1000', '1000 毫升']],
          },
        ],
        finalAsk: '按 1 cm³ = 1 mL 及「體積 ＝ 長 × 闊 × 水深變化」算出答案。',
      };
    }
    return {
      kind: 'concept',
      visual: 'volume',
      prompts: [
        {
          ask: '求長方體或正方體的體積，要把長、闊、高怎樣運算？',
          accept: 'mul',
          tip: '長方體體積 ＝ 長 × 闊 × 高；正方體體積 ＝ 邊長 × 邊長 × 邊長。',
          example: '例如長 4、闊 2、高 3 厘米，體積 ＝ 4 × 2 × 3 ＝ 24 立方厘米。',
          why: '一層的立方數（長×闊）再乘以層數（高）就是總體積。',
          mistakes: { add: '相加只能算邊長總和，算體積要用乘法：長 × 闊 × 高！' },
          choices: [['mul', '長 × 闊 × 高'], ['add', '長 ＋ 闊 ＋ 高']],
        },
      ],
      finalAsk: '確認長、闊、高單位相同，相乘求出體積。',
    };
  },
  statsChoose() {
    return {
      kind: 'concept',
      visual: 'format',
      prompts: [
        {
          ask: '選擇合適統計圖時，不同圖表各自最擅長表達甚麼？',
          accept: 'fit',
          tip: '折線圖顯示隨時間的變化趨勢；棒形圖比較各類別數量；複合棒形圖比較兩組同類數據；圓形圖顯示各部分佔整體百分比。',
          example: '例如一星期每日氣溫變化用折線圖；各項支出佔總支出百分比用圓形圖。',
          why: '根據數據是要「看趨勢」、「比數量」還是「看比例」來選圖。',
          mistakes: { pie: '圓形圖適合看各部分佔整體的百分比，不適合顯示隨時間起伏的趨勢！' },
          choices: [['fit', '變化趨勢用折線圖、比較數量用棒形圖、佔整體比例用圓形圖'], ['pie', '任何數據一律用圓形圖最清楚']],
        },
      ],
      finalAsk: '看清題目要表達趨勢、比較還是比例，選出最合適的統計圖。',
      extra: { sub: 'charts', banner: '選擇合適的統計圖' },
    };
  },
  average() {
    return {
      kind: 'concept',
      visual: 'format',
      prompts: [
        {
          ask: '求一組數據的平均數，要用哪一條公式？',
          accept: 'avg',
          tip: '平均數 ＝ 各項數據的總和 ÷ 項目總數；若已知平均數求總和，則用「平均數 × 項目數」。',
          example: '例如 6、8、10 的平均數 ＝ (6 + 8 + 10) ÷ 3 ＝ 8。',
          why: '平均數相當於把所有數據合併後平均分給每一項。',
          mistakes: { mid: '不要只找中間數或最大數，要先把所有數據相加再除以項目數！' },
          choices: [['avg', '全部數據總和 ÷ 項目個數'], ['mid', '最大數減去最小數']],
        },
      ],
      finalAsk: '先算總和（小心不要漏計數值為 0 的項目），再除以項目數。',
      extra: { banner: '平均數公式', diagramNote: '平均數 ＝ 總和 ÷ 項目數 ｜ 總和 ＝ 平均數 × 項目數' },
    };
  },
  dissect() {
    return {
      kind: 'concept',
      visual: 'cut',
      prompts: [
        {
          ask: '把一個平面圖形沿直線剪開或拼砌後，怎樣辨認新圖形？',
          accept: 'trace',
          tip: '剪開後，切口也會成為新圖形的邊；沿每個新圖形的外框數清邊數和檢驗直角或等邊。',
          example: '例如沿正方形的一條對角線剪開，會得到兩個等腰直角三角形。',
          why: '切口形成新邊，把各新圖形分開觀察其邊數與角。',
          mistakes: { old: '不要只數原來的外邊，剪開後的切口也是新圖形的邊！' },
          choices: [['trace', '沿外邊連同切口一起數清邊數和角的特徵'], ['old', '只看原圖形原本的邊數']],
        },
      ],
      finalAsk: '試按上方示範切開圖形，再判斷得到的新圖形。',
    };
  },
  distributive() {
    return {
      kind: 'concept',
      visual: 'distributive',
      prompts: [
        {
          ask: '利用乘法分配性質拆數簡算時（例如把 99 寫成 100 − 1），括號外面的數要乘哪幾項？',
          accept: 'both',
          tip: '括號外面的數要分別乘以括號內的每一個數，再相加或相減。',
          example: '例如 25 × (100 − 1) ＝ 25 × 100 − 25 × 1；12 × 36 + 12 × 64 ＝ 12 × (36 + 64)。',
          why: '分配性質：a × (b ± c) ＝ a × b ± a × c。',
          mistakes: { one: '括號內的兩個數都要乘以外面的數，不能漏乘後面那一項！' },
          choices: [['both', '外面的數分別乘以括號內的每一個數'], ['one', '只乘第一個數，後面的數照抄']],
        },
      ],
      finalAsk: '對照面積圖展開或提取公因數，選出正確等式或計算結果。',
    };
  },
  areaTrapezium() {
    return {
      kind: 'concept',
      visual: 'format',
      prompts: [
        {
          ask: '求梯形面積時，上底、下底和高要怎樣運算？',
          accept: 'trap',
          tip: '梯形面積 ＝ (上底 ＋ 下底) × 高 ÷ 2。記得先把上底和下底相加，最後別忘了除以 2！',
          example: '例如上底 4、下底 6、高 5 厘米：面積 ＝ (4 + 6) × 5 ÷ 2 ＝ 25 平方厘米。',
          why: '兩個相同的梯形可以拼成一個底為「上底＋下底」、高相同的平行四邊形，所以要除以 2。',
          mistakes: { no2: '別忘了除以 2！兩個相同梯形才拼成一個平行四邊形。' },
          choices: [['trap', '(上底 ＋ 下底) × 高 ÷ 2'], ['no2', '(上底 ＋ 下底) × 高']],
        },
      ],
      finalAsk: '先把上底加下底，乘高後再除以 2，算出梯形面積。',
      extra: { banner: '梯形面積公式', diagramNote: '面積 ＝ (上底 ＋ 下底) × 高 ÷ 2' },
    };
  },
  speedConcept() {
    return {
      kind: 'concept',
      visual: 'format',
      prompts: [
        {
          ask: '速率、距離和時間三者有甚麼關係？',
          accept: 'rel',
          tip: '速率 ＝ 距離 ÷ 時間；距離 ＝ 速率 × 時間；時間 ＝ 距離 ÷ 速率。注意時間與距離單位要配合！',
          example: '例如 2 小時行 120 公里，速率 ＝ 120 ÷ 2 ＝ 60 公里每小時。',
          why: '先分清題目要求速率、距離還是時間，並核對單位一致。',
          mistakes: { flip: '求速率是「距離 ÷ 時間」，不是「時間 ÷ 距離」！' },
          choices: [['rel', '速率＝距離÷時間、距離＝速率×時間、時間＝距離÷速率'], ['flip', '速率＝時間÷距離']],
        },
      ],
      finalAsk: '分清已知與未知，統一單位後列式計算。',
      extra: { banner: '速率、距離與時間', diagramNote: '速率 ＝ 距離 ÷ 時間 ｜ 距離 ＝ 速率 × 時間' },
    };
  },
  percentConcept() {
    return {
      kind: 'concept',
      visual: 'format',
      prompts: [
        {
          ask: '求「甲佔乙的百分之幾」時，誰做分子、誰做分母，之後再乘甚麼？',
          accept: 'pct',
          tip: '把「部分（甲）÷ 整體（乙）× 100%」，「的」或「佔」後面的通常作分母（整體）。',
          example: '例如 20 人中有 5 人戴眼鏡：5 ÷ 20 × 100% ＝ 25%。',
          why: '百分數表示部分佔整體的百分之幾。',
          mistakes: { rev: '整體（總數）要作分母（除數），部分作分子（被除數）！' },
          choices: [['pct', '部分 ÷ 整體 × 100%'], ['rev', '整體 ÷ 部分 × 100%']],
        },
      ],
      finalAsk: '找出部分和整體，計算「部分 ÷ 整體 × 100%」。',
      extra: { banner: '百分數計算', diagramNote: '部分 ÷ 整體 × 100%' },
    };
  },
};

module.exports = { makeBankCollector, HINTS, gcd, fracStr };
