'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const core = require('../online-homework-app/public/js/core.js');
const areas = require('../online-homework-app/public/js/areas.js');
const mathVisual = require('../online-homework-app/lib/math-visual.js');
const mathBank = require('../online-homework-app/lib/math-bank.js');
const { EDB_UNITS } = require('../scripts/math-bank/catalog.cjs');

const GRADES = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'];

test('Math bank contains >= 1,000 verified questions covering all 6 grades, 79 EDB units, types, focuses, and tools', async () => {
  const bank = mathBank.loadBank();
  assert.ok(bank.all.length >= 1000, `Expected >= 1000 questions, got ${bank.all.length}`);
  assert.equal(bank.manifest.total, bank.all.length);

  // Every grade has >= 200 questions
  for (const g of GRADES) {
    const list = bank.byGrade.get(g) || [];
    assert.ok(list.length >= 200, `Grade ${g} only has ${list.length} questions`);
  }

  // Every official HK EDB unit (79 units) is covered with >= 8 questions
  const byUnit = new Map();
  const byGCT = new Map();
  const byFocus = new Map();
  const byTool = new Map();
  const seenCues = new Set();

  for (const rec of bank.all) {
    byUnit.set(rec.unitCode, (byUnit.get(rec.unitCode) || 0) + 1);
    const gct = `${rec.grade}|${rec.category}|${rec.type}`;
    byGCT.set(gct, (byGCT.get(gct) || 0) + 1);
    for (const fc of rec.focus || []) {
      const fk = `${rec.grade}|${rec.category}|${fc}`;
      byFocus.set(fk, (byFocus.get(fk) || 0) + 1);
    }
    if (rec.type === 'tool') {
      const tk = `${rec.grade}|${rec.category}|${rec.tool}`;
      byTool.set(tk, (byTool.get(tk) || 0) + 1);
    }
    const cueKey = `${rec.grade}|${rec.type}|${rec._cueBare}`;
    assert.ok(!seenCues.has(cueKey), `Duplicate cue in bank: ${cueKey}`);
    seenCues.add(cueKey);
  }

  for (const u of EDB_UNITS) {
    const count = byUnit.get(u.code) || 0;
    assert.ok(count >= 8, `EDB unit ${u.code} (${u.name}) only has ${count} questions`);
  }

  for (const g of GRADES) {
    for (const cat of areas.mathAreas(g).filter(a => a !== 'mixed')) {
      const area = areas.get('math', cat);
      for (const type of area.types || []) {
        if (type === 'tool' && !areas.mathTools(g, cat).length) continue;
        const n = byGCT.get(`${g}|${cat}|${type}`) || 0;
        assert.ok(n >= 5, `Low coverage for ${g}|${cat}|${type}: ${n}`);
      }
      for (const [fZh] of areas.focusFor(area, g)) {
        const n = byFocus.get(`${g}|${cat}|${fZh}`) || 0;
        assert.ok(n >= 6, `Low coverage for focus ${g}|${cat}|${fZh}: ${n}`);
      }
      for (const tl of areas.mathTools(g, cat)) {
        const n = byTool.get(`${g}|${cat}|${tl}`) || 0;
        assert.ok(n >= 5, `Low coverage for tool ${g}|${cat}|${tl}: ${n}`);
      }
    }
  }
});

test('100% of bank questions pass core.clean, 0 core.problems, suitable(), prepareStored(), and SVG board rendering', async () => {
  const { prepareStored, renderBoard, questionHash } = await import('../shared/rescue/guide.js');
  const { makeVerify, questionDisplayText } = require('../scripts/math-bank/hint-builder.cjs');
  const bank = mathBank.loadBank();

  for (const rec of bank.all) {
    const q = { ...structuredClone(rec.q), id: rec.bankId.toLowerCase() };
    const cleaned = core.clean(q);
    assert.ok(cleaned, `core.clean failed for ${rec.bankId}`);
    const probs = core.problems(cleaned);
    assert.equal(probs.length, 0, `${rec.bankId} has problems: ${JSON.stringify(probs)}`);
    assert.equal(mathVisual.suitable(cleaned, rec.category, '', rec.grade), true, `${rec.bankId} failed suitable()`);
    assert.ok(cleaned.hint && cleaned.hint.trim().length > 0, `${rec.bankId} missing hint`);
    assert.ok(cleaned.explain && cleaned.explain.trim().length > 0, `${rec.bankId} missing explain`);

    const qHash = questionHash(cleaned);
    const storedPlan = { source: 'bank', hash: qHash, plan: rec.rescuePlan };
    const text = questionDisplayText(cleaned);
    const session = prepareStored({
      text,
      verify: makeVerify(cleaned),
      tool: cleaned.tool || '',
      exerciseKind: cleaned.type,
      question: cleaned,
      storedPlan,
      questionHash: qHash,
    }, core);

    assert.ok(session, `prepareStored returned null for ${rec.bankId}`);
    assert.notEqual(session.plan.kind, 'organizer', `${rec.bankId} fell back to organizer`);
    const vis = rec.rescuePlan?.relation?.visual || '';
    const rpJson = JSON.stringify(rec.rescuePlan);
    if (vis === 'position') assert.ok(['1S3', '1M1', '1M3'].includes(rec.unitCode), `${rec.bankId} mismatched visual=position`);
    if (vis === 'quad') assert.equal(rec.category, 'shapes', `${rec.bankId} mismatched visual=quad`);
    if (vis === 'time-calc' || /12 小時制|把時間由早至晚/.test(rpJson)) assert.equal(rec.category, 'measures', `${rec.bankId} mismatched time hint`);
    if (rec.type === 'match') assert.notEqual(vis, 'position', `${rec.bankId} match must never use position visual`);
    if (rec.type === 'sort') assert.ok(!/把卡片分組之前，先看甚麼？/.test(rpJson), `${rec.bankId} generic sort hint`);
    let hasBoard = false;
    let guard = 0;
    while (guard < 40) {
      const html = renderBoard(session);
      assert.equal(typeof html, 'string', `${rec.bankId} board not string`);
      assert.ok(!/\bNaN\b|\bundefined\b/.test(html), `${rec.bankId} board contains NaN/undefined`);
      if (html.length > 10) hasBoard = true;
      if (session.finished) break;
      const s = session.step, acc = session.acceptable;
      if (s.task === 'collect') { for (const id of acc) session.attempt(id); }
      else if (s.task === 'build') { session.state.tokens = [Array.isArray(acc) ? acc[0] : acc]; session.attempt(); }
      else if (s.task === 'balance') { session.attempt([acc, acc]); }
      else if (s.task === 'divide') { session.attempt(acc); }
      else { session.attempt(Array.isArray(acc) ? acc[0] : acc); }
      guard++;
    }
    assert.equal(session.finished, true, `${rec.bankId} did not finish`);
    assert.ok(hasBoard, `${rec.bankId} never rendered board HTML`);
  }
});

test('Selector reproduces Screenshot 12-13 scenario (P4 number, 10 focus chips, topic "Test", 14 questions across all 8 types) instantly', () => {
  const t0 = Date.now();
  const res = mathBank.select({
    grade: 'P4',
    category: 'number',
    focus: ['加法', '減法', '乘法', '除法', '四則混合計算', '倍數和因數', '分數', '小數', '比較大小', '應用題'],
    topic: 'Test',
    level: 'normal',
    counts: { calc: 2, choice: 2, fill: 2, order: 1, match: 1, sort: 1, multi: 2, tool: 3 },
    task: { instrument: '' },
    avoid: [],
  });
  const ms = Date.now() - t0;

  assert.equal(res.complete, true);
  assert.equal(res.questions.length, 14);
  assert.equal(Object.keys(res.missing).length, 0);
  assert.ok(ms < 250, `Expected instant selection, took ${ms}ms`);
  assert.equal(res.rounds[0].bank, true);

  const byType = {};
  const cues = new Set();
  for (const q of res.questions) {
    byType[q.type] = (byType[q.type] || 0) + 1;
    assert.ok(q.bankId && (q.bankId.startsWith('P4-') || q.bankId.startsWith('T-P4-')), `Off-grade question picked: ${q.bankId}`);
    assert.ok(q.unitCode && q.unitCode.startsWith('4N'), `Off-strand unit picked: ${q.unitCode}`);
    assert.equal(q.byAi, undefined, 'Curated bank question should not set byAi');
    assert.equal(q.rescuePlan?.source, 'bank');
    assert.ok(q.hint && q.explain);
    const cue = core.bare(core.questionCue(q));
    assert.ok(!cues.has(cue), `Duplicate cue in selected worksheet: ${cue}`);
    cues.add(cue);
  }
  assert.deepEqual(byType, { calc: 2, choice: 2, fill: 2, order: 1, match: 1, sort: 1, multi: 2, tool: 3 });

  // Verify "換一題" (avoid existing cues) returns a brand new P4 calc question
  const replaced = mathBank.select({
    grade: 'P4',
    category: 'number',
    focus: ['四則混合計算'],
    counts: { calc: 1 },
    avoid: res.questions.map(core.questionCue),
  });
  assert.equal(replaced.complete, true);
  assert.equal(replaced.questions.length, 1);
  assert.ok(!cues.has(core.bare(core.questionCue(replaced.questions[0]))));
});

test('Selector honours unit codes, instruments, chart kinds, and mixed strand across P1-P6', () => {
  // Specific EDB unit: 4N3 (Multiples & Factors)
  const uRes = mathBank.select({
    grade: 'P4',
    category: 'number',
    units: ['4N3'],
    counts: { choice: 2, multi: 1, calc: 1 },
  });
  assert.equal(uRes.complete, true);
  for (const q of uRes.questions) assert.equal(q.unitCode, '4N3');

  // Specific conversion instrument: scale:kg in P4 measures
  const scRes = mathBank.select({
    grade: 'P4',
    category: 'measures',
    counts: { tool: 3 },
    task: { instrument: 'scale:kg' },
  });
  assert.equal(scRes.complete, true);
  for (const q of scRes.questions) {
    assert.equal(q.tool, 'scale');
    assert.equal(q.unit, 'kg');
  }

  // Specific chart kind: P6 折線圖 vs 圓形圖 vs 複合棒形圖
  const trendRes = mathBank.select({ grade: 'P6', category: 'data', focus: ['折線圖'], counts: { tool: 3 } });
  assert.equal(trendRes.complete, true);
  for (const q of trendRes.questions) assert.equal(q.chartKind, 'trend');

  const pieRes = mathBank.select({ grade: 'P6', category: 'data', focus: ['圓形圖'], counts: { tool: 3 } });
  assert.equal(pieRes.complete, true);
  for (const q of pieRes.questions) assert.equal(q.chartKind, 'pie');

  const grpRes = mathBank.select({ grade: 'P6', category: 'data', focus: ['複合棒形圖'], counts: { tool: 3 } });
  assert.equal(grpRes.complete, true);
  for (const q of grpRes.questions) assert.equal(q.chartKind, 'grouped');

  // Mixed strand draws cleanly for every grade
  for (const g of GRADES) {
    const mRes = mathBank.select({ grade: g, category: 'mixed', counts: { calc: 2, choice: 2, tool: 2 } });
    assert.equal(mRes.complete, true, `Mixed failed for ${g}`);
    assert.equal(mRes.questions.length, 6);
    for (const q of mRes.questions) assert.ok(q.bankId.startsWith(`${g}-`) || q.bankId.startsWith(`T-${g}-`));
  }
});

test('hydrateRescuePlan authoritatively attaches verified plan and invalidates if teacher edits question', () => {
  const res = mathBank.select({ grade: 'P4', category: 'number', counts: { calc: 1 } });
  const q = res.questions[0];

  // Unmodified question hydrates cleanly even after client strips rescuePlan (core.clean)
  const cleaned = core.clean(q);
  assert.equal(cleaned.rescuePlan, undefined, 'core.clean must never accept client rescuePlan');
  assert.equal(cleaned.bankId, q.bankId);
  const hydrated = mathBank.hydrateRescuePlan(cleaned);
  assert.ok(hydrated && hydrated.source === 'bank' && hydrated.plan);

  // If teacher edits prompt or answer, hydrateRescuePlan returns null (auto-invalidated!)
  const edited = { ...cleaned, prompt: cleaned.prompt + '（已修改）' };
  assert.equal(mathBank.hydrateRescuePlan(edited), null);
});

test('Live rule-based rescue engine regression tests for all 6 broken screenshot cases', async () => {
  const { understand } = await import('../shared/rescue/understand.js');
  const { prepare, renderBoard } = await import('../shared/rescue/guide.js');
  const { makeVerify } = require('../scripts/math-bank/hint-builder.cjs');

  // Screenshot 1 & 11: Q14 "計算下列算式的結果。 12 × 3 + 15 = ___" -> ops-tree (not organizer!)
  const q14 = core.clean({ type: 'fill', prompt: '計算下列算式的結果。', text: '12 × 3 + 15 = [51]', bank: true, extras: ['45', '63', '57'] });
  const p14 = understand({ text: '計算下列算式的結果。 12 × 3 + 15 = ___', verify: makeVerify(q14), exerciseKind: 'fill', question: q14 }, core);
  assert.equal(p14?.kind, 'ops-tree');

  // Screenshot 2: Q13 "計算下列算式的結果 45 + 38 = ___" -> columns (not organizer!)
  const q13 = core.clean({ type: 'fill', prompt: '計算下列算式的結果', text: '45 + 38 = [83]', bank: true, extras: ['73', '84', '82'] });
  const p13 = understand({ text: '計算下列算式的結果 45 + 38 = ___', verify: makeVerify(q13), exerciseKind: 'fill', question: q13 }, core);
  assert.equal(p13?.kind, 'columns');

  // Screenshot 4: Q8 "小明有 85 元，他買了 3 本每本 25 元的圖書，還餘多少元？" -> part-whole change!
  const q8 = core.clean({ type: 'calc', prompt: '小明有 85 元，他買了 3 本每本 25 元的圖書，還餘多少元？', expression: '85-3×25', answer: '10', unit: '元' });
  const p8 = understand({ text: q8.prompt, expression: q8.expression, verify: makeVerify(q8), exerciseKind: 'calc', question: q8 }, core);
  assert.equal(p8?.kind, 'part-whole');
  assert.equal(p8?.relation?.mode, 'change');

  // Screenshot 5: Q7 "把左邊的分數和右邊相等的小數配對。" -> match-equiv (NEVER quad!)
  const q7 = core.clean({ type: 'match', prompt: '把左邊的分數和右邊相等的小數配對。', pairs: [['1/2', '0.5'], ['1/4', '0.25'], ['3/4', '0.75'], ['1/5', '0.2']] });
  const p7 = understand({ text: q7.prompt, exerciseKind: 'match', question: q7 }, core);
  assert.equal(p7?.kind, 'concept');
  assert.equal(p7?.relation?.visual, 'match-equiv');

  // Screenshot 6: Q6 "把下列各數由小至大排列。" -> asc=true (NEVER 由大到細!)
  const q6 = core.clean({ type: 'order', prompt: '把下列各數由小至大排列。', items: ['0.68', '0.7', '0.705', '0.75'], layout: 'steps' });
  const s6 = prepare({ text: q6.prompt, exerciseKind: 'order', question: q6 }, core);
  assert.ok(s6);
  assert.ok(!/由大到細/.test(s6.step.ask), `Contradictory prompt: ${s6.step.ask}`);
  assert.match(s6.step.ask, /由細到大|由小至大/);

  // Screenshot 7: Q5 "把下列算式按計算結果分類。" -> sort-calc!
  const q5 = core.clean({ type: 'sort', prompt: '把下列算式按計算結果分類。', groups: [{ name: '結果大於 1000', items: ['480 + 620', '25 × 50'] }, { name: '結果小於 1000', items: ['999 − 150', '18 × 40'] }] });
  const p5 = understand({ text: q5.prompt, exerciseKind: 'sort', question: q5 }, core);
  assert.equal(p5?.kind, 'concept');
  assert.equal(p5?.relation?.visual, 'sort-calc');

  // Screenshot 8-9: Q4 "下列各分數中，哪些大於 1/2？請選出所有正確答案。" -> frac-benchmark!
  const q4 = core.clean({ type: 'multi', prompt: '下列各分數中，哪些大於 1/2？請選出所有正確答案。', options: ['3/5', '4/9', '2/5', '5/8', '7/10'], answers: [0, 3, 4] });
  const p4 = understand({ text: q4.prompt, exerciseKind: 'multi', question: q4 }, core);
  assert.equal(p4?.kind, 'concept');
  assert.equal(p4?.relation?.visual, 'frac-benchmark');

  // Screenshot 10: Q3 "下列各數中，哪些是 18 的因數？請選出所有正確答案。" -> divisor with option-aware trySizes!
  const q3 = core.clean({ type: 'multi', prompt: '下列各數中，哪些是 18 的因數？請選出所有正確答案。', options: ['2', '4', '9', '3', '6'], answers: [0, 2, 3, 4] });
  const s3 = prepare({ text: q3.prompt, exerciseKind: 'multi', question: q3 }, core);
  assert.equal(s3?.plan?.relation?.visual, 'divisor');
  const html3 = renderBoard(s3);
  assert.ok(html3.includes('每組 2') || html3.includes('每組 4'));
});

test('Repository saveContent hydrates verified bank rescuePlan, strips forged client plans, and invalidates edited questions', async () => {
  const store = require('../db/jsonStore');
  const config = require('../config');
  const repo = require('../online-homework-app/repository');

  // Run strictly in isolated temporary JSON store (never touching real DB/data)
  const prevMode = config.db.mode;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-math-bank-test-'));
  const tmpFile = path.join(tmpDir, 'data.json');
  fs.writeFileSync(tmpFile, JSON.stringify({ users: [], onlineHomeworks: [], onlineHomeworkSubmissions: [], onlineHomeworkMedia: [] }));
  const origLoad = store.load;
  const origSave = store.save;
  let memData = JSON.parse(fs.readFileSync(tmpFile, 'utf8'));
  config.db.mode = 'json';
  store.load = () => memData;
  store.save = () => fs.writeFileSync(tmpFile, JSON.stringify(memData));

  try {
    const picked = mathBank.select({ grade: 'P4', category: 'number', counts: { calc: 1, choice: 1 } });
    assert.equal(picked.complete, true);
    const [q1, q2] = picked.questions;

    // 1. Forged client rescuePlan must be ignored and replaced by authoritative server bank plan
    const forgedQ1 = { ...q1, rescuePlan: { source: 'bank', hash: 'forged', plan: { kind: 'organizer' } } };
    // 2. Edited bank question must NOT get a stale bank rescuePlan
    const editedQ2 = { ...q2, prompt: q2.prompt + '（老師手動改題）' };

    const hw = await repo.create({ id: 'T001', name: '陳老師' }, {
      title: '小四數學銀行測試',
      subject: 'math',
      grade: 'P4',
      category: 'number',
      questions: [forgedQ1, editedQ2],
    });

    const savedQ1 = hw.content.questions.find(q => q.id === q1.id);
    const savedQ2 = hw.content.questions.find(q => q.id === q2.id);

    assert.equal(savedQ1.rescuePlan?.source, 'bank');
    assert.notEqual(savedQ1.rescuePlan?.hash, 'forged');
    assert.notEqual(savedQ1.rescuePlan?.plan?.kind, 'organizer');
    assert.equal(savedQ2.rescuePlan, undefined, 'Edited bank question must not retain stale bank rescuePlan');

    // 3. Re-saving via saveContent keeps unmodified bank plan and strips forged plans on custom questions
    const customQ = { id: 'cust1', type: 'calc', prompt: '15 + 27 = ?', expression: '15+27', answer: '42', rescuePlan: { source: 'bank', hash: 'fake', plan: { kind: 'organizer' } } };
    const updated = await repo.saveContent(hw.id, 'T001', { ...hw.content, questions: [savedQ1, customQ] }, hw.revision);
    assert.equal(updated.content.questions[0].rescuePlan?.source, 'bank');
    assert.equal(updated.content.questions[1].rescuePlan, undefined);
  } finally {
    config.db.mode = prevMode;
    store.load = origLoad;
    store.save = origSave;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Parameterized math templates: all 89 templates produce valid verified questions, deterministic hydration, and endless non-repeating drills', async () => {
  const mathTemplates = require('../online-homework-app/lib/math-templates.js');
  const { prepareStored, renderBoard, questionHash } = await import('../shared/rescue/guide.js');
  const { makeVerify, questionDisplayText } = require('../scripts/math-bank/hint-builder.cjs');

  assert.ok(mathTemplates.TEMPLATES.length >= 130, `Expected >=130 templates, got ${mathTemplates.TEMPLATES.length}`);

  // 1. Every single template produces clean, suitable, hint-verified, round-trip hydratable questions
  for (const tmpl of mathTemplates.TEMPLATES) {
    let ok = 0;
    for (let s = 0; s < 15; s++) {
      const inst = mathTemplates.buildVerifiedInstance(tmpl, 120000 + s * 41231);
      if (!inst) continue;
      ok++;
      assert.match(inst.bankId, /^T-P[1-6]-[A-Z0-9-]{3,32}$/);
      const q = { ...inst.q, id: 'tmp1' };
      const cleaned = core.clean(q);
      assert.ok(cleaned, `${tmpl.id}: core.clean failed`);
      assert.equal(cleaned.bankId, inst.bankId, `${tmpl.id}: core.clean dropped bankId`);
      assert.equal(core.problems(cleaned).length, 0, `${tmpl.id}: core.problems non-empty`);
      assert.equal(mathVisual.suitable(cleaned, tmpl.category, '', tmpl.grade), true, `${tmpl.id}: suitable() failed`);

      // Deterministic server hydration round-trip (unmodified -> attaches verified plan; edited -> null!)
      const hydrated = mathBank.hydrateRescuePlan(cleaned);
      assert.ok(hydrated && hydrated.source === 'bank' && hydrated.plan, `${tmpl.id}: hydrate failed`);
      assert.equal(mathBank.hydrateRescuePlan({ ...cleaned, prompt: cleaned.prompt + '（已改）' }), null, `${tmpl.id}: edit must invalidate`);

      // Verify interactive session steps & SVG board render cleanly
      const session = prepareStored({
        text: questionDisplayText(cleaned),
        verify: makeVerify(cleaned),
        tool: cleaned.tool || '',
        exerciseKind: cleaned.type,
        question: cleaned,
        storedPlan: hydrated,
        questionHash: questionHash(cleaned),
      }, core);
      assert.ok(session && session.plan.kind !== 'organizer', `${tmpl.id}: session invalid`);
      const html = renderBoard(session);
      assert.ok(!/\bNaN\b|\bundefined\b/.test(html), `${tmpl.id}: NaN/undefined in SVG`);
    }
    assert.ok(ok >= 10, `Template ${tmpl.id} had low valid yield: ${ok}/15`);
  }

  // 2. Endless fresh drill test: even if ALL static 4N1 calc questions are in avoid,
  //    hybrid selector still generates 25 MORE brand-new, non-repeating 4N1 calc questions!
  const allStatic4N1Cues = mathBank.loadBank().all
    .filter(r => r.unitCode === '4N1' && r.type === 'calc')
    .map(r => r.cue);
  const seen = new Set(allStatic4N1Cues.map(core.bare));
  const avoid = [...allStatic4N1Cues];
  let totalDynamicPicked = 0;

  for (let round = 0; round < 5; round++) {
    const res = mathBank.select({
      grade: 'P4',
      category: 'number',
      units: ['4N1'],
      counts: { calc: 5 },
      avoid,
    });
    assert.equal(res.complete, true, `Round ${round + 1} failed to supply 5 fresh 4N1 calc questions`);
    for (const q of res.questions) {
      assert.ok(q.bankId.startsWith('T-P4-4N1-'), `Expected dynamic template bankId, got ${q.bankId}`);
      assert.equal(q.rescuePlan?.source, 'bank');
      const bare = core.bare(core.questionCue(q));
      assert.ok(!seen.has(bare), `Duplicate dynamic question cue: ${bare}`);
      seen.add(bare);
      avoid.push(core.questionCue(q));
      totalDynamicPicked++;
    }
  }
  assert.equal(totalDynamicPicked, 25);

  // 3. Tagged instrument template hydration (e.g. scale:kg, jug:L, ruler:mm, ruler:m)
  for (const [grade, instr, expTool, expUnit] of [
    ['P4', 'scale:kg', 'scale', 'kg'],
    ['P4', 'jug:L', 'jug', 'L'],
    ['P4', 'ruler:mm', 'ruler', 'mm'],
    ['P4', 'ruler:m', 'ruler', 'm'],
    ['P6', 'angle', 'angle', '°'],
  ]) {
    const staticCues = mathBank.loadBank().all
      .filter(r => r.grade === grade && r.category === 'measures' && r.type === 'tool')
      .map(r => r.cue);
    const res = mathBank.select({
      grade,
      category: 'measures',
      counts: { tool: 4 },
      task: { instrument: instr },
      avoid: staticCues,
    });
    assert.equal(res.complete, true, `Dynamic instrument ${grade} ${instr} failed`);
    for (const q of res.questions) {
      assert.equal(q.tool, expTool);
      assert.equal(q.unit, expUnit);
      assert.ok(q.bankId.startsWith(`T-${grade}-`), `Expected dynamic template for ${grade} ${instr}, got ${q.bankId}`);
      const cleaned = core.clean(q);
      const hydrated = mathBank.hydrateRescuePlan(cleaned);
      assert.ok(hydrated && hydrated.source === 'bank', `Hydration failed for tagged template ${q.bankId}`);
    }
  }
});

test('True 4-tier difficulty separation (easy / normal / hard / ncs) across static bank and dynamic templates', () => {
  const mathTemplates = require('../online-homework-app/lib/math-templates.js');
  const bank = mathBank.loadBank();
  assert.ok(bank.all.length >= 2000, `Expected >= 2000 static questions, got ${bank.all.length}`);

  // Static bank has genuine hard & ncs coverage in EVERY grade P1-P6
  for (const g of GRADES) {
    const list = bank.byGrade.get(g) || [];
    const hardN = list.filter(r => r.level === 'hard').length;
    const ncsN = list.filter(r => r.level === 'ncs').length;
    assert.ok(hardN >= 60, `${g} has too few hard static questions: ${hardN}`);
    assert.ok(ncsN >= 18, `${g} has too few ncs static questions: ${ncsN}`);
  }

  // Dynamic P4 4N1 multiplication: hard produces genuinely larger products than easy
  const mulTmpl = mathTemplates.TEMPLATE_BY_ID.get('T-P4-4N1-MUL2');
  const easyProds = [], hardProds = [];
  for (let s = 200001; s <= 200015; s++) {
    const eInst = mathTemplates.buildVerifiedInstance(mulTmpl, s, { level: 'easy' });
    const hInst = mathTemplates.buildVerifiedInstance(mulTmpl, s, { level: 'hard' });
    assert.ok(eInst && hInst);
    assert.equal(eInst.level, 'easy');
    assert.equal(hInst.level, 'hard');
    assert.ok(eInst.bankId.includes('-E-'));
    assert.ok(hInst.bankId.includes('-H-'));
    assert.ok(mathBank.hydrateRescuePlan(core.clean({ ...eInst.q, id: 'e1' })));
    assert.ok(mathBank.hydrateRescuePlan(core.clean({ ...hInst.q, id: 'h1' })));
    easyProds.push(Number(eInst.q.answer));
    hardProds.push(Number(hInst.q.answer));
  }
  const avgEasy = easyProds.reduce((a, b) => a + b, 0) / easyProds.length;
  const avgHard = hardProds.reduce((a, b) => a + b, 0) / hardProds.length;
  assert.ok(avgHard > avgEasy * 5, `Expected hard products (${avgHard}) >> easy products (${avgEasy})`);

  // Dynamic P6 protractor: easy = multiples of 10°, hard = non-multiples of 10°
  const angTmpl = mathTemplates.TEMPLATE_BY_ID.get('T-P6-6M1-ANG');
  for (let s = 300001; s <= 300010; s++) {
    const eInst = mathTemplates.buildVerifiedInstance(angTmpl, s, { level: 'easy' });
    const hInst = mathTemplates.buildVerifiedInstance(angTmpl, s, { level: 'hard' });
    assert.equal(Number(eInst.q.answer) % 10, 0, `Easy angle should be multiple of 10: ${eInst.q.answer}`);
    assert.equal(Number(hInst.q.answer) % 10, 5, `Hard angle should be non-multiple of 10: ${hInst.q.answer}`);
  }

  // Selector respects level separation (easy vs hard selection returns matching level items)
  const easySel = mathBank.select({ grade: 'P4', category: 'number', level: 'easy', counts: { calc: 4, choice: 3 } });
  const hardSel = mathBank.select({ grade: 'P4', category: 'number', level: 'hard', counts: { calc: 4, choice: 3 } });
  assert.equal(easySel.complete, true);
  assert.equal(hardSel.complete, true);
  const easyBankLevels = easySel.questions.map(q => q.bankId.startsWith('T-') ? (q.bankId.includes('-E') ? 'easy' : 'other') : mathBank.getById(q.bankId)?.level);
  const hardBankLevels = hardSel.questions.map(q => q.bankId.startsWith('T-') ? (q.bankId.includes('-H') ? 'hard' : 'other') : mathBank.getById(q.bankId)?.level);
  assert.ok(easyBankLevels.filter(l => l === 'easy').length >= 6, `Expected mostly easy picks: ${JSON.stringify(easyBankLevels)}`);
  assert.ok(hardBankLevels.filter(l => l === 'hard').length >= 6, `Expected mostly hard picks: ${JSON.stringify(hardBankLevels)}`);

  // Backward compatibility: legacy untagged T-P4-4N1-MUL2-123456 still hydrates deterministically
  const legacy = mathTemplates.instantiateByBankId('T-P4-4N1-MUL2-123456');
  assert.ok(legacy && legacy.level === 'normal');
  assert.ok(mathBank.hydrateRescuePlan(core.clean({ ...legacy.q, id: 'leg1' })));
});

test('Parameterized fill, order, and match templates supply endless verified drills after static pools are exhausted', () => {
  const mathTemplates = require('../online-homework-app/lib/math-templates.js');
  const countByType = { fill: 0, order: 0, match: 0 };
  for (const t of mathTemplates.TEMPLATES) if (t.type in countByType) countByType[t.type]++;
  assert.ok(countByType.fill >= 25, `Expected >=25 fill templates, got ${countByType.fill}`);
  assert.ok(countByType.order >= 12, `Expected >=12 order templates, got ${countByType.order}`);
  assert.ok(countByType.match >= 14, `Expected >=14 match templates, got ${countByType.match}`);

  for (const [grade, category, type] of [
    ['P4', 'number', 'fill'],
    ['P4', 'number', 'order'],
    ['P6', 'number', 'match'],
    ['P5', 'algebra', 'match'],
  ]) {
    const staticCues = mathBank.loadBank().all
      .filter(r => r.grade === grade && r.category === category && r.type === type)
      .map(r => r.cue);
    const res = mathBank.select({ grade, category, level: 'hard', counts: { [type]: 5 }, avoid: staticCues });
    assert.equal(res.complete, true, `Dynamic ${grade} ${category} ${type} failed`);
    assert.equal(res.questions.length, 5);
    for (const q of res.questions) {
      assert.ok(q.bankId.startsWith(`T-${grade}-`), `Expected dynamic template for ${grade} ${type}, got ${q.bankId}`);
      assert.equal(q.rescuePlan?.source, 'bank');
      assert.ok(mathBank.hydrateRescuePlan(core.clean(q)), `Hydration failed for ${q.bankId}`);
    }
  }
});

test('HK semantic synonym & intent router handles bare vs story mode, remainder modes, synonyms, and custom themes', () => {
  // 1. Bare arithmetic mode ("純算式，不要應用題")
  const bareRes = mathBank.select({
    grade: 'P3', category: 'number', topic: '純算式，不要應用題', counts: { calc: 5 },
  });
  assert.equal(bareRes.complete, true);
  assert.equal(bareRes.signals.storyMode, 'bare');
  for (const q of bareRes.questions) {
    assert.match(q.prompt, /^(?:計算[：:]|[\d(./\s]+[+\-−×÷])/, `Expected bare arithmetic prompt, got: ${q.prompt}`);
  }

  // 2. Story-only mode ("只出應用題")
  const storyRes = mathBank.select({
    grade: 'P3', category: 'number', topic: '只出應用題', counts: { calc: 5 },
  });
  assert.equal(storyRes.complete, true);
  assert.equal(storyRes.signals.storyMode, 'story');
  for (const q of storyRes.questions) {
    assert.ok(!/^計算[：:]/.test(q.prompt), `Expected word problem, got bare calc: ${q.prompt}`);
  }

  // 3. Remainder ceil vs floor intent
  const ceilRes = mathBank.select({ grade: 'P3', category: 'number', topic: '餘數進一法', counts: { calc: 3 } });
  assert.equal(ceilRes.complete, true);
  assert.equal(ceilRes.signals.remMode, 'ceil');
  assert.ok(ceilRes.questions.some(q => /最少/.test(q.prompt)), 'Expected ceil remainder question');

  const floorRes = mathBank.select({ grade: 'P3', category: 'number', topic: '餘數去尾法', counts: { calc: 3 } });
  assert.equal(floorRes.complete, true);
  assert.equal(floorRes.signals.remMode, 'floor');
  assert.ok(floorRes.questions.some(q => /最多/.test(q.prompt)), 'Expected floor remainder question');

  // 4. Custom creative theme extraction alongside math keywords
  const sig = mathBank.parseRequestedSignals({
    grade: 'P4', category: 'number', topic: '太空探險；最大公因數', focus: [], units: [], task: {},
  });
  assert.ok(sig.focusSet.has('倍數和因數'));
  assert.equal(sig.customTheme, '太空探險');
});

test('Cross-homework deduplication deprioritizes static questions used in recent homeworks without stalling', async () => {
  const store = require('../db/jsonStore');
  const config = require('../config');
  const repo = require('../online-homework-app/repository');

  const prevMode = config.db.mode;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-math-dedup-test-'));
  const tmpFile = path.join(tmpDir, 'data.json');
  fs.writeFileSync(tmpFile, JSON.stringify({ users: [], onlineHomeworks: [], onlineHomeworkSubmissions: [], onlineHomeworkMedia: [] }));
  const origLoad = store.load;
  const origSave = store.save;
  let memData = JSON.parse(fs.readFileSync(tmpFile, 'utf8'));
  config.db.mode = 'json';
  store.load = () => memData;
  store.save = () => fs.writeFileSync(tmpFile, JSON.stringify(memData));

  try {
    const first = mathBank.select({ grade: 'P4', category: 'number', level: 'normal', counts: { choice: 5, sort: 2 } });
    assert.equal(first.complete, true);
    const hw1 = await repo.create({ id: 'T002', name: '李老師' }, {
      title: '星期一功課', subject: 'math', grade: 'P4', category: 'number', questions: first.questions,
    });
    const firstIds = new Set(hw1.content.questions.map(q => q.bankId));

    const recent = await repo.recentMathHistory('T002', { grade: 'P4', limit: 12 });
    assert.equal(recent.recentBankIds.length, 7);

    // Next homework avoids repeating any of Monday's 7 static questions!
    const second = mathBank.select({
      grade: 'P4', category: 'number', level: 'normal', counts: { choice: 5, sort: 2 },
      ...recent,
    });
    assert.equal(second.complete, true);
    const overlap = second.questions.filter(q => firstIds.has(q.bankId));
    assert.equal(overlap.length, 0, `Expected 0 cross-homework overlap, got ${overlap.map(q => q.bankId)}`);
  } finally {
    config.db.mode = prevMode;
    store.load = origLoad;
    store.save = origSave;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('6-gate verified LLM story skinning accepts valid creative themes, hydrates safely, and rejects every adversarial rewrite', async () => {
  const mathSkin = require('../online-homework-app/lib/math-skin.js');
  mathSkin.clearVerifiedCache();

  // Pick a real P4 2-step shopping change word problem & a P6 circle circumference problem from the bank
  const changeQ = mathBank.select({ grade: 'P4', category: 'number', topic: '只出應用題', focus: ['四則混合計算'], counts: { calc: 1 } }).questions[0];
  const origP4 = {
    ...changeQ,
    prompt: '小明有 85 元，他買了 3 本每本 25 元的圖書，還餘多少元？',
    expression: '85-3×25',
    answer: '10',
    unit: '元',
    bankId: 'P4-4N5-CALC-SKIN1',
  };
  const { understand } = await import('../shared/rescue/understand.js');
  const { questionHash } = await import('../shared/rescue/guide.js');
  const { makeVerify } = require('../scripts/math-bank/hint-builder.cjs');
  const origPlan = understand({ text: origP4.prompt, expression: origP4.expression, verify: makeVerify(origP4), exerciseKind: 'calc', question: origP4 }, core);
  origP4.rescuePlan = { source: 'bank', hash: questionHash(origP4), plan: origPlan };

  // 1. Valid creative space-museum rewrite passes ALL 6 gates + hydrates + invalidates on manual edit!
  const validRewrite = mathSkin.verifySkinnedQuestion(origP4, {
    prompt: '太空館參觀團帶了 85 元，買了 3 張每張 25 元的星象館門票，還餘多少元？',
  }, { grade: 'P4', category: 'number', level: 'normal' });
  assert.ok(validRewrite, 'Valid creative rewrite should pass all 6 gates');
  assert.equal(validRewrite.plan.kind, 'part-whole');
  assert.equal(validRewrite.plan.relation.mode, 'change');
  assert.equal(validRewrite.question.rescuePlan.source, 'bank');

  // Authoritative hydration succeeds for the exact verified skinned question (even after core.clean strips rescuePlan)
  const cleanedSkinned = core.clean(validRewrite.question);
  assert.equal(cleanedSkinned.rescuePlan, undefined);
  const hydratedSkin = mathBank.hydrateRescuePlan(cleanedSkinned);
  assert.ok(hydratedSkin && hydratedSkin.source === 'bank' && hydratedSkin.plan.kind === 'part-whole');

  // Manual teacher edit afterwards MUST still invalidate!
  assert.equal(mathBank.hydrateRescuePlan({ ...cleanedSkinned, prompt: cleanedSkinned.prompt + '（已修改）' }), null);

  // 2. Adversarial LLM outputs MUST be 100% rejected!
  const badRewrites = [
    // Altered number (25 -> 26)
    '太空館參觀團帶了 85 元，買了 3 張每張 26 元的星象館門票，還餘多少元？',
    // Leaked answer (10)
    '太空館參觀團帶了 85 元，買了 3 張每張 25 元的門票，還餘 10 元，餘多少元？',
    // Simplified Chinese
    '太空馆参观团带了 85 元，买了 3 张每张 25 元的门票，还余多少元？',
    // Dropped answer unit ("元" -> "個")
    '太空站原有 85 個電池，用了 3 盒每盒 25 個，還餘多少個？',
    // Forbidden discount term
    '小明有 85 元，買了 3 本每本 25 元的打折圖書，還餘多少元？',
    // Missing question mark / invalid ending
    '太空館參觀團帶了 85 元，買了 3 張每張 25 元的門票。',
    // Flipped arithmetic semantics (turns subtraction into addition!)
    '太空館原有 85 元，又收到 3 張每張 25 元的捐款，合共有多少元？',
  ];
  for (const badPrompt of badRewrites) {
    const res = mathSkin.verifySkinnedQuestion(origP4, { prompt: badPrompt }, { grade: 'P4', category: 'number', level: 'normal' });
    assert.equal(res, null, `Adversarial rewrite MUST be rejected: "${badPrompt}"`);
  }

  // 3. Batch enhancer falls back silently on LLM error / timeout and upgrades only valid items
  const batch = [structuredClone(origP4)];
  const errCount = await mathSkin.enhanceBatch(batch, {
    grade: 'P4', category: 'number', level: 'normal', customTheme: '校運會',
    llmFn: async () => { throw new Error('Simulated timeout'); },
  });
  assert.equal(errCount, 0);
  assert.equal(batch[0].prompt, origP4.prompt, 'Failed LLM call must leave original question untouched');

  const okCount = await mathSkin.enhanceBatch(batch, {
    grade: 'P4', category: 'number', level: 'normal', customTheme: '校運會',
    llmFn: async () => ({
      items: [{ id: origP4.id, prompt: '校運會服務隊帶了 85 元，買了 3 支每支 25 元的運動飲品，還餘多少元？' }],
    }),
  });
  assert.equal(okCount, 1);
  assert.match(batch[0].prompt, /校運會/);
  assert.equal(batch[0].rescuePlan?.source, 'bank');
});
test('Math bank does not fill an unavailable unit with unrelated tools or lose valid partials', () => {
  for (const topic of ['圓','半徑','速率']) {
    const speed = topic === '速率';
    const req = { grade: speed ? 'P6':'P5', category: speed ? 'measures':'shapes', topic, counts:{tool:1, choice:1} };
    const result = mathBank.select(req);
    assert.equal(result.stop, 'bankShortage');
    assert.equal(result.missing.tool, 1);
    assert.ok(result.pending.length);
    for (const q of result.pending) assert.equal(q.unitCode, speed ? '6M4':'5S1');
  }
});
test('P4 requested 12-question mix stays complete and separates decimal lines from fraction shading', () => {
  for(let i=0;i<30;i++){
    const result = mathBank.select({grade:'P4',category:'number',focus:['倍數和因數','小數','比較大小'],topic:'應用',level:'normal',counts:{calc:1,choice:2,fill:2,order:1,match:1,sort:1,multi:1,tool:3}});
    assert.equal(result.questions.length,12);
    assert.equal(new Set(result.questions.map(q=>q.bankId)).size,12);
    for(const q of result.questions){
      assert.ok(mathBank.hydrateRescuePlan(core.clean(q)));
      if(q.type==='tool') assert.equal(q.unitCode,'4N7');
    }
  }
});
test('Rewritten math prompts retain the checked lesson across workers and never accept model hints', () => {
  const skin = require('../online-homework-app/lib/math-skin');
  const rec = mathBank.getById('P1-1N2-CALC-017');
  const q = {...rec.q, id:'fixture', rescuePlan:{source:'bank',plan:rec.rescuePlan}};
  const prompt = q.prompt.replaceAll('小明','小傑');
  const variant = skin.verifySkinnedQuestion(q,{prompt,hint:'答案是 10，直接照抄。'},rec);
  assert.ok(variant);
  assert.equal(variant.question.hint,q.hint);
  assert.equal(skin.verifySkinnedQuestion(q,{prompt:prompt.replace('拿走','放回')},rec),null);
  skin.clearVerifiedCache();
  const clean = core.clean(variant.question);
  assert.ok(mathBank.hydrateRescuePlan(clean));
  assert.equal(mathBank.hydrateRescuePlan({...clean,answer:'11'}),null);
});
