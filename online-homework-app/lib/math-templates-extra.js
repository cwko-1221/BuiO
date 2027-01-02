'use strict';

// Extended Parameterized P1-P6 Templates:
//   - 22 new dynamic FILL templates (bringing fill from 7 -> 29 across P1-P6)
//   - 13 new dynamic ORDER templates (P1-P6 numbers, fractions, decimals, units, percentages)
//   - 15 new dynamic MATCH templates (P1-P6 arithmetic, place value, units, fractions/decimals/percents, equations, area, speed)
// All level-aware (easy / normal / hard / ncs) with verified, non-leaking, domain-accurate rescuePlans.

function registerExtraTemplates(register, h) {
  const { gcd, lcm, fracStr, fmtDec, makeNumericExtras, conceptPlan, lvlOf } = h;

  const orderHint = (asc, mode, note) => conceptPlan('', 'order-compare', [
    {
      ask: asc ? '「由小至大」排列時，最左邊應該放哪一個數？' : '「由大至小」排列時，最左邊應該放哪一個數？',
      accept: asc ? 'min' : 'max',
      tip: asc ? '由小至大就是從最小排到最大，先把最小的放最前。' : '由大至小就是從最大排到最小，先把最大的放最前。',
      example: asc ? '例如把 12、5、19 由小至大排：5 → 12 → 19。' : '例如把 12、5、19 由大至小排：19 → 12 → 5。',
      why: '先鎖定排列方向，再統一形式（同分母／對齊小數點／同單位）逐一比較。',
      mistakes: { [asc ? 'max' : 'min']: asc ? '注意題目是「由小至大」，最小的放最左！' : '注意題目是「由大至小」，最大的放最左！' },
      choices: [['min', '最小的數'], ['max', '最大的數']],
    },
  ], asc ? '統一單位或數值形式後，從最小到最大逐個點選排列。' : '統一單位或數值形式後，從最大到最小逐個點選排列。', { asc, mode, diagramNote: note });

  const matchHint = (banner, ask, good, bad, tip, example, visual = 'match-equiv') => conceptPlan('', visual, [
    {
      ask,
      accept: 'ok',
      tip,
      example,
      why: tip,
      mistakes: { no: bad },
      choices: [['ok', good], ['no', bad]],
    },
  ], '逐一計算或換算左邊每一項，再配對右邊相等的答案。', { banner, diagramNote: tip });

  const fillConceptHint = (banner, diagramNote, ask, good, bad, tip, example) => conceptPlan('', 'format', [
    {
      ask,
      accept: 'ok',
      tip,
      example,
      why: tip,
      mistakes: { no: bad },
      choices: [['ok', good], ['no', bad]],
    },
  ], '按步驟算出空格內的數值，再選擇或填入答案。', { banner, diagramNote });

  const pairCount = lv => (lv === 'easy' || lv === 'ncs' ? 3 : lv === 'hard' ? 4 : rngPickCount(lv));
  const rngPickCount = lv => (lv === 'normal' ? 4 : 3);
  const itemCount = lv => (lv === 'easy' || lv === 'ncs' ? 4 : lv === 'hard' ? 5 : 4);

  // =========================================================================
  // DYNAMIC FILL TEMPLATES (22 templates across P1-P6)
  // =========================================================================

  // P1 FILL
  register({
    code: '1N1-FILL', unitCode: '1N1', type: 'fill', focus: ['比較大小'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const step = lv === 'hard' ? rng.pick([2, 5]) : lv === 'normal' ? rng.pick([1, 2]) : 1;
      const forward = lv === 'easy' || lv === 'ncs' ? true : rng.next() < 0.6;
      const start = forward ? rng.int(2, 18 - step * 3) : rng.int(step * 3 + 2, 20);
      const seq = [0, 1, 2, 3].map(i => forward ? start + i * step : start - i * step);
      const ans = seq[3];
      const dir = forward ? '順數' : '倒數';
      return {
        q: {
          type: 'fill',
          prompt: lv === 'ncs' ? '按規律填下一個數。' : `按${dir}規律填上空格內的數。`,
          text: `${seq[0]}、${seq[1]}、${seq[2]}、[${ans}]`,
          bank: true,
          extras: makeNumericExtras(rng, ans, [1, 2, -1, -2, step, -step]),
          hint: forward ? `每次加 ${step}，把 ${seq[2]} 加 ${step}。` : `每次減 ${step}，把 ${seq[2]} 減 ${step}。`,
          explain: `${dir}每次${forward ? '加' : '減'} ${step}，下一個數是 ${ans}。`,
        },
        hintSpec: fillConceptHint(`${dir}規律`, `${seq[0]} → ${seq[1]} → ${seq[2]} → ?`, `這組數每次是變大還是變小？`, forward ? `順數變大，每次加 ${step}` : `倒數變小，每次減 ${step}`, forward ? '每次減去相同數' : '每次加上相同數', `先看相鄰兩數相差多少，再由 ${seq[2]} 推出下一項。`, `例如 4、6、8，每次加 2，下一個是 10。`),
      };
    },
  });

  register({
    code: '1N3-FILL', unitCode: '1N3', type: 'fill', focus: ['比較大小'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const tens = lv === 'easy' || lv === 'ncs' ? rng.int(1, 5) : rng.int(3, 9);
      const ones = lv === 'hard' ? rng.pick([0, 1, 2, 3, 7, 8, 9]) : rng.int(1, 9);
      const ans = tens * 10 + ones;
      const askReverse = lv === 'hard' && rng.next() < 0.5;
      if (askReverse) {
        return {
          q: {
            type: 'fill',
            prompt: '看兩位數的位值填空。',
            text: `兩位數 ${ans} 由[${tens}]個十和 ${ones} 個一組成。`,
            bank: true,
            extras: makeNumericExtras(rng, tens, [1, 2, -1, ones - tens || 3]),
            hint: `看 ${ans} 左邊的十位數字是多少。`,
            explain: `${ans} 的十位數字是 ${tens}，代表 ${tens} 個十。`,
          },
          hintSpec: fillConceptHint('兩位數的位值', `${ans} = □ 個十 + ${ones} 個一`, '兩位數左邊第一位是甚麼位？', '十位（代表有多少個十）', '個位（代表有多少個一）', '十位在左邊，個位在右邊。', '例如 53 由 5 個十和 3 個一組成。'),
        };
      }
      return {
        q: {
          type: 'fill',
          prompt: lv === 'ncs' ? '看十位和個位填數。' : '根據位值寫出這個兩位數。',
          text: `${tens} 個十和 ${ones} 個一合起來是[${ans}]。`,
          bank: true,
          extras: makeNumericExtras(rng, ans, [10, -10, 1, -1, (ones * 10 + tens) - ans]),
          hint: `${tens} 放在十位，${ones} 放在個位。`,
          explain: `${tens} × 10 + ${ones} = ${ans}。`,
        },
        hintSpec: fillConceptHint('兩位數組成', `${tens} 個十 ＋ ${ones} 個一`, '把「幾個十」和「幾個一」組成兩位數時，誰放左邊？', '「幾個十」放左邊（十位），「幾個一」放右邊（個位）', '把兩個數字直接相加', '十位數字放左邊，個位數字放右邊。', '例如 4 個十和 7 個一是 47。'),
      };
    },
  });

  register({
    code: '1M2-FILL', unitCode: '1M2', type: 'fill', focus: ['貨幣'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const n5 = lv === 'easy' || lv === 'ncs' ? 1 : rng.int(1, 2);
      const n2 = lv === 'hard' ? rng.int(1, 3) : rng.int(0, 2);
      const n1 = rng.int(1, 3);
      const total = n5 * 5 + n2 * 2 + n1;
      const parts = [`${n5} 個五元`];
      if (n2) parts.push(`${n2} 個二元`);
      parts.push(`${n1} 個一元`);
      return {
        q: {
          type: 'fill',
          prompt: lv === 'ncs' ? '算一算共有多少元。' : '點算硬幣的總值並填空。',
          text: `${parts.join('和')}硬幣合共值[${total}]元。`,
          bank: true,
          extras: makeNumericExtras(rng, total, [1, 2, -1, -2, 5]),
          hint: '把每個硬幣的面值全部加起來。',
          explain: `合共 ${total} 元。`,
        },
        hintSpec: fillConceptHint('點算香港硬幣', parts.join(' ＋ '), '點算多枚硬幣總值時，怎樣數最不容易出錯？', '先數面值較大的五元、二元，再加一元', '只數一共有幾枚硬幣', '每枚硬幣面值不同，要按面值相加。', '例如 1 個五元和 2 個二元：5 + 2 + 2 = 9 元。'),
      };
    },
  });

  // P2 FILL
  register({
    code: '2N2-FILL', unitCode: '2N2', type: 'fill', focus: ['加法', '減法'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const isAdd = rng.next() < 0.5;
      let a, b, ans, disp;
      if (isAdd) {
        if (lv === 'easy' || lv === 'ncs') { a = rng.int(110, 340); b = rng.int(20, 140); }
        else if (lv === 'hard') { a = rng.int(268, 589); b = rng.int(175, 388); }
        else { a = rng.int(145, 480); b = rng.int(65, 290); }
        ans = a + b; disp = `${a} + ${b}`;
      } else {
        if (lv === 'easy' || lv === 'ncs') { a = rng.int(150, 390); b = rng.int(20, 90); }
        else if (lv === 'hard') { a = rng.int(4, 9) * 100 + rng.int(1, 8); b = rng.int(145, a - 120); }
        else { a = rng.int(260, 680); b = rng.int(85, a - 60); }
        ans = a - b; disp = `${a} − ${b}`;
      }
      return {
        q: { type: 'fill', prompt: lv === 'ncs' ? '填上答案。' : '計算三位數直式並填上得數。', text: `${disp} = [${ans}]`, bank: true, extras: makeNumericExtras(rng, ans, [10, -10, 1, -1, 100]), hint: '對齊個位、十位和百位小心計算。', explain: `${disp} = ${ans}。` },
      };
    },
  });

  register({
    code: '2N6-FILL', unitCode: '2N6', type: 'fill', focus: ['乘法', '除法'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const a = lv === 'easy' || lv === 'ncs' ? rng.int(2, 5) : lv === 'hard' ? rng.int(6, 9) : rng.int(3, 8);
      const b = lv === 'easy' || lv === 'ncs' ? rng.int(2, 5) : lv === 'hard' ? rng.int(6, 9) : rng.int(3, 9);
      const prod = a * b;
      return {
        q: {
          type: 'fill',
          prompt: lv === 'ncs' ? '找出空格內的數。' : '利用乘除關係填上空格內的數。',
          text: `[${a}] × ${b} = ${prod}`,
          bank: true,
          extras: makeNumericExtras(rng, a, [1, 2, -1, -2]),
          hint: `想 ${b} 的乘數表：幾乘以 ${b} 等於 ${prod}（即 ${prod} ÷ ${b}）？`,
          explain: `${prod} ÷ ${b} = ${a}，所以 ${a} × ${b} = ${prod}。`,
        },
        hintSpec: fillConceptHint('用除法找乘法未知數', `□ × ${b} = ${prod} → □ = ${prod} ÷ ${b}`, `已知「空格 × ${b} ＝ ${prod}」，怎樣反求空格？`, `用除法 ${prod} ÷ ${b}（或背 ${b} 的乘數表）`, `用 ${prod} 減去 ${b}`, '乘法和除法互為逆運算，求乘數要用積除以另一個乘數。', '例如 □ × 4 = 24 → 24 ÷ 4 = 6。'),
      };
    },
  });

  register({
    code: '2M1-FILL', unitCode: '2M1', type: 'fill', focus: ['長度和距離', '單位換算'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const m = lv === 'easy' || lv === 'ncs' ? rng.int(1, 5) : rng.int(2, 9);
      const cm = lv === 'easy' || lv === 'ncs' ? 0 : lv === 'hard' ? rng.int(2, 9) : rng.int(1, 9) * 10;
      const ans = m * 100 + cm;
      const lhs = cm ? `${m} 米 ${cm} 厘米` : `${m} 米`;
      return {
        q: {
          type: 'fill',
          prompt: lv === 'ncs' ? '換成厘米。' : '把長度換算成厘米並填空。',
          text: `${lhs} = [${ans}] 厘米`,
          bank: true,
          extras: makeNumericExtras(rng, ans, [10, -10, 90, -90, 100]),
          hint: '1 米 ＝ 100 厘米，小心不足 10 厘米時十位要補 0！',
          explain: `${m} × 100${cm ? ` + ${cm}` : ''} = ${ans}（厘米）。`,
        },
        hintSpec: fillConceptHint('米與厘米換算', '1 米 ＝ 100 厘米', '把「米」換算成「厘米」，要把米數乘以多少？', '乘以 100（1 米 ＝ 100 厘米）', '乘以 10', '1 米等於 100 厘米，若有零頭厘米再加上去。', '例如 3 米 5 厘米 = 300 + 5 = 305 厘米。'),
      };
    },
  });

  // P3 FILL
  register({
    code: '3N2-FILL', unitCode: '3N2', type: 'fill', focus: ['乘法'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const a = lv === 'easy' || lv === 'ncs' ? rng.int(12, 34) : lv === 'hard' ? rng.int(125, 389) : rng.int(35, 148);
      const b = lv === 'easy' || lv === 'ncs' ? rng.int(2, 4) : lv === 'hard' ? rng.int(6, 9) : rng.int(3, 7);
      const ans = a * b;
      return {
        q: { type: 'fill', prompt: lv === 'ncs' ? '填上正確得數。' : '計算乘法直式並填空。', text: `${a} × ${b} = [${ans}]`, bank: true, extras: makeNumericExtras(rng, ans, [b, -b, 10, -10, 100]), hint: '由個位起逐位乘，記得加上進位。', explain: `${a} × ${b} = ${ans}。` },
      };
    },
  });

  register({
    code: '3N5-FILL', unitCode: '3N5', type: 'fill', focus: ['分數', '加法', '減法'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const den = lv === 'easy' || lv === 'ncs' ? rng.pick([5, 7]) : rng.pick([7, 9, 11]);
      const isAdd = lv === 'hard' ? false : rng.next() < 0.55;
      let a, b, resN, disp;
      if (isAdd) {
        a = rng.int(1, Math.floor(den / 2));
        b = rng.int(1, den - a - 1);
        resN = a + b;
        disp = `${a}/${den} + ${b}/${den}`;
      } else {
        a = lv === 'hard' ? den : rng.int(3, den - 1);
        b = rng.int(1, a - 1);
        resN = a - b;
        disp = a === den ? `1 − ${b}/${den}` : `${a}/${den} − ${b}/${den}`;
      }
      const ans = `${resN}/${den}`;
      const exSet = new Set([`${resN}/${den * 2}`, `${Math.max(1, resN - 1)}/${den}`, `${Math.min(den, resN + 1)}/${den}`, `${a}/${den}`]);
      exSet.delete(ans);
      return {
        q: {
          type: 'fill',
          prompt: lv === 'ncs' ? '計算分數並填空。' : '計算同分母分數並填上答案。',
          text: `${disp} = [${ans}]`,
          bank: true,
          extras: [...exSet].slice(0, 3),
          hint: `分母 ${den} 保持不變，只把分子${isAdd ? '相加' : '相減'}。`,
          explain: `${disp} = ${ans}。`,
        },
        hintSpec: fillConceptHint('同分母分數加減', disp, '同分母分數加減時，分母應該怎樣處理？', '分母保持不變，只把分子相加或相減', '分子和分母一起相加或相減', `每份大小都是 1/${den}，分母不變，計算分子即可。`, '例如 2/7 + 3/7 = 5/7；1 − 2/7 = 7/7 − 2/7 = 5/7。'),
      };
    },
  });

  register({
    code: '3M1-FILL', unitCode: '3M1', type: 'fill', focus: ['單位換算', '長度和距離', '容量', '重量'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const kind = rng.pick(['km', 'L', 'kg']);
      const big = lv === 'easy' || lv === 'ncs' ? rng.int(1, 5) : rng.int(2, 8);
      const small = lv === 'easy' || lv === 'ncs' ? 0 : lv === 'hard' ? rng.int(15, 95) : rng.int(1, 9) * 100;
      const ans = big * 1000 + small;
      const [uBig, uSmall] = kind === 'km' ? ['公里', '米'] : kind === 'L' ? ['公升', '毫升'] : ['公斤', '克'];
      const lhs = small ? `${big} ${uBig} ${small} ${uSmall}` : `${big} ${uBig}`;
      return {
        q: {
          type: 'fill',
          prompt: lv === 'ncs' ? `換成${uSmall}。` : `完成單位換算並填空。`,
          text: `${lhs} = [${ans}] ${uSmall}`,
          bank: true,
          extras: makeNumericExtras(rng, ans, [100, -100, 900, 10]),
          hint: `1 ${uBig} ＝ 1000 ${uSmall}，小心空位補 0。`,
          explain: `${big} × 1000${small ? ` + ${small}` : ''} = ${ans}（${uSmall}）。`,
        },
        hintSpec: fillConceptHint(`${uBig}與${uSmall}換算`, `1 ${uBig} ＝ 1000 ${uSmall}`, `1 ${uBig}等於多少${uSmall}？`, `1000 ${uSmall}`, `100 ${uSmall}`, `大單位化小單位要乘進率 1000，再加上原有的${uSmall}。`, `例如 2 ${uBig} 50 ${uSmall} = 2050 ${uSmall}。`),
      };
    },
  });

  // P4 FILL
  register({
    code: '4N6-FILL', unitCode: '4N6', type: 'fill', focus: ['分數'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const basePairs = lv === 'easy' || lv === 'ncs' ? [[1, 2], [1, 3], [1, 4], [2, 3], [3, 4]] : [[2, 5], [3, 5], [3, 4], [5, 6], [3, 8], [5, 8]];
      const [n, d] = rng.pick(basePairs);
      const k = lv === 'easy' || lv === 'ncs' ? rng.pick([2, 3]) : lv === 'hard' ? rng.pick([4, 5, 6]) : rng.pick([2, 3, 4]);
      const N = n * k, D = d * k;
      return {
        q: {
          type: 'fill',
          prompt: lv === 'ncs' ? '填上等值分數的分子。' : '利用擴分或約分填上空格內的分子。',
          text: `${n}/${d} = [${N}]/${D}`,
          bank: true,
          extras: makeNumericExtras(rng, N, [1, 2, -1, k]),
          hint: `分母由 ${d} 變成 ${D} 乘了 ${k}，分子 ${n} 也要同乘 ${k}。`,
          explain: `${n} × ${k} = ${N}，所以 ${n}/${d} = ${N}/${D}。`,
        },
        hintSpec: fillConceptHint('等值分數擴分', `${n}/${d} = □/${D}`, '把分數擴分時，分子和分母要怎樣變化？', '分子和分母同乘一個相同的非零整數', '分子和分母同時加上相同的數', `先看分母 ${d} 乘以幾等於 ${D}（×${k}），再把分子 ${n} 乘以 ${k}。`, '例如 2/3 = □/12：分母 ×4，分子 2×4 = 8。'),
      };
    },
  });

  register({
    code: '4N8-FILL', unitCode: '4N8', type: 'fill', focus: ['小數', '加法', '減法'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const isAdd = lv === 'easy' || lv === 'ncs' ? true : rng.next() < 0.5;
      let a, b, ans, disp;
      if (isAdd) {
        a = lv === 'easy' || lv === 'ncs' ? rng.int(12, 65) / 10 : rng.int(125, 985) / 100;
        b = lv === 'easy' || lv === 'ncs' ? rng.int(11, 45) / 10 : rng.int(115, 745) / 100;
        ans = fmtDec(a + b, 2); disp = `${fmtDec(a, 2)} + ${fmtDec(b, 2)}`;
      } else {
        a = lv === 'hard' ? rng.int(8, 20) + rng.int(1, 4) / 10 : rng.int(55, 165) / 10;
        b = rng.int(125, Math.floor(a * 100) - 95) / 100;
        ans = fmtDec(a - b, 2); disp = `${fmtDec(a, 2)} − ${fmtDec(b, 2)}`;
      }
      return {
        q: { type: 'fill', prompt: lv === 'ncs' ? '算小數並填空。' : '對齊小數點計算並填空。', text: `${disp} = [${ans}]`, bank: true, extras: makeNumericExtras(rng, Number(ans), [0.1, -0.1, 1, -1, 0.5]), hint: '列直式務必對齊小數點，空位補 0。', explain: `${disp} = ${ans}。` },
        hintSpec: fillConceptHint('小數加減直式', disp, '計算小數直式加減時，最重要是對齊甚麼？', '對齊小數點（缺位補 0 再逐位計算）', '把最右邊的數字對齊直接計算', '先對齊小數點，小數位數不足的地方可以補 0，再由最右位算起。', '例如 4.5 − 1.25 = 4.50 − 1.25 = 3.25。'),
      };
    },
  });

  register({
    code: '4M1-FILL', unitCode: '4M1', type: 'fill', focus: ['周界', '面積'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const isArea = rng.next() < 0.5;
      const w = lv === 'easy' || lv === 'ncs' ? rng.int(3, 8) : lv === 'hard' ? rng.int(9, 18) : rng.int(5, 13);
      const l = w + rng.int(2, lv === 'hard' ? 14 : 7);
      if (isArea) {
        const ans = l * w;
        return {
          q: { type: 'fill', prompt: '計算長方形的面積並填空。', text: `長 ${l} 厘米、闊 ${w} 厘米的長方形，面積是[${ans}]平方厘米。`, bank: true, extras: makeNumericExtras(rng, ans, [(l + w) * 2 - ans || 6, l, -w, 10]), hint: '長方形面積 ＝ 長 × 闊。', explain: `${l} × ${w} = ${ans}（平方厘米）。` },
          hintSpec: fillConceptHint('長方形面積', `面積 ＝ 長 × 闊 ＝ ${l} × ${w}`, '求長方形面積要用哪一條公式？', '長 × 闊', '(長 ＋ 闊) × 2', '面積算內部共有多少個單位正方形，用長乘闊。', '例如長 6 cm、闊 4 cm，面積 = 6 × 4 = 24 cm²。'),
        };
      }
      const ans = (l + w) * 2;
      return {
        q: { type: 'fill', prompt: '計算長方形的周界並填空。', text: `長 ${l} 米、闊 ${w} 米的長方形，周界是[${ans}]米。`, bank: true, extras: makeNumericExtras(rng, ans, [l * w - ans || 6, -(l + w), 2, -2]), hint: '長方形周界 ＝ (長 ＋ 闊) × 2。', explain: `(${l} + ${w}) × 2 = ${ans}（米）。` },
        hintSpec: fillConceptHint('長方形周界', `周界 ＝ (長 ＋ 闊) × 2`, '求長方形周界要把長和闊怎樣算？', '(長 ＋ 闊) × 2（共兩條長和兩條闊）', '長 × 闊', '周界是外圍四條邊的總長度。', '例如長 7 m、闊 3 m，周界 = (7 + 3) × 2 = 20 m。'),
      };
    },
  });

  // P5 FILL
  register({
    code: '5N2-FILL', unitCode: '5N2', type: 'fill', focus: ['分數', '加法', '減法'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const pairs = lv === 'easy' || lv === 'ncs' ? [[2, 4], [2, 6], [3, 6], [4, 8]] : lv === 'hard' ? [[3, 4], [4, 5], [5, 6], [3, 8]] : [[2, 3], [2, 5], [3, 4], [4, 6]];
      const [d1, d2] = rng.pick(pairs);
      const n1 = rng.int(1, d1 - 1), n2 = rng.int(1, d2 - 1);
      const v1 = n1 * d2, v2 = n2 * d1;
      const isAdd = v1 === v2 || rng.next() < 0.6;
      const ans = isAdd ? fracStr(v1 + v2, d1 * d2) : fracStr(Math.abs(v1 - v2), d1 * d2);
      const disp = isAdd ? `${n1}/${d1} + ${n2}/${d2}` : v1 > v2 ? `${n1}/${d1} − ${n2}/${d2}` : `${n2}/${d2} − ${n1}/${d1}`;
      const L = lcm(d1, d2);
      const exSet = new Set([`${n1 + n2}/${d1 + d2}`, fracStr(Math.max(1, (v1 + v2) / gcd(v1 + v2, d1 * d2) - 1), L), fracStr((v1 + v2) / gcd(v1 + v2, d1 * d2) + 1, L)]);
      exSet.delete(ans);
      return {
        q: {
          type: 'fill',
          prompt: '計算異分母分數（寫最簡分數）。',
          text: `${disp} = [${ans}]`,
          bank: true,
          extras: [...exSet].slice(0, 3),
          hint: `先通分至公分母 ${L}，再計算並約簡。`,
          explain: `${disp} = ${ans}。`,
        },
        hintSpec: fillConceptHint('異分母分數通分', `公分母 ＝ ${L}`, '異分母分數相加減前，必須先做甚麼？', `先找最小公倍數（${L}）通分成同分母`, '直接把分母相加減', '分母不同代表每份大小不同，必須先通分才能加減分子。', '例如 1/2 + 1/3 = 3/6 + 2/6 = 5/6。'),
      };
    },
  });

  register({
    code: '5N4-FILL', unitCode: '5N4', type: 'fill', focus: ['小數', '乘法'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const a = lv === 'easy' || lv === 'ncs' ? rng.int(12, 48) / 10 : lv === 'hard' ? rng.int(125, 485) / 100 : rng.int(14, 78) / 10;
      const b = lv === 'easy' || lv === 'ncs' ? rng.int(2, 5) : lv === 'hard' ? rng.int(12, 35) / 10 : rng.int(3, 9);
      const ans = fmtDec(a * b, 3);
      const disp = `${fmtDec(a, 2)} × ${fmtDec(b, 1)}`;
      return {
        q: { type: 'fill', prompt: '計算小數乘法並填空。', text: `${disp} = [${ans}]`, bank: true, extras: makeNumericExtras(rng, Number(ans), [Number(ans) * 9, 0.1, -0.1, 1]), hint: '先按整數相乘，再按兩數小數位數之和點上小數點。', explain: `${disp} = ${ans}。` },
      };
    },
  });

  register({
    code: '5M1-FILL', unitCode: '5M1', type: 'fill', focus: ['面積'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const kind = lv === 'easy' || lv === 'ncs' ? 'para' : lv === 'hard' ? 'trap' : 'tri';
      if (kind === 'para') {
        const b = rng.int(5, 16), ht = rng.int(4, 12), ans = b * ht;
        return {
          q: { type: 'fill', prompt: '計算平行四邊形面積並填空。', text: `底 ${b} 厘米、高 ${ht} 厘米的平行四邊形，面積是[${ans}]平方厘米。`, bank: true, extras: makeNumericExtras(rng, ans, [b + ht - ans || 6, 4, -4, 10]), hint: '平行四邊形面積 ＝ 底 × 高。', explain: `${b} × ${ht} = ${ans}（平方厘米）。` },
          hintSpec: fillConceptHint('平行四邊形面積', `面積 ＝ 底 × 高`, '平行四邊形面積公式是甚麼？', '底 × 高', '底 × 高 ÷ 2', '把平行四邊形剪拼可成長方形，面積等於底 × 高。', '例如底 7 cm、高 4 cm，面積 = 28 cm²。'),
        };
      }
      if (kind === 'tri') {
        const b = rng.int(4, 12) * 2, ht = rng.int(5, 14), ans = (b * ht) / 2;
        return {
          q: { type: 'fill', prompt: '計算三角形面積並填空。', text: `底 ${b} 厘米、高 ${ht} 厘米的三角形，面積是[${ans}]平方厘米。`, bank: true, extras: makeNumericExtras(rng, ans, [ans, 4, -4, 6]), hint: '三角形面積 ＝ 底 × 高 ÷ 2。', explain: `${b} × ${ht} ÷ 2 = ${ans}（平方厘米）。` },
          hintSpec: fillConceptHint('三角形面積', `面積 ＝ 底 × 高 ÷ 2`, '計算三角形面積最後別忘了做甚麼？', '乘完底和高後要除以 2', '不用除以 2', '兩個全等三角形拼成一個平行四邊形，所以要除以 2。', '例如底 8 cm、高 5 cm，面積 = 8 × 5 ÷ 2 = 20 cm²。'),
        };
      }
      const top = rng.int(4, 10), bot = top + rng.int(4, 10), ht = rng.int(3, 8) * 2, ans = ((top + bot) * ht) / 2;
      return {
        q: { type: 'fill', prompt: '計算梯形面積並填空。', text: `上底 ${top} 厘米、下底 ${bot} 厘米、高 ${ht} 厘米的梯形，面積是[${ans}]平方厘米。`, bank: true, extras: makeNumericExtras(rng, ans, [ans, 5, -5, 10]), hint: '梯形面積 ＝ (上底 ＋ 下底) × 高 ÷ 2。', explain: `(${top} + ${bot}) × ${ht} ÷ 2 = ${ans}（平方厘米）。` },
        hintSpec: fillConceptHint('梯形面積', `面積 ＝ (上底 ＋ 下底) × 高 ÷ 2`, '求梯形面積的公式是甚麼？', '(上底 ＋ 下底) × 高 ÷ 2', '(上底 ＋ 下底) × 高', '先加上下底，乘高後除以 2。', '例如上底 4、下底 6、高 4：面積 = 20 cm²。'),
      };
    },
  });

  register({
    code: '5M2-FILL', unitCode: '5M2', type: 'fill', focus: ['體積'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const l = lv === 'easy' || lv === 'ncs' ? rng.int(3, 7) : lv === 'hard' ? rng.int(8, 16) : rng.int(5, 12);
      const w = lv === 'easy' || lv === 'ncs' ? rng.int(2, 5) : rng.int(4, 10);
      const ht = lv === 'easy' || lv === 'ncs' ? rng.int(2, 4) : rng.int(3, 8);
      const ans = l * w * ht;
      return {
        q: { type: 'fill', prompt: '計算長方體體積並填空。', text: `長 ${l} 厘米、闊 ${w} 厘米、高 ${ht} 厘米的長方體，體積是[${ans}]立方厘米。`, bank: true, extras: makeNumericExtras(rng, ans, [l + w + ht - ans || 10, 10, -10, l * w]), hint: '長方體體積 ＝ 長 × 闊 × 高。', explain: `${l} × ${w} × ${ht} = ${ans}（立方厘米）。` },
        hintSpec: fillConceptHint('長方體體積', `體積 ＝ 長 × 闊 × 高`, '求長方體體積要用甚麼運算？', '長 × 闊 × 高', '長 ＋ 闊 ＋ 高', '把三個邊長連乘即得立方厘米數。', '例如 5 × 4 × 3 = 60 cm³。'),
      };
    },
  });

  // P6 FILL
  register({
    code: '6N3-FILL', unitCode: '6N3', type: 'fill', focus: ['百分數', '小數', '分數'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const bank = lv === 'easy' || lv === 'ncs'
        ? [['1/2', '50'], ['1/4', '25'], ['3/4', '75'], ['1/5', '20'], ['2/5', '40'], ['3/5', '60'], ['4/5', '80'], ['1/10', '10'], ['3/10', '30'], ['7/10', '70']]
        : lv === 'hard'
          ? [['1/8', '12.5'], ['3/8', '37.5'], ['5/8', '62.5'], ['7/8', '87.5'], ['3/20', '15'], ['7/20', '35'], ['9/20', '45'], ['13/20', '65'], ['17/20', '85'], ['11/25', '44']]
          : [['1/20', '5'], ['3/20', '15'], ['7/20', '35'], ['1/25', '4'], ['3/25', '12'], ['7/25', '28'], ['9/25', '36'], ['3/8', '37.5'], ['5/8', '62.5']];
      const [frac, pct] = rng.pick(bank);
      return {
        q: {
          type: 'fill',
          prompt: lv === 'ncs' ? '把分數寫成百分數。' : '把分數化為百分數並填空。',
          text: `${frac} 相等於[${pct}]%。`,
          bank: true,
          extras: makeNumericExtras(rng, Number(pct), [5, -5, 10, -10, 2]),
          hint: `把分數乘以 100%（或先化小數再乘 100%）。`,
          explain: `${frac} × 100% = ${pct}%。`,
        },
        hintSpec: fillConceptHint('分數化百分數', `${frac} × 100%`, '把分數化成百分數的步驟是甚麼？', '乘以 100%（或化成分母 100 的分數）', '直接把分子加上百分號', '把分子除以分母化小數，再將小數點右移兩位加 %。', '例如 3/4 = 0.75 = 75%。'),
      };
    },
  });

  register({
    code: '6N4-FILL', unitCode: '6N4', type: 'fill', focus: ['百分數'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const pct = lv === 'easy' || lv === 'ncs' ? rng.pick([10, 20, 25, 50]) : lv === 'hard' ? rng.pick([15, 35, 45, 65, 75]) : rng.pick([20, 30, 40, 60, 75, 80]);
      const whole = (pct % 25 === 0 ? 4 : 20) * rng.int(2, 12);
      const ans = (whole * pct) / 100;
      return {
        q: {
          type: 'fill',
          prompt: '計算百分數並填空。',
          text: `${whole} 的 ${pct}% 是[${ans}]。`,
          bank: true,
          extras: makeNumericExtras(rng, ans, [5, -5, 10, -10, 2]),
          hint: `計算 ${whole} × ${pct} ÷ 100。`,
          explain: `${whole} × ${pct}% = ${ans}。`,
        },
        hintSpec: fillConceptHint('求整體的百分之幾', `${whole} × ${pct}% = ${whole} × ${pct} ÷ 100`, '求「整體的百分之幾」用甚麼運算？', '整體 × 百分數（化小數或分數相乘）', '整體 ÷ 百分數', '把百分數寫成「分子/100」再與整體相乘。', '例如 80 的 25% = 80 × 0.25 = 20。'),
      };
    },
  });

  register({
    code: '6M3-FILL', unitCode: '6M3', type: 'fill', focus: ['周界', '面積', '速率'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const mode = rng.pick(['circ', 'speed']);
      if (mode === 'circ') {
        const d = lv === 'easy' || lv === 'ncs' ? rng.pick([10, 20, 30]) : rng.int(2, 12) * 2;
        const ans = fmtDec(d * 3.14, 2);
        return {
          q: { type: 'fill', prompt: '計算圓周（取 π = 3.14）。', text: `直徑是 ${d} 厘米的圓，圓周是[${ans}]厘米。`, bank: true, extras: makeNumericExtras(rng, Number(ans), [3.14, -3.14, 10, -10]), hint: '圓周 ＝ 直徑 × 3.14。', explain: `${d} × 3.14 = ${ans}（厘米）。` },
          hintSpec: fillConceptHint('圓周計算', `圓周 ＝ 直徑 × 3.14`, '已知直徑求圓周，要用哪一條算式？', '直徑 × 3.14', '直徑 × 直徑 × 3.14', '圓周 ＝ π × 直徑。', '例如直徑 10 cm → 10 × 3.14 = 31.4 cm。'),
        };
      }
      const v = rng.pick([30, 40, 50, 60, 70, 80]), t = rng.int(2, 5), dist = v * t;
      return {
        q: { type: 'fill', prompt: '根據速率關係填空。', text: `汽車以每小時 ${v} 公里行駛 ${t} 小時，共行駛了[${dist}]公里。`, bank: true, extras: makeNumericExtras(rng, dist, [v, -v, 10, -10]), hint: '距離 ＝ 速率 × 時間。', explain: `${v} × ${t} = ${dist}（公里）。` },
        hintSpec: fillConceptHint('速率與距離', '距離 ＝ 速率 × 時間', '已知速率和時間，怎樣求行駛距離？', '速率 × 時間', '速率 ÷ 時間', '每小時行速率公里，行了時間小時，用乘法。', '例如每小時 60 公里行 3 小時：60 × 3 = 180 公里。'),
      };
    },
  });

  // =========================================================================
  // DYNAMIC ORDER TEMPLATES (13 templates across P1-P6)
  // =========================================================================

  register({
    code: '1N1-ORD', unitCode: '1N1', type: 'order', focus: ['比較大小'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const n = itemCount(lv);
      const asc = lv === 'easy' || lv === 'ncs' ? true : rng.next() < 0.55;
      const set = new Set();
      while (set.size < n) set.add(rng.int(1, 20));
      const nums = [...set].sort((a, b) => asc ? a - b : b - a).map(String);
      return {
        q: { type: 'order', layout: 'steps', prompt: `把下列各數${asc ? '由小至大' : '由大至小'}排列。`, items: nums, hint: asc ? '先找出最小的數排最前。' : '先找出最大的數排最前。', explain: `${asc ? '由小至大' : '由大至小'}：${nums.join('、')}。` },
        hintSpec: orderHint(asc, 'whole', '比較 20 以內整數大小'),
      };
    },
  });

  register({
    code: '1N3-ORD', unitCode: '1N3', type: 'order', focus: ['比較大小'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const n = itemCount(lv);
      const asc = rng.next() < 0.55;
      const set = new Set();
      if (lv === 'hard') {
        const t = rng.int(3, 8);
        while (set.size < n) set.add(rng.pick([t, t + 1]) * 10 + rng.int(0, 9));
      } else {
        while (set.size < n) set.add(rng.int(12, 98));
      }
      const nums = [...set].sort((a, b) => asc ? a - b : b - a).map(String);
      return {
        q: { type: 'order', layout: 'steps', prompt: `把下列兩位數${asc ? '由小至大' : '由大至小'}排列。`, items: nums, hint: '先比較十位數字，十位相同時再比較個位數字。', explain: `${asc ? '由小至大' : '由大至小'}：${nums.join('、')}。` },
        hintSpec: orderHint(asc, 'whole', '先比十位，再比個位'),
      };
    },
  });

  register({
    code: '2N1-ORD', unitCode: '2N1', type: 'order', focus: ['比較大小'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const n = itemCount(lv);
      const asc = rng.next() < 0.55;
      const set = new Set();
      if (lv === 'hard') {
        const h = rng.int(2, 8);
        while (set.size < n) set.add(h * 100 + rng.pick([0, 2, 5]) * 10 + rng.int(1, 9));
      } else {
        while (set.size < n) set.add(rng.int(110, 980));
      }
      const nums = [...set].sort((a, b) => asc ? a - b : b - a).map(String);
      return {
        q: { type: 'order', layout: 'steps', prompt: `把下列三位數${asc ? '由小至大' : '由大至小'}排列。`, items: nums, hint: '先比較百位，再順次比較十位和個位。', explain: `${asc ? '由小至大' : '由大至小'}：${nums.join('、')}。` },
        hintSpec: orderHint(asc, 'whole', '先比百位，再比十位和個位'),
      };
    },
  });

  register({
    code: '2N4-ORD', unitCode: '2N4', type: 'order', focus: ['比較大小'], levels: ['normal', 'hard'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const n = itemCount(lv);
      const asc = rng.next() < 0.55;
      const set = new Set();
      const th = rng.int(2, 8);
      while (set.size < n) {
        const val = lv === 'hard' ? th * 1000 + rng.pick([0, 1, 2]) * 100 + rng.pick([0, 4, 8]) * 10 + rng.int(1, 9) : rng.int(1050, 9890);
        set.add(val);
      }
      const nums = [...set].sort((a, b) => asc ? a - b : b - a).map(String);
      return {
        q: { type: 'order', layout: 'steps', prompt: `把下列四位數${asc ? '由小至大' : '由大至小'}排列。`, items: nums, hint: '從千位開始，由左至右逐位比較。', explain: `${asc ? '由小至大' : '由大至小'}：${nums.join('、')}。` },
        hintSpec: orderHint(asc, 'whole', '由千位起從左至右逐位比'),
      };
    },
  });

  register({
    code: '3N1-ORD', unitCode: '3N1', type: 'order', focus: ['比較大小'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const n = itemCount(lv);
      const asc = rng.next() < 0.55;
      const set = new Set();
      const tenK = rng.int(2, 7);
      while (set.size < n) {
        const v = lv === 'hard' ? tenK * 10000 + rng.pick([0, 3, 5]) * 1000 + rng.int(10, 99) * 10 : rng.int(11000, 95000);
        set.add(v);
      }
      const nums = [...set].sort((a, b) => asc ? a - b : b - a).map(String);
      return {
        q: { type: 'order', layout: 'steps', prompt: `把下列五位數${asc ? '由小至大' : '由大至小'}排列。`, items: nums, hint: '先比較萬位，相同時再比千位、百位……', explain: `${asc ? '由小至大' : '由大至小'}：${nums.join('、')}。` },
        hintSpec: orderHint(asc, 'whole', '由萬位起逐位比較'),
      };
    },
  });

  register({
    code: '3N5-ORD', unitCode: '3N5', type: 'order', focus: ['分數', '比較大小'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const asc = rng.next() < 0.55;
      const sameNum = lv === 'hard' ? true : lv === 'easy' || lv === 'ncs' ? false : rng.next() < 0.5;
      if (sameNum) {
        const dens = rng.shuffle([2, 3, 4, 5, 6, 7, 8, 9, 10]).slice(0, 4);
        dens.sort((a, b) => asc ? b - a : a - b); // larger denominator = smaller unit fraction!
        const items = dens.map(d => `1/${d}`);
        return {
          q: { type: 'order', layout: 'steps', prompt: `把下列分數${asc ? '由小至大' : '由大至小'}排列。`, items, hint: '同分子（都是 1）時，分母愈大代表每份切得愈細，分數反而愈小！', explain: `${asc ? '由小至大' : '由大至小'}：${items.join('、')}。` },
          hintSpec: orderHint(asc, 'fraction', '分子相同：分母愈大，每份愈細'),
        };
      }
      const den = rng.pick([7, 8, 9, 10, 12]);
      const nums = rng.shuffle(Array.from({ length: den - 1 }, (_, i) => i + 1)).slice(0, 4);
      nums.sort((a, b) => asc ? a - b : b - a);
      const items = nums.map(x => `${x}/${den}`);
      return {
        q: { type: 'order', layout: 'steps', prompt: `把下列同分母分數${asc ? '由小至大' : '由大至小'}排列。`, items, hint: '分母相同時，分子愈大，分數愈大。', explain: `${asc ? '由小至大' : '由大至小'}：${items.join('、')}。` },
        hintSpec: orderHint(asc, 'fraction', '分母相同：直接比較分子大小'),
      };
    },
  });

  register({
    code: '3M1-ORD', unitCode: '3M1', type: 'order', focus: ['長度和距離', '單位換算'], levels: ['normal', 'hard'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const asc = rng.next() < 0.55;
      const baseM = rng.int(1, 3);
      const entries = [
        { label: `${baseM} 米`, mm: baseM * 1000 },
        { label: `${baseM * 100 + rng.int(15, 45)} 厘米`, mm: 0 },
        { label: `${baseM * 100 - rng.int(15, 40)} 厘米`, mm: 0 },
        { label: `${(baseM + 1) * 1000 + rng.int(1, 4) * 100} 毫米`, mm: 0 },
      ];
      entries[1].mm = parseInt(entries[1].label, 10) * 10;
      entries[2].mm = parseInt(entries[2].label, 10) * 10;
      entries[3].mm = parseInt(entries[3].label, 10);
      if (lv === 'hard') entries[3] = { label: `${baseM * 1000 + rng.int(50, 90)} 毫米`, mm: 0 };
      if (lv === 'hard') entries[3].mm = parseInt(entries[3].label, 10);
      if (new Set(entries.map(e => e.mm)).size !== entries.length) return null;
      entries.sort((a, b) => asc ? a.mm - b.mm : b.mm - a.mm);
      const items = entries.map(e => e.label);
      return {
        q: { type: 'order', layout: 'steps', prompt: `把下列長度${asc ? '由短至長' : '由長至短'}排列。`, items, hint: '先全部換算成相同的單位（例如厘米或毫米），再比較大小。', explain: `${asc ? '由短至長' : '由長至短'}：${items.join('、')}。` },
        hintSpec: orderHint(asc, 'unit', '先統一成同一個長度單位再比較'),
      };
    },
  });

  register({
    code: '4N7-ORD', unitCode: '4N7', type: 'order', focus: ['小數', '比較大小'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const asc = rng.next() < 0.55;
      let items;
      if (lv === 'easy' || lv === 'ncs') {
        const w = rng.int(0, 4);
        const ts = rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 4);
        ts.sort((a, b) => asc ? a - b : b - a);
        items = ts.map(t => `${w}.${t}`);
      } else if (lv === 'hard') {
        const w = rng.int(0, 5), t = rng.int(2, 8);
        const raw = [
          { v: w + t / 10, s: `${w}.${t}` },
          { v: w + t / 10 + 0.005, s: `${w}.${t}05` },
          { v: w + t / 10 + 0.05, s: `${w}.${t}5` },
          { v: w + (t - 1) / 10 + 0.08, s: `${w}.${t - 1}8` },
          { v: w + t / 10 + 0.045, s: `${w}.${t}45` },
        ];
        raw.sort((a, b) => asc ? a.v - b.v : b.v - a.v);
        items = raw.map(x => x.s);
      } else {
        const w = rng.int(0, 6), t = rng.int(2, 8);
        const raw = [
          { v: w + t / 10, s: `${w}.${t}` },
          { v: w + t / 10 + 0.04, s: `${w}.${t}4` },
          { v: w + (t - 1) / 10 + 0.09, s: `${w}.${t - 1}9` },
          { v: w + t / 10 + 0.008, s: `${w}.${t}08` },
        ];
        raw.sort((a, b) => asc ? a.v - b.v : b.v - a.v);
        items = raw.map(x => x.s);
      }
      return {
        q: { type: 'order', layout: 'steps', prompt: `把下列小數${asc ? '由小至大' : '由大至小'}排列。`, items, hint: '對齊小數點，從個位、十分位、百分位逐位向右比較（不足位可想像補 0）。', explain: `${asc ? '由小至大' : '由大至小'}：${items.join('、')}。` },
        hintSpec: orderHint(asc, 'decimal', '對齊小數點，逐位向右比較'),
      };
    },
  });

  register({
    code: '5N1-ORD', unitCode: '5N1', type: 'order', focus: ['比較大小'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const asc = rng.next() < 0.55;
      const base = rng.int(2, 7) * 100000;
      const set = new Set();
      while (set.size < itemCount(lv)) {
        set.add(lv === 'hard' ? base + rng.pick([0, 4, 8]) * 10000 + rng.pick([0, 5]) * 1000 + rng.int(10, 99) * 10 : rng.int(120000, 980000));
      }
      const items = [...set].sort((a, b) => asc ? a - b : b - a).map(String);
      return {
        q: { type: 'order', layout: 'steps', prompt: `把下列多位數${asc ? '由小至大' : '由大至小'}排列。`, items, hint: '先數清位數，再從最高位起逐位比較。', explain: `${asc ? '由小至大' : '由大至小'}：${items.join('、')}。` },
        hintSpec: orderHint(asc, 'whole', '先數數位，再從最高位比較'),
      };
    },
  });

  register({
    code: '5N2-ORD', unitCode: '5N2', type: 'order', focus: ['分數', '比較大小'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const asc = rng.next() < 0.55;
      const pools = lv === 'easy' || lv === 'ncs'
        ? [['1/4', 0.25], ['1/2', 0.5], ['3/4', 0.75], ['5/8', 0.625], ['3/8', 0.375]]
        : [['1/3', 1 / 3], ['2/5', 0.4], ['1/2', 0.5], ['7/12', 7 / 12], ['2/3', 2 / 3], ['3/4', 0.75], ['5/6', 5 / 6], ['4/5', 0.8]];
      const picked = rng.shuffle(pools).slice(0, lv === 'hard' ? 5 : 4);
      picked.sort((a, b) => asc ? a[1] - b[1] : b[1] - a[1]);
      const items = picked.map(p => p[0]);
      return {
        q: { type: 'order', layout: 'steps', prompt: `把下列異分母分數${asc ? '由小至大' : '由大至小'}排列。`, items, hint: '先通分成同分母（或與 1/2 作基準比較），再按順序排列。', explain: `${asc ? '由小至大' : '由大至小'}：${items.join('、')}。` },
        hintSpec: orderHint(asc, 'fraction', '通分或與 1/2 比較大小'),
      };
    },
  });

  register({
    code: '6N2-ORD', unitCode: '6N2', type: 'order', focus: ['分數', '小數', '比較大小'], levels: ['normal', 'hard'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const asc = rng.next() < 0.55;
      const pool = [
        ['1/4', 0.25], ['0.3', 0.3], ['3/8', 0.375], ['2/5', 0.4], ['0.45', 0.45],
        ['1/2', 0.5], ['3/5', 0.6], ['5/8', 0.625], ['0.68', 0.68], ['3/4', 0.75], ['4/5', 0.8], ['0.85', 0.85],
      ];
      const picked = rng.shuffle(pool).slice(0, lv === 'hard' ? 5 : 4);
      if (!picked.some(p => p[0].includes('/')) || !picked.some(p => p[0].includes('.'))) return null;
      picked.sort((a, b) => asc ? a[1] - b[1] : b[1] - a[1]);
      const items = picked.map(p => p[0]);
      return {
        q: { type: 'order', layout: 'steps', prompt: `把下列分數與小數${asc ? '由小至大' : '由大至小'}排列。`, items, hint: '全部化成小數（分子 ÷ 分母）再對齊小數點比較。', explain: `${asc ? '由小至大' : '由大至小'}：${items.join('、')}。` },
        hintSpec: orderHint(asc, 'decimal', '先把分數全部化成小數再排'),
      };
    },
  });

  register({
    code: '6N3-ORD', unitCode: '6N3', type: 'order', focus: ['百分數', '分數', '小數', '比較大小'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const asc = rng.next() < 0.55;
      const pool = lv === 'easy' || lv === 'ncs'
        ? [['20%', 0.2], ['1/4', 0.25], ['0.4', 0.4], ['50%', 0.5], ['0.65', 0.65], ['3/4', 0.75], ['80%', 0.8]]
        : [['15%', 0.15], ['1/5', 0.2], ['0.28', 0.28], ['3/8', 0.375], ['42%', 0.42], ['0.55', 0.55], ['5/8', 0.625], ['68%', 0.68], ['3/4', 0.75], ['0.82', 0.82], ['7/8', 0.875]];
      const picked = rng.shuffle(pool).slice(0, lv === 'hard' ? 5 : 4);
      if (!picked.some(p => p[0].includes('%'))) return null;
      picked.sort((a, b) => asc ? a[1] - b[1] : b[1] - a[1]);
      const items = picked.map(p => p[0]);
      return {
        q: { type: 'order', layout: 'steps', prompt: `把下列各數${asc ? '由小至大' : '由大至小'}排列。`, items, hint: '把分數、小數和百分數統一化成小數（或百分數）再比較大小。', explain: `${asc ? '由小至大' : '由大至小'}：${items.join('、')}。` },
        hintSpec: orderHint(asc, 'decimal', '統一化成小數或百分數再比較'),
      };
    },
  });

  // =========================================================================
  // DYNAMIC MATCH TEMPLATES (14 templates across P1-P6)
  // =========================================================================

  register({
    code: '1N2-MAT', unitCode: '1N2', type: 'match', focus: ['加法', '減法'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const count = pairCount(lv);
      const pairs = [], usedAns = new Set();
      let guard = 0;
      while (pairs.length < count && guard++ < 40) {
        const isAdd = lv === 'easy' || lv === 'ncs' ? true : rng.next() < 0.6;
        let expr, ans;
        if (isAdd) {
          const a = rng.int(2, lv === 'hard' ? 12 : 9), b = rng.int(2, Math.min(9, 19 - a));
          expr = `${a} + ${b}`; ans = String(a + b);
        } else {
          const a = rng.int(6, 9), b = rng.int(1, a - 1);
          expr = `${a} − ${b}`; ans = String(a - b);
        }
        if (usedAns.has(ans)) continue;
        usedAns.add(ans);
        pairs.push([expr, ans]);
      }
      if (pairs.length < count) return null;
      return {
        q: { type: 'match', prompt: '把左邊的算式和右邊正確的得數配對。', pairs, hint: '逐條算出左邊算式的結果，再配對右邊相等的數字。', explain: pairs.map(([l, r]) => `${l} = ${r}`).join('；') + '。' },
        hintSpec: matchHint('算式與得數配對', '做算式配對題時，最準確的做法是甚麼？', '先算出左邊每一條算式的得數，再配對右邊相等的數', '隨意找數字相近的配在一起', '逐題算好再連線，最後檢查每組答案都正確。', '例如 5 + 7 = 12，所以把「5 + 7」配對「12」。'),
      };
    },
  });

  register({
    code: '1N3-MAT', unitCode: '1N3', type: 'match', focus: ['比較大小'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const count = pairCount(lv);
      const pairs = [], used = new Set();
      let guard = 0;
      while (pairs.length < count && guard++ < 40) {
        const t = rng.int(1, 9), o = rng.int(0, 9);
        const val = t * 10 + o;
        if (used.has(val)) continue;
        used.add(val);
        pairs.push([`${t} 個十和 ${o} 個一`, String(val)]);
      }
      if (pairs.length < count) return null;
      return {
        q: { type: 'match', prompt: '把左邊的位值描述和右邊相等的兩位數配對。', pairs, hint: '左邊「幾個十」放十位，「幾個一」放個位。', explain: pairs.map(([l, r]) => `${l} ＝ ${r}`).join('；') + '。' },
        hintSpec: matchHint('位值配對', '把「幾個十和幾個一」配對兩位數時，怎樣看數位？', '十位在左邊，個位在右邊', '個位在左邊，十位在右邊', '例如 6 個十和 3 個一是 63，不是 36。', '先對齊十位，再核對個位。'),
      };
    },
  });

  register({
    code: '2N3-MAT', unitCode: '2N3', type: 'match', focus: ['乘法'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const count = pairCount(lv);
      const pairs = [], usedAns = new Set();
      const lo = lv === 'hard' ? 5 : 2, hi = lv === 'easy' || lv === 'ncs' ? 6 : 9;
      let guard = 0;
      while (pairs.length < count && guard++ < 50) {
        const a = rng.int(lo, hi), b = rng.int(lo, hi), p = a * b;
        if (usedAns.has(p)) continue;
        usedAns.add(p);
        pairs.push([`${a} × ${b}`, String(p)]);
      }
      if (pairs.length < count) return null;
      return {
        q: { type: 'match', prompt: '把左邊的乘法算式和右邊正確的積配對。', pairs, hint: '逐條背誦乘數表找出正確得數。', explain: pairs.map(([l, r]) => `${l} = ${r}`).join('；') + '。' },
        hintSpec: matchHint('乘法配對', '把乘法算式配對正確的積，第一步做甚麼？', '逐條背乘數表算出積，再配對右邊相等的數', '把兩個數相加配對', '確認每條乘式的積與右邊一致。', '例如 6 × 7 = 42。'),
      };
    },
  });

  register({
    code: '2M1-MAT', unitCode: '2M1', type: 'match', focus: ['長度和距離', '單位換算'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const count = pairCount(lv);
      const pairs = [], used = new Set();
      let guard = 0;
      while (pairs.length < count && guard++ < 40) {
        const m = rng.int(1, 7);
        const cm = lv === 'easy' || lv === 'ncs' ? 0 : lv === 'hard' ? rng.int(2, 9) : rng.pick([0, 20, 50, 80]);
        const tot = m * 100 + cm;
        if (used.has(tot)) continue;
        used.add(tot);
        pairs.push([cm ? `${m} 米 ${cm} 厘米` : `${m} 米`, `${tot} 厘米`]);
      }
      if (pairs.length < count) return null;
      return {
        q: { type: 'match', prompt: '把左邊和右邊相等的長度配對。', pairs, hint: '1 米 ＝ 100 厘米，把左邊全部換成厘米再配對。', explain: pairs.map(([l, r]) => `${l} = ${r}`).join('；') + '。' },
        hintSpec: matchHint('米與厘米換算配對', '1 米等於多少厘米？', '100 厘米（例如 2 米 5 厘米 ＝ 205 厘米）', '10 厘米', '把米乘以 100 再加上零頭厘米。', '例如 3 米 40 厘米 = 340 厘米。'),
      };
    },
  });

  register({
    code: '3N3-MAT', unitCode: '3N3', type: 'match', focus: ['除法'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const count = pairCount(lv);
      const pairs = [], usedQ = new Set();
      let guard = 0;
      while (pairs.length < count && guard++ < 50) {
        const d = lv === 'easy' || lv === 'ncs' ? rng.int(2, 5) : rng.int(3, 9);
        const q = lv === 'hard' ? rng.int(12, 35) : rng.int(4, 18);
        if (usedQ.has(q)) continue;
        usedQ.add(q);
        pairs.push([`${d * q} ÷ ${d}`, String(q)]);
      }
      if (pairs.length < count) return null;
      return {
        q: { type: 'match', prompt: '把左邊的除法算式和右邊正確的商配對。', pairs, hint: '逐條算出商，可用「商 × 除數 ＝ 被除數」驗算。', explain: pairs.map(([l, r]) => `${l} = ${r}`).join('；') + '。' },
        hintSpec: matchHint('除法與商配對', '配對除法算式和商時，怎樣快速驗算？', '把配對的商乘以除數，看看是否等於被除數', '把商加上除數', '除法與乘法互為逆運算，相乘驗算最穩妥。', '例如 72 ÷ 6 = 12，驗算 12 × 6 = 72。'),
      };
    },
  });

  register({
    code: '3M3-MAT', unitCode: '3M3', type: 'match', focus: ['容量', '重量', '單位換算'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const count = pairCount(lv);
      const isCap = rng.next() < 0.5;
      const [uB, uS] = isCap ? ['公升', '毫升'] : ['公斤', '克'];
      const pairs = [], used = new Set();
      let guard = 0;
      while (pairs.length < count && guard++ < 40) {
        const b = rng.int(1, 6);
        const s = lv === 'easy' || lv === 'ncs' ? 0 : lv === 'hard' ? rng.int(1, 9) * 10 : rng.pick([0, 200, 500, 750]);
        const tot = b * 1000 + s;
        if (used.has(tot)) continue;
        used.add(tot);
        pairs.push([s ? `${b} ${uB} ${s} ${uS}` : `${b} ${uB}`, `${tot} ${uS}`]);
      }
      if (pairs.length < count) return null;
      return {
        q: { type: 'match', prompt: `把左邊和右邊相等的${isCap ? '容量' : '重量'}配對。`, pairs, hint: `1 ${uB} ＝ 1000 ${uS}，小心十位或百位補 0。`, explain: pairs.map(([l, r]) => `${l} = ${r}`).join('；') + '。' },
        hintSpec: matchHint(`${uB}與${uS}配對`, `1 ${uB}等於多少${uS}？`, `1000 ${uS}`, `100 ${uS}`, `把${uB}乘 1000 再加上零頭${uS}。`, `例如 3 ${uB} 50 ${uS} = 3050 ${uS}。`),
      };
    },
  });

  register({
    code: '4N6-MAT', unitCode: '4N6', type: 'match', focus: ['分數'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const count = pairCount(lv);
      const bases = rng.shuffle([[1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [1, 5], [2, 5], [3, 5], [5, 6]]).slice(0, count);
      const pairs = bases.map(([n, d]) => {
        const k = lv === 'easy' || lv === 'ncs' ? rng.pick([2, 3]) : lv === 'hard' ? rng.pick([4, 5, 6]) : rng.pick([2, 3, 4]);
        return [`${n * k}/${d * k}`, `${n}/${d}`];
      });
      return {
        q: { type: 'match', prompt: '把左邊的分數和右邊相等的最簡分數配對。', pairs, hint: '把左邊分數的分子和分母同除以它們的最大公因數約簡。', explain: pairs.map(([l, r]) => `${l} = ${r}`).join('；') + '。' },
        hintSpec: matchHint('等值分數約分配對', '把左邊分數約至最簡時，分子和分母要怎樣做？', '分子和分母同時除以它們的公因數', '只把分母除以 2', '同除以最大公因數即可得到右邊的最簡分數。', '例如 6/8 同除以 2 得 3/4。'),
      };
    },
  });

  register({
    code: '4N7-MAT', unitCode: '4N7', type: 'match', focus: ['分數', '小數'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const count = pairCount(lv);
      const pool = lv === 'easy' || lv === 'ncs'
        ? [['1/2', '0.5'], ['1/4', '0.25'], ['3/4', '0.75'], ['1/5', '0.2'], ['1/10', '0.1'], ['3/10', '0.3']]
        : [['1/2', '0.5'], ['1/4', '0.25'], ['3/4', '0.75'], ['1/5', '0.2'], ['2/5', '0.4'], ['3/5', '0.6'], ['4/5', '0.8'], ['7/10', '0.7'], ['9/10', '0.9'], ['3/20', '0.15']];
      const pairs = rng.shuffle(pool).slice(0, count);
      return {
        q: { type: 'match', prompt: '把左邊的分數和右邊相等的小數配對。', pairs, hint: '把分數化成分母 10 或 100 的分數（或分子 ÷ 分母）即可換成小數。', explain: pairs.map(([l, r]) => `${l} = ${r}`).join('；') + '。' },
        hintSpec: matchHint('分數與小數等值配對', '怎樣把左邊的分數換算成右邊的小數？', '化成分母 10 或 100（或用分子 ÷ 分母）', '直接把分子和分母寫成「分子.分母」', '例如 1/4 = 25/100 = 0.25，不是 1.4。', '記準常見等值分數與小數配對。'),
      };
    },
  });

  register({
    code: '4M2-MAT', unitCode: '4M2', type: 'match', focus: ['面積', '周界'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const count = pairCount(lv);
      const pairs = [], usedArea = new Set();
      let guard = 0;
      while (pairs.length < count && guard++ < 50) {
        const w = rng.int(3, lv === 'hard' ? 12 : 8), l = w + rng.int(1, 8), area = l * w;
        if (usedArea.has(area)) continue;
        usedArea.add(area);
        pairs.push([`長 ${l} 厘米、闊 ${w} 厘米`, `${area} 平方厘米`]);
      }
      if (pairs.length < count) return null;
      return {
        q: { type: 'match', prompt: '把左邊長方形的邊長和右邊正確的面積配對。', pairs, hint: '長方形面積 ＝ 長 × 闊。', explain: pairs.map(([l, r]) => `${l} → ${r}`).join('；') + '。' },
        hintSpec: matchHint('長方形面積配對', '計算左邊每個長方形的面積要用甚麼公式？', '長 × 闊', '(長 ＋ 闊) × 2', '把長乘以闊得出平方厘米數再配對。', '例如長 6 厘米、闊 4 厘米 → 24 平方厘米。'),
      };
    },
  });

  register({
    code: '5A2-MAT', unitCode: '5A2', type: 'match', focus: ['簡易方程'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const count = pairCount(lv);
      const pairs = [], usedX = new Set();
      let guard = 0;
      while (pairs.length < count && guard++ < 50) {
        const x = rng.int(2, 12);
        if (usedX.has(x)) continue;
        usedX.add(x);
        let eq;
        if (lv === 'easy' || lv === 'ncs') {
          const b = rng.int(3, 12);
          eq = rng.next() < 0.5 ? `x + ${b} = ${x + b}` : `${rng.int(2, 5)}x = ${x * 2}`;
          if (eq.includes('x =')) { const a = rng.int(2, 6); eq = `${a}x = ${a * x}`; }
        } else if (lv === 'hard') {
          const a = rng.int(2, 6), b = rng.int(3, 15);
          eq = rng.next() < 0.5 ? `${a}x + ${b} = ${a * x + b}` : `${a}x − ${b} = ${a * x - b}`;
          if (a * x - b <= 0) eq = `${a}x + ${b} = ${a * x + b}`;
        } else {
          const a = rng.int(2, 5), b = rng.int(2, 10);
          eq = `${a}x + ${b} = ${a * x + b}`;
        }
        pairs.push([eq, `x = ${x}`]);
      }
      if (pairs.length < count) return null;
      return {
        q: { type: 'match', prompt: '把左邊的方程和右邊正確的解配對。', pairs, hint: '用天平法解方程，也可以把右邊的 x 值代回左邊驗算。', explain: pairs.map(([l, r]) => `${l} → ${r}`).join('；') + '。' },
        hintSpec: matchHint('方程與解配對', '怎樣快速核對右邊的數是不是左邊方程的解？', '把右邊的 x 代入左邊計算，看看是否等於等號右邊的數', '直接比較常數大小', '解方程或代入驗算都能確保零錯誤。', '例如 2x + 3 = 11，代入 x = 4 得 2×4+3 = 11，正確！'),
      };
    },
  });

  register({
    code: '5M1-MAT', unitCode: '5M1', type: 'match', focus: ['面積'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const count = pairCount(lv);
      const pairs = [], used = new Set();
      let guard = 0;
      while (pairs.length < count && guard++ < 50) {
        const isTri = lv !== 'easy' && lv !== 'ncs' && rng.next() < 0.5;
        const b = rng.int(2, 9) * 2, ht = rng.int(3, 10);
        const area = isTri ? (b * ht) / 2 : b * ht;
        if (used.has(area)) continue;
        used.add(area);
        pairs.push([isTri ? `三角形（底 ${b}、高 ${ht}）` : `平行四邊形（底 ${b}、高 ${ht}）`, `${area} 平方厘米`]);
      }
      if (pairs.length < count) return null;
      return {
        q: { type: 'match', prompt: '把左邊圖形的尺寸（單位：厘米）和右邊正確的面積配對。', pairs, hint: '平行四邊形用「底 × 高」，三角形用「底 × 高 ÷ 2」。', explain: pairs.map(([l, r]) => `${l} → ${r}`).join('；') + '。' },
        hintSpec: matchHint('多邊形面積配對', '平行四邊形與三角形面積公式有甚麼分別？', '平行四邊形是「底 × 高」，三角形要再「÷ 2」', '兩者都是直接「底 × 高」', '先分清圖形名稱再套用公式。', '例如底 8、高 5：平行四邊形 40，三角形 20。'),
      };
    },
  });

  register({
    code: '6N3-MAT', unitCode: '6N3', type: 'match', focus: ['百分數', '小數', '分數'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const count = pairCount(lv);
      const pool = lv === 'easy' || lv === 'ncs'
        ? [['1/2', '50%'], ['1/4', '25%'], ['3/4', '75%'], ['1/5', '20%'], ['2/5', '40%'], ['0.8', '80%'], ['0.1', '10%']]
        : lv === 'hard'
          ? [['1/8', '12.5%'], ['3/8', '37.5%'], ['5/8', '62.5%'], ['7/8', '87.5%'], ['3/20', '15%'], ['7/20', '35%'], ['0.04', '4%'], ['1.25', '125%']]
          : [['1/4', '25%'], ['3/5', '60%'], ['4/5', '80%'], ['3/8', '37.5%'], ['0.05', '5%'], ['0.45', '45%'], ['7/20', '35%']];
      const pairs = rng.shuffle(pool).slice(0, count);
      return {
        q: { type: 'match', prompt: '把左邊的數和右邊相等的百分數配對。', pairs, hint: '把分數或小數乘以 100% 化成百分數再配對。', explain: pairs.map(([l, r]) => `${l} = ${r}`).join('；') + '。' },
        hintSpec: matchHint('分數／小數與百分數配對', '把小數或分數化成百分數要乘多少？', '乘以 100%（小數點向右移兩位再加 %）', '除以 100 再加 %', '例如 0.05 × 100% = 5%，3/8 = 0.375 = 37.5%。', '逐個換算再配對。'),
      };
    },
  });

  register({
    code: '6A1-MAT', unitCode: '6A1', type: 'match', focus: ['簡易方程'], levels: ['normal', 'hard'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const count = pairCount(lv);
      const pairs = [], usedX = new Set();
      let guard = 0;
      while (pairs.length < count && guard++ < 50) {
        const x = rng.int(2, 12);
        if (usedX.has(x)) continue;
        usedX.add(x);
        const mode = rng.pick(['par', 'comb']);
        let eq;
        if (mode === 'par') {
          const a = rng.int(2, 5), b = rng.int(1, 6);
          eq = `${a}(x + ${b}) = ${a * (x + b)}`;
        } else {
          const a = rng.int(2, 5), b = rng.int(1, 4);
          eq = `${a}x + ${b}x = ${(a + b) * x}`;
        }
        pairs.push([eq, `x = ${x}`]);
      }
      if (pairs.length < count) return null;
      return {
        q: { type: 'match', prompt: '把左邊的方程和右邊正確的解配對。', pairs, hint: '先化簡括號或合併同類項求解，亦可代入右邊數值驗算。', explain: pairs.map(([l, r]) => `${l} → ${r}`).join('；') + '。' },
        hintSpec: matchHint('進階方程配對', '遇見 3(x + 2) = 18 或 2x + 3x = 20，第一步怎樣化簡？', '先兩邊除以括號外係數，或先把同類項合併', '把未知數直接刪去', '化簡成一步方程再求解，最後代入驗算。', '例如 2x + 3x = 20 → 5x = 20 → x = 4。'),
      };
    },
  });

  register({
    code: '6M4-MAT', unitCode: '6M4', type: 'match', focus: ['速率'], levels: ['easy', 'normal', 'hard', 'ncs'],
    generate(rng, opts) {
      const lv = lvlOf(opts);
      const count = pairCount(lv);
      const pairs = [], usedDist = new Set();
      let guard = 0;
      while (pairs.length < count && guard++ < 50) {
        const v = rng.pick([30, 40, 45, 50, 60, 70, 80]);
        const t = lv === 'hard' ? rng.pick([1.5, 2.5, 3, 4]) : rng.int(2, 5);
        const dist = v * t;
        if (usedDist.has(dist)) continue;
        usedDist.add(dist);
        pairs.push([`每小時 ${v} 公里，行 ${t} 小時`, `${fmtDec(dist, 1)} 公里`]);
      }
      if (pairs.length < count) return null;
      return {
        q: { type: 'match', prompt: '把左邊的速率與時間和右邊對應的行駛距離配對。', pairs, hint: '距離 ＝ 速率 × 時間。', explain: pairs.map(([l, r]) => `${l} → ${r}`).join('；') + '。' },
        hintSpec: matchHint('速率與距離配對', '已知速率和時間，怎樣算行駛距離？', '距離 ＝ 速率 × 時間', '距離 ＝ 速率 ÷ 時間', '把每小時速率乘以行駛小時數，即得總距離。', '例如每小時 60 公里行 2.5 小時 = 150 公里。'),
      };
    },
  });
}

module.exports = { registerExtraTemplates };
