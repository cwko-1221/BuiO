// Turns the AI's outline into a web presentation: one page that needs nothing else, with things to
// touch. The AI writes the content; the look, the movement and the games are the platform's own.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';
import check from './check.js';
import { figure } from './figure.mjs';

const { same, asksSomething, wordsOf } = check;

// Packed, this file stands in dist, and host.js says where the folder is.
const folder = process.env.DECK_DIR ? pathToFileURL(`${process.env.DECK_DIR}/`) : new URL('./deck/', import.meta.url);
const file = name => new URL(name, folder);
const read = name => fs.readFileSync(file(name), 'utf8');
const str = value => (value === undefined || value === null ? '' : String(value).trim());
const list = value => (Array.isArray(value) ? value.map(str).filter(Boolean) : str(value) ? [str(value)] : []);
const things = value => (Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : []);
const num = value => (typeof value === 'number' ? value : str(value) === '' ? null : Number(str(value).replace(/[%,分\s]/g, '')));
const esc = text => str(text).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);
/** Plain words -> what is shown: **strong**, and 1⁄5 written upright. */
const words = text => esc(text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(\d+|□)⁄(\d+|□)/g, '<span class="frac"><span>$1</span><span>$2</span></span>').replace(/\n/g, '<br>');
const EMOJI = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|[0-9#*]\ufe0f?\u20e3)(?:[\ufe0f\u{1f3fb}-\u{1f3ff}]|\u200d\p{Extended_Pictographic})*$/u;
/** Which words of the outline these are, for changing them on the slide (edit.js). */
const mark = path => ` data-e="${path}"`;
const picture = (value, i, path = '') => (EMOJI.test(str(value)) ? `<span class="emoji${i === undefined ? '' : ' in'}"${i === undefined ? '' : ` style="--i:${i}"`} aria-hidden="true"${path ? mark(path) : ''}>${str(value)}</span>` : '');

export const STYLES = ['daisy', 'paper', 'pixel', 'capsule', 'grove', 'bold', 'sticky', 'stripes', 'window', 'block', 'cobalt', 'night', 'poster', 'tablet'];
const FONTS = { daisy: ['round', 'round'], paper: ['black', 'hand'], pixel: ['pixel', 'sans'], capsule: ['serif', 'sans'], grove: ['serif', 'sans'], bold: ['black', 'sans'], sticky: ['black', 'hand'], stripes: ['black', 'sans'], window: ['pixel', 'sans'], block: ['black', 'round'], cobalt: ['serif', 'serif'], night: ['serif', 'sans'], poster: ['black', 'sans'], tablet: ['black', 'sans'] };
const SAY = {
  zh: { start: '開始', pause: '暫停', again: '重來', spin: '轉動', tap: '按一下翻開', cover: '（封面）', back: '上一張', next: '下一張', pen: '畫筆（雙擊清除）', all: '所有投影片', full: '全螢幕' },
  en: { start: 'Start', pause: 'Pause', again: 'Again', spin: 'Spin', tap: 'Tap to turn', cover: '(cover)', back: 'Back', next: 'Next', pen: 'Pen (double-click to clear)', all: 'All slides', full: 'Full screen' },
};
/** The same order every time for the same words, so that a deck changed on one slide stays as it was. */
function shuffled(items, seed) {
  let at = [...seed].reduce((sum, char) => (sum * 31 + char.codePointAt(0)) >>> 0, 7);
  const out = [...items], draw = () => (at = (at * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(draw() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out.length > 1 && out.every((item, i) => item === items[i]) ? [...out.slice(1), out[0]] : out;
}
const colour = i => `c${i % 5 + 1}`;
/** A picture in its frame, as large as fits in this space. Its dots stand once in the page, put there by the platform (deck-edit.js). */
function shown(key, known, width, height, i = 0) { const { w, h } = known[key], ratio = w / h, wide = Math.min(width, height * ratio); return `<figure class="pict in" style="--i:${i};--w:${Math.round(wide)}px;aspect-ratio:${ratio.toFixed(4)}">${known[key].svg || `<i class="${key}"></i>`}</figure>`; }
const card = (inner, i, classes = '') => `<div class="card in ${classes}" style="--i:${i}">${inner}</div>`;
const limit = (items, low, high, name, problem) => { if (items.length < low) problem(`${name} 要有至少 ${low} 項`); if (items.length > high) problem(`${name} 最多 ${high} 項，請刪減或分成兩張`); return items.slice(0, high); };
// Words are made smaller until they fit (fit.js): a little over is only advice.
const long = (text, most, name, problem) => { const wide = [...str(text)].reduce((sum, char) => sum + (char.charCodeAt(0) > 0x2e7f ? 1 : 0.5), 0); if (wide > most) problem(`${name}「${str(text).slice(0, 12)}…」太長（約 ${Math.round(wide)} 字），請縮至 ${most} 字內`, wide <= most * 1.4); return text; };

// ---------------------------------------------------------------- charts
function chart(slide, problem) {
  const labels = list(slide.labels), kind = slide.chart === 'line' ? 'line' : 'bar', unit = str(slide.unit);
  const series = things(slide.series).map(item => ({ name: str(item.name), values: (Array.isArray(item.values) ? item.values : []).map(num) }));
  if (!labels.length || !series.length) { problem('圖表要有 labels 和 series'); return ''; }
  for (const item of series) { if (item.values.length !== labels.length) problem(`圖表「${item.name || '數列'}」有 ${item.values.length} 個數值，但有 ${labels.length} 個標籤`); if (item.values.some(value => value !== null && (!Number.isFinite(value) || value < 0))) problem('圖表的數值必須是 0 或以上的數字'); }
  if (labels.length > 10 || series.length > 3) problem('圖表最多 10 項、3 組數列，請只選重點');
  const top = Math.max(1e-9, ...series.flatMap(item => item.values.filter(Number.isFinite))), say = value => `${esc(value)}${esc(unit)}`;
  const crowd = labels.length * series.length, wide = str(slide.points) || (Array.isArray(slide.points) && slide.points.length) ? 1000 : 1560, room = wide / crowd * 0.92;
  const said = value => (series.length > 1 ? esc(value) : say(value)), most = Math.max(...series.flatMap(item => item.values.map(value => [...(series.length > 1 ? str(value) : str(value) + unit)].reduce((sum, char) => sum + (char.charCodeAt(0) > 0x2e7f ? 1 : 0.58), 0))));
  const sizes = `--worth:${Math.max(20, Math.min(40, room / most)).toFixed(0)}px;--name:${Math.max(24, Math.min(38, wide / labels.length / 3.4)).toFixed(0)}px`;
  const legend = series.length > 1 ? `<div class="legend">${unit ? `<span>（${esc(unit)}）</span>` : ''}${series.map((item, i) => `<span class="${colour(i)}"><i></i><span${mark(`series.${i}.name`)}>${esc(item.name)}</span></span>`).join('')}</div>` : '';
  if (kind === 'line') {
    const x = i => 60 + i * 1080 / Math.max(1, labels.length - 1), y = value => 430 - value / top * 360;
    return `<div class="plot card in" style="--i:0"><svg viewBox="0 0 1200 500" role="img" aria-label="${esc(slide.title)}"><path d="M30 430H1170" stroke="var(--ink)" stroke-width="4"/>${series.map((item, s) => { const at = item.values.map((value, i) => [x(i), y(value), value, i]).filter(point => Number.isFinite(point[2])); return `<g class="${colour(s)}"><path class="line" pathLength="1" stroke="var(--c)" d="M${at.map(point => `${point[0].toFixed(1)} ${point[1].toFixed(1)}`).join('L')}"/>${at.map(point => `<circle cx="${point[0].toFixed(1)}" cy="${point[1].toFixed(1)}" r="12" fill="var(--c)" stroke="var(--ink)" stroke-width="3"/><text x="${point[0].toFixed(1)}" y="${(point[1] + (series.some((other, o) => o !== s && (other.values[point[3]] > point[2] || (other.values[point[3]] === point[2] && o < s))) ? 50 : -26)).toFixed(1)}" text-anchor="middle" font-size="30"${mark(`series.${s}.values.${point[3]}`)}>${say(point[2])}</text>`).join('')}</g>`; }).join('')}${labels.map((label, i) => `<text x="${x(i).toFixed(1)}" y="482" text-anchor="middle" font-size="30"${mark(`labels.${i}`)}>${esc(label)}</text>`).join('')}</svg>${legend}</div>`;
  }
  return `<div class="plot card in" style="--i:0"><div class="bars" style="${sizes}">${labels.map((label, i) => `<div><div class="up">${series.map((item, s) => (Number.isFinite(item.values[i]) ? `<div class="bar ${colour(series.length > 1 ? s : i)}" style="--v:${(item.values[i] / top).toFixed(4)};--i:${i}"><b${mark(`series.${s}.values.${i}`)} data-count="${said(item.values[i])}">${said(item.values[i])}</b></div>` : '')).join('')}</div><span${mark(`labels.${i}`)}>${esc(label)}</span></div>`).join('')}</div>${legend}</div>`;
}

// ---------------------------------------------------------------- one slide of each kind
const points = (items, start = 0) => `<ol class="points">${items.map((text, i) => { const led = /^(.{1,12}?)[：:]\s*(.+)$/s.exec(text); return `<li class="card in ${colour(i)}" style="--i:${start + i}"${mark(`points.${i}`)}><span class="no">${i + 1}</span><span>${led ? `<b>${words(led[1])}</b>${words(led[2])}` : words(text)}</span></li>`; }).join('')}</ol>`;
const chip = (text, more, classes = '') => `<button type="button" class="chip card ${classes}" ${more}>${words(text)}</button>`;
const KINDS = {
  cover(slide, { emoji, image }) { const said = `${emoji}<h1 class="in" style="--i:1"${mark('title')}>${words(slide.title)}</h1>${str(slide.text) ? `<p class="lead in" style="--i:2"${mark('text')}>${words(slide.text)}</p>` : ''}`; return image ? `<div class="said">${said}</div>${image(720, 760, 2)}` : said; },
  picture(slide, { problem, image }) {
    const items = limit(list(slide.points), 0, 5, 'points', problem), note = str(slide.text) ? `<p class="lead note in" style="--i:2"${mark('text')}>${words(long(slide.text, 60, '說明', problem))}</p>` : '';
    if (!image) { problem('picture 版面要有 picture（圖片編號）。沒有圖片就改用其他版面'); return note; }
    return items.length ? `<div class="with">${points(items, 1)}${image(860, 690)}</div>${note}` : `${image(1640, note ? 600 : 710)}${note}`;
  },
  points(slide, { problem, emoji, image }) { const items = limit(list(slide.points), 1, 6, 'points', problem); items.forEach(text => long(text, 60, '重點', problem)); return image || emoji ? `<div class="with">${points(items)}${image ? image(680, 660, 2) : emoji}</div>` : points(items); },
  cards(slide, { problem, say, known }) {
    const items = limit(things(slide.cards), 2, 8, 'cards', problem);
    if (items.some(item => !str(item.front) || !str(item.back))) problem('每張卡要有 front（正面）和 back（背面）');
    items.forEach(item => { long(item.front, 16, '卡的正面', problem); long(item.back, 45, '卡的背面', problem); });
    return `<div class="grid" style="--n:${items.length > 4 ? Math.ceil(items.length / 2) : items.length};--rows:${items.length > 4 ? 2 : 1}">${items.map((item, i) => `<button type="button" class="flip in ${colour(i)}" style="--i:${i}" aria-pressed="false"><span class="front card" data-tip="${say.tap}">${known[item.picture] ? `<i class="pic ${item.picture}"></i>` : picture(item.emoji, undefined, `cards.${i}.emoji`)}<span${mark(`cards.${i}.front`)}>${words(item.front)}</span></span><span class="back card"><span${mark(`cards.${i}.back`)}>${words(item.back)}</span></span></button>`).join('')}</div>`;
  },
  quiz(slide, { problem, data, image }) {
    const options = limit(list(slide.options), 2, 6, 'options', problem), said = str(slide.answer);
    if (!asksSomething(slide.title, options)) problem(`這張 quiz 只有標題「${str(slide.title)}」，沒有題目。把學生要回答的問題完整寫在 title`);
    let right = options.indexOf(said);
    if (right < 0) right = options.findIndex(option => same(option) === same(said));
    if (right < 0 && /^[A-Fa-f]$/.test(said)) right = said.toUpperCase().charCodeAt(0) - 65;
    if (right < 0 || right >= options.length) problem('answer 要和 options 其中一項的文字完全相同');
    if (new Set(options.map(same)).size < options.length) problem('options 有重複的選項');
    options.forEach(option => long(option, 28, '選項', problem));
    data.answer = right;
    const drawn = `<div class="options">${options.map((option, i) => `<button type="button" class="option card in ${colour(i)}" style="--i:${i}"><span class="no">${String.fromCharCode(65 + i)}</span><span${mark(`options.${i}`)}>${words(option.replace(/^[A-F][.．、)]\s*/, ''))}</span></button>`).join('')}</div>`;
    return `${image ? `<div class="with one">${image(760, 580)}${drawn}</div>` : drawn}<div class="why"><span${mark('explain')}>${words(slide.explain || (right >= 0 ? options[right] : ''))}</span></div>`;
  },
  match(slide, { problem, seed }) {
    const pairs = limit(things(slide.pairs), 2, 6, 'pairs', problem);
    if (pairs.some(pair => !str(pair.left) || !str(pair.right))) problem('每對要有 left 和 right');
    for (const side of ['left', 'right']) if (new Set(pairs.map(pair => same(pair[side]))).size < pairs.length) problem(`pairs 的 ${side} 有重複，會有多過一個正確答案`);
    pairs.forEach(pair => { long(pair.left, 18, '配對', problem); long(pair.right, 22, '配對', problem); });
    const order = pairs.map((_, i) => i), right = shuffled(order, seed);
    return `<div class="pairs">${order.map(i => chip(pairs[i].left, `data-side="l" data-pair="${i}"${mark(`pairs.${i}.left`)}`, colour(i)) + chip(pairs[right[i]].right, `data-side="r" data-pair="${right[i]}"${mark(`pairs.${right[i]}.right`)}`, colour(right[i]))).join('')}</div>`;
  },
  sort(slide, { problem, seed }) {
    const groups = limit(things(slide.groups).map(group => ({ name: str(group.name), items: list(group.items) })), 2, 4, 'groups', problem), all = groups.flatMap((group, g) => group.items.map((text, n) => ({ text, g, n })));
    if (groups.some(group => !group.name || !group.items.length)) problem('每組要有 name 和 items');
    if (all.length > 12) problem('分類的項目最多共 12 個');
    if (new Set(all.map(item => same(item.text))).size < all.length) problem('同一項目不可放在兩組');
    all.forEach(item => long(item.text, 12, '項目', problem));
    return `<div class="chips">${shuffled(all, seed).map(item => chip(item.text, `data-g="${item.g}"${mark(`groups.${item.g}.items.${item.n}`)}`)).join('')}</div><div class="groups" style="--n:${groups.length}">${groups.map((group, g) => `<div class="group card" data-g="${g}" style="--c:var(--c${g + 1});--on:var(--on${g + 1})"><b${mark(`groups.${g}.name`)}>${words(group.name)}</b><div></div></div>`).join('')}</div>`;
  },
  order(slide, { problem, seed }) {
    const items = limit(list(slide.items), 3, 6, 'items', problem);
    if (new Set(items.map(same)).size < items.length) problem('items 有重複，次序會不清楚');
    items.forEach(text => long(text, 24, '項目', problem));
    return `<div class="chips">${shuffled(items.map((text, n) => ({ text, n })), seed).map(item => chip(item.text, `data-n="${item.n}"${mark(`items.${item.n}`)}`)).join('')}</div><ol class="slots">${items.map((_, i) => `<li class="${colour(i)}"><span class="no">${i + 1}</span><span></span></li>`).join('')}</ol>`;
  },
  fill(slide, { problem, image }) {
    const items = limit(list(slide.sentences), 1, 5, 'sentences', problem);
    if (items.some(text => !/\[[^[\]]+\]/.test(text))) problem('每句要用方括號標出答案，例如「水在 [100] °C 沸騰」');
    items.forEach(text => long(text, 60, '句子', problem));
    const drawn = `<div class="fill card">${items.map((text, i) => `<p class="in" style="--i:${i}"${mark(`sentences.${i}`)}>${words(text).replace(/\[([^[\]]+)\]/g, '<button type="button" class="gap">$1</button>')}</p>`).join('')}</div>`;
    return image ? `<div class="with one">${image(620, 640)}${drawn}</div>` : drawn;
  },
  steps(slide, { problem }) {
    const items = limit(things(slide.steps), 2, 5, 'steps', problem);
    if (items.some(item => !str(item.title))) problem('每個步驟要有 title');
    items.forEach(item => { long(item.title, 12, '步驟標題', problem); long(item.text, 40, '步驟說明', problem); });
    return `<ol class="steps" style="--n:${items.length}">${items.map((item, i) => `<li class="card ${colour(i)}">${picture(item.emoji, undefined, `steps.${i}.emoji`) || `<span class="no">${i + 1}</span>`}<b${mark(`steps.${i}.title`)}>${words(item.title)}</b>${str(item.text) ? `<span${mark(`steps.${i}.text`)}>${words(item.text)}</span>` : ''}</li>`).join('')}</ol>`;
  },
  two(slide, { problem }) {
    return `<div class="two">${['left', 'right'].map((side, i) => { const part = slide[side] && typeof slide[side] === 'object' ? slide[side] : {}, items = limit(list(part.points), 1, 5, `${side} 的 points`, problem); if (!str(part.heading)) problem(`${side} 要有 heading`); items.forEach(text => long(text, 40, '重點', problem)); return card(`<h3${mark(`${side}.heading`)}>${words(part.heading)}</h3><ul>${items.map((text, n) => `<li${mark(`${side}.points.${n}`)}>${words(text)}</li>`).join('')}</ul>`, i, colour(i)); }).join('')}</div>`;
  },
  numbers(slide, { problem }) {
    const items = limit(things(slide.numbers).filter(item => str(item.value)), 1, 4, 'numbers', problem), fit = item => Math.min(190, 1450 / items.length / [...str(item.value)].reduce((sum, char) => sum + (char.charCodeAt(0) > 0x2e7f ? 1 : /[.,]/.test(char) ? 0.3 : 0.62), 0)), least = Math.min(...items.map(fit), 190);
    return `<div class="numbers" style="--n:${items.length}">${items.map((item, i) => card(`<strong style="--big:${Math.round(Math.min(fit(item), least * 1.5))}px"${mark(`numbers.${i}.value`)} data-count="${esc(item.value)}">${esc(item.value)}</strong><span${mark(`numbers.${i}.label`)}>${words(item.label)}</span>${str(item.note) ? `<small${mark(`numbers.${i}.note`)}>${words(item.note)}</small>` : ''}`, i)).join('')}</div>`;
  },
  chart(slide, { problem }) { const items = list(slide.points).slice(0, 4), drawn = chart(slide, problem); return items.length ? `<div class="chartrow">${drawn}${points(items, 2)}</div>` : drawn; },
  table(slide, { problem }) {
    const columns = list(slide.columns), rows = (Array.isArray(slide.rows) ? slide.rows : []).filter(Array.isArray);
    if (!columns.length || !rows.length) problem('表格要有 columns（欄名）和 rows（資料行）');
    if (columns.length > 6 || rows.length > 8) problem('網頁簡報的表格最多 6 欄 8 行，請只選重點');
    if (rows.some(row => row.length !== columns.length)) problem('表格每行的格數要和欄數相同');
    return `<div class="sheet card in" style="--i:0"><table><tr>${columns.map((name, i) => `<th${mark(`columns.${i}`)}>${words(name)}</th>`).join('')}</tr>${rows.map((row, n) => `<tr>${columns.map((_, i) => `<td${mark(`rows.${n}.${i}`)}>${words(row[i])}</td>`).join('')}</tr>`).join('')}</table></div>`;
  },
  timer(slide, { problem, data, say }) {
    const minutes = Number(slide.minutes);
    if (!(minutes > 0 && minutes <= 60)) problem('minutes 要是 0.5 至 60 的數字');
    data.seconds = Math.round((minutes > 0 && minutes <= 60 ? minutes : 3) * 60);
    const items = list(slide.points).slice(0, 4);
    return `${items.length ? points(items) : ''}<div class="clock"><div class="dial"><b${mark('minutes')}></b></div><div class="row"><button type="button" class="press" data-act="start">${say.start}</button><button type="button" class="press plain" data-act="more">+1:00</button><button type="button" class="press plain" data-act="again">${say.again}</button></div></div>`;
  },
  wheel(slide, { problem, data, say }) {
    const items = limit(list(slide.items), 2, 36, 'items', problem), each = 360 / Math.max(2, items.length), rim = angle => [390 + 372 * Math.cos(angle * Math.PI / 180), 390 + 372 * Math.sin(angle * Math.PI / 180)].map(value => value.toFixed(1)).join(' ');
    data.items = JSON.stringify(items);
    // Names stand side by side without touching, also at their inner end.
    const room = 7, drawn = items.map(text => ([...text].length > room + 1 && !/^[\x20-\x7e]+$/.test(text) ? `${[...text].slice(0, room).join('')}…` : text.length > 16 ? `${text.slice(0, 15)}…` : text)), chars = Math.max(...drawn.map(text => [...text].reduce((sum, char) => sum + (char.charCodeAt(0) > 0x2e7f ? 1 : 0.58), 0)));
    const size = Math.min(50, 270 / chars, 2211 / (items.length * 1.05 + 6.3 * chars));
    return `<div class="disc"><svg viewBox="0 0 780 780" aria-hidden="true">${items.map((text, i) => `<path d="M390 390L${rim(i * each)}A372 372 0 0 1 ${rim((i + 1) * each)}Z" fill="var(--c${items.length % 5 === 1 && i === items.length - 1 ? 3 : i % 5 + 1})" stroke="var(--ink)" stroke-width="4"/><text transform="rotate(${((i + 0.5) * each).toFixed(2)} 390 390) translate(742 390)" text-anchor="end" dominant-baseline="central" font-size="${size.toFixed(0)}" fill="var(--on${items.length % 5 === 1 && i === items.length - 1 ? 3 : i % 5 + 1})">${esc(drawn[i])}</text>`).join('')}<circle cx="390" cy="390" r="46" fill="var(--card)" stroke="var(--ink)" stroke-width="6"/></svg></div><div class="side"><div class="pick card" aria-live="polite"${mark('items')}>？</div><button type="button" class="press" data-act="spin">${say.spin}</button></div>`;
  },
};
KINDS.section = KINDS.cover;
export const LAYOUTS = Object.keys(KINDS);
/** Kinds with room for a picture beside their words; cards may have one each. */
const PICTURED = ['cover', 'section', 'points', 'picture', 'quiz', 'fill'];
/** Kinds that show their own `text`; on the others it stands under the title. */
const OWN_TEXT = ['cover', 'section', 'picture'];
const TOUCH = ['cards', 'quiz', 'match', 'sort', 'order', 'fill', 'timer', 'wheel'], AGAIN = ['cards', 'quiz', 'match', 'sort', 'order', 'fill'];

// ---------------------------------------------------------------- ornaments
let art;
const put = (name, place, width, move = '') => art[name].replace('<svg', `<svg class="${move}" style="width:${width}px;${place}"`);
const ORNAMENT = {
  daisy(i, big) {
    if (big) return put('daisy', 'left:-60px;top:-60px', 330, 'sway') + put('daisy', 'right:-50px;top:-30px', 260, 'sway') + put('rainbow', 'right:60px;bottom:-60px', 460) + put('daisy', 'left:-40px;bottom:-70px', 300, 'sway') + put('cloud', 'left:330px;top:40px', 230, 'drift') + put('sun', 'right:330px;top:50px', 170, 'sway') + put('star', 'left:330px;bottom:90px;color:#fbb0c7', 100, 'sway');
    return [put('daisy', 'right:-40px;top:-50px', 230, 'sway') + put('star', 'right:210px;top:44px;color:#fde366', 78, 'sway'), put('cloud', 'right:30px;top:14px', 220, 'drift') + put('cloud', 'left:-50px;bottom:-34px', 200, 'drift'), put('sun', 'right:40px;top:20px', 170, 'sway') + put('daisy', 'left:-70px;bottom:-80px', 200, 'sway'), put('rainbow', 'right:30px;top:10px', 230) + put('star', 'left:20px;bottom:20px;color:#fbb0c7', 80, 'sway')][i % 4];
  },
  paper: (i, big) => (big ? put('pin', 'right:110px;top:90px;transform:rotate(-7deg)', 460) + put('open', 'right:130px;bottom:130px;transform:rotate(8deg)', 430) : put(i % 2 ? 'pin' : 'open', 'right:90px;top:40px;transform:rotate(-6deg);opacity:.85', 260)),
  pixel: (i, big) => Array.from({ length: big ? 60 : 26 }, (_, n) => `<i style="left:${(n * 137 + i * 61) % 1900}px;top:${(n * 211 + i * 97) % 1060}px;background:var(--c${n % 3 + 1});animation-delay:${-(n % 7) * 0.5}s"></i>`).join(''),
  capsule: (i, big) => (big ? [['left:110px;top:120px;rotate:-12deg', 210, 80, 4], ['right:170px;top:170px;rotate:10deg', 240, 88, 5], ['left:200px;bottom:170px;rotate:7deg', 190, 74, 2], ['right:260px;bottom:120px;rotate:-8deg', 230, 84, 3], ['left:46%;top:70px', 110, 110, 1], ['left:90px;bottom:330px', 96, 96, 5]] : [['right:120px;top:70px;rotate:9deg', 150, 58, i % 5 + 1], ['right:300px;top:84px', 58, 58, (i + 2) % 5 + 1]]).map(([place, w, h, c]) => `<i class="drift" style="${place};width:${w}px;height:${h}px;background:var(--c${c})"></i>`).join(''),
  grove: (i, big) => (big ? '<svg viewBox="0 0 600 900" style="right:60px;bottom:-60px;width:620px;opacity:.5"><g fill="none" stroke="#7fa078" stroke-width="5" stroke-linecap="round"><path d="M300 900C290 640 310 380 300 60"/>' + Array.from({ length: 9 }, (_, n) => { const y = 800 - n * 80, w = 230 - n * 18; return `<path d="M300 ${y}C${300 - w * 0.4} ${y - 90} ${300 - w} ${y - 90} ${300 - w} ${y - 130}C${300 - w * 0.5} ${y - 120} ${300 - 20} ${y - 60} 300 ${y}M300 ${y - 40}C${300 + w * 0.4} ${y - 130} ${300 + w} ${y - 130} ${300 + w} ${y - 170}C${300 + w * 0.5} ${y - 160} ${320} ${y - 100} 300 ${y - 40}"/>`; }).join('') + '</g></svg>' : ''),
  sticky: (i, big) => (big ? [['left:150px;top:120px;rotate:-9deg', 210, 4], ['right:170px;top:110px;rotate:8deg', 240, 2], ['left:210px;bottom:120px;rotate:7deg', 230, 3], ['right:220px;bottom:130px;rotate:-6deg', 200, 5]] : [['right:70px;top:36px;rotate:7deg', 130, i % 5 + 1], ['right:176px;top:58px;rotate:-6deg', 96, (i + 2) % 5 + 1]]).map(([place, size, c]) => `<i style="${place};width:${size}px;height:${size}px;background:var(--c${c});box-shadow:0 10px 16px rgba(45,42,38,.22)"></i>`).join(''),
  stripes: (i, big) => { const band = (n, c, w) => `<path d="M${n * w} 1080L${1100 + n * w} 0h${w * 0.82}L${n * w + w * 0.82} 1080z" fill="var(--c${c})"/>`; return `<svg viewBox="0 0 1920 1080" style="${big ? 'left:0;top:0;width:1920px' : 'right:-10px;top:-6px;width:520px;clip-path:polygon(44% 0,100% 0,100% 100%)'}">${[1, 5, 3, 4, 2].map((c, n) => band(n + (big ? 2.4 : 4), c, big ? 170 : 200)).join('')}</svg>`; },
  window: (i, big) => `<svg viewBox="0 0 190 60" style="right:${big ? 78 : 92}px;top:${big ? 64 : 76}px;width:190px">${[0, 64, 128].map((x, n) => `<g transform="translate(${x})"><path fill="#d4d0c8" d="M0 0h56v52H0z"/><path fill="none" stroke="#fff" stroke-width="4" d="M2 50V2h52"/><path fill="none" stroke="#404040" stroke-width="4" d="M54 2v48H2"/><path fill="none" stroke="#111" stroke-width="6" d="${['M14 38h20', 'M14 13h28v26H14zM14 17h28', 'M16 14l24 24M40 14L16 38'][n]}"/></g>`).join('')}</svg>`,
  block: (i, big) => (big ? [['left:150px;top:130px;rotate:12deg', 170, 2, 0], ['right:190px;bottom:170px', 150, 3, 50], ['right:210px;top:120px;rotate:-8deg', 120, 4, 0], ['left:230px;bottom:150px', 100, 5, 50]] : [['right:80px;top:48px;rotate:10deg', 96, i % 5 + 1, 0], ['right:206px;top:62px', 70, (i + 2) % 5 + 1, 50]]).map(([place, size, c, round]) => `<i class="sway" style="${place};width:${size}px;height:${size}px;border-radius:${round}%;border:5px solid #111;background:var(--c${c})"></i>`).join(''),
  cobalt: (i, big) => { const rows = big ? 12 : 5, h = big ? 78 : 26, wide = [5, 7, 4, 8, 6, 3, 7, 5, 8, 4, 6, 7]; return `<svg viewBox="0 0 400 ${rows * h}" style="right:${big ? 120 : 118}px;top:${big ? 72 : 98}px;width:${big ? 520 : 230}px"><g stroke="#1f2bc8" stroke-width="${big ? 10 : 9}">${Array.from({ length: rows }, (_, n) => { const w = wide[(n + i) % 12], from = (n * 5 + i * 3) % (17 - w); return Array.from({ length: w }, (_, c) => `<path d="M${(from + c) * 24 + 12} ${n * h}v${h}"/>`).join(''); }).join('')}</g></svg>`; },
  night: (i, big) => Array.from({ length: big ? 46 : 16 }, (_, n) => `<i style="left:${(n * 173 + i * 89) % 1900}px;top:${(n * 97 + i * 53) % (big ? 1040 : 260)}px;width:${n % 4 ? 6 : 11}px;height:${n % 4 ? 6 : 11}px;opacity:.75;animation-delay:${-(n % 8) * 0.6}s"></i>`).join('') + `<svg viewBox="0 0 100 100" class="sway" style="right:${big ? 200 : 90}px;top:${big ? 110 : 40}px;width:${big ? 230 : 110}px"><path fill="#f5e168" d="M66 8a44 44 0 1 0 26 60A36 36 0 0 1 66 8z"/></svg>`,
  poster: (i, big) => (big ? '' : `<svg viewBox="0 0 300 90" style="right:110px;top:74px;width:270px"><path d="M20 45H280" stroke="#0e0e14" stroke-width="9"/>${[2, 1, 3].map((c, n) => `<circle cx="${40 + n * 110}" cy="48" r="30" fill="#0e0e14"/><circle cx="${35 + n * 110}" cy="43" r="28" fill="var(--c${(c + i) % 3 + 1})" stroke="#0e0e14" stroke-width="5"/>`).join('')}</svg>`),
  tablet: (i, big) => { const c = n => `var(--c${(n + i) % 5 + 1})`; return big ? `<svg viewBox="0 0 400 400" style="right:90px;top:70px;width:600px"><path fill="${c(3)}" d="M200 0a200 200 0 0 1 200 200H200z"/><path fill="${c(2)}" d="M0 200a100 100 0 0 1 200 0v200A200 200 0 0 1 0 200z"/><circle cx="300" cy="300" r="96" fill="${c(1)}"/><path fill="${c(4)}" d="M0 0h120v60a60 60 0 0 1-120 0z"/></svg>` : `<svg viewBox="0 0 210 100" style="right:110px;top:62px;width:250px"><path fill="${c(3)}" d="M0 0a100 100 0 0 1 100 100H0z"/><path fill="${c(2)}" d="M110 50a50 50 0 0 1 100 0z"/><circle cx="160" cy="76" r="24" fill="${c(0)}"/></svg>`; },
  bold: (i, big) => { const n = big ? 7 : 3, size = big ? 74 : 34; return `<svg viewBox="0 0 ${n} ${n}" style="right:${big ? 110 : 60}px;top:${big ? 100 : 56}px;width:${n * size}px"><path fill="#0a0a0a" d="${Array.from({ length: n * n }, (_, c) => (c % 2 ? '' : `M${c % n} ${Math.floor(c / n)}h1v1h-1z`)).join('')}"/></svg>`; },
};

// ---------------------------------------------------------------- the typeface, only the characters in use
const tag = name => [...name].reduce((sum, char) => (sum << 8) + char.charCodeAt(0), 0);
/** A typeface file -> the same with only these characters (HarfBuzz, the library browsers use). */
async function cut(font, text) {
  // Started anew each time: the memory it took for a whole typeface is given back.
  const hb = (await WebAssembly.instantiate(fs.readFileSync(file('harfbuzz-subset.wasm')))).instance.exports;
  hb._initialize();
  const input = hb.hb_subset_input_create_or_fail(), at = hb.malloc(font.length), memory = () => new Uint8Array(hb.memory.buffer);
  memory().set(font, at);
  const blob = hb.hb_blob_create(at, font.length, 2, 0, 0), face = hb.hb_face_create(blob, 0);
  hb.hb_blob_destroy(blob);
  const features = hb.hb_subset_input_set(input, 6);
  hb.hb_set_clear(features);
  for (const name of ['kern', 'mark']) hb.hb_set_add(features, tag(name));
  const wanted = hb.hb_subset_input_unicode_set(input);
  for (const char of text) hb.hb_set_add(wanted, char.codePointAt(0));
  const made = hb.hb_subset_or_fail(face, input);
  hb.hb_subset_input_destroy(input);
  try {
    if (!made) throw new Error('The typeface could not be cut');
    const result = hb.hb_face_reference_blob(made), from = hb.hb_blob_get_data(result, 0), out = Buffer.from(memory().subarray(from, from + hb.hb_blob_get_length(result)));
    hb.hb_blob_destroy(result); hb.hb_face_destroy(made);
    return out;
  } finally { hb.hb_face_destroy(face); hb.free(at); }
}
/** The same typeface packed as WOFF. */
function pack(sfnt) {
  const count = sfnt.readUInt16BE(4), tables = Array.from({ length: count }, (_, i) => { const at = 12 + i * 16, from = sfnt.readUInt32BE(at + 8), size = sfnt.readUInt32BE(at + 12), raw = sfnt.subarray(from, from + size), small = zlib.deflateSync(raw, { level: 9 }); return { name: sfnt.subarray(at, at + 4), sum: sfnt.readUInt32BE(at + 4), size, data: small.length < size ? small : raw }; });
  let at = 44 + count * 20;
  const head = Buffer.alloc(at), parts = [head];
  tables.forEach((table, i) => { const row = 44 + i * 20; table.name.copy(head, row); head.writeUInt32BE(at, row + 4); head.writeUInt32BE(table.data.length, row + 8); head.writeUInt32BE(table.size, row + 12); head.writeUInt32BE(table.sum, row + 16); const pad = -table.data.length & 3; parts.push(table.data, Buffer.alloc(pad)); at += table.data.length + pad; });
  head.write('wOFF', 0, 'latin1'); sfnt.copy(head, 4, 0, 4); head.writeUInt32BE(at, 8); head.writeUInt16BE(count, 12); head.writeUInt32BE(12 + count * 16 + tables.reduce((sum, table) => sum + (table.size + 3 & ~3), 0), 16); head.writeUInt16BE(1, 20);
  return Buffer.concat(parts);
}
const used = html => [...new Set(`${html.replace(/<svg[\s\S]*?<\/svg>/g, part => part.replace(/<(?!text)[^>]*>/g, '')).replace(/<[^>]*>/g, ' ').replace(/&#(\d+);/g, (_, code) => String.fromCharCode(code))}0123456789:.,/%ABCDEF…？ `)].join('');
async function faces(style, html) {
  const text = used(html), made = {};
  for (const name of new Set(FONTS[style])) made[name] = pack(await cut(zlib.brotliDecompressSync(fs.readFileSync(file(`fonts/${name}.ttf.br`))), text)).toString('base64');
  return ['DeckHead', 'DeckBody'].map((family, i) => `@font-face{font-family:${family};src:url(data:font/woff;base64,${made[FONTS[style][i]]})}`).slice(0, new Set(FONTS[style]).size).join('');
}

const ICON = { back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', pen: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>', grid: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>', full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>' };
const inEnglish = slides => !/[\u3400-\u9fff]/.test(JSON.stringify(slides));
/** The slides of an outline in one look. `known`: the size of each picture by its key. */
function draw(slides, { style, say, known, logo, problems = [], advice = [] }) {
  art ||= JSON.parse(read('art.json'));
  let plain = 0;
  return slides.map((slide, i) => {
    const kind = str(slide.layout), title = str(slide.title), problem = (text, slight = false) => (slight ? advice : problems).push(`第 ${i + 1} 張：${text}`), big = kind === 'cover' || kind === 'section', data = {};
    if (!KINDS[kind]) { problem(`沒有「${kind}」這種版面，可用：${LAYOUTS.join('、')}`); return ''; }
    if (!title) problem(kind === 'quiz' ? 'title 要寫題目' : '沒有標題');
    long(title, kind === 'quiz' || kind === 'chart' ? 50 : 32, '標題', problem);
    const exact = slide.figure && !known[slide.picture] && PICTURED.includes(kind) ? figure(slide.figure, wordsOf(slide), problem) : null, seen = exact ? { exact: { ...exact, svg: `<svg viewBox="0 0 ${exact.w} ${exact.h}" role="img" aria-label="${esc(exact.about)}">${exact.svg}</svg>` } } : known, key = exact ? 'exact' : slide.picture;
    const image = seen[key] && PICTURED.includes(kind) ? (width, height, i) => shown(key, seen, exact && exact.w > exact.h * 2.4 ? Math.max(width, 980) : width, height, i) : null, under = OWN_TEXT.includes(kind) || same(slide.text) === same(title) ? '' : str(slide.text);
    long(under, 60, '說明', problem);
    if (slide.figure && !PICTURED.includes(kind)) problem(`${kind} 版面放不下 figure，請改用 picture、points、quiz 或 fill`);
    if (slide.picture && !PICTURED.includes(kind)) problem(`${kind} 版面放不下圖片，請改用 picture、points 或 quiz`);
    const inner = KINDS[kind](slide, { problem, data, say, seed: `${i}${title}`, emoji: picture(slide.emoji, 0, 'emoji'), known, image });
    const back = big ? 'b0' : `b${plain++ % 5 + 1}`;
    return `<section class="slide s-${kind}${big ? ' big' : ''}${image ? ' pictured' : ''} ${back}" data-kind="${kind}" aria-label="${esc(title)}"${Object.entries(data).map(([name, value]) => ` data-${name}="${esc(value)}"`).join('')}><div class="deco" aria-hidden="true">${ORNAMENT[style](i, big)}</div>${big ? '' : `<header><h2${mark('title')}>${words(title)}</h2>${under ? `<p class="under"${mark('text')}>${words(under)}</p>` : ''}</header>`}${AGAIN.includes(kind) ? `<button type="button" class="redo">${say.again}</button>` : ''}<main${kind === 'timer' && !list(slide.points).length ? ' class="solo"' : ''}>${inner}</main>${logo ? `<div class="logo"><i class="${logo}"></i></div>` : ''}</section>`;
  }).join('\n');
}
const fallback = css => css.replace(/("(?:Deck|F_)[A-Za-z]+"),/g, '$1,"PingFang HK","Microsoft JhengHei","Noto Sans TC","Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",').replace(/\/\*[\s\S]*?\*\//g, '');
const SAFE = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:; form-action 'none'; base-uri 'none'";
/** outline -> { count, problems, advice, html, bytes }. The rule .pics{} gives way to the pictures themselves. */
export async function makeWeb(deck) {
  const slides = things(deck.slides), problems = [], advice = [], style = STYLES.includes(deck.style) ? deck.style : 'daisy';
  if (!slides.length) throw new Error('slides 不可留空');
  if (deck.style && !STYLES.includes(deck.style)) problems.push(`沒有「${str(deck.style)}」這種風格，可用：${STYLES.join('、')}`);
  const english = inEnglish(slides), say = SAY[english ? 'en' : 'zh'], known = deck.pictures || {};
  const body = draw(slides, { style, say, known, logo: known[deck.logo] ? deck.logo : '', problems, advice });
  if (slides.length > 2 && slides[0].layout !== 'cover') advice.push('第 1 張用 cover 會更好');
  if (slides.length > 5 && !slides.some(slide => TOUCH.includes(slide.layout))) advice.push('整份沒有互動版面。加入 quiz、match、sort、cards 等會更好');
  const button = (id, label, icon) => `<button type="button" id="${id}" aria-label="${say[label]}" title="${say[label]}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[icon]}</svg></button>`;
  const css = fallback(`${await faces(style, `${body}${Object.values(say).join('')}`)}\n${read('player.css')}\n${read('styles.css')}`.replaceAll('"DeckBody"', new Set(FONTS[style]).size > 1 ? '"DeckBody"' : '"DeckHead"'));
  const html = `<!doctype html>
<html lang="${english ? 'en' : 'zh-Hant-HK'}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${SAFE}"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${esc(deck.title || slides[0].title)}</title>
<style>${css}
.pics{}</style></head>
<body class="${style}"><div id="stage">${body}<canvas id="ink" width="1" height="1"></canvas></div>
<nav id="bar">${button('back', 'back', 'back')}<span id="count"></span>${button('next', 'next', 'next')}${button('pen', 'pen', 'pen')}${button('grid', 'all', 'grid')}${button('full', 'full', 'full')}</nav><div id="line"></div><div id="all" hidden></div>
<script>window.DECK=${JSON.stringify({ start: say.start, pause: say.pause })};</script>
<script>${read('fit.js')}</script>
<script>${read('player.js')}</script></body></html>`;
  return { count: slides.length, problems, advice, html: '', bytes: Buffer.from(html, 'utf8') };
}
/** The first slides of a presentation in every look, side by side, to choose from. */
export async function makeLooks(deck) {
  const slides = things(deck.slides), english = inEnglish(slides), say = SAY[english ? 'en' : 'zh'], known = deck.pictures || {}, big = slide => ['cover', 'section'].includes(slide.layout);
  if (!slides.length) throw new Error('slides 不可留空');
  const front = big(slides[0]) ? slides[0] : { layout: 'cover', title: deck.title || slides[0].title }, next = slides.find(slide => ['points', 'cards', 'quiz', 'two', 'steps', 'numbers'].includes(slide.layout)) || slides.find(slide => !big(slide));
  const drawn = STYLES.map(style => [style, draw([front, ...(next ? [next] : [])], { style, say, known, logo: known[deck.logo] ? deck.logo : '' })]), text = used(drawn.map(([, html]) => html).join('')), rules = [];
  for (const name of new Set(Object.values(FONTS).flat())) rules.push(`@font-face{font-family:"F_${name}";src:url(data:font/woff;base64,${pack(await cut(zlib.brotliDecompressSync(fs.readFileSync(file(`fonts/${name}.ttf.br`))), text)).toString('base64')})}`);
  const css = fallback(`${rules.join('')}\n${read('player.css')}\n${read('styles.css')}\n${read('looks.css')}\n${STYLES.map(style => `.look.${style}{--head:"F_${FONTS[style][0]}",sans-serif;--body:"F_${FONTS[style][1]}",sans-serif}`).join('')}`);
  const html = `<!doctype html><html lang="${english ? 'en' : 'zh-Hant-HK'}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${SAFE}"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(deck.title)}</title><style>${css}\n.pics{}</style></head>
<body class="looks">${drawn.map(([style, inner]) => `<button type="button" class="look ${style}" data-style="${style}" aria-pressed="${style === deck.style}"><span class="two-up">${inner.replace(/<(\/?)button\b/g, '<$1span').replace(/<section class="/g, '<span class="tile"><section class="on ').replace(/<\/section>/g, '</section></span>')}</span><b></b></button>`).join('')}
<script>${read('fit.js')}</script><script>${read('looks.js')}</script></body></html>`;
  return { count: STYLES.length, problems: [], advice: [], html: '', bytes: Buffer.from(html, 'utf8') };
}
