'use strict';

// Comprehensive P1-P6 Number strand expansion (1N1-6N4) across ALL 8 math question types.
// Every item is deterministic, authentic HK textbook Traditional Chinese, strictly grade-appropriate,
// and verified mathematically + with pre-built interactive rescue plans.

const { HINTS, gcd, fracStr } = require('./helpers.cjs');

function expandNumber(collectors) {
  const { P1, P2, P3, P4, P5, P6 } = collectors;

  // =========================================================================
  // P1 NUMBER EXPANSION (1N1, 1N2, 1N3, 1N4)
  // =========================================================================
  // 1N1: counting, comparisons, parity, ordering, matching, sorting
  for (const [n, ans, level] of [[3, 4, 'easy'], [7, 8, 'ncs'], [11, 12, 'easy'], [13, 14, 'normal'], [16, 17, 'normal'], [17, 18, 'hard']]) {
    P1.fill('1N1', {
      level, prompt: '按順數填上正確的數。',
      text: `由 ${n} 開始順數，下一個數是[${ans}]。`,
      bank: true, extras: [String(n - 1), String(ans + 1), String(ans + 2)],
      hint: '順數是由小到大，每次加 1。',
      explain: `${n} 加 1 等於 ${ans}。`,
      hintSpec: HINTS.countStep(n, true, 1),
    });
  }
  for (const [n, ans, level] of [[9, 8, 'easy'], [13, 12, 'normal'], [16, 15, 'normal'], [19, 18, 'hard']]) {
    P1.fill('1N1', {
      level, prompt: '按倒數填上正確的數。',
      text: `由 ${n} 開始倒數，下一個數是[${ans}]。`,
      bank: true, extras: [String(n + 1), String(ans - 1), String(ans - 2)],
      hint: '倒數是由大到小，每次減 1。',
      explain: `${n} 減 1 等於 ${ans}。`,
      hintSpec: HINTS.countStep(n, false, 1),
    });
  }
  for (const [items, asc, level] of [
    [['3', '8', '12', '17'], true, 'easy'],
    [['4', '11', '15', '19'], true, 'normal'],
    [['18', '15', '10', '6'], false, 'normal'],
    [['19', '14', '9', '2'], false, 'hard'],
  ]) {
    P1.order('1N1', {
      level, prompt: asc ? '把下列 20 以內的數由小至大排列。' : '把下列 20 以內的數由大至小排列。',
      items, hint: asc ? '先找出最小的數放最左邊。' : '先找出最大的數放最左邊。',
      explain: `${asc ? '由小至大' : '由大至小'}為：${items.join('、')}。`,
    });
  }
  P1.multi('1N1', {
    level: 'easy', prompt: '下列各數中，哪些大於 12？請選出所有正確答案。',
    options: ['9', '13', '16', '11', '19'], answers: [1, 2, 4],
    hint: '把每個數跟 12 比較，比 12 大的全選出來。',
    explain: '13、16、19 大於 12；9 和 11 小於 12。',
    hintSpec: P1.cHint('order-compare', [{
      ask: '要找出所有大於 12 的數，應該怎樣比較？', accept: 'cmp',
      tip: '順數時排在 12 後面的數（如 13, 14, 15…）都大於 12。', example: '例如 15 比 12 大，8 比 12 小。', why: '逐個選項跟 12 比較大小。',
      mistakes: { less: '題目要找比 12 大的數，不是比 12 小的！' },
      choices: [['cmp', '找出順數排在 12 後面的較大數'], ['less', '找出比 12 小的數']],
    }], '逐個選項核對是否大於 12，不要漏選。', { asc: true, mode: 'integer' }),
  });

  // 1N2: diverse 18-within word problems & sums
  const p1StoriesAdd = [
    [3, 6, '果盤裏有 3 個雪梨和 6 個橙。一共有多少個水果？', '個', 'easy'],
    [5, 4, '草地上有 5 隻白兔和 4 隻灰兔。草地上共有多少隻兔？', '隻', 'ncs'],
    [8, 5, '書包裏有 8 本中文書和 5 本英文書。書包裏共有多少本書？', '本', 'normal'],
    [7, 9, '姐姐摺了 7 隻紙鶴，妹妹摺了 9 隻紙鶴。兩人合共摺了多少隻紙鶴？', '隻', 'hard'],
    [9, 4, '停車場原有 9 輛私家車，又駛入了 4 輛。現在共有多少輛私家車？', '輛', 'normal'],
    [6, 9, '文具盒裏有 6 枝紅筆和 9 枝藍筆。一共有多少枝筆？', '枝', 'hard'],
    [4, 8, '魚缸裏有 4 條金魚和 8 條孔雀魚。魚缸裏共有多少條魚？', '條', 'normal'],
    [5, 7, '小明種了 5 棵蕃茄苗，小華種了 7 棵。兩人合共種了多少棵蕃茄苗？', '棵', 'normal'],
  ];
  for (const [x, y, prompt, unit, level] of p1StoriesAdd) {
    P1.calc('1N2', {
      level, focus: ['加法', '應用題'], prompt, expression: `${x}+${y}`, unit,
      hint: '把兩部分的數量合起來，用加法（可用湊十法）。',
      explain: `${x} + ${y} = ${x + y}（${unit}）。`,
    });
  }
  const p1StoriesSub = [
    [9, 5, '樹枝上停着 9 隻麻雀，飛走了 5 隻。樹枝上還剩多少隻麻雀？', '隻', 'easy'],
    [17, 4, '籃內有 17 個雞蛋，煮了 4 個。籃內還剩多少個雞蛋？', '個', 'normal'],
    [18, 7, '教室裏有 18 張書桌，搬走了 7 張。還剩多少張書桌？', '張', 'normal'],
    [19, 6, '果籃裏有 19 粒提子，弟弟吃了 6 粒。果籃裏還剩多少粒提子？', '粒', 'normal'],
    [16, 5, '桌上放着 16 個紙杯，用去了 5 個。桌上還剩多少個紙杯？', '個', 'easy'],
    [15, 4, '小美有 15 張貼紙，送了 4 張給同學。小美還剩多少張貼紙？', '張', 'ncs'],
    [19, 8, '架上有 19 盒鮮奶，拿走了 8 盒。架上還剩多少盒鮮奶？', '盒', 'hard'],
  ];
  for (const [x, y, prompt, unit, level] of p1StoriesSub) {
    P1.calc('1N2', {
      level, focus: ['減法', '應用題'], prompt, expression: `${x}-${y}`, unit,
      hint: '從原有數量減去拿走或用去的部分。',
      explain: `${x} − ${y} = ${x - y}（${unit}）。`,
    });
  }
  for (const [x, y, level] of [[5, 9, 'normal'], [8, 8, 'normal'], [7, 4, 'easy'], [9, 6, 'hard'], [6, 6, 'easy']]) {
    P1.choice('1N2', {
      level, focus: ['加法'], prompt: `計算：${x} + ${y} = ____`,
      options: [String(x + y - 1), String(x + y), String(x + y + 1), String(x + y + 2)], answer: 1,
      hint: '用湊十法把其中一個數湊成 10 再加。',
      explain: `${x} + ${y} = ${x + y}。`,
    });
  }
  for (const [x, y, level] of [[16, 3, 'easy'], [18, 4, 'normal'], [19, 5, 'normal'], [17, 6, 'hard']]) {
    P1.choice('1N2', {
      level, focus: ['減法'], prompt: `計算：${x} − ${y} = ____`,
      options: [String(x - y - 1), String(x - y), String(x - y + 1), String(x - y + 2)], answer: 1,
      hint: '十位維持 1，先算個位相減。',
      explain: `${x} − ${y} = ${x - y}。`,
    });
  }

  // 1N3: 100 within place value, skip counting, comparisons
  for (const [num, place, ans, wrong, level] of [
    ['39', '十位', '3', ['9', '30', '12'], 'easy'],
    ['74', '個位', '4', ['7', '70', '11'], 'easy'],
    ['85', '十位', '8', ['5', '80', '13'], 'normal'],
    ['60', '個位', '0', ['6', '60', '10'], 'normal'],
    ['91', '個位', '1', ['9', '90', '10'], 'ncs'],
    ['46', '十位', '4', ['6', '40', '10'], 'normal'],
  ]) {
    P1.fill('1N3', {
      level, prompt: '填上正確的數位數字。',
      text: `${num} 的${place}數字是[${ans}]。`, bank: true, extras: wrong,
      hint: '最右邊是個位，左邊一位是十位。',
      explain: `${num} 的${place}數字是 ${ans}。`,
      hintSpec: HINTS.placeValue(num, place),
    });
  }
  for (const [seq, miss, extras, step, level] of [
    [[10, 20, 30], '40', ['35', '45', '50'], 10, 'easy'],
    [[55, 60, 65], '70', ['66', '68', '75'], 5, 'normal'],
    [[74, 76, 78], '80', ['79', '81', '82'], 2, 'hard'],
    [[80, 70, 60], '50', ['55', '40', '65'], -10, 'hard'],
  ]) {
    P1.fill('1N3', {
      level, prompt: '按規律填上缺少的數。',
      text: `${seq.join('、')}、[${miss}]`, bank: true, extras,
      hint: `先看相鄰兩數每次${step > 0 ? '加 ' + step : '減 ' + (-step)}。`,
      explain: `按規律推算，下一個數是 ${miss}。`,
      hintSpec: HINTS.pattern(seq, 'arith'),
    });
  }
  P1.match('1N3', {
    level: 'normal', prompt: '把左邊的組成和右邊的兩位數配對。',
    pairs: [['4 個十和 7 個一', '47'], ['7 個十和 4 個一', '74'], ['8 個十', '80'], ['2 個十和 9 個一', '29']],
    hint: '「幾個十」在十位，「幾個一」在個位。',
    explain: '47, 74, 80, 29 一一對應。',
  });
  P1.sort('1N3', {
    level: 'easy', prompt: '把下列兩位數按單數和雙數分類。',
    groups: [
      { name: '單數', items: ['23', '57', '89'] },
      { name: '雙數', items: ['34', '60', '92'] },
    ],
    hint: '只看最右邊的個位數字：0,2,4,6,8 是雙數，1,3,5,7,9 是單數。',
    explain: '23, 57, 89 是單數；34, 60, 92 是雙數。',
  });

  // 1N4: 2-digit add (with/without carry) & no-borrow subtraction
  const p1AddPairs = [
    [14, 25, 'easy'], [31, 46, 'easy'], [26, 38, 'normal'], [49, 25, 'normal'],
    [57, 28, 'hard'], [38, 47, 'hard'], [22, 34, 'ncs'], [65, 19, 'normal'],
  ];
  for (const [x, y, level] of p1AddPairs) {
    P1.calc('1N4', {
      level, focus: ['加法'], prompt: `${x} + ${y} = ?`, expression: `${x}+${y}`,
      hint: '列直式對齊個位和十位，個位滿十向十位進 1。',
      explain: `${x} + ${y} = ${x + y}。`,
    });
  }
  const p1SubPairs = [
    [39, 15, 'easy'], [58, 23, 'easy'], [76, 34, 'normal'], [89, 52, 'normal'],
    [97, 46, 'hard'], [65, 21, 'ncs'], [84, 30, 'easy'], [98, 63, 'hard'],
  ];
  for (const [x, y, level] of p1SubPairs) {
    P1.calc('1N4', {
      level, focus: ['減法'], prompt: `${x} − ${y} = ?`, expression: `${x}-${y}`,
      hint: '對齊個位和十位，分別相減。',
      explain: `${x} − ${y} = ${x - y}。`,
    });
  }
  const p1Add3 = [
    [12, 23, 14, 'easy'], [15, 24, 32, 'normal'], [26, 18, 25, 'hard'], [19, 27, 16, 'hard'],
  ];
  for (const [a, b, c, level] of p1Add3) {
    P1.calc('1N4', {
      level, focus: ['加法'], prompt: `${a} + ${b} + ${c} = ?`, expression: `${a}+${b}+${c}`,
      hint: '由左至右先把前兩個數相加，再用結果加第三個數。',
      explain: `${a} + ${b} = ${a + b}，${a + b} + ${c} = ${a + b + c}。`,
    });
  }
  P1.multi('1N4', {
    level: 'normal', focus: ['加法', '減法'],
    prompt: '下列哪些算式的結果大於 60？請選出所有正確答案。',
    options: ['35 + 28', '89 − 32', '46 + 25', '78 − 14', '24 + 31'],
    answers: [0, 2, 3],
    hint: '逐條算出得數，再跟 60 比較大小。',
    explain: '35+28=63、46+25=71、78−14=64 大於 60；89−32=57、24+31=55 小於 60。',
    hintSpec: P1.cHint('sort-calc', [{
      ask: '要找出得數大於 60 的算式，應怎樣核對？', accept: 'calc',
      tip: '逐條算出結果，別忘了加法滿十進 1，再看哪些結果大於 60。', example: '例如 35 + 28 = 63 ＞ 60。', why: '逐條算準才能避免漏選。',
      mistakes: { first: '不能只看十位數字不計進位！' },
      choices: [['calc', '逐條算準得數（注意進位）再跟 60 比'], ['first', '只看每個數的個位']],
    }], '逐個選項算準得數，選出所有大於 60 的算式。', { banner: '比較算式與 60', bins: ['大於 60', '小於 60'] }),
  });

  // =========================================================================
  // P2 NUMBER EXPANSION (2N1-2N6)
  // =========================================================================
  // 2N1 & 2N4: 3-digit & 4-digit place value, ordering, matching, sorting, multi
  for (const [num, place, ans, extras, unitCode, level] of [
    ['309', '十位', '0', ['3', '9', '30'], '2N1', 'easy'],
    ['845', '百位', '8', ['4', '5', '800'], '2N1', 'easy'],
    ['612', '十位', '1', ['6', '2', '10'], '2N1', 'ncs'],
    ['5070', '百位', '0', ['5', '7', '50'], '2N4', 'normal'],
    ['9204', '千位', '9', ['2', '0', '4'], '2N4', 'easy'],
    ['6831', '百位', '8', ['6', '3', '1'], '2N4', 'normal'],
  ]) {
    P2.fill(unitCode, {
      level, prompt: '填上正確的數位數字。',
      text: `${num} 的${place}數字是[${ans}]。`, bank: true, extras,
      hint: '由最右邊個位開始向左數數位，0 也佔一格。',
      explain: `${num} 的${place}數字是 ${ans}。`,
      hintSpec: HINTS.placeValue(num, place),
    });
  }
  for (const [items, asc, unitCode, level] of [
    [['245', '254', '425', '524'], true, '2N1', 'easy'],
    [['901', '899', '890', '809'], false, '2N1', 'normal'],
    [['1056', '1065', '1506', '1605'], true, '2N4', 'normal'],
    [['7800', '7080', '7008', '6980'], false, '2N4', 'hard'],
  ]) {
    P2.order(unitCode, {
      level, prompt: asc ? '把下列各數由小至大排列。' : '把下列各數由大至小排列。',
      items, hint: '由最高位開始逐位比較，看清排列方向。',
      explain: `${asc ? '由小至大' : '由大至小'}為：${items.join('、')}。`,
    });
  }
  P2.match('2N4', {
    level: 'normal', prompt: '把左邊的中文讀法和右邊的四位數配對。',
    pairs: [['二千零四十', '2040'], ['二千四百', '2400'], ['二千零四', '2004'], ['二千四百零四', '2404']],
    hint: '細心留意「零」出現在哪一位（百位、十位還是個位）。',
    explain: '2040、2400、2004、2404 一一對應。',
  });
  P2.sort('2N4', {
    level: 'normal', prompt: '把下列四位數按大小分類。',
    groups: [
      { name: '小於 5000', items: ['3890', '4950', '4099'] },
      { name: '大於 5000', items: ['5008', '6240', '8100'] },
    ],
    hint: '比較千位數字：千位是 1–4 必小於 5000，千位是 5 且非 5000 則大於 5000。',
    explain: '3890, 4950, 4099 小於 5000；5008, 6240, 8100 大於 5000。',
  });

  // 2N2 & 2N5: 3-digit add/sub with carry/borrow & mixed
  const p2Arith = [
    ['2N2', '加法', '168 + 254', 'normal'], ['2N2', '加法', '379 + 465', 'hard'],
    ['2N2', '加法', '245 + 180 + 135', 'hard'], ['2N2', '減法', '84 - 39', 'easy'],
    ['2N2', '減法', '70 - 26', 'normal'], ['2N5', '減法', '405 - 168', 'hard'],
    ['2N5', '減法', '600 - 247', 'hard'], ['2N5', '減法', '532 - 276', 'normal'],
    ['2N5', '加法', '185 + 240 - 165', 'normal'], ['2N5', '減法', '410 - 185 + 95', 'hard'],
  ];
  for (const [u, op, expr, level] of p2Arith) {
    const disp = expr.replace(/-/g, '−');
    P2.calc(u, {
      level, focus: [op], prompt: `${disp} = ?`, expression: expr,
      hint: op === '加法' ? '對齊個、十、百位，滿十向前進 1。' : '不夠減時向前一位借 1 當 10，跨零退位要逐位借。',
      explain: `${disp} = ${eval(expr)}。`,
    });
  }
  const p2Stories = [
    ['2N2', '加法', '圖書館原有 348 本兒童書，今天新添了 176 本，現共有多少本兒童書？', '348+176', '本', 'normal'],
    ['2N5', '減法', '戲院共有 450 個座位，已售出 286 張戲票，還剩多少個空位？', '450-286', '個', 'normal'],
    ['2N5', '減法', '農場收成了 500 個蕃茄，賣出 328 個後，還剩多少個蕃茄？', '500-328', '個', 'hard'],
    ['2N5', '加法', '書櫃原有 135 本圖書，借出 48 本後，同學又歸還了 32 本。現在書櫃有多少本圖書？', '135-48+32', '本', 'hard'],
    ['2N5', '減法', '甲籃有 215 個橙，乙籃有 168 個橙。甲籃比乙籃多多少個橙？', '215-168', '個', 'normal'],
  ];
  for (const [u, op, prompt, expression, unit, level] of p2Stories) {
    P2.calc(u, {
      level, focus: [op, '應用題'], prompt, expression, unit,
      hint: '先理清數量的增加、減少或比較關係，再列直式細心進退位。',
      explain: `${expression.replace(/-/g, '−')} = ${eval(expression)}（${unit}）。`,
    });
  }

  // 2N3 & 2N6: Multiplication tables & basic division
  const p2Mul = [
    [3, 7, 'easy'], [4, 8, 'easy'], [6, 9, 'normal'], [7, 8, 'normal'],
    [8, 8, 'hard'], [9, 9, 'hard'], [5, 9, 'ncs'], [7, 7, 'normal'],
  ];
  for (const [a, b, level] of p2Mul) {
    P2.calc('2N3', {
      level, focus: ['乘法'], prompt: `${a} × ${b} = ?`, expression: `${a}×${b}`,
      hint: `背誦 ${a} 或 ${b} 的乘法表。`, explain: `${a} × ${b} = ${a * b}。`,
    });
  }
  const p2Div = [
    [18, 3, 'easy'], [27, 9, 'easy'], [36, 4, 'normal'], [54, 6, 'normal'],
    [64, 8, 'hard'], [72, 9, 'hard'], [40, 5, 'ncs'], [49, 7, 'normal'],
  ];
  for (const [a, b, level] of p2Div) {
    P2.calc('2N6', {
      level, focus: ['除法'], prompt: `${a} ÷ ${b} = ?`, expression: `${a}÷${b}`,
      hint: `想 ${b} 的乘法表：${b} 乘多少等於 ${a}？`, explain: `${a} ÷ ${b} = ${a / b}。`,
    });
  }
  P2.choice('2N3', {
    level: 'normal', focus: ['乘法'],
    prompt: '6 個 8 相加等於多少？',
    options: ['14', '42', '48', '54'], answer: 2,
    hint: '6 個 8 相加即 8 × 6。', explain: '8 × 6 = 48。',
  });
  P2.choice('2N6', {
    level: 'normal', focus: ['除法', '應用題'],
    prompt: '把 36 粒士多啤梨平均分給 9 名小朋友，每人分得多少粒？',
    options: ['3 粒', '4 粒', '5 粒', '6 粒'], answer: 1,
    hint: '平均分用除法：36 ÷ 9。', explain: '36 ÷ 9 = 4（粒）。',
  });
  P2.sort('2N6', {
    level: 'normal', focus: ['除法'],
    prompt: '把下列除法算式按「有餘數」或「沒有餘數（整除）」分類。',
    groups: [
      { name: '沒有餘數（整除）', items: ['24 ÷ 6', '35 ÷ 5', '42 ÷ 7'] },
      { name: '有餘數', items: ['25 ÷ 6', '32 ÷ 5', '30 ÷ 7'] },
    ],
    hint: '用乘法表核對每條算式能不能剛好除盡。',
    explain: '24÷6=4、35÷5=7、42÷7=6 整除；25÷6=4餘1、32÷5=6餘2、30÷7=4餘2 有餘數。',
  });

  // =========================================================================
  // P3 NUMBER EXPANSION (3N1-3N5)
  // =========================================================================
  // 3N1: 5-digit numbers
  for (const [num, place, ans, extras, level] of [
    ['24085', '萬位', '2', ['4', '0', '8'], 'easy'],
    ['60731', '千位', '0', ['6', '7', '3'], 'normal'],
    ['89402', '百位', '4', ['8', '9', '0'], 'normal'],
    ['53190', '十位', '9', ['3', '1', '0'], 'hard'],
  ]) {
    P3.fill('3N1', {
      level, prompt: '填上正確的數位數字。',
      text: `${num} 的${place}數字是[${ans}]。`, bank: true, extras,
      hint: '由右邊個位起數：個、十、百、千、萬位。',
      explain: `${num} 的${place}數字是 ${ans}。`,
      hintSpec: HINTS.placeValue(num, place),
    });
  }
  P3.sort('3N1', {
    level: 'normal', prompt: '把下列五位數按大小分類。',
    groups: [
      { name: '小於 40000', items: ['39800', '25400', '19999'] },
      { name: '大於 40000', items: ['40050', '52100', '68000'] },
    ],
    hint: '先比較萬位數字即可快速分類。',
    explain: '萬位小於 4 必小於 40000；40050、52100、68000 大於 40000。',
  });
  P3.match('3N1', {
    level: 'normal', prompt: '把左邊的中文讀法和右邊的五位數配對。',
    pairs: [['三萬零五十', '30050'], ['三萬零五百', '30500'], ['三萬五千', '35000'], ['三萬零五', '30005']],
    hint: '仔細數清楚每一個數位有沒有 0 佔位。',
    explain: '30050, 30500, 35000, 30005 一一對應。',
  });

  // 3N2 & 3N3: 2/3-digit × 1-digit, ÷ 1-digit
  for (const [expr, level] of [['54 × 6', 'easy'], ['87 × 5', 'normal'], ['316 × 4', 'normal'], ['409 × 7', 'hard'], ['275 × 8', 'hard'], ['5 × 12 × 6', 'hard']]) {
    P3.calc('3N2', {
      level, focus: ['乘法'], prompt: `${expr} = ?`, expression: expr,
      hint: '列直式乘法，由個位起逐位相乘並加進位。',
      explain: `${expr} = ${eval(expr.replace(/×/g, '*'))}。`,
    });
  }
  for (const [expr, level] of [['92 ÷ 4', 'easy'], ['144 ÷ 6', 'normal'], ['618 ÷ 3', 'hard'], ['840 ÷ 4', 'normal'], ['735 ÷ 7', 'hard'], ['504 ÷ 8', 'hard']]) {
    P3.calc('3N3', {
      level, focus: ['除法'], prompt: `${expr} = ?`, expression: expr,
      hint: '列長除法，商的某一位不夠除要寫 0 佔位！',
      explain: `${expr} = ${eval(expr.replace('÷', '/'))}。`,
    });
  }
  const p3WordOps = [
    ['3N2', ['乘法', '應用題'], '每箱蘋果重 18 公斤，買 5 箱蘋果共重多少公斤？', '18×5', '公斤', 'easy'],
    ['3N3', ['除法', '應用題'], '216 枝鉛筆平均裝進 6 盒，每盒有多少枝鉛筆？', '216÷6', '枝', 'normal'],
    ['3N4', ['四則混合計算', '應用題'], '一盒顏料 36 元，一枝畫筆 14 元。買 2 盒顏料和 1 枝畫筆共要付多少元？', '2×36+14', '元', 'normal'],
    ['3N4', ['四則混合計算', '應用題'], '小華有 100 元，買了 4 本每本 19 元的練習簿，還剩多少元？', '100-4×19', '元', 'normal'],
    ['3N4', ['四則混合計算', '應用題'], '媽媽買了 3 盒每盒 28 元的蛋撻，付了 100 元，應找回多少元？', '100-3×28', '元', 'hard'],
    ['3N4', ['四則混合計算'], '38 + 9 × 7 = ?', '38+9×7', '', 'normal'],
    ['3N4', ['四則混合計算'], '(45 − 18) × 3 = ?', '(45-18)×3', '', 'normal'],
    ['3N4', ['四則混合計算'], '120 − 8 × 9 = ?', '120-8×9', '', 'hard'],
  ];
  for (const [u, focus, prompt, expression, unit, level] of p3WordOps) {
    P3.calc(u, {
      level, focus, prompt, expression, unit,
      hint: '先括號、再乘除、後加減；應用題先算多件相同物品的總數。',
      explain: `${expression.replace('-', '−')} = ${eval(expression.replace(/×/g, '*').replace(/÷/g, '/'))}${unit ? '（' + unit + '）' : ''}。`,
    });
  }
  P3.choice('3N4', {
    level: 'normal', focus: ['四則混合計算'],
    prompt: '計算：40 − 4 × 7 = ____',
    options: ['252', '12', '28', '16'], answer: 1,
    hint: '沒有括號，先算乘法 4 × 7 再用 40 減去。',
    explain: '4 × 7 = 28，40 − 28 = 12。',
  });
  P3.fill('3N4', {
    level: 'hard', focus: ['四則混合計算'],
    prompt: '計算含括號算式的結果。',
    text: '(16 + 14) × 5 = [150]', bank: true, extras: ['86', '94', '140'],
    hint: '有括號要先算括號裏的 16 + 14，再乘以 5。',
    explain: '16 + 14 = 30，30 × 5 = 150。',
  });
  P3.multi('3N4', {
    level: 'hard', focus: ['四則混合計算'],
    prompt: '下列哪些算式的得數等於 36？請選出所有正確答案。',
    options: ['4 × 8 + 4', '60 − 4 × 6', '(3 + 6) × 4', '50 − 2 × 8', '6 × 5 + 6'],
    answers: [0, 1, 2, 4],
    hint: '按「先括號、再乘除、後加減」逐條驗算。',
    explain: '4×8+4=36、60−24=36、9×4=36、30+6=36；50−16=34。',
    hintSpec: P3.cHint('sort-calc', [{
      ask: '驗算這五條混合算式時，要遵守甚麼運算次序？', accept: 'order',
      tip: '先算括號內，再先乘除、後加減。', example: '例如 60 − 4 × 6 要先算 4 × 6 = 24，再算 60 − 24 = 36。', why: '順序做對才能得出正確結果。',
      mistakes: { lr: '不能忽略先乘除而由左至右亂算！' },
      choices: [['order', '有括號先算括號，再先乘除後加減'], ['lr', '一律由左至右順序計算']],
    }], '逐條算準得數，選出所有等於 36 的算式。', { banner: '混合運算驗算', bins: ['等於 36', '不等於 36'] }),
  });

  // 3N5: more fraction shapes, number lines, same-denom calc & comparisons
  for (const [shape, parts, answer, level] of [
    ['bar', 5, '4/5', 'easy'], ['circle', 4, '1/4', 'ncs'], ['bar', 8, '7/8', 'normal'],
    ['circle', 10, '3/10', 'normal'], ['bar', 9, '5/9', 'hard'], ['circle', 6, '5/6', 'normal'],
  ]) {
    const sh = shape === 'circle' ? '圓形' : '長方形';
    P3.tool('3N5', {
      level, focus: ['分數'], tool: 'fraction', shape, parts, answer,
      prompt: `把${sh}的 ${answer} 塗上顏色。`,
      hint: `整個${sh}分成 ${parts} 等份，看分子塗出相應份數。`,
      explain: `塗出 ${answer.split('/')[0]} 份即為 ${answer}。`,
    });
  }
  for (const [parts, answer, level] of [[3, '2/3', 'easy'], [6, '1/6', 'easy'], [7, '4/7', 'normal'], [10, '9/10', 'hard']]) {
    P3.tool('3N5', {
      level, focus: ['分數'], tool: 'line', from: '0', to: '1', parts, answer, ends: true,
      prompt: `在數線上標出 ${answer}。`,
      hint: `0 到 1 共分 ${parts} 格，從 0 起數 ${answer.split('/')[0]} 格。`,
      explain: `數出 ${answer.split('/')[0]} 格即為 ${answer}。`,
    });
  }
  for (const [expr, ans, op, level] of [
    ['2/9 + 5/9', '7/9', '加法', 'easy'], ['5/12 + 6/12', '11/12', '加法', 'normal'],
    ['9/10 - 3/10', '6/10', '減法', 'easy'], ['1 - 3/8', '5/8', '減法', 'hard'],
  ]) {
    const disp = expr.replace('-', '−');
    P3.calc('3N5', {
      level, focus: ['分數', op], prompt: `${disp} = ?`, expression: expr, answer: ans,
      hint: '同分母加減，分母不變，分子相加或相減；1 可寫成與分母相同的分數。',
      explain: `${disp} = ${ans}。`,
    });
  }
  P3.sort('3N5', {
    level: 'normal', focus: ['分數', '比較大小'],
    prompt: '把下列同分母分數按大於或小於 4/8 分類。',
    groups: [
      { name: '小於 4/8', items: ['1/8', '2/8', '3/8'] },
      { name: '大於 4/8', items: ['5/8', '6/8', '7/8'] },
    ],
    hint: '分母同是 8，直接比較分子大於 4 還是小於 4。',
    explain: '1/8, 2/8, 3/8 小於 4/8；5/8, 6/8, 7/8 大於 4/8。',
  });

  // =========================================================================
  // P4 NUMBER EXPANSION (4N1-4N8) — EXTRA DEEP COVERAGE
  // =========================================================================
  // 4N1 & 4N2: 2/3-digit × 2-digit, ÷ 2-digit
  for (const [expr, level] of [['42 × 18', 'easy'], ['65 × 24', 'normal'], ['136 × 25', 'hard'], ['208 × 34', 'hard'], ['75 × 32', 'normal']]) {
    P4.calc('4N1', {
      level, focus: ['乘法'], prompt: `${expr} = ?`, expression: expr,
      hint: '列兩位數直式乘法：先乘十位（個位補 0）再乘個位，最後相加。',
      explain: `${expr} = ${eval(expr.replace('×', '*'))}。`,
    });
  }
  for (const [expr, level] of [['192 ÷ 16', 'easy'], ['324 ÷ 18', 'normal'], ['525 ÷ 25', 'normal'], ['768 ÷ 32', 'hard'], ['864 ÷ 24', 'hard']]) {
    P4.calc('4N2', {
      level, focus: ['除法'], prompt: `${expr} = ?`, expression: expr,
      hint: '把除數看作最接近的整十數來估商，再乘、減、檢查餘數小於除數。',
      explain: `${expr} = ${eval(expr.replace('÷', '/'))}。`,
    });
  }
  P4.choice('4N1', {
    level: 'normal', focus: ['乘法'],
    prompt: '估算 48 × 31 的積，最接近以下哪一個數？',
    options: ['120', '1200', '1500', '2000'], answer: 2,
    hint: '把 48 約作 50，把 31 約作 30，再算 50 × 30。',
    explain: '48 ≈ 50、31 ≈ 30，50 × 30 = 1500（準確值 1488 最接近 1500）。',
    hintSpec: HINTS.rounding('48', '十位'),
  });
  P4.fill('4N2', {
    level: 'normal', focus: ['除法'],
    prompt: '計算兩位數除法。',
    text: '432 ÷ 18 = [24]', bank: true, extras: ['22', '26', '28'],
    hint: '18 × 20 = 360，餘 72，再算 72 ÷ 18 = 4。',
    explain: '432 ÷ 18 = 24。',
  });

  // 4N3 & 4N4: Multiples, factors, primes, HCF, LCM
  for (const [n, opts, ansIdx, trySizes, level] of [
    [20, ['2', '3', '4', '5', '8'], [0, 2, 3], [2, 3, 4, 5], 'easy'],
    [30, ['3', '4', '5', '6', '9'], [0, 2, 3], [3, 4, 5, 6], 'normal'],
    [36, ['4', '6', '8', '9', '12'], [0, 1, 3, 4], [4, 6, 8, 9], 'hard'],
  ]) {
    P4.multi('4N3', {
      level, prompt: `下列各數中，哪些是 ${n} 的因數？請選出所有正確答案。`,
      options: opts, answers: ansIdx,
      hint: `逐個選項用 ${n} 試除，餘數為 0 就是 ${n} 的因數。`,
      explain: `能整除 ${n} 的選項為：${ansIdx.map(i => opts[i]).join('、')}。`,
      hintSpec: HINTS.divisors(n, trySizes),
    });
  }
  for (const [d, opts, ansIdx, level] of [
    [8, ['16', '20', '24', '32', '36'], [0, 2, 3], 'easy'],
    [9, ['18', '24', '27', '45', '52'], [0, 2, 3], 'normal'],
    [15, ['15', '25', '30', '45', '50'], [0, 2, 3], 'hard'],
  ]) {
    P4.multi('4N3', {
      level, prompt: `下列各數中，哪些是 ${d} 的倍數？請選出所有正確答案。`,
      options: opts, answers: ansIdx,
      hint: `檢查每個數能否被 ${d} 整除（${d}×1, ${d}×2, ${d}×3…）。`,
      explain: `${d} 的倍數為：${ansIdx.map(i => opts[i]).join('、')}。`,
      hintSpec: HINTS.multiples(d),
    });
  }
  for (const [n, divs, level] of [
    [16, [1, 2, 4, 8, 16], 'normal'],
    [20, [1, 2, 4, 5, 10, 20], 'normal'],
    [24, [1, 2, 3, 4, 6, 8, 12, 24], 'hard'],
  ]) {
    P4.calc('4N3', {
      level, prompt: `${n} 的所有因數的總和是多少？`,
      expression: divs.join('+'), answer: String(divs.reduce((a, b) => a + b, 0)),
      hint: `用乘法因數對找齊 ${n} 的全部因數（別漏了 1 和 ${n}），再相加。`,
      explain: `${n} 的因數為 ${divs.join('、')}，總和是 ${divs.reduce((a, b) => a + b, 0)}。`,
    });
  }
  for (const [mode, x, y, ans, extras, level] of [
    ['hcf', 18, 24, '6', ['2', '3', '12'], 'normal'],
    ['hcf', 20, 30, '10', ['2', '5', '60'], 'easy'],
    ['lcm', 4, 6, '12', ['2', '24', '10'], 'easy'],
    ['lcm', 6, 10, '30', ['2', '15', '60'], 'normal'],
    ['lcm', 8, 10, '40', ['2', '20', '80'], 'hard'],
  ]) {
    const label = mode === 'hcf' ? '最大公因數' : '最小公倍數';
    P4.fill('4N4', {
      level, prompt: `求出兩數的${label}。`,
      text: `${x} 和 ${y} 的${label}是[${ans}]。`, bank: true, extras,
      hint: mode === 'hcf' ? `列出 ${x} 和 ${y} 的因數，找共同最大數。` : `順序寫出 ${x} 和 ${y} 的倍數，找第一個共同數。`,
      explain: `${x} 和 ${y} 的${label}是 ${ans}。`,
      hintSpec: HINTS.hcfLcm(mode, x, y),
    });
  }
  P4.sort('4N3', {
    level: 'normal', prompt: '把下列各數按是否為 3 的倍數分類。',
    groups: [
      { name: '是 3 的倍數', items: ['27', '42', '105'] },
      { name: '不是 3 的倍數', items: ['25', '43', '104'] },
    ],
    hint: '把各位數字相加，和能被 3 整除就是 3 的倍數！',
    explain: '27(2+7=9)、42(4+2=6)、105(1+0+5=6) 是 3 的倍數；其餘不是。',
  });
  P4.order('4N3', {
    level: 'easy', prompt: '把 8 的首四個倍數由小至大排列。',
    items: ['8', '16', '24', '32'],
    hint: '順次計算 8×1、8×2、8×3、8×4。',
    explain: '8 的首四個倍數由小至大是 8、16、24、32。',
  });
  P4.match('4N4', {
    level: 'normal', prompt: '把左邊的兩數和右邊對應的最大公因數（HCF）配對。',
    pairs: [['8 和 12', '4'], ['10 和 15', '5'], ['12 和 18', '6'], ['14 和 21', '7']],
    hint: '分別找出每組兩數的最大公因數。',
    explain: 'HCF(8,12)=4，HCF(10,15)=5，HCF(12,18)=6，HCF(14,21)=7。',
  });

  // 4N5: Mixed operations & word problems
  for (const [expr, level] of [
    ['96 ÷ 8 + 25', 'easy'], ['150 - 72 ÷ 6', 'normal'], ['(48 + 36) ÷ 7', 'normal'],
    ['24 × 5 - 36 ÷ 4', 'hard'], ['(100 - 28) ÷ 9 × 6', 'hard'], ['18 + 12 × 6 - 30', 'normal'],
  ]) {
    const disp = expr.replace(/-/g, '−');
    P4.calc('4N5', {
      level, focus: ['四則混合計算'], prompt: `${disp} = ?`, expression: expr,
      hint: '有括號先算括號內；再先乘除、後加減；同級運算由左至右。',
      explain: `${disp} = ${eval(expr.replace(/×/g, '*').replace(/÷/g, '/'))}。`,
    });
  }
  P4.match('4N5', {
    level: 'normal', focus: ['四則混合計算'],
    prompt: '把左邊的四則混合算式和右邊正確的結果配對。',
    pairs: [['20 + 15 × 4', '80'], ['(20 + 15) × 4', '140'], ['100 − 60 ÷ 5', '88'], ['(100 − 60) ÷ 5', '8']],
    hint: '比較有沒有括號對運算次序的影響，逐條算準。',
    explain: '20+60=80，35×4=140，100−12=88，40÷5=8。',
  });

  // 4N6: Fractions (II) — tools, calculations, conversions, comparisons
  for (const [shape, parts, answer, level] of [
    ['bar', 12, '5/6', 'normal'], ['circle', 10, '4/5', 'normal'], ['bar', 8, '1/2', 'easy'], ['circle', 6, '5/6', 'easy'],
  ]) {
    const sh = shape === 'circle' ? '圓形' : '長方形';
    P4.tool('4N6', {
      level, focus: ['分數'], tool: 'fraction', shape, parts, answer,
      prompt: `把${sh}的 ${answer} 塗上顏色。`,
      hint: `把 ${answer} 擴分成以 ${parts} 為分母的等值分數，再塗出對應份數。`,
      explain: `擴分成分母 ${parts} 後塗色即可。`,
    });
  }
  for (const [from, to, parts, answer, level] of [
    ['0', '1', 12, '3/4', 'normal'], ['0', '1', 6, '2/3', 'easy'], ['0', '2', 8, '7/4', 'hard'],
    ['0', '1', 10, '0.4', 'easy'], ['1', '2', 10, '1.3', 'normal'], ['2', '3', 10, '2.8', 'hard'],
  ]) {
    const unitCode = /\./.test(answer) ? '4N7' : '4N6';
    P4.tool(unitCode, {
      level, focus: [/\./.test(answer) ? '小數' : '分數'], tool: 'line', from, to, parts, answer, ends: true,
      prompt: `在數線上標出 ${answer}。`,
      hint: `先算出 ${from} 到 ${to} 平均分成 ${parts} 格時每小格代表多少，再從 ${from} 開始數。`,
      explain: `按每小格刻度標出 ${answer}。`,
    });
  }
  for (const [expr, ans, op, level] of [
    ['3/10 + 5/10', '4/5', '加法', 'normal'],
    ['11/12 - 5/12', '1/2', '減法', 'normal'],
    ['7/8 + 5/8 - 3/8', '9/8', '四則混合計算', 'hard'],
    ['1 - 3/10 - 2/10', '1/2', '減法', 'hard'],
  ]) {
    const disp = expr.replace(/-/g, '−');
    P4.calc('4N6', {
      level, focus: ['分數', op], prompt: `${disp} = ?（用最簡分數作答）`, expression: expr, answer: ans,
      hint: '同分母加減，分母不變，分子計算後約成最簡分數。',
      explain: `${disp} 化簡後得 ${ans}。`,
    });
  }
  P4.order('4N6', {
    level: 'normal', focus: ['分數', '比較大小'],
    prompt: '把下列分數由小至大排列。',
    items: ['3/8', '1/2', '5/8', '7/8'],
    hint: '把 1/2 擴分成 4/8，四個分數全部同分母後直接比分子。',
    explain: '3/8 < 4/8 (1/2) < 5/8 < 7/8。',
  });
  P4.match('4N6', {
    level: 'normal', focus: ['分數'],
    prompt: '把左邊的假分數和右邊相等的帶分數配對。',
    pairs: [['7/3', '2 1/3'], ['9/4', '2 1/4'], ['11/5', '2 1/5'], ['13/6', '2 1/6']],
    hint: '用分子除以分母，商是整數，餘數作新分子。',
    explain: '7/3=2 1/3，9/4=2 1/4，11/5=2 1/5，13/6=2 1/6。',
  });

  // 4N7 & 4N8: More decimal ordering, multi, matching, sorting, add/sub
  for (const [items, asc, level] of [
    [['0.409', '0.49', '0.5', '0.54'], true, 'normal'],
    [['2.8', '2.75', '2.705', '2.085'], false, 'hard'],
    [['1.06', '1.6', '1.62', '1.65'], true, 'easy'],
  ]) {
    P4.order('4N7', {
      level, focus: ['小數', '比較大小'],
      prompt: asc ? '把下列小數由小至大排列。' : '把下列小數由大至小排列。',
      items, hint: '對齊小數點（空位可補 0），從最高位逐位向右比較。',
      explain: `${asc ? '由小至大' : '由大至小'}順序為：${items.join('、')}。`,
    });
  }
  P4.multi('4N7', {
    level: 'normal', focus: ['小數', '比較大小'],
    prompt: '下列各小數中，哪些大於 0.6？請選出所有正確答案。',
    options: ['0.59', '0.61', '0.7', '0.068', '0.605'], answers: [1, 2, 4],
    hint: '把 0.6 寫成 0.600，對齊小數點逐位比較。',
    explain: '0.61、0.7、0.605 都大於 0.600；0.59 和 0.068 小於 0.600。',
    hintSpec: HINTS.decimalCompare(),
  });
  for (const [expr, op, level] of [
    ['7.45 + 3.8', '加法', 'easy'], ['12.6 + 8.75', '加法', 'normal'],
    ['9.4 - 3.65', '減法', 'normal'], ['20 - 6.48', '減法', 'hard'],
    ['4.8 + 6.35 - 3.7', '四則混合計算', 'hard'],
  ]) {
    const disp = expr.replace(/-/g, '−');
    P4.calc('4N8', {
      level, focus: ['小數', op], prompt: `${disp} = ?`, expression: expr,
      hint: '列小數直式務必對齊小數點，數位不足處補 0 再加減。',
      explain: `${disp} = ${Number(eval(expr).toFixed(4))}。`,
    });
  }
  P4.choice('4N8', {
    level: 'normal', focus: ['小數', '減法'],
    prompt: '計算：10 − 3.45 = ____',
    options: ['7.45', '6.55', '6.65', '7.55'], answer: 1,
    hint: '把 10 寫成 10.00，對齊小數點再逐位退位減 3.45。',
    explain: '10.00 − 3.45 = 6.55。',
  });
  P4.fill('4N8', {
    level: 'normal', focus: ['小數', '減法'],
    prompt: '計算小數減法的結果。',
    text: '8.2 − 2.75 = [5.45]', bank: true, extras: ['5.55', '6.45', '6.55'],
    hint: '把 8.2 寫成 8.20，對齊小數點再減 2.75。',
    explain: '8.20 − 2.75 = 5.45。',
  });

  // =========================================================================
  // P5 NUMBER EXPANSION (5N1-5N5)
  // =========================================================================
  // 5N1: multi-digit & rounding
  for (const [num, target, ans, extras, level] of [
    ['834200', '萬位', '830000', ['840000', '800000', '834000'], 'easy'],
    ['2678000', '十萬位', '2700000', ['2600000', '3000000', '2680000'], 'normal'],
    ['5492000', '百萬位', '5000000', ['6000000', '5500000', '5400000'], 'hard'],
  ]) {
    P5.fill('5N1', {
      level, prompt: '按四捨五入求近似值。',
      text: `把 ${num} 四捨五入取至${target}是[${ans}]。`, bank: true, extras,
      hint: `看「${target}」右邊緊鄰那一位數字：0–4 捨去，5–9 進 1。`,
      explain: `${num} 取至${target}是 ${ans}。`,
      hintSpec: HINTS.rounding(num, target),
    });
  }
  P5.sort('5N1', {
    level: 'normal', prompt: '把下列各數按四捨五入取至萬位後的結果分類。',
    groups: [
      { name: '約等於 450000', items: ['446800', '452100', '454900'] },
      { name: '約等於 460000', items: ['455000', '458900', '463200'] },
    ],
    hint: '看每個數的千位數字：千位 5–9 進 1，千位 0–4 捨去。',
    explain: '446800, 452100, 454900 約為 450000；455000, 458900, 463200 約為 460000。',
  });

  // 5N2: Unlike-denom fractions (calc, choice, fill, order, match, sort, multi, tool)
  for (const [expr, ans, level] of [
    ['1/2 + 1/3', '5/6', 'easy'], ['2/3 + 1/4', '11/12', 'normal'],
    ['3/5 + 1/2', '11/10', 'hard'], ['3/4 - 2/5', '7/20', 'normal'],
    ['7/8 - 1/3', '13/24', 'hard'], ['2/3 - 1/6', '1/2', 'easy'],
    ['5/6 - 3/8', '11/24', 'hard'], ['3/4 + 1/6 - 1/2', '5/12', 'hard'],
  ]) {
    const disp = expr.replace('-', '−');
    P5.calc('5N2', {
      level, focus: ['分數'], prompt: `${disp} = ?（用最簡分數作答）`, expression: expr, answer: ans,
      hint: '先找兩個分母的最小公倍數通分，再加減分子，最後約成最簡分數。',
      explain: `通分並約簡得 ${ans}。`,
    });
  }
  for (const [shape, parts, answer, level] of [['bar', 10, '3/5', 'easy'], ['circle', 12, '5/6', 'normal'], ['bar', 12, '1/4', 'easy']]) {
    const sh = shape === 'circle' ? '圓形' : '長方形';
    P5.tool('5N2', {
      level, focus: ['分數'], tool: 'fraction', shape, parts, answer,
      prompt: `把${sh}的 ${answer} 塗上顏色。`,
      hint: `把 ${answer} 擴分成以 ${parts} 為分母的等值分數再塗色。`,
      explain: `擴分至分母 ${parts} 後塗色。`,
    });
  }
  for (const [parts, answer, level] of [[12, '5/6', 'normal'], [10, '7/10', 'easy'], [12, '7/12', 'normal']]) {
    P5.tool('5N2', {
      level, focus: ['分數'], tool: 'line', from: '0', to: '1', parts, answer, ends: true,
      prompt: `在數線上標出 ${answer}。`,
      hint: `0 到 1 共分 ${parts} 格，將 ${answer} 化成分母 ${parts} 再數格。`,
      explain: `標出 ${answer} 的位置。`,
    });
  }
  P5.order('5N2', {
    level: 'normal', focus: ['分數', '比較大小'],
    prompt: '把下列分數由大至小排列。',
    items: ['5/6', '3/4', '2/3', '1/2'],
    hint: '全部通分成分母 12：10/12、9/12、8/12、6/12，由大至小排。',
    explain: '5/6 > 3/4 > 2/3 > 1/2。',
  });
  P5.match('5N2', {
    level: 'normal', focus: ['分數'],
    prompt: '把左邊的異分母分數算式和右邊的最簡結果配對。',
    pairs: [['1/2 + 1/6', '2/3'], ['1/2 − 1/6', '1/3'], ['1/3 + 1/6', '1/2'], ['1/2 + 1/4', '3/4']],
    hint: '先通分成分母 6 或 4，算出分子後約成最簡分數。',
    explain: '1/2+1/6=2/3，1/2−1/6=1/3，1/3+1/6=1/2，1/2+1/4=3/4。',
  });

  // 5N3, 5N4, 5N5: Fraction mul/div & Decimal mul
  for (const [expr, ans, unitCode, focusOp, level] of [
    ['3/5 × 10', '6', '5N3', '乘法', 'easy'],
    ['5/8 × 4/15', '1/6', '5N3', '乘法', 'normal'],
    ['3/4 × 8/9', '2/3', '5N3', '乘法', 'normal'],
    ['4/5 ÷ 2', '2/5', '5N5', '除法', 'easy'],
    ['3/8 ÷ 3/4', '1/2', '5N5', '除法', 'normal'],
    ['9 ÷ 3/5', '15', '5N5', '除法', 'hard'],
    ['1.8 × 5', '9', '5N4', '乘法', 'easy'],
    ['3.2 × 1.5', '4.8', '5N4', '乘法', 'normal'],
    ['0.45 × 100', '45', '5N4', '乘法', 'easy'],
    ['25.4 × 0.01', '0.254', '5N4', '乘法', 'hard'],
    ['1.25 × 0.8', '1', '5N4', '乘法', 'hard'],
  ]) {
    P5.calc(unitCode, {
      level, focus: [unitCode === '5N4' ? '小數' : '分數', focusOp],
      prompt: `${expr} = ?${unitCode !== '5N4' && ans.includes('/') ? '（用最簡分數作答）' : ''}`,
      expression: expr.replace(/(\d+\/\d+)/g, '($1)'), answer: ans,
      hint: unitCode === '5N5' ? '除以分數等於乘以倒數，先約分再相乘。' : unitCode === '5N4' ? '先當整數相乘，再按兩數的小數位數總和點小數點。' : '分數乘法先交叉約分，再分子乘分子、分母乘分母。',
      explain: `${expr} = ${ans}。`,
    });
  }
  P5.multi('5N4', {
    level: 'normal', focus: ['小數', '乘法'],
    prompt: '下列哪些算式的結果等於 3.6？請選出所有正確答案。',
    options: ['0.36 × 10', '36 × 0.1', '360 × 0.01', '0.036 × 10', '1.8 × 2'],
    answers: [0, 1, 2, 4],
    hint: '乘 10/100 小數點右移，乘 0.1/0.01 小數點左移，逐條檢查。',
    explain: '0.36×10=3.6、36×0.1=3.6、360×0.01=3.6、1.8×2=3.6；0.036×10=0.36。',
    hintSpec: P5.cHint('sort-calc', [{
      ask: '檢查乘以 10、0.1、0.01 的結果時，小數點要向哪邊移？', accept: 'dir',
      tip: '乘 10 右移 1 位；乘 0.1 左移 1 位；乘 0.01 左移 2 位。', example: '例如 36 × 0.1 = 3.6，360 × 0.01 = 3.6。', why: '數準小數點移位方向與位數。',
      mistakes: { wrong: '乘以 0.1 或 0.01 會變小，小數點向左移！' },
      choices: [['dir', '乘 10 右移，乘 0.1/0.01 左移'], ['wrong', '所有乘法一律向右移']],
    }], '逐條驗算五個選項，選出所有等於 3.6 的算式。', { banner: '小數點移位驗算', bins: ['等於 3.6', '不等於 3.6'] }),
  });

  // =========================================================================
  // P6 NUMBER EXPANSION (6N1-6N4)
  // =========================================================================
  // 6N1: Decimal division & mixed ops
  for (const [expr, ans, level] of [
    ['6.3 ÷ 9', '0.7', 'easy'], ['14.4 ÷ 1.2', '12', 'normal'],
    ['9.6 ÷ 0.4', '24', 'normal'], ['18 ÷ 0.25', '72', 'hard'],
    ['325 ÷ 1000', '0.325', 'easy'], ['0.84 ÷ 0.01', '84', 'normal'],
    ['4.8 ÷ 0.6 + 2.5 × 4', '18', 'hard'], ['(12.5 - 3.5) ÷ 1.5', '6', 'hard'],
  ]) {
    const disp = expr.replace('-', '−');
    P6.calc('6N1', {
      level, focus: ['小數', '四則混合計算'], prompt: `${disp} = ?`, expression: expr, answer: ans,
      hint: '除數為小數時，先與被除數同乘 10 或 100 化為整數除數，再依四則次序計算。',
      explain: `${disp} = ${ans}。`,
    });
  }
  P6.choice('6N1', {
    level: 'normal', focus: ['小數'],
    prompt: '計算 7.2 ÷ 0.09 的結果與下列哪一條算式相同？',
    options: ['72 ÷ 9', '720 ÷ 9', '7.2 ÷ 9', '7200 ÷ 9'], answer: 1,
    hint: '把除數 0.09 乘 100 變成整數 9，被除數 7.2 也要同時乘以 100！',
    explain: '被除數與除數同乘 100：7.2×100 = 720，0.09×100 = 9，即 720 ÷ 9。',
    hintSpec: P6.cHint('format', [{
      ask: '要把除數 0.09 化成整數 9，被除數 7.2 要同時怎樣變？', accept: 'mul100',
      tip: '0.09 有兩位小數，乘 100 變成 9；商不變性質要求被除數也同時乘 100。', example: '例如 1.2 ÷ 0.04 ＝ 120 ÷ 4。', why: '被除數與除數同乘相同倍數，商不變。',
      mistakes: { mul10: '只乘 10 會把 0.09 變成 0.9，仍不是整數！要乘 100！' },
      choices: [['mul100', '兩者同時乘以 100（小數點右移 2 位）'], ['mul10', '被除數只乘 10，除數乘 100']],
    }], '把 7.2 乘 100 後選出等值算式。', { banner: '小數除法商不變性質', diagramNote: '被除數與除數同乘 100' }),
  });

  // 6N2 & 6N3: Decimal/Fraction/Percent conversions, order, match, sort, multi, tools
  for (const [dec, frac, extras, level] of [
    ['0.125', '1/8', ['1/4', '1/5', '3/8'], 'normal'],
    ['0.625', '5/8', ['3/5', '3/8', '7/8'], 'hard'],
    ['0.4', '2/5', ['1/4', '3/5', '4/5'], 'easy'],
    ['0.85', '17/20', ['8/10', '19/20', '7/20'], 'hard'],
  ]) {
    P6.fill('6N2', {
      level, focus: ['小數', '分數'], prompt: '把小數化成最簡分數。',
      text: `${dec} 化成最簡分數是[${frac}]。`, bank: true, extras,
      hint: '先按小數位數寫成分母為 10、100 或 1000 的分數，再約至最簡。',
      explain: `${dec} 化簡得 ${frac}。`,
    });
  }
  for (const [pct, dec, extras, level] of [
    ['35%', '0.35', ['3.5', '0.035', '35'], 'easy'],
    ['8%', '0.08', ['0.8', '0.008', '8'], 'normal'],
    ['125%', '1.25', ['0.125', '12.5', '1.025'], 'hard'],
  ]) {
    P6.fill('6N3', {
      level, focus: ['百分數', '小數'], prompt: '把百分數化成小數。',
      text: `${pct} 化成小數是[${dec}]。`, bank: true, extras,
      hint: '去掉百分號並除以 100（小數點向左移 2 位）。',
      explain: `${pct} = ${dec}。`,
    });
  }
  P6.order('6N3', {
    level: 'normal', focus: ['百分數', '小數', '分數', '比較大小'],
    prompt: '把下列各數由大至小排列。',
    items: ['4/5', '78%', '0.75', '7/10'],
    hint: '全部化成百分數：80%、78%、75%、70%，由大至小排。',
    explain: '80% (4/5) > 78% > 75% (0.75) > 70% (7/10)。',
  });
  P6.match('6N3', {
    level: 'normal', focus: ['百分數', '分數', '小數'],
    prompt: '把左邊的分數和右邊相等的百分數配對。',
    pairs: [['1/5', '20%'], ['3/4', '75%'], ['1/8', '12.5%'], ['2/5', '40%']],
    hint: '把分數乘以 100% 算出對應百分數。',
    explain: '1/5=20%，3/4=75%，1/8=12.5%，2/5=40%。',
  });
  P6.sort('6N3', {
    level: 'hard', focus: ['百分數', '比較大小'],
    prompt: '把下列各數按大於或小於 25% 分類。',
    groups: [
      { name: '小於 25%', items: ['0.2', '1/5', '18%'] },
      { name: '大於 25%', items: ['0.3', '3/10', '28%'] },
    ],
    hint: '把所有分數和小數統一化成百分數再跟 25% 比較。',
    explain: '20%, 20%, 18% 小於 25%；30%, 30%, 28% 大於 25%。',
  });
  P6.multi('6N3', {
    level: 'normal', focus: ['百分數', '比較大小'],
    prompt: '下列各數中，哪些大於 60%？請選出所有正確答案。',
    options: ['0.58', '5/8', '0.65', '3/5', '7/10'],
    answers: [1, 2, 4],
    hint: '把各數化成百分數或小數：5/8 = 62.5%，3/5 = 60%（等於，不是大於！）。',
    explain: '5/8 (62.5%)、0.65 (65%)、7/10 (70%) 均大於 60%；3/5 剛好等於 60%。',
    hintSpec: HINTS.fracCompare(),
  });
  for (const [shape, parts, answer, pct, level] of [['bar', 20, '7/20', '35%', 'normal'], ['circle', 10, '7/10', '70%', 'easy']]) {
    const sh = shape === 'circle' ? '圓形' : '長方形';
    P6.tool('6N3', {
      level, focus: ['百分數', '分數'], tool: 'fraction', shape, parts, answer,
      prompt: `把${sh}的 ${answer}（即 ${pct}）塗上顏色。`,
      hint: `整個圖形共有 ${parts} 格，塗出對應 ${answer} 的格數。`,
      explain: `塗出 ${answer.split('/')[0]} 格即代表 ${answer}（${pct}）。`,
    });
  }
  for (const [parts, answer, level] of [[10, '0.2', 'easy'], [8, '3/8', 'normal'], [5, '0.8', 'easy']]) {
    P6.tool('6N2', {
      level, focus: ['小數', '分數'], tool: 'line', from: '0', to: '1', parts, answer, ends: true,
      prompt: `在數線上標出 ${answer}。`,
      hint: `0 到 1 共分成 ${parts} 格，先算每小格是多少，再由 0 數出位置。`,
      explain: `標出 ${answer}。`,
    });
  }

  // 6N4: More percentage word problems (NO discounts/interest!)
  const pctExtra6N4 = [
    ['校隊原有 50 名隊員，新學年增加了 16%。校隊現有多少名隊員？', '50+50×16÷100', '58', '名', 'normal'],
    ['果園去年收成 120 公斤橙，今年增加了 25%。今年收成多少公斤橙？', '120+120×25÷100', '150', '公斤', 'normal'],
    ['水池原有 80 公升水，蒸發及用去了 15%。水池還剩多少公升水？', '80-80×15÷100', '68', '公升', 'normal'],
    ['一條長 60 米的彩帶，用去了 30%，用去了多少米？', '60×30÷100', '18', '米', 'easy'],
    ['圖書室有 300 本中文書，其中 40% 是故事書。故事書有多少本？', '300×40÷100', '120', '本', 'easy'],
    ['上週展覽有 400 名參觀者，本週參觀人數減少了 25%。本週有多少名參觀者？', '400-400×25÷100', '300', '名', 'hard'],
  ];
  for (const [prompt, expression, answer, unit, level] of pctExtra6N4) {
    P6.calc('6N4', {
      level, focus: ['百分數', '應用題'], prompt, expression, answer, unit,
      hint: '先把總數乘以百分數求出變化量或部分量，再看題目是否需要加減。',
      explain: `計算得出 ${answer}（${unit}）。`,
    });
  }
}

module.exports = { expandNumber };
