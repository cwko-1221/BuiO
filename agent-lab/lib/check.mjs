// Every figure in a file about pupils must have come from a look-up or a calculation.
const NUMBER = /(?<![\w.])\d[\d,]*(?:\.\d+)?/g;
const clean = text => String(text).replace(/X\d{3}|P\s?[1-6](?!\d)|T1A[1-3]|\d{4}[-/年]\d{1,2}(?:[-/月]\d{1,2}日?)?|\d{4}[-/]\d{4}|20\d\d(?:\s?年|學年)?|\d{1,2}\s?月(?:\s?\d{1,2}\s?日)?/g, ' ');
export const numbersIn = text => (clean(text).match(NUMBER) || []).map(value => Number(value.replace(/,/g, ''))).filter(Number.isFinite);

export function createSources() {
  const known = new Set();
  return {
    // [1,270,261] in a table is three figures, 「1,270」 in a sentence is one: both readings count.
    // A figure a script was given is not one it worked out, so what stands in `script` does not count.
    add(text, script = '') { const given = new Set(numbersIn(script)); for (const value of [...numbersIn(text), ...numbersIn(String(text).replace(/,/g, ' '))]) { if (given.has(value)) continue; known.add(value); known.add(Math.round(value)); known.add(Math.round(value * 10) / 10); } },
    /** Figures nobody can account for. Counts up to 12 (「3 位學生」) are left to the reader. */
    missing(text) { return [...new Set(numbersIn(text))].filter(value => !known.has(value) && !(Number.isInteger(value) && value <= 12)); },
  };
}
/** Every string and number in an outline, one per line. */
export function wordsOf(value) {
  if (Array.isArray(value)) return value.map(wordsOf).join('\n');
  if (value && typeof value === 'object') return Object.entries(value).filter(([key]) => !['layout', 'chart', 'filename'].includes(key)).map(([, item]) => wordsOf(item)).join('\n');
  return value === undefined || value === null ? '' : String(value);
}
export const mapText = (value, fn) => typeof value === 'string' ? fn(value) : Array.isArray(value) ? value.map(item => mapText(item, fn)) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapText(item, fn)])) : value;

const SUM = '(\\d+(?:\\.\\d+)?(?:\\s*[+\\-−–×xX*÷/]\\s*\\d+(?:\\.\\d+)?)+)';
/** 「3 + 4 × 2」 worked out with the usual order of operations. */
function workOut(sum) {
  const parts = sum.replace(/[−–]/g, '-').replace(/[xX*]/g, '×').replace(/\//g, '÷').match(/\d+(?:\.\d+)?|[+\-×÷]/g), terms = [Number(parts[0])];
  for (let i = 1; i < parts.length; i += 2) { const value = Number(parts[i + 1]); if (parts[i] === '×') terms[terms.length - 1] *= value; else if (parts[i] === '÷') terms[terms.length - 1] /= value; else terms.push(parts[i] === '-' ? -value : value); }
  return terms.reduce((a, b) => a + b, 0);
}
/** Checks the sums on a worksheet against its answers, which stand beside them or under the same number on the answer page. */
export function checkSums(text) {
  const [body, ...rest] = String(text).split(/^\s*-{3,}\s*$/m), answers = new Map(), wrong = [];
  let right = 0;
  const judge = (label, sum, said) => { const real = workOut(sum); if (Math.abs(real - Number(said)) < 1e-6) right++; else wrong.push(`${label}${sum.trim()} = ${said}（應為 ${Math.round(real * 1000) / 1000}）`); };
  for (const found of String(text).matchAll(new RegExp(`${SUM}\\s*[=＝]\\s*\\**(-?\\d+(?:\\.\\d+)?)(?![\\d.]|\\s*(?:…|\\.\\.\\.|餘|[rR]\\b|[+\\-−×÷/]))`, 'g'))) judge('', found[1], found[2]);
  for (const found of rest.join('\n').matchAll(/^\s*(\d+)[.)、]\s*\**(-?\d+(?:\.\d+)?)\**\s*$/gm)) answers.set(found[1], found[2]);
  for (const found of body.matchAll(new RegExp(`^\\s*(\\d+)[.)、]\\s*${SUM}\\s*[=＝]\\s*[_＿\\s（）()]*$`, 'gm'))) if (answers.has(found[1])) judge(`第 ${found[1]} 題 `, found[2], answers.get(found[1]));
  return { right, wrong };
}
