'use strict';

// Pupils' names never go to the AI. On the way out each one becomes a code (X001);
// on the way back the code becomes the name again. The table lives in this server's
// memory for one answer only. Identity card numbers are taken out for good.
const HKID = /(?<![A-Za-z0-9])[A-Z]{1,2}\d{6}\s?[(（]?[0-9A][)）]?(?![A-Za-z0-9])/g;
const CODE = /(?<![A-Za-z0-9])X\d{3}(?!\d)/g;
const SPACED = /((?<=[\p{Script=Han}，。、：；（）「」]) )?(?<![A-Za-z0-9])(X\d{3})(?!\d)( (?=[\p{Script=Han}，。、：；（）「」]))?/gu;
const NOT_HAN = /[^\p{Script=Han}]+/gu;
const LETTER = /[\p{Script=Latin}\d]/u;
// Words that show a message is about real pupils, not a story or a lesson.
const ABOUT_PUPILS = /成績|分數|表現|評語|欠交|交功課|交齊|補交|默書|考試|測驗|考績|答對|答錯|錯題|弱項|強項|進度|錯|弱|比較|跟進|數學|英文|常識|功課|家長|學生|同學|\b(?:results?|marks?|scores?|progress|homework|pupils?|students?|report|comments?|parents?|maths?|doing|compare)\b/i;
const words = new Intl.Segmenter('zh-HK', { granularity: 'word' });

const hanOf = name => String(name || '').replace(NOT_HAN, '');
const latinOf = name => String(name || '').replace(/[\p{Script=Han}()（）]+/gu, ' ').replace(/\s+/g, ' ').trim();
/** What a teacher calls the pupil: 陳大文 for an account named 陳大文 CHAN Tai Man. */
const shortName = name => hanOf(name).length > 1 ? hanOf(name) : String(name || '').trim();

/** Every way a pupil may be written, with how sure we must be before replacing it. */
function aliases(person) {
  const out = [], han = hanOf(person.name), latin = latinOf(person.name), parts = latin.split(' ').filter(Boolean);
  if (han.length >= 3) out.push([han, 'always']);
  if (han.length === 2) out.push([han, 'start']);
  if (han.length === 3 || han.length === 4) out.push([han.slice(-2), 'given']);
  if (parts.length > 1) {
    for (let n = Math.min(3, parts.length); n <= parts.length; n++) out.push([parts.slice(0, n).join(' '), 'always']);
    if (parts.length > 2) out.push([`${parts.at(-1)} ${parts[0]}`, 'always']);
  } else if (latin.length > 2) out.push([latin, 'hint']);
  if (/^[A-Za-z]\d{5,}$/.test(person.id || '')) out.push([person.id, 'always']);
  return out;
}

/**
 * people: [{ key, id?, name }]. known: [[label, [keys]]] kept with the conversation, so
 * that names it has already shown are always recognised. texts: the conversation, so
 * that no code in use there is given to a pupil. looked: the conversation has already
 * been about real pupils. pupil: a pupil is asking, who is shown only what was typed:
 * an account number must not come back as somebody's name.
 */
function createVeil(people, known = [], texts = [], looked = false, pupil = false) {
  const byKey = new Map(people.map(person => [person.key, person]));
  const index = new Map();              // first character -> [{ text, rule, keys }]
  const add = (text, rule, keys) => {
    const at = text[0].toLowerCase();
    if (!index.has(at)) index.set(at, []);
    const row = index.get(at).find(item => item.text.toLowerCase() === text.toLowerCase());
    if (!row) index.get(at).push({ text, rule, keys: new Set(keys) });
    else { for (const key of keys) row.keys.add(key); if (rule === 'always' || row.rule === 'given') row.rule = rule; }
  };
  for (const person of people) for (const [text, rule] of aliases(person)) add(text, rule, [person.key]);
  for (const [text, keys] of known) if (typeof text === 'string' && text.length > 1 && Array.isArray(keys)) add(text, 'always', keys);
  for (const rows of index.values()) rows.sort((a, b) => b.text.length - a.text.length);

  const taken = new Set(texts.flatMap(text => String(text).match(CODE) || []));
  const byCode = new Map(), codes = new Map();
  let last = 0;
  function codeFor(keys, label) {
    const id = [...keys].sort().join('\u0000');
    if (!codes.has(id)) {
      let code;
      do code = `X${String(++last).padStart(3, '0')}`; while (taken.has(code));
      codes.set(id, code);
      byCode.set(code, { label, keys: [...keys] });
    }
    return codes.get(id);
  }
  function display(person) {
    const label = shortName(person.name);
    const twins = people.filter(other => shortName(other.name) === label).length > 1;
    return twins && person.className ? `${label}（${person.className}）` : label;
  }

  function match(text, at, lower, about, starts, sure) {
    for (const row of index.get(lower[at]) || []) {
      if (sure && row.rule !== 'always' && row.rule !== 'start') continue;
      const latin = LETTER.test(row.text[0]);
      let end = at + row.text.length;
      if (latin) {
        if (at && LETTER.test(text[at - 1])) continue;
        const look = new RegExp(row.text.split(' ').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s,]+'), 'iy');
        look.lastIndex = at;
        const found = look.exec(text);
        if (!found) continue;
        end = at + found[0].length;
        if (end < text.length && LETTER.test(text[end])) continue;
        // May, Mark and Grace are pupils only when capitalised and spoken of as pupils.
        if (row.rule === 'hint' && !(about && text.startsWith(row.text, at))) continue;
      } else {
        if (!lower.startsWith(row.text, at)) continue;
        // 行李明天 holds 李明 but no word begins there; 樂天 is usually only a word.
        if (row.rule !== 'always' && !starts().has(at)) continue;
        if (row.rule === 'given' && !about && starts().get(at) === row.text) continue;
      }
      return { row, end };
    }
    return null;
  }
  /** The text as the AI may see it. `sure`: the platform's own data, where only full names are looked for. `written`: a file, in which 樂天 may be somebody in a story, so it comes back as it stood. */
  function hide(value, { sure = false, written = false } = {}) {
    const text = String(value ?? ''), lower = text.toLowerCase(), about = !sure && (looked || ABOUT_PUPILS.test(text));
    let begins = null, out = '';
    const starts = () => begins ||= new Map([...words.segment(text)].map(part => [part.index, part.segment]));
    for (let at = 0; at < text.length;) {
      const found = match(text, at, lower, about, starts, sure);
      if (found) {
        const { keys } = found.row, typed = text.slice(at, found.end);
        const person = keys.size === 1 ? byKey.get([...keys][0]) : null;
        out += codeFor(keys, person && !pupil && !written && (typed === person.id || found.row.rule === 'given') ? display(person) : typed);
        at = found.end;
      } else out += text[at++];
    }
    return out.replace(HKID, /\p{Script=Han}/u.test(text) ? '（身份證號碼）' : '[ID number]');
  }
  // The AI often leaves a space on each side of a code; Chinese names need none.
  const show = text => String(text ?? '').replace(SPACED, (whole, before, code, after) => {
    const label = byCode.get(code)?.label;
    return label === undefined ? whole : /\p{Script=Han}/u.test(label) ? label : `${before || ''}${label}${after || ''}`;
  });

  return {
    hide, show,
    /** The code of a pupil found in the platform's records. */
    code(person) { return codeFor([person.key], display(person)); },
    /** The pupils behind a code: several when two pupils share what was typed. */
    keys: code => byCode.get(String(code).trim())?.keys || null,
    /** Codes for a name that several pupils share: [code, their keys]. */
    shared: () => [...byCode].filter(([, entry]) => entry.keys.length > 1).map(([code, entry]) => [code, entry.keys]),
    /** Turns codes back into names in text that arrives in pieces. */
    shower() {
      let held = '', before = '';     // `before`: the last character already given out
      return {
        push(part) {
          held += part;
          // A code may be cut in two, and the space beside it waits for its neighbour.
          const cut = /(?: ?(?<![A-Za-z0-9])X\d{0,3} ?| )$/.exec(held)?.index ?? held.length;
          const ready = held.slice(0, cut);
          held = held.slice(cut);
          const out = show(before + ready).slice(before.length);
          before = ready.slice(-1) || before;
          return out;
        },
        end() { const rest = show(before + held).slice(before.length); held = ''; return rest; },
      };
    },
    /** Kept with the answer; see `known`. */
    used: () => [...byCode.values()].map(({ label, keys }) => [label.replace(/（P\d）$/, ''), keys]),
  };
}
module.exports = { createVeil, shortName, hanOf };
