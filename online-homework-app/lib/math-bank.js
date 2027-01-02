'use strict';

// Runtime loader, smart selector, and authoritative rescuePlan hydrator
// for the Hybrid P1-P6 HK EDB Primary Mathematics Question Bank:
//   - 2,014+ verified static questions covering all 79 EDB units (1N1-6D4) & 4 tiers (easy/normal/hard/ncs)
//   - 134+ dynamic level-aware parameterized templates (calc, fill, tool, order, match)
//   - HK Primary Math semantic synonym & intent router (bare vs story, carry/borrow, remainder, etc.)
//   - Cross-homework soft deduplication (deprioritizes recently used static bankIds/cues)
//   - Optional 6-gate verified LLM story skinning via math-skin.js (loaded on demand)

const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const core = require('../public/js/core.js');
const areas = require('../public/js/areas.js');
const { questionHash, questionContentHash } = require('../../shared/rescue/understand-ai.js');
const mathTemplates = require('./math-templates');

const BANK_DIR = path.join(__dirname, '..', 'data', 'math-bank');
const GRADES = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'];
const DYNAMIC_TYPES = new Set(['calc', 'fill', 'tool', 'order', 'match']);

const CHART_KEYWORDS = [
  ['grouped', /複合棒|grouped\s*bar/i],
  ['icons', /象形圖|pictogram/i],
  ['trend', /折線圖|line\s*graph/i],
  ['pie', /[扇圓]形圖|pie\s*chart/i],
  ['bar', /棒[型形]圖|bar\s*chart/i],
];

// Natural Hong Kong teacher phrasing -> canonical curriculum focus & search synonyms
const SEMANTIC_RULES = [
  { re: /進位|滿十進一/, focus: ['加法'], terms: ['進位', '直式', '加法'] },
  { re: /不退位|唔使退位|免退位|不用退位/, focus: ['減法'], terms: ['不退位', '減法'] },
  { re: /(?<!不|無|唔使|免|不用)(?:退位|借位)/, focus: ['減法'], terms: ['退位', '減法'] },
  { re: /進一法|進一|最少需要|最少要/, focus: ['除法', '應用題'], terms: ['進一法', '餘數', '最少'], remMode: 'ceil' },
  { re: /去尾法|去尾|最多可(?:以|裝|剪)/, focus: ['除法', '應用題'], terms: ['去尾法', '餘數', '最多'], remMode: 'floor' },
  { re: /餘數|有餘|長除法/, focus: ['除法'], terms: ['餘數', '除法', '長除法'] },
  { re: /最大公因數|公因數|hcf/i, focus: ['倍數和因數'], terms: ['公因數', '最大公因數', 'hcf'] },
  { re: /最小公倍數|公倍數|lcm/i, focus: ['倍數和因數'], terms: ['公倍數', '最小公倍數', 'lcm'] },
  { re: /質數|素數|合成數|合數/, focus: ['倍數和因數'], terms: ['質數', '合成數'] },
  { re: /因數|約數|倍數|整除/, focus: ['倍數和因數'], terms: ['因數', '倍數'] },
  { re: /通分|異分母/, focus: ['分數'], terms: ['異分母', '通分', '分數'] },
  { re: /約分|最簡分數|擴分|等值分數/, focus: ['分數'], terms: ['約分', '擴分', '最簡分數', '等值分數'] },
  { re: /帶分數|假分數|真分數/, focus: ['分數'], terms: ['帶分數', '假分數', '真分數'] },
  { re: /同分母/, focus: ['分數'], terms: ['同分母', '分數'] },
  { re: /小數點|十分位|百分位|千分位|小數/, focus: ['小數'], terms: ['小數'] },
  { re: /百分數|百分比|%/, focus: ['百分數'], terms: ['百分數', '百分比'] },
  { re: /列方程|解方程|簡易方程|方程|未知數/, focus: ['簡易方程'], terms: ['方程', '未知數'] },
  { re: /代數式|用字母|數的規律|數列/, focus: ['用符號代表數', '數的規律'], terms: ['代數式', '數列'] },
  { re: /分配性質|簡算|巧算/, focus: ['四則混合計算'], terms: ['分配性質', '簡算'] },
  { re: /乘加|乘減|除加|除減|括號|四則混合|先乘除/, focus: ['四則混合計算'], terms: ['四則混合', '括號'] },
  { re: /圓周|圓周率|π|半圓周/, focus: ['周界'], terms: ['圓周', '周界'] },
  { re: /周界|周長|圍欄/, focus: ['周界'], terms: ['周界'] },
  { re: /圓面積|梯形面積|三角形面積|平行四邊形面積|面積|平方厘米|平方米/, focus: ['面積'], terms: ['面積'] },
  { re: /排水法|體積|立方厘米|立方米|水深/, focus: ['體積'], terms: ['體積', '排水法'] },
  { re: /速率|速度|行程|公里每小時|米每秒/, focus: ['速率'], terms: ['速率', '距離', '時間'] },
  { re: /24小時|12小時|經過時間|時間間隔|時鐘|月曆|星期|閏年|大月/, focus: ['時間'], terms: ['時間'] },
  { re: /找續|找回|紙幣|硬幣|幣值|毫|角/, focus: ['貨幣'], terms: ['貨幣', '找續', '硬幣'] },
  { re: /單位換算|換算|毫米|公里|公升|毫升|公斤/, focus: ['單位換算'], terms: ['單位換算'] },
  { re: /量角器|銳角|鈍角|直角|平角|角度/, focus: ['量角器', '角'], terms: ['量角器', '角度', '銳角', '鈍角'] },
  { re: /對稱軸|對稱/, focus: ['對稱'], terms: ['對稱', '對稱軸'] },
  { re: /四邊形|正方形|長方形|菱形|平行四邊形|梯形/, focus: ['四邊形'], terms: ['四邊形'] },
  { re: /三角形|等邊|等腰/, focus: ['三角形'], terms: ['三角形'] },
  { re: /立體|角柱|角錐|圓柱|圓錐|球體|截面|頂點|稜/, focus: ['立體圖形'], terms: ['立體圖形'] },
  { re: /東南西北|東北|東南|西南|西北|指南針|方向|左右前後/, focus: ['方向'], terms: ['方向'] },
  { re: /四捨五入|近似值|估算/, focus: ['比較大小'], terms: ['四捨五入', '近似值'] },
  { re: /平均數|平均值/, focus: ['平均數'], terms: ['平均數'] },
  { re: /順數|倒數|單數|雙數|奇數|偶數|位值|數位/, focus: ['比較大小'], terms: ['順數', '倒數', '單數', '雙數', '位值'] },
];

const BARE_RE = /純算式|直接計算|直式計算|不要應用題|唔要應用題|不要文字題|唔要文字題|只出算式|純計算|只計數/;
const STORY_FORCE_RE = /只出應用題|只要應用題|全應用題|不要純算式|唔要純算式|只要文字題|生活情境題|情境應用題/;
const STORY_HINT_RE = /應用題|文字題|生活題|情境題/;

const IGNORE_TERMS = new Set([
  'test', 'testing', 'demo', 'math', 'maths', 'homework', 'quiz', 'practice', 'exercise',
  '測試', '練習', '功課', '數學', '題目', '測驗', '工作紙', '複習', '溫習', '自選', '綜合',
  '請出', '幫我出', '出一啲', '題', '幾題',
]);

let cache = null;
let skinModule = null;
function getSkinModule() {
  if (skinModule === null) {
    try { skinModule = require('./math-skin'); } catch { skinModule = false; }
  }
  return skinModule || null;
}

function loadBank() {
  if (cache) return cache;
  const manifestPath = path.join(BANK_DIR, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const byGrade = new Map();
  const byId = new Map();
  const all = [];

  for (const grade of GRADES) {
    const file = path.join(BANK_DIR, `${grade.toLowerCase()}.json`);
    const list = JSON.parse(fs.readFileSync(file, 'utf8'));
    byGrade.set(grade, list);
    for (const rec of list) {
      rec._searchText = [
        rec.unitCode,
        rec.unitName,
        ...(rec.focus || []),
        ...(rec.keywords || []),
        rec.q?.prompt || '',
        rec.q?.text || '',
        rec.q?.title || '',
      ].join(' ').toLowerCase();
      rec._cueBare = core.bare(rec.cue || core.questionCue(rec.q));
      byId.set(rec.bankId, rec);
      all.push(rec);
    }
  }

  cache = { manifest, byGrade, byId, all };
  return cache;
}

function reloadBank() {
  cache = null;
  return loadBank();
}

function stats() {
  const { manifest } = loadBank();
  return {
    total: manifest.total,
    templates: mathTemplates.TEMPLATES.length,
    byGrade: manifest.byGrade,
    byCategory: manifest.byCategory,
    byType: manifest.byType,
    byLevel: manifest.byLevel,
  };
}

function unitsCatalog() {
  const { manifest } = loadBank();
  return manifest.units || [];
}

function getById(bankId) {
  if (!bankId || typeof bankId !== 'string') return null;
  return loadBank().byId.get(bankId) || null;
}

/**
 * Authoritatively builds a verified bank rescuePlan for a cleaned question ONLY if:
 *   1. It matches the static bank entry's verified contentHash, OR
 *   2. It matches the deterministic dynamic template's verified contentHash, OR
 *   3. It matches an exact server-verified LLM skin registered in mathSkin.
 * If the teacher manually edited the question, returns null so rule-based rescue takes over safely.
 */
function hydrateRescuePlan(question) {
  if (!question || !question.bankId) return null;
  if (typeof question.bankId === 'string' && question.bankId.startsWith('T-')) {
    const tmplPlan = mathTemplates.hydrateRescuePlan(question);
    if (tmplPlan) return tmplPlan;
  } else {
    const rec = getById(question.bankId);
    if (rec && rec.rescuePlan && questionContentHash(question) === rec.contentHash) {
      return {
        source: 'bank',
        hash: questionHash(question),
        plan: structuredClone(rec.rescuePlan),
      };
    }
  }
  const skin = getSkinModule();
  if (skin && typeof skin.lookupVerified === 'function') {
    const hash = questionContentHash(question);
    let verified = skin.lookupVerified(question.bankId, hash);
    // A save may reach another worker or arrive after the in-memory cache expires.
    // Reconstruct only from the original server record and recheck the entire question.
    if (!verified && question.type === 'calc') {
      const base = getById(question.bankId) || mathTemplates.instantiateByBankId(question.bankId);
      if (base && base.type === 'calc' && base.q.prompt !== question.prompt) {
        const original = toHomeworkQuestion(base);
        if (skin.isSkinnable(original)) {
          const checked = skin.verifySkinnedQuestion(original, {prompt: question.prompt}, base);
          if (checked && questionContentHash(core.clean(checked.question)) === hash) verified = checked.plan;
        }
      }
    }
    if (verified) {
      return {
        source: 'bank',
        hash: questionHash(question),
        plan: structuredClone(verified),
      };
    }
  }
  return null;
}

const isBareCalcPrompt = q => q?.type === 'calc' && /^(?:計算[：:]|[\d(./\s]+[+\-−×÷])/.test(String(q.prompt || '').trim());

function parseRequestedSignals({ grade, category, topic = '', focus = [], units = [], task = {} }) {
  const area = areas.get('math', category || 'mixed');
  const validFocusLabels = area && category !== 'mixed'
    ? areas.focusFor(area, grade)
    : areas.mathAreas(grade).filter(c => c !== 'mixed').flatMap(c => areas.focusFor(areas.get('math', c), grade));
  const validFocusNames = new Set(validFocusLabels.map(([zh]) => zh));

  const topicStr = String(topic || '').trim();
  const rawTokens = topicStr.split(/[；;、,，\n]+/).map(s => s.trim()).filter(Boolean);

  // 1. Units (explicit chips + EDB codes typed in topic, e.g. "4N3")
  const unitSet = new Set(
    (Array.isArray(units) ? units : [])
      .map(u => String(u || '').trim().toUpperCase())
      .filter(u => /^[1-6][NAMSD]\d$/.test(u))
  );
  for (const m of topicStr.toUpperCase().matchAll(/\b([1-6][NAMSD]\d)\b/g)) {
    unitSet.add(m[1]);
  }

  // 2. Focus chips (explicit chips + recognized focus names inside topic)
  const focusSet = new Set(
    (Array.isArray(focus) ? focus : [])
      .map(f => String(f || '').trim())
      .filter(Boolean)
  );
  const consumedTokens = new Set();
  for (const tok of rawTokens) {
    const low = tok.toLowerCase();
    let matchedFocus = false;
    for (const [zh, en] of validFocusLabels) {
      if (tok === zh || low === String(en || '').toLowerCase()) {
        focusSet.add(zh);
        matchedFocus = true;
      }
    }
    if (matchedFocus) consumedTokens.add(tok);
  }

  // 3. Semantic intent & HK curriculum synonym expansion from free text
  let storyMode = ''; // '' | 'bare' | 'story'
  let remMode = '';   // '' | 'ceil' | 'floor'
  const semanticFocus = new Set();
  const expandedTerms = new Set();
  const customThemeTokens = [];

  if (BARE_RE.test(topicStr)) storyMode = 'bare';
  else if (STORY_FORCE_RE.test(topicStr)) storyMode = 'story';

  for (const tok of rawTokens) {
    if (consumedTokens.has(tok)) continue;
    const stripped = tok.replace(/[1-6][NAMSD]\d/gi, '').trim();
    if (!stripped) continue;
    const low = stripped.toLowerCase();
    if (IGNORE_TERMS.has(low)) continue;

    let hitSemantic = BARE_RE.test(stripped) || STORY_FORCE_RE.test(stripped) || STORY_HINT_RE.test(stripped);
    for (const rule of SEMANTIC_RULES) {
      if (!rule.re.test(stripped)) continue;
      hitSemantic = true;
      if (rule.remMode && !remMode) remMode = rule.remMode;
      for (const f of rule.focus || []) {
        if (validFocusNames.has(f)) semanticFocus.add(f);
      }
      for (const term of rule.terms || []) expandedTerms.add(term.toLowerCase());
    }
    for (const [, re] of CHART_KEYWORDS) {
      if (re.test(stripped)) hitSemantic = true;
    }

    // If a non-trivial Chinese/English phrase wasn't pure math syntax, treat as potential creative theme!
    if (!hitSemantic && stripped.length >= 2 && stripped.length <= 40 && !/^[\d\s+\-×÷=.,]+$/.test(stripped)) {
      customThemeTokens.push(stripped);
    }
  }

  // Add semantic focuses (as soft focus hits if user didn't pick explicit chips, or combined)
  for (const sf of semanticFocus) focusSet.add(sf);

  // 4. Chart kind hints (for data / chart questions)
  const chartKinds = new Set();
  const combinedHintText = [topicStr, ...focusSet].join(' ');
  const withoutGrouped = combinedHintText.replace(/複合棒[型形]圖|grouped\s*bar\s*charts?/gi, '');
  for (const [kind, re] of CHART_KEYWORDS) {
    const target = kind === 'bar' ? withoutGrouped : combinedHintText;
    if (re.test(target)) chartKinds.add(kind);
  }
  const wantMean = /平均數|average/i.test(combinedHintText);
  const wantDraw = /畫棒形圖|繪畫棒形圖|完成棒形圖|draw/i.test(combinedHintText);

  // 5. Meaningful free-text keywords (original terms + expanded canonical curriculum synonyms)
  const freeTermsSet = new Set(expandedTerms);
  for (const tok of rawTokens) {
    if (consumedTokens.has(tok)) continue;
    const stripped = tok.replace(/[1-6][NAMSD]\d/gi, '').trim();
    if (!stripped) continue;
    const subParts = stripped.split(/\s+/).filter(Boolean);
    for (const part of subParts) {
      const low = part.toLowerCase();
      if (IGNORE_TERMS.has(low)) continue;
      if (BARE_RE.test(part) || STORY_FORCE_RE.test(part)) continue;
      if (part.length < 2 && !/[一-龥]/.test(part)) continue;
      freeTermsSet.add(low);
    }
  }

  // 6. Instrument constraint
  const instrument = String(task?.instrument || '').trim();

  return {
    unitSet,
    focusSet,
    chartKinds,
    wantMean,
    wantDraw,
    freeTerms: [...freeTermsSet],
    storyMode,
    remMode,
    preferStory: storyMode === 'story' || (!storyMode && STORY_HINT_RE.test(topicStr)),
    customTheme: customThemeTokens.join('、'),
    instrument,
  };
}

function matchesInstrument(rec, instrument) {
  if (!instrument) return true;
  if (rec.type !== 'tool') return false;
  if (instrument.includes(':')) {
    return rec.toolKey === instrument;
  }
  return rec.tool === instrument;
}

function matchesChartFilter(rec, { chartKinds, wantMean, wantDraw }) {
  if (rec.type !== 'tool' || rec.tool !== 'chart') return true;
  if (wantDraw && rec.q?.mode !== 'draw') return false;
  if (wantMean && !(rec.focus || []).includes('平均數') && !/平均數/.test(rec.q?.prompt || '')) return false;
  if (chartKinds.size > 0) {
    if (chartKinds.has('grouped') && chartKinds.size === 1) {
      return rec.q?.chartKind === 'grouped';
    }
    return chartKinds.has(rec.q?.chartKind);
  }
  return true;
}

function scoreDifficulty(recLevel, requestedLevel) {
  if (recLevel === requestedLevel) return 90;
  if (requestedLevel === 'ncs') {
    if (recLevel === 'easy') return 26;
    if (recLevel === 'normal') return -18;
    return -65;
  }
  if (requestedLevel === 'easy') {
    if (recLevel === 'ncs') return 36;
    if (recLevel === 'normal') return -5;
    return -65;
  }
  if (requestedLevel === 'hard') {
    if (recLevel === 'normal') return 0;
    if (recLevel === 'easy') return -65;
    return -75;
  }
  // normal
  if (recLevel === 'easy' || recLevel === 'hard') return 8;
  return -15; // ncs
}

function toHomeworkQuestion(rec) {
  const q = structuredClone(rec.q);
  q.id = randomUUID().slice(0, 8);
  q.bankId = rec.bankId;
  q.unitCode = rec.unitCode;
  delete q.byAi;
  q.rescuePlan = {
    source: 'bank',
    hash: questionHash(q),
    plan: structuredClone(rec.rescuePlan),
  };
  return q;
}

/**
 * Selects verified, non-duplicate math questions from the hybrid P1-P6 bank + 134 templates
 * matching teacher's grade, strand, EDB units, focus chips, semantic topic intents,
 * difficulty tier (easy/normal/hard/ncs), instrument, cross-homework recency, and type counts.
 */
function select(request = {}, report = () => {}) {
  const { byGrade } = loadBank();
  const grade = GRADES.includes(request.grade) ? request.grade : 'P3';
  const category = request.category || 'mixed';
  const level = ['easy', 'normal', 'hard', 'ncs'].includes(request.level) ? request.level : 'normal';
  const counts = request.counts || {};
  const avoidSet = new Set((Array.isArray(request.avoid) ? request.avoid : []).map(c => core.bare(c)).filter(Boolean));
  const recentBankIdSet = new Set(Array.isArray(request.recentBankIds) ? request.recentBankIds.filter(Boolean) : []);
  const recentCueSet = new Set((Array.isArray(request.recentCues) ? request.recentCues : []).map(c => core.bare(c)).filter(Boolean));

  report('write', 25, { bank: true });

  const signals = parseRequestedSignals({
    grade,
    category,
    topic: request.topic,
    focus: request.focus,
    units: request.units,
    task: request.task,
  });

  const requestedFocus = new Set((Array.isArray(request.focus) ? request.focus : []).filter(f => signals.focusSet.has(f)));
  const topic = String(request.topic || '').trim();
  // Only infer a hard constraint for a single, unambiguous topic.
  if (!requestedFocus.size && !signals.unitSet.size) {
    const plain = topic.replace(/^(請出|只出|我想要)/,'').replace(/(工具題|練習|題目)$/,'').trim();
    const specific = /^(?:半徑|直徑|圓|圓形|圓心|圓的半徑|圓的直徑)$/.test(plain) ? '圓'
      : /^(?:速率|距離與速率|平均速率)$/.test(plain) ? '速率'
      : signals.focusSet.has(plain) ? plain : '';
    if (specific) requestedFocus.add(specific);
  }
  const gradePool = byGrade.get(grade) || [];
  const strandPool = category === 'mixed'
    ? gradePool
    : gradePool.filter(rec => rec.category === category);

  const selected = [];
  const usedIds = new Set();
  const usedCues = new Set(avoidSet);
  const unitPickCount = new Map();
  const focusPickCount = new Map();
  const toolPickCount = new Map();
  const missing = {};

  const requestedEntries = Object.entries(counts)
    .map(([type, n]) => [type, Math.min(10, Math.max(0, Number.parseInt(n, 10) || 0))])
    .filter(([, n]) => n > 0);
  const totalAsked = requestedEntries.reduce((sum, [, n]) => sum + n, 0);

  for (const [type, want] of requestedEntries) {
    const hardBase = strandPool.filter(rec => {
      if (rec.type !== type) return false;
      if (type === 'tool' && !matchesInstrument(rec, signals.instrument)) return false;
      return true;
    });

    // Hybrid dynamic parameterized candidates for calc, fill, tool, order, AND match!
    const supportsDynamic = DYNAMIC_TYPES.has(type);
    let dynamicPool = supportsDynamic
      ? mathTemplates.sampleCandidates({
          grade,
          category,
          type,
          level,
          storyMode: signals.storyMode,
          remMode: signals.remMode,
          units: signals.unitSet,
          focus: signals.focusSet,
          freeTerms: signals.freeTerms,
          instrument: signals.instrument,
          chartKinds: signals.chartKinds,
          wantMean: signals.wantMean,
          wantDraw: signals.wantDraw,
          avoidSet: usedCues,
          count: Math.max(want * 4, 8),
        })
      : [];

    for (let k = 0; k < want; k++) {
      let availStatic = hardBase.filter(rec => !usedIds.has(rec.bankId) && !usedCues.has(rec._cueBare));
      let availDynamic = dynamicPool.filter(rec => !usedIds.has(rec.bankId) && !usedCues.has(rec._cueBare));

      if (supportsDynamic && availDynamic.length < 3) {
        const more = mathTemplates.sampleCandidates({
          grade,
          category,
          type,
          level,
          storyMode: signals.storyMode,
          remMode: signals.remMode,
          units: signals.unitSet,
          focus: signals.focusSet,
          freeTerms: signals.freeTerms,
          instrument: signals.instrument,
          chartKinds: signals.chartKinds,
          wantMean: signals.wantMean,
          wantDraw: signals.wantDraw,
          avoidSet: usedCues,
          count: 8,
        });
        dynamicPool = [...availDynamic, ...more];
        availDynamic = dynamicPool.filter(rec => !usedIds.has(rec.bankId) && !usedCues.has(rec._cueBare));
      }

      const avail = [...availStatic, ...availDynamic].filter(rec => {
        if (signals.unitSet.size && !signals.unitSet.has(rec.unitCode)) return false;
        // A familiar instrument can be used for general revision, not as evidence of area or speed.
        const revision = rec.reviewOnly || (grade >= 'P4' && ['ruler','scale','clock','jug'].includes(rec.tool))
          || (grade >= 'P2' && rec.tool === 'polygon' && rec.q.mode === 'read');
        if (revision && (signals.unitSet.size || [...requestedFocus].some(f => /^(圓|速率|面積|周界|體積|對稱|四邊形)$/.test(f)) || /周界|面積|體積|速率|四邊形|圓形|對稱/.test([...signals.focusSet,...signals.freeTerms].join(' ')))) return false;
        if (requestedFocus.size && !rec.focus?.some(f => requestedFocus.has(f))) return false;
        if (rec.unitCode === '6M3' && /速率|行駛/.test(rec.q.prompt)) return false;
        if (rec.unitCode === '4N6' && rec.tool === 'line' && (String(rec.q.answer).includes('.') || (requestedFocus.has('小數') && !requestedFocus.has('分數')))) return false;
        return true;
      });
      if (!avail.length) {
        missing[type] = (missing[type] || 0) + 1;
        continue;
      }

      let pool = avail;
      if (type === 'tool' && (signals.chartKinds.size || signals.wantMean || signals.wantDraw)) {
        const chartFiltered = avail.filter(rec => matchesChartFilter(rec, signals));
        if (chartFiltered.length) pool = chartFiltered;
      }

      const hasUnits = signals.unitSet.size > 0;
      const hasFocus = signals.focusSet.size > 0;
      const hasFree = signals.freeTerms.length > 0;

      const matchingFreeCount = hasFree
        ? pool.filter(rec => signals.freeTerms.some(term => rec._searchText.includes(term))).length
        : 0;
      const useFree = matchingFreeCount > 0;

      let best = null;
      let bestScore = -Infinity;

      for (const rec of pool) {
        const unitHit = hasUnits && signals.unitSet.has(rec.unitCode);
        const overlappingFocus = hasFocus ? (rec.focus || []).filter(f => signals.focusSet.has(f)) : [];
        const focusHit = overlappingFocus.length > 0;
        const freeHits = useFree ? signals.freeTerms.filter(term => rec._searchText.includes(term)).length : 0;

        let score = 0;
        if (hasUnits) score += unitHit ? 220 : 0;
        if (hasFocus && focusHit) {
          score += 120;
          const minFocusPicked = Math.min(...overlappingFocus.map(f => focusPickCount.get(f) || 0));
          score -= minFocusPicked * 18;
        }
        if (useFree) score += freeHits * 70;

        // Strong difficulty tier separation (easy / normal / hard / ncs)
        score += scoreDifficulty(rec.level, level);

        // Story vs bare arithmetic preference for calc questions
        if (type === 'calc') {
          const bare = isBareCalcPrompt(rec.q);
          if (signals.storyMode === 'bare') score += bare ? 85 : -75;
          else if (signals.storyMode === 'story') score += !bare ? 85 : -75;
          else if (signals.preferStory) score += !bare ? 25 : -10;
        }

        // Remainder sub-mode preference (進一法 vs 去尾法)
        if (signals.remMode && type === 'calc') {
          const p = rec.q?.prompt || '';
          if (signals.remMode === 'ceil' && /最少/.test(p)) score += 90;
          if (signals.remMode === 'floor' && /最多/.test(p)) score += 90;
        }

        // Cross-homework soft deduplication (heavily deprioritize recently used items without starving small pools)
        if (recentBankIdSet.has(rec.bankId) || recentCueSet.has(rec._cueBare)) {
          score -= 115;
        }

        // Spread picks evenly across EDB units, templates, and tool kinds
        score -= (unitPickCount.get(rec.unitCode) || 0) * 14;
        if (rec.isTemplate) {
          score -= (unitPickCount.get(rec.templateId) || 0) * 22;
        }
        if (rec.type === 'tool') {
          score -= (toolPickCount.get(rec.tool) || 0) * 45;
          score -= (toolPickCount.get(rec.toolKey) || 0) * 18;
        }

        // Subtle jitter for organic variety within equally-matched candidates
        score += Math.random() * 14;

        if (score > bestScore) {
          bestScore = score;
          best = rec;
        }
      }

      if (!best) {
        missing[type] = (missing[type] || 0) + 1;
        continue;
      }

      usedIds.add(best.bankId);
      usedCues.add(best._cueBare);
      unitPickCount.set(best.unitCode, (unitPickCount.get(best.unitCode) || 0) + 1);
      if (best.isTemplate) {
        unitPickCount.set(best.templateId, (unitPickCount.get(best.templateId) || 0) + 1);
      }
      for (const f of (best.focus || [])) {
        focusPickCount.set(f, (focusPickCount.get(f) || 0) + 1);
      }
      if (best.type === 'tool') {
        toolPickCount.set(best.tool, (toolPickCount.get(best.tool) || 0) + 1);
        toolPickCount.set(best.toolKey, (toolPickCount.get(best.toolKey) || 0) + 1);
      }
      selected.push(toHomeworkQuestion(best));
    }
  }

  const pickedUnits = [...new Set(selected.map(q => q.unitCode).filter(Boolean))];
  const complete = Object.keys(missing).length === 0 && selected.length === totalAsked;

  report('done', 100, { bank: true, kept: selected.length, asked: totalAsked, units: pickedUnits });

  return {
    complete,
    questions: complete ? selected : [],
    pending: complete ? [] : selected,
    asked: totalAsked,
    missing,
    signals: {
      storyMode: signals.storyMode,
      remMode: signals.remMode,
      customTheme: signals.customTheme,
    },
    stop: complete ? undefined : 'bankShortage',
    issues: [],
    rounds: [{
      bank: true,
      kept: selected.length,
      units: pickedUnits,
      models: {},
      attempts: {},
    }],
  };
}

/**
 * Full async math generation pipeline:
 *   1. Instant hybrid bank + dynamic template selection (with difficulty tier, semantic routing & cross-homework dedup).
 *   2. Optional 6-gate verified LLM story skinning (only touches word-problem wrappers when AI is configured,
 *      with strict deterministic math + interactive hint verification and 100% silent fallback).
 */
async function generate(request = {}, report = () => {}) {
  const res = select(request, (step, pct, meta) => {
    // Reserve 75..99% for optional story polishing when complete
    report(step, step === 'done' ? 75 : Math.min(65, pct), meta);
  });
  const skin = getSkinModule();
  if (skin && typeof skin.enhanceBatch === 'function' && res.questions.length) {
    try {
      const skinned = await skin.enhanceBatch(res.questions, {
        grade: request.grade || 'P3',
        category: request.category || 'mixed',
        level: request.level || 'normal',
        customTheme: res.signals?.customTheme || '',
        storyMode: res.signals?.storyMode || '',
        avoidCues: request.avoid || [],
      }, report);
      if (skinned > 0 && res.rounds[0]) {
        res.rounds[0].skinned = skinned;
      }
    } catch {
      // Never block or fail math generation if optional LLM skinning errors or times out
    }
  }
  const pickedUnits = [...new Set(res.questions.map(q => q.unitCode).filter(Boolean))];
  report('done', 100, { bank: true, kept: res.questions.length, asked: res.asked, units: pickedUnits, skinned: res.rounds[0]?.skinned || 0 });
  return res;
}

module.exports = {
  loadBank,
  reloadBank,
  stats,
  unitsCatalog,
  getById,
  hydrateRescuePlan,
  parseRequestedSignals,
  select,
  generate,
};
