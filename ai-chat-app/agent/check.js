'use strict';

// Every figure in a file about pupils must have come from a look-up or a calculation.
const NUMBER = /(?<![\w.])\d[\d,]*(?:\.\d+)?/g;
const clean = text => String(text).replace(/X\d{3}|P\s?[1-6](?!\d)|T1A[1-3]|\d{4}[-/年]\d{1,2}(?:[-/月]\d{1,2}日?)?|\d{4}[-/]\d{4}|20\d\d(?:\s?年|學年)?|\d{1,2}\s?月(?:\s?\d{1,2}\s?日)?/g, ' ');
const numbersIn = text => (clean(text).match(NUMBER) || []).map(value => Number(value.replace(/,/g, ''))).filter(Number.isFinite);

function createSources() {
  const known = new Set();
  return {
    // [1,270,261] in a table is three figures, 「1,270」 in a sentence is one: both readings count.
    // A figure a script was given is not one it worked out, so what stands in `script` does not count.
    add(text, script = '') { const given = new Set(numbersIn(script)); for (const value of [...numbersIn(text), ...numbersIn(String(text).replace(/,/g, ' '))]) { if (given.has(value)) continue; known.add(value); known.add(Math.round(value)); known.add(Math.round(value * 10) / 10); } },
    /** Figures nobody can account for. Counts up to 12 (「3 位學生」) are left to the reader. */
    missing(text) { return [...new Set(numbersIn(text))].filter(value => !known.has(value) && !(Number.isInteger(value) && value <= 12)); },
  };
}
// What names a picture is no word: it is neither shown, nor checked, nor searched for pupils' names.
const PICTURES = ['picture', 'pictures', 'logo', 'draw', 'drawn', 'figure'];
/** Every string and number in an outline, one per line. */
function wordsOf(value) {
  if (Array.isArray(value)) return value.map(wordsOf).join('\n');
  if (value && typeof value === 'object') return Object.entries(value).filter(([key]) => !['layout', 'chart', 'filename', 'style', 'emoji', 'minutes', ...PICTURES].includes(key)).map(([, item]) => wordsOf(item)).join('\n');
  return value === undefined || value === null ? '' : String(value);
}
const mapText = (value, fn) => typeof value === 'string' ? fn(value) : Array.isArray(value) ? value.map(item => mapText(item, fn)) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, PICTURES.includes(key) ? item : mapText(item, fn)])) : value;

/** Two pieces of text that a pupil would read as the same. 1.2 is not 12. */
const same = text => String(text ?? '').trim().normalize('NFKC').replace(/(?<!\d)[.,]|[.,](?!\d)|[\s。、!?「」'"]/g, '').toLowerCase();
// A quiz needs a question that can be answered, not a heading such as 「小試身手 ①」.
const ASKS = /[?？]|[＿_]{2,}|□|[（(]\s*[)）]|哪|誰|甚麼|什麼|幾|多少|怎|如何|為何|是否|嗎|呢|下列|以下|(?:選出|找出|指出|算出|計算|求)(?!正確的?答案)|\d\s*[+\-−×÷*/=＝]\s*[\d?？]|(?:是|為|叫做?|等於|屬於|需要|可以|[=＝:：…])\s*$|\b(?:which|what|how|who|where|when|why|whose|choose|find|calculate|is|are|do|does|can)\b|\.{3}\s*$/i;
const JUDGED = /^(?:對|錯|正確|不正確|錯誤|是|不是|否|true|false|yes|no|right|wrong|[✓✔✗✘○×❌✅⭕])$/i;
const asksSomething = (title, options = []) => ASKS.test(String(title ?? '')) || (String(title ?? '').trim().length > 5 && options.length > 1 && options.every(option => JUDGED.test(String(option).trim())));

// ---------------------------------------------------------------- sums
const SIGNS = { times: '×', div: '÷', cdot: '·', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈', pm: '±', circ: '°', pi: 'π', triangle: '△', angle: '∠', square: '□', ldots: '…', dots: '…', quad: ' ', qquad: ' ', left: '', right: '', displaystyle: '' };
const RAISED = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
const unwrap = text => text.replace(/\$\$?([^$\n]+?)\$\$?/g, (whole, sum) => (/[\\^]/.test(sum) || (/^[\d\s+\-−×÷=/().<>_a-z]+$/i.test(sum) && !/^\s|[\s+\-−×÷=/]$/.test(sum)) ? sum : whole)).replace(/\\[()[\]]/g, '');
/** LaTeX -> what a teacher would type. A fraction gets the stroke ⁄, which the Word file draws upright. */
function plainMath(value) {
  let text = String(value);
  if (/[\\$]/.test(text)) {
    text = unwrap(text).replace(/\\(?:text|mathrm|mathbf|textbf|boxed)\s*\{([^{}]*)\}/g, '$1').replace(/(\d)\s*\\[dt]?frac/g, '$1 \\frac').replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_, a, b) => { const side = part => (/^[\p{L}\p{N}_ ＿□?？]*$/u.test(part.trim()) ? part.trim() : `(${part.trim()})`); return `${side(a)}⁄${side(b)}`; })
      .replace(/\\([a-zA-Z]+)/g, (whole, name) => SIGNS[name] ?? whole).replace(/\\([%$#&_{}])/g, '$1').replace(/\^\{?(\d)\}?/g, (_, n) => RAISED[n]).replace(/\^\{?°\}?/g, '°');
  }
  // 1/5 + 2/5 is a sum with fractions; 1/7 alone may be a place in class or a date.
  const sign = '[+\\-−×÷=＝<>]', part = '(?<![\\d/.⁄])(\\d{1,3})/(\\d{1,3})(?![\\d/.⁄])';
  for (let i = 0; i < 2; i++) text = text.replace(new RegExp(`${part}(?=\\s*${sign})`, 'g'), '$1⁄$2').replace(new RegExp(`(?<=${sign}\\s*(?:\\d+\\s+)?)${part}`, 'g'), '$1⁄$2');
  return text;
}

const SUM = '(?<![\\d/+\\-−×÷]\\s*)(\\d+(?:\\.\\d+)?(?:\\s*[+\\-−–×xX*÷/]\\s*\\d+(?:\\.\\d+)?)+)';
/** 「3 + 4 × 2」 worked out with the usual order of operations. */
function workOut(sum) {
  const parts = sum.replace(/[−–]/g, '-').replace(/[xX*]/g, '×').replace(/\//g, '÷').match(/\d+(?:\.\d+)?|[+\-×÷]/g), terms = [Number(parts[0])];
  for (let i = 1; i < parts.length; i += 2) { const value = Number(parts[i + 1]); if (parts[i] === '×') terms[terms.length - 1] *= value; else if (parts[i] === '÷') terms[terms.length - 1] /= value; else terms.push(parts[i] === '-' ? -value : value); }
  return terms.reduce((a, b) => a + b, 0);
}
// 17, 2.5, 3/5 or 1 1/2.
const VALUE = '(-?(?:\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:\\.\\d+)?))';
const amount = said => { const found = /^(-?)(?:(\d+)\s+)?(\d+)\/(\d+)$/.exec(said.trim()); return found ? (found[1] ? -1 : 1) * (Number(found[2] || 0) + found[3] / found[4]) : Number(said); };
/** Checks the sums on a worksheet against its answers, which stand beside them or under the same number on the answer page. */
function checkSums(text) {
  text = String(text).replaceAll('⁄', '/');
  const [body, ...rest] = text.split(/^\s*-{3,}\s*$/m), answers = new Map(), wrong = [];
  let right = 0;
  const judge = (label, sum, said) => { const real = workOut(sum); if (Math.abs(real - amount(said)) < 1e-6) right++; else wrong.push(`${label}${sum.trim()} = ${said}（應為 ${Math.round(real * 1000) / 1000}）`); };
  for (const found of String(text).matchAll(new RegExp(`${SUM}\\s*[=＝]\\s*\\**${VALUE}(?![\\d.%]|\\s*(?:…|\\.\\.\\.|餘|[rR]\\b|[+\\-−×÷/]|\\d))`, 'g'))) judge('', found[1], found[2]);
  const answerText = rest.join('\n');
  for (const found of answerText.matchAll(new RegExp(`^\\s*(\\d+)[.)、]\\s*\\**${VALUE}\\**\\s*(?:$|[=＝（(].*)`, 'gm'))) answers.set(found[1], found[2]);
  for (const found of answerText.matchAll(new RegExp(`^\\|\\s*(\\d+)[.)、]?\\s*\\|\\s*\\**${VALUE}\\**\\s*(?:[（(][^|]*)?\\|`, 'gm'))) if (!answers.has(found[1])) answers.set(found[1], found[2]);
  for (const found of body.matchAll(new RegExp(`^\\s*(\\d+)[.)、]\\s*${SUM}\\s*[=＝]\\s*[_＿\\s（）()]*$`, 'gm'))) if (answers.has(found[1])) judge(`第 ${found[1]} 題 `, found[2], answers.get(found[1]));
  return { right, wrong };
}

/** Plain text from a Word outline (either `content` Markdown or rich `blocks`), keeping page breaks (`---`) for checkSums. */
function docSumsText(outline) {
  if (!outline || typeof outline !== 'object') return '';
  if (typeof outline.content === 'string' && (!Array.isArray(outline.blocks) || !outline.blocks.length)) return outline.content;
  const cellText = cell => (cell && typeof cell === 'object' ? String(cell.text ?? cell.value ?? '') : String(cell ?? ''));
  const read = block => {
    if (!block) return '';
    if (typeof block === 'string') return block;
    const kind = String(block.type || block.kind || '').toLowerCase();
    if (kind === 'page' || kind === 'pagebreak' || kind === 'break') return '\n---\n';
    if (kind === 'item') return `${block.mark || ''} ${block.text || ''}`.trim();
    if (kind === 'grid' || kind === 'columns') return (block.items || []).map(cell => (typeof cell === 'string' ? cell : [cell?.title, cell?.prompt, cell?.text, ...(cell?.blocks || []).map(read)].filter(Boolean).join('\n'))).join('\n');
    if (kind === 'table') return (block.rows || []).map(row => `| ${(Array.isArray(row) ? row : []).map(c => cellText(c).replace(/\n/g, ' ')).join(' | ')} |`).join('\n');
    if (kind === 'box') return [block.prompt, block.text].filter(Boolean).join('\n');
    return [block.title, block.text, ...(Array.isArray(block.items) ? block.items.map(item => (typeof item === 'string' ? item : item?.text || '')) : [])].filter(Boolean).join('\n');
  };
  return (outline.blocks || []).map(read).filter(Boolean).join('\n');
}

/** The sums of a web presentation, each beside its answer. Wrong choices are meant to be wrong. */
function sumsIn(outline) {
  const beside = (sum, answer) => `${String(sum ?? '').replace(/\s*[=＝]?\s*[?？□＿_]*\s*$/, '')} = ${answer ?? ''}`;
  return outline.slides.flatMap(slide => [...[slide.title, slide.explain, slide.points, slide.sentences].flat().filter(Boolean).map(line => String(line).replace(/[[\]]/g, '')), ...(slide.layout === 'quiz' ? [beside(slide.title, slide.answer)] : []), ...(slide.pairs || []).map(pair => beside(pair?.left, pair?.right)), ...(slide.cards || []).map(card => beside(card?.front, card?.back))]).join('\n');
}

module.exports = { same, asksSomething, plainMath, createSources, wordsOf, mapText, checkSums, docSumsText, sumsIn };
