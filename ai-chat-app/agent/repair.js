'use strict';

// Faults in the slides of a web presentation that need no AI to put right: the platform mends them
// before the page is drawn, and says what it did. What only the AI can answer stays for deck.mjs to report.
const { same, asksSomething } = require('./check');

const str = value => (value === undefined || value === null ? '' : String(value).trim());
const list = value => (Array.isArray(value) ? value.map(str).filter(Boolean) : []);
const things = value => (Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : []);
const once = (items, key = same) => { const seen = new Set(); return items.filter(item => { const name = key(item); return !seen.has(name) && seen.add(name); }); };
const half = items => [items.slice(0, Math.ceil(items.length / 2)), items.slice(Math.ceil(items.length / 2))];
const more = title => (/（續）$/.test(str(title)) ? title : `${str(title)}（續）`);

const MEND = {
  /** The question is on the slide, not only a heading such as 「小試身手」; and the answer is one of the choices. */
  quiz(slide, say) {
    const { question, ...rest } = slide, now = { ...rest }, options = once(list(slide.options).map(option => option.replace(/^[A-Fa-f][.．、)）]\s*/, ''))), said = str(slide.answer).replace(/^(?:答案\s*[:：]?|選項)\s*/, ''), bare = said.replace(/^[A-Fa-f][.．、)）:：]\s*/, '');
    if (!asksSomething(slide.title, options)) {
      const real = [question, slide.text].map(str).find(text => text && asksSomething(text, options));
      if (real) { now.title = real; if (real === str(slide.text)) delete now.text; }
    } else if (str(question) && same(question) !== same(slide.title)) now.text ||= str(question);
    if (options.length >= 2) now.options = options;
    if (!options.some(option => option === said) && !/^[A-Fa-f]$/.test(said)) {
      const near = options.filter(option => same(option) === same(bare)), within = options.filter(option => bare && (same(option).includes(same(bare)) || same(bare).includes(same(option))));
      if (near.length === 1) [now.answer] = near; else if (!near.length && within.length === 1) [now.answer] = within;
    }
    // A letter counts from the choices as they were written.
    const letter = /^([A-Fa-f])(?:$|[.．、)）:：]\s*$)/.exec(said)?.[1];
    if (letter) { const meant = list(slide.options)[letter.toUpperCase().charCodeAt(0) - 65]; if (meant) now.answer = meant.replace(/^[A-Fa-f][.．、)）]\s*/, ''); }
    return now;
  },
  /** Two cards with the same words cannot be told apart. Several things under a few names are a matter of sorting. */
  match(slide, say) {
    const pairs = once(things(slide.pairs).filter(pair => str(pair.left) && str(pair.right)), pair => `${same(pair.left)}|${same(pair.right)}`), names = side => once(pairs.map(pair => str(pair[side])));
    for (const [name, item] of [['left', 'right'], ['right', 'left']]) {
      const heads = names(name);
      if (heads.length === pairs.length || names(item).length < pairs.length) continue;
      if (heads.length >= 2 && heads.length <= 4 && pairs.length <= 12) {
        const { pairs: gone, ...rest } = slide;
        say('配對有重複的項目，會有多過一個正確答案，平台已改成分類（sort）');
        return { ...rest, layout: 'sort', title: str(slide.title).replace(/配對|連線|連一連/g, '分類'), groups: heads.map(head => ({ name: head, items: pairs.filter(pair => same(pair[name]) === same(head)).map(pair => str(pair[item])) })) };
      }
    }
    const kept = once(once(pairs, pair => same(pair.left)), pair => same(pair.right));
    if (kept.length < 2) return slide;
    if (kept.length < things(slide.pairs).length) say('平台已刪去重複的配對');
    return { ...slide, pairs: kept };
  },
  sort(slide, say) {
    const groups = things(slide.groups).map(group => ({ ...group, name: str(group.name), items: once(list(group.items)) })), count = new Map();
    for (const group of groups) for (const item of group.items) count.set(same(item), (count.get(same(item)) || 0) + 1);
    const clear = groups.map(group => ({ ...group, items: group.items.filter(item => count.get(same(item)) === 1) }));
    if (![...count.values()].some(n => n > 1) || clear.some(group => !group.items.length)) return { ...slide, groups };
    say('平台已刪去同時屬於兩組的項目');
    return { ...slide, groups: clear };
  },
  order(slide, say) { const items = list(slide.items), kept = once(items); if (kept.length === items.length || kept.length < 3) return slide; say('平台已刪去重複的項目'); return { ...slide, items: kept }; },
  fill(slide) { const items = list(slide.sentences).map(text => text.replace(/[【〔［]([^】〕］]+)[】〕］]/g, '[$1]')), kept = items.filter(text => /\[[^[\]]+\]/.test(text)); return kept.length ? { ...slide, sentences: kept } : slide; },
  cards(slide) { const cards = once(things(slide.cards).filter(card => str(card.front) && str(card.back)), card => same(card.front)); return cards.length >= 2 ? { ...slide, cards } : slide; },
};
// How much one slide holds; more goes on a second one.
const ROOM = { points: ['points', 6], cards: ['cards', 8], match: ['pairs', 6], fill: ['sentences', 5], table: ['rows', 8] };

/** Slides -> { slides, notes, moved (their numbers are no longer what they were) }. */
function repair(slides) {
  const notes = [], out = [];
  let moved = false;
  for (const given of slides) {
    if (!given || typeof given !== 'object') { out.push(given); continue; }
    const said = [], slide = MEND[given.layout]?.(given, text => said.push(text)) || given, [field, most] = ROOM[slide.layout] || [], items = field && Array.isArray(slide[field]) ? slide[field] : [];
    if (items.length > most && items.length <= most * 2) {
      const [first, second] = half(items), { picture, figure, draw, text, ...rest } = slide;
      out.push({ ...slide, [field]: first }, { ...rest, title: more(slide.title), [field]: second });
      said.push('內容太多，平台已分成兩張'); moved = true;
    } else out.push(slide);
    if (said.length) notes.push(`第 ${out.length - (items.length > most && items.length <= most * 2 ? 1 : 0)} 張：${said.join('；')}`);
  }
  return { slides: out, notes, moved };
}

module.exports = { repair };
