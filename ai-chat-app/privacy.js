'use strict';

// Finds pupils' full names and identity card numbers before anything goes to the AI.
// Two-character names (小明) are left alone: they are everywhere in school texts.
const HKID = /(?<![A-Za-z0-9])[A-Z]{1,2}\d{6}\s?[(（]?[0-9A][)）]?(?![A-Za-z0-9])/g;
const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function pattern(name) {
  if (/^\p{Script=Han}{3,}$/u.test(name)) return new RegExp(escape(name), 'gu');
  if (/^[\p{Script=Latin}'’., -]+$/u.test(name) && /\S\s+\S/.test(name) && name.length >= 6) return new RegExp(`(?<![\\p{L}])${name.split(/\s+/).map(escape).join('\\s+')}(?![\\p{L}])`, 'giu');
  return null;
}
// A name kept as 陳大文 CHAN Tai Man is looked for in both halves.
const parts = name => [name, ...(/\p{Script=Han}/u.test(name) && /\p{Script=Latin}/u.test(name) ? [(name.match(/\p{Script=Han}+/u) || [''])[0], name.replace(/[\p{Script=Han}()（）]+/gu, ' ').trim()] : [])];

/** { found: what was seen, safe: the same text with 學生甲, 學生乙… in its place } */
function check(text, names) {
  const found = [], english = !/\p{Script=Han}/u.test(text);
  let safe = text;
  const wanted = [...new Set(names.flatMap(parts))].sort((a, b) => b.length - a.length);
  for (const name of wanted) {
    const look = pattern(name);
    if (!look || !look.test(safe)) continue;
    const n = found.length;
    found.push(name);
    safe = safe.replace(new RegExp(look.source, look.flags), english ? `Pupil ${String.fromCharCode(65 + n % 26)}` : `學生${'甲乙丙丁戊己庚辛壬癸'[n] || n + 1}`);
  }
  const cards = safe.match(HKID);
  if (cards) { found.push(...new Set(cards)); safe = safe.replace(HKID, english ? '[ID number]' : '（身份證號碼）'); }
  return { found, safe };
}
module.exports = { check };
