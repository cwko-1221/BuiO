// Question types, marking and checking for 網上功課. The pupil's page uses this
// file to mark each answer at once with no request; the server uses the same
// file for the marks it stores, so what a pupil sees is what the teacher gets.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BuiHomeworkCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

const TYPES = ['choice', 'fill', 'sort', 'order', 'match', 'dictation', 'calc', 'short'];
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

// ---------------------------------------------------------------- marking
const sortItems = question => question.groups.flatMap((group, index) => group.items.map(text => ({ text, group: index })));
const STROKE_MISTAKES = 2;

// Which parts of an answer are right. One entry for each blank, item or pair.
function partsRight(question, value) {
  switch (question.type) {
    case 'choice': return [Number.isInteger(value) && value === question.answer];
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
    case 'calc': return [sameNumber(value, question.answer)];
    default: return [];
  }
}
// A two-way choice has nothing left to think about after a wrong answer.
function maxTries(question) {
  if (question.type === 'short') return 1;
  return question.type === 'choice' && question.options.length < 3 ? 1 : 2;
}
// Right first time earns the whole mark, right on the second try half.
// Returns null while an answer is waiting for the teacher.
function markOf(question, tries, teacherMark) {
  if (question.type === 'short') return typeof teacherMark === 'number' ? teacherMark : null;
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
// A short answer is typed, spoken or both: plain text, or { text, audio }.
const shortAnswer = value => value && typeof value === 'object' && !Array.isArray(value) ? { text: String(value.text ?? ''), audio: mediaId(value.audio) } : { text: Array.isArray(value) ? '' : String(value ?? ''), audio: '' };
function answered(question, tries) {
  if (!Array.isArray(tries) || !tries.length) return false;
  if (question.type === 'short') { const { text, audio } = shortAnswer(tries[0]); return Boolean(text.trim() || audio); }
  return tries.length >= maxTries(question) || partsRight(question, tries[tries.length - 1]).every(Boolean);
}
const unanswered = (questions, answers = {}) => questions.filter(question => !answered(question, answers[question.id]));

// ---------------------------------------------------------------- showing answers
function correctText(question) {
  switch (question.type) {
    case 'choice': return question.options[question.answer];
    case 'fill': return parseBlanks(question.text).map(part => part.accept ? `【${part.accept[0]}】` : part.text).join('');
    case 'sort': return question.groups.map(group => `${group.name}：${group.items.join('、')}`).join('\n');
    case 'order': return question.items.join(question.layout === 'steps' ? ' → ' : wordGap(question.items));
    case 'match': return question.pairs.map(pair => pair.join(' ＝ ')).join('\n');
    case 'dictation': return question.word;
    case 'calc': return `${question.answer}${question.unit ? ` ${question.unit}` : ''}`;
    default: return question.sample || '';
  }
}
const wordGap = items => items.every(item => /^[\x00-\x7f]+$/.test(item)) ? ' ' : '';
function answerText(question, value) {
  if (value === undefined || value === null) return '';
  switch (question.type) {
    case 'choice': return question.options[value] ?? '';
    case 'fill': { let at = 0; return parseBlanks(question.text).map(part => part.accept ? `【${value[at++] || '　'}】` : part.text).join(''); }
    case 'sort': return question.groups.map((group, g) => `${group.name}：${sortItems(question).filter((_, i) => value[i] === g).map(item => item.text).join('、')}`).join('\n');
    case 'order': return value.map(i => question.items[i]).join(question.layout === 'steps' ? ' → ' : wordGap(question.items));
    case 'match': return question.pairs.map((pair, i) => `${pair[0]} ＝ ${question.pairs[value[i]]?.[1] ?? '　'}`).join('\n');
    case 'dictation': return value.strokes ? `✎ ${question.word}` : value.text ?? '';
    case 'short': return shortAnswer(value).text;
    default: return String(value);
  }
}

// ---------------------------------------------------------------- reading aloud
const MAX_RECORDING = 120; // seconds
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
// Everything that can be read aloud, in reading order. A part says where it is on
// the page ("at") and how long to pause after it. Things a pupil must put in order
// or match are read in a mixed order, so listening never gives an answer away.
// A word for dictation is always included, unless the teacher recorded it.
function readingGroups(content) {
  const { subject, passage = {}, questions = [] } = content;
  const groups = [];
  const add = (key, list) => {
    const parts = list.map(({ text, at, gap = 350, lang, slow }) => { const say = spokenText(text, subject); return { say, at, gap, lang: lang || speechLang(say, subject), ...(slow ? { slow } : {}) }; }).filter(part => part.say);
    if (parts.length) groups.push({ key, parts });
  };
  const aloud = content.readAloud !== false;
  if (aloud && passage.text && passage.text.trim()) {
    const list = passage.title ? [{ text: passage.title, gap: 600 }] : [];
    let s = 0;
    for (const paragraph of passageLines(passage.text)) paragraph.forEach((text, i) => list.push({ text, at: `[data-s="${s++}"]`, gap: i === paragraph.length - 1 ? 450 : 0 }));
    // Long passages are recorded in pieces, which can be made side by side.
    let piece = [], size = 0, n = 0;
    for (const part of list) {
      if (size && size + part.text.length > 250) { add(`p${n++}`, piece); piece = []; size = 0; }
      piece.push(part); size += part.text.length;
    }
    add(`p${n}`, piece);
  }
  for (const question of questions) {
    if (question.type === 'dictation') {
      if (question.word && !question.audio) add(`w:${question.id}`, [{ text: question.word, slow: true, lang: question.lang === 'en' ? 'en-GB' : subject === 'putonghua' ? 'zh-CN' : 'zh-HK' }]);
      continue;
    }
    if (!aloud) continue;
    const mixed = count => shuffled(count, `read:${question.id}`);
    const list = [{ text: question.prompt, at: '.question h2', gap: 500 }];
    if (question.type === 'choice') question.options.forEach((text, i) => list.push({ text: `${'ABCDEF'[i]}${speechLang(text, subject) === 'en-GB' ? ', ' : '，'}${text}`, at: `[data-option="${i}"]` }));
    else if (question.type === 'fill') {
      const blanks = blanksOf(question);
      list.push({ text: parseBlanks(question.text).map(part => part.accept ? '____' : part.text).join(''), at: '.filltext' });
      if (question.bank) { const words = [...blanks.map(blank => blank.accept[0]), ...(question.extras || [])]; mixed(words.length).forEach(i => list.push({ text: words[i], at: `[data-word="${words[i].replace(/["\\]/g, '\\$&')}"]` })); }
    } else if (question.type === 'sort') {
      question.groups.forEach((group, i) => list.push({ text: group.name, at: `.bin:nth-child(${i + 1}) h4` }));
      const items = sortItems(question);
      mixed(items.length).forEach(i => list.push({ text: items[i].text, at: `[data-item="${i}"]` }));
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

// Keeps only the fields a question type uses, so nothing else is ever stored.
function clean(input) {
  const type = TYPES.includes(input?.type) ? input.type : null;
  if (!type) return null;
  const question = { id: /^[\w-]{1,40}$/.test(input.id || '') ? input.id : '', type, prompt: clip(input.prompt, 1000) };
  for (const [key, max] of [['hint', 500], ['explain', 800], ['evidence', 500]]) if (clip(input[key], max)) question[key] = clip(input[key], max);
  if (mediaId(input.image)) question.image = input.image;
  if (input.byAi === true) question.byAi = true;
  if (type === 'choice') {
    question.options = (Array.isArray(input.options) ? input.options : []).map(item => clip(item, 300)).slice(0, 6);
    question.answer = Number.isInteger(input.answer) ? input.answer : -1;
  } else if (type === 'fill') {
    question.text = String(input.text ?? '').slice(0, 2000);
    question.bank = Boolean(input.bank);
    question.extras = list(input.extras, 8, 60);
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
  } else if (type === 'calc') {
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
const duplicates = items => new Set(items.map(joined)).size !== items.length;
// Codes, not sentences: the page shows them in the reader's language.
// "stop" keeps a homework from being given out; "look" only asks the teacher to check.
function problems(question, passage = '') {
  const found = [];
  const stop = code => found.push({ level: 'stop', code });
  const look = code => found.push({ level: 'look', code });
  if (!question.prompt && !['fill', 'dictation'].includes(question.type)) stop('prompt');
  if (question.type === 'choice') {
    if (question.options.length < 2 || question.options.some(option => !option)) stop('options');
    else if (!(question.answer >= 0 && question.answer < question.options.length)) stop('answer');
    if (duplicates(question.options.filter(Boolean))) stop('sameOptions');
  } else if (question.type === 'fill') {
    const blanks = blanksOf(question);
    if (!blanks.length) stop('blanks');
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
  } else if (question.type === 'calc') {
    if (!parseNumber(question.answer)) stop('number');
    else if (question.expression) {
      const worked = evaluate(question.expression);
      if (!worked) look('expression');
      else if (!sameNumber(showNumber(worked), question.answer)) look('expressionAnswer');
    }
  }
  if (passage && question.evidence && !quoted(passage, question.evidence)) look('evidence');
  if (passage && question.byAi && !question.evidence) look('noEvidence');
  if (hasSimplified([question.prompt, question.text, question.word, ...(question.options || []), ...(question.items || []),
    ...(question.pairs || []).flat(), ...(question.groups || []).flatMap(group => [group.name, ...group.items])].join(''))) look('simplified');
  return found;
}
// Only characters that are never correct in Traditional Chinese.
const SIMPLIFIED = new Set('们这个为说时过还进远从会对开关问间见现觉学习书写读语词课题师爱妈爷让认识谁请谢话电车东风飞马鸟鱼龙门头长张场块坏声图国园圆边达运动劳务员听级红绿蓝颜钱银铁错钟闹闪闭灯热乐兴华业丛两严丧临举义乌买乱争亏亚产亲仅价众优伞伟传伤伦伪体侠侧侦债倾偿储儿党兰养兽农决况冻减凤凭击则刚创删剧剑剂劝办励劲势发别'.split(''));
const hasSimplified = text => Array.from(String(text || '')).some(char => SIMPLIFIED.has(char));

return { TYPES, MAX_QUESTIONS, MAX_RECORDING, shortAnswer, sentences, speechLang, spokenText, parseJyutping, readingGroups, passageLines, plain, sameText, parseBlanks, blanksOf, acceptBlank, parseNumber, sameNumber, showNumber, evaluate,
  sortItems, partsRight, maxTries, markOf, markHomework, answered, unanswered, correctText, answerText, shuffled, clean, problems, quoted, bare, hasSimplified };
});
