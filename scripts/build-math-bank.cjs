'use strict';

// Builds and exhaustively verifies the P1-P6 HK EDB Primary Mathematics Question Bank.
// Outputs:
//   online-homework-app/data/math-bank/p1.json .. p6.json
//   online-homework-app/data/math-bank/manifest.json

const fs = require('fs');
const path = require('path');

const core = require('../online-homework-app/public/js/core.js');
const areas = require('../online-homework-app/public/js/areas.js');
const mathVisual = require('../online-homework-app/lib/math-visual.js');
const { EDB_UNITS, UNIT_BY_CODE } = require('./math-bank/catalog.cjs');
const { makeBankCollector } = require('./math-bank/helpers.cjs');
const { createHintBuilder } = require('./math-bank/hint-builder.cjs');
const lessons = require('./math-bank/reviewed-lessons.cjs');
const corrections = require('./math-bank/unit-corrections.json');
const { expandNumber } = require('./math-bank/expand-number.cjs');
const { expandOther } = require('./math-bank/expand-other.cjs');
const { expandDeep } = require('./math-bank/expand-deep.cjs');
const { expandLevels } = require('./math-bank/expand-levels.cjs');

const GRADES = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'];
const OUT_DIR = path.join(__dirname, '..', 'online-homework-app', 'data', 'math-bank');

function collectAllRaw() {
  const byGrade = Object.fromEntries(GRADES.map(g => [g, []]));

  // 1. Base P1-P6 hand-authored modules
  for (const g of GRADES) {
    const baseFn = require(`./math-bank/${g.toLowerCase()}.cjs`);
    byGrade[g].push(...baseFn());
  }

  // 2. Expansion modules (number, algebra/measures/shapes/data, deep coverage)
  const collectors = Object.fromEntries(GRADES.map(g => [g, makeBankCollector(g)]));
  expandNumber(collectors);
  expandOther(collectors);
  expandDeep(collectors);
  expandLevels(collectors);
  for (const g of GRADES) {
    byGrade[g].push(...collectors[g].items);
  }

  // Assign globally unique sequential bankIds per (grade, unitCode, type)
  const seqMap = new Map();
  const flat = [];
  for (const g of GRADES) {
    for (const entry of byGrade[g]) {
      const key = `${g}-${entry.unitCode}-${entry.q.type.toUpperCase()}`;
      const n = (seqMap.get(key) || 0) + 1;
      seqMap.set(key, n);
      const bankId = `${key}-${String(n).padStart(3, '0')}`;
      entry.bankId = bankId;
      entry.q = { ...entry.q, bankId, unitCode: entry.unitCode, id: bankId.toLowerCase() };
      flat.push(entry);
    }
  }
  return flat;
}

function collectStrings(obj, out = []) {
  if (typeof obj === 'string') {
    out.push(obj);
  } else if (Array.isArray(obj)) {
    for (const x of obj) collectStrings(x, out);
  } else if (obj && typeof obj === 'object') {
    for (const v of Object.values(obj)) collectStrings(v, out);
  }
  return out;
}

function checkMathCorrectness(q) {
  const errs = [];
  if (q.type === 'calc') {
    const isRemainderCalc = /最少需要|最多可|最多可以|餘下|餘數/.test(q.prompt || '');
    if (!q.expression) {
      if (!isRemainderCalc) errs.push('calc missing expression');
    } else {
      const ev = core.evaluate(q.expression);
      if (!ev) errs.push(`calc expression cannot evaluate: "${q.expression}"`);
      else if (!core.sameNumber(core.showNumber(ev, true), q.answer)) {
        errs.push(`calc expression (${q.expression} => ${core.showNumber(ev, true)}) !== answer (${q.answer})`);
      }
    }
    const pr = core.partsRight(q, q.answer);
    if (!pr.length || !pr.every(Boolean)) errs.push(`calc answer fails partsRight: ${q.answer}`);
  } else if (q.type === 'choice') {
    if (!Array.isArray(q.options) || q.options.length < 3) errs.push('choice needs >=3 options');
    if (new Set((q.options || []).map(o => core.bare(o))).size !== (q.options || []).length) {
      errs.push('choice has duplicate options');
    }
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= (q.options || []).length) {
      errs.push(`choice invalid answer index: ${q.answer}`);
    } else {
      const pr = core.partsRight(q, q.answer);
      if (!pr.length || !pr.every(Boolean)) errs.push('choice answer fails partsRight');
    }
  } else if (q.type === 'multi') {
    if (!Array.isArray(q.options) || q.options.length < 4) errs.push('multi needs >=4 options');
    if (new Set((q.options || []).map(o => core.bare(o))).size !== (q.options || []).length) {
      errs.push('multi has duplicate options');
    }
    if (!Array.isArray(q.answers) || q.answers.length < 2) errs.push('multi needs >=2 answers');
    const pr = core.partsRight(q, q.answers);
    if (!pr.length || !pr.every(Boolean)) errs.push('multi answers fail partsRight');
  } else if (q.type === 'fill') {
    const bl = core.blanksOf(q);
    if (!bl.length) errs.push('fill has no [blank]');
    else {
      const ansArr = bl.map(b => b.accept[0]);
      const pr = core.partsRight(q, ansArr);
      if (!pr.length || !pr.every(Boolean)) errs.push(`fill answer fails partsRight: ${JSON.stringify(ansArr)}`);
    }
  } else if (q.type === 'order') {
    if (!Array.isArray(q.items) || q.items.length < 3) errs.push('order needs >=3 items');
    if (new Set((q.items || []).map(x => core.bare(x))).size !== (q.items || []).length) {
      errs.push('order has duplicate items');
    }
  } else if (q.type === 'match') {
    if (!Array.isArray(q.pairs) || q.pairs.length < 2) errs.push('match needs >=2 pairs');
    const lefts = (q.pairs || []).map(p => core.bare(p[0]));
    const rights = (q.pairs || []).map(p => core.bare(p[1]));
    if (new Set(lefts).size !== lefts.length) errs.push('match has duplicate left items');
    if (new Set(rights).size !== rights.length) errs.push('match has duplicate right items');
  } else if (q.type === 'sort') {
    if (!Array.isArray(q.groups) || q.groups.length < 2) errs.push('sort needs >=2 groups');
    const allItems = (q.groups || []).flatMap(g => g.items || []).map(x => core.bare(x));
    if (new Set(allItems).size !== allItems.length) errs.push('sort has duplicate items across groups');
  } else if (q.type === 'tool') {
    let ans;
    if (q.tool === 'clock') ans = q.mode === 'read' ? core.showTime(q.time) : q.time;
    else if (q.tool === 'line') ans = core.lineAnswer(q);
    else if (q.tool === 'fraction') ans = Array.from({ length: core.partsToColour(q) }, (_, i) => i);
    else if (q.tool === 'chart' && q.mode === 'draw') ans = (q.bars || []).map(b => b.value);
    else if (q.tool === 'polygon') ans = String(q.sides);
    else ans = q.answer;
    const pr = core.partsRight(q, ans);
    if (!pr.length || !pr.every(Boolean)) errs.push(`tool answer fails partsRight (${q.tool} / ${q.mode}): ${JSON.stringify(ans)}`);
  }
  return errs;
}

function checkHintLeakage(q) {
  const hint = String(q.hint || '');
  if (!hint.trim()) return ['missing hint'];
  if (!String(q.explain || '').trim()) return ['missing explain'];
  // Check explicit answer leakage like "等於 <ans>" or "= <ans>" or "答案是 <ans>"
  let ans = '';
  if (q.type === 'calc') ans = String(q.answer || '').trim();
  else if (q.type === 'fill') {
    const bl = core.blanksOf(q);
    if (bl.length === 1) ans = String(bl[0].accept[0] || '').trim();
  }
  if (ans && ans.length >= 2) {
    const escaped = ans.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const leakRe = new RegExp(`(?:=|＝|等於|答案是|結果是|就是)\\s*${escaped}(?![\\d./%])`);
    if (leakRe.test(hint)) {
      return [`hint leaks answer "${ans}": "${hint}"`];
    }
  }
  return [];
}

function toolKeyOf(q) {
  if (q.type !== 'tool') return '';
  if (q.tool === 'scale' && q.unit === 'kg') return 'scale:kg';
  if (q.tool === 'jug' && q.unit === 'L') return 'jug:L';
  if (q.tool === 'ruler' && (q.unit === 'mm' || q.unit === 'm')) return `ruler:${q.unit}`;
  if (q.tool === 'chart') return `chart:${q.chartKind || 'bar'}${q.mode === 'draw' ? ':draw' : ''}`;
  return q.tool;
}

async function main() {
  const rawEntries = collectAllRaw();
  const hintBuilder = await createHintBuilder();

  const failures = [];
  const cues = new Map();
  const builtByGrade = Object.fromEntries(GRADES.map(g => [g, []]));

  const stats = {
    total: 0,
    byGrade: {},
    byCategory: {},
    byUnit: {},
    byType: {},
    byLevel: {},
    byPlanKind: {},
    byGCT: {},
    byFocus: {},
    byTool: {},
    byToolDetail: {},
  };

  for (const entry of rawEntries) {
    const lesson = lessons.get(entry.bankId);
    const fix = corrections[entry.bankId];
    if (lesson) {
      entry.q.hint = lesson.hint;
      entry.hintSpec = lesson.spec;
    }
    if (fix?.prompt) entry.q.prompt = fix.prompt;
    const tag = `[${entry.bankId}] (${entry.grade} ${entry.category} ${entry.unitCode} ${entry.q.type})`;
    const itemErrors = [];

    // 1. Clean & core.problems
    const cleaned = core.clean(entry.q);
    if (!cleaned) {
      failures.push(`${tag}: core.clean() returned null`);
      continue;
    }
    const probs = core.problems(cleaned);
    if (probs.length) {
      for (const p of probs) itemErrors.push(`core.problems (${p.level}): ${p.key} ${JSON.stringify(p.data || '')}`);
    }

    // 2. mathVisual.suitable()
    if (!mathVisual.suitable(cleaned, entry.category, '', entry.grade)) {
      itemErrors.push(`mathVisual.suitable() returned false for category=${entry.category} grade=${entry.grade}`);
    }

    // 3. Exact math correctness
    itemErrors.push(...checkMathCorrectness(cleaned));

    // 4. Hint presence & anti-leakage
    itemErrors.push(...checkHintLeakage(cleaned));

    // 5. Global cue uniqueness
    const cueKey = `${entry.grade}|${cleaned.type}|${core.bare(core.questionCue(cleaned))}`;
    if (cues.has(cueKey)) {
      itemErrors.push(`duplicate cue with ${cues.get(cueKey)}: "${core.questionCue(cleaned)}"`);
    } else {
      cues.set(cueKey, entry.bankId);
    }

    // 6. Build & verify pre-built interactive rescuePlan
    let builtHint = null;
    try {
      builtHint = hintBuilder.buildForQuestion(cleaned, entry.hintSpec);
    } catch (err) {
      itemErrors.push(`hintBuilder error: ${err.message}`);
    }

    // 6b. Anti-mismatch visual audit: forbid off-topic visuals (e.g. position on match, quad on non-shapes, time on non-measures, generic sort boilerplate)
    if (builtHint) {
      const rp = builtHint.rescuePlan.plan;
      const rpJson = JSON.stringify(rp);
      const vis = rp?.relation?.visual || '';
      if (vis === 'position' && !['1S3', '1M1', '1M3'].includes(entry.unitCode)) {
        itemErrors.push(`mismatched visual "position" on ${entry.unitCode} (${cleaned.type})`);
      }
      if (cleaned.type === 'match' && vis === 'position') {
        itemErrors.push(`forbidden visual "position" on match question`);
      }
      if (vis === 'quad' && entry.category !== 'shapes') {
        itemErrors.push(`mismatched visual "quad" on non-shapes category ${entry.category}`);
      }
      if ((vis === 'time-calc' || /12 小時制|把時間由早至晚/.test(rpJson)) && entry.category !== 'measures') {
        itemErrors.push(`mismatched time hint on non-measures category ${entry.category} (${entry.unitCode})`);
      }
      if (cleaned.type === 'sort' && /把卡片分組之前，先看甚麼？/.test(rpJson)) {
        itemErrors.push(`generic sort boilerplate detected`);
      }
    }

    // 7. Zero simplified Chinese across question + rescuePlan
    const stringsToCheck = [...collectStrings(cleaned)];
    if (builtHint) stringsToCheck.push(...collectStrings(builtHint.rescuePlan.plan));
    for (const s of stringsToCheck) {
      if (core.hasSimplified(s)) {
        itemErrors.push(`simplified Chinese detected in: "${s.slice(0, 80)}"`);
        break;
      }
    }

    if (itemErrors.length) {
      failures.push(`${tag} "${(cleaned.prompt || '').slice(0, 50)}"\n  - ${itemErrors.join('\n  - ')}`);
      continue;
    }

    // Strip ephemeral `id` (generated fresh when selected into homework) and attach verified bank payload
    const qOut = { ...builtHint.cleaned };
    delete qOut.id;

    const record = {
      ...(fix?.reviewOnly || (entry.grade >= 'P4' && qOut.tool === 'clock') ? { reviewOnly: true } : {}),
      bankId: entry.bankId,
      grade: entry.grade,
      category: entry.category,
      unitCode: entry.unitCode,
      unitName: entry.unitName,
      focus: entry.focus,
      keywords: entry.keywords,
      level: entry.level,
      type: qOut.type,
      tool: qOut.type === 'tool' ? qOut.tool : '',
      toolKey: toolKeyOf(qOut),
      cue: core.questionCue(qOut),
      contentHash: builtHint.contentHash,
      planKind: builtHint.planKind,
      stepCount: builtHint.stepCount,
      q: qOut,
      rescuePlan: builtHint.rescuePlan.plan,
    };

    builtByGrade[entry.grade].push(record);

    // Accumulate stats
    stats.total++;
    stats.byGrade[entry.grade] = (stats.byGrade[entry.grade] || 0) + 1;
    stats.byCategory[entry.category] = (stats.byCategory[entry.category] || 0) + 1;
    stats.byUnit[entry.unitCode] = (stats.byUnit[entry.unitCode] || 0) + 1;
    stats.byType[qOut.type] = (stats.byType[qOut.type] || 0) + 1;
    stats.byLevel[entry.level] = (stats.byLevel[entry.level] || 0) + 1;
    stats.byPlanKind[builtHint.planKind] = (stats.byPlanKind[builtHint.planKind] || 0) + 1;
    stats.byGCT[`${entry.grade}|${entry.category}|${qOut.type}`] = (stats.byGCT[`${entry.grade}|${entry.category}|${qOut.type}`] || 0) + 1;
    for (const fc of entry.focus) {
      stats.byFocus[`${entry.grade}|${entry.category}|${fc}`] = (stats.byFocus[`${entry.grade}|${entry.category}|${fc}`] || 0) + 1;
    }
    if (qOut.type === 'tool') {
      stats.byTool[`${entry.grade}|${entry.category}|${qOut.tool}`] = (stats.byTool[`${entry.grade}|${entry.category}|${qOut.tool}`] || 0) + 1;
      stats.byToolDetail[`${entry.grade}|${entry.category}|${record.toolKey}`] = (stats.byToolDetail[`${entry.grade}|${entry.category}|${record.toolKey}`] || 0) + 1;
    }
  }

  console.log(`\n=== MATH BANK BUILD REPORT ===`);
  console.log(`Raw entries: ${rawEntries.length}, Passed: ${stats.total}, Failed: ${failures.length}`);
  if (failures.length) {
    console.log(`\nFIRST ${Math.min(40, failures.length)} FAILURES:`);
    for (const f of failures.slice(0, 40)) console.log(f);
    process.exitCode = 1;
    return;
  }

  // Coverage assertions
  const missingUnits = EDB_UNITS.filter(u => !(stats.byUnit[u.code] > 0)).map(u => u.code);
  const lowUnits = EDB_UNITS.filter(u => (stats.byUnit[u.code] || 0) < 8).map(u => `${u.code}:${stats.byUnit[u.code] || 0}`);
  const zeroGCT = [], lowGCT = [], zeroFocus = [], lowFocus = [], zeroTool = [], lowTool = [];
  for (const g of GRADES) {
    for (const c of areas.mathAreas(g).filter(a => a !== 'mixed')) {
      const areaDef = areas.get('math', c);
      for (const t of (areaDef.types || [])) {
        if (t === 'tool' && !areas.mathTools(g, c).length) continue;
        const n = stats.byGCT[`${g}|${c}|${t}`] || 0;
        if (n === 0) zeroGCT.push(`${g}|${c}|${t}`);
        else if (n < 6) lowGCT.push(`${g}|${c}|${t}:${n}`);
      }
      for (const [fZh] of areas.focusFor(areaDef, g)) {
        const n = stats.byFocus[`${g}|${c}|${fZh}`] || 0;
        if (n === 0) zeroFocus.push(`${g}|${c}|${fZh}`);
        else if (n < 6) lowFocus.push(`${g}|${c}|${fZh}:${n}`);
      }
      for (const tl of areas.mathTools(g, c)) {
        const n = stats.byTool[`${g}|${c}|${tl}`] || 0;
        if (n === 0) zeroTool.push(`${g}|${c}|${tl}`);
        else if (n < 5) lowTool.push(`${g}|${c}|${tl}:${n}`);
      }
    }
  }

  console.log('By Grade:', stats.byGrade);
  console.log('By Category:', stats.byCategory);
  console.log('By Type:', stats.byType);
  console.log('By Level:', stats.byLevel);
  console.log('By PlanKind:', stats.byPlanKind);
  console.log('Missing EDB Units:', missingUnits);
  console.log('Low Units (<8):', lowUnits);
  console.log('Zero (grade|cat|type):', zeroGCT);
  console.log('Low (grade|cat|type <6):', lowGCT);
  console.log('Zero (grade|cat|focus):', zeroFocus);
  console.log('Low (grade|cat|focus <6):', lowFocus);
  console.log('Zero (grade|cat|tool):', zeroTool);
  console.log('Low (grade|cat|tool <5):', lowTool);

  if (stats.total < 1000 || missingUnits.length || zeroGCT.length || zeroFocus.length || zeroTool.length) {
    console.error('\nCoverage gate failed!');
    process.exitCode = 1;
    return;
  }

  // Write JSON files
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const g of GRADES) {
    const filePath = path.join(OUT_DIR, `${g.toLowerCase()}.json`);
    fs.writeFileSync(filePath, JSON.stringify(builtByGrade[g], null, 0), 'utf8');
  }

  const unitsMeta = EDB_UNITS.map(u => ({
    code: u.code,
    grade: u.grade,
    category: u.category,
    name: u.name,
    en: u.en,
    focus: u.focus,
    count: stats.byUnit[u.code] || 0,
  }));

  const manifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    total: stats.total,
    byGrade: stats.byGrade,
    byCategory: stats.byCategory,
    byType: stats.byType,
    byLevel: stats.byLevel,
    byPlanKind: stats.byPlanKind,
    units: unitsMeta,
  };
  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`\nSuccessfully wrote ${stats.total} verified questions to ${OUT_DIR}`);
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
