'use strict';

// What a teacher changes on a web presentation without the AI: words, the right answer, pictures, the
// school's badge, the look. Also where its pictures are kept: in the finished page itself, once each,
// so that they live as long as the file and need no place of their own.
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const { plainMath, wordsOf, checkSums, sumsIn } = require('./agent/check');
const host = require('./agent/host');

const bad = message => { throw Object.assign(new Error(message), { status: 400, code: 'EDIT', expected: true }); };
const MOST = 60;                 // pictures in one presentation
const WEIGHT = 12 * 1024 * 1024;  // all of them together
const EDITOR = fs.readFileSync(path.join(__dirname, 'agent', 'deck', 'edit.js'), 'utf8');
const PICTURED = ['cover', 'section', 'points', 'picture', 'quiz', 'fill'];
const KEY = /^p[a-p]{12}$/;

// ---------------------------------------------------------------- pictures
/** A picture made ready for a slide: { key, mime, data, w, h }. Letters only: a key must never look like a figure or a pupil's number. */
async function take(bytes) {
  try {
    const image = sharp(bytes, { limitInputPixels: 50_000_000 }).rotate().resize(1400, 1400, { fit: 'inside', withoutEnlargement: true }), clear = !(await sharp(bytes, { limitInputPixels: 50_000_000 }).stats()).isOpaque;
    const { data, info } = await (clear ? image.webp({ quality: 82 }) : image.jpeg({ quality: 76, mozjpeg: true })).toBuffer({ resolveWithObject: true });
    return { key: `p${createHash('sha256').update(data).digest('hex').slice(0, 12).replace(/./g, digit => String.fromCharCode(97 + parseInt(digit, 16)))}`, mime: clear ? 'image/webp' : 'image/jpeg', data, w: info.width, h: info.height };
  } catch { return bad('不能讀取這張圖片，請改用 JPG 或 PNG。'); }
}
const RULE = /\.(p[a-p]{12})\{background-image:url\(data:(image\/(?:webp|jpeg));base64,([A-Za-z0-9+/=]+)\)\}/g;
/** The pictures a finished page holds, by key: the text of their rules. */
const held = bytes => new Map([...(bytes ? bytes.toString('utf8') : '').matchAll(RULE)].map(([rule, key]) => [key, rule]));
/** One picture's bytes out of a finished page, or null. */
const pictureOf = (bytes, key) => { const rule = held(bytes).get(key); return rule ? Buffer.from(/base64,([^)]*)/.exec(rule)[1], 'base64') : null; };
const ruleOf = ({ key, mime, data }) => `.${key}{background-image:url(data:${mime};base64,${data.toString('base64')})}`;
const keysIn = outline => new Set([outline.logo, ...outline.slides.flatMap(slide => [slide.picture, ...(Array.isArray(slide.cards) ? slide.cards.map(card => card?.picture) : [])])].filter(Boolean));

/**
 * Makes the page. `outline`: pictures are named by key, or by number for the ones added to the
 * conversation, which `find(number)` gives. `old`: the file as it was, whose pictures are used again.
 * Returns what host.make does, and the outline with keys only.
 */
async function build(outline, { old = null, find = async () => null, fresh = [], what = 'web' } = {}) {
  const rules = held(old?.bytes), sizes = { ...old?.source.pictures, ...outline.pictures }, problems = [], numbered = new Map();
  for (const picture of fresh) { rules.set(picture.key, ruleOf(picture)); sizes[picture.key] = { w: picture.w, h: picture.h }; }
  async function key(value, where) {
    const said = String(value ?? '').trim();
    if (!said || said === '0') return undefined;
    if (KEY.test(said)) { if (rules.has(said) && sizes[said]) return said; problems.push(`${where}原有的圖片已不在`); return undefined; }
    const n = Number(/\d+/.exec(said)?.[0]);
    if (!numbered.has(n)) { const bytes = n ? await find(n) : null, made = bytes ? await take(bytes) : null; if (made) { rules.set(made.key, ruleOf(made)); sizes[made.key] = { w: made.w, h: made.h }; } numbered.set(n, made?.key); }
    if (!numbered.get(n)) problems.push(`${where}沒有「${said}」這張圖片。picture 只可填老師附上的圖片編號；沒有圖片就不要填`);
    return numbered.get(n);
  }
  const slides = [];
  for (const [i, { picture, cards, ...slide }] of outline.slides.entries()) {
    const found = await key(picture, `第 ${i + 1} 張：`), turned = [];
    for (const card of Array.isArray(cards) ? cards : []) { if (!card || typeof card !== 'object') { turned.push(card); continue; } const { picture: front, ...rest } = card, shown = await key(front, `第 ${i + 1} 張：`); turned.push(shown ? { ...rest, picture: shown } : rest); }
    slides.push({ ...slide, ...(Array.isArray(cards) ? { cards: turned } : cards === undefined ? {} : { cards }), ...(found ? { picture: found } : {}) });
  }
  const { logo, pictures, drawn, ...rest } = outline, badge = await key(logo, '校徽：'), whole = { ...rest, slides, ...(badge ? { logo: badge } : {}) }, used = [...keysIn(whole)];
  if (used.length > MOST) bad(`每份簡報最多 ${MOST} 張圖片。`);
  if (used.reduce((sum, name) => sum + rules.get(name).length, 0) > WEIGHT) bad('圖片太多或太大，請減少幾張。');
  if (used.length) whole.pictures = Object.fromEntries(used.map(name => [name, sizes[name]]));
  // Which of them the AI drew: a teacher should look at those first.
  const ai = [...new Set(drawn || [])].filter(name => used.includes(name));
  if (ai.length) whole.drawn = ai;
  const made = await host.make(what, whole), page = Buffer.from(made.bytes).toString('utf8');
  return { ...made, problems: [...problems, ...made.problems], bytes: Buffer.from(page.replace('.pics{}', () => used.map(name => rules.get(name)).join('\n')), 'utf8'), outline: whole };
}
/** The page as it is played on the platform, where its words can be changed. */
const played = bytes => bytes.toString('utf8').replace(/<\/body><\/html>\s*$/, () => `<script>${EDITOR}</script></body></html>`);

// ---------------------------------------------------------------- words
const text = value => (value === undefined || value === null ? '' : String(value).trim());
const same = value => text(value).normalize('NFKC').replace(/[\s。．.、，,！!？?「」'"]/g, '').toLowerCase();
const lines = value => (Array.isArray(value) ? value.map(text).filter(Boolean) : text(value) ? [text(value)] : []);
const things = value => (Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : []);
/** Empty places taken out, as the maker does, so that both count the same. */
function tidy(slide) {
  const out = { ...slide };
  for (const name of ['points', 'options', 'items', 'sentences', 'labels', 'columns']) if (out[name] !== undefined) out[name] = lines(out[name]);
  for (const name of ['cards', 'pairs', 'steps', 'series']) if (out[name] !== undefined) out[name] = things(out[name]).map(item => ({ ...item }));
  if (out.numbers !== undefined) out.numbers = things(out.numbers).filter(item => text(item.value)).map(item => ({ ...item }));
  if (out.groups !== undefined) out.groups = things(out.groups).map(group => ({ ...group, items: lines(group.items) }));
  if (out.rows !== undefined) out.rows = (Array.isArray(out.rows) ? out.rows : []).filter(Array.isArray).map(row => [...row]);
  for (const side of ['left', 'right']) if (out[side] && typeof out[side] === 'object') out[side] = { ...out[side], points: lines(out[side].points) };
  if (out.series) out.series = out.series.map(item => ({ ...item, values: Array.isArray(item.values) ? [...item.values] : [] }));
  return out;
}
// Every place the words of a slide can stand; nothing else of an outline is changed from outside.
const PLACE = /^(?:title|text|emoji|explain|minutes|answer|items|(?:points|options|sentences|items|labels|columns)\.\d{1,2}|cards\.\d{1,2}\.(?:front|back|emoji)|pairs\.\d{1,2}\.(?:left|right)|groups\.\d{1,2}\.(?:name|items\.\d{1,2})|steps\.\d{1,2}\.(?:title|text|emoji)|(?:left|right)\.(?:heading|points\.\d{1,2})|numbers\.\d{1,2}\.(?:value|label|note)|series\.\d{1,2}\.(?:name|values\.\d{1,2})|rows\.\d{1,2}\.\d{1,2})$/;
/** Changes { slide, at, value } put into an outline. An item left empty is taken out. */
function change(outline, changes) {
  if (!Array.isArray(changes) || changes.length > 400) bad('改動不正確。');
  const slides = outline.slides.map(tidy);
  for (const [n, slide] of slides.entries()) {
    const mine = changes.filter(item => item?.slide === n);
    if (!mine.length) continue;
    let right = -1;
    if (slide.layout === 'quiz') { right = slide.options.findIndex(option => same(option) === same(slide.answer)); if (right < 0 && /^[A-Fa-f]$/.test(text(slide.answer))) right = text(slide.answer).toUpperCase().charCodeAt(0) - 65; }
    const emptied = new Set();
    for (const { at, value } of mine) {
      if (typeof at !== 'string' || !PLACE.test(at) || typeof value !== 'string' || value.length > 2000) bad('改動不正確。');
      if (at === 'answer') { if (!slide.options?.[Number(value)]) bad('改動不正確。'); right = Number(value); continue; }
      if (at === 'items') { slide.items = lines(value.split('\n')); continue; }
      const words = plainMath(value.replace(/\s+/g, ' ').trim().slice(0, 300)), keys = at.split('.'), last = keys.pop(), home = keys.reduce((now, key) => now?.[key], slide);
      if (!home || typeof home !== 'object' || (Array.isArray(home) && !(Number(last) < home.length))) bad('這份簡報剛有更新，請重新開啟再改。');
      if (at === 'minutes' || /\.values\./.test(at)) { const said = words.replace(/[%,\s]/g, '').replace(/[^\d.]+$/, ''), figure = Number(said); if (!said || !Number.isFinite(figure) || (at === 'minutes' && !(figure > 0 && figure <= 60))) bad('這裡只可以填數字。'); home[last] = figure; continue; }
      home[last] = words;
      if (!words && Array.isArray(home) && !/^(?:labels|columns|rows)\./.test(at)) emptied.add(home);
    }
    if (slide.layout === 'quiz' && right >= 0) slide.answer = slide.options[right] || '';
    for (const home of emptied) home.splice(0, home.length, ...home.filter(text));
    if (slide.cards) slide.cards = slide.cards.filter(card => text(card.front) || text(card.back));
    if (slide.pairs) slide.pairs = slide.pairs.filter(pair => text(pair.left) || text(pair.right));
    if (slide.steps) slide.steps = slide.steps.filter(step => text(step.title) || text(step.text));
  }
  return { ...outline, slides };
}
/** Pictures the teacher put on slides, { slide, data, drawn (by the AI) }, `data` empty to take one away. A slide without room for one gets a slide of its own after it. */
async function place(outline, wanted) {
  if (!Array.isArray(wanted) || wanted.length > MOST) bad(`每份簡報最多 ${MOST} 張圖片。`);
  const slides = [...outline.slides], fresh = [], extra = [], drawn = [...(outline.drawn || [])];
  for (const { slide: n, data, drawn: byAi } of wanted) {
    if (!slides[n]) bad('改動不正確。');
    if (!data) { const { picture, ...rest } = slides[n]; slides[n] = rest.layout !== 'picture' ? rest : lines(rest.points).length ? { ...rest, layout: 'points' } : text(rest.text) ? { ...rest, layout: 'section' } : null; continue; }
    const made = await opened(data);
    fresh.push(made);
    if (byAi === true) drawn.push(made.key);
    if (PICTURED.includes(slides[n].layout)) slides[n] = { ...slides[n], picture: made.key }; else extra.push([n, { layout: 'picture', title: slides[n].title, picture: made.key }]);
  }
  const all = slides.flatMap((slide, i) => [...(slide ? [slide] : []), ...extra.filter(([n]) => n === i).map(([, added]) => added)]);
  if (!all.length) bad('簡報至少要有一張。');
  return { outline: { ...outline, slides: all, drawn }, fresh };
}
/**
 * What a teacher did on the page, put into its file: { changes, picture: { slide, data }, logo, style }.
 * Returns the new version, not yet kept, and the slide to show.
 */
async function revise(file, { changes = [], picture, logo, style }) {
  let outline = change(file.source, changes), fresh = [], at = null;
  if (picture) {
    const n = Number(picture.slide), count = outline.slides.length;
    ({ outline, fresh } = await place(outline, [{ slide: n, data: picture.data, drawn: picture.drawn }]));
    at = Math.max(0, Math.min(n + Math.max(0, outline.slides.length - count), outline.slides.length - 1));
  }
  if (logo !== undefined) { const { logo: before, ...rest } = outline, made = logo ? await opened(logo) : null; if (made) fresh.push(made); outline = { ...rest, ...(made ? { logo: made.key } : {}) }; }
  if (style !== undefined) { if (typeof style !== 'string' || !/^[a-z]{1,12}$/.test(style)) bad('改動不正確。'); outline = { ...outline, style }; }
  const made = await build(outline, { old: file, fresh }), { wrong } = checkSums(sumsIn(made.outline)), figures = wordsOf(made.outline);
  // What could not be traced to a look-up stays marked until it is gone from the page.
  const doubts = file.problems.filter(problem => /^這些數字/.test(problem) && (/：([^。]*)/.exec(problem)?.[1] || '').split('、').some(figure => figures.replace(/,/g, '').includes(figure)));
  return { at, row: { id: file.id, name: file.name, kind: 'web', count: made.count, version: file.version + 1, problems: [...made.problems, ...doubts, ...(wrong.length ? [`平台核算後答案有錯：${wrong.slice(0, 10).join('；')}`] : [])], source: made.outline, html: '', bytes: made.bytes } };
}
/** The page to play, and its slides as the page numbers them. One made before words could be changed is drawn anew. */
async function open(file) {
  const bytes = file.bytes.includes('window.PLAYER') ? file.bytes : (await build(file.source, { old: file })).bytes;
  return { html: played(bytes), slides: file.source.slides.map(tidy), style: file.source.style || 'daisy', logo: Boolean(file.source.logo), drawn: file.source.drawn || [] };
}
/** The first slides in every look, to choose from. */
const looks = async file => (await build(file.source, { old: file, what: 'looks' })).bytes.toString('utf8');
const opened = data => take(Buffer.from(String(data).replace(/^data:[^,]*,/, ''), 'base64'));

module.exports = { MOST, PICTURED, KEY, take, pictureOf, named: outline => [...keysIn(outline)].some(key => KEY.test(key)), build, revise, open, looks, change, tidy };
