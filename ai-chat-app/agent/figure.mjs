// Pictures that show a quantity, drawn by the platform from figures: an AI that paints cannot count.
const num = value => (value === undefined || value === null || value === '' ? NaN : Number(value));
const whole = (value, low, high) => Number.isInteger(num(value)) && num(value) >= low && num(value) <= high;
const EMOJI = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}{2})(?:[\ufe0f\u{1f3fb}-\u{1f3ff}]|\u200d\p{Extended_Pictographic})*$/u;
const FACE = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif', LINE = 'stroke="var(--ink)" stroke-width="5"';
const at = value => Number(value.toFixed(2));
/** One thing to count, in a square of 100 whose middle is x, y. */
const thing = (x, y, emoji, size = 74) => (emoji ? `<text x="${at(x)}" y="${at(y)}" font-size="${size}" text-anchor="middle" dominant-baseline="central" style="font-family:${FACE.replaceAll('"', '&quot;')}">${emoji}</text>` : `<circle cx="${at(x)}" cy="${at(y)}" r="${at(size * 0.42)}" fill="var(--c1)" ${LINE}/>`);
const said = value => (Number.isInteger(value) ? String(value) : String(at(value)));

const KIND = {
  array({ rows, columns, emoji }) {
    if (!whole(rows, 1, 12) || !whole(columns, 1, 12)) return 'array 要有 rows 和 columns（1 至 12）';
    const r = num(rows), c = num(columns);
    return { w: c * 100 + 60, h: r * 116 + 24, about: `${r} 排，每排 ${c} 個`, total: r * c, parts: [r, c], svg: Array.from({ length: r }, (_, y) => `<rect x="14" y="${y * 116 + 16}" width="${c * 100 + 32}" height="100" rx="26" fill="var(--c${y % 5 + 1})" opacity=".2"/>${Array.from({ length: c }, (_, x) => thing(x * 100 + 80, y * 116 + 66, emoji)).join('')}`).join('') };
  },
  groups({ groups, each, emoji }) {
    if (!whole(groups, 1, 12) || !whole(each, 1, 12)) return 'groups 要有 groups（組數）和 each（每組數目），1 至 12';
    const g = num(groups), n = num(each), wide = Math.ceil(Math.sqrt(n)), high = Math.ceil(n / wide), across = Array.from({ length: g }, (_, i) => i + 1).map(k => { const rows = Math.ceil(g / k); return [k, (k * rows - g) * 0.4 + Math.abs(Math.log(k * (wide + 0.7) / (rows * (high + 0.7)) / 1.3))]; }).sort((a, b) => a[1] - b[1])[0][0], down = Math.ceil(g / across), w = wide * 100 + 50, h = high * 100 + 50;
    return { w: across * (w + 26) + 4, h: down * (h + 26) + 4, about: `${g} 組，每組 ${n} 個`, total: g * n, parts: [g, n], svg: Array.from({ length: g }, (_, i) => { const left = i % across * (w + 26) + 15, top = Math.floor(i / across) * (h + 26) + 15; return `<rect x="${left}" y="${top}" width="${w}" height="${h}" rx="40" fill="var(--c${i % 5 + 1})" fill-opacity=".2" ${LINE}/>${Array.from({ length: n }, (__, k) => { const row = Math.floor(k / wide), inRow = Math.min(wide, n - row * wide); return thing(left + w / 2 + (k % wide - (inRow - 1) / 2) * 100, top + 75 + row * 100, emoji); }).join('')}`; }).join('') };
  },
  count({ number, emoji }) {
    if (!whole(number, 1, 100)) return 'count 要有 number（1 至 100）';
    const n = num(number), row = n <= 10 ? 5 : 10, down = Math.ceil(n / row), across = Math.min(n, row);
    return { w: across * 100 + 40, h: down * 100 + 40, about: `${n} 個`, total: n, parts: [], svg: Array.from({ length: n }, (_, i) => thing(i % row * 100 + 70, Math.floor(i / row) * 100 + 70, emoji)).join('') };
  },
  fraction({ parts, shaded, shape }) {
    if (!whole(parts, 1, 20) || !whole(shaded, 0, num(parts))) return 'fraction 要有 parts（等分數，1 至 20）和 shaded（塗色份數，不多於 parts）';
    const n = num(parts), full = num(shaded), fill = i => (i < full ? 'var(--c1)' : 'var(--card,#fff)'), about = `${n} 等份，塗了 ${full} 份`;
    if (shape === 'bar') return { w: 1000, h: 260, about, total: n, parts: [full, n], svg: Array.from({ length: n }, (_, i) => `<rect x="${at(20 + i * 960 / n)}" y="20" width="${at(960 / n)}" height="220" fill="${fill(i)}" ${LINE}/>`).join('') };
    const rim = i => { const angle = (i / n - 0.25) * 2 * Math.PI; return `${at(260 + 235 * Math.cos(angle))} ${at(260 + 235 * Math.sin(angle))}`; };
    return { w: 520, h: 520, about, total: n, parts: [full, n], svg: n === 1 ? `<circle cx="260" cy="260" r="235" fill="${fill(0)}" ${LINE}/>` : Array.from({ length: n }, (_, i) => `<path d="M260 260L${rim(i)}A235 235 0 0 1 ${rim(i + 1)}Z" fill="${fill(i)}" ${LINE} stroke-linejoin="round"/>`).join('') };
  },
  line({ from, to, step = 1, marks = [] }) {
    const a = num(from), b = num(to), gap = num(step), count = Math.round((b - a) / gap);
    if (!(b > a) || !(gap > 0) || count < 1 || count > 20 || Math.abs(a + count * gap - b) > 1e-6) return 'line 要有 from、to 和 step，最多 20 格，而且剛好數到 to';
    const x = value => at(70 + (value - a) / (b - a) * 1260), dots = (Array.isArray(marks) ? marks : [marks]).map(num).filter(value => value >= a && value <= b);
    return { w: 1400, h: 260, about: `數線 ${said(a)} 至 ${said(b)}${dots.length ? `，標示 ${dots.map(said).join('、')}` : ''}`, total: null, parts: dots, svg: `<path d="M20 120H1380M1350 96L1384 120L1350 144M50 96L16 120L50 144" fill="none" ${LINE} stroke-linecap="round" stroke-linejoin="round"/>${Array.from({ length: count + 1 }, (_, i) => { const value = a + i * gap; return `<path d="M${x(value)} 94V146" ${LINE}/><text x="${x(value)}" y="206" font-size="${count > 12 ? 38 : 48}" text-anchor="middle" fill="var(--ink)">${said(value)}</text>`; }).join('')}${dots.map(value => `<circle cx="${x(value)}" cy="120" r="24" fill="var(--c1)" ${LINE}/>`).join('')}` };
  },
  clock({ hour, minute = 0 }) {
    if (!whole(hour, 0, 23) || !whole(minute, 0, 59)) return 'clock 要有 hour（0 至 23）和 minute（0 至 59）';
    const h = num(hour), m = num(minute), hand = (turn, long, wide) => { const angle = (turn - 0.25) * 2 * Math.PI; return `<path d="M260 260L${at(260 + long * Math.cos(angle))} ${at(260 + long * Math.sin(angle))}" stroke="var(--ink)" stroke-width="${wide}" stroke-linecap="round"/>`; };
    return { w: 520, h: 520, about: `時鐘 ${h}:${String(m).padStart(2, '0')}`, total: null, parts: [], svg: `<circle cx="260" cy="260" r="244" fill="#fff" stroke="var(--ink)" stroke-width="12"/>${Array.from({ length: 60 }, (_, i) => { const angle = i / 30 * Math.PI, from = i % 5 ? 224 : 212; return `<path d="M${at(260 + from * Math.cos(angle))} ${at(260 + from * Math.sin(angle))}L${at(260 + 236 * Math.cos(angle))} ${at(260 + 236 * Math.sin(angle))}" stroke="#222" stroke-width="${i % 5 ? 3 : 7}"/>`; }).join('')}${Array.from({ length: 12 }, (_, i) => { const angle = ((i + 1) / 12 - 0.25) * 2 * Math.PI; return `<text x="${at(260 + 178 * Math.cos(angle))}" y="${at(260 + 178 * Math.sin(angle))}" font-size="54" text-anchor="middle" dominant-baseline="central" style="fill:#222">${i + 1}</text>`; }).join('')}<g style="--ink:#222">${hand((h % 12 + m / 60) / 12, 118, 18)}</g><g style="--ink:#d3322a">${hand(m / 60, 186, 11)}</g><circle cx="260" cy="260" r="16" fill="#222"/>` };
  },
};
export const FIGURES = Object.keys(KIND);

/** A figure -> { w, h, svg, about }, or null after telling `problem` what is wrong. `words`: everything written on the slide. */
export function figure(given, words, problem) {
  const kind = String(given?.kind || '');
  if (!KIND[kind]) { problem(`figure 的 kind 要是 ${FIGURES.join('、')} 其中一種`); return null; }
  const emoji = String(given.emoji ?? '').trim(), made = KIND[kind]({ ...given, emoji: EMOJI.test(emoji) ? emoji : '' });
  if (typeof made === 'string') { problem(`figure：${made}`); return null; }
  // The picture and the words must tell of the same quantity.
  const told = (words.match(/\d+/g) || []).map(Number), left = [...told], parts = made.parts.length && made.parts.every(part => { const n = left.indexOf(part); return n >= 0 && left.splice(n, 1); });
  if (['array', 'groups', 'count'].includes(kind) && told.length && !told.includes(made.total) && !parts) problem(`圖中是 ${made.about}${made.parts.length ? `（共 ${made.total} 個）` : ''}，和這一張的文字不符`);
  return made;
}
