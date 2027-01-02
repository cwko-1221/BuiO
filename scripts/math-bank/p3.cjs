'use strict';

// 小三 (P3) 香港教育局小學數學課程題庫 (13 個單元：3N1-3N5, 3M1-3M5, 3S1-3S2, 3D1)
// 嚴守小三課程界線：三角形只按邊長和直角分類（不考度數、不考銳角/鈍角三角形、不考底角定理）；磅秤/量杯/間尺全用整數刻度。

const { makeBankCollector, HINTS } = require('./helpers.cjs');

module.exports = function buildP3() {
  const b = makeBankCollector('P3');

  // =========================================================================
  // 3N1：五位數（萬位至個位位值、大小比較、排序、組數）
  // =========================================================================
  const pv3N1 = [
    ['57019', '百位', '0', ['7', '1', '0', '5'], 2, 'easy'],
    ['84260', '萬位', '8', ['8', '4', '2', '6'], 0, 'easy'],
    ['30945', '千位', '0', ['3', '0', '9', '4'], 1, 'normal'],
    ['61807', '十位', '0', ['8', '0', '7', '1'], 1, 'normal'],
    ['49523', '萬位', '4', ['9', '5', '4', '2'], 2, 'ncs'],
  ];
  for (const [num, place, ans, options, answer, level] of pv3N1) {
    b.choice('3N1', {
      level, prompt: `${num} 的${place}數字是甚麼？`, options, answer,
      hint: '由右至左依次是：個位、十位、百位、千位、萬位。',
      explain: `${num} 的${place}數字是 ${ans}。`,
      hintSpec: HINTS.placeValue(num, place),
    });
  }
  b.choice('3N1', {
    level: 'normal',
    prompt: '「四萬零八百零六」寫成阿拉伯數字是多少？',
    options: ['4086', '40806', '48006', '40086'], answer: 1,
    hint: '萬位是 4，千位和十位沒有都要寫 0 佔位。',
    explain: '四萬零八百零六寫作 40806。',
    hintSpec: HINTS.placeValue('40806', '萬位至個位'),
  });
  b.fill('3N1', {
    level: 'normal',
    prompt: '填上正確的五位數。',
    text: '由 7 個萬、3 個千和 5 個十組成的數是[73050]。',
    bank: true, extras: ['7350', '73500', '70350'],
    hint: '百位和個位沒有，都要補 0 佔位。',
    explain: '70000 + 3000 + 50 = 73050。',
    hintSpec: HINTS.placeValue('73050', '百位與個位'),
  });
  b.order('3N1', {
    level: 'normal',
    prompt: '把下列五位數由小至大排列。',
    items: ['20560', '20650', '25060', '26050'],
    hint: '萬位都是 2，由千位起逐位向右比較。',
    explain: '20560 < 20650 < 25060 < 26050。',
  });
  b.order('3N1', {
    level: 'hard',
    prompt: '把下列各數由大至小排列。',
    items: ['61020', '60210', '60120', '9850'],
    hint: '先比較位數多少（五位數一定大於四位數），再由最高位比較。',
    explain: '61020 > 60210 > 60120 > 9850。',
  });
  b.multi('3N1', {
    level: 'hard',
    prompt: '下列各數中，哪些大於 50000？請選出所有正確答案。',
    options: ['49999', '50001', '54200', '48900', '60010'],
    answers: [1, 2, 4],
    hint: '先比較萬位數字，萬位是 5 時再看後面是否大於 0。',
    explain: '50001、54200、60010 大於 50000；49999 和 48900 小於 50000。',
    hintSpec: b.cHint('order-compare', [{
      ask: '比較五位數是否大於 50000，先看哪一位？', accept: 'high',
      tip: '先看萬位：萬位大於 5 一定大；萬位等於 5 且其餘位不全是 0 也大於 50000。', example: '例如 50008 萬位是 5 且個位是 8，大於 50000。', why: '由最高數位開始比較。',
      mistakes: { ones: '49999 個位是 9 但萬位只有 4，小於 50000！' },
      choices: [['high', '先比萬位，再逐位向右比'], ['ones', '先比個位是不是 9']],
    }], '逐個選項跟 50000 比較，選出所有正確答案。', { asc: true, mode: 'integer' }),
  });

  // =========================================================================
  // 3N2：乘法(一)（兩位/三位數乘一位數、連乘、應用題）
  // =========================================================================
  const mul3N2 = [
    ['每盒有 126 粒珠，3 盒共有多少粒珠？', '126×3', '粒', 'normal'],
    ['每箱有 24 樽水，4 箱一共有多少樽水？', '24×4', '樽', 'easy'],
    ['每張門票售 38 元，買 6 張門票共要付多少元？', '38×6', '元', 'normal'],
    ['每層書架放 145 本書，5 層書架一共放了多少本書？', '145×5', '本', 'hard'],
    ['每袋白米重 205 克，4 袋白米共重多少克？', '205×4', '克', 'normal'],
    ['每盒鉛筆有 12 枝，每箱有 6 盒，4 箱共有多少枝鉛筆？', '4×6×12', '枝', 'hard'],
    ['每包餅乾有 32 塊，買 3 包共有多少塊餅乾？', '32×3', '塊', 'ncs'],
  ];
  for (const [prompt, expression, unit, level] of mul3N2) {
    b.calc('3N2', {
      level, focus: ['乘法', '應用題'], prompt, expression, unit,
      hint: '列直式乘法，由個位乘起，滿十記得向前一位進位。',
      explain: `${expression} = ${eval(expression.replace(/×/g, '*'))}（${unit}）。`,
    });
  }
  const arith3N2 = [
    ['43 × 2', '86', 'easy'], ['68 × 4', '272', 'normal'], ['234 × 3', '702', 'normal'],
    ['308 × 6', '1848', 'hard'], ['125 × 8', '1000', 'hard'],
  ];
  for (const [expr, ans, level] of arith3N2) {
    b.calc('3N2', {
      level, focus: ['乘法'], prompt: `${expr} = ?`, expression: expr, answer: ans,
      hint: '乘數依次乘被乘數的個位、十位、百位，別漏加進位（中間有 0 也要乘）。',
      explain: `${expr} = ${ans}。`,
    });
  }
  b.fill('3N2', {
    level: 'normal', focus: ['乘法'],
    prompt: '填上正確的乘積。',
    text: '108 × 5 = [540]', bank: true, extras: ['504', '545', '5040'],
    hint: '個位 8 × 5 = 40 寫 0 進 4，十位 0 × 5 + 4 = 4，百位 1 × 5 = 5。',
    explain: '108 × 5 = 540。',
  });
  b.match('3N2', {
    level: 'normal', focus: ['乘法'],
    prompt: '把左邊的乘法算式和右邊的得數配對。',
    pairs: [['25 × 4', '100'], ['36 × 3', '108'], ['120 × 5', '600'], ['204 × 2', '408']],
    hint: '逐題用直式或心算求出左邊的積。',
    explain: '25×4=100，36×3=108，120×5=600，204×2=408。',
  });

  // =========================================================================
  // 3N3：除法(一)（兩位/三位數除以一位數、有餘數進一/去尾應用題）
  // =========================================================================
  const div3N3 = [
    ['168 張卡平均分給 7 人，每人有多少張？', '168÷7', '張', 'normal'],
    ['96 粒朱古力平均裝進 4 個禮盒，每個禮盒有多少粒？', '96÷4', '粒', 'easy'],
    ['315 本筆記簿平均分給 5 班，每班有多少本？', '315÷5', '本', 'normal'],
    ['424 枝顏色筆平均裝入 4 個大箱，每個大箱有多少枝？', '424÷4', '枝', 'hard'],
    ['84 個橙平均分給 6 組，每組有多少個？', '84÷6', '個', 'ncs'],
  ];
  for (const [prompt, expression, unit, level] of div3N3) {
    b.calc('3N3', {
      level, focus: ['除法', '應用題'], prompt, expression, unit,
      hint: '列長除法由最高位除起；中間不夠除時，記得在商補 0 佔位。',
      explain: `${expression} = ${eval(expression.replace('÷', '/'))}（${unit}）。`,
    });
  }
  // 有餘數進一法與去尾法 (3N3) — triggers `remainder` interactive board!
  const rem3N3 = [
    ['26 名學生乘坐小巴，每輛小巴最多可坐 8 人。最少需要多少輛小巴？', '4', '輛', 'normal', '26 ÷ 8 = 3 餘 2，剩下的 2 人也要多安排 1 輛小巴，共需 4 輛。'],
    ['35 名同學乘船遊覽，每艘小船最多載 6 人。最少需要租多少艘小船？', '6', '艘', 'normal', '35 ÷ 6 = 5 餘 5，餘下 5 人還需多 1 艘船，共需 6 艘。'],
    ['50 粒曲奇，每盒最多裝 8 粒，最多可裝滿多少盒？', '6', '盒', 'normal', '50 ÷ 8 = 6 餘 2，剩下的 2 粒不夠裝滿一盒，最多裝滿 6 盒。'],
    ['45 枝花，每束紮 7 枝，最多可以紮成多少束？', '6', '束', 'hard', '45 ÷ 7 = 6 餘 3，剩下的 3 枝不夠紮 1 束，最多紮成 6 束。'],
  ];
  for (const [prompt, answer, unit, level, explain] of rem3N3) {
    b.calc('3N3', {
      level, focus: ['除法', '應用題'], prompt, answer, unit,
      hint: '先用除法求出商和餘數，再看題目問「最少需要」還是「最多裝滿」。',
      explain,
    });
  }
  const arith3N3 = [
    ['78 ÷ 3', '26', 'easy'], ['312 ÷ 3', '104', 'hard'], ['640 ÷ 8', '80', 'normal'], ['525 ÷ 5', '105', 'hard'],
  ];
  for (const [expr, ans, level] of arith3N3) {
    b.calc('3N3', {
      level, focus: ['除法'], prompt: `${expr} = ?`, expression: expr, answer: ans,
      hint: '長除法逐位試商，某一位不夠除要補 0。',
      explain: `${expr} = ${ans}。`,
    });
  }

  // =========================================================================
  // 3N4：四則運算(一)（乘加、乘減、括號、兩步應用題）
  // =========================================================================
  const mixWord3N4 = [
    ['媽媽買了 3 盒每盒 40 元的餅乾和一包 12 元的糖。一共要付多少元？', '3×40+12', '元', 'normal'],
    ['小琪買了 6 包每包 8 元的餅乾，付了 50 元。應找回多少元？', '50-6×8', '元', 'normal'],
    ['小美買了 4 包花種子，每包 5 元，另外買了一個 12 元的花盆。一共花了多少元？', '4×5+12', '元', 'easy'],
    ['阿強買了 6 包草種子，每包 8 元，還買了一個 25 元的花盆。一共花了多少元？', '6×8+25', '元', 'normal'],
    ['小明有 85 元，他買了 3 本每本 25 元的圖書，還餘多少元？', '85-3×25', '元', 'normal'],
    ['一枝原子筆 9 元，一塊擦膠 4 元。小芬買了 5 枝原子筆和 1 塊擦膠，共要付多少元？', '5×9+4', '元', 'easy'],
    ['爸爸帶了 100 元，買了 4 張每張 18 元的車票。應找回多少元？', '100-4×18', '元', 'hard'],
    ['每包朱古力 16 元，每包薯片 9 元。買 3 包朱古力和 1 包薯片共需多少元？', '3×16+9', '元', 'normal'],
  ];
  for (const [prompt, expression, unit, level] of mixWord3N4) {
    b.calc('3N4', {
      level, focus: ['四則混合計算', '乘法', '應用題'], prompt, expression, unit,
      hint: '先用乘法算出多件相同貨品的價錢，再按題意加上另買貨品或從付款中減去。',
      explain: `${expression.replace('-', '−')} = ${eval(expression.replace('×', '*'))}（${unit}）。`,
    });
  }
  const mixArith3N4 = [
    ['25 - 6 × 3', '7', 'normal'], ['12 × 3 + 15', '51', 'easy'],
    ['48 + 7 × 6', '90', 'normal'], ['(14 + 16) × 4', '120', 'normal'],
    ['8 × (25 - 17)', '64', 'hard'], ['90 - 9 × 8', '18', 'hard'],
  ];
  for (const [expr, ans, level] of mixArith3N4) {
    const disp = expr.replace('-', '−');
    b.calc('3N4', {
      level, focus: ['四則混合計算'], prompt: `${disp} = ?`, expression: expr, answer: ans,
      hint: '有括號先算括號內；沒有括號時「先乘除，後加減」。',
      explain: `${disp} = ${ans}。`,
    });
  }
  b.choice('3N4', {
    level: 'normal', focus: ['四則混合計算'],
    prompt: '計算：25 − 6 × 3 = ____',
    options: ['19', '57', '7', '16'], answer: 2,
    hint: '沒有括號時，要先算乘法再算減法！',
    explain: '先算 6 × 3 = 18，再算 25 − 18 = 7。',
  });
  b.fill('3N4', {
    level: 'normal', focus: ['四則混合計算'],
    prompt: '計算下列算式的結果。',
    text: '12 × 3 + 15 = [51]', bank: true, extras: ['45', '57', '63'],
    hint: '先算乘法 12 × 3，再把得數加上 15。',
    explain: '12 × 3 = 36，36 + 15 = 51。',
  });
  b.sort('3N4', {
    level: 'normal', focus: ['四則混合計算'],
    prompt: '把下列算式按計算結果分類。',
    groups: [
      { name: '結果小於 50', items: ['6 × 7 + 5', '80 − 5 × 8', '4 × (5 + 6)'] },
      { name: '結果大於 50', items: ['9 × 6 + 4', '100 − 6 × 7', '7 × (4 + 5)'] },
    ],
    hint: '謹記「先括號、再乘除、後加減」，逐題算出結果再分類。',
    explain: '47, 40, 44 小於 50；58, 58, 63 大於 50。',
  });

  // =========================================================================
  // 3N5：分數(一)（整體的部分、分數圖、數線、同分母/同分子比較、同分母加減）
  // =========================================================================
  const fracTools3N5 = [
    ['bar', 4, '3/4', '把長方形的 3/4 塗上顏色。', 'easy'],
    ['circle', 5, '2/5', '把圓形的 2/5 塗上顏色。', 'easy'],
    ['bar', 6, '5/6', '把長方形的 5/6 塗上顏色。', 'normal'],
    ['circle', 8, '3/8', '把圓形的 3/8 塗上顏色。', 'normal'],
    ['bar', 10, '7/10', '把長方形的 7/10 塗上顏色。', 'normal'],
    ['circle', 6, '1/6', '把圓形的 1/6 塗上顏色。', 'ncs'],
  ];
  for (const [shape, parts, answer, prompt, level] of fracTools3N5) {
    b.tool('3N5', {
      level, focus: ['分數'], tool: 'fraction', shape, parts, answer, prompt,
      hint: `整個圖形平均分成 ${parts} 份，看分子決定要塗多少份。`,
      explain: `分母是 ${parts}，分子是 ${answer.split('/')[0]}，所以要塗 ${answer.split('/')[0]} 份。`,
    });
  }
  const lineTools3N5 = [
    ['0', '1', 4, '3/4', 'easy'], ['0', '1', 5, '2/5', 'normal'], ['0', '1', 6, '5/6', 'normal'],
    ['0', '1', 8, '5/8', 'hard'], ['0', '1', 8, '3/8', 'normal'],
  ];
  for (const [from, to, parts, answer, level] of lineTools3N5) {
    b.tool('3N5', {
      level, focus: ['分數'], tool: 'line', from, to, parts, answer, ends: true,
      prompt: `在數線上標出 ${answer}。`,
      hint: `0 到 1 平均分成 ${parts} 格，每 1 小格代表 1/${parts}，從 0 起數出相應格數。`,
      explain: `由 0 起向右數 ${answer.split('/')[0]} 格就是 ${answer}。`,
    });
  }
  const fracCalc3N5 = [
    ['一條彩帶，上午用了 2/7 條，下午用了 3/7 條。合共用了這條彩帶的幾分之幾？', '2/7+3/7', '5/7', '加法', 'easy'],
    ['一個薄餅平均分成 8 份，小明吃了 3/8 個，妹妹吃了 2/8 個。兩人合共吃了幾分之幾？', '3/8+2/8', '5/8', '加法', 'normal'],
    ['一盒果汁有 7/9 公升，喝去了 4/9 公升，還剩多少公升？', '7/9-4/9', '3/9', '減法', 'normal'],
    ['一個蛋糕，吃了 2/5 個，還剩幾分之幾？', '1-2/5', '3/5', '減法', 'hard'],
    ['3/10 + 4/10 = ?', '3/10+4/10', '7/10', '加法', 'easy'],
    ['7/8 - 2/8 = ?', '7/8-2/8', '5/8', '減法', 'normal'],
  ];
  for (const [prompt, expression, answer, op, level] of fracCalc3N5) {
    b.calc('3N5', {
      level, focus: ['分數', op], prompt: prompt.replace('-', '−'), expression, answer,
      unit: /公升/.test(prompt) ? '公升' : '',
      hint: '同分母分數加減時，每份大小相同，分母不變，只把分子相加或相減。',
      explain: `${expression.replace('-', '−')} = ${answer}。`,
    });
  }
  b.choice('3N5', {
    level: 'easy', focus: ['分數', '比較大小'],
    prompt: '下列哪一個分數最大？',
    options: ['1/8', '1/5', '1/3', '1/10'], answer: 2,
    hint: '分子同是 1 時，把同一個整體分得份數愈少，每份就愈大！',
    explain: '分子相同時，分母愈小分數愈大，所以 1/3 最大。',
    hintSpec: HINTS.fracCompare(),
  });
  b.order('3N5', {
    level: 'normal', focus: ['分數', '比較大小'],
    prompt: '把下列分數由小至大排列。',
    items: ['1/9', '1/6', '1/4', '1/2'],
    hint: '分子都是 1，分母愈大代表每份切得愈細（愈小）。',
    explain: '1/9 < 1/6 < 1/4 < 1/2。',
  });
  b.order('3N5', {
    level: 'easy', focus: ['分數', '比較大小'],
    prompt: '把下列同分母分數由大至小排列。',
    items: ['7/8', '5/8', '3/8', '1/8'],
    hint: '分母相同時，直接比較分子大小，大的放左邊。',
    explain: '7/8 > 5/8 > 3/8 > 1/8。',
  });
  b.multi('3N5', {
    level: 'normal', focus: ['分數', '比較大小'],
    prompt: '下列各分數中，哪些大於 4/9？請選出所有正確答案。',
    options: ['2/9', '5/9', '7/9', '3/9', '8/9'],
    answers: [1, 2, 4],
    hint: '所有分數分母同是 9，只要找出分子大於 4 的分數。',
    explain: '5/9、7/9、8/9 的分子都大於 4，所以大於 4/9。',
    hintSpec: HINTS.fracCompare(),
  });
  b.fill('3N5', {
    level: 'easy', focus: ['分數'],
    prompt: '填上正確的分數名稱。',
    text: '在分數 3/7 中，7 是[分母]，表示把整體平均分成 7 份。',
    bank: true, extras: ['分子', '商', '餘數'],
    hint: '分數線上面的數叫分子，下面的數叫甚麼？',
    explain: '分數線下面的 7 是分母。',
    hintSpec: HINTS.fracCompare(),
  });
  b.match('3N5', {
    level: 'normal', focus: ['分數'],
    prompt: '把左邊的分數算式和右邊的答案配對。',
    pairs: [['1/5 + 2/5', '3/5'], ['6/7 − 2/7', '4/7'], ['3/8 + 4/8', '7/8'], ['1 − 1/4', '3/4']],
    hint: '同分母分數加減，分母不變，分子相加或相減；1 可以看成 4/4。',
    explain: '1/5+2/5=3/5，6/7−2/7=4/7，3/8+4/8=7/8，1−1/4=3/4。',
  });

  // =========================================================================
  // 3M1：長度和距離(四)（毫米 mm、公里 km、單位選用與換算）
  // =========================================================================
  for (const [start, tick, level] of [[0, 12, 'easy'], [2, 14, 'normal'], [3, 11, 'normal'], [5, 18, 'hard']]) {
    b.tool('3M1', {
      level, tool: 'ruler', mode: 'read', step: 1, start, tick, unit: 'cm', answer: String(tick - start),
      prompt: '圖中的鉛筆長多少厘米？',
      hint: start ? '用鉛筆右端刻度減去左端起點刻度。' : '左端對準 0，直接讀出右端刻度。',
      explain: `${tick} − ${start} = ${tick - start} 厘米。`,
    });
  }
  const unit3M1 = [
    ['cmTomm', 4, 0, '4 厘米 等於多少毫米？', '4 × 10', '40', 'mm', 'easy'],
    ['cmPlusmm', 6, 5, '6 厘米 5 毫米 等於多少毫米？', '6 × 10 + 5', '65', 'mm', 'normal'],
    ['cmPlusmm', 12, 8, '12 厘米 8 毫米 等於多少毫米？', '12 × 10 + 8', '128', 'mm', 'hard'],
  ];
  for (const [toolName, major, minor, prompt, expression, answer, unit, level] of unit3M1) {
    b.calc('3M1', {
      level, focus: ['單位換算', '長度和距離'], tool: toolName, major, minor, prompt, expression, answer, unit,
      hint: '1 厘米 ＝ 10 毫米，先把厘米乘 10 換成毫米。',
      explain: `${expression} = ${answer} 毫米。`,
    });
  }
  b.calc('3M1', {
    level: 'normal', focus: ['單位換算', '長度和距離'],
    prompt: '3 公里 250 米等於多少米？', expression: '3×1000+250', answer: '3250', unit: '米',
    hint: '1 公里 ＝ 1000 米，先把 3 公里換成米再加 250 米。',
    explain: '3 × 1000 + 250 = 3250（米）。',
  });
  b.choice('3M1', {
    level: 'easy', focus: ['長度和距離'],
    prompt: '量度兩個城市之間的距離，以下哪個單位最合適？',
    options: ['公里', '厘米', '毫米', '米'], answer: 0,
    hint: '城市之間距離很遠，要用最大的長度單位。',
    explain: '兩地或城市之間的距離最適合用「公里（km）」。',
    hintSpec: HINTS.chooseUnit('length'),
  });
  b.choice('3M1', {
    level: 'normal', focus: ['長度和距離'],
    prompt: '量度一枚一元硬幣的厚度，以下哪個單位最合適？',
    options: ['公里', '米', '厘米', '毫米'], answer: 3,
    hint: '硬幣非常薄，比 1 厘米還要細得多。',
    explain: '硬幣厚度約 2 毫米（mm）。',
    hintSpec: HINTS.chooseUnit('length'),
  });
  b.order('3M1', {
    level: 'hard', focus: ['長度和距離', '單位換算'],
    prompt: '把下列長度由長至短排列。',
    items: ['2 公里', '1500 米', '800 米', '500 厘米'],
    hint: '先把全部長度換算成米（1 公里 = 1000 米，100 厘米 = 1 米），再比較。',
    explain: '2000 米 > 1500 米 > 800 米 > 5 米。',
  });

  // =========================================================================
  // 3M2 & 3M4：時間(三)(四)（秒、24小時報時制、經過時間、時鐘）
  // =========================================================================
  for (const [time, mode, prompt, level] of [
    [198, 'read', '圖書館故事時間開始，時鐘顯示的是甚麼時間？', 'normal'],
    [407, 'read', '巴士開出的一刻，時鐘顯示的是甚麼時間？', 'hard'],
    [535, 'set', '把時鐘撥到 8 時 55 分。', 'normal'],
    [680, 'set', '把時鐘撥到 11 時 20 分。', 'easy'],
  ]) {
    b.tool('3M4', {
      level, tool: 'clock', mode, time, prompt,
      hint: '時針看剛走過的數字；分針每大格 5 分鐘，每小格 1 分鐘。',
      explain: `時間是 ${Math.floor(time / 60) || 12} 時 ${String(time % 60).padStart(2, '0')} 分。`,
    });
  }
  b.choice('3M2', {
    level: 'easy', focus: ['時間'],
    prompt: '甲跑了 18 秒，乙跑了 23 秒。兩人所用時間相差多少秒？',
    options: ['41 秒', '5 秒', '6 秒', '4 秒'], answer: 1,
    hint: '求兩人相差多少秒，用較大的時間減去較小的時間。',
    explain: '23 − 18 = 5（秒）。',
  });
  b.choice('3M2', {
    level: 'normal', focus: ['時間', '單位換算'],
    prompt: '2 分鐘 15 秒等於多少秒？',
    options: ['215 秒', '135 秒', '125 秒', '75 秒'], answer: 1,
    hint: '1 分鐘 ＝ 60 秒，先把 2 分鐘換成 120 秒，再加 15 秒。',
    explain: '2 × 60 + 15 = 135（秒）。',
    hintSpec: HINTS.timeCalc('elapsed'),
  });
  b.choice('3M4', {
    level: 'easy', focus: ['時間'],
    prompt: '下午 4 時 20 分用 24 小時報時制怎樣表示？',
    options: ['04:20', '14:20', '16:20', '16:40'], answer: 2,
    hint: '下午時間改寫成 24 小時報時制時，小時加 12，分鐘不變。',
    explain: '4 + 12 = 16，所以是 16:20。',
    hintSpec: HINTS.timeCalc('24h'),
  });
  b.choice('3M4', {
    level: 'normal', focus: ['時間'],
    prompt: '24 小時報時制的 21:35，用 12 小時報時制怎樣表示？',
    options: ['上午 9 時 35 分', '下午 9 時 35 分', '下午 11 時 35 分', '下午 8 時 35 分'], answer: 1,
    hint: '小時大於 12 代表下午，把小時減去 12，分鐘不變。',
    explain: '21 − 12 = 9，所以是下午 9 時 35 分。',
    hintSpec: HINTS.timeCalc('24h'),
  });
  b.fill('3M4', {
    level: 'normal', focus: ['時間'],
    prompt: '把 12 小時報時制改寫成 24 小時報時制。',
    text: '下午 7 時 05 分用 24 小時報時制表示是[19:05]。',
    bank: true, extras: ['07:05', '17:05', '20:05'],
    hint: '下午 7 時把 7 加 12，分鐘仍是 05。',
    explain: '7 + 12 = 19，即 19:05。',
    hintSpec: HINTS.timeCalc('24h'),
  });
  b.match('3M4', {
    level: 'normal', focus: ['時間'],
    prompt: '把左邊的 12 小時制和右邊相等的 24 小時制配對。',
    pairs: [['上午 8:15', '08:15'], ['下午 1:30', '13:30'], ['下午 6:45', '18:45'], ['下午 10:00', '22:00']],
    hint: '上午小時不變，下午小時加 12，分鐘不變。',
    explain: '上午 8:15=08:15，下午 1:30=13:30，下午 6:45=18:45，下午 10:00=22:00。',
  });

  // =========================================================================
  // 3M3：容量（公升 L、毫升 mL、量杯讀刻度、單位換算）
  // =========================================================================
  const jugs3M3 = [
    [50, 3, 'easy'], [25, 7, 'normal'], [10, 12, 'normal'], [50, 11, 'hard'], [25, 16, 'normal'], [10, 18, 'hard'],
  ];
  for (const [step, tick, level] of jugs3M3) {
    b.tool('3M3', {
      level, tool: 'jug', mode: 'read', step, tick, start: 0, unit: 'mL', answer: String(step * tick),
      prompt: '量杯裏有多少毫升水？',
      hint: `先看兩條長線間分成 5 小格，每小格代表 ${step} 毫升，再數到水面高度。`,
      explain: `水面在 ${tick} 小格，${tick} × ${step} = ${step * tick} 毫升。`,
    });
  }
  const unit3M3 = [
    ['LTomL', 2, 0, '2 公升 等於多少毫升？', '2 × 1000', '2000', 'easy'],
    ['LPlusmL', 1, 350, '1 公升 350 毫升 等於多少毫升？', '1 × 1000 + 350', '1350', 'normal'],
    ['LPlusmL', 3, 80, '3 公升 80 毫升 等於多少毫升？', '3 × 1000 + 80', '3080', 'hard'],
  ];
  for (const [toolName, major, minor, prompt, expression, answer, level] of unit3M3) {
    b.calc('3M3', {
      level, focus: ['容量', '單位換算'], tool: toolName, major, minor, prompt, expression, answer, unit: 'mL',
      hint: '1 公升 ＝ 1000 毫升，先把公升乘 1000 換成毫升。',
      explain: `${expression} = ${answer} 毫升。`,
    });
  }
  b.choice('3M3', {
    level: 'easy', focus: ['容量'],
    prompt: '一盒紙包飲品的容量大約是多少？',
    options: ['250 毫升', '250 公升', '2 毫升', '25 公升'], answer: 0,
    hint: '一樽大支裝水約 1 公升（1000 毫升），細盒飲品比 1 公升少得多。',
    explain: '一盒紙包飲品約 250 毫升。',
    hintSpec: HINTS.chooseUnit('capacity'),
  });

  // =========================================================================
  // 3M5：重量（克 g、公斤 kg、磅秤讀刻度、單位換算）
  // =========================================================================
  const scales3M5 = [
    [50, 6, 'easy'], [25, 14, 'normal'], [100, 12, 'easy'], [10, 27, 'normal'], [25, 29, 'hard'], [50, 23, 'hard'],
  ];
  for (const [step, tick, level] of scales3M5) {
    b.tool('3M5', {
      level, tool: 'scale', mode: 'read', step, tick, start: 0, unit: 'g', answer: String(step * tick),
      prompt: '磅上的物件重多少克？',
      hint: `先算出每小格代表 ${step} 克，再順着指針讀出刻度。`,
      explain: `指針指在第 ${tick} 小格，${tick} × ${step} = ${step * tick} 克。`,
    });
  }
  const unit3M5 = [
    ['kgTog', 4, 0, '4 公斤 等於多少克？', '4 × 1000', '4000', 'easy'],
    ['kgPlusg', 2, 450, '2 公斤 450 克 等於多少克？', '2 × 1000 + 450', '2450', 'normal'],
    ['kgPlusg', 5, 60, '5 公斤 60 克 等於多少克？', '5 × 1000 + 60', '5060', 'hard'],
  ];
  for (const [toolName, major, minor, prompt, expression, answer, level] of unit3M5) {
    b.calc('3M5', {
      level, focus: ['重量', '單位換算'], tool: toolName, major, minor, prompt, expression, answer, unit: 'g',
      hint: '1 公斤 ＝ 1000 克，先把公斤乘 1000 換成克，小心補零。',
      explain: `${expression} = ${answer} 克。`,
    });
  }
  b.choice('3M5', {
    level: 'easy', focus: ['重量'],
    prompt: '量度一個小學生的體重，以下哪個單位最合適？',
    options: ['克', '公斤', '毫升', '厘米'], answer: 1,
    hint: '人的體重較重，用較大的重量單位。',
    explain: '小學生體重約 25 至 40 公斤，應用「公斤（kg）」。',
    hintSpec: HINTS.chooseUnit('weight'),
  });
  b.sort('3M5', {
    level: 'normal', focus: ['長度', '重量', '容量', '單位換算'].filter(x => x !== '長度'),
    prompt: '把下列單位按量度類別分類。',
    groups: [
      { name: '重量單位', items: ['克', '公斤'] },
      { name: '容量單位', items: ['毫升', '公升'] },
      { name: '長度單位', items: ['毫米', '公里'] },
    ],
    hint: '分清克／公斤量重量，毫升／公升量液體容量，毫米／公里量長度。',
    explain: '克、公斤是重量；毫升、公升是容量；毫米、公里是長度。',
  });

  // =========================================================================
  // 3S1：四邊形(二)（平行線、平行四邊形、梯形）
  // =========================================================================
  for (const [sides, level, prompt] of [
    [4, 'easy', '圖中這塊方磚形狀的多邊形有多少條邊？'],
    [5, 'easy', '數一數，圖中的多邊形標誌有多少條直邊？'],
    [6, 'normal', '這個平面多邊形的外框共有多少條邊？'],
    [7, 'normal', '從標記頂點出發數一圈，圖中多邊形有多少條邊？'],
    [8, 'hard', '圖中像停車路牌的多邊形一共有多少條邊？'],
    [3, 'ncs', '看圖數一數，這個平面圖形共有幾條直邊？'],
  ]) {
    b.tool('3S1', {
      level, tool: 'polygon', mode: 'read', sides, answer: String(sides),
      prompt,
      hint: '從標記的頂點開始，沿外框逐條數，回到起點就停。',
      explain: `這個多邊形共有 ${sides} 條邊。`,
    });
  }
  b.choice('3S1', {
    level: 'easy',
    prompt: '兩條直線在同一平面上，距離處處相等且不重合。它們有甚麼關係？',
    options: ['互相垂直', '互相平行', '必定相交', '不能判斷'], answer: 1,
    hint: '像火車路軌一樣永不相交、處處等距的兩條直線叫甚麼？',
    explain: '同一平面內距離處處相等且永不相交的兩條直線互相平行。',
    hintSpec: HINTS.parallel(),
  });
  b.choice('3S1', {
    level: 'normal',
    prompt: '哪一種四邊形「只有一組」對邊互相平行？',
    options: ['正方形', '長方形', '平行四邊形', '梯形'], answer: 3,
    hint: '正方形、長方形和平行四邊形都有兩組對邊平行。',
    explain: '只有一組對邊平行的四邊形是梯形。',
    hintSpec: HINTS.parallel(),
  });
  b.choice('3S1', {
    level: 'normal',
    prompt: '平行四邊形有多少組對邊互相平行？',
    options: ['0 組', '1 組', '2 組', '4 組'], answer: 2,
    hint: '四邊形共有上下和左右兩對對邊。',
    explain: '平行四邊形有 2 組對邊分別互相平行且長度相等。',
    hintSpec: HINTS.parallel(),
  });
  b.multi('3S1', {
    level: 'normal',
    prompt: '下列哪些四邊形一定有「兩組」對邊互相平行？請選出所有正確答案。',
    options: ['正方形', '梯形', '長方形', '平行四邊形'],
    answers: [0, 2, 3],
    hint: '梯形只有一組對邊平行，其餘三種呢？',
    explain: '正方形、長方形和平行四邊形都有兩組對邊互相平行；梯形只有一組。',
    hintSpec: HINTS.parallel(),
  });
  b.fill('3S1', {
    level: 'normal',
    prompt: '填上正確的四邊形名稱。',
    text: '只有一組對邊互相平行的四邊形稱為[梯形]。',
    bank: true, extras: ['正方形', '平行四邊形', '三角形'],
    hint: '有兩組對邊平行的是平行四邊形，只有一組對邊平行的是甚麼？',
    explain: '只有一組對邊平行的四邊形是梯形。',
    hintSpec: HINTS.parallel(),
  });

  // =========================================================================
  // 3S2：三角形（等邊、等腰、不等邊、直角、等腰直角三角形 — 不考度數）
  // =========================================================================
  const tri3S2 = [
    ['哪種三角形一定有三條相等的邊？', ['等邊三角形', '等腰三角形', '直角三角形', '不等邊三角形'], 0, 'easy', false, '「三條邊長度全部相等」對應哪個名稱？', '等邊三角形一定有三條等長的邊。'],
    ['一個三角形有一個角與長方形紙張的角完全重合。它屬於哪一類？', ['等邊三角形', '直角三角形', '四邊形', '梯形'], 1, 'easy', true, '長方形紙張的角是直角，有直角的三角形叫甚麼？', '有一個直角的三角形是直角三角形。'],
    ['一個三角形有兩條邊等長，第三條邊較長。按邊長分類，它屬於哪一類？', ['等邊三角形', '等腰三角形', '不等邊三角形', '正方形'], 1, 'normal', false, '有兩條邊等長、另一邊不同長度是哪種三角形？', '兩條邊等長、第三條不等長，是等腰三角形。'],
    ['有兩條邊等長，另一條較長，而且有一個直角。這個三角形屬哪一類？', ['等邊三角形', '不等邊三角形', '等腰直角三角形', '平行四邊形'], 2, 'hard', true, '同時符合「等腰」和「有直角」兩個條件！', '有兩邊等長且有一個直角，是等腰直角三角形。'],
    ['一個三角形的三條邊長度分別是 4 厘米、6 厘米和 8 厘米。它是哪一種三角形？', ['等邊三角形', '等腰三角形', '不等邊三角形', '直角四邊形'], 2, 'normal', false, '比較三條邊長：4、6、8，有沒有任何兩條邊相等？', '三條邊長度全不相同，是不等邊三角形。'],
  ];
  for (const [prompt, options, answer, level, angleFocus, hint, explain] of tri3S2) {
    b.choice('3S2', { level, prompt, options, answer, hint, explain, hintSpec: HINTS.triangle(angleFocus) });
  }
  b.fill('3S2', {
    level: 'normal',
    prompt: '按邊長分類這個三角形。',
    text: '三角形的三條邊分別長 5 厘米、5 厘米和 8 厘米，這是[等腰]三角形。',
    bank: true, extras: ['等邊', '不等邊', '直角'],
    hint: '數一數 5、5、8 中有多少條邊長度相等。',
    explain: '恰好有兩條邊等長（5 厘米），所以是等腰三角形。',
    hintSpec: b.cHint('triangleSides', [{
      ask: '把 5、5、8 三條邊左端對齊，有幾條邊一樣長？', accept: '2',
      tip: '數一數三個長度中有幾個相同數字。', example: '例如 4、6、6 有 2 條邊一樣長。', why: '兩條邊等長是等腰三角形。',
      mistakes: { 3: '第三條是 8，與 5 不同，不是三條都相等！', 0: '有兩個 5，代表有兩條邊等長！' },
      choices: [['2', '兩條邊一樣長'], ['3', '三條邊一樣長'], ['0', '沒有相等的邊']],
    }], '根據相等邊數填上三角形名稱。', { sides: [5, 5, 8] }),
  });
  b.multi('3S2', {
    level: 'hard',
    prompt: '關於等邊三角形，下列哪些說法正確？請選出所有正確答案。',
    options: ['有三條直邊', '三條邊長度都相等', '一定有一個直角', '它也符合至少兩條邊相等的條件'],
    answers: [0, 1, 3],
    hint: '等邊三角形三條邊全部等長，想一想它有沒有直角。',
    explain: '等邊三角形有 3 條等長直邊（也滿足至少兩邊相等），但沒有直角。',
    hintSpec: HINTS.triangle(false),
  });
  b.sort('3S2', {
    level: 'normal',
    prompt: '把下列三邊長度所組成的三角形按種類分類。',
    groups: [
      { name: '等邊三角形', items: ['5 cm, 5 cm, 5 cm', '8 cm, 8 cm, 8 cm'] },
      { name: '等腰三角形（非等邊）', items: ['6 cm, 6 cm, 4 cm', '7 cm, 7 cm, 10 cm'] },
      { name: '不等邊三角形', items: ['3 cm, 4 cm, 5 cm', '5 cm, 7 cm, 9 cm'] },
    ],
    hint: '數每組三個邊長中有幾條相等：3 條等邊、2 條等腰、全不同則不等邊。',
    explain: '按相等邊數分別放入等邊、等腰和不等邊三角形。',
  });
  b.match('3S2', {
    level: 'normal',
    prompt: '把左邊的三角形名稱和右邊的邊角特徵配對。',
    pairs: [
      ['等邊三角形', '三條邊長度完全相等'],
      ['不等邊三角形', '三條邊長度全不相同'],
      ['直角三角形', '其中一個角是直角'],
    ],
    hint: '細讀右邊每一項邊長或直角的特徵。',
    explain: '等邊三邊等長，不等邊三邊各異，直角三角形有一個直角。',
  });

  // =========================================================================
  // 3D1：棒形圖(一)（一格代表 1, 2, 5 的棒形圖讀數、合共、相差、繪畫及象形圖）
  // =========================================================================
  const bars3D1 = [
    {
      title: '三甲班每人最喜歡的一種水果（人）', step: 1,
      bars: [{ name: '蘋果', value: 6 }, { name: '橙', value: 8 }, { name: '香蕉', value: 3 }, { name: '西瓜', value: 5 }],
      prompt: '「橙」和「香蕉」合共是多少人？', answer: '11', unit: '人', level: 'easy',
      hint: '先看縱軸每格代表 1 人，讀出「橙」和「香蕉」後相加。', explain: '橙 8 人 + 香蕉 3 人 = 11 人。',
    },
    {
      title: '三年級同學課餘興趣統計（人）', step: 2,
      bars: [{ name: '游泳', value: 10 }, { name: '畫畫', value: 14 }, { name: '閱讀', value: 18 }, { name: '下棋', value: 8 }],
      prompt: '「閱讀」和「游泳」相差多少人？', answer: '8', unit: '人', level: 'normal',
      hint: '留意縱軸每小格代表 2 人！分別讀出「閱讀」和「游泳」再相減。', explain: '閱讀 18 人 − 游泳 10 人 = 8 人。',
    },
    {
      title: '學校書展各類圖書售出量（本）', step: 5,
      bars: [{ name: '故事書', value: 35 }, { name: '科學書', value: 25 }, { name: '詞典', value: 15 }, { name: '漫畫', value: 40 }],
      prompt: '「故事書」和「科學書」合共售出多少本？', answer: '60', unit: '本', level: 'normal',
      hint: '縱軸每格代表 5 本，先讀出故事書和科學書的數量再相加。', explain: '35 + 25 = 60（本）。',
    },
    {
      title: '三乙班每週借書數量（本）', step: 2,
      bars: [{ name: '星期一', value: 12 }, { name: '星期二', value: 16 }, { name: '星期三', value: 10 }, { name: '星期四', value: 14 }],
      prompt: '「星期二」比「星期三」多借出多少本？', answer: '6', unit: '本', level: 'hard',
      hint: '每格代表 2 本，讀出星期二和星期三的數值再相減。', explain: '16 − 10 = 6（本）。',
    },
    {
      title: '小食部上午售出飲品數量（盒）', step: 5,
      bars: [{ name: '豆奶', value: 30 }, { name: '蘋果汁', value: 20 }, { name: '檸檬茶', value: 45 }, { name: '清水', value: 25 }],
      prompt: '圖中「檸檬茶」售出多少盒？', answer: '45', unit: '盒', level: 'easy',
      hint: '沿「檸檬茶」棒頂向左對齊縱軸刻度（每格 5 盒）。', explain: '檸檬茶對應刻度 45，售出 45 盒。',
    },
  ];
  for (const c of bars3D1) {
    b.tool('3D1', {
      level: c.level, focus: ['棒形圖'], tool: 'chart', mode: 'read', chartKind: 'bar', step: c.step,
      title: c.title, bars: c.bars, prompt: c.prompt, answer: c.answer, unit: c.unit,
      hint: c.hint, explain: c.explain,
    });
  }
  // 繪畫棒形圖 (3D1 draw)
  b.tool('3D1', {
    level: 'normal', focus: ['棒形圖'], tool: 'chart', mode: 'draw', step: 2,
    title: '三丙班同學最喜歡的運動（人）', unit: '人',
    bars: [{ name: '跑步', value: 8 }, { name: '跳繩', value: 12 }, { name: '游泳', value: 6 }],
    prompt: '根據三丙班運動調查表的數據，完成棒形圖。',
    hint: '看清楚每格代表 2 人，把每條棒拖動到表格對應的數值。',
    explain: '跑步拉至 8、跳繩拉至 12、游泳拉至 6。',
  });
  b.tool('3D1', {
    level: 'hard', focus: ['棒形圖'], tool: 'chart', mode: 'draw', step: 5,
    title: '各班收集回收紙重量（公斤）', unit: '公斤',
    bars: [{ name: '三甲', value: 15 }, { name: '三乙', value: 25 }, { name: '三丙', value: 20 }],
    prompt: '根據各班回收紙重量表的數據，完成棒形圖。',
    hint: '每格代表 5 公斤，逐班拖高棒形到對應刻度。',
    explain: '三甲拉至 15、三乙拉至 25、三丙拉至 20。',
  });
  // P3 象形圖 (for focus 象形圖)
  b.tool('3D1', {
    level: 'easy', focus: ['象形圖'], tool: 'chart', mode: 'read', chartKind: 'icons', step: 1,
    title: '三年級美術學會作品數量（件）', unit: '件',
    bars: [{ name: '水彩', value: 8 }, { name: '黏土', value: 6 }, { name: '剪紙', value: 11 }],
    prompt: '「剪紙」和「黏土」相差多少件？', answer: '5',
    hint: '每個圓點代表 1 件，分別數出兩行再相減。', explain: '11 − 6 = 5（件）。',
  });
  b.tool('3D1', {
    level: 'normal', focus: ['象形圖'], tool: 'chart', mode: 'read', chartKind: 'icons', step: 1,
    title: '圖書館義工本週當值次數（次）', unit: '次',
    bars: [{ name: '家明', value: 7 }, { name: '詩雅', value: 9 }, { name: '子軒', value: 5 }],
    prompt: '「家明」和「詩雅」合共當值多少次？', answer: '16',
    hint: '先數出家明和詩雅兩行的符號數，再相加。', explain: '7 + 9 = 16（次）。',
  });

  return b.items;
};
