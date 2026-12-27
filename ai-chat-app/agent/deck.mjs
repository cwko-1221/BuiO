// Turns the AI's outline into a web presentation: one page that needs nothing else, with things to
// touch. The AI writes the content; the look, the movement and the games are the platform's own.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';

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
const picture = (value, i) => (EMOJI.test(str(value)) ? `<span class="emoji${i === undefined ? '' : ' in'}"${i === undefined ? '' : ` style="--i:${i}"`} aria-hidden="true">${str(value)}</span>` : '');
const same = text => str(text).normalize('NFKC').replace(/[\s。．.、，,！!？?「」'"]/g, '').toLowerCase();

export const STYLES = ['daisy', 'paper', 'pixel', 'capsule', 'grove', 'bold'];
const FONTS = { daisy: ['round', 'round'], paper: ['black', 'hand'], pixel: ['pixel', 'sans'], capsule: ['serif', 'sans'], grove: ['serif', 'sans'], bold: ['black', 'sans'] };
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
const card = (inner, i, classes = '') => `<div class="card in ${classes}" style="--i:${i}">${inner}</div>`;
const limit = (items, low, high, name, problem) => { if (items.length < low) problem(`${name} 要有至少 ${low} 項`); if (items.length > high) problem(`${name} 最多 ${high} 項，請刪減或分成兩張`); return items.slice(0, high); };
const long = (text, most, name, problem) => { const wide = [...str(text)].reduce((sum, char) => sum + (char.charCodeAt(0) > 0x2e7f ? 1 : 0.5), 0); if (wide > most) problem(`${name}「${str(text).slice(0, 12)}…」太長（約 ${Math.round(wide)} 字），請縮至 ${most} 字內`); return text; };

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
  const legend = series.length > 1 ? `<div class="legend">${unit ? `<span>（${esc(unit)}）</span>` : ''}${series.map((item, i) => `<span class="${colour(i)}"><i></i>${esc(item.name)}</span>`).join('')}</div>` : '';
  if (kind === 'line') {
    const x = i => 60 + i * 1080 / Math.max(1, labels.length - 1), y = value => 430 - value / top * 360;
    return `<div class="plot card in" style="--i:0"><svg viewBox="0 0 1200 500" role="img" aria-label="${esc(slide.title)}"><path d="M30 430H1170" stroke="var(--ink)" stroke-width="4"/>${series.map((item, s) => { const at = item.values.map((value, i) => [x(i), y(value), value, i]).filter(point => Number.isFinite(point[2])); return `<g class="${colour(s)}"><path class="line" pathLength="1" stroke="var(--c)" d="M${at.map(point => `${point[0].toFixed(1)} ${point[1].toFixed(1)}`).join('L')}"/>${at.map(point => `<circle cx="${point[0].toFixed(1)}" cy="${point[1].toFixed(1)}" r="12" fill="var(--c)" stroke="var(--ink)" stroke-width="3"/><text x="${point[0].toFixed(1)}" y="${(point[1] + (series.some((other, o) => o !== s && (other.values[point[3]] > point[2] || (other.values[point[3]] === point[2] && o < s))) ? 50 : -26)).toFixed(1)}" text-anchor="middle" font-size="30">${say(point[2])}</text>`).join('')}</g>`; }).join('')}${labels.map((label, i) => `<text x="${x(i).toFixed(1)}" y="482" text-anchor="middle" font-size="30">${esc(label)}</text>`).join('')}</svg>${legend}</div>`;
  }
  return `<div class="plot card in" style="--i:0"><div class="bars" style="${sizes}">${labels.map((label, i) => `<div><div class="up">${series.map((item, s) => (Number.isFinite(item.values[i]) ? `<div class="bar ${colour(series.length > 1 ? s : i)}" style="--v:${(item.values[i] / top).toFixed(4)};--i:${i}"><b data-count="${said(item.values[i])}">${said(item.values[i])}</b></div>` : '')).join('')}</div><span>${esc(label)}</span></div>`).join('')}</div>${legend}</div>`;
}

// ---------------------------------------------------------------- one slide of each kind
const points = (items, start = 0) => `<ol class="points">${items.map((text, i) => { const led = /^(.{1,12}?)[：:]\s*(.+)$/s.exec(text); return `<li class="card in ${colour(i)}" style="--i:${start + i}"><span class="no">${i + 1}</span><span>${led ? `<b>${words(led[1])}</b>${words(led[2])}` : words(text)}</span></li>`; }).join('')}</ol>`;
const chip = (text, more, classes = '') => `<button type="button" class="chip card ${classes}" ${more}>${words(text)}</button>`;
const KINDS = {
  cover: (slide, { emoji }) => `${emoji}<h1 class="in" style="--i:1">${words(slide.title)}</h1>${str(slide.text) ? `<p class="lead in" style="--i:2">${words(slide.text)}</p>` : ''}`,
  points(slide, { problem, emoji }) { const items = limit(list(slide.points), 1, 6, 'points', problem); items.forEach(text => long(text, 60, '重點', problem)); return emoji ? `<div class="with">${points(items)}${emoji}</div>` : points(items); },
  cards(slide, { problem, say }) {
    const items = limit(things(slide.cards), 2, 8, 'cards', problem);
    if (items.some(item => !str(item.front) || !str(item.back))) problem('每張卡要有 front（正面）和 back（背面）');
    items.forEach(item => { long(item.front, 16, '卡的正面', problem); long(item.back, 45, '卡的背面', problem); });
    return `<div class="grid" style="--n:${items.length > 4 ? Math.ceil(items.length / 2) : items.length};--rows:${items.length > 4 ? 2 : 1}">${items.map((item, i) => `<button type="button" class="flip in ${colour(i)}" style="--i:${i}" aria-pressed="false"><span class="front card" data-tip="${say.tap}">${picture(item.emoji)}<span>${words(item.front)}</span></span><span class="back card"><span>${words(item.back)}</span></span></button>`).join('')}</div>`;
  },
  quiz(slide, { problem, data }) {
    const options = limit(list(slide.options), 2, 6, 'options', problem), said = str(slide.answer);
    let right = options.findIndex(option => same(option) === same(said));
    if (right < 0 && /^[A-Fa-f]$/.test(said)) right = said.toUpperCase().charCodeAt(0) - 65;
    if (right < 0 || right >= options.length) problem('answer 要和 options 其中一項的文字完全相同');
    if (new Set(options.map(same)).size < options.length) problem('options 有重複的選項');
    options.forEach(option => long(option, 28, '選項', problem));
    data.answer = right;
    return `<div class="options">${options.map((option, i) => `<button type="button" class="option card in ${colour(i)}" style="--i:${i}"><span class="no">${String.fromCharCode(65 + i)}</span><span>${words(option.replace(/^[A-F][.．、)]\s*/, ''))}</span></button>`).join('')}</div><div class="why"><span>${words(slide.explain || (right >= 0 ? options[right] : ''))}</span></div>`;
  },
  match(slide, { problem, seed }) {
    const pairs = limit(things(slide.pairs), 2, 6, 'pairs', problem);
    if (pairs.some(pair => !str(pair.left) || !str(pair.right))) problem('每對要有 left 和 right');
    for (const side of ['left', 'right']) if (new Set(pairs.map(pair => same(pair[side]))).size < pairs.length) problem(`pairs 的 ${side} 有重複，會有多過一個正確答案`);
    pairs.forEach(pair => { long(pair.left, 18, '配對', problem); long(pair.right, 22, '配對', problem); });
    const order = pairs.map((_, i) => i), right = shuffled(order, seed);
    return `<div class="pairs">${order.map(i => chip(pairs[i].left, `data-side="l" data-pair="${i}"`, colour(i)) + chip(pairs[right[i]].right, `data-side="r" data-pair="${right[i]}"`, colour(right[i]))).join('')}</div>`;
  },
  sort(slide, { problem, seed }) {
    const groups = limit(things(slide.groups).map(group => ({ name: str(group.name), items: list(group.items) })), 2, 4, 'groups', problem), all = groups.flatMap((group, g) => group.items.map(text => ({ text, g })));
    if (groups.some(group => !group.name || !group.items.length)) problem('每組要有 name 和 items');
    if (all.length > 12) problem('分類的項目最多共 12 個');
    if (new Set(all.map(item => same(item.text))).size < all.length) problem('同一項目不可放在兩組');
    all.forEach(item => long(item.text, 12, '項目', problem));
    return `<div class="chips">${shuffled(all, seed).map(item => chip(item.text, `data-g="${item.g}"`)).join('')}</div><div class="groups" style="--n:${groups.length}">${groups.map((group, g) => `<div class="group card" data-g="${g}" style="--c:var(--c${g + 1});--on:var(--on${g + 1})"><b>${words(group.name)}</b><div></div></div>`).join('')}</div>`;
  },
  order(slide, { problem, seed }) {
    const items = limit(list(slide.items), 3, 6, 'items', problem);
    if (new Set(items.map(same)).size < items.length) problem('items 有重複，次序會不清楚');
    items.forEach(text => long(text, 24, '項目', problem));
    return `<div class="chips">${shuffled(items.map((text, n) => ({ text, n })), seed).map(item => chip(item.text, `data-n="${item.n}"`)).join('')}</div><ol class="slots">${items.map((_, i) => `<li class="${colour(i)}"><span class="no">${i + 1}</span><span></span></li>`).join('')}</ol>`;
  },
  fill(slide, { problem }) {
    const items = limit(list(slide.sentences), 1, 5, 'sentences', problem);
    if (items.some(text => !/\[[^[\]]+\]/.test(text))) problem('每句要用方括號標出答案，例如「水在 [100] °C 沸騰」');
    items.forEach(text => long(text, 60, '句子', problem));
    return `<div class="fill card">${items.map((text, i) => `<p class="in" style="--i:${i}">${words(text).replace(/\[([^[\]]+)\]/g, '<button type="button" class="gap">$1</button>')}</p>`).join('')}</div>`;
  },
  steps(slide, { problem }) {
    const items = limit(things(slide.steps), 2, 5, 'steps', problem);
    if (items.some(item => !str(item.title))) problem('每個步驟要有 title');
    items.forEach(item => { long(item.title, 12, '步驟標題', problem); long(item.text, 40, '步驟說明', problem); });
    return `<ol class="steps" style="--n:${items.length}">${items.map((item, i) => `<li class="card ${colour(i)}">${picture(item.emoji) || `<span class="no">${i + 1}</span>`}<b>${words(item.title)}</b>${str(item.text) ? `<span>${words(item.text)}</span>` : ''}</li>`).join('')}</ol>`;
  },
  two(slide, { problem }) {
    return `<div class="two">${['left', 'right'].map((side, i) => { const part = slide[side] && typeof slide[side] === 'object' ? slide[side] : {}, items = limit(list(part.points), 1, 5, `${side} 的 points`, problem); if (!str(part.heading)) problem(`${side} 要有 heading`); items.forEach(text => long(text, 40, '重點', problem)); return card(`<h3>${words(part.heading)}</h3><ul>${items.map(text => `<li>${words(text)}</li>`).join('')}</ul>`, i, colour(i)); }).join('')}</div>`;
  },
  numbers(slide, { problem }) {
    const items = limit(things(slide.numbers).filter(item => str(item.value)), 1, 4, 'numbers', problem), fit = item => Math.min(190, 1450 / items.length / [...str(item.value)].reduce((sum, char) => sum + (char.charCodeAt(0) > 0x2e7f ? 1 : /[.,]/.test(char) ? 0.3 : 0.62), 0)), least = Math.min(...items.map(fit), 190);
    return `<div class="numbers" style="--n:${items.length}">${items.map((item, i) => card(`<strong style="--big:${Math.round(Math.min(fit(item), least * 1.5))}px" data-count="${esc(item.value)}">${esc(item.value)}</strong>${words(item.label)}${str(item.note) ? `<small>${words(item.note)}</small>` : ''}`, i)).join('')}</div>`;
  },
  chart(slide, { problem }) { const items = list(slide.points).slice(0, 4), drawn = chart(slide, problem); return items.length ? `<div class="chartrow">${drawn}${points(items, 2)}</div>` : drawn; },
  table(slide, { problem }) {
    const columns = list(slide.columns), rows = (Array.isArray(slide.rows) ? slide.rows : []).filter(Array.isArray);
    if (!columns.length || !rows.length) problem('表格要有 columns（欄名）和 rows（資料行）');
    if (columns.length > 6 || rows.length > 8) problem('網頁簡報的表格最多 6 欄 8 行，請只選重點');
    if (rows.some(row => row.length !== columns.length)) problem('表格每行的格數要和欄數相同');
    return `<div class="sheet card in" style="--i:0"><table><tr>${columns.map(name => `<th>${words(name)}</th>`).join('')}</tr>${rows.map(row => `<tr>${columns.map((_, i) => `<td>${words(row[i])}</td>`).join('')}</tr>`).join('')}</table></div>`;
  },
  timer(slide, { problem, data, say }) {
    const minutes = Number(slide.minutes);
    if (!(minutes > 0 && minutes <= 60)) problem('minutes 要是 0.5 至 60 的數字');
    data.seconds = Math.round((minutes > 0 && minutes <= 60 ? minutes : 3) * 60);
    const items = list(slide.points).slice(0, 4);
    return `${items.length ? points(items) : ''}<div class="clock"><div class="dial"><b></b></div><div class="row"><button type="button" class="press" data-act="start">${say.start}</button><button type="button" class="press plain" data-act="more">+1:00</button><button type="button" class="press plain" data-act="again">${say.again}</button></div></div>`;
  },
  wheel(slide, { problem, data, say }) {
    const items = limit(list(slide.items), 2, 36, 'items', problem), each = 360 / Math.max(2, items.length), at = angle => [390 + 372 * Math.cos(angle * Math.PI / 180), 390 + 372 * Math.sin(angle * Math.PI / 180)].map(value => value.toFixed(1)).join(' ');
    data.items = JSON.stringify(items);
    // Names stand side by side without touching, also at their inner end.
    const room = 7, drawn = items.map(text => ([...text].length > room + 1 && !/^[\x20-\x7e]+$/.test(text) ? `${[...text].slice(0, room).join('')}…` : text.length > 16 ? `${text.slice(0, 15)}…` : text)), chars = Math.max(...drawn.map(text => [...text].reduce((sum, char) => sum + (char.charCodeAt(0) > 0x2e7f ? 1 : 0.58), 0)));
    const size = Math.min(50, 270 / chars, 2211 / (items.length * 1.05 + 6.3 * chars));
    return `<div class="disc"><svg viewBox="0 0 780 780" aria-hidden="true">${items.map((text, i) => `<path d="M390 390L${at(i * each)}A372 372 0 0 1 ${at((i + 1) * each)}Z" fill="var(--c${items.length % 5 === 1 && i === items.length - 1 ? 3 : i % 5 + 1})" stroke="var(--ink)" stroke-width="4"/><text transform="rotate(${((i + 0.5) * each).toFixed(2)} 390 390) translate(742 390)" text-anchor="end" dominant-baseline="central" font-size="${size.toFixed(0)}" fill="var(--on${items.length % 5 === 1 && i === items.length - 1 ? 3 : i % 5 + 1})">${esc(drawn[i])}</text>`).join('')}<circle cx="390" cy="390" r="46" fill="var(--card)" stroke="var(--ink)" stroke-width="6"/></svg></div><div class="side"><div class="pick card" aria-live="polite">？</div><button type="button" class="press" data-act="spin">${say.spin}</button></div>`;
  },
};
KINDS.section = KINDS.cover;
export const LAYOUTS = Object.keys(KINDS);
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
async function faces(style, html) {
  const text = [...new Set(`${html.replace(/<svg[\s\S]*?<\/svg>/g, part => part.replace(/<(?!text)[^>]*>/g, '')).replace(/<[^>]*>/g, ' ').replace(/&#(\d+);/g, (_, code) => String.fromCharCode(code))}0123456789:.,/%ABCDEF…？ `)].join(''), made = {};
  for (const name of new Set(FONTS[style])) made[name] = pack(await cut(zlib.brotliDecompressSync(fs.readFileSync(file(`fonts/${name}.ttf.br`))), text)).toString('base64');
  return ['DeckHead', 'DeckBody'].map((family, i) => `@font-face{font-family:${family};src:url(data:font/woff;base64,${made[FONTS[style][i]]})}`).slice(0, new Set(FONTS[style]).size).join('');
}

const ICON = { back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', pen: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>', grid: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>', full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>' };
/** outline -> { count, problems, advice, html, bytes } */
export async function makeWeb(deck) {
  const slides = things(deck.slides), problems = [], advice = [], style = STYLES.includes(deck.style) ? deck.style : 'daisy';
  if (!slides.length) throw new Error('slides 不可留空');
  if (deck.style && !STYLES.includes(deck.style)) problems.push(`沒有「${str(deck.style)}」這種風格，可用：${STYLES.join('、')}`);
  art ||= JSON.parse(read('art.json'));
  const english = !/[\u3400-\u9fff]/.test(JSON.stringify(slides)), say = SAY[english ? 'en' : 'zh'];
  let plain = 0;
  const body = slides.map((slide, i) => {
    const kind = str(slide.layout), title = str(slide.title), problem = text => problems.push(`第 ${i + 1} 張：${text}`), big = kind === 'cover' || kind === 'section', data = {};
    if (!KINDS[kind]) { problem(`沒有「${kind}」這種版面，可用：${LAYOUTS.join('、')}`); return ''; }
    if (!title) problem(kind === 'quiz' ? 'title 要寫題目' : '沒有標題');
    long(title, kind === 'quiz' || kind === 'chart' ? 50 : 32, '標題', problem);
    const inner = KINDS[kind](slide, { problem, data, say, seed: `${i}${title}`, emoji: picture(slide.emoji, 0) });
    const back = big ? 'b0' : `b${plain++ % 5 + 1}`;
    return `<section class="slide s-${kind}${big ? ' big' : ''} ${back}" data-kind="${kind}" aria-label="${esc(title)}"${Object.entries(data).map(([name, value]) => ` data-${name}="${esc(value)}"`).join('')}><div class="deco" aria-hidden="true">${ORNAMENT[style](i, big)}</div>${big ? '' : `<header><h2>${words(title)}</h2></header>`}${AGAIN.includes(kind) ? `<button type="button" class="redo">${say.again}</button>` : ''}<main${kind === 'timer' && !list(slide.points).length ? ' class="solo"' : ''}>${inner}</main></section>`;
  }).join('\n');
  if (slides.length > 2 && slides[0].layout !== 'cover') advice.push('第 1 張用 cover 會更好');
  if (slides.length > 5 && !slides.some(slide => TOUCH.includes(slide.layout))) advice.push('整份沒有互動版面。加入 quiz、match、sort、cards 等會更好');
  const button = (id, label, icon) => `<button type="button" id="${id}" aria-label="${say[label]}" title="${say[label]}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[icon]}</svg></button>`;
  const css = `${await faces(style, `${body}${Object.values(say).join('')}`)}\n${read('player.css')}\n${read('styles.css')}`.replaceAll('"DeckBody"', new Set(FONTS[style]).size > 1 ? '"DeckBody"' : '"DeckHead"').replace(/("Deck(?:Head|Body)"),/g, '$1,"PingFang HK","Microsoft JhengHei","Noto Sans TC","Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",').replace(/\/\*[\s\S]*?\*\//g, '');
  const html = `<!doctype html>
<html lang="${english ? 'en' : 'zh-Hant-HK'}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; form-action 'none'; base-uri 'none'"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${esc(deck.title || slides[0].title)}</title>
<style>${css}</style></head>
<body class="${style}"><div id="stage">${body}<canvas id="ink" width="1" height="1"></canvas></div>
<nav id="bar">${button('back', 'back', 'back')}<span id="count"></span>${button('next', 'next', 'next')}${button('pen', 'pen', 'pen')}${button('grid', 'all', 'grid')}${button('full', 'full', 'full')}</nav><div id="line"></div><div id="all" hidden></div>
<script>window.DECK=${JSON.stringify({ start: say.start, pause: say.pause })};</script>
<script>${read('player.js')}</script></body></html>`;
  return { count: slides.length, problems, advice, html: '', bytes: Buffer.from(html, 'utf8') };
}
