'use strict';

// Dedicated Difficulty-Tier Expansion Module (P1-P6):
//   1. Genuine HARD (高級) multi-step, reverse-thinking, boundary-case, and deep misconception questions.
//   2. Dedicated NCS (非華語) short-sentence, everyday-vocabulary questions across ALL 6 grades & 5 strands.
//   3. Balanced EASY (低級) + deeper MULTI / SORT conceptual pools across P1-P6 so every tier is rich.

const { HINTS } = require('./helpers.cjs');

// Tailored interactive concept hint builders for multi-step / reverse / expression-match questions
function stepHint(banner, diagramNote, ask, good, bad, tip, example, finalAsk) {
  return {
    kind: 'concept',
    visual: 'format',
    prompts: [{
      ask,
      accept: 'ok',
      tip,
      example,
      why: tip,
      mistakes: { no: bad },
      choices: [['ok', good], ['no', bad]],
    }],
    finalAsk,
    extra: { banner, diagramNote },
  };
}

function exprMultiHint(targetStr, methodTip) {
  return {
    kind: 'concept',
    visual: 'sort-calc',
    prompts: [{
      ask: `要選出所有結果等於 ${targetStr} 的算式，應該怎樣做？`,
      accept: 'each',
      tip: methodTip,
      example: `逐條算式計出結果，與 ${targetStr} 核對，不要漏選也不要誤選。`,
      why: '每一個選項都要獨立計算並核對目標值。',
      mistakes: { guess: '不能只憑第一個數字猜測，必須逐條算出結果核對！' },
      choices: [['each', `逐條計算每個選項的結果，選出全部等於 ${targetStr} 的`], ['guess', '只選第一個看起來像的算式']],
    }],
    finalAsk: `逐個核對五條算式，選出所有結果等於 ${targetStr} 的選項。`,
  };
}

function reverseAreaHint(shape, formula) {
  return stepHint(
    `${shape}逆向求邊長／高`,
    formula,
    `已知${shape}面積反求未知邊長或高時，怎樣列式？`,
    formula,
    '直接把面積和已知邊長相加',
    `按面積公式反推：${formula}。`,
    `代入題目的面積和已知數值計算，即可求出未知長度。`,
    `按照「${formula}」代入題目數值算出答案。`
  );
}

function expandLevels(collectors) {
  const { P1, P2, P3, P4, P5, P6 } = collectors;

  // =========================================================================
  // P1: HARD (高級：三數連加、進階位值／數數、多選與分類辨析) + NCS
  //     Strictly NO borrowing, NO 2-step subtraction, NO mul/div, NO shopping/change!
  // =========================================================================
  P1.calc('1N2', {
    level: 'hard', focus: ['加法', '應用題'],
    prompt: '池塘原有 6 隻鴨子，後來游來 5 隻，再游來 7 隻。池塘現在共有多少隻鴨子？',
    expression: '6+5+7', answer: '18', unit: '隻',
    hint: '先把前兩個數相加，再加上第三個數（連加）。',
    explain: '6 + 5 + 7 = 18（隻）。',
  });
  P1.calc('1N4', {
    level: 'hard', focus: ['加法', '應用題'],
    prompt: '一甲班有 24 盆盆栽，一乙班有 18 盆，一丙班有 15 盆。三班合共有多少盆盆栽？',
    expression: '24+18+15', answer: '57', unit: '盆',
    hint: '分兩次把三個班的盆栽數相加，小心個位滿十要進一。',
    explain: '24 + 18 + 15 = 57（盆）。',
    hintSpec: stepHint('三數連加', '24 + 18 + 15', '求三班合共有多少盆，要用哪種運算？', '把三個數依次相加（連加）', '只加前面兩個數', '先算 24 + 18（個位滿十進一），再加上 15。', '例如 12 + 15 + 10：先算 12+15=27，再加 10 得 37。', '依次把三個數相加，記得個位滿十進一。'),
  });
  P1.calc('1N4', {
    level: 'hard', focus: ['加法', '應用題'],
    prompt: '書架第一層有 28 本書，第二層有 35 本書，第三層有 16 本書。三層共有多少本書？',
    expression: '28+35+16', answer: '79', unit: '本',
    hint: '先把 28 加 35，再把結果加 16，記得個位滿十進一。',
    explain: '28 + 35 + 16 = 79（本）。',
    hintSpec: stepHint('三數連加', '28 + 35 + 16', '求三層書架共有多少本書，要怎樣列式？', '把三層的書數依次相加', '把最大的數減去最小的數', '由左至右分兩次加：先加前兩層，再加第三層。', '例如 20 + 30 + 15 = 65。', '分兩步直式相加，小心個位進位。'),
  });
  P1.choice('1N1', {
    level: 'hard', focus: ['比較大小'],
    prompt: '14 位同學排成一列，小美排在第 6 位。小美後面還有多少位同學？',
    options: ['6 位', '7 位', '8 位', '9 位'], answer: 2,
    hint: '把前面包括小美自己在內的 6 位同學減去，就是後面的人數。',
    explain: '14 − 6 = 8（位）。',
    hintSpec: HINTS.countStep('14', false, 1),
  });
  P1.choice('1N3', {
    level: 'hard', focus: ['比較大小'],
    prompt: '一個兩位數，十位數字是 7，個位數字比十位數字少 3。這個兩位數是多少？',
    options: ['73', '74', '47', '37'], answer: 1,
    hint: '先算比 7 少 3 是幾，把這個數字放在個位，7 放在十位。',
    explain: '個位是 7 − 3 = 4，十位是 7，所以是 74。',
    hintSpec: HINTS.placeValue('74', '個位'),
  });
  P1.choice('1N3', {
    level: 'hard', focus: ['比較大小'],
    prompt: '用數字卡 3、8、5 組成最大的兩位雙數（每張卡最多用一次），這個數是多少？',
    options: ['85', '83', '58', '38'], answer: 2,
    hint: '雙數的個位一定要是雙數（0、2、4、6、8），先鎖定個位，再選餘下最大的數字放十位！',
    explain: '只有 8 是雙數，必須放個位；十位選較大的 5，組成 58。',
    hintSpec: HINTS.parity(),
  });
  P1.choice('1N3', {
    level: 'hard', focus: ['比較大小'],
    prompt: '由 45 開始，每 5 個一數往後順數，第 4 個數到的數是哪一個（45 算第 1 個）？',
    options: ['55', '60', '65', '50'], answer: 1,
    hint: '45 是第 1 個，逐次加 5 數到第 4 個：45 → 50 → …',
    explain: '45（第1）、50（第2）、55（第3）、60（第4）。',
    hintSpec: HINTS.countStep('45', true, 5),
  });
  P1.choice('1M2', {
    level: 'hard', focus: ['貨幣'],
    prompt: '小華有 1 個五元、2 個二元和 1 個一元硬幣。他一共有多少元？',
    options: ['8 元', '9 元', '10 元', '11 元'], answer: 2,
    hint: '把所有硬幣的幣值逐個加起來：5 + 2 + 2 + 1。',
    explain: '5 + 2 + 2 + 1 = 10（元）。',
    hintSpec: HINTS.moneyBasic(),
  });
  P1.choice('1M4', {
    level: 'hard', focus: ['時間'],
    prompt: '今天是星期六。那麼「前天」是星期幾？',
    options: ['星期五', '星期四', '星期日', '星期三'], answer: 1,
    hint: '先倒推一天找昨天（星期五），再倒推一天找前天。',
    explain: '星期六的昨天是星期五，前天是星期四。',
    hintSpec: HINTS.timeCalc('calendar'),
  });
  P1.choice('1S3', {
    level: 'hard', focus: ['方向'],
    prompt: '四隻公仔由左至右排成一橫行：小熊在最左邊，小兔在小熊右邊，小貓在小狗左邊且在小兔右邊。最右邊是哪一隻？',
    options: ['小熊', '小兔', '小貓', '小狗'], answer: 3,
    hint: '按線索由左到右逐隻排出來：小熊 → 小兔 → 小貓 → ？',
    explain: '由左至右次序：小熊、小兔、小貓、小狗，最右邊是小狗。',
    hintSpec: HINTS.position(),
  });
  P1.multi('1N1', {
    level: 'hard', focus: ['比較大小'],
    prompt: '下列各數中，哪些大於 11 且小於 19 的單數？請選出所有正確答案。',
    options: ['11', '13', '16', '17', '19'], answers: [1, 3],
    hint: '要同時滿足三個條件：大於 11、小於 19、而且是單數。',
    explain: '13 和 17 都在 11 與 19 之間，且是單數；11 與 19 不算在中間，16 是雙數。',
    hintSpec: HINTS.parity(),
  });
  P1.multi('1N3', {
    level: 'hard', focus: ['比較大小'],
    prompt: '下列哪些兩位數的十位數字比個位數字大？請選出所有正確答案。',
    options: ['62', '49', '80', '55', '73'], answers: [0, 2, 4],
    hint: '逐個比較左邊的十位數字是否大於右邊的個位數字（相等也不算）。',
    explain: '62（6>2）、80（8>0）、73（7>3）符合；49（4<9）和 55（5=5）不符合。',
    hintSpec: HINTS.placeValue('62', '十位'),
  });
  P1.multi('1S1', {
    level: 'hard', focus: ['立體圖形'],
    prompt: '下列哪些立體圖形具有彎曲的面（曲面），可以滾動？請選出所有正確答案。',
    options: ['球體', '正方體', '圓柱體', '長方體', '圓錐體'], answers: [0, 2, 4],
    hint: '想一想哪些立體放倒在桌面上能順暢滾動，它們都有曲面。',
    explain: '球體、圓柱體和圓錐體都有曲面；正方體和長方體只有平面。',
    hintSpec: HINTS.solid(),
  });
  P1.multi('1S2', {
    level: 'normal', focus: ['平面圖形'],
    prompt: '下列哪些圖形屬於四邊形（有 4 條直邊）？請選出所有正確答案。',
    options: ['正方形', '三角形', '長方形', '圓形', '菱形'], answers: [0, 2, 4],
    hint: '數一數每種圖形是否剛好有 4 條直邊。',
    explain: '正方形、長方形和菱形都有 4 條直邊，屬於四邊形。',
    hintSpec: HINTS.quad(),
  });
  P1.multi('1N2', {
    level: 'easy', focus: ['加法'],
    prompt: '下列哪些算式的得數等於 10？請選出所有正確答案。',
    options: ['3 + 7', '4 + 5', '2 + 8', '6 + 4', '5 + 6'], answers: [0, 2, 3],
    hint: '逐題算出得數，看看哪幾條剛好湊成 10。',
    explain: '3+7=10、2+8=10、6+4=10；4+5=9、5+6=11。',
    hintSpec: exprMultiHint('10', '把每一條加法算出來，找出合起來剛好是 10 的組合。'),
  });
  P1.sort('1N3', {
    level: 'hard', focus: ['比較大小'],
    prompt: '把下列兩位數按「比 50 大」和「比 50 小」分類。',
    groups: [
      { name: '比 50 大', items: ['51', '68', '90'] },
      { name: '比 50 小', items: ['49', '35', '18'] },
    ],
    hint: '先比較十位數字；十位都是 5 時，再比較個位是否大於 0。',
    explain: '51、68、90 大於 50；49、35、18 小於 50。',
  });
  const p1HardSums = [
    ['1N2', '籃內有 4 個蘋果、5 個橙和 6 個雪梨。共有多少個水果？', '4+5+6', '15', '個'],
    ['1N2', '草地上有 7 隻白兔、4 隻灰兔和 6 隻黑兔。共有多少隻兔？', '7+4+6', '17', '隻'],
    ['1N4', '小華第一天讀 17 頁書，第二天讀 26 頁，第三天讀 14 頁。三天共讀多少頁？', '17+26+14', '57', '頁'],
    ['1N4', '運動日一年級甲組有 29 人、乙組有 34 人、丙組有 25 人。三組共有多少人？', '29+34+25', '88', '人'],
  ];
  for (const [u, prompt, expression, answer, unit] of p1HardSums) {
    P1.calc(u, {
      level: 'hard', focus: ['加法', '應用題'], prompt, expression, answer, unit,
      hint: '把三個數依序相加，小心個位滿十進一。',
      explain: `${expression.replace(/\+/g, ' + ')} = ${answer}（${unit}）。`,
      hintSpec: stepHint('三數連加', expression.replace(/\+/g, ' + '), '把三部分合起來求總數，要怎樣算？', '先把前兩個數相加，再加上第三個數', '只加其中兩個數', '連加時由左至右分兩次加，個位滿十要進一。', '例如 15 + 16 + 12：先算 15+16=31，再加 12 得 43。', '分兩步把三個數加起來。'),
    });
  }
  P1.order('1N3', {
    level: 'hard', focus: ['比較大小'],
    prompt: '把下列兩位數由大至小排列。',
    items: ['89', '86', '82', '79', '76'],
    hint: '先比較十位數字（8 大於 7），十位相同時再比較個位數字！',
    explain: '由大至小：89、86、82、79、76。',
  });
  // P1 NCS
  P1.calc('1N2', { level: 'ncs', focus: ['加法', '應用題'], prompt: '有 5 個紅波和 4 個藍波。共有多少個波？', expression: '5+4', answer: '9', unit: '個', hint: '把 5 和 4 加起來。', explain: '5 + 4 = 9（個）。' });
  P1.calc('1N2', { level: 'ncs', focus: ['減法', '應用題'], prompt: '碟上有 9 粒糖。吃了 3 粒。還有多少粒？', expression: '9-3', answer: '6', unit: '粒', hint: '用 9 減去 3。', explain: '9 − 3 = 6（粒）。' });
  P1.calc('1N4', { level: 'ncs', focus: ['加法', '應用題'], prompt: '甲盒有 20 枝筆。乙盒有 15 枝筆。共有多少枝？', expression: '20+15', answer: '35', unit: '枝', hint: '把 20 加 15。', explain: '20 + 15 = 35（枝）。' });
  P1.choice('1N1', { level: 'ncs', focus: ['比較大小'], prompt: '哪一個數最大？', options: ['9', '15', '12', '7'], answer: 1, hint: '比較四個數，找出最大的數。', explain: '15 最大。', hintSpec: HINTS.placeValue('15', '十位') });
  P1.choice('1M2', { level: 'ncs', focus: ['貨幣'], prompt: '哪一個硬幣面值最大？', options: ['一元', '二元', '五元', '十元'], answer: 3, hint: '比較 1、2、5、10 元。', explain: '十元硬幣面值最大。', hintSpec: HINTS.moneyBasic() });
  P1.choice('1M3', { level: 'ncs', focus: ['長度和距離'], prompt: '量度鉛筆的長度，用哪個單位？', options: ['厘米', '小時', '元', '星期'], answer: 0, hint: '厘米用來量度長度。', explain: '鉛筆的長度用厘米（cm）量度。', hintSpec: HINTS.chooseUnit('length') });
  P1.choice('1S1', { level: 'ncs', focus: ['立體圖形'], prompt: '足球是哪一種立體形狀？', options: ['球體', '正方體', '圓錐體', '角柱'], answer: 0, hint: '足球圓滾滾，到處都可以滾動。', explain: '足球像球體。', hintSpec: HINTS.solid() });
  P1.choice('1S2', { level: 'ncs', focus: ['平面圖形'], prompt: '哪一個圖形有 3 條邊？', options: ['三角形', '正方形', '圓形', '五邊形'], answer: 0, hint: '「三」角形有 3 條直邊。', explain: '三角形有 3 條邊。', hintSpec: HINTS.triangle() });
  P1.choice('1S3', { level: 'ncs', focus: ['方向'], prompt: '書在筆的左面。筆在書的哪一面？', options: ['左面', '右面', '上面', '下面'], answer: 1, hint: '左的相反是右。', explain: '書在筆左面，即筆在書右面。', hintSpec: HINTS.position() });
  P1.fill('1N3', { level: 'ncs', focus: ['比較大小'], prompt: '看十位和個位填空。', text: '4 個十和 7 個一合起來是[47]。', bank: true, extras: ['74', '40', '11'], hint: '4 放十位，7 放個位。', explain: '4 個十和 7 個一是 47。', hintSpec: HINTS.placeValue('47', '十位') });
  P1.order('1N1', { level: 'ncs', focus: ['比較大小'], prompt: '把這些數由小到大排。', items: ['4', '8', '13', '19'], hint: '最小的數放第一個。', explain: '由小到大：4、8、13、19。' });
  P1.match('1N2', { level: 'ncs', focus: ['加法'], prompt: '把算式和答案配對。', pairs: [['3 + 4', '7'], ['5 + 6', '11'], ['8 + 2', '10']], hint: '先算出每條加法，再配對。', explain: '3+4=7，5+6=11，8+2=10。' });
  P1.sort('1N1', { level: 'ncs', focus: ['比較大小'], prompt: '把數分開「單數」和「雙數」。', groups: [{ name: '單數', items: ['3', '7', '11'] }, { name: '雙數', items: ['4', '8', '12'] }], hint: '個位是 1、3、5、7、9 是單數；0、2、4、6、8 是雙數。', explain: '3、7、11 是單數；4、8、12 是雙數。' });
  P1.tool('1M3', { level: 'ncs', focus: ['長度和距離'], tool: 'ruler', mode: 'read', step: 1, tick: 7, start: 0, unit: 'cm', answer: '7', prompt: '這條棒有多長？', hint: '由 0 開始看棒尾對準哪個數字。', explain: '棒尾指着 7 cm。' });
  P1.tool('1M4', { level: 'ncs', focus: ['時間'], tool: 'clock', mode: 'read', time: 180, prompt: '鐘面是幾時？', hint: '分針指着 12，看時針指着幾。', explain: '時針指 3、分針指 12，是 3:00。' });
  P1.tool('1S2', { level: 'ncs', focus: ['平面圖形'], tool: 'polygon', mode: 'read', sides: 4, answer: '4', prompt: '這個圖形有多少條邊？', hint: '數一數圖形外圍有幾條直邊。', explain: '共有 4 條邊。' });

  // =========================================================================
  // P2: HARD + NCS + MULTI/SORT
  // =========================================================================
  const p2HardCalcs = [
    ['2N5', '禮堂原有 402 張椅子，搬走 168 張後，又運來 85 張。禮堂現在有多少張椅子？', '402-168+85', '319', '張', '加減混合兩步', '402 − 168 + 85', '由左至右先減後加（小心 402 的十位是 0 要連續退位）'],
    ['2N5', '花店有 500 枝玫瑰，上午賣出 174 枝，下午賣出 158 枝。還餘多少枝玫瑰？', '500-174-158', '168', '枝', '連減找餘下', '500 − 174 − 158', '先減上午賣出，再減下午賣出（或先加兩次賣出再用 500 減）'],
    ['2N2', '書庫原有 348 本中文書和 276 本英文書，又新購 189 本圖畫書。書庫現共有多少本書？', '348+276+189', '813', '本', '三位數連加', '348 + 276 + 189', '由左至右分兩次加，對齊個、十、百位小心連續進位'],
    ['2N5', '學校籌款目標是 900 元，二甲班籌得 365 元，二乙班籌得 287 元，還差多少元達標？', '900-365-287', '248', '元', '兩步減法', '900 − 365 − 287', '先算兩班合共籌得多少元，再用 900 元減去'],
    ['2N5', '水果店有 604 個橙，賣出 249 個後，又入貨 175 個。水果店現有多少個橙？', '604-249+175', '530', '個', '加減混合兩步', '604 − 249 + 175', '賣出用減法，入貨用加法，由左至右分兩步算'],
    ['2M3', '小美買一個 36 元的筆袋和一本 18 元的畫簿，付 100 元紙幣一張，應找回多少元？', '100-36-18', '46', '元', '兩件購物找續', '100 − (36 + 18)', '先把兩件貨品價錢相加，再用付出的 100 元減去總價'],
    ['2M3', '哥哥買了價值 47 元的球拍和 29 元的羽毛球，付 100 元紙幣一張，應找回多少元？', '100-47-29', '24', '元', '兩件購物找續', '100 − (47 + 29)', '先求總花費 47 + 29，再用 100 減去總花費'],
  ];
  for (const [u, prompt, expression, answer, unit, banner, note, tip] of p2HardCalcs) {
    P2.calc(u, {
      level: 'hard', prompt, expression, answer, unit, hint: tip + '。', explain: `${expression} = ${answer}（${unit}）。`,
      hintSpec: stepHint(banner, note, '這道兩步應用題第一步應先算甚麼？', tip, '把所有數字直接全部相加', tip, `先算第一步得出中間結果，再進行第二步。`, '分兩步小心進位或退位，算出最終答案。'),
    });
  }
  P2.calc('2N3', { level: 'hard', focus: ['乘法', '應用題'], prompt: '每排有 8 張桌子，禮堂放了 9 排。禮堂共有多少張桌子？', expression: '8×9', answer: '72', unit: '張', hint: '9 排每排 8 張，用乘法口訣「八九七十二」。', explain: '8 × 9 = 72（張）。' });
  P2.calc('2N3', { level: 'hard', focus: ['乘法', '應用題'], prompt: '花壇每行種了 9 朵鬱金香，共有 7 行。花壇一共種了多少朵鬱金香？', expression: '9×7', answer: '63', unit: '朵', hint: '7 行每行 9 朵，用乘法 9 × 7。', explain: '9 × 7 = 63（朵）。', hintSpec: stepHint('乘法求總數', '每行數量 × 行數', '每行數量相同，求總朵數應用哪種運算？', '每行 9 朵乘以 7 行（9 × 7）', '把 9 加 7', '每行都是 9 朵，共 7 個 9，用乘法。', '例如 5 行每行 6 朵：6 × 5 = 30 朵。', '背乘法口訣計算 9 × 7。') });
  P2.calc('2N6', { level: 'hard', focus: ['除法', '應用題'], prompt: '有 56 顆士多啤梨，平均裝進 8 個小盒裏，每個小盒有多少顆士多啤梨？', expression: '56÷8', answer: '7', unit: '顆', hint: '平均分用除法，想乘法口訣：8 乘幾等於 56？', explain: '56 ÷ 8 = 7（顆）。' });
  P2.calc('2N6', { level: 'hard', focus: ['除法', '應用題'], prompt: '把 63 顆糖果平均裝入 9 個禮袋，每個禮袋有多少顆糖果？', expression: '63÷9', answer: '7', unit: '顆', hint: '平均裝入 9 袋用除法 63 ÷ 9。', explain: '63 ÷ 9 = 7（顆）。' });
  P2.choice('2N4', { level: 'hard', focus: ['比較大小'], prompt: '用數字卡 0、4、9、2 組成最小的四位數（0 不能放在千位），這個數是多少？', options: ['2490', '2049', '2094', '4029'], answer: 1, hint: '千位選除 0 以外最小的數字（2），其餘百、十、個位按由小至大排（0、4、9）。', explain: '千位放 2，百位放 0，十位放 4，個位放 9，得 2049。', hintSpec: HINTS.placeValue('2049', '千位') });
  P2.choice('2N6', { level: 'hard', focus: ['除法', '應用題'], prompt: '38 粒糖平均分給 6 位同學，每位同學最多分得多少粒？還餘多少粒？', options: ['每位 5 粒，餘 8 粒', '每位 6 粒，餘 2 粒', '每位 7 粒，餘 4 粒', '每位 6 粒，餘 4 粒'], answer: 1, hint: '餘數一定要小於除數 6！想 6 的乘數表中最接近但不大於 38 的積。', explain: '6 × 6 = 36，38 − 36 = 2，所以每位 6 粒，餘 2 粒。', hintSpec: HINTS.divisors(36) });
  P2.choice('2M2', { level: 'hard', focus: ['時間'], prompt: '電影在下午 2 時 25 分開始，放映了 1 小時 30 分鐘。電影在甚麼時間完結？', options: ['下午 3 時 55 分', '下午 3 時 45 分', '下午 4 時 05 分', '下午 3 時 50 分'], answer: 0, hint: '先加 1 小時到 3 時 25 分，再加 30 分鐘。', explain: '2 時 25 分 ＋ 1 小時 30 分鐘 ＝ 3 時 55 分。', hintSpec: HINTS.timeCalc('elapsed') });
  P2.choice('2M2', { level: 'hard', focus: ['時間'], prompt: '下列哪一組月份全都是大月（每月均有 31 日）？', options: ['四月、七月、八月', '七月、八月、十二月', '六月、八月、十月', '二月、三月、五月'], answer: 1, hint: '記住口訣「一三五七八十臘（十二月），三十一日永不差」。', explain: '七月、八月、十二月都是 31 日的大月。', hintSpec: HINTS.timeCalc('calendar') });
  P2.choice('2S3', { level: 'hard', focus: ['方向'], prompt: '志明原本面向北方，他先向右轉一個直角，再向右轉一個直角。他現在面向哪個方向？', options: ['東', '南', '西', '北'], answer: 1, hint: '北向右轉一個直角是東，再向右轉一個直角就轉到原本相反的方向。', explain: '北 → 東 → 南，所以現在面向南方。', hintSpec: HINTS.compass() });
  P2.choice('2S1', { level: 'hard', focus: ['立體圖形'], prompt: '下列哪一種立體圖形的底面是三角形，而且側面全都是三角形？', options: ['三角柱', '三角錐', '四角錐', '圓錐'], answer: 1, hint: '柱體的側面是長方形，錐體的側面才是三角形，再看底面形狀。', explain: '三角錐底面是三角形，側面也全是三角形。', hintSpec: HINTS.solid() });
  P2.multi('2N4', { level: 'hard', focus: ['比較大小'], prompt: '下列各四位數中，哪些百位數字是 0 且大於 3000？請選出所有正確答案。', options: ['3058', '2099', '5012', '4105', '7003'], answers: [0, 2, 4], hint: '同時檢查兩個條件：千位大於或等於 3（數大於 3000），且左起第二位（百位）是 0。', explain: '3058、5012、7003 百位為 0 且大於 3000。', hintSpec: HINTS.placeValue('3058', '百位') });
  P2.multi('2S2', { level: 'normal', focus: ['角', '平行和垂直'], prompt: '下列哪些物件的角通常是直角？請選出所有正確答案。', options: ['課本封面的角', '長方形黑板的角', '正方形地磚的角', '圓形鐘面', '八達通卡的角'], answers: [0, 1, 2, 4], hint: '想像把三角尺的直角放上去，哪些物件的邊會剛好貼合？', explain: '課本、黑板、正方形地磚、八達通卡的四個角都是直角；圓形沒有角。', hintSpec: HINTS.angleType() });
  P2.multi('2N3', { level: 'easy', focus: ['乘法'], prompt: '下列哪些算式的積是 12？請選出所有正確答案。', options: ['2 × 6', '3 × 5', '3 × 4', '4 × 3', '2 × 5'], answers: [0, 2, 3], hint: '逐條背乘數表算出積，找出等於 12 的算式。', explain: '2×6、3×4、4×3 均等於 12。', hintSpec: exprMultiHint('12', '逐條背誦乘法口訣，核對哪幾條的積剛好是 12。') });
  P2.multi('2N2', { level: 'ncs', focus: ['加法'], prompt: '哪些算式的得數是 50？請選出全部答案。', options: ['20 + 30', '10 + 40', '25 + 20', '45 + 5', '30 + 30'], answers: [0, 1, 3], hint: '逐條相加，找出等於 50 的。', explain: '20+30、10+40、45+5 都是 50。', hintSpec: exprMultiHint('50', '逐條相加，選出合起來等於 50 的算式。') });
  P2.sort('2N3', { level: 'hard', focus: ['乘法'], prompt: '把下列算式按得數「等於 24」和「等於 36」分類。', groups: [{ name: '得數等於 24', items: ['3 × 8', '4 × 6', '6 × 4'] }, { name: '得數等於 36', items: ['4 × 9', '6 × 6', '9 × 4'] }], hint: '逐條背誦乘數表算出積，再放進相應的框內。', explain: '3×8、4×6、6×4 均等於 24；4×9、6×6、9×4 均等於 36。' });
  P2.order('2N4', { level: 'hard', focus: ['比較大小'], prompt: '把下列四位數由小至大排列。', items: ['4029', '4092', '4209', '4290'], hint: '千位都是 4，順次比較百位、十位和個位！', explain: '由小至大：4029、4092、4209、4290。' });
  P2.match('2M3', { level: 'hard', focus: ['貨幣', '單位換算'], prompt: '把左邊的款項和右邊相等的幣值配對。', pairs: [['1 張二十元紙幣', '2 個十元硬幣'], ['1 張五十元紙幣', '5 個十元硬幣'], ['1 張一百元紙幣', '2 張五十元紙幣'], ['1 個五元硬幣', '5 個一元硬幣']], hint: '點算右邊組合的總面值，核對是否等於左邊。', explain: '20=10×2，50=10×5，100=50×2，5=1×5。' });
  P2.tool('2D1', { level: 'hard', focus: ['象形圖'], tool: 'chart', mode: 'read', chartKind: 'icons', step: 1, title: '二乙班同學最愛水果（人）', bars: [{ name: '蘋果', value: 7 }, { name: '芒果', value: 11 }, { name: '西瓜', value: 9 }, { name: '提子', value: 5 }], prompt: '「芒果」和「提子」相差多少人？', answer: '6', unit: '人', hint: '分別數清「芒果」和「提子」各有幾個圖案，再用大數減細數。', explain: '11 − 5 = 6（人）。' });
  // P2 NCS
  P2.calc('2N2', { level: 'ncs', focus: ['加法', '應用題'], prompt: '甲班有 24 人。乙班有 25 人。兩班共有多少人？', expression: '24+25', answer: '49', unit: '人', hint: '用 24 加 25。', explain: '24 + 25 = 49（人）。' });
  P2.calc('2N3', { level: 'ncs', focus: ['乘法', '應用題'], prompt: '每盒有 5 塊餅。有 4 盒。共有多少塊餅？', expression: '5×4', answer: '20', unit: '塊', hint: '4 盒每盒 5 塊，用 5 × 4。', explain: '5 × 4 = 20（塊）。' });
  P2.calc('2N5', { level: 'ncs', focus: ['減法', '應用題'], prompt: '箱內有 48 個蘋果。賣了 15 個。還有多少個？', expression: '48-15', answer: '33', unit: '個', hint: '用 48 減 15。', explain: '48 − 15 = 33（個）。' });
  P2.calc('2N6', { level: 'ncs', focus: ['除法', '應用題'], prompt: '有 18 粒糖。平分給 3 人。每人有多少粒？', expression: '18÷3', answer: '6', unit: '粒', hint: '平均分，用 18 ÷ 3。', explain: '18 ÷ 3 = 6（粒）。' });
  P2.calc('2M3', { level: 'ncs', focus: ['貨幣'], prompt: '一本書售 12 元。付 20 元。應找回多少元？', expression: '20-12', answer: '8', unit: '元', hint: '用 20 減 12。', explain: '20 − 12 = 8（元）。' });
  P2.fill('2N3', { level: 'ncs', focus: ['乘法'], prompt: '填上正確得數。', text: '3 × 6 = [18]。', bank: true, extras: ['9', '15', '21'], hint: '背 3 的乘數表：三六十八。', explain: '3 × 6 = 18。' });
  P2.fill('2N6', { level: 'ncs', focus: ['除法'], prompt: '填上正確得數。', text: '24 ÷ 4 = [6]。', bank: true, extras: ['4', '5', '8'], hint: '想 4 乘幾等於 24。', explain: '24 ÷ 4 = 6。' });
  P2.choice('2N1', { level: 'ncs', focus: ['比較大小'], prompt: '305 的十位是哪一個數字？', options: ['3', '0', '5', '30'], answer: 1, hint: '百位是 3，十位是 0，個位是 5。', explain: '305 的十位數字是 0。', hintSpec: HINTS.placeValue('305', '十位') });
  P2.choice('2M1', { level: 'ncs', focus: ['長度和距離', '單位換算'], prompt: '2 米等於多少厘米？', options: ['20 厘米', '200 厘米', '2000 厘米', '120 厘米'], answer: 1, hint: '1 米 ＝ 100 厘米。', explain: '2 米 = 200 厘米。', hintSpec: HINTS.chooseUnit('length') });
  P2.choice('2M2', { level: 'ncs', focus: ['時間', '單位換算'], prompt: '1 小時有多少分鐘？', options: ['30 分鐘', '60 分鐘', '100 分鐘', '24 分鐘'], answer: 1, hint: '時鐘分針走一圈是 60 分鐘。', explain: '1 小時 = 60 分鐘。', hintSpec: HINTS.timeCalc('clock') });
  P2.choice('2S3', { level: 'ncs', focus: ['方向'], prompt: '東面的相反是哪一面？', options: ['南面', '西面', '北面', '上面'], answer: 1, hint: '東南西北中，東對面是西。', explain: '東的相反方向是西。', hintSpec: HINTS.compass() });
  P2.choice('2S4', { level: 'ncs', focus: ['四邊形'], prompt: '正方形有幾條相等的邊？', options: ['2 條', '3 條', '4 條', '5 條'], answer: 2, hint: '正方形四條邊都一樣長。', explain: '正方形有 4 條相等的邊。', hintSpec: HINTS.quad() });
  P2.order('2N1', { level: 'ncs', focus: ['比較大小'], prompt: '把三位數由小到大排。', items: ['120', '250', '390', '510'], hint: '先比較百位數字。', explain: '由小到大：120、250、390、510。' });
  P2.match('2N3', { level: 'ncs', focus: ['乘法'], prompt: '把乘法和答案配對。', pairs: [['2 × 5', '10'], ['3 × 4', '12'], ['5 × 6', '30']], hint: '先算每條乘式，再找答案。', explain: '2×5=10，3×4=12，5×6=30。' });
  P2.sort('2N1', { level: 'ncs', focus: ['比較大小'], prompt: '把數分開「大於 500」和「小於 500」。', groups: [{ name: '大於 500', items: ['520', '780', '910'] }, { name: '小於 500', items: ['190', '340', '480'] }], hint: '看百位數字是否大於或等於 5。', explain: '520、780、910 大於 500；190、340、480 小於 500。' });
  P2.tool('2M1', { level: 'ncs', focus: ['長度和距離'], tool: 'ruler', mode: 'read', step: 1, tick: 9, start: 2, unit: 'cm', answer: '7', prompt: '這枝筆長多少厘米？', hint: '用結尾 9 減起點 2。', explain: '9 − 2 = 7（cm）。' });
  P2.tool('2M2', { level: 'ncs', focus: ['時間'], tool: 'clock', mode: 'read', time: 255, prompt: '鐘面是幾時幾分？', hint: '時針過了 4，分針指着 3（15 分）。', explain: '4:15。' });
  P2.tool('2D1', { level: 'ncs', focus: ['象形圖'], tool: 'chart', mode: 'read', chartKind: 'icons', step: 1, title: '同學養的寵物（隻）', bars: [{ name: '小狗', value: 5 }, { name: '小貓', value: 3 }, { name: '金魚', value: 4 }], prompt: '「小狗」有多少隻？', answer: '5', unit: '隻', hint: '數一數「小狗」一欄有多少個圖案。', explain: '小狗有 5 隻。' });

  // =========================================================================
  // P3: HARD + NCS + MULTI/SORT
  // =========================================================================
  P3.calc('3N4', { level: 'hard', focus: ['四則混合計算', '應用題'], prompt: '老師買了 6 盒每盒 18 枝的顏色筆，分給同學 75 枝後，還餘多少枝？', expression: '6×18-75', answer: '33', unit: '枝', hint: '先用乘法算出總共有多少枝顏色筆，再減去分給同學的 75 枝。', explain: '6 × 18 = 108，108 − 75 = 33（枝）。' });
  P3.calc('3N4', { level: 'hard', focus: ['四則混合計算', '應用題'], prompt: '一輛玩具車原價 48 元，現在特價每輛便宜 9 元。買 4 輛特價玩具車要付多少元？', expression: '(48-9)×4', answer: '156', unit: '元', hint: '先用括號減出每輛的特價，再乘以 4 輛。', explain: '(48 − 9) × 4 = 39 × 4 = 156（元）。' });
  P3.calc('3N3', { level: 'hard', focus: ['除法', '應用題'], prompt: '三年級 77 位同學坐小巴去旅行，每輛小巴最多載 8 人，最少需要多少輛小巴？', answer: '10', unit: '輛', hint: '77 ÷ 8 有餘數，餘下的同學也要坐車，商要加 1（進一法）。', explain: '77 ÷ 8 = 9 餘 5，餘下 5 人仍需 1 輛，共 9 + 1 = 10（輛）。' });
  P3.calc('3N3', { level: 'hard', focus: ['除法', '應用題'], prompt: '一條絲帶長 65 厘米，每 9 厘米剪成一段用來做蝴蝶結，最多可以剪成多少段？', answer: '7', unit: '段', hint: '65 ÷ 9 有餘數，餘下的絲帶不夠做一段，只取整數商（去尾法）。', explain: '65 ÷ 9 = 7 餘 2，不夠 9 厘米不能成段，最多 7 段。' });
  P3.calc('3N5', { level: 'hard', focus: ['分數', '減法'], prompt: '一塊薄餅平均分成 8 份，哥哥吃了 3/8 塊，妹妹吃了 2/8 塊。還剩幾分之幾塊？', expression: '1-3/8-2/8', answer: '3/8', unit: '塊', hint: '把整個薄餅看成 8/8，減去哥哥和妹妹吃的份數。', explain: '8/8 − 3/8 − 2/8 = 3/8（塊）。' });
  P3.calc('3N2', { level: 'hard', focus: ['乘法', '應用題'], prompt: '音樂廳每排有 138 個座位，樓下共有 7 排，樓下共有多少個座位？', expression: '138×7', answer: '966', unit: '個', hint: '用直式計算 138 × 7，小心個位與十位的進位。', explain: '138 × 7 = 966（個）。' });
  P3.calc('3N3', { level: 'hard', focus: ['除法', '應用題'], prompt: '烘焙店做了 624 塊曲奇，平均分裝成 8 盒，每盒有多少塊曲奇？', expression: '624÷8', answer: '78', unit: '塊', hint: '平均分裝用長除法 624 ÷ 8。', explain: '624 ÷ 8 = 78（塊）。', hintSpec: stepHint('三位數除以一位數', '624 ÷ 8', '把 624 塊曲奇平均分裝成 8 盒，應用哪種運算？', '用除法 624 ÷ 8 求每盒塊數', '用乘法 624 × 8', '百位 6 不夠 8 除，看前兩位 62 除以 8 商 7 餘 6，再合個位 4 成 64 ÷ 8 = 8。', '例如 256 ÷ 4：先 25÷4=6 餘 1，再 16÷4=4，商 64。', '列長除法計算 624 ÷ 8。') });
  P3.calc('3N4', { level: 'hard', focus: ['四則混合計算', '應用題'], prompt: '小美帶了 200 元，買了 4 本每本 36 元的圖書，還餘多少元？', expression: '200-4×36', answer: '56', unit: '元', hint: '先算 4 本書總價（4 × 36），再用 200 減去。', explain: '200 − 144 = 56（元）。' });
  P3.calc('3N4', { level: 'hard', focus: ['四則混合計算', '應用題'], prompt: '每套模型售 65 元，哥哥和妹妹各自買了 2 套，兩人合共付了多少元？', expression: '65×(2+2)', answer: '260', unit: '元', hint: '先算兩人共買了幾套（2 + 2 = 4），再乘每套價錢 65 元。', explain: '65 × (2 + 2) = 260（元）。' });
  P3.calc('3N5', { level: 'hard', focus: ['分數', '減法'], prompt: '一條繩子長 1 米，先剪去 2/9 米，再剪去 4/9 米，還剩幾分之幾米？', expression: '1-2/9-4/9', answer: '3/9', unit: '米', hint: '把 1 改寫成 9/9，分母 9 不變，分子依次相減。', explain: '9/9 − 2/9 − 4/9 = 3/9（米）。' });
  P3.choice('3N1', { level: 'hard', focus: ['比較大小'], prompt: '一個五位數讀作「四萬零八百零六」，寫作阿拉伯數字是哪一個？', options: ['4806', '40860', '40806', '48006'], answer: 2, hint: '寫出萬、千、百、十、個五個位，千位和十位沒有數值，都要寫 0 佔位。', explain: '萬位 4、千位 0、百位 8、十位 0、個位 6 → 40806。', hintSpec: HINTS.placeValue('40806', '千位') });
  P3.choice('3M1', { level: 'hard', focus: ['長度和距離', '單位換算'], prompt: '下列哪一組長度「全部」都相等於 2 米？', options: ['200 厘米、2000 毫米、1 米 100 厘米', '200 厘米、200 毫米、1 米 100 厘米', '20 厘米、2000 毫米、200 厘米', '2000 厘米、200 毫米、2 米'], answer: 0, hint: '1 米 ＝ 100 厘米 ＝ 1000 毫米，所以 2 米 ＝ 200 厘米 ＝ 2000 毫米。', explain: '200 厘米、2000 毫米及 1 米 100 厘米全都相等於 2 米。', hintSpec: HINTS.chooseUnit('length') });
  P3.choice('3M2', { level: 'hard', focus: ['時間', '單位換算'], prompt: '子朗跑 400 米用了 2 分鐘 18 秒，相等於多少秒？', options: ['118 秒', '128 秒', '138 秒', '218 秒'], answer: 2, hint: '1 分鐘 ＝ 60 秒，先算 2 × 60 秒，再加上 18 秒。', explain: '2 × 60 + 18 = 138（秒）。', hintSpec: HINTS.timeCalc('elapsed') });
  P3.choice('3M4', { level: 'hard', focus: ['時間'], prompt: '展覽從上午 10:45 開放至下午 2:15 結束，合共開放了多長時間？', options: ['3 小時 30 分鐘', '3 小時 15 分鐘', '4 小時 30 分鐘', '2 小時 30 分鐘'], answer: 0, hint: '先轉成 24 小時報時制（10:45 至 14:15），再分段計：10:45 到 13:45 是 3 小時，再到 14:15 多 30 分鐘。', explain: '10:45 到 14:15 共 3 小時 30 分鐘。', hintSpec: HINTS.timeCalc('elapsed') });
  P3.choice('3M5', { level: 'hard', focus: ['重量', '單位換算'], prompt: '一個西瓜重 3 公斤 80 克，相等於多少克？', options: ['380 克', '3080 克', '3800 克', '3008 克'], answer: 1, hint: '1 公斤 ＝ 1000 克，3 公斤是 3000 克，再加上 80 克（注意百位是 0）。', explain: '3 × 1000 + 80 = 3080（克）。', hintSpec: HINTS.chooseUnit('weight') });
  P3.choice('3M3', { level: 'hard', focus: ['容量', '單位換算'], prompt: '水壺有 2 公升水，倒出 650 毫升後，水壺裏還剩多少毫升水？', options: ['1350 毫升', '1450 毫升', '2650 毫升', '350 毫升'], answer: 0, hint: '先把 2 公升換成 2000 毫升，再減去 650 毫升。', explain: '2000 − 650 = 1350（毫升）。', hintSpec: HINTS.chooseUnit('capacity') });
  P3.choice('3S1', { level: 'hard', focus: ['四邊形', '平行和垂直'], prompt: '關於梯形和平行四邊形的分別，下列哪一項描述正確？', options: ['梯形有兩組對邊平行，平行四邊形只有一組', '梯形只有一組對邊平行，平行四邊形有兩組對邊平行', '兩者都沒有平行邊', '兩者四個角必定都是直角'], answer: 1, hint: '比較兩者對邊平行的組數：梯形「只有一組」，平行四邊形「有兩組」。', explain: '梯形只有一組對邊平行，平行四邊形有兩組對邊分別互相平行。', hintSpec: HINTS.quad() });
  P3.choice('3S2', { level: 'hard', focus: ['三角形', '平面圖形'], prompt: '一個三角形的三條邊長分別是 6 厘米、6 厘米和 8 厘米，這個三角形屬於哪一種？', options: ['等邊三角形', '等腰三角形', '不等邊三角形', '四邊形'], answer: 1, hint: '數一數有幾條邊長度相等：剛好兩條邊都是 6 厘米。', explain: '有兩條邊長度相等的三角形是等腰三角形。', hintSpec: HINTS.triangle() });
  P3.multi('3N5', { level: 'hard', focus: ['分數', '比較大小'], prompt: '下列各分數中，哪些大於 1/4？請選出所有正確答案。', options: ['1/2', '1/8', '3/4', '1/5', '1/3'], answers: [0, 2, 4], hint: '同分子（分子都是 1）時，分母愈小，每份愈大；3/4 更比 1/4 大。', explain: '1/2、1/3、3/4 均大於 1/4；1/5 與 1/8 均小於 1/4。', hintSpec: HINTS.fracCompare('sameNum') });
  P3.multi('3S1', { level: 'hard', focus: ['四邊形', '平行和垂直'], prompt: '下列哪些四邊形有「兩組」對邊分別互相平行？請選出所有正確答案。', options: ['正方形', '長方形', '梯形', '平行四邊形', '三角形'], answers: [0, 1, 3], hint: '梯形只有一組對邊平行；正方形、長方形和平行四邊形都有兩組對邊平行。', explain: '正方形、長方形、平行四邊形均有兩組對邊互相平行。', hintSpec: HINTS.quad() });
  P3.multi('3N2', { level: 'easy', focus: ['乘法'], prompt: '下列哪些算式的得數是 120？請選出所有正確答案。', options: ['20 × 6', '30 × 4', '40 × 2', '60 × 2', '15 × 6'], answers: [0, 1, 3], hint: '先乘十位數字再補一個 0，看看哪幾條等於 120。', explain: '20×6=120、30×4=120、60×2=120。', hintSpec: exprMultiHint('120', '把每一條整十乘法算出來，找出結果等於 120 的算式。') });
  P3.order('3N5', { level: 'hard', focus: ['分數', '比較大小'], prompt: '把下列同分子分數由小至大排列。', items: ['1/9', '1/7', '1/5', '1/3'], hint: '分子相同時，分母愈大代表分得愈多份，每一份反而愈小！', explain: '由小至大：1/9、1/7、1/5、1/3。' });
  P3.sort('3N4', { level: 'hard', focus: ['四則混合計算'], prompt: '把下列混合算式按「先算乘法」還是「先算括號內的加減」分類。', groups: [{ name: '先算乘法', items: ['35 + 6 × 4', '90 − 8 × 7', '12 + 5 × 9'] }, { name: '先算括號內的加減', items: ['(35 + 6) × 4', '(90 − 8) × 7', '5 × (12 − 4)'] }], hint: '規則是：有括號先算括號內，沒有括號時先乘後加減。', explain: '帶括號的算式先算括號內加減；無括號的算式先算乘法。' });
  P3.tool('3D1', { level: 'hard', focus: ['棒形圖'], tool: 'chart', mode: 'read', chartKind: 'bar', step: 5, title: '三年級各班儲蓄硬幣數（個）', bars: [{ name: '三甲', value: 35 }, { name: '三乙', value: 45 }, { name: '三丙', value: 25 }, { name: '三丁', value: 50 }], prompt: '「三丁」和「三丙」相差多少個？', answer: '25', unit: '個', hint: '每格代表 5 個，讀出三丁和三丙的數量再相減。', explain: '50 − 25 = 25（個）。' });
  // P3 NCS
  P3.calc('3N2', { level: 'ncs', focus: ['乘法', '應用題'], prompt: '每盒有 12 個蛋。有 3 盒。共有多少個蛋？', expression: '12×3', answer: '36', unit: '個', hint: '用 12 × 3。', explain: '12 × 3 = 36（個）。' });
  P3.calc('3N3', { level: 'ncs', focus: ['除法', '應用題'], prompt: '有 48 個橙。平分裝入 4 袋。每袋有多少個？', expression: '48÷4', answer: '12', unit: '個', hint: '用 48 ÷ 4。', explain: '48 ÷ 4 = 12（個）。' });
  P3.calc('3N4', { level: 'ncs', focus: ['四則混合計算'], prompt: '計算：5 × 4 + 10 = ?', expression: '5×4+10', answer: '30', hint: '先乘後加：先算 5 × 4。', explain: '20 + 10 = 30。' });
  P3.calc('3N5', { level: 'ncs', focus: ['分數', '加法'], prompt: '計算：2/7 + 3/7 = ?', expression: '2/7+3/7', answer: '5/7', hint: '分母是 7 不變，分子 2 加 3。', explain: '2/7 + 3/7 = 5/7。' });
  P3.fill('3N2', { level: 'ncs', focus: ['乘法'], prompt: '填上正確得數。', text: '23 × 3 = [69]。', bank: true, extras: ['26', '59', '66'], hint: '十位 20×3=60，個位 3×3=9。', explain: '23 × 3 = 69。' });
  P3.fill('3N5', { level: 'ncs', focus: ['分數'], prompt: '看分數加法填空。', text: '1/5 + 2/5 = [3/5]。', bank: true, extras: ['3/10', '2/5', '4/5'], hint: '分母 5 不變，分子相加。', explain: '1/5 + 2/5 = 3/5。', hintSpec: stepHint('同分母分數加法', '1/5 + 2/5', '同分母分數相加時，分母要變嗎？', '分母保持不變，只把分子相加', '把分母和分子一起相加', '分母代表每份大小，同分母分數相加只需加分子。', '例如 2/7 + 3/7 = (2+3)/7 = 5/7。', '保持分母為 5，計算 1 + 2。') });
  P3.choice('3N1', { level: 'ncs', focus: ['比較大小'], prompt: '哪一個數最大？', options: ['12000', '21000', '19000', '15000'], answer: 1, hint: '先比較萬位數字。', explain: '21000 最大。', hintSpec: HINTS.placeValue('21000', '萬位') });
  P3.choice('3M1', { level: 'ncs', focus: ['長度和距離', '單位換算'], prompt: '1 公里等於多少米？', options: ['10 米', '100 米', '1000 米', '500 米'], answer: 2, hint: '1 km ＝ 1000 m。', explain: '1 公里 = 1000 米。', hintSpec: HINTS.chooseUnit('length') });
  P3.choice('3M3', { level: 'ncs', focus: ['容量', '單位換算'], prompt: '1 公升等於多少毫升？', options: ['10 毫升', '100 毫升', '1000 毫升', '500 毫升'], answer: 2, hint: '1 L ＝ 1000 mL。', explain: '1 公升 = 1000 毫升。', hintSpec: HINTS.chooseUnit('capacity') });
  P3.choice('3M4', { level: 'ncs', focus: ['時間'], prompt: '下午 3:00 用 24 小時制怎樣寫？', options: ['03:00', '13:00', '15:00', '23:00'], answer: 2, hint: '下午時間把小時加 12：3 + 12 = 15。', explain: '下午 3:00 是 15:00。', hintSpec: HINTS.timeCalc('24h') });
  P3.choice('3M5', { level: 'ncs', focus: ['重量', '單位換算'], prompt: '1 公斤等於多少克？', options: ['100 克', '500 克', '1000 克', '10 克'], answer: 2, hint: '1 kg ＝ 1000 g。', explain: '1 公斤 = 1000 克。', hintSpec: HINTS.chooseUnit('weight') });
  P3.choice('3S1', { level: 'ncs', focus: ['四邊形'], prompt: '哪一種圖形只有一組對邊平行？', options: ['梯形', '正方形', '長方形', '圓形'], answer: 0, hint: '梯形只有一組對邊互相平行。', explain: '梯形只有一組對邊平行。', hintSpec: HINTS.quad() });
  P3.choice('3S2', { level: 'ncs', focus: ['三角形'], prompt: '三條邊一樣長的三角形叫甚麼？', options: ['等邊三角形', '直角三角形', '長方形', '梯形'], answer: 0, hint: '三條邊相等 → 「等邊」。', explain: '三條邊長度相等的是等邊三角形。', hintSpec: HINTS.triangle() });
  P3.order('3N5', { level: 'ncs', focus: ['分數', '比較大小'], prompt: '把分數由小到大排。', items: ['1/6', '2/6', '4/6', '5/6'], hint: '分母相同，分子愈小分數愈小。', explain: '1/6、2/6、4/6、5/6。' });
  P3.match('3M3', { level: 'ncs', focus: ['容量', '單位換算'], prompt: '把容量和毫升配對。', pairs: [['1 公升', '1000 毫升'], ['2 公升', '2000 毫升'], ['5 公升', '5000 毫升']], hint: '1 公升 ＝ 1000 毫升。', explain: '乘以 1000 換成毫升。' });
  P3.sort('3S2', { level: 'ncs', focus: ['三角形'], prompt: '把圖形分開「三角形」和「四邊形」。', groups: [{ name: '三角形（3 條邊）', items: ['等邊三角形', '等腰三角形', '直角三角形'] }, { name: '四邊形（4 條邊）', items: ['正方形', '長方形', '梯形'] }], hint: '看每種圖形有 3 條邊還是 4 條邊。', explain: '三角形 3 條邊，四邊形 4 條邊。' });
  P3.tool('3M3', { level: 'ncs', focus: ['容量'], tool: 'jug', mode: 'read', step: 50, tick: 6, start: 0, unit: 'mL', answer: '300', prompt: '量杯內有多少毫升水？', hint: '每格 50 mL，數到水位刻度。', explain: '6 × 50 = 300（mL）。' });
  P3.tool('3M5', { level: 'ncs', focus: ['重量'], tool: 'scale', mode: 'read', step: 50, tick: 8, start: 0, unit: 'g', answer: '400', prompt: '物件重多少克？', hint: '每格 50 g，讀出指針位置。', explain: '8 × 50 = 400（g）。' });
  P3.tool('3D1', { level: 'ncs', focus: ['棒形圖'], tool: 'chart', mode: 'read', chartKind: 'bar', step: 2, title: '同學喜歡的顏色（人）', bars: [{ name: '紅色', value: 6 }, { name: '藍色', value: 10 }, { name: '綠色', value: 4 }], prompt: '喜歡「藍色」有多少人？', answer: '10', unit: '人', hint: '看「藍色」棒頂對齊的數字。', explain: '藍色是 10 人。' });

  // =========================================================================
  // P4: HARD + NCS + MULTI/SORT
  // =========================================================================
  P4.calc('4N5', { level: 'hard', focus: ['四則混合計算', '應用題'], prompt: '工廠生產了 144 粒朱古力，每 12 粒裝成一盒，每盒售 28 元。全部售出共收款多少元？', expression: '144÷12×28', answer: '336', unit: '元', hint: '先用 144 ÷ 12 算出共有多少盒，再乘以每盒價錢 28 元。', explain: '144 ÷ 12 = 12（盒），12 × 28 = 336（元）。', hintSpec: stepHint('兩步乘除混合', '144 ÷ 12 × 28', '第一步要先算甚麼？', '先用 144 ÷ 12 求出總盒數，再乘每盒價錢 28 元', '先用 144 × 28 再除 12', '先分裝成盒數，再乘單價得總收款。', '例如 60 粒每 10 粒一盒，每盒 15 元：60 ÷ 10 × 15 = 90 元。', '由左至右先除後乘算出總收款。') });
  P4.calc('4N5', { level: 'hard', focus: ['四則混合計算', '應用題'], prompt: '4 位同學合資買一套 180 元的棋盤和 2 盒每盒 32 元的棋子，平均每人要付多少元？', expression: '(180+2×32)÷4', answer: '61', unit: '元', hint: '先算棋盤與 2 盒棋子的總價，再加上括號後除以 4 位同學。', explain: '(180 + 64) ÷ 4 = 244 ÷ 4 = 61（元）。' });
  P4.calc('4N8', { level: 'hard', focus: ['小數', '應用題'], prompt: '家欣帶了 50 元，買了一本 24.8 元的故事書和一枝 13.65 元的鋼筆，還餘多少元？', expression: '50-24.8-13.65', answer: '11.55', unit: '元', hint: '先把 50 寫成 50.00，對齊小數點減去兩件貨品的價錢。', explain: '50 − (24.8 + 13.65) = 50 − 38.45 = 11.55（元）。', hintSpec: stepHint('小數購物找續', '50.00 − (24.80 + 13.65)', '小數加減時最重要是對齊甚麼？', '對齊小數點（缺位補 0），先求總價再用 50.00 減去', '把數字最右邊對齊直接相加減', '先把 24.80 + 13.65 = 38.45，再算 50.00 − 38.45。', '例如 20 − 6.5 − 3.25 = 10.25。', '對齊小數點分兩步計算。') });
  P4.calc('4M1', { level: 'hard', focus: ['周界'], prompt: '一個長方形花圃的周界是 54 米，長是 16 米。它的闊是多少米？', expression: '54÷2-16', answer: '11', unit: '米', hint: '逆向思考：周界 ÷ 2 ＝ 長 ＋ 闊，再減去長就是闊。', explain: '長 ＋ 闊 ＝ 54 ÷ 2 ＝ 27（米），闊 ＝ 27 − 16 ＝ 11（米）。', hintSpec: stepHint('已知周界求闊', '闊 ＝ 周界 ÷ 2 − 長', '已知長方形周界和長，怎樣求闊？', '先把周界除以 2 得「長 ＋ 闊」，再減去長', '直接用周界減去長', '長方形有兩條長和兩條闊，周界的一半才等於一條長加一條闊！', '例如周界 30 米、長 9 米：闊 = 30 ÷ 2 − 9 = 6 米。', '用 54 ÷ 2 減去 16 求闊。') });
  P4.calc('4M2', { level: 'hard', focus: ['面積'], prompt: '一個長方形畫框的面積是 108 平方厘米，長是 12 厘米。它的闊是多少厘米？', expression: '108÷12', answer: '9', unit: '厘米', hint: '長 × 闊 ＝ 面積，所以已知面積和長，用「面積 ÷ 長」求闊。', explain: '108 ÷ 12 = 9（厘米）。', hintSpec: reverseAreaHint('長方形', '闊 ＝ 面積 ÷ 長') });
  P4.calc('4M2', { level: 'hard', focus: ['面積', '周界'], prompt: '一個正方形的周界是 36 厘米，這個正方形的面積是多少平方厘米？', expression: '(36÷4)×(36÷4)', answer: '81', unit: '平方厘米', hint: '先用周界除以 4 求出正方形的邊長，再算「邊長 × 邊長」求面積。', explain: '邊長 = 36 ÷ 4 = 9（厘米），面積 = 9 × 9 = 81（平方厘米）。', hintSpec: stepHint('由周界求正方形面積', '邊長 ＝ 周界 ÷ 4 → 面積 ＝ 邊長 × 邊長', '已知正方形周界，第一步要先求甚麼？', '先用周界 ÷ 4 求出邊長，再用「邊長 × 邊長」算面積', '直接用周界乘周界', '正方形 4 條邊等長，先除以 4 得邊長，再自乘求面積。', '例如周界 20 厘米：邊長 = 5 厘米，面積 = 5 × 5 = 25 平方厘米。', '先算 36 ÷ 4 求邊長，再算面積。') });
  P4.calc('4N1', { level: 'hard', focus: ['乘法', '應用題'], prompt: '劇院樓座每行有 48 個座位，共有 26 行，樓座合共有多少個座位？', expression: '48×26', answer: '1248', unit: '個', hint: '用兩位數乘法直式算 48 × 26。', explain: '48 × 26 = 1248（個）。', hintSpec: stepHint('兩位數乘兩位數', '48 × 26 = 48 × 20 + 48 × 6', '計算兩位數乘法 48 × 26 時，怎樣分拆直式？', '分別算 48 × 6 和 48 × 20，再把兩層積相加', '只算 48 × 2 加 48 × 6', '十位的 2 代表 20，第二層積要補 0（對齊十位）。', '例如 32 × 14 = 32×4 (128) + 32×10 (320) = 448。', '列直式算出 48 × 26。') });
  P4.calc('4N2', { level: 'hard', focus: ['除法', '應用題'], prompt: '工廠生產了 864 個零件，每 24 個裝成一箱，共可裝滿多少箱？', expression: '864÷24', answer: '36', unit: '箱', hint: '把 864 每 24 個分一箱，列長除法 864 ÷ 24。', explain: '864 ÷ 24 = 36（箱）。', hintSpec: stepHint('三位數除以兩位數', '864 ÷ 24', '把 864 個零件每 24 個裝一箱，用哪種運算？', '用長除法 864 ÷ 24，先試商 86 ÷ 24', '用乘法 864 × 24', '把除數 24 看作約 20 或 25 試商：24 × 3 = 72，餘 14 再合 4 成 144 ÷ 24 = 6。', '例如 360 ÷ 15：36÷15 商 2 餘 6，60÷15 = 4，得 24。', '列長除法求 864 ÷ 24 的商。') });
  P4.calc('4N5', { level: 'hard', focus: ['四則混合計算', '應用題'], prompt: '學校訂購了 18 箱每箱 24 盒的鮮奶，運動日派發了 295 盒後，還餘多少盒？', expression: '18×24-295', answer: '137', unit: '盒', hint: '先算總盒數 18 × 24，再減去派發的 295 盒。', explain: '432 − 295 = 137（盒）。' });
  P4.calc('4N6', { level: 'hard', focus: ['分數', '加法'], prompt: '製作蛋糕用了 5/12 公斤麵粉，製作曲奇用了 7/12 公斤，做鬆餅又用了 5/12 公斤，共用了多少公斤？（以最簡分數作答）', expression: '5/12+7/12+5/12', answer: '17/12', unit: '公斤', hint: '分母都是 12，把三個分子相加（結果可寫成最簡假分數）。', explain: '(5 + 7 + 5) / 12 = 17/12（公斤）。' });
  P4.calc('4M1', { level: 'hard', focus: ['周界'], prompt: '一個長方形操場長 42 米，闊比長短 14 米，操場的周界是多少米？', expression: '(42+(42-14))×2', answer: '140', unit: '米', hint: '先求闊（42 − 14 = 28 米），再算 (長 ＋ 闊) × 2。', explain: '闊 = 28 米，周界 = (42 + 28) × 2 = 140（米）。' });
  P4.calc('4M2', { level: 'hard', focus: ['面積'], prompt: '一幅長方形牆壁長 14 米、闊 6 米，每平方米需油漆費用 35 元，油漆整幅牆共需多少元？', expression: '14×6×35', answer: '2940', unit: '元', hint: '先算牆壁面積（14 × 6），再乘以每平方米的費用 35 元。', explain: '面積 = 84 平方米，費用 = 84 × 35 = 2940（元）。' });
  P4.choice('4N4', { level: 'hard', focus: ['倍數和因數'], prompt: '18 和 24 的最大公因數（HCF）和最小公倍數（LCM）分別是多少？', options: ['HCF 是 6，LCM 是 72', 'HCF 是 3，LCM 是 72', 'HCF 是 6，LCM 是 48', 'HCF 是 12，LCM 是 72'], answer: 0, hint: '列出 18 與 24 的公因數（1、2、3、6）找最大；列出 24 的倍數（24、48、72）找第一個也是 18 的倍數。', explain: '18 和 24 的 HCF 是 6，LCM 是 72。', hintSpec: HINTS.hcfLcm('hcf', 18, 24) });
  P4.choice('4N4', { level: 'hard', focus: ['倍數和因數'], prompt: '甲巴士每 6 分鐘開出一班，乙巴士每 8 分鐘開出一班。兩車在上午 8:00 同時開出，下一次最快在甚麼時間再同時開出？', options: ['上午 8:14', '上午 8:16', '上午 8:24', '上午 8:48'], answer: 2, hint: '求「下一次最快同時開出」就是求 6 和 8 的最小公倍數（LCM）。', explain: '6 和 8 的最小公倍數是 24，8:00 加 24 分鐘是 8:24。', hintSpec: HINTS.hcfLcm('lcm', 6, 8) });
  P4.choice('4N5', { level: 'hard', focus: ['四則混合計算'], prompt: '運用乘法分配性質計算 25 × 98，下列哪一條算式正確且最方便心算？', options: ['25 × 100 − 2', '25 × 100 − 25 × 2', '25 × 90 + 8', '25 × 100 + 25 × 2'], answer: 1, hint: '把 98 寫成 (100 − 2)，25 要分別乘以 100 和 2！', explain: '25 × (100 − 2) = 25 × 100 − 25 × 2 = 2500 − 50 = 2450。', hintSpec: HINTS.distributive() });
  P4.choice('4N6', { level: 'hard', focus: ['分數'], prompt: '把假分數 29/6 化成帶分數，正確的是哪一個？', options: ['4 5/6', '4 1/6', '5 1/6', '3 5/6'], answer: 0, hint: '用分子除以分母：29 ÷ 6，商是整數部分，餘數作新分子。', explain: '29 ÷ 6 = 4 餘 5，所以 29/6 = 4 5/6。', hintSpec: HINTS.fracCompare('equiv') });
  P4.choice('4M2', { level: 'hard', focus: ['面積'], prompt: '下列哪一個長方形或正方形的面積「不是」36 平方厘米？', options: ['長 9 厘米、闊 4 厘米', '邊長 6 厘米的正方形', '長 8 厘米、闊 4 厘米', '長 12 厘米、闊 3 厘米'], answer: 2, hint: '逐個計算長 × 闊（正方形算邊長 × 邊長），找出不等於 36 的一項。', explain: '8 × 4 = 32 平方厘米，其餘均是 36 平方厘米。', hintSpec: reverseAreaHint('長方形與正方形', '長方形：長 × 闊；正方形：邊長 × 邊長') });
  P4.choice('4S1', { level: 'hard', focus: ['四邊形', '平面圖形'], prompt: '下列關於四邊形包含關係的說法，哪一項是正確的？', options: ['所有菱形都是正方形', '所有長方形都是正方形', '所有正方形都是菱形', '所有梯形都是平行四邊形'], answer: 2, hint: '檢查哪一種圖形一定具備另一種圖形的全部定義條件（例如菱形只需四條邊等長）。', explain: '正方形四條邊都等長，因此符合菱形的全部定義，所有正方形都是菱形。', hintSpec: HINTS.quad() });
  P4.choice('4S2', { level: 'hard', focus: ['平面圖形', '三角形'], prompt: '把一個正方形沿兩條對角線剪開，會得到四個甚麼圖形？', options: ['四個等邊三角形', '四個等腰直角三角形', '四個正方形', '四個梯形'], answer: 1, hint: '正方形的兩條對角線互相垂直且平分，剪出的每個三角形都有直角且兩腰相等。', explain: '沿正方形兩條對角線剪開，得到四個全等的等腰直角三角形。', hintSpec: HINTS.dissect() });
  P4.choice('4S3', { level: 'hard', focus: ['方向'], prompt: '公園在學校的東北方。那麼學校在公園的哪一個方向？', options: ['西北方', '東南方', '西南方', '東北方'], answer: 2, hint: '觀測點互換，方向變為完全相反：東↔西、北↔南。', explain: '東北的相反方向是西南。', hintSpec: HINTS.compass() });
  P4.multi('4N3', { level: 'hard', focus: ['倍數和因數'], prompt: '在 1、2、15、19、27 這五個數中，哪些是質數？請選出所有正確答案。', options: ['1', '2', '15', '19', '27'], answers: [1, 3], hint: '質數剛好只有 1 和自己兩個因數；小心 1 不是質數，2 是唯一的雙數質數。', explain: '2 和 19 是質數；1 只有一個因數不是質數，15=3×5，27=3×9。', hintSpec: HINTS.primeCheck() });
  P4.multi('4N6', { level: 'hard', focus: ['分數'], prompt: '下列哪些分數與 3/4 等值？請選出所有正確答案。', options: ['6/8', '9/16', '12/16', '15/20', '4/5'], answers: [0, 2, 3], hint: '把每個分數約至最簡，或者看 3/4 的分子分母是否同乘一個相同整數。', explain: '6/8、12/16、15/20 約簡後都是 3/4。', hintSpec: HINTS.fracCompare('equiv') });
  P4.multi('4N7', { level: 'hard', focus: ['小數', '比較大小'], prompt: '下列各小數中，哪些介乎 0.6 與 0.7 之間？請選出所有正確答案。', options: ['0.605', '0.71', '0.68', '0.59', '0.699'], answers: [0, 2, 4], hint: '十分位必須是 6，且後面至少有一位不為 0（比 0.6 大而小於 0.7）。', explain: '0.605、0.68、0.699 都大於 0.6 且小於 0.7。', hintSpec: HINTS.decimalCompare() });
  P4.multi('4N1', { level: 'easy', focus: ['乘法'], prompt: '下列哪些算式的得數等於 600？請選出所有正確答案。', options: ['20 × 30', '15 × 40', '12 × 40', '60 × 10', '25 × 20'], answers: [0, 1, 3], hint: '把各算式相乘核對，留意末尾 0 的個數。', explain: '20×30=600、15×40=600、60×10=600。', hintSpec: exprMultiHint('600', '逐條計算兩位數乘法，選出得數等於 600 的選項。') });
  P4.order('4N7', { level: 'hard', focus: ['小數', '比較大小'], prompt: '把下列各小數由大至小排列。', items: ['3.45', '3.405', '3.4', '3.045'], hint: '補零對齊至千分位：3.450、3.405、3.400、3.045，再由大至小排！', explain: '由大至小：3.45、3.405、3.4、3.045。' });
  P4.sort('4N3', { level: 'hard', focus: ['倍數和因數'], prompt: '把下列各數按「質數」和「合成數」分類。', groups: [{ name: '質數', items: ['11', '17', '23'] }, { name: '合成數', items: ['12', '21', '25'] }], hint: '試找除了 1 和自己以外有沒有其他因數（例如 21 = 3 × 7，25 = 5 × 5）。', explain: '11、17、23 只有兩個因數是質數；12、21、25 有三個或以上因數是合成數。' });
  P4.tool('4D1', { level: 'hard', focus: ['棒形圖'], tool: 'chart', mode: 'read', chartKind: 'bar', step: 10, title: '圖書館一週各日借出圖書（本）', bars: [{ name: '星期一', value: 120 }, { name: '星期二', value: 90 }, { name: '星期三', value: 150 }, { name: '星期四', value: 80 }], prompt: '「星期三」和「星期四」相差多少本？', answer: '70', unit: '本', hint: '每格代表 10 本，讀出星期三和星期四的刻度後相減。', explain: '150 − 80 = 70（本）。' });
  // P4 NCS
  P4.calc('4N1', { level: 'ncs', focus: ['乘法', '應用題'], prompt: '每箱有 20 本書。有 12 箱。共有多少本書？', expression: '20×12', answer: '240', unit: '本', hint: '用 20 × 12。', explain: '20 × 12 = 240（本）。' });
  P4.calc('4N2', { level: 'ncs', focus: ['除法', '應用題'], prompt: '有 120 粒糖。每 20 粒裝一袋。可裝多少袋？', expression: '120÷20', answer: '6', unit: '袋', hint: '用 120 ÷ 20。', explain: '120 ÷ 20 = 6（袋）。', hintSpec: stepHint('整十除法', '120 ÷ 20', '把 120 粒糖每 20 粒裝成一袋，用哪條算式？', '120 ÷ 20（同時刪去末尾一個 0 即 12 ÷ 2）', '120 − 20', '被除數與除數末尾都有 0，可同除以 10 簡算。', '例如 80 ÷ 20 = 8 ÷ 2 = 4。', '計算 120 ÷ 20。') });
  P4.calc('4N5', { level: 'ncs', focus: ['四則混合計算'], prompt: '計算：(12 + 8) × 3 = ?', expression: '(12+8)×3', answer: '60', hint: '先算括號內 12 + 8 = 20，再乘 3。', explain: '20 × 3 = 60。' });
  P4.calc('4N8', { level: 'ncs', focus: ['小數', '加法'], prompt: '筆售 4.5 元。尺售 3.2 元。合共多少元？', expression: '4.5+3.2', answer: '7.7', unit: '元', hint: '對齊小數點，4.5 加 3.2。', explain: '4.5 + 3.2 = 7.7（元）。' });
  P4.calc('4M1', { level: 'ncs', focus: ['周界'], prompt: '正方形邊長 8 厘米。周界是多少厘米？', expression: '8×4', answer: '32', unit: '厘米', hint: '正方形有 4 條相等的邊：8 × 4。', explain: '8 × 4 = 32（厘米）。' });
  P4.calc('4M2', { level: 'ncs', focus: ['面積'], prompt: '長方形長 7 米，闊 4 米。面積是多少平方米？', expression: '7×4', answer: '28', unit: '平方米', hint: '面積 ＝ 長 × 闊。', explain: '7 × 4 = 28（平方米）。' });
  P4.fill('4N6', { level: 'ncs', focus: ['分數'], prompt: '約至最簡分數。', text: '4/8 寫成最簡分數是[1/2]。', bank: true, extras: ['2/4', '1/4', '3/4'], hint: '分子和分母同時除以 4。', explain: '4/8 = 1/2。', hintSpec: HINTS.fracCompare('equiv') });
  P4.fill('4N7', { level: 'ncs', focus: ['小數'], prompt: '看分數寫小數。', text: '3/10 寫成小數是[0.3]。', bank: true, extras: ['0.03', '3.0', '0.33'], hint: '十分之三即十分位是 3。', explain: '3/10 = 0.3。', hintSpec: HINTS.decimalCompare() });
  P4.choice('4N3', { level: 'ncs', focus: ['倍數和因數'], prompt: '哪一個數是 12 的因數？', options: ['4', '5', '7', '9'], answer: 0, hint: '看 12 可以被哪一個數整除。', explain: '12 ÷ 4 = 3，所以 4 是 12 的因數。', hintSpec: HINTS.divisors(12) });
  P4.choice('4N4', { level: 'ncs', focus: ['倍數和因數'], prompt: '哪一個數是 6 和 9 的公因數？', options: ['2', '3', '4', '6'], answer: 1, hint: '找可以同時整除 6 和 9 的數。', explain: '6 ÷ 3 = 2，9 ÷ 3 = 3，所以 3 是公因數。', hintSpec: HINTS.hcfLcm('hcf', 6, 9) });
  P4.choice('4S1', { level: 'ncs', focus: ['四邊形'], prompt: '哪種圖形四條邊等長，而且有四個直角？', options: ['正方形', '梯形', '平行四邊形', '三角形'], answer: 0, hint: '四邊等長＋四個直角是正方形。', explain: '正方形四邊等長且四個角都是直角。', hintSpec: HINTS.quad() });
  P4.choice('4S3', { level: 'ncs', focus: ['方向'], prompt: '北面和東面中間是哪一個方向？', options: ['東北', '西北', '東南', '西南'], answer: 0, hint: '北和東之間叫「東北」。', explain: '北與東中間是東北方。', hintSpec: HINTS.compass() });
  P4.order('4N7', { level: 'ncs', focus: ['小數', '比較大小'], prompt: '把小數由小到大排。', items: ['0.2', '0.5', '0.8', '1.1'], hint: '比較個位和十分位。', explain: '0.2、0.5、0.8、1.1。' });
  P4.match('4N7', { level: 'ncs', focus: ['分數', '小數'], prompt: '把分數和小數配對。', pairs: [['1/2', '0.5'], ['1/4', '0.25'], ['1/10', '0.1']], hint: '想一想常見分數對應的小數。', explain: '1/2=0.5，1/4=0.25，1/10=0.1。' });
  P4.sort('4N3', { level: 'ncs', focus: ['倍數和因數'], prompt: '把數分開「5 的倍數」和「不是 5 的倍數」。', groups: [{ name: '5 的倍數', items: ['15', '20', '35'] }, { name: '不是 5 的倍數', items: ['12', '24', '31'] }], hint: '5 的倍數個位一定是 0 或 5。', explain: '15、20、35 個位是 5 或 0。' });
  P4.tool('4N6', { level: 'ncs', focus: ['分數'], tool: 'fraction', shape: 'bar', parts: 4, answer: '3/4', prompt: '請把長條的 3/4 塗上顏色。', hint: '共分 4 份，塗 3 份。', explain: '塗上 3 格即 3/4。' });
  P4.tool('4N7', { level: 'ncs', focus: ['小數'], tool: 'line', from: '0', to: '1', parts: 10, answer: '0.8', prompt: '請在數線上標出 0.8。', hint: '0 到 1 分 10 格，由 0 數 8 格。', explain: '第 8 格是 0.8。' });
  P4.tool('4D1', { level: 'ncs', focus: ['棒形圖'], tool: 'chart', mode: 'read', chartKind: 'bar', step: 10, title: '四年級學生人數（人）', bars: [{ name: '四甲', value: 30 }, { name: '四乙', value: 20 }, { name: '四丙', value: 40 }], prompt: '「四丙」有多少人？', answer: '40', unit: '人', hint: '看「四丙」一棒的頂端對準哪一個數字。', explain: '四丙有 40 人。' });

  // =========================================================================
  // P5: HARD + NCS + MULTI/SORT
  // =========================================================================
  P5.calc('5N2', { level: 'hard', focus: ['分數', '應用題'], prompt: '一瓶果汁原有 1 公升，哥哥喝了 1/3 公升，妹妹喝了 1/4 公升。還剩幾分之幾公升？', expression: '1-1/3-1/4', answer: '5/12', unit: '公升', hint: '先通分至公分母 12（1 = 12/12、1/3 = 4/12、1/4 = 3/12），再相減。', explain: '12/12 − 4/12 − 3/12 = 5/12（公升）。' });
  P5.calc('5N2', { level: 'hard', focus: ['分數', '應用題'], prompt: '一條絲帶長 2 米，包禮物用去 5/6 米，紮花用去 3/4 米，還剩多少米？（以最簡分數作答）', expression: '2-5/6-3/4', answer: '5/12', unit: '米', hint: '通分至分母 12：24/12 − 10/12 − 9/12。', explain: '24/12 − 10/12 − 9/12 = 5/12（米）。' });
  P5.calc('5N3', { level: 'hard', focus: ['分數', '乘法', '應用題'], prompt: '果園有 60 棵果樹，其中 2/5 是蘋果樹，其餘的 1/3 是橙樹。橙樹有多少棵？', expression: '60×(1-2/5)×1/3', answer: '12', unit: '棵', hint: '先求「其餘」有多少棵（60 減蘋果樹，或 60 × 3/5），再求它的 1/3。', explain: '其餘果樹 = 60 × 3/5 = 36（棵），橙樹 = 36 × 1/3 = 12（棵）。' });
  P5.calc('5N4', { level: 'hard', focus: ['小數', '乘法', '應用題'], prompt: '每公斤提子售 38.4 元，媽媽買了 1.5 公斤，付 100 元紙幣一張，應找回多少元？', expression: '100-38.4×1.5', answer: '42.4', unit: '元', hint: '先用小數乘法算出 1.5 公斤提子的價錢，再用 100 元減去。', explain: '38.4 × 1.5 = 57.6（元），100 − 57.6 = 42.4（元）。' });
  P5.calc('5N5', { level: 'hard', focus: ['分數', '除法', '應用題'], prompt: '把 3/4 公升的果汁平均倒進每杯 1/8 公升的小杯中，一共可以倒滿多少杯？', expression: '(3/4)÷(1/8)', answer: '6', unit: '杯', hint: '除以分數等於乘以它的倒數：3/4 × 8。', explain: '3/4 ÷ 1/8 = 3/4 × 8 = 6（杯）。' });
  P5.calc('5N5', { level: 'hard', focus: ['四則混合計算', '應用題'], prompt: '一條長 4.5 米的木條截去 1.2 米後，餘下的平均鋸成 3 段，每段長多少米？', expression: '(4.5-1.2)÷3', answer: '1.1', unit: '米', hint: '先減去截去的 1.2 米，再除以 3 段。', explain: '(4.5 − 1.2) ÷ 3 = 3.3 ÷ 3 = 1.1（米）。' });
  P5.calc('5A2', { level: 'hard', focus: ['簡易方程'], prompt: '解方程：3y − 7 = 26，求 y 的值。', expression: '(26+7)÷3', answer: '11', hint: '天平兩邊先同時加 7 消去 −7，再同時除以 3。', explain: '3y = 26 + 7 = 33，y = 33 ÷ 3 = 11。' });
  P5.calc('5A2', { level: 'hard', focus: ['簡易方程'], prompt: '解方程：5m + 14 = 69，求 m 的值。', expression: '(69-14)÷5', answer: '11', hint: '先兩邊同時減 14，再兩邊同時除以 5。', explain: '5m = 55，m = 11。' });
  P5.calc('5A2', { level: 'hard', focus: ['簡易方程', '用符號代表數'], prompt: '一盒鉛筆有 x 枝，買了 4 盒再多買 5 枝散裝筆，合共有 37 枝。每盒有多少枝鉛筆？（列方程 4x + 5 = 37 求 x）', expression: '(37-5)÷4', answer: '8', unit: '枝', hint: '根據 4x + 5 = 37，先把兩邊同時減 5，再同時除以 4。', explain: '4x = 32，x = 8（枝）。' });
  P5.calc('5M1', { level: 'hard', focus: ['面積'], prompt: '一個梯形的上底是 7 厘米，下底是 13 厘米，高是 9 厘米。它的面積是多少平方厘米？', expression: '(7+13)×9÷2', answer: '90', unit: '平方厘米', hint: '梯形面積 ＝ (上底 ＋ 下底) × 高 ÷ 2，記得最後除以 2。', explain: '(7 + 13) × 9 ÷ 2 = 20 × 9 ÷ 2 = 90（平方厘米）。', hintSpec: HINTS.areaTrapezium() });
  P5.calc('5M1', { level: 'hard', focus: ['面積'], prompt: '一個三角形的面積是 42 平方厘米，底是 12 厘米。它的高是多少厘米？', expression: '42×2÷12', answer: '7', unit: '厘米', hint: '因為「底 × 高 ÷ 2 ＝ 面積」，反求高要先「面積 × 2」，再除以底！', explain: '高 = 42 × 2 ÷ 12 = 84 ÷ 12 = 7（厘米）。', hintSpec: reverseAreaHint('三角形', '高 ＝ 面積 × 2 ÷ 底') });
  P5.calc('5M1', { level: 'hard', focus: ['面積'], prompt: '一個平行四邊形花園的面積是 156 平方米，高是 12 米。它的底長多少米？', expression: '156÷12', answer: '13', unit: '米', hint: '平行四邊形面積 ＝ 底 × 高，反求底用「面積 ÷ 高」。', explain: '156 ÷ 12 = 13（米）。', hintSpec: reverseAreaHint('平行四邊形', '底 ＝ 面積 ÷ 高') });
  P5.calc('5M2', { level: 'hard', focus: ['體積'], prompt: '一個長方體盒子的體積是 360 立方厘米，長是 10 厘米，闊是 6 厘米。它的高是多少厘米？', expression: '360÷(10×6)', answer: '6', unit: '厘米', hint: '先算底面積（長 × 闊），再用體積除以底面積求高。', explain: '底面積 = 10 × 6 = 60，高 = 360 ÷ 60 = 6（厘米）。', hintSpec: HINTS.volume('cuboid') });
  P5.calc('5M2', { level: 'hard', focus: ['體積'], prompt: '一個正方體木塊邊長是 6 厘米，把 4 塊相同的木塊拼在一起，總體積是多少立方厘米？', expression: '6×6×6×4', answer: '864', unit: '立方厘米', hint: '先算 1 塊正方體體積（6 × 6 × 6），再乘以 4 塊。', explain: '216 × 4 = 864（立方厘米）。', hintSpec: HINTS.volume('cuboid') });
  P5.choice('5N1', { level: 'hard', focus: ['比較大小'], prompt: '一個整數四捨五入取近似值至萬位是 60000，這個數最大可能是多少？', options: ['64999', '65000', '60499', '59999'], answer: 0, hint: '要進位變成 60000 的數比 60000 小；要捨去變成 60000 的數，千位最大只能是 4！', explain: '千位為 4、其餘各位最大為 9，即 64999（65000 會進位成 70000）。', hintSpec: HINTS.rounding('60000', '萬位') });
  P5.choice('5A1', { level: 'hard', focus: ['用符號代表數', '數的規律'], prompt: '妹妹今年 a 歲，哥哥比她大 4 歲。3 年後，兩人年齡之和是多少歲？', options: ['2a + 4', '2a + 7', '2a + 10', 'a + 7'], answer: 2, hint: '3 年後兩個人都會各自長大 3 歲，合共多 6 歲！今年之和是 a + (a + 4)。', explain: '今年共 2a + 4 歲，3 年後每人加 3 歲，共 2a + 4 + 6 = 2a + 10 歲。', hintSpec: HINTS.algebraExpr() });
  P5.choice('5A2', { level: 'hard', focus: ['簡易方程'], prompt: '下列哪一條方程的解「不是」x = 6？', options: ['2x + 3 = 15', 'x ÷ 2 + 5 = 8', '5x − 10 = 20', '3x − 4 = 12'], answer: 3, hint: '把 x = 6 逐一代入左邊計算，看看哪一條左右不相等。', explain: '3 × 6 − 4 = 14 ≠ 12，其餘三條代入 x = 6 都成立。', hintSpec: HINTS.algebraExpr() });
  P5.choice('5M1', { level: 'hard', focus: ['面積'], prompt: '下列哪一個圖形的面積「不是」24 平方厘米？', options: ['底 6 厘米、高 4 厘米的平行四邊形', '底 8 厘米、高 6 厘米的三角形', '上底 5 厘米、下底 7 厘米、高 4 厘米的梯形', '底 6 厘米、高 4 厘米的三角形'], answer: 3, hint: '三角形面積要除以 2：6 × 4 ÷ 2 ＝ 12！', explain: '底 6 厘米、高 4 厘米的三角形面積只有 12 平方厘米，其餘均為 24 平方厘米。', hintSpec: HINTS.areaTrapezium() });
  P5.choice('5S1', { level: 'hard', focus: ['圓'], prompt: '把一個半徑為 6 厘米的圓形紙片緊貼放入一個最小的正方形盒內，正方形盒的邊長至少是多少厘米？', options: ['6 厘米', '12 厘米', '18 厘米', '24 厘米'], answer: 1, hint: '正方形的邊長至少要等於圓的「直徑」（半徑的 2 倍）。', explain: '直徑 = 6 × 2 = 12（厘米），故正方形邊長至少 12 厘米。', hintSpec: HINTS.circle('radius') });
  P5.choice('5S2', { level: 'hard', focus: ['立體圖形'], prompt: '一個六角柱共有多少個頂點和多少條稜？', options: ['12 個頂點、18 條稜', '7 個頂點、12 條稜', '12 個頂點、12 條稜', '6 個頂點、18 條稜'], answer: 0, hint: 'n 角柱有 2n 個頂點（上下兩個底面各 n 個）和 3n 條稜（上底、下底、側稜各 n 條）。', explain: '六角柱：頂點 = 6 × 2 = 12，稜 = 6 × 3 = 18。', hintSpec: HINTS.solid() });
  P5.multi('5N2', { level: 'hard', focus: ['分數', '比較大小'], prompt: '下列哪些分數大於 2/3？請選出所有正確答案。', options: ['3/4', '5/9', '7/10', '5/6', '4/7'], answers: [0, 2, 3], hint: '逐個與 2/3 通分比較（例如 2/3 = 8/12，而 3/4 = 9/12）。', explain: '3/4 (0.75)、7/10 (0.7)、5/6 (≈0.83) 均大於 2/3 (≈0.67)。', hintSpec: HINTS.fracCompare('diffDen') });
  P5.multi('5N4', { level: 'easy', focus: ['小數', '乘法'], prompt: '下列哪些算式的得數等於 3.6？請選出所有正確答案。', options: ['0.36 × 10', '36 × 0.1', '3.6 × 10', '0.036 × 100', '360 × 0.1'], answers: [0, 1, 3], hint: '乘 10 小數點右移 1 位，乘 100 右移 2 位，乘 0.1 左移 1 位。', explain: '0.36×10=3.6、36×0.1=3.6、0.036×100=3.6。', hintSpec: exprMultiHint('3.6', '按小數點移位規律逐條檢查，選出等於 3.6 的算式。') });
  P5.order('5N2', { level: 'hard', focus: ['分數', '比較大小'], prompt: '把下列異分母分數由小至大排列。', items: ['5/12', '1/2', '7/12', '2/3'], hint: '全部通分至分母 12：5/12、6/12、7/12、8/12，再比較分子！', explain: '由小至大：5/12、1/2、7/12、2/3。' });
  P5.sort('5S2', { level: 'hard', focus: ['立體圖形'], prompt: '把下列立體圖形按「頂點數是雙數」和「頂點數是單數」分類。', groups: [{ name: '頂點數是雙數', items: ['三角柱（6個）', '四角柱（8個）', '三角錐（4個）'] }, { name: '頂點數是單數', items: ['四角錐（5個）', '六角錐（7個）'] }], hint: '角柱頂點數為 2n（必為雙數），角錐頂點數為 n + 1。', explain: '6、8、4 是雙數；5、7 是單數。' });
  P5.tool('5D1', { level: 'hard', focus: ['複合棒形圖'], tool: 'chart', mode: 'read', chartKind: 'grouped', step: 1000, unit: '人', title: '兩所科學館週末入場人次（人）', bars: [{ name: '週六·甲館', value: 14000 }, { name: '週六·乙館', value: 9000 }, { name: '週日·甲館', value: 17000 }, { name: '週日·乙館', value: 12000 }], prompt: '「週日·甲館」和「週六·乙館」相差多少人？', answer: '8000', hint: '每格代表 1000 人，讀出「週日·甲館」和「週六·乙館」的數值再相減。', explain: '17000 − 9000 = 8000（人）。' });
  // P5 NCS (ALL 5 strands!)
  P5.calc('5N2', { level: 'ncs', focus: ['分數'], prompt: '計算：1/2 + 1/4 = ?', expression: '1/2+1/4', answer: '3/4', hint: '把 1/2 變成 2/4，再加 1/4。', explain: '2/4 + 1/4 = 3/4。' });
  P5.calc('5N3', { level: 'ncs', focus: ['分數', '乘法'], prompt: '有 12 個蘋果。吃了 1/3。吃了多少個？', expression: '12×1/3', answer: '4', unit: '個', hint: '用 12 × 1/3（即 12 ÷ 3）。', explain: '12 × 1/3 = 4（個）。' });
  P5.calc('5N4', { level: 'ncs', focus: ['小數', '乘法'], prompt: '一瓶水售 3.5 元。買 2 瓶要付多少元？', expression: '3.5×2', answer: '7', unit: '元', hint: '用 3.5 × 2。', explain: '3.5 × 2 = 7（元）。', hintSpec: stepHint('小數乘法', '3.5 × 2', '每瓶 3.5 元，買 2 瓶怎樣算總價？', '用單價 3.5 乘數量 2', '用 3.5 加 2', '先算 35 × 2 = 70，再點回 1 位小數得 7.0 = 7。', '例如 2.5 × 2 = 5。', '計算 3.5 × 2。') });
  P5.calc('5N5', { level: 'ncs', focus: ['分數', '除法'], prompt: '計算：2 ÷ 1/3 = ?', expression: '2÷(1/3)', answer: '6', hint: '除以 1/3 等於乘以 3。', explain: '2 × 3 = 6。' });
  P5.calc('5A2', { level: 'ncs', focus: ['簡易方程'], prompt: '解方程：x + 5 = 12，求 x。', expression: '12-5', answer: '7', hint: '兩邊同時減 5。', explain: 'x = 12 − 5 = 7。' });
  P5.calc('5A2', { level: 'ncs', focus: ['簡易方程'], prompt: '解方程：y − 4 = 9，求 y。', expression: '9+4', answer: '13', hint: '兩邊同時加 4。', explain: 'y = 9 + 4 = 13。' });
  P5.calc('5M1', { level: 'ncs', focus: ['面積'], prompt: '平行四邊形底長 8 米，高 5 米。面積是多少平方米？', expression: '8×5', answer: '40', unit: '平方米', hint: '平行四邊形面積 ＝ 底 × 高。', explain: '8 × 5 = 40（平方米）。' });
  P5.calc('5M2', { level: 'ncs', focus: ['體積'], prompt: '長方體長 4 厘米、闊 3 厘米、高 2 厘米。體積是多少立方厘米？', expression: '4×3×2', answer: '24', unit: '立方厘米', hint: '體積 ＝ 長 × 闊 × 高。', explain: '4 × 3 × 2 = 24（立方厘米）。', hintSpec: HINTS.volume('cuboid') });
  P5.fill('5N4', { level: 'ncs', focus: ['小數', '乘法'], prompt: '填上正確得數。', text: '0.4 × 5 = [2]。', bank: true, extras: ['0.2', '20', '0.9'], hint: '4 × 5 = 20，點上 1 位小數。', explain: '0.4 × 5 = 2。' });
  P5.fill('5A2', { level: 'ncs', focus: ['簡易方程'], prompt: '解方程並填空。', text: '如果 2a = 14，那麼 a = [7]。', bank: true, extras: ['12', '16', '28'], hint: '把 14 除以 2。', explain: 'a = 14 ÷ 2 = 7。' });
  P5.fill('5M1', { level: 'ncs', focus: ['面積'], prompt: '算三角形面積。', text: '底 6 厘米、高 4 厘米的三角形，面積是[12]平方厘米。', bank: true, extras: ['10', '24', '20'], hint: '底 × 高 ÷ 2。', explain: '6 × 4 ÷ 2 = 12（平方厘米）。' });
  P5.choice('5N1', { level: 'ncs', focus: ['比較大小'], prompt: '把 4820 四捨五入至千位，結果是多少？', options: ['4000', '5000', '4800', '4900'], answer: 1, hint: '百位是 8，大於或等於 5，要進位。', explain: '4820 取至千位是 5000。', hintSpec: HINTS.rounding('4820', '千位') });
  P5.choice('5A1', { level: 'ncs', focus: ['用符號代表數'], prompt: '一盒有 y 枝筆。3 盒共有多少枝筆？', options: ['y + 3', '3y', 'y − 3', '3 ÷ y'], answer: 1, hint: '3 個 y 相加寫成 3y。', explain: '3 × y = 3y。', hintSpec: HINTS.algebraExpr() });
  P5.choice('5S1', { level: 'ncs', focus: ['圓'], prompt: '圓的半徑是 5 厘米。直徑是多少厘米？', options: ['5 厘米', '10 厘米', '15 厘米', '25 厘米'], answer: 1, hint: '直徑是半徑的 2 倍。', explain: '5 × 2 = 10（厘米）。', hintSpec: HINTS.circle('radius') });
  P5.choice('5S2', { level: 'ncs', focus: ['立體圖形'], prompt: '正方體有多少個面？', options: ['4 個', '6 個', '8 個', '12 個'], answer: 1, hint: '想像骰子有 1 至 6 點，共 6 個面。', explain: '正方體有 6 個面。', hintSpec: HINTS.solid() });
  P5.order('5N2', { level: 'ncs', focus: ['分數', '比較大小'], prompt: '把分數由小到大排。', items: ['1/4', '1/2', '3/4', '1'], hint: '想一想圓餅的四分之一、一半、四分之三和整個。', explain: '1/4、1/2、3/4、1。' });
  P5.match('5A2', { level: 'ncs', focus: ['簡易方程'], prompt: '把方程和答案配對。', pairs: [['x + 3 = 8', 'x = 5'], ['x − 2 = 6', 'x = 8'], ['3x = 12', 'x = 4']], hint: '解出每條方程的 x 再配對。', explain: 'x=5、x=8、x=4。' });
  P5.sort('5S2', { level: 'ncs', focus: ['立體圖形'], prompt: '把立體分開「柱體」和「錐體」。', groups: [{ name: '柱體', items: ['三角柱', '四角柱', '圓柱'] }, { name: '錐體', items: ['三角錐', '四角錐', '圓錐'] }], hint: '看名稱是「柱」還是「錐」。', explain: '柱體上下底面相同，錐體頂端尖。' });
  P5.tool('5N2', { level: 'ncs', focus: ['分數'], tool: 'line', from: '0', to: '2', parts: 4, answer: '3/2', prompt: '請在數線上標出 3/2。', hint: '0 到 2 分 4 格，每格是 1/2，數 3 格。', explain: '第 3 格是 3/2。' });
  P5.tool('5D1', { level: 'ncs', focus: ['複合棒形圖'], tool: 'chart', mode: 'read', chartKind: 'grouped', step: 1000, unit: '本', title: '兩間圖書館藏書（本）', bars: [{ name: '中文·甲館', value: 8000 }, { name: '中文·乙館', value: 6000 }, { name: '英文·甲館', value: 5000 }, { name: '英文·乙館', value: 4000 }], prompt: '「中文·甲館」有多少本？', answer: '8000', hint: '看「中文·甲館」一棒的數字。', explain: '中文·甲館有 8000 本。' });

  // =========================================================================
  // P6: HARD + NCS + MULTI/SORT
  // =========================================================================
  P6.calc('6N1', { level: 'hard', focus: ['小數', '四則混合計算', '應用題'], prompt: '一瓶 2.75 公升的橙汁，先倒出 0.35 公升，再把餘下的平均倒進 8 個杯裏，每杯有多少公升？', expression: '(2.75-0.35)÷8', answer: '0.3', unit: '公升', hint: '先用 2.75 減去 0.35 求出餘下的橙汁量，再除以 8。', explain: '(2.75 − 0.35) ÷ 8 = 2.4 ÷ 8 = 0.3（公升）。' });
  P6.calc('6N1', { level: 'hard', focus: ['小數', '四則混合計算', '應用題'], prompt: '一箱蘋果重 14.4 公斤，扣除空箱重 1.8 公斤後，內有 36 個重量相若的蘋果，平均每個重多少公斤？', expression: '(14.4-1.8)÷36', answer: '0.35', unit: '公斤', hint: '先減去空箱重 1.8 公斤得出蘋果淨重，再除以 36 個。', explain: '(14.4 − 1.8) ÷ 36 = 12.6 ÷ 36 = 0.35（公斤）。' });
  P6.calc('6N4', { level: 'hard', focus: ['百分數', '應用題'], prompt: '環保週去年收集了 400 個膠樽，今年比去年多收集了 15%。今年收集了多少個膠樽？', expression: '400×(1+0.15)', answer: '460', unit: '個', hint: '「比去年多 15%」即今年是去年的 (1 + 15%) = 115%，或先算增加的 400 × 15% 再加 400。', explain: '400 × 1.15 = 460（個）。' });
  P6.calc('6N4', { level: 'hard', focus: ['百分數', '應用題'], prompt: '水塘原有蓄水 800 立方米，旱季減少了 25%，之後下大雨又增加了 120 立方米。現在有蓄水多少立方米？', expression: '800×(1-0.25)+120', answer: '720', unit: '立方米', hint: '先算減少 25% 後剩下的水量（800 × 75%），再加上 120。', explain: '800 × 0.75 + 120 = 600 + 120 = 720（立方米）。' });
  P6.calc('6N4', { level: 'hard', focus: ['百分數', '應用題'], prompt: '圖書館原有故事書 500 本，新學年增加了 24%，現在共有故事書多少本？', expression: '500×(1+0.24)', answer: '620', unit: '本', hint: '增加 24% 即 500 × (1 + 24%)。', explain: '500 × 1.24 = 620（本）。' });
  P6.calc('6N4', { level: 'hard', focus: ['百分數', '應用題'], prompt: '合唱團原有 80 名成員，本學期有 15% 成員畢業離隊，現在合唱團還剩多少名成員？', expression: '80×(1-0.15)', answer: '68', unit: '名', hint: '離隊 15%，餘下 1 − 15% = 85%。', explain: '80 × 0.85 = 68（名）。' });
  P6.calc('6A1', { level: 'hard', focus: ['簡易方程'], prompt: '解方程：4(x − 3) = 28，求 x 的值。', expression: '28÷4+3', answer: '10', hint: '兩邊先同時除以 4 得出 x − 3 = 7，再兩邊同時加 3。', explain: 'x − 3 = 28 ÷ 4 = 7，x = 7 + 3 = 10。' });
  P6.calc('6A1', { level: 'hard', focus: ['簡易方程'], prompt: '解方程：5k − 2k + 6 = 27，求 k 的值。', expression: '(27-6)÷(5-2)', answer: '7', hint: '先合併同類項：5k − 2k = 3k，再把兩邊同時減 6，最後除以 3。', explain: '3k + 6 = 27 → 3k = 21 → k = 7。', hintSpec: stepHint('合併同類項解方程', '5k − 2k + 6 = 27 → 3k + 6 = 27', '遇到 5k − 2k + 6 = 27，第一步要先做甚麼？', '先合併同類項（5k − 2k ＝ 3k），再按天平兩邊同時減 6', '把 5 加 2 變成 7k', '相同未知數的項可以直接加減係數：5 個 k 減去 2 個 k 得 3 個 k。', '例如 4x − x + 2 = 11 → 3x + 2 = 11 → 3x = 9 → x = 3。', '合併 5k − 2k 後解出 k。') });
  P6.calc('6A1', { level: 'hard', focus: ['簡易方程'], prompt: '解方程：3(2x + 1) = 39，求 x 的值。', expression: '(39÷3-1)÷2', answer: '6', hint: '先兩邊除以 3 得 2x + 1 = 13，再減 1 後除以 2。', explain: '2x + 1 = 13 → 2x = 12 → x = 6。', hintSpec: stepHint('括號方程', '3(2x + 1) = 39 → 2x + 1 = 13', '解方程 3(2x + 1) = 39 時，第一步怎樣化簡最方便？', '兩邊先同時除以 3 去掉外面的係數（或展開括號成 6x + 3 = 39）', '把兩邊同時減 1 變成 3(2x) = 38', '先處理括號外面的乘數 3，把原式化簡為 2x + 1 = 13。', '例如 2(3x − 1) = 16 → 3x − 1 = 8 → 3x = 9 → x = 3。', '先除以 3，再兩邊減 1 後除以 2 求 x。') });
  P6.calc('6A1', { level: 'hard', focus: ['簡易方程'], prompt: '解方程：0.5x + 3.5 = 9，求 x 的值。', expression: '(9-3.5)÷0.5', answer: '11', hint: '先兩邊減 3.5 得 0.5x = 5.5，再除以 0.5。', explain: '0.5x = 5.5 → x = 11。' });
  P6.calc('6M2', { level: 'hard', focus: ['體積', '單位換算'], prompt: '一個長方體魚缸內長 30 厘米、闊 20 厘米。放入體積為 1800 立方厘米的假山石完全浸沒後，水位上升了多少厘米？', expression: '1800÷(30×20)', answer: '3', unit: '厘米', hint: '水位上升高度 ＝ 石頭體積 ÷ 魚缸底面積（長 × 闊）。', explain: '底面積 = 30 × 20 = 600（cm²），上升高度 = 1800 ÷ 600 = 3（厘米）。', hintSpec: HINTS.volume('water') });
  P6.calc('6M3', { level: 'hard', focus: ['周界'], prompt: '一個半圓形花園的直徑是 20 米，取 π 為 3.14。這個半圓形花園的周界是多少米？（包括直徑邊）', expression: '3.14×20÷2+20', answer: '51.4', unit: '米', hint: '小心！半圓周界 ＝ 圓周的一半 ＋ 一條直徑，不要漏加直徑！', explain: '半圓弧 = 3.14 × 20 ÷ 2 = 31.4（米），周界 = 31.4 + 20 = 51.4（米）。', hintSpec: HINTS.circle('circumference') });
  P6.calc('6M3', { level: 'hard', focus: ['周界'], prompt: '一個圓形車輪的直徑是 0.5 米（取 π = 3.14），車輪滾動 10 圈共前進了多少米？', expression: '3.14×0.5×10', answer: '15.7', unit: '米', hint: '先算車輪滾動 1 圈的距離（圓周 π × 直徑），再乘 10 圈。', explain: '3.14 × 0.5 × 10 = 15.7（米）。', hintSpec: HINTS.circle('circumference') });
  P6.calc('6M5', { level: 'hard', focus: ['面積'], prompt: '一個圓形池塘的直徑是 10 米，取 π 為 3.14。池塘的面積是多少平方米？', expression: '3.14×(10÷2)×(10÷2)', answer: '78.5', unit: '平方米', hint: '圓面積公式用「半徑」不是直徑！先用 10 ÷ 2 算出半徑 5 米，再算 π × r × r。', explain: '半徑 = 5 米，面積 = 3.14 × 5 × 5 = 78.5（平方米）。', hintSpec: HINTS.circle('area') });
  P6.calc('6M5', { level: 'hard', focus: ['面積'], prompt: '一個半圓形舞台的半徑是 10 米（取 π = 3.14），舞台的面積是多少平方米？', expression: '3.14×10×10÷2', answer: '157', unit: '平方米', hint: '先算整個圓的面積（3.14 × 10 × 10），再除以 2 得半圓面積。', explain: '3.14 × 100 ÷ 2 = 157（平方米）。', hintSpec: HINTS.circle('area') });
  P6.calc('6M4', { level: 'hard', focus: ['速率'], prompt: '貨車前 2 小時行駛了 110 公里，後 3 小時行駛了 190 公里。貨車全程的平均速率是多少公里每小時？', expression: '(110+190)÷(2+3)', answer: '60', unit: '公里每小時', hint: '全程平均速率 ＝ 總距離 ÷ 總時間，不能把兩段速率直接加起來除以 2！', explain: '總距離 = 300 公里，總時間 = 5 小時，平均速率 = 300 ÷ 5 = 60（公里每小時）。', hintSpec: HINTS.speedConcept() });
  P6.calc('6M4', { level: 'hard', focus: ['速率'], prompt: '單車手以每小時 18 公里的速率騎行 1.5 小時後，再以每小時 15 公里的速率騎行 2 小時，全程共騎了多少公里？', expression: '18×1.5+15×2', answer: '57', unit: '公里', hint: '分別用「速率 × 時間」算出兩段路程，再相加。', explain: '27 + 30 = 57（公里）。', hintSpec: HINTS.speedConcept() });
  P6.choice('6N3', { level: 'hard', focus: ['百分數', '分數', '小數', '比較大小'], prompt: '下列四個數中，哪一個數的值最大？', options: ['0.62', '60%', '5/8', '3/5'], answer: 2, hint: '全部化成小數方便比較：60% = 0.60、5/8 = 0.625、3/5 = 0.60。', explain: '5/8 = 0.625，大於 0.62 和 0.60。', hintSpec: HINTS.percentConcept() });
  P6.choice('6M1', { level: 'hard', focus: ['量角器'], prompt: '下列哪一組角度全都是鈍角（大於 90° 且小於 180°）？', options: ['90°、120°、175°', '95°、140°、175°', '89°、95°、140°', '95°、140°、180°'], answer: 1, hint: '90° 是直角，180° 是平角，89° 是銳角，都不能算鈍角！', explain: '95°、140°、175° 全部嚴格介乎 90° 與 180° 之間。', hintSpec: HINTS.angleType() });
  P6.choice('6S1', { level: 'hard', focus: ['對稱', '平面圖形'], prompt: '下列哪一種平面圖形有「無限條」對稱軸？', options: ['正方形', '正六邊形', '圓形', '等邊三角形'], answer: 2, hint: '想一想哪一種圖形只要沿經過中心的任何直線對摺，兩邊都能完全重合。', explain: '任何經過圓心的直徑都是圓形的對稱軸，因此圓形有無限條對稱軸。', hintSpec: HINTS.symmetry() });
  P6.choice('6D1', { category: 'mixed', level: 'hard', focus: ['平均數'], prompt: '四次測驗的平均分是 85 分，其中前三次分別是 80 分、88 分和 82 分。第四次測驗得多少分？', options: ['85 分', '88 分', '90 分', '92 分'], answer: 2, hint: '逆向求總分：4 次總分 ＝ 85 × 4 ＝ 340 分，再減去前三次的分數！', explain: '總分 = 85 × 4 = 340，第四次 = 340 − 80 − 88 − 82 = 90（分）。', hintSpec: HINTS.average() });
  P6.multi('6N3', { level: 'hard', focus: ['百分數', '小數', '分數'], prompt: '下列哪些數與 3/8 相等？請選出所有正確答案。', options: ['37.5%', '0.375', '38%', '6/16', '0.38'], answers: [0, 1, 3], hint: '把 3 ÷ 8 算成小數（0.375），再乘 100% 化作百分數（37.5%）。', explain: '3/8 = 0.375 = 37.5% = 6/16。', hintSpec: HINTS.percentConcept() });
  P6.multi('6N1', { level: 'easy', focus: ['小數'], prompt: '下列哪些算式的得數等於 2.5？請選出所有正確答案。', options: ['25 ÷ 10', '250 ÷ 100', '0.25 ÷ 0.1', '2.5 ÷ 10', '5 ÷ 2'], answers: [0, 1, 2, 4], hint: '除 10 小數點左移 1 位，除 100 左移 2 位，除 0.1 右移 1 位。', explain: '25÷10、250÷100、0.25÷0.1、5÷2 均等於 2.5。', hintSpec: exprMultiHint('2.5', '按小數點移位和除法逐條核對，選出等於 2.5 的算式。') });
  P6.multi('6S1', { level: 'hard', focus: ['對稱', '平面圖形'], prompt: '下列哪些圖形屬於軸對稱圖形（至少有一條對稱軸）？請選出所有正確答案。', options: ['等腰三角形', '正方形', '不等邊的一般平行四邊形（非長方形亦非菱形）', '菱形', '圓形'], answers: [0, 1, 3, 4], hint: '試想像把圖形沿直線對摺，一般平行四邊形對摺後兩邊無法完全重合！', explain: '等腰三角形、正方形、菱形、圓形都是軸對稱圖形；一般平行四邊形不是。', hintSpec: HINTS.symmetry() });
  P6.order('6N3', { level: 'hard', focus: ['百分數', '小數', '分數', '比較大小'], prompt: '把下列各數由小至大排列。', items: ['3/5', '62%', '0.625', '2/3'], hint: '全部化成小數：3/5 = 0.6、62% = 0.62、0.625、2/3 ≈ 0.667。', explain: '由小至大：3/5、62%、0.625、2/3。' });
  P6.sort('6S1', { level: 'hard', focus: ['對稱', '平面圖形'], prompt: '把下列正多邊形按「對稱軸數目少於 5 條」和「對稱軸數目 5 條或以上」分類。', groups: [{ name: '少於 5 條對稱軸', items: ['等邊三角形', '正方形', '長和闊不相等的長方形'] }, { name: '5 條或以上對稱軸', items: ['正五邊形', '正六邊形', '圓形'] }], hint: '正 n 邊形有 n 條對稱軸；非正方形長方形只有 2 條；圓形有無限條。', explain: '等邊三角形(3)、正方形(4)、非正方形長方形(2)少於 5 條；正五邊形(5)、正六邊形(6)、圓形(無限)為 5 條或以上。' });
  P6.tool('6D1', { level: 'hard', focus: ['平均數'], tool: 'chart', mode: 'read', chartKind: 'bar', step: 5, title: '六甲至六丁班環保回收樽數（個）', bars: [{ name: '六甲', value: 35 }, { name: '六乙', value: 45 }, { name: '六丙', value: 30 }, { name: '六丁', value: 50 }], prompt: '四班平均每班回收多少個膠樽？', answer: '40', unit: '個', hint: '每格代表 5 個，先把四班回收樽數加起來，再除以 4。', explain: '(35 + 45 + 30 + 50) ÷ 4 = 160 ÷ 4 = 40（個）。' });
  // P6 NCS (ALL 5 strands!)
  P6.calc('6N1', { level: 'ncs', focus: ['小數'], prompt: '計算：4.8 ÷ 4 = ?', expression: '4.8÷4', answer: '1.2', hint: '對齊小數點，4.8 除以 4。', explain: '4.8 ÷ 4 = 1.2。' });
  P6.calc('6N4', { level: 'ncs', focus: ['百分數', '應用題'], prompt: '盒內有 20 粒糖。吃了 50%。吃了多少粒？', expression: '20×0.5', answer: '10', unit: '粒', hint: '50% 即一半（0.5）。', explain: '20 × 50% = 10（粒）。' });
  P6.calc('6N4', { level: 'ncs', focus: ['百分數', '應用題'], prompt: '全班有 40 人。25% 戴眼鏡。有多少人戴眼鏡？', expression: '40×0.25', answer: '10', unit: '人', hint: '25% 即 0.25（四分之一）。', explain: '40 × 25% = 10（人）。' });
  P6.calc('6A1', { level: 'ncs', focus: ['簡易方程'], prompt: '解方程：2x + 4 = 14，求 x。', expression: '(14-4)÷2', answer: '5', hint: '先減 4，再除以 2。', explain: '2x = 10，x = 5。' });
  P6.calc('6M3', { level: 'ncs', focus: ['周界'], prompt: '圓直徑是 10 米（取 π = 3.14）。圓周是多少米？', expression: '3.14×10', answer: '31.4', unit: '米', hint: '圓周 ＝ 3.14 × 直徑。', explain: '3.14 × 10 = 31.4（米）。', hintSpec: HINTS.circle('circumference') });
  P6.calc('6M4', { level: 'ncs', focus: ['速率'], prompt: '巴士 2 小時行 100 公里。速率是多少公里每小時？', expression: '100÷2', answer: '50', unit: '公里每小時', hint: '速率 ＝ 距離 ÷ 時間。', explain: '100 ÷ 2 = 50（公里每小時）。' });
  P6.calc('6M5', { level: 'ncs', focus: ['面積'], prompt: '圓半徑是 2 米（取 π = 3.14）。面積是多少平方米？', expression: '3.14×2×2', answer: '12.56', unit: '平方米', hint: '圓面積 ＝ 3.14 × 半徑 × 半徑。', explain: '3.14 × 2 × 2 = 12.56（平方米）。', hintSpec: HINTS.circle('area') });
  P6.fill('6N3', { level: 'ncs', focus: ['百分數'], prompt: '把小數寫成百分數。', text: '0.7 相等於[70]%。', bank: true, extras: ['7', '700', '0.7'], hint: '小數乘 100 加上 %。', explain: '0.7 = 70%。', hintSpec: HINTS.percentConcept() });
  P6.fill('6A1', { level: 'ncs', focus: ['簡易方程'], prompt: '解方程並填空。', text: '如果 3x − 3 = 12，那麼 x = [5]。', bank: true, extras: ['3', '4', '6'], hint: '先把 12 加 3，再除以 3。', explain: '3x = 15，x = 5。' });
  P6.fill('6M2', { level: 'ncs', focus: ['體積', '單位換算'], prompt: '填上正確的數。', text: '500 立方厘米等於[500]毫升。', bank: true, extras: ['5', '50', '5000'], hint: '1 立方厘米 ＝ 1 毫升。', explain: '500 cm³ = 500 mL。', hintSpec: HINTS.volume('water') });
  P6.choice('6N2', { level: 'ncs', focus: ['小數', '分數'], prompt: '1/4 寫成小數是多少？', options: ['0.14', '0.25', '0.4', '0.5'], answer: 1, hint: '用 1 ÷ 4。', explain: '1 ÷ 4 = 0.25。', hintSpec: HINTS.decimalCompare() });
  P6.choice('6M1', { level: 'ncs', focus: ['量角器'], prompt: '90° 是哪一種角？', options: ['銳角', '直角', '鈍角', '平角'], answer: 1, hint: '90° 剛好是直角。', explain: '90° 是直角。', hintSpec: HINTS.angleType() });
  P6.choice('6S1', { level: 'ncs', focus: ['對稱'], prompt: '正方形有多少條對稱軸？', options: ['1 條', '2 條', '4 條', '6 條'], answer: 2, hint: '直、橫及兩條對角線共 4 條。', explain: '正方形有 4 條對稱軸。', hintSpec: HINTS.symmetry() });
  P6.order('6N3', { level: 'ncs', focus: ['百分數', '比較大小'], prompt: '把百分數由小到大排。', items: ['15%', '30%', '55%', '80%'], hint: '直接比較百分號前的數字。', explain: '15%、30%、55%、80%。' });
  P6.match('6N3', { level: 'ncs', focus: ['百分數', '小數', '分數'], prompt: '把分數和百分數配對。', pairs: [['1/2', '50%'], ['1/4', '25%'], ['3/4', '75%']], hint: '一半是 50%，四分之一是 25%。', explain: '1/2=50%，1/4=25%，3/4=75%。' });
  P6.sort('6M1', { level: 'ncs', focus: ['量角器'], prompt: '把角度分開「銳角」和「鈍角」。', groups: [{ name: '銳角（小於 90°）', items: ['30°', '60°', '80°'] }, { name: '鈍角（大於 90°）', items: ['100°', '120°', '150°'] }], hint: '小於 90° 是銳角，大於 90° 且小於 180° 是鈍角。', explain: '30°、60°、80° 是銳角；100°、120°、150° 是鈍角。' });
  P6.tool('6M1', { level: 'ncs', focus: ['量角器'], tool: 'angle', mode: 'read', step: 5, tick: 12, start: 0, unit: '°', answer: '60', prompt: '這個角是多少度？', hint: '看橙線指着哪個度數刻度。', explain: '12 × 5° = 60°。' });
  P6.tool('6D2', { level: 'ncs', focus: ['折線圖'], tool: 'chart', mode: 'read', chartKind: 'trend', step: 1, title: '每天種花數（盆）', bars: [{ name: '星期一', value: 2 }, { name: '星期二', value: 4 }, { name: '星期三', value: 6 }], prompt: '「星期三」有多少盆？', answer: '6', unit: '盆', hint: '看星期三圓點對齊的數字。', explain: '星期三有 6 盆。' });
  P6.tool('6D3', { level: 'ncs', focus: ['圓形圖'], tool: 'chart', mode: 'read', chartKind: 'pie', step: 1, title: '同學喜歡的飲品（%）', bars: [{ name: '清水', value: 50 }, { name: '牛奶', value: 25 }, { name: '果汁', value: 25 }], prompt: '「清水」和「牛奶」合共佔百分之幾？', answer: '75', unit: '%', hint: '把 50% 加 25%。', explain: '50% + 25% = 75%。' });
}

module.exports = { expandLevels };
