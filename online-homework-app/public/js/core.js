// Question types, marking and checking for 網上功課. The pupil's page uses this
// file to mark each answer at once with no request; the server uses the same
// file for the marks it stores, so what a pupil sees is what the teacher gets.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BuiHomeworkCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

const GROUPS = {
  choose: ['choice', 'multi', 'sort', 'order', 'match'],
  language: ['fill', 'mark', 'fix', 'punct', 'dictation', 'word'],
  media: ['listen', 'spot', 'label'],
  maths: ['calc', 'tool'],
  teacher: ['short', 'speak', 'write', 'photo'],
};
const TYPES = Object.values(GROUPS).flat();
// Generated diagrams use the same scale and tick index as the marking key.
const AI_TYPES = TYPES.filter(type => !['spot', 'label', 'photo'].includes(type));
const MANUAL = GROUPS.teacher; // Marked by the teacher.
// A word to hear, write and say in Cantonese. The saying is scored by the platform; the
// teacher can listen and change that part, and marks it when it could not be scored.
const saysWord = question => question.type === 'word' && question.say;
const byTeacher = question => MANUAL.includes(question.type) || saysWord(question);
const PASS_SAYING = 70, HALF_SAYING = 50; // out of 100
const MAX_SAYINGS = 5, SAYING_SECONDS = 8;
const LEVELS = [1, 0.75, 0.5, 0.25, 0];
const DIAGRAMS = {
  scale: { unit:'g', steps:[25, 50, 10, 100], ticks:40, prompt:'磅上的物件重多少克？' },
  jug: { unit:'mL', steps:[25, 50, 10], ticks:20, prompt:'量杯裏有多少毫升水？' },
  ruler: { unit:'cm', steps:[0.5, 1], ticks:20, prompt:'圖中的鉛筆長多少厘米？' },
  thermometer: { unit:'°C', steps:[1, 2], ticks:40, prompt:'溫度計顯示多少攝氏度？' },
  angle: { unit:'°', steps:[5], ticks:36, prompt:'圖中橙色的角是多少度？' },
};
const UNIT_TASKS = {};
for (const [large,small,largeZh,smallZh,factor] of [
  ['kg','g','公斤','克',1000], ['L','mL','公升','毫升',1000],
  ['m','cm','米','厘米',100], ['cm','mm','厘米','毫米',10]
]) {
  for (const mixed of [false,true]) {
    UNIT_TASKS[large+(mixed?'Plus':'To')+small] = {large,small,largeZh,smallZh,factor,mixed};
  }
}
function unitTask(tool,major,minor=0) {
  if (!Object.hasOwn(UNIT_TASKS,tool)) return null;
  const {largeZh,smallZh,small,factor,mixed} = UNIT_TASKS[tool];
  const digits = String(factor).length-1;
  const raw = String(major).trim();
  if (!/^\d{1,3}(?:\.\d{1,3})?$/.test(raw)) return null;
  const [whole,decimal=''] = raw.split('.');
  if (decimal.length > digits || (mixed && decimal)) return null;
  const converted = Number(whole)*factor + Number(decimal.padEnd(digits,'0'));
  if (!converted || !Number.isInteger(minor) || (mixed ? minor<=0 || minor>=factor : minor!==0)) return null;
  const prompt = Number(raw)+' '+largeZh+(mixed?' '+minor+' '+smallZh:'')+' 等於多少'+smallZh+'？';
  return {tool,mode:'read',major:Number(raw),minor,unit:small,prompt,answer:String(converted+minor)};
}
const CHARTS=['bar','pie','trend','icons','grouped'];
function unitCalculation(task) {
  const {tool,major,minor,unit,prompt,answer}=task;
  return {type:'calc',tool,major,minor,unit,prompt,answer,expression:major+' × '+UNIT_TASKS[tool].factor+(minor?' + '+minor:'')};
}
const TOOLS = ['clock', 'line', 'fraction', 'chart', 'polygon', ...Object.keys(DIAGRAMS), ...Object.keys(UNIT_TASKS)];
const CONVERSIONS = {
  'scale:kg': { divisor:1000, prompt:'磅上的物件重多少公斤？' },
  'jug:L': { divisor:1000, prompt:'量杯裏有多少公升水？' },
  'ruler:mm': { multiplier:10, prompt:'圖中的鉛筆長多少毫米？' },
  'ruler:m': { divisor:100, prompt:'圖中的鉛筆長多少米？' },
};
const readingPrompt = (tool,unit) => CONVERSIONS[tool+':'+unit]?.prompt || DIAGRAMS[tool].prompt;
function reading(tool, step, tick, start = 0, unit) {
  const spec = DIAGRAMS[tool];
  if (!Object.hasOwn(DIAGRAMS,tool) || !spec.steps.includes(step) ||
      !Number.isInteger(tick) || !Number.isInteger(start) || start < 0 ||
      (tool !== 'ruler' && start !== 0) || tick <= start || tick > spec.ticks) return null;
  if (unit != null && typeof unit !== 'string') return null;
  const change = CONVERSIONS[tool+':'+unit];
  const value = (tick-start)*step;
  return { tool, mode:'read', step, tick, start, unit:change ? unit : spec.unit,
    answer:String(value*(change?.multiplier || 1)/(change?.divisor || 1)) };
}
const WITH_OPTIONS = ['choice', 'multi', 'listen'];
const MAX_QUESTIONS = 40;

// ---------------------------------------------------------------- text
// Full-width and half-width forms, case, spacing and closing punctuation are
// typing differences, not wrong answers.
function plain(value) {
  return String(value ?? '').normalize('NFKC').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim()
    .replace(/[。.,，、;；!！?？]+$/, '').trim().toLowerCase();
}
// Spaces beside Chinese characters mean nothing. (No lookbehind: older iPads reject the whole file.)
// 裡 and 裏, 著 and 着 and so on are the same word written two accepted ways.
const VARIANTS = { 裡: '裏', 著: '着', 什: '甚', 臺: '台', 羣: '群', 峯: '峰', 綫: '線', 麪: '麵', 牀: '床', 衞: '衛', 啓: '啟' };
const joined = value => plain(value).replace(/[裡著什臺羣峯綫麪牀衞啓]/g, char => VARIANTS[char]).replace(/ (?=[^\x00-\x7f])/g, '').replace(/([^\x00-\x7f]) /g, '$1');
const sameText = (a, b) => joined(a) === joined(b);

// 「爺爺從[背包|書包]裏拿出袋子。」 → text and blanks, in order.
function parseBlanks(text) {
  const source = String(text ?? '').replace(/［/g, '[').replace(/］/g, ']').replace(/｜/g, '|');
  const segments = [];
  let last = 0;
  for (const hit of source.matchAll(/\[([^[\]]+)\]/g)) {
    const accept = hit[1].split('|').map(part => part.trim()).filter(Boolean);
    if (!accept.length) continue;
    if (hit.index > last) segments.push({ text: source.slice(last, hit.index) });
    segments.push({ accept });
    last = hit.index + hit[0].length;
  }
  if (last < source.length) segments.push({ text: source.slice(last) });
  return segments;
}
const blanksOf = question => parseBlanks(question.text).filter(segment => segment.accept);
function acceptBlank(text, index, answer) {
  let at = -1;
  const extra = String(answer).replace(/[[\]|［］｜]/g, '').trim();
  return parseBlanks(text).map(segment => {
    if (!segment.accept) return segment.text;
    at++;
    const accept = at === index && extra && !segment.accept.some(item => sameText(item, extra))
      ? [...segment.accept, extra] : segment.accept;
    return `[${accept.join('|')}]`;
  }).join('');
}

// ---------------------------------------------------------------- marking in a text
// 「小明/[高興]/地/跳/起來。」 → the pieces a pupil can tap. A slash cuts the text into
// words. Without one, English is cut into words and Chinese into characters.
// For error correction the brackets hold the mistake and the right words: [己>已].
const WORD = /[A-Za-z0-9\u00c0-\u024f]+(?:['’-][A-Za-z0-9\u00c0-\u024f]+)*|[^]/gu;
const SAYS = /[\p{L}\p{N}]/u;
const markSource = text => String(text ?? '').replace(/［/g, '[').replace(/］/g, ']').replace(/｜/g, '|').replace(/／/g, '/').replace(/[＞→]/g, '>');
function textPieces(question) {
  const source = markSource(question.text), cut = source.includes('/'), fix = question.type === 'fix';
  const out = [];
  let target = 0;
  const push = (text, extra = {}) => { if (text) out.push({ text, tap: SAYS.test(text), ...extra }); };
  const words = (text, extra) => {
    if (!cut) { for (const [word] of text.matchAll(WORD)) push(word, SAYS.test(word) ? extra : undefined); return; }
    // Punctuation at the edge of a word is not part of it.
    for (const word of text.split('/')) { const [, before, middle, after] = /^([^\p{L}\p{N}]*)([^]*?)([^\p{L}\p{N}]*)$/u.exec(word); push(before); push(middle, extra); push(after); }
  };
  let last = 0;
  for (const hit of source.matchAll(/\[([^[\]]+)\]/g)) {
    words(source.slice(last, hit.index));
    last = hit.index + hit[0].length;
    if (fix) {
      const [wrong, right] = [hit[1].slice(0, (hit[1].indexOf('>') + 1 || hit[1].length + 1) - 1).trim(), hit[1].includes('>') ? hit[1].slice(hit[1].indexOf('>') + 1) : null];
      push(wrong, right === null ? {} : { tap: true, target: target++, accept: right.split('|').map(item => item.trim()) });
    } else if (cut) push(hit[1].replace(/\//g, ''), { target: target++ });
    else words(hit[1], { target: target++ });
  }
  words(source.slice(last));
  return out;
}
const targetCount = question => new Set(textPieces(question).filter(piece => piece.target !== undefined).map(piece => piece.target)).size;
// Cuts Chinese into words with the dictionary built into the browser or server.
function cutWords(text) {
  if (typeof Intl === 'undefined' || !Intl.Segmenter || !/\p{Script=Han}/u.test(text)) return String(text ?? '');
  const cutter = new Intl.Segmenter('zh-Hant', { granularity: 'word' });
  return markSource(text).replace(/\//g, '').split(/(\[[^[\]]+\])/).filter(Boolean).map(part => part[0] === '[' ? part
    : [...cutter.segment(part)].reduce((made, { segment, isWordLike }) => made + (made && isWordLike ? '/' : '') + segment, '')).join('/').replace(/\/(?=[^\p{L}\p{N}[])/gu, '').replace(/\/{2,}/g, '/');
}
// Capital letters and written forms matter here, unless they are not the mistake itself.
const exact = value => String(value ?? '').normalize('NFKC').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
const folded = value => exact(value).replace(/[裡著什臺羣峯綫麪牀衞啓]/g, char => VARIANTS[char]);
const corrects = (piece, given) => piece.accept.some(item => exact(item) === exact(given) || (folded(item) === folded(given) && folded(given) !== folded(piece.text)));
// What was found, less what was marked wrongly, so marking everything earns nothing.
const lessWrong = (all, found, extra) => Array.from({ length: all }, (_, i) => i < found - extra);
function marksFound(question, value) {
  const chosen = new Set(Array.isArray(value) ? value : []), pieces = textPieces(question), all = targetCount(question);
  let found = 0;
  for (let t = 0; t < all; t++) if (pieces.every((piece, i) => piece.target !== t || chosen.has(i))) found++;
  return { all, found, extra: pieces.filter((piece, i) => piece.tap && piece.target === undefined && chosen.has(i)).length };
}
const fixesOf = value => new Map((Array.isArray(value) ? value : []).filter(item => Array.isArray(item) && Number.isInteger(item[0])).map(([i, text]) => [i, String(text ?? '')]));
function fixesFound(question, value) {
  const given = fixesOf(value), pieces = textPieces(question);
  return { all: targetCount(question), found: pieces.filter((piece, i) => piece.target !== undefined && given.has(i) && corrects(piece, given.get(i))).length, extra: [...given.keys()].filter(i => pieces[i] && pieces[i].target === undefined).length };
}
// 「小明說：「你好！」」 → the words, and a place for each punctuation mark. A point
// or comma inside a number stays.
function punctParts(text) {
  const out = [];
  let last = 0;
  const source = String(text ?? '');
  for (const hit of source.matchAll(/……|——|[，。、；：？！「」『』《》（）,.?!;:"“”()]/g)) {
    if (/[.,:]/.test(hit[0]) && /\d/.test(source[hit.index - 1] || '') && /\d/.test(source[hit.index + 1] || '')) continue;
    if (hit.index > last) out.push({ text: source.slice(last, hit.index) });
    out.push({ mark: hit[0] });
    last = hit.index + hit[0].length;
  }
  if (last < source.length) out.push({ text: source.slice(last) });
  return out;
}
const punctMarks = question => punctParts(question.text).filter(part => part.mark).map(part => part.mark);
const punctChoices = question => [...new Set([...(/\p{Script=Han}/u.test(question.text) ? ['，', '。', '、', '？', '！', '：', '；'] : [',', '.', '?', '!']), ...punctMarks(question)])];
const samePunct = (a, b) => exact(a).replace(/[“”]/g, '"') === exact(b).replace(/[“”]/g, '"');

// ---------------------------------------------------------------- numbers
// Exact fractions, so 0.1 + 0.2 is 0.3 and 2/4 equals 1/2.
const gcd = (a, b) => { a = a < 0n ? -a : a; while (b) [a, b] = [b, a % b]; return a || 1n; };
function ratio(n, d) {
  if (d === 0n) return null;
  if (d < 0n) { n = -n; d = -d; }
  const g = gcd(n, d < 0n ? -d : d);
  return { n: n / g, d: d / g };
}
function parseNumber(value) {
  const text = String(value ?? '').normalize('NFKC').replace(/⁄/g, '/').replace(/[−–—]/g, '-').replace(/,/g, '')
    .replace(/又/g, ' ').replace(/\s*\/\s*/g, '/').replace(/\s+/g, ' ').trim();
  const mixed = /^(-?)(\d{1,12}) (\d{1,9})\/(\d{1,9})$/.exec(text);
  if (mixed) {
    const d = BigInt(mixed[4]);
    const out = ratio(BigInt(mixed[2]) * d + BigInt(mixed[3]), d);
    return out && mixed[1] ? { n: -out.n, d: out.d } : out;
  }
  const simple = /^(-?\d{1,12})\/(\d{1,9})$/.exec(text);
  if (simple) return ratio(BigInt(simple[1]), BigInt(simple[2]));
  const decimal = /^(-?)(\d{0,12})(?:\.(\d{0,9}))?$/.exec(text);
  if (!decimal || !(decimal[2] || decimal[3])) return null;
  const places = decimal[3] || '';
  const n = BigInt((decimal[2] || '0') + places);
  return ratio(decimal[1] ? -n : n, 10n ** BigInt(places.length));
}
function sameNumber(a, b) {
  const x = parseNumber(a), y = parseNumber(b);
  return Boolean(x && y && x.n === y.n && x.d === y.d);
}
function showNumber({ n, d }, asFraction = false) {
  if (d === 1n) return String(n);
  if (asFraction) return `${n}/${d}`;
  let rest = d, twos = 0, fives = 0;
  while (rest % 2n === 0n) { rest /= 2n; twos++; }
  while (rest % 5n === 0n) { rest /= 5n; fives++; }
  if (rest === 1n && Math.max(twos, fives) <= 4) {
    const places = Math.max(twos, fives);
    const digits = String((n < 0n ? -n : n) * 10n ** BigInt(places) / d).padStart(places + 1, '0');
    return `${n < 0n ? '-' : ''}${digits.slice(0, -places)}.${digits.slice(-places)}`;
  }
  return `${n}/${d}`;
}
// Works out 「(12 + 8) × 3」. Anything but numbers, brackets and + − × ÷ is refused.
function evaluate(expression) {
  const text = String(expression ?? '').normalize('NFKC').replace(/[×xX*]/g, '*').replace(/[÷/]/g, '/').replace(/[−–—]/g, '-');
  if (text.length > 200) return null;
  const tokens = text.match(/\d+(?:\.\d+)?|[-+*/()]/g) || [];
  if (!tokens.length || tokens.join('') !== text.replace(/\s+/g, '')) return null;
  let at = 0, depth = 0;
  const apply = (a, op, b) => {
    if (!a || !b) return null;
    if (op === '+') return ratio(a.n * b.d + b.n * a.d, a.d * b.d);
    if (op === '-') return ratio(a.n * b.d - b.n * a.d, a.d * b.d);
    return op === '*' ? ratio(a.n * b.n, a.d * b.d) : ratio(a.n * b.d, a.d * b.n);
  };
  function atom() {
    if (tokens[at] === '(') {
      if (++depth > 20) return null;
      at++;
      const inside = level(['+', '-'], () => level(['*', '/'], atom));
      if (tokens[at++] !== ')') return null;
      return inside;
    }
    return /^\d/.test(tokens[at] || '') ? parseNumber(tokens[at++]) : null;
  }
  function level(ops, next) {
    let left = next();
    while (left && ops.includes(tokens[at])) { const op = tokens[at++]; left = apply(left, op, next()); }
    return left;
  }
  const out = level(['+', '-'], () => level(['*', '/'], atom));
  return out && at === tokens.length ? out : null;
}

// ---------------------------------------------------------------- maths tools
// A time on a clock face is minutes after twelve: 0 to 719.
function parseTime(value) {
  const hit = /^(\d{1,2})\s*(?:[:.時点點]\s*(\d{1,2})?\s*分?|)$/.exec(String(value ?? '').normalize('NFKC').replace(/正$/, '').trim());
  const half = /^(\d{1,2})\s*[時点點]半$/.exec(String(value ?? '').normalize('NFKC').trim());
  if (half && Number(half[1]) < 24) return (Number(half[1]) % 12) * 60 + 30;
  if (!hit || Number(hit[1]) > 23 || Number(hit[2] || 0) > 59) return null;
  return (Number(hit[1]) % 12) * 60 + Number(hit[2] || 0);
}
const showTime = minutes => `${Math.floor(minutes / 60) || 12}:${String(minutes % 60).padStart(2, '0')}`;
// The numbers at each mark of a number line.
function lineTicks({ from, to, parts }) {
  const a = parseNumber(from), b = parseNumber(to);
  if (!a || !b || b.n * a.d <= a.n * b.d) return [];
  return Array.from({ length: parts + 1 }, (_, i) => { const d = a.d * b.d * BigInt(parts); return ratio(a.n * b.d * BigInt(parts) + (b.n * a.d - a.n * b.d) * BigInt(i), d); });
}
const lineAnswer = question => lineTicks(question).findIndex(tick => sameNumber(`${tick.n}/${tick.d}`, question.answer));
// How many of the equal parts to colour, or 0 when it cannot be done exactly.
function partsToColour({ parts, answer }) {
  const share = parseNumber(answer);
  if (!share || share.n <= 0n || share.n > share.d || (share.n * BigInt(parts)) % share.d !== 0n) return 0;
  return Number(share.n * BigInt(parts) / share.d);
}
function toolRight(question, value) {
  if (question.tool === 'clock') return [(question.mode === 'read' ? parseTime(value) : Number.isInteger(value) ? value : null) === question.time];
  if (question.tool === 'line') return [Number.isInteger(value) && value === lineAnswer(question)];
  if (question.tool === 'fraction') return [Array.isArray(value) && value.length > 0 && new Set(value).size === partsToColour(question)];
  if (question.mode === 'draw') return question.bars.map((bar, i) => Array.isArray(value) && value[i] === bar.value);
  return [sameNumber(value, question.answer)];
}
const toolText = (question, value) => {
  if (question.tool === 'clock') return question.mode === 'read' ? String(value ?? '') : Number.isInteger(value) ? showTime(value) : '';
  if (question.tool === 'line') { const tick = lineTicks(question)[value]; return tick ? showNumber(tick, /\//.test(question.answer)) : ''; }
  if (question.tool === 'fraction') return Array.isArray(value) ? `${value.length}/${question.parts}` : '';
  if (question.mode === 'draw') return question.bars.map((bar, i) => `${bar.name} ${value?.[i] ?? '—'}`).join('、');
  return `${value ?? ''}${question.unit ? ` ${question.unit}` : ''}`;
};

// ---------------------------------------------------------------- marking
const sortItems = question => question.groups.flatMap((group, index) => group.items.map(text => ({ text, group: index })));
const STROKE_MISTAKES = 2;
// An option may be words, a picture or both; a picture alone is called by its letter.
const optionText = (question, i) => question.options[i] || (question.options[i] === undefined ? '' : 'ABCDEF'[i]);
const labelWords = question => [...question.labels.map(label => label.text), ...(question.extras || [])];
// How many places a pupil taps: every area, unless the teacher asks for fewer.
const pickCount = question => question.pick > 0 && question.pick < question.areas.length ? question.pick : question.areas.length;
// Places are percentages of the picture, so they fit any screen. A fingertip may
// land slightly outside an area.
const NEAR = 2;
const inArea = (area, point) => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)
  && point[0] >= area.x - NEAR && point[0] <= area.x + area.w + NEAR && point[1] >= area.y - NEAR && point[1] <= area.y + area.h + NEAR;
// Each area counts once, however the areas overlap.
function areasFound(question, points) {
  const taken = [];
  const claim = (p, tried) => question.areas.some((area, a) => {
    if (tried.has(a) || !inArea(area, points?.[p])) return false;
    tried.add(a);
    if (taken[a] !== undefined && !claim(taken[a], tried)) return false;
    taken[a] = p;
    return true;
  });
  return Array.from({ length: pickCount(question) }, (_, p) => claim(p, new Set()));
}

const chartTop = question => Math.max(1, Math.ceil(Math.max(0, ...question.bars.map(bar => bar.value)) / question.step)) * question.step;
// Writing a word is practice over a faint outline, so finishing every character is enough.
// "skipped" is set when the strokes could not be loaded; that part is then left out.
const wroteWord = (question, value) => Array.isArray(value?.strokes) && value.strokes.length === Array.from(question.word).length;
// The mark for saying it: the teacher's own, or the one that goes with the score.
const sayingMark = (value, teacherMark) => typeof teacherMark === 'number' ? teacherMark : Number.isFinite(value?.score) ? value.score >= PASS_SAYING ? 1 : value.score >= HALF_SAYING ? 0.5 : 0 : null;
function markWord(question, value, teacherMark) {
  const parts = question.write && !value?.skipped ? [wroteWord(question, value) ? 1 : 0] : [];
  if (question.say) {
    const said = sayingMark(value, teacherMark);
    if (said === null) return null;
    parts.push(said);
  }
  return parts.length ? parts.reduce((sum, part) => sum + part, 0) / parts.length : 1;
}
// The level a teacher sees and changes: the whole mark, or only the saying of a word.
const levelOf = (question, work) => question.type === 'word' ? sayingMark(work.answers?.[question.id]?.[0], work.teacherMarks?.[question.id]) : work.result?.marks?.[question.id];
// Which parts of an answer are right. One entry for each blank, item or pair.
function partsRight(question, value) {
  switch (question.type) {
    case 'choice': case 'listen': return [Number.isInteger(value) && value === question.answer];
    case 'multi': { const chosen = new Set(Array.isArray(value) ? value : []); return [chosen.size > 0 && chosen.size === question.answers.length && question.answers.every(i => chosen.has(i))]; }
    case 'spot': return areasFound(question, value);
    case 'mark': { const { all, found, extra } = marksFound(question, value); return lessWrong(all, found, extra); }
    case 'fix': { const { all, found, extra } = fixesFound(question, value); return lessWrong(all, found, extra); }
    case 'punct': return punctMarks(question).map((mark, i) => samePunct(mark, value?.[i]));
    case 'tool': return toolRight(question, value);
    case 'label': { const words = labelWords(question); return question.labels.map((label, i) => words[value?.[i]] !== undefined && sameText(words[value[i]], label.text)); }
    case 'fill': return blanksOf(question).map((blank, i) => blank.accept.some(item =>
      sameText(item, value?.[i]) || (parseNumber(item) !== null && sameNumber(item, value?.[i]))));
    case 'sort': return sortItems(question).map((item, i) => {
      const chosen = question.groups[value?.[i]];
      return Boolean(chosen) && (value[i] === item.group || chosen.items.some(text => sameText(text, item.text)));
    });
    case 'order': {
      const given = Array.isArray(value) ? value.map(i => question.items[i]) : [];
      const complete = given.length === question.items.length && new Set(value).size === given.length;
      return [complete && [question.items, ...(question.alternatives || [])].some(order =>
        order.length === given.length && order.every((text, i) => sameText(text, given[i])))];
    }
    case 'match': return question.pairs.map((pair, i) => {
      const chosen = question.pairs[value?.[i]];
      return Boolean(chosen) && sameText(chosen[1], pair[1]);
    });
    case 'dictation': {
      const strokes = value?.strokes;
      if (Array.isArray(strokes)) {
        const letters = Array.from(question.word.trim());
        return [strokes.length === letters.length && strokes.every((mistakes, i) =>
          Number.isInteger(mistakes) && mistakes >= 0 && mistakes <= STROKE_MISTAKES && letters[i])];
      }
      return [sameText(value?.text, question.word)];
    }
    case 'word': return [...(question.write ? [wroteWord(question, value)] : []), ...(question.say ? [Number.isFinite(value?.score) && value.score >= PASS_SAYING] : [])];
    case 'calc': {
      if(!sameNumber(value,question.answer))return [false];
      if(!/最簡分數|simplest (?:form|fraction)/i.test(question.prompt))return [true];
      const reduced=parseNumber(value);
      const entered=String(value).normalize('NFKC').replace(/⁄/g,'/').trim();
      if(reduced.d===1n)return [/^-?\d+$/.test(entered)];
      const denominator=entered.match(/\/\s*(\d+)$/);
      return [!!denominator && BigInt(denominator[1])===reduced.d];
    }
    default: return [];
  }
}
// A two-way choice has nothing left to think about after a wrong answer.
function maxTries(question) {
  if (byTeacher(question) || question.type === 'word') return 1;
  return ['choice', 'listen'].includes(question.type) && question.options.length < 3 ? 1 : 2;
}
// Right first time earns the whole mark, right on the second try half.
// Returns null while an answer is waiting for the teacher.
function markOf(question, tries, teacherMark) {
  if (MANUAL.includes(question.type)) return typeof teacherMark === 'number' ? teacherMark : null;
  if (question.type === 'word') return tries?.length ? markWord(question, tries[0], teacherMark) : 0;
  const rounds = (Array.isArray(tries) ? tries : []).slice(0, maxTries(question)).map(value => partsRight(question, value));
  if (!rounds.length) return 0;
  const earned = rounds[0].map((right, i) => right ? 1 : rounds[1]?.[i] ? 0.5 : 0);
  return earned.reduce((sum, part) => sum + part, 0) / earned.length;
}
function markHomework(questions, answers = {}, teacherMarks = {}) {
  const marks = {};
  let score = 0, waiting = 0;
  for (const question of questions) {
    const mark = markOf(question, answers[question.id], teacherMarks[question.id]);
    marks[question.id] = mark;
    if (mark === null) waiting++; else score += mark;
  }
  const marked = questions.length - waiting;
  return { marks, waiting, score: Math.round(score * 100) / 100, max: questions.length, percent: marked ? Math.round(score / marked * 100) : null };
}
// Work the teacher marks is typed, spoken, photographed or a mixture: plain text, or
// { text, audio, photos }.
const MAX_PHOTOS = 3;
// Writing is done by hand and photographed, typed, or either. Homework from before this
// was a choice takes both, so nothing already typed is lost.
const HANDS = ['photo', 'type', 'both'];
const handOf = question => HANDS.includes(question.hand) ? question.hand : 'both';
const photosMost = question => question.type === 'photo' ? question.photos : question.type === 'write' && handOf(question) !== 'type' ? MAX_PHOTOS : 0;
const shortAnswer = value => value && typeof value === 'object' && !Array.isArray(value) ? { text: String(value.text ?? ''), audio: mediaId(value.audio), photos: (Array.isArray(value.photos) ? value.photos : []).filter(mediaId).slice(0, MAX_PHOTOS) } : { text: Array.isArray(value) ? '' : String(value ?? ''), audio: '', photos: [] };
// Length as teachers count it: characters in Chinese, words in English.
const lengthOf = text => { const han = (String(text ?? '').match(/\p{Script=Han}/gu) || []).length; return han || (String(text ?? '').match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length; };
function answered(question, tries) {
  if (!Array.isArray(tries) || !tries.length) return false;
  if (MANUAL.includes(question.type)) { const { text, audio, photos } = shortAnswer(tries[0]); return Boolean(text.trim() || audio || photos.length); }
  if (question.type === 'word') return (!question.write || wroteWord(question, tries[0]) || Boolean(tries[0]?.skipped)) && (!question.say || Boolean(mediaId(tries[0]?.audio) || tries[0]?.cannot));
  return tries.length >= maxTries(question) || partsRight(question, tries[tries.length - 1]).every(Boolean);
}
const unanswered = (questions, answers = {}) => questions.filter(question => !answered(question, answers[question.id]));

// ---------------------------------------------------------------- showing answers
// Distinguish questions that share a stock instruction such as "Fill in the blanks".
function questionCue(question) {
  const prompt = question.prompt || '';
  if (question.type === 'tool' && Object.hasOwn(DIAGRAMS, question.tool)) return [prompt,question.tool,question.step,question.tick,question.start].join(' ');
  switch (question.type) {
    case 'sort': case 'order': case 'match': return correctText(question) || prompt;
    case 'mark': case 'listen': return [prompt, question.text || question.script].filter(Boolean).join(' ');
    default: return question.text || question.word || prompt;
  }
}
function correctText(question) {
  switch (question.type) {
    case 'choice': case 'listen': return optionText(question, question.answer);
    case 'multi': return question.answers.map(i => optionText(question, i)).join('、');
    case 'spot': return ''; // Shown on the picture.
    case 'label': return question.labels.map((label, i) => `${i + 1}. ${label.text}`).join('\n');
    case 'mark': return targetsText(question).join('、');
    case 'fix': return textPieces(question).filter(piece => piece.accept).map(piece => `${piece.text} → ${piece.accept[0] || '✗'}`).join('\n');
    case 'punct': return question.text;
    case 'tool': return question.tool === 'clock' ? showTime(question.time) : question.mode === 'draw' ? question.bars.map(bar => `${bar.name} ${bar.value}`).join('、') : toolText({ ...question, tool: 'read' }, question.answer);
    case 'speak': case 'photo': return '';
    case 'fill': return parseBlanks(question.text).map(part => part.accept ? `【${part.accept[0]}】` : part.text).join('');
    case 'sort': return question.groups.map(group => `${group.name}：${group.items.join('、')}`).join('\n');
    case 'order': return question.items.join(question.layout === 'steps' ? ' → ' : wordGap(question.items));
    case 'match': return question.pairs.map(pair => pair.join(' ＝ ')).join('\n');
    case 'dictation': case 'word': return question.word;
    case 'calc': return `${question.answer}${question.unit ? ` ${question.unit}` : ''}`;
    default: return question.sample || '';
  }
}
const targetsText = question => { const words = []; textPieces(question).forEach(piece => { if (piece.target !== undefined) words[piece.target] = (words[piece.target] || '') + piece.text; }); return words; };
const wordGap = items => items.every(item => /^[\x00-\x7f]+$/.test(item)) ? ' ' : '';
function answerText(question, value) {
  if (value === undefined || value === null) return '';
  switch (question.type) {
    case 'choice': case 'listen': return optionText(question, value);
    case 'multi': return (Array.isArray(value) ? value : []).map(i => optionText(question, i)).join('、');
    case 'spot': return `${partsRight(question, value).filter(Boolean).length} / ${pickCount(question)}`;
    case 'label': return question.labels.map((_, i) => `${i + 1}. ${labelWords(question)[value[i]] ?? '　'}`).join('\n');
    case 'mark': { const pieces = textPieces(question); let last = -2; return (Array.isArray(value) ? value : []).reduce((made, i) => { const joinOn = i === last + 1 && pieces[i]?.target !== undefined && pieces[i].target === pieces[last]?.target; last = i; return made + (made && !joinOn ? '、' : '') + (pieces[i]?.text || ''); }, ''); }
    case 'fix': { const pieces = textPieces(question); return [...fixesOf(value)].map(([i, text]) => `${pieces[i]?.text || ''} → ${text || '✗'}`).join('\n'); }
    case 'punct': { let at = 0; return punctParts(question.text).map(part => part.mark ? value?.[at++] || '＿' : part.text).join(''); }
    case 'tool': return toolText(question, value);
    case 'fill': { let at = 0; return parseBlanks(question.text).map(part => part.accept ? `【${value[at++] || '　'}】` : part.text).join(''); }
    case 'sort': return question.groups.map((group, g) => `${group.name}：${sortItems(question).filter((_, i) => value[i] === g).map(item => item.text).join('、')}`).join('\n');
    case 'order': return value.map(i => question.items[i]).join(question.layout === 'steps' ? ' → ' : wordGap(question.items));
    case 'match': return question.pairs.map((pair, i) => `${pair[0]} ＝ ${question.pairs[value[i]]?.[1] ?? '　'}`).join('\n');
    case 'dictation': return value.strokes ? `✎ ${question.word}` : value.text ?? '';
    case 'word': return [wroteWord(question, value) ? `✎ ${question.word}` : '', Number.isFinite(value.score) ? `${value.score}%` : ''].filter(Boolean).join(' ');
    case 'short': case 'speak': case 'write': case 'photo': return shortAnswer(value).text;
    default: return String(value);
  }
}

// ---------------------------------------------------------------- reading aloud
const MAX_RECORDING = 120, MAX_TRACK = 300; // seconds
// Read a sentence at a time, so the page can show which one is being read.
// Joined together the pieces are exactly the text given.
const sentences = text => String(text ?? '').match(/[\s\S]*?(?:[。！？!?；]+|\.(?=\s|$))[」』”’"）)]*\s*|[\s\S]+$/g)?.filter(Boolean) || [];
function speechLang(text, subject) {
  if (/\p{Script=Han}/u.test(text)) return subject === 'putonghua' ? 'zh-CN' : 'zh-HK';
  return subject === 'english' || /[A-Za-z]/.test(text) ? 'en-GB' : 'zh-HK';
}
// Voices skip or misread sums, prices and gaps, so these are put into words.
function spokenText(text, subject) {
  let said = String(text ?? '');
  const chinese = speechLang(said, subject) !== 'en-GB';
  said = said.replace(/_{2,}|（[\s　]*）|\([\s　]*\)/g, chinese ? ' 空格 ' : ' blank ').replace(/\p{Extended_Pictographic}|\uFE0F/gu, '');
  if (chinese) said = said.replace(/\$\s?(\d[\d,.]*\d|\d)(\s*元)?/g, '$1元');
  if (subject === 'math') {
    const words = chinese ? { and: '又', '×': '乘', '÷': '除以', '+': '加', '-': '減', '=': '等於' } : { and: 'and', '×': 'times', '÷': 'divided by', '+': 'plus', '-': 'minus', '=': 'equals' };
    const over = (top, bottom) => chinese ? `${bottom}分之${top}` : `${top} over ${bottom}`;
    said = said.replace(/(\d+)\s+(\d+)\s*\/\s*(\d+)/g, (_, whole, top, bottom) => `${whole} ${words.and} ${over(top, bottom)}`)
      .replace(/(\d+)\s*\/\s*(\d+)/g, (_, top, bottom) => over(top, bottom))
      .replace(/([\d)）之分])\s*[−–-]\s*(?=[\d(（?？])/g, `$1 ${words['-']} `).replace(/[×÷+=]/g, sign => ` ${words[sign]} `);
  }
  said = said.replace(/\s+/g, ' ').trim();
  return /[\p{L}\p{N}]/u.test(said) ? said : '';
}

// "zoeng2 daai6" or "zoeng2daai6" → ['zoeng2', 'daai6'], or null when it is not Jyutping.
const SYLLABLE = /^(?:(?:gw|kw|ng|[bpmfdtnlgkhwzcsj])?(?:aa(?:ng|[iumnptk])?|a(?:ng|[iumnptk])|e(?:ng|[iumnptk])?|i(?:ng|[umnptk])?|o(?:ng|[iumnptk])?|u(?:ng|[imnptk])?|oe(?:ng|[ntk])?|eo[int]|yu[nt]?)|h?(?:m|ng))[1-6]$/;
function parseJyutping(text) {
  const plainText = String(text ?? '').normalize('NFKC').toLowerCase().replace(/[\s,，、-]+/g, '');
  const parts = plainText.match(/[a-z]+[1-6]/g) || [];
  return parts.length && parts.join('') === plainText && parts.every(part => SYLLABLE.test(part)) ? parts : null;
}
// The reading of a word, one syllable to a character, or '' when it does not fit.
const jyutpingOf = question => { const sounds = parseJyutping(question.jyutping); return sounds?.length === Array.from(question.word || '').length ? sounds.join(' ') : ''; };
// Something pupils are to listen to, without seeing the words.
const isHeard = passage => passage?.mode === 'listen' && Boolean(passage.audio || String(passage.text || '').trim());
const heardLines = text => passageLines(text).flatMap(paragraph => paragraph.map((line, i) => ({ text: line, gap: i === paragraph.length - 1 ? 600 : 200 })));
// Everything that can be read aloud, in reading order. A part says where it is on
// the page ("at") and how long to pause after it. Things a pupil must put in order
// or match are read in a mixed order, so listening never gives an answer away.
// A word for dictation is always included, unless the teacher recorded it.
function readingGroups(content) {
  const { subject, passage = {}, questions = [] } = content;
  const groups = [];
  const add = (key, list) => {
    const parts = list.map(({ text, at, gap = 350, lang, slow, jyutping }) => { const say = spokenText(text, subject); return { say, at, gap, lang: lang || speechLang(say, subject), ...(slow ? { slow } : {}), ...(jyutping ? { jyutping } : {}) }; }).filter(part => part.say);
    if (parts.length) groups.push({ key, parts });
  };
  const aloud = content.readAloud !== false;
  const heard = isHeard(passage);
  if ((aloud || heard) && passage.text && passage.text.trim() && !(heard && passage.audio)) {
    const list = heard ? heardLines(passage.text) : passage.title ? [{ text: passage.title, gap: 600 }] : [];
    let s = 0;
    if (!heard) for (const paragraph of passageLines(passage.text)) paragraph.forEach((text, i) => list.push({ text, at: `[data-s="${s++}"]`, gap: i === paragraph.length - 1 ? 450 : 0 }));
    // Long passages are recorded in pieces, which can be made side by side.
    let piece = [], size = 0, n = 0;
    for (const part of list) {
      if (size && size + part.text.length > 250) { add(`p${n++}`, piece); piece = []; size = 0; }
      piece.push(part); size += part.text.length;
    }
    add(`p${n}`, piece);
  }
  for (const question of questions) {
    // A word to say is always read in Cantonese, with the very reading that is scored.
    if (question.type === 'word') { if (question.word && !question.audio) add(`w:${question.id}`, [{ text: question.word, slow: true, lang: 'zh-HK', jyutping: jyutpingOf(question) }]); continue; }
    if (question.type === 'dictation') {
      if (question.word && !question.audio) add(`w:${question.id}`, [{ text: question.word, slow: true, lang: question.lang === 'en' ? 'en-GB' : subject === 'putonghua' ? 'zh-CN' : 'zh-HK' }]);
      continue;
    }
    if (question.type === 'listen' && !question.audio) add(`l:${question.id}`, heardLines(question.script));
    // How it should sound, for a pupil to follow before reading it out.
    if (question.type === 'speak' && question.text && question.model !== false) { let line = 0; add(`s:${question.id}`, passageLines(question.text).flatMap(paragraph => paragraph.map(text => ({ text, at: `[data-line="${line++}"]`, gap: 250 })))); }
    if (!aloud) continue;
    const mixed = count => shuffled(count, `read:${question.id}`);
    const list = [{ text: question.prompt, at: '.question h2', gap: 500 }];
    if (WITH_OPTIONS.includes(question.type)) question.options.forEach((text, i) => list.push({ text, at: `[data-option="${i}"]`, gap: 550 })); // The page marks each option, so its letter is not read out.
    else if (question.type === 'fill') {
      const blanks = blanksOf(question);
      list.push({ text: parseBlanks(question.text).map(part => part.accept ? '____' : part.text).join(''), at: '.filltext' });
      if (question.bank) { const words = [...blanks.map(blank => blank.accept[0]), ...(question.extras || [])]; mixed(words.length).forEach(i => list.push({ text: words[i], at: `[data-word="${words[i].replace(/["\\]/g, '\\$&')}"]` })); }
    } else if (question.type === 'mark') list.push({ text: textPieces(question).map(piece => piece.text).join(''), at: '.marktext' });
    else if (question.type === 'sort') {
      question.groups.forEach((group, i) => list.push({ text: group.name, at: `.bin:nth-child(${i + 1}) h4` }));
      const items = sortItems(question);
      mixed(items.length).forEach(i => list.push({ text: items[i].text, at: `[data-item="${i}"]` }));
    } else if (question.type === 'label') {
      const words = labelWords(question);
      mixed(words.length).forEach(i => list.push({ text: words[i], at: `[data-item="${i}"]` }));
    } else if (question.type === 'match') {
      question.pairs.forEach((pair, i) => list.push({ text: pair[0], at: `.pair:nth-child(${i + 1}) .left` }));
      mixed(question.pairs.length).forEach(i => list.push({ text: question.pairs[i][1], at: `[data-item="${i}"]` }));
    } else if (question.type === 'order') mixed(question.items.length).forEach(i => list.push({ text: question.items[i], at: `[data-next="${i}"],[data-back="${i}"]` }));
    add(`q:${question.id}`, list);
  }
  return groups;
}
const passageLines = text => String(text || '').split('\n').filter(line => line.trim()).map(sentences);

// ---------------------------------------------------------------- order on screen
// The same pupil always gets the same arrangement, on any device.
function shuffled(length, seed) {
  let h = 2166136261;
  for (const char of String(seed)) h = Math.imul(h ^ char.codePointAt(0), 16777619);
  const random = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const out = Array.from({ length }, (_, i) => i);
  for (let i = length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  if (length > 1 && out.every((value, i) => value === i)) out.push(out.shift());
  return out;
}

// ---------------------------------------------------------------- checking
const clip = (value, max) => String(value ?? '').replace(/\u0000/g, '').trim().slice(0, max);
const list = (value, count, max) => (Array.isArray(value) ? value : []).map(item => clip(item, max)).filter(Boolean).slice(0, count);
const mediaId = value => /^[0-9a-f-]{36}$/.test(value || '') ? value : '';

const count = (value, max) => Math.min(max, Math.max(0, Number.parseInt(value, 10) || 0));
// A place in a picture: a percentage with one decimal.
const percent = value => Math.round(Math.min(100, Math.max(0, Number(value) || 0)) * 10) / 10;
function cleanArea(area) {
  const x = Math.min(98, percent(area?.x)), y = Math.min(98, percent(area?.y));
  return { x, y, w: percent(Math.min(100 - x, Math.max(2, percent(area?.w)))), h: percent(Math.min(100 - y, Math.max(2, percent(area?.h)))) };
}
// Keeps only the fields a question type uses, so nothing else is ever stored.
function clean(input) {
  const type = TYPES.includes(input?.type) ? input.type : null;
  if (!type) return null;
  const question = { id: /^[\w-]{1,40}$/.test(input.id || '') ? input.id : '', type, prompt: clip(input.prompt, 1000) };
  for (const [key, max] of [['hint', 500], ['explain', 800], ['evidence', 500]]) if (clip(input[key], max)) question[key] = clip(input[key], max);
  if (mediaId(input.image)) question.image = input.image;
  if (input.byAi === true) question.byAi = true;
  if (/^[A-Z0-9-]{4,40}$/.test(input.bankId || '')) question.bankId = input.bankId;
  if (/^[1-6][NAMSD]\d$/.test(input.unitCode || '')) question.unitCode = input.unitCode;
  if (WITH_OPTIONS.includes(type)) {
    question.options = (Array.isArray(input.options) ? input.options : []).map(item => clip(item, 300)).slice(0, 6);
    const images = question.options.map((_, i) => mediaId(input.images?.[i]));
    if (images.some(Boolean)) question.images = images;
    if (type === 'multi') question.answers = [...new Set(Array.isArray(input.answers) ? input.answers : [])].filter(i => Number.isInteger(i) && i >= 0 && i < question.options.length).sort((a, b) => a - b);
    else question.answer = Number.isInteger(input.answer) ? input.answer : -1;
    if (type === 'listen') {
      question.script = clip(input.script, 1500);
      question.plays = count(input.plays, 5);
      if (mediaId(input.audio)) question.audio = input.audio;
    }
  } else if (type === 'spot') {
    question.areas = (Array.isArray(input.areas) ? input.areas : []).slice(0, 10).map(cleanArea);
    question.pick = count(input.pick, 10);
  } else if (type === 'label') {
    question.labels = (Array.isArray(input.labels) ? input.labels : []).slice(0, 12).map(label => ({ x: percent(label?.x), y: percent(label?.y), text: clip(label?.text, 40) }));
    question.extras = list(input.extras, 5, 40);
  } else if (['mark', 'fix', 'punct'].includes(type)) {
    question.text = String(input.text ?? '').replace(/\u0000/g, '').slice(0, 1500);
  } else if (type === 'tool') {
    question.tool = TOOLS.includes(input.tool) ? input.tool : 'clock';
    if (Object.hasOwn(UNIT_TASKS,question.tool)) {
      const task = unitTask(question.tool,input.major,Number(input.minor ?? 0));
      Object.assign(question,task || {mode:'read',major:0,minor:0,unit:UNIT_TASKS[question.tool].small,answer:''});
    } else if (Object.hasOwn(DIAGRAMS, question.tool)) {
      const spec = DIAGRAMS[question.tool];
      const parsed = reading(question.tool, Number(input.step), Number(input.tick), Number(input.start ?? 0),input.unit);
      Object.assign(question, parsed || {mode:'read', step:spec.steps[0], tick:0, start:0, unit:spec.unit, answer:''});
    } else if (question.tool==='polygon') {
      question.sides=Math.max(3,count(input.sides,10));
      question.mode='read';
      question.answer=String(question.sides);
    } else if (question.tool === 'clock') {
      question.mode = input.mode === 'read' ? 'read' : 'set';
      question.time = Number.isInteger(input.time) ? Math.min(719, Math.max(0, input.time)) : parseTime(input.time) ?? -1;
    } else if (question.tool === 'line') {
      Object.assign(question, { from: clip(input.from ?? '0', 20), to: clip(input.to ?? '10', 20), parts: Math.max(2, count(input.parts, 20)), ends: input.ends === true, answer: clip(input.answer, 20) });
    } else if (question.tool === 'fraction') {
      Object.assign(question, { shape: input.shape === 'circle' ? 'circle' : 'bar', parts: Math.max(2, count(input.parts, 24)), answer: clip(input.answer, 20) });
    } else {
      question.mode = input.mode === 'draw' ? 'draw' : 'read';
      if(question.mode==='read' && CHARTS.includes(input.chartKind)) question.chartKind=input.chartKind;
      question.title = clip(input.title, 60);
      question.step = Math.max(1, count(input.step ?? 1, 1000));
      question.bars = (Array.isArray(input.bars) ? input.bars : []).slice(0, 8).map(bar => ({ name: clip(bar?.name, 20), value: count(bar?.value, 20000) }));
      question.unit = clip(input.unit, 20);
      if (question.mode === 'read') question.answer = clip(input.answer, 40);
    }
  } else if (type === 'speak') {
    question.text = clip(input.text, 1000);
    question.model = input.model !== false;
  } else if (type === 'write') {
    question.hand = handOf(input);
    question.min = count(input.min, 1000);
    question.words = list(input.words, 12, 30);
    if (clip(input.sample, 1500)) question.sample = clip(input.sample, 1500);
  } else if (type === 'photo') {
    question.photos = Math.max(1, count(input.photos, MAX_PHOTOS));
  } else if (type === 'fill') {
    question.text = String(input.text ?? '').slice(0, 2000);
    question.bank = Boolean(input.bank);
    question.extras = list(input.extras, 8, 60);
    // Wrong words the AI thought of, for the teacher to tick.
    if (list(input.spare, 12, 60).length) question.spare = list(input.spare, 12, 60);
  } else if (type === 'sort') {
    question.groups = (Array.isArray(input.groups) ? input.groups : []).slice(0, 4).map(group => ({ name: clip(group?.name, 60), items: list(group?.items, 10, 100) }));
  } else if (type === 'order') {
    question.items = list(input.items, 14, 200);
    question.alternatives = (Array.isArray(input.alternatives) ? input.alternatives : []).map(order => list(order, 14, 200)).filter(order => order.length).slice(0, 30);
    question.layout = input.layout === 'steps' ? 'steps' : 'sentence';
  } else if (type === 'match') {
    question.pairs = (Array.isArray(input.pairs) ? input.pairs : []).slice(0, 8).map(pair => [clip(pair?.[0], 120), clip(pair?.[1], 120)]);
  } else if (type === 'dictation') {
    question.word = clip(input.word, 60);
    question.lang = input.lang === 'en' ? 'en' : 'zh';
    question.write = question.lang === 'zh' && input.write !== false;
    if (mediaId(input.audio)) question.audio = input.audio;
    if (clip(input.meaning, 120)) question.meaning = clip(input.meaning, 120);
  } else if (type === 'word') {
    question.word = Array.from(clip(input.word, 40)).slice(0, 12).join('');
    question.jyutping = clip(input.jyutping, 100);
    question.jyutping = jyutpingOf(question) || question.jyutping;
    question.write = input.write !== false;
    question.say = input.say !== false;
    if (mediaId(input.audio)) question.audio = input.audio;
    if (clip(input.meaning, 120)) question.meaning = clip(input.meaning, 120);
  } else if (type === 'calc') {
    const task=unitTask(input.tool,input.major,Number(input.minor ?? 0));
    if(task && task.prompt===question.prompt && task.answer===String(input.answer) && task.unit===input.unit) Object.assign(question,unitCalculation(task));
    question.answer = clip(input.answer, 40);
    if (clip(input.unit, 20)) question.unit = clip(input.unit, 20);
    if (clip(input.expression, 200)) question.expression = clip(input.expression, 200);
  } else {
    if (clip(input.sample, 800)) question.sample = clip(input.sample, 800);
    question.voice = input.voice !== false;
  }
  return question;
}

// Quotation marks are ignored, and a quote may leave out the middle with 「……」.
const bare = value => joined(String(value ?? '').replace(/[「」『』“”"]/g, ''));
const quoted = (passage, quote) => String(quote).split(/…+|\.{2,}/).map(bare).filter(Boolean).every(part => bare(passage).includes(part));
// The AI often changes a word or two of the sentence it copies. The sentence it means is
// then taken from the text itself. With no sentence close enough, its own words stay, and
// the teacher is asked to check.
const pairsOf = value => { const text = bare(value).replace(/[，。、！？；：,.!?;:]/g, ''); return Array.from({ length: Math.max(0, text.length - 1) }, (_, i) => text.slice(i, i + 2)); };
function supported(passage, quote) {
  if (quoted(passage, quote)) return quote;
  const lines = passage.split('\n').flatMap(line => sentences(line)).map(line => line.trim()).filter(Boolean);
  const found = String(quote).split(/…+|\.{3,}|\n/).flatMap(part => sentences(part)).map(part => part.trim()).filter(part => bare(part).length > 1).map(part => {
    if (quoted(passage, part)) return part;
    const wanted = pairsOf(part);
    const [best, line] = lines.map(line => { const has = new Set(pairsOf(line)); return [wanted.length ? wanted.filter(item => has.has(item)).length / wanted.length : 0, line]; }).sort((a, b) => b[0] - a[0])[0] || [0];
    return best >= 0.6 ? line : null;
  });
  return found.length && found.every(Boolean) ? [...new Set(found)].join('……') : quote;
}
const duplicates = items => new Set(items.map(joined)).size !== items.length;
// Codes, not sentences: the page shows them in the reader's language.
// "stop" keeps a homework from being given out; "look" only asks the teacher to check.
function problems(question, passage = '') {
  const found = [];
  const stop = code => found.push({ level: 'stop', code });
  const look = code => found.push({ level: 'look', code });
  if (!question.prompt && !['fill', 'dictation', 'word', 'fix', 'punct'].includes(question.type)) stop('prompt');
  if (WITH_OPTIONS.includes(question.type)) {
    const many = question.type === 'multi';
    if (question.type === 'listen' && !question.script && !question.audio) stop('script');
    if (question.options.length < 2 || question.options.some((option, i) => !option && !question.images?.[i])) stop('options');
    else if (many ? !question.answers.length : !(question.answer >= 0 && question.answer < question.options.length)) stop(many ? 'answers' : 'answer');
    else if (many && question.answers.length === question.options.length) look('allRight');
    if (duplicates(question.options.filter((option, i) => option && !question.images?.[i]))) stop('sameOptions');
  } else if (question.type === 'spot') {
    if (!question.image) stop('picture'); else if (!question.areas.length) stop('areas');
  } else if (question.type === 'label') {
    if (!question.image) stop('picture'); else if (question.labels.length < 2 || question.labels.some(label => !label.text)) stop('labels');
    if (question.extras.some(extra => question.labels.some(label => sameText(label.text, extra)))) stop('sameLabels');
  } else if (question.type === 'mark') {
    if (!targetCount(question)) stop('targets');
    if (/>/.test(markSource(question.text))) look('fixInMark');
  } else if (question.type === 'fix') {
    const wrong = textPieces(question).filter(piece => piece.accept);
    if (!wrong.length) stop('fixes');
    else if (wrong.some(piece => piece.accept.some(item => exact(item) === exact(piece.text)))) stop('sameFix');
    if (wrong.some(piece => piece.accept.includes(''))) look('emptyFix');
  } else if (question.type === 'punct') {
    if (!punctMarks(question).length) stop('puncts');
  } else if (question.type === 'tool') {
    if (Object.hasOwn(UNIT_TASKS,question.tool)) {
      if (!unitTask(question.tool,question.major,question.minor)) stop('reading');
    } else if (Object.hasOwn(DIAGRAMS, question.tool)) {
      if (!reading(question.tool,question.step,question.tick,question.start)) stop('reading');
    } else if (question.tool==='polygon') { if (!question.sides) stop('reading'); }
    else if (question.tool === 'clock') { if (question.time < 0) stop('time'); }
    else if (question.tool === 'line') { if (!lineTicks(question).length) stop('line'); else if (lineAnswer(question) < 0) stop('lineAnswer'); }
    else if (question.tool === 'fraction') { if (!partsToColour(question)) stop('fraction'); }
    else {
      if(question.chartKind==='pie' && question.bars.reduce((n,b)=>n+b.value,0)!==100) stop('pieTotal');
      if(question.chartKind==='icons' && question.bars.some(b=>b.value>20)) stop('bars');
      if (question.bars.length < 2 || question.bars.some(bar => !bar.name)) stop('bars');
      else if (question.chartKind!=='pie' && chartTop(question) / question.step > 25) stop('step');
      if (question.mode === 'draw' && question.bars.some(bar => bar.value % question.step && bar.value % (question.step / 2))) look('barStep');
      if (question.mode === 'read' && !parseNumber(question.answer)) stop('number');
      if (question.mode === 'draw' && !question.bars.some(bar => bar.value)) stop('bars');
    }
  } else if (question.type === 'fill') {
    const blanks = blanksOf(question);
    if (!blanks.length) stop('blanks');
    if (question.bank && blanks.length === 1 && !question.extras.length) look('bankAlone');
    if (question.bank && question.extras.some(extra => blanks.some(blank => blank.accept.some(item => sameText(item, extra))))) look('bankAnswer');
    if (blanks.some(blank => blank.accept.some(item => item.length > 1 && bare(question.prompt).includes(bare(item))))) look('answerShown');
    if (passage && blanks.some(blank => !blank.accept.some(item => joined(passage).includes(joined(item))))) look('notInPassage');
  } else if (question.type === 'sort') {
    if (question.groups.length < 2 || question.groups.some(group => !group.name || !group.items.length)) stop('groups');
    if (duplicates(question.groups.flatMap(group => group.items))) stop('sameItems');
  } else if (question.type === 'order') {
    if (question.items.length < 2) stop('items');
    const sorted = items => items.map(joined).sort().join('\n');
    if ((question.alternatives || []).some(order => sorted(order) !== sorted(question.items))) stop('alternatives');
  } else if (question.type === 'match') {
    if (question.pairs.length < 2 || question.pairs.some(pair => !pair[0] || !pair[1])) stop('pairs');
    if (duplicates(question.pairs.map(pair => pair[0])) || duplicates(question.pairs.map(pair => pair[1]))) stop('samePairs');
  } else if (question.type === 'dictation') {
    if (!question.word) stop('word');
    else if (question.write && !/^\p{Script=Han}+$/u.test(question.word)) stop('writeHan');
  } else if (question.type === 'word') {
    if (!question.word) stop('word');
    else if (!/^\p{Script=Han}+$/u.test(question.word)) stop('wordHan');
    else if (question.jyutping && !jyutpingOf(question)) stop('jyutping');
    if (!question.write && !question.say) stop('steps');
  } else if (question.type === 'calc') {
    if (!parseNumber(question.answer)) stop('number');
    else if (question.expression) {
      const worked = evaluate(question.expression);
      if (!worked) look('expression');
      else if (!sameNumber(showNumber(worked), question.answer)) look('expressionAnswer');
    }
  }
  if (passage && question.evidence && !quoted(passage, supported(passage, question.evidence))) look('evidence');
  if (passage && question.byAi && !question.evidence && !['listen', 'speak', 'write', 'fix', 'punct', 'mark', 'word'].includes(question.type)) look('noEvidence');
  if (hasSimplified([question.prompt, question.text, question.word, question.script, ...(question.labels || []).map(label => label.text), ...(question.options || []), ...(question.items || []),
    ...(question.pairs || []).flat(), ...(question.groups || []).flatMap(group => [group.name, ...group.items])].join(''))) look('simplified');
  return found;
}
// Only characters that are never correct in Traditional Chinese.
const SIMPLIFIED = new Set('们这个为说时过还进远从会对开关问间见现觉学习书写读语词课题师爱妈爷让认识谁请谢话电车东风飞马鸟鱼龙门头长张场块坏声图国园圆边达运动劳务员听级红绿蓝颜钱银铁错钟闹闪闭灯热乐兴华业丛两严丧临举义乌买乱争亏亚产亲仅价众优伞伟传伤伦伪体侠侧侦债倾偿储儿党兰养兽农决况冻减凤凭击则刚创删剧剑剂劝办励劲势发别'.split(''));
const hasSimplified = text => Array.from(String(text || '')).some(char => SIMPLIFIED.has(char));

return { byTeacher, levelOf, wroteWord, jyutpingOf, PASS_SAYING, HALF_SAYING, MAX_SAYINGS, SAYING_SECONDS, HANDS, handOf, photosMost, GROUPS, MANUAL, LEVELS, CHARTS, unitCalculation, TOOLS, UNIT_TASKS, unitTask, DIAGRAMS, CONVERSIONS, readingPrompt, reading, MAX_PHOTOS, textPieces, targetCount, targetsText, cutWords, fixesOf, marksFound, corrects, fixesFound, punctParts, punctMarks, punctChoices, parseTime, showTime, lineTicks, lineAnswer, partsToColour, chartTop, lengthOf, TYPES, AI_TYPES, WITH_OPTIONS, optionText, labelWords, pickCount, inArea, isHeard, MAX_QUESTIONS, MAX_RECORDING, MAX_TRACK, shortAnswer, sentences, speechLang, spokenText, parseJyutping, readingGroups, passageLines, plain, sameText, parseBlanks, blanksOf, acceptBlank, parseNumber, sameNumber, showNumber, evaluate,
  sortItems, partsRight, maxTries, markOf, markHomework, answered, unanswered, questionCue, correctText, answerText, shuffled, clean, problems, quoted, supported, bare, hasSimplified };
});
