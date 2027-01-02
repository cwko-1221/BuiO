'use strict';

// Comprehensive P1-P6 Algebra, Measures, Shapes, and Data expansion.
// Ensures EVERY allowed (grade, category, type, focus, tool) combination has deep, varied, non-repeating coverage!

const { HINTS } = require('./helpers.cjs');

function expandOther(collectors) {
  const { P1, P2, P3, P4, P5, P6 } = collectors;

  // =========================================================================
  // ALGEBRA EXPANSION (P5: 5A1, 5A2; P6: 6A1)
  // =========================================================================
  const p5Eqs = [
    ['已知 x + 28 = 65，求 x。', '65-28', '37', 'easy'],
    ['已知 y − 14 = 39，求 y。', '39+14', '53', 'easy'],
    ['已知 6m = 54，求 m。', '54÷6', '9', 'easy'],
    ['已知 k ÷ 7 = 9，求 k。', '9×7', '63', 'normal'],
    ['已知 2x + 9 = 27，求 x。', '(27-9)÷2', '9', 'normal'],
    ['已知 4x − 5 = 31，求 x。', '(31+5)÷4', '9', 'normal'],
    ['已知 6y + 7 = 49，求 y。', '(49-7)÷6', '7', 'normal'],
    ['已知 7a − 12 = 44，求 a。', '(44+12)÷7', '8', 'hard'],
    ['已知 8x + 4 = 68，求 x。', '(68-4)÷8', '8', 'hard'],
    ['買 4 枝每枝 x 元的原子筆和 1 個 12 元的筆盒共付 52 元，已知 4x + 12 = 52，求 x。', '(52-12)÷4', '10', 'normal'],
    ['一盒朱古力原有 y 粒，平分給 5 人後每人得 8 粒，已知 y ÷ 5 = 8，求 y。', '8×5', '40', 'easy'],
    ['一袋糖有 x 粒，吃了 15 粒後還剩 27 粒，已知 x − 15 = 27，求 x。', '27+15', '42', 'easy'],
  ];
  for (const [prompt, expression, answer, level] of p5Eqs) {
    P5.calc('5A2', {
      level, focus: ['簡易方程'], prompt, expression, answer,
      hint: '用天平平衡原理，等式兩邊同時做相反運算逐步求出未知數。',
      explain: `解得未知數 = ${answer}。`,
    });
  }
  for (const [prompt, text, extras, sym, isMul, cnt, level, explain] of [
    ['用代數式表示價錢。', '每杯果汁售 a 元，買 3 杯共需[3a]元。', ['a + 3', 'a − 3', '3 + a'], 'a', true, '3', 'easy', '3 × a 簡寫為 3a。'],
    ['用代數式表示長度。', '紅繩長 y 厘米，藍繩比紅繩短 7 厘米，藍繩長[y − 7|y-7]厘米。', ['7 − y', 'y + 7', '7y'], 'y', false, '7', 'normal', '比 y 短 7 是 y − 7。'],
    ['用代數式表示年齡。', '妹妹今年 m 歲，哥哥比妹妹大 4 歲，哥哥今年[m + 4|m+4]歲。', ['4m', 'm − 4', '4 − m'], 'm', false, '4', 'easy', '大 4 歲是 m + 4。'],
    ['解簡易方程，填上未知數的值。', '已知 5x − 9 = 26，則 x = [7]。', ['5', '6', '8'], 'x', true, '5', 'normal', '5x = 35，x = 7。'],
    ['解簡易方程，填上未知數的值。', '已知 4y + 11 = 35，則 y = [6]。', ['5', '7', '9'], 'y', true, '4', 'normal', '4y = 24，y = 6。'],
  ]) {
    const unitCode = /已知/.test(text) ? '5A2' : '5A1';
    P5.fill(unitCode, {
      level, focus: [unitCode === '5A2' ? '簡易方程' : '用符號代表數'], prompt, text, bank: true, extras,
      hint: unitCode === '5A2' ? '等式兩邊同時做相反加減，再除以係數。' : '認清「每／倍」用乘法，「多／大」用 ＋，「少／短」用 −。',
      explain,
      hintSpec: unitCode === '5A1' ? HINTS.algebraExpr(sym, isMul, cnt) : null,
    });
  }
  P5.choice('5A1', {
    level: 'normal', focus: ['用符號代表數'],
    prompt: '已知 b = 6，代數式 5b − 8 的值是多少？',
    options: ['22', '30', '38', '18'], answer: 0,
    hint: '把 b = 6 代入 5 × 6 − 8 計算。', explain: '5 × 6 − 8 = 30 − 8 = 22。',
    hintSpec: HINTS.algebraExpr('b', true, '5'),
  });
  P5.choice('5A2', {
    level: 'easy', focus: ['簡易方程'],
    prompt: '解方程 2x + 7 = 23，x 的值是多少？',
    options: ['6', '8', '15', '16'], answer: 1,
    hint: '兩邊先減 7，再兩邊同除以 2。', explain: '2x = 16，x = 8。',
  });
  P5.choice('5A1', {
    level: 'hard', focus: ['數的規律'],
    prompt: '觀察數列 5、11、17、23、……，第 6 個數是多少？',
    options: ['29', '35', '31', '41'], answer: 1,
    hint: '先找出相鄰兩數相差多少，再從第 4 個數（23）繼續加兩次！',
    explain: '每次加 6：第 5 個是 29，第 6 個是 29 + 6 = 35。',
    hintSpec: HINTS.pattern([5, 11, 17, 23], 'arith'),
  });
  P5.match('5A1', {
    level: 'hard', focus: ['用符號代表數'],
    prompt: '已知 x = 4，把左邊的代數式和右邊的值配對。',
    pairs: [['x + 5', '9'], ['3x', '12'], ['2x + 3', '11'], ['5x − 6', '14']],
    hint: '把 x = 4 逐一代入左邊每條代數式算出數值。',
    explain: '4+5=9，3×4=12，2×4+3=11，5×4−6=14。',
  });

  // P6 Algebra (6A1)
  const p6Eqs = [
    ['已知 2(x + 6) = 28，求 x。', '28÷2-6', '8', 'easy'],
    ['已知 4(y − 3) = 32，求 y。', '32÷4+3', '11', 'normal'],
    ['已知 5(m + 4) = 65，求 m。', '65÷5-4', '9', 'normal'],
    ['已知 3x + 5x = 72，求 x。', '72÷(3+5)', '9', 'easy'],
    ['已知 9y − 4y = 45，求 y。', '45÷(9-4)', '9', 'normal'],
    ['已知 1.5x = 12，求 x。', '12÷1.5', '8', 'normal'],
    ['已知 0.4x + 2 = 10，求 x。', '(10-2)÷0.4', '20', 'hard'],
    ['已知 2/3 x = 14，求 x。', '14÷(2/3)', '21', 'hard'],
    ['已知 3/4 y − 2 = 7，求 y。', '(7+2)÷(3/4)', '12', 'hard'],
    ['4 個相同禮盒共重 600 克，每個禮盒裝有一個重 x 克的蛋糕和一個重 25 克的盒。已知 4(x + 25) = 600，求 x。', '600÷4-25', '125', 'hard'],
  ];
  for (const [prompt, expression, answer, level] of p6Eqs) {
    P6.calc('6A1', {
      level, focus: ['簡易方程'], prompt, expression, answer,
      hint: '含括號方程先兩邊除以括號外倍數；同類項先合併；含分數或小數係數兩邊同除以該係數。',
      explain: `解得未知數 = ${answer}。`,
    });
  }
  for (const [prompt, options, answer, level, explain] of [
    ['解方程 3(x − 4) = 27，x 的值是多少？', ['5', '9', '13', '15'], 2, 'normal', '兩邊除以 3 得 x − 4 = 9，兩邊加 4 得 x = 13。'],
    ['解方程 8x − 3x = 45，x 的值是多少？', ['5', '8', '9', '15'], 2, 'easy', '5x = 45，x = 9。'],
    ['解方程 0.5x + 6 = 14，x 的值是多少？', ['4', '16', '8', '40'], 1, 'hard', '0.5x = 8，x = 8 ÷ 0.5 = 16。'],
    ['解方程 2/5 y = 10，y 的值是多少？', ['4', '20', '25', '50'], 2, 'hard', 'y = 10 ÷ 2/5 = 10 × 5/2 = 25。'],
  ]) {
    P6.choice('6A1', {
      level, focus: ['簡易方程'], prompt, options, answer,
      hint: '按天平平衡逐步化簡，再代入原方程驗算。', explain,
    });
  }
  for (const [prompt, text, extras, level, explain] of [
    ['解方程填上 x 的值。', '已知 6x + 3x = 54，則 x = [6]。', ['5', '7', '9'], 'easy', '9x = 54，x = 6。'],
    ['解含括號方程。', '已知 5(x − 2) = 45，則 x = [11]。', ['7', '9', '13'], 'normal', 'x − 2 = 9，x = 11。'],
    ['解小數方程。', '已知 0.2x = 8，則 x = [40]。', ['4', '16', '80'], 'hard', '8 ÷ 0.2 = 40。'],
  ]) {
    P6.fill('6A1', {
      level, focus: ['簡易方程'], prompt, text, bank: true, extras,
      hint: '利用等式平衡原理一步步算出未知數。', explain,
    });
  }
  P6.match('6A1', {
    level: 'normal', focus: ['簡易方程'],
    prompt: '把左邊的方程和右邊正確的解配對。',
    pairs: [['3(x + 2) = 21', 'x = 5'], ['5x + x = 42', 'x = 7'], ['0.5x = 6', 'x = 12'], ['1/3 x = 5', 'x = 15']],
    hint: '逐條解出未知數（或把右邊的值代入左邊驗算）。',
    explain: '3(5+2)=21，6(7)=42，0.5(12)=6，(1/3)(15)=5。',
  });

  // =========================================================================
  // MEASURES EXPANSION (P1-P6: tools, unit conversions, perimeter, area, volume, speed, angles)
  // =========================================================================
  // P1 Measures extra
  for (const [tick, level] of [[4, 'easy'], [6, 'easy'], [10, 'normal'], [14, 'normal'], [16, 'hard']]) {
    P1.tool('1M3', {
      level, tool: 'ruler', mode: 'read', step: 1, start: 0, tick, unit: 'cm', answer: String(tick),
      prompt: '圖中的鉛筆長多少厘米？',
      hint: '左端在 0 刻度，直接讀出右端指向的數字。', explain: `鉛筆長 ${tick} 厘米。`,
    });
  }
  for (const [time, mode, prompt, level] of [
    [60, 'read', '午膳完結時，鐘面顯示的是甚麼時間？', 'easy'],
    [360, 'read', '爸爸下班回家時，鐘面顯示的是甚麼時間？', 'easy'],
    [210, 'read', '下午茶時間到了，鐘面顯示的是甚麼時間？', 'normal'],
    [630, 'read', '上午美術課開始，鐘面顯示的是甚麼時間？', 'hard'],
    [540, 'set', '把時鐘撥到 9 時正。', 'easy'],
    [450, 'set', '把時鐘撥到 7 時半。', 'normal'],
  ]) {
    P1.tool('1M4', {
      level, tool: 'clock', mode, time, prompt,
      hint: '分針指 12 是整時，分針指 6 是半時。',
      explain: `時間為 ${Math.floor(time / 60) || 12} 時${time % 60 ? '半' : '正'}。`,
    });
  }
  P1.calc('1M2', { level: 'normal', prompt: '妹妹有 7 個一元硬幣，放了 2 個到錢箱，手上還剩多少元？', expression: '7-2', unit: '元', hint: '原有 7 個一元硬幣，移走 2 個用減法。', explain: '7 − 2 = 5（元）。' });
  P1.calc('1M2', { level: 'easy', prompt: '小明有 3 個一元硬幣，爸爸再給他 4 個一元硬幣，他共有多少元？', expression: '3+4', unit: '元', hint: '合起來共有多少元用加法。', explain: '3 + 4 = 7（元）。' });
  P1.calc('1M3', { level: 'easy', prompt: '黃帶長 7 厘米，綠帶長 9 厘米。兩條絲帶合共長多少厘米？', expression: '7+9', unit: '厘米', hint: '求合共長度用加法。', explain: '7 + 9 = 16（厘米）。' });

  // P2 Measures extra
  for (const [start, tick, level] of [[1, 10, 'normal'], [2, 13, 'normal'], [4, 16, 'hard'], [0, 11, 'easy']]) {
    P2.tool('2M1', {
      level, tool: 'ruler', mode: 'read', step: 1, start, tick, unit: 'cm', answer: String(tick - start),
      prompt: '圖中的鉛筆長多少厘米？',
      hint: start ? '用右端終點刻度減去左端起點刻度。' : '從 0 開始直接讀終點刻度。',
      explain: `${tick} − ${start} = ${tick - start} 厘米。`,
    });
  }
  for (const [time, mode, prompt, level] of [
    [100, 'read', '午休結束時，鐘面顯示的是甚麼時間？', 'easy'],
    [350, 'read', '籃球訓練結束時，鐘面顯示的是甚麼時間？', 'normal'],
    [615, 'set', '把時鐘撥到 10 時 15 分。', 'normal'],
    [160, 'set', '把時鐘撥到 2 時 40 分。', 'hard'],
  ]) {
    P2.tool('2M2', {
      level, tool: 'clock', mode, time, prompt,
      hint: '時針看剛過哪個數，分針每大格代表 5 分鐘。',
      explain: `時間為 ${Math.floor(time / 60) || 12} 時 ${String(time % 60).padStart(2, '0')} 分。`,
    });
  }
  P2.calc('2M1', { level: 'normal', focus: ['單位換算', '長度和距離'], tool: 'mPluscm', major: 3, minor: 25, prompt: '3 米 25 厘米 等於多少厘米？', expression: '3 × 100 + 25', answer: '325', unit: 'cm', hint: '1 米 = 100 厘米。', explain: '3 × 100 + 25 = 325 厘米。' });
  P2.calc('2M3', { level: 'normal', prompt: '爸爸買了一盒 36 元的西餅，付了一張 50 元紙幣，應找回多少元？', expression: '50-36', unit: '元', hint: '找回金額 ＝ 50 − 36。', explain: '50 − 36 = 14（元）。' });
  P2.fill('2M2', { level: 'normal', prompt: '填上正確的時間換算。', text: '1 小時 20 分鐘等於[80]分鐘。', bank: true, extras: ['70', '120', '90'], hint: '1 小時 ＝ 60 分鐘，再加 20 分鐘。', explain: '60 + 20 = 80（分鐘）。', hintSpec: HINTS.timeCalc('elapsed') });

  // P3 Measures extra
  for (const [step, tick, level] of [[50, 9, 'easy'], [25, 11, 'normal'], [10, 16, 'normal'], [50, 15, 'hard']]) {
    P3.tool('3M3', {
      level, tool: 'jug', mode: 'read', step, tick, start: 0, unit: 'mL', answer: String(step * tick),
      prompt: '量杯裏有多少毫升水？',
      hint: `每小格代表 ${step} 毫升，沿水面數格。`, explain: `${tick} × ${step} = ${step * tick} 毫升。`,
    });
  }
  for (const [step, tick, level] of [[100, 7, 'easy'], [50, 17, 'normal'], [25, 22, 'normal'], [10, 34, 'hard']]) {
    P3.tool('3M5', {
      level, tool: 'scale', mode: 'read', step, tick, start: 0, unit: 'g', answer: String(step * tick),
      prompt: '磅上的物件重多少克？',
      hint: `每小格代表 ${step} 克，順着指針數格。`, explain: `${tick} × ${step} = ${step * tick} 克。`,
    });
  }
  P3.calc('3M3', { level: 'normal', focus: ['容量', '單位換算'], tool: 'LPlusmL', major: 2, minor: 600, prompt: '2 公升 600 毫升 等於多少毫升？', expression: '2 × 1000 + 600', answer: '2600', unit: 'mL', hint: '1 公升 = 1000 毫升。', explain: '2 × 1000 + 600 = 2600 毫升。' });
  P3.calc('3M5', { level: 'normal', focus: ['重量', '單位換算'], tool: 'kgPlusg', major: 3, minor: 250, prompt: '3 公斤 250 克 等於多少克？', expression: '3 × 1000 + 250', answer: '3250', unit: 'g', hint: '1 公斤 = 1000 克。', explain: '3 × 1000 + 250 = 3250 克。' });
  P3.calc('3M1', { level: 'normal', focus: ['長度和距離', '單位換算'], prompt: '5 公里 80 米等於多少米？', expression: '5×1000+80', answer: '5080', unit: '米', hint: '1 公里 = 1000 米，留意百位補 0。', explain: '5000 + 80 = 5080 米。' });
  P3.fill('3M5', { level: 'easy', focus: ['重量'], prompt: '填上合適的重量單位。', text: '一個蘋果大約重 200 [克]。', bank: true, extras: ['公斤', '毫升', '厘米'], hint: '一個蘋果較輕，少於 1 公斤。', explain: '一個蘋果重約 200 克。', hintSpec: HINTS.chooseUnit('weight') });
  P3.fill('3M3', { level: 'easy', focus: ['容量'], prompt: '填上合適的容量單位。', text: '一個家用大水桶的容量大約是 10 [公升]。', bank: true, extras: ['毫升', '公斤', '米'], hint: '大水桶能裝很多水，用較大的容量單位。', explain: '大水桶容量約 10 公升。', hintSpec: HINTS.chooseUnit('capacity') });
  P3.match('3M5', {
    level: 'normal', focus: ['重量', '容量', '單位換算'],
    prompt: '把左邊和右邊相等的重量或容量配對。',
    pairs: [['1 公斤 50 克', '1050 克'], ['2 公升 400 毫升', '2400 毫升'], ['3 厘米 6 毫米', '36 毫米'], ['4 米 5 厘米', '405 厘米']],
    hint: '核對每個單位進率（10、100、1000），小心補零。',
    explain: '1050g, 2400mL, 36mm, 405cm。',
  });
  P3.order('3M5', {
    level: 'hard', focus: ['重量', '單位換算'],
    prompt: '把下列重量由輕至重排列。',
    items: ['650 克', '1 公斤 50 克', '1200 克', '2 公斤'],
    hint: '全部換算成克（1 公斤 = 1000 克），再由小至大排。',
    explain: '650g < 1050g < 1200g < 2000g。',
  });

  // P4 Measures extra (more perimeter, area, unit conversions, tools)
  const p4PerimArea = [
    ['4M1', ['周界'], '一個長方形籃球場長 28 米、闊 15 米，它的周界是多少米？', '(28+15)×2', '米', 'normal'],
    ['4M1', ['周界'], '一塊正方形告示板的邊長是 18 厘米，它的周界是多少厘米？', '18×4', '厘米', 'easy'],
    ['4M2', ['面積'], '一塊長方形草坪長 16 米、闊 9 米，面積是多少平方米？', '16×9', '平方米', 'normal'],
    ['4M2', ['面積'], '一塊正方形手巾邊長 14 厘米，面積是多少平方厘米？', '14×14', '平方厘米', 'normal'],
    ['4M2', ['面積'], '長方形走廊長 12 米、闊 3 米，鋪上防滑墊每平方米 50 元，共需多少元？', '12×3×50', '元', 'hard'],
  ];
  for (const [u, focus, prompt, expression, unit, level] of p4PerimArea) {
    P4.calc(u, {
      level, focus, prompt, expression, unit,
      hint: u === '4M1' ? '周界是外圍四邊總長：正方形＝邊長×4，長方形＝(長＋闊)×2。' : '面積是內部大小：長方形＝長×闊，正方形＝邊長×邊長。',
      explain: `${expression} = ${eval(expression.replace(/×/g, '*'))}（${unit}）。`,
    });
  }
  for (const [step, tick, unit, level] of [[50, 18, 'kg', 'normal'], [100, 24, 'kg', 'easy'], [25, 36, 'kg', 'hard']]) {
    const ans = step * tick / 1000;
    P4.tool('4M1', {
      level, focus: ['單位換算'], tool: 'scale', mode: 'read', step, tick, start: 0, unit, answer: String(ans),
      prompt: '磅上的物件重多少公斤？',
      hint: '先讀出克數，再除以 1000 換成公斤。', explain: `${step * tick} 克 = ${ans} 公斤。`,
    });
  }
  for (const [step, tick, unit, level] of [[50, 12, 'L', 'easy'], [25, 14, 'L', 'normal'], [10, 15, 'L', 'hard']]) {
    const ans = step * tick / 1000;
    P4.tool('4M1', {
      level, focus: ['單位換算'], tool: 'jug', mode: 'read', step, tick, start: 0, unit, answer: String(ans),
      prompt: '量杯裏有多少公升水？',
      hint: '先讀出毫升數，再除以 1000 換成公升。', explain: `${step * tick} 毫升 = ${ans} 公升。`,
    });
  }
  for (const [step, start, tick, unit, level] of [[1, 0, 8, 'mm', 'easy'], [1, 3, 15, 'mm', 'normal'], [1, 0, 15, 'm', 'hard']]) {
    const cmVal = (tick - start) * step;
    const ans = unit === 'mm' ? cmVal * 10 : cmVal / 100;
    P4.tool('4M1', {
      level, focus: ['長度和距離', '單位換算'], tool: 'ruler', mode: 'read', step, start, tick, unit, answer: String(ans),
      prompt: unit === 'mm' ? '圖中的鉛筆長多少毫米？' : '圖中的鉛筆長多少米？',
      hint: unit === 'mm' ? '先量厘米長度再乘 10 換成毫米。' : '先量厘米長度再除以 100 換成米。',
      explain: `${cmVal} 厘米 = ${ans} ${unit}。`,
    });
  }
  P4.choice('4M1', {
    level: 'normal', focus: ['周界'],
    prompt: '一個長方形的周界是 30 厘米，已知長是 9 厘米，闊是多少厘米？',
    options: ['6 厘米', '12 厘米', '21 厘米', '7 厘米'], answer: 0,
    hint: '長方形周界的一半是「長 ＋ 闊」（30 ÷ 2 = 15），再減去長 9 厘米。',
    explain: '30 ÷ 2 − 9 = 15 − 9 = 6（厘米）。',
    hintSpec: P4.cHint('format', [{
      ask: '長方形周界 30 厘米包含 2 條長和 2 條闊，先算 30 ÷ 2 代表甚麼？', accept: 'lw',
      tip: '周界 ÷ 2 等於「1 條長 ＋ 1 條闊」，再減去已知的長就得出闊。', example: '例如周界 20 厘米、長 6 厘米：20÷2 = 10，闊 = 10 − 6 = 4 厘米。', why: '先求長加闊的和，最不易算錯。',
      mistakes: { sub: '直接 30 − 9 漏減了另一條長，而且剩下的是兩條闊！' },
      choices: [['lw', '1 條長 ＋ 1 條闊的和'], ['sub', '直接就是闊的長度']],
    }], '計算 30 ÷ 2 − 9 選出正確闊度。', { banner: '由長方形周界求闊', diagramNote: '長 ＋ 闊 ＝ 周界 ÷ 2' }),
  });

  // P5 Measures extra (area of tri/para/trap + volume + tools)
  const p5Measures = [
    ['5M1', ['面積'], '一個三角形路牌底長 16 厘米、高 12 厘米，面積是多少平方厘米？', '16×12÷2', '平方厘米', 'normal', null],
    ['5M1', ['面積'], '一個平行四邊形畫框底長 18 厘米、高 11 厘米，面積是多少平方厘米？', '18×11', '平方厘米', 'normal', null],
    ['5M1', ['面積'], '一個梯形書桌的上底是 50 厘米、下底是 90 厘米、高是 40 厘米，面積是多少平方厘米？', '(50+90)×40÷2', '平方厘米', 'hard', HINTS.areaTrapezium()],
    ['5M2', ['體積'], '一個正方體魔術方塊邊長 6 厘米，體積是多少立方厘米？', '6×6×6', '立方厘米', 'easy', HINTS.volume('cuboid')],
    ['5M2', ['體積'], '一個長方體禮盒長 15 厘米、闊 10 厘米、高 8 厘米，體積是多少立方厘米？', '15×10×8', '立方厘米', 'normal', HINTS.volume('cuboid')],
    ['5M2', ['體積'], '一個長方體書箱長 40 厘米、闊 25 厘米、高 20 厘米，體積是多少立方厘米？', '40×25×20', '立方厘米', 'hard', HINTS.volume('cuboid')],
  ];
  for (const [u, focus, prompt, expression, unit, level, hintSpec] of p5Measures) {
    P5.calc(u, {
      level, focus, prompt, expression, unit, hintSpec,
      hint: u === '5M2' ? '體積 ＝ 長 × 闊 × 高。' : '平行四邊形＝底×高；三角形＝底×高÷2；梯形＝(上底＋下底)×高÷2。',
      explain: `${expression} = ${eval(expression.replace(/×/g, '*').replace(/÷/g, '/'))}（${unit}）。`,
    });
  }
  P5.choice('5M2', {
    level: 'hard', focus: ['體積'],
    prompt: '一個長方體木盒的體積是 120 立方厘米，長 6 厘米、闊 5 厘米，它的高是多少厘米？',
    options: ['3 厘米', '4 厘米', '5 厘米', '10 厘米'], answer: 1,
    hint: '先算底面積 6 × 5 = 30，再用體積 120 除以底面積 30。',
    explain: '120 ÷ (6 × 5) = 120 ÷ 30 = 4（厘米）。',
    hintSpec: HINTS.volume('cuboid'),
  });
  for (const [step, tick, unit, level] of [[50, 28, 'kg', 'normal'], [100, 32, 'kg', 'easy']]) {
    const ans = step * tick / 1000;
    P5.tool('5M2', { level, focus: ['重量', '單位換算'], tool: 'scale', mode: 'read', step, tick, start: 0, unit, answer: String(ans), prompt: '磅上的物件重多少公斤？', hint: '讀出克數再除以 1000。', explain: `${step * tick} 克 = ${ans} 公斤。` });
  }
  for (const [step, tick, unit, level] of [[50, 14, 'L', 'normal'], [25, 12, 'L', 'easy']]) {
    const ans = step * tick / 1000;
    P5.tool('5M2', { level, focus: ['容量', '單位換算'], tool: 'jug', mode: 'read', step, tick, start: 0, unit, answer: String(ans), prompt: '量杯裏有多少公升水？', hint: '讀出毫升數再除以 1000。', explain: `${step * tick} 毫升 = ${ans} 公升。` });
  }
  P5.tool('5M2', { level: 'normal', focus: ['長度和距離', '單位換算'], tool: 'ruler', mode: 'read', step: 1, start: 2, tick: 17, unit: 'mm', answer: '150', prompt: '圖中的鉛筆長多少毫米？', hint: '先算出厘米長度，再乘 10 換成毫米。', explain: '15 厘米 = 150 毫米。' });

  // P6 Measures extra (angles, volume-water, circumference, speed, circle area, tools)
  for (const [tick, level] of [[5, 'easy'], [9, 'normal'], [15, 'normal'], [19, 'hard'], [27, 'hard'], [31, 'hard']]) {
    P6.tool('6M1', {
      level, focus: ['量角器'], tool: 'angle', mode: 'read', step: 5, tick, start: 0, unit: '°', answer: String(tick * 5),
      prompt: '圖中橙色的角是多少度？',
      hint: '由右方 0° 線開始，每小格 5° 數到橙線。', explain: `${tick} × 5° = ${tick * 5}°。`,
    });
  }
  P6.tool('6M2', { level: 'normal', focus: ['單位換算'], tool: 'jug', mode: 'read', step: 50, tick: 16, start: 0, unit: 'L', answer: '0.8', prompt: '量杯裏有多少公升水？', hint: '讀出毫升數再除以 1000。', explain: '800 毫升 = 0.8 公升。' });
  P6.tool('6M2', { level: 'normal', focus: ['單位換算'], tool: 'scale', mode: 'read', step: 50, tick: 26, start: 0, unit: 'kg', answer: '1.3', prompt: '磅上的物件重多少公斤？', hint: '讀出克數再除以 1000。', explain: '1300 克 = 1.3 公斤。' });
  P6.tool('6M2', { level: 'easy', focus: ['單位換算'], tool: 'ruler', mode: 'read', step: 0.5, start: 2, tick: 15, unit: 'cm', answer: '6.5', prompt: '圖中的鉛筆長多少厘米？', hint: '每小格 0.5 厘米，終點減起點。', explain: '7.5 − 1 = 6.5 厘米。' });

  const p6MeasCalc = [
    ['6M2', ['體積', '單位換算'], '一個長方體魚缸內長 30 厘米、闊 20 厘米，放入一塊珊瑚後水面上升 4 厘米。珊瑚的體積是多少立方厘米？', '30×20×4', '立方厘米', 'normal', HINTS.volume('water')],
    ['6M3', ['周界'], '一個圓形時鐘的直徑是 30 厘米，取 π 為 3.14，鐘面外框周界是多少厘米？', '30×3.14', '厘米', 'easy', HINTS.circle('circumference')],
    ['6M3', ['周界'], '一個圓形噴水池的半徑是 7 米，取 π 為 22/7，水池的圓周是多少米？', '2×7×22/7', '米', 'normal', HINTS.circle('circumference')],
    ['6M4', ['速率'], '渡輪以每小時 24 公里的速率航行 2 小時，一共航行了多少公里？', '24×2', '公里', 'easy', null],
    ['6M4', ['速率'], '小強跑步 50 秒跑了 200 米，他的平均速率是多少米每秒？', '200÷50', '米每秒', 'easy', null],
    ['6M4', ['速率'], '高速列車行駛 450 公里用了 3 小時，平均速率是多少公里每小時？', '450÷3', '公里每小時', 'normal', null],
    ['6M5', ['面積'], '一個圓形花圃的半徑是 10 米，取 π 為 3.14，花圃面積是多少平方米？', '3.14×10×10', '平方米', 'easy', HINTS.circle('area')],
    ['6M5', ['面積'], '一塊圓形餅乾的直徑是 8 厘米，取 π 為 3.14，它的表面面積是多少平方厘米？', '3.14×4×4', '平方厘米', 'hard', HINTS.circle('area')],
  ];
  for (const [u, focus, prompt, expression, unit, level, hintSpec] of p6MeasCalc) {
    P6.calc(u, {
      level, focus, prompt, expression, unit, hintSpec,
      hint: '先確認已知的是半徑還是直徑（或長闊高／距離與時間），再代入對應公式。',
      explain: `計算結果為 ${Number(eval(expression.replace(/×/g, '*').replace(/÷/g, '/')).toFixed(4))}（${unit}）。`,
    });
  }
  P6.fill('6M3', { level: 'normal', focus: ['周界'], prompt: '計算圓周（取 π = 3.14）。', text: '直徑 10 厘米的圓，圓周約是[31.4]厘米。', bank: true, extras: ['15.7', '62.8', '78.5'], hint: '圓周 ＝ π × 直徑。', explain: '3.14 × 10 = 31.4 厘米。', hintSpec: HINTS.circle('circumference') });
  P6.fill('6M4', { level: 'normal', focus: ['速率'], prompt: '根據速率公式填空。', text: '貨車行駛 180 公里用了 3 小時，平均速率是每小時[60]公里。', bank: true, extras: ['45', '90', '540'], hint: '速率 ＝ 距離 ÷ 時間。', explain: '180 ÷ 3 = 60（公里每小時）。', hintSpec: HINTS.speedConcept() });
  P6.fill('6M5', { level: 'normal', focus: ['面積'], prompt: '計算圓面積（取 π = 3.14）。', text: '半徑 2 米的圓，面積約是[12.56]平方米。', bank: true, extras: ['6.28', '25.12', '3.14'], hint: '圓面積 ＝ π × 半徑 × 半徑。', explain: '3.14 × 2 × 2 = 12.56 平方米。', hintSpec: HINTS.circle('area') });

  // =========================================================================
  // SHAPES EXPANSION (P1-P6: choice, multi, fill, match, sort, polygon)
  // =========================================================================
  // P1 Shapes extra
  P1.multi('1S1', {
    level: 'normal', prompt: '下列哪些日常物件像「球體」？請選出所有正確答案。',
    options: ['籃球', '魔術方塊', '彈珠', '汽水罐', '網球'], answers: [0, 2, 4],
    hint: '球體沒有平面，從任何方向看都是圓滾滾的。', explain: '籃球、彈珠、網球都像球體。', hintSpec: HINTS.solid('basic'),
  });
  P1.fill('1S2', { level: 'easy', prompt: '填上正確的邊數。', text: '一個五邊形有[5]條直邊。', bank: true, extras: ['3', '4', '6'], hint: '從名稱「五邊形」可知邊數。', explain: '五邊形有 5 條直邊。', hintSpec: P1.cHint('sides', [{ ask: '數多邊形的邊時要怎樣才不重複？', accept: 'stop', tip: '從標記出發數一圈，回到起點就停。', example: '三角形有 3 條邊。', why: '不重複不漏數。', mistakes: { again: '回到起點就停，不要再數第一條邊！' }, choices: [['stop', '回到起點就停'], ['again', '回到起點再數多一條']] }], '填上五邊形的邊數。', { sides: 5 }) });
  P1.sort('1S3', {
    level: 'easy', prompt: '把下列方向詞按左右一組和上下一組分類。',
    groups: [
      { name: '左右方向', items: ['左面', '右面'] },
      { name: '上下方向', items: ['上面', '下面'] },
    ],
    hint: '把代表左右與代表上下的詞分開。', explain: '左面、右面為左右方向；上面、下面為上下方向。',
  });

  // P2 Shapes extra
  P2.fill('2S1', { level: 'easy', prompt: '填上正確的立體名稱。', text: '上下各有一個圓形平面、側面是曲面的立體是[圓柱]。', bank: true, extras: ['圓錐', '球體', '角錐'], hint: '想一想直身汽水罐的立體名稱。', explain: '圓柱有 2 個圓形平面和 1 個曲面。', hintSpec: HINTS.solid('basic') });
  P2.fill('2S3', { level: 'normal', prompt: '按順時針方向填空。', text: '面向南方，向右轉一個直角後會面向[西]方。', bank: true, extras: ['東', '北', '南'], hint: '順時針順序：北 → 東 → 南 → 西。', explain: '南順時針轉一格是西。', hintSpec: HINTS.compass(false) });
  P2.multi('2S2', {
    level: 'normal', prompt: '下列哪些物件的角通常可以看到直角？請選出所有正確答案。',
    options: ['數學課本的角', '黑板的角', '圓形硬幣的邊緣', '長方形門的角'], answers: [0, 1, 3],
    hint: '長方形和正方形的角都是直角；圓形沒有角。', explain: '課本、黑板和門都是長方形，四個角都是直角。', hintSpec: HINTS.quad(true),
  });
  P2.match('2S4', {
    level: 'easy', prompt: '把左邊的圖形和右邊的描述配對。',
    pairs: [['正方形', '四條邊一樣長，有四個直角'], ['三角形', '有三條直邊'], ['圓形', '沒有直邊，外框是曲線']],
    hint: '逐一核對邊數和有沒有直角。', explain: '正方形四邊等長四直角，三角形三直邊，圓形無直邊。',
  });

  // P3 Shapes extra
  P3.choice('3S1', { level: 'normal', prompt: '下列哪種四邊形的兩組對邊分別平行且長度相等？', options: ['平行四邊形', '梯形', '三角形', '五邊形'], answer: 0, hint: '梯形只有一組對邊平行。', explain: '平行四邊形有兩組對邊分別平行且相等。', hintSpec: HINTS.parallel() });
  P3.fill('3S1', { level: 'normal', prompt: '填上正確詞語。', text: '在同一平面上永不相交、距離處處相等的兩條直線稱為互相[平行]。', bank: true, extras: ['垂直', '相交', '重疊'], hint: '像火車路軌一樣永不相交。', explain: '處處等距永不相交的兩條直線互相平行。', hintSpec: HINTS.parallel() });
  P3.fill('3S2', { level: 'easy', prompt: '按邊長分類三角形。', text: '三條邊長度全部相等的三角形是[等邊]三角形。', bank: true, extras: ['等腰', '不等邊', '直角'], hint: '三條邊一樣長叫甚麼三角形？', explain: '三條邊全部等長是等邊三角形。', hintSpec: HINTS.triangle(false) });
  P3.multi('3S2', {
    level: 'normal', prompt: '下列哪些三角形名稱在按邊長分類時會用到？請選出所有正確答案。',
    options: ['等邊三角形', '等腰三角形', '不等邊三角形', '梯形'], answers: [0, 1, 2],
    hint: '三角形按邊長相等的條數分為三類。', explain: '等邊、等腰、不等邊都是按邊長分類的三角形；梯形是四邊形。', hintSpec: HINTS.triangle(false),
  });
  P3.sort('3S1', {
    level: 'normal', prompt: '把下列四邊形按平行對邊的組數分類。',
    groups: [
      { name: '只有一組對邊平行', items: ['梯形', '直角梯形'] },
      { name: '有兩組對邊平行', items: ['平行四邊形', '長方形', '正方形'] },
    ],
    hint: '所有梯形都只有一組對邊平行；平行四邊形、長方形、正方形都有兩組。',
    explain: '梯形只有一組對邊平行；其餘三種均有兩組對邊平行。',
  });
  P3.match('3S1', {
    level: 'normal', prompt: '把左邊的幾何名稱和右邊的特徵配對。',
    pairs: [['平行線', '同一平面內永不相交的直線'], ['垂直線', '相交並形成直角的直線'], ['梯形', '只有一組對邊平行的四邊形']],
    hint: '分清「平行」和「垂直」，並核對梯形定義。', explain: '三項幾何概念一一對應。',
  });

  // P4 Shapes extra
  P4.choice('4S3', { level: 'normal', prompt: '正南和正東正中間是哪一個方向？', options: ['東北', '東南', '西南', '西北'], answer: 1, hint: '南和東之間的方向是甚麼？', explain: '正南和正東之間是東南方。', hintSpec: HINTS.compass(true) });
  P4.choice('4S3', { level: 'normal', prompt: '正北和正西正中間是哪一個方向？', options: ['東北', '東南', '西南', '西北'], answer: 3, hint: '北和西之間的方向是甚麼？', explain: '正北和正西之間是西北方。', hintSpec: HINTS.compass(true) });
  P4.fill('4S3', { level: 'hard', prompt: '根據觀測中心判斷方向。', text: '圖書館在公園的東南方，那麼公園在圖書館的[西北]方。', bank: true, extras: ['東南', '東北', '西南'], hint: '交換觀測點後，方向剛好完全相反（東對西、南對北）。', explain: '東南的相反方向是西北。', hintSpec: HINTS.compass(true) });
  P4.multi('4S1', {
    level: 'normal', prompt: '關於菱形，下列哪些性質一定正確？請選出所有正確答案。',
    options: ['四條邊長度相等', '兩組對邊分別平行', '四個角必定都是直角', '它屬於平行四邊形的一種'], answers: [0, 1, 3],
    hint: '想想一般菱形有沒有一定要有直角？', explain: '菱形四邊等長、兩組對邊平行（故屬平行四邊形），但不一定有直角。', hintSpec: HINTS.quad(false),
  });
  P4.sort('4S3', {
    level: 'easy', prompt: '把下列八個方向按「主要方向」和「斜方向」分類。',
    groups: [
      { name: '四個主要方向', items: ['東', '南', '西', '北'] },
      { name: '四個斜方向', items: ['東北', '東南', '西南', '西北'] },
    ],
    hint: '東西南北是主要方向，由兩個字組成的為斜方向。',
    explain: '東、南、西、北為主方向；東北、東南、西南、西北為斜方向。',
  });

  // P5 Shapes extra
  P5.choice('5S2', { level: 'normal', focus: ['立體圖形'], prompt: '一個六角柱共有多少個頂點？', options: ['6 個', '8 個', '12 個', '18 個'], answer: 2, hint: '角柱上下各有一個底面，頂點數 ＝ 底面邊數 × 2。', explain: '6 × 2 = 12（個頂點）。', hintSpec: HINTS.solid('fev') });
  P5.choice('5S2', { level: 'hard', focus: ['立體圖形'], prompt: '用平行於底面的平面切開正方體，所得的截面是甚麼形狀？', options: ['圓形', '三角形', '正方形', '梯形'], answer: 2, hint: '正方體的底面是正方形，平行底面橫切截面與底面相同。', explain: '平行正方體底面的截面是正方形。', hintSpec: HINTS.solid('prism-cut') });
  P5.fill('5S2', { level: 'normal', focus: ['立體圖形'], prompt: '根據角錐特徵填空。', text: '一個五角錐共有[6]個面。', bank: true, extras: ['5', '7', '10'], hint: '五角錐有 1 個五邊形底面和 5 個三角形側面。', explain: '1 + 5 = 6 個面。', hintSpec: HINTS.solid('fev') });
  P5.fill('5S1', { level: 'normal', focus: ['圓'], prompt: '根據半徑與直徑關係填空。', text: '一個圓的直徑是 24 厘米，它的半徑是[12]厘米。', bank: true, extras: ['6', '24', '48'], hint: '半徑是直徑的一半（除以 2）。', explain: '24 ÷ 2 = 12 厘米。', hintSpec: HINTS.circle('basic') });
  P5.multi('5S2', {
    level: 'normal', focus: ['立體圖形'],
    prompt: '關於正方體（正六面體），下列哪些描述正確？請選出所有正確答案。',
    options: ['有 6 個大小相同的正方形面', '有 12 條長度相等的稜', '有 8 個頂點', '有曲面'], answers: [0, 1, 2],
    hint: '數一數骰子的面、稜和頂點數目。', explain: '正方體有 6 個正方形面、12 條等長稜和 8 個頂點，沒有曲面。', hintSpec: HINTS.solid('fev'),
  });
  P5.match('5S1', {
    level: 'easy', focus: ['圓'],
    prompt: '把左邊圓的半徑和右邊對應的直徑配對。',
    pairs: [['半徑 3 cm', '直徑 6 cm'], ['半徑 5 cm', '直徑 10 cm'], ['半徑 8 cm', '直徑 16 cm'], ['半徑 12 cm', '直徑 24 cm']],
    hint: '直徑 ＝ 半徑 × 2。', explain: '3×2=6，5×2=10，8×2=16，12×2=24。',
  });
  P5.sort('5S1', {
    level: 'normal', focus: ['圓', '立體圖形'],
    prompt: '把下列立體沿平行底面切開後，按截面形狀分類。',
    groups: [
      { name: '截面是圓形', items: ['直圓柱', '直圓錐'] },
      { name: '截面是多邊形', items: ['三角柱', '正方體', '五角柱'] },
    ],
    hint: '平行底面的截面與底面形狀相同！', explain: '圓柱、圓錐底面是圓形；角柱底面是多邊形。',
  });

  // P6 Shapes extra
  P6.choice('6S1', { level: 'easy', focus: ['對稱'], prompt: '等邊三角形共有多少條對稱軸？', options: ['1 條', '2 條', '3 條', '6 條'], answer: 2, hint: '從每個頂點到對邊中點對摺，三條邊都相等。', explain: '等邊三角形共有 3 條對稱軸。', hintSpec: HINTS.symmetry() });
  P6.choice('6S1', { level: 'normal', focus: ['對稱'], prompt: '下列哪一種圖形有無數條對稱軸？', options: ['正方形', '正六邊形', '圓形', '菱形'], answer: 2, hint: '任何一條穿過圓心的直線都能把圓平分成完全重合的兩半。', explain: '圓形有無數條對稱軸。', hintSpec: HINTS.symmetry() });
  P6.choice('6S1', { level: 'hard', focus: ['對稱'], prompt: '正六邊形共有多少條對稱軸？', options: ['3 條', '4 條', '6 條', '12 條'], answer: 2, hint: '正 n 邊形（各邊等長、各角相等）的對稱軸數目等於它的邊數 n。', explain: '正六邊形有 6 條對稱軸。', hintSpec: HINTS.symmetry() });
  P6.fill('6S1', { level: 'normal', focus: ['對稱'], prompt: '填上對稱軸數目。', text: '非正方形的長方形共有[2|二|兩]條對稱軸。', bank: true, extras: ['1', '4', '0'], hint: '只有上下中線和左右中線對摺後能完全重合，對角線不能重合。', explain: '非正方形長方形只有 2 條對稱軸。', hintSpec: HINTS.symmetry() });
  P6.fill('6S1', { level: 'normal', focus: ['對稱'], prompt: '填上對稱軸數目。', text: '非等邊的等腰三角形共有[1|一]條對稱軸。', bank: true, extras: ['0', '2', '3'], hint: '只有由頂角向底邊中點畫出的直線可令兩邊重合。', explain: '非等邊的等腰三角形只有 1 條對稱軸。', hintSpec: HINTS.symmetry() });

  // =========================================================================
  // DATA EXPANSION (P2-P6 extra varied charts)
  // =========================================================================
  P2.tool('2D1', {
    level: 'easy', tool: 'chart', mode: 'read', chartKind: 'icons', step: 1, unit: '朵',
    title: '校園花圃各色花朵數目（朵）',
    bars: [{ name: '紅花', value: 8 }, { name: '黃花', value: 5 }, { name: '粉花', value: 7 }],
    prompt: '「紅花」和「粉花」合共有多少朵？', answer: '15',
    hint: '數出紅花和粉花兩行的圓點數目，再相加。', explain: '8 + 7 = 15（朵）。',
  });
  P2.tool('2D1', {
    level: 'normal', tool: 'chart', mode: 'read', chartKind: 'icons', step: 1, unit: '架',
    title: '玩具架上各類玩具車數目（架）',
    bars: [{ name: '巴士', value: 9 }, { name: '的士', value: 6 }, { name: '消防車', value: 4 }],
    prompt: '「巴士」和「消防車」相差多少架？', answer: '5',
    hint: '數出巴士和消防車的數目，用大減小。', explain: '9 − 4 = 5（架）。',
  });
  P3.tool('3D1', {
    level: 'normal', focus: ['棒形圖'], tool: 'chart', mode: 'read', chartKind: 'bar', step: 5, unit: '人',
    title: '三年級各學會報名人數（人）',
    bars: [{ name: '合唱', value: 25 }, { name: '舞蹈', value: 20 }, { name: '棋藝', value: 15 }, { name: '美勞', value: 30 }],
    prompt: '「美勞」和「棋藝」相差多少人？', answer: '15',
    hint: '每格代表 5 人，分別讀出美勞和棋藝的人數再相減。', explain: '30 − 15 = 15（人）。',
  });
  P4.tool('4D1', {
    level: 'normal', focus: ['棒形圖'], tool: 'chart', mode: 'read', chartKind: 'bar', step: 100, unit: '份',
    title: '社區中心各月派發環保單張數（份）',
    bars: [{ name: '一月', value: 600 }, { name: '二月', value: 400 }, { name: '三月', value: 800 }, { name: '四月', value: 500 }],
    prompt: '「一月」和「三月」合共派發多少份？', answer: '1400',
    hint: '每格代表 100 份，讀出一月和三月再相加。', explain: '600 + 800 = 1400（份）。',
  });
  P4.tool('4D1', {
    level: 'hard', focus: ['棒形圖'], tool: 'chart', mode: 'read', chartKind: 'bar', step: 50, unit: '元',
    title: '義賣攤位各類物品籌得善款（元）',
    bars: [{ name: '書籤', value: 250 }, { name: '曲奇', value: 450 }, { name: '盆栽', value: 350 }, { name: '手工', value: 300 }],
    prompt: '「曲奇」和「書籤」相差多少元？', answer: '200',
    hint: '每格代表 50 元，讀出曲奇和書籤再相減。', explain: '450 − 250 = 200（元）。',
  });
  P6.tool('6D1', {
    level: 'normal', focus: ['平均數'], tool: 'chart', mode: 'read', chartKind: 'bar', step: 5, unit: '分',
    title: '小美四次數學小測分數（分）',
    bars: [{ name: '第1次', value: 80 }, { name: '第2次', value: 85 }, { name: '第3次', value: 90 }, { name: '第4次', value: 85 }],
    prompt: '圖中四次小測的平均數是多少分？', answer: '85',
    hint: '把四次分數相加求總和，再除以 4。', explain: '(80 + 85 + 90 + 85) ÷ 4 = 340 ÷ 4 = 85（分）。',
  });
  P6.tool('6D2', {
    level: 'normal', focus: ['折線圖'], tool: 'chart', mode: 'read', chartKind: 'trend', step: 2, unit: '°C',
    title: '某週一至週五中午氣溫變化（°C）',
    bars: [{ name: '星期一', value: 20 }, { name: '星期二', value: 22 }, { name: '星期三', value: 26 }, { name: '星期四', value: 24 }, { name: '星期五', value: 28 }],
    prompt: '「星期一」和「星期五」相差多少攝氏度？', answer: '8',
    hint: '由星期一和星期五的圓點向左讀刻度再相減。', explain: '28 − 20 = 8（°C）。',
  });
  P6.tool('6D3', {
    level: 'normal', focus: ['圓形圖'], tool: 'chart', mode: 'read', chartKind: 'pie', step: 1, unit: '%',
    title: '六年級同學上學交通方式（%）',
    bars: [{ name: '步行', value: 50 }, { name: '巴士', value: 25 }, { name: '校巴', value: 25 }],
    prompt: '「步行」和「校巴」合共佔百分之幾？', answer: '75',
    hint: '先從全圓 100% 減去步行與巴士得出校巴百分比，再與步行相加。', explain: '校巴 = 25%，50% + 25% = 75%。',
  });
}

module.exports = { expandOther };
