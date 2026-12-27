// Turns the AI's outline of a slide into boxes with exact places. The PowerPoint file and
// the preview are both drawn from these boxes, so what the teacher sees is what is saved.
export const W = 13.333, H = 7.5;
export const COLOR = { ink: '22303C', muted: '5C6B78', line: 'D5DDDC', paper: 'FFFFFF', soft: 'EEF4F2', teal: '0B6E72', deep: '0A4A50', mark: 'D9622B', pale: 'BFD9D8' };
export const SERIES = ['0B6E72', 'D9622B', '7A9E3B', '4A6FA5', 'B08A1E', '8B5A8C'];
export const FONT = 'Microsoft JhengHei';
const LEFT = 0.75, WIDE = W - LEFT * 2, TOP = 1.75, BOTTOM = 6.75, LINE = 1.33;

const em = char => /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uff60\u3000-\u30ff]/.test(char) ? 1 : /[A-Z%@&MW]/.test(char) ? 0.72 : /\d/.test(char) ? 0.58 : /[\s.,:;'|!()[\]-]/.test(char) ? 0.36 : 0.55;
export const widthOf = (text, size) => [...String(text)].reduce((sum, char) => sum + em(char), 0) * size / 72;
export function linesOf(text, size, width) {
  let count = 0;
  for (const row of String(text).split('\n')) {
    let at = 0; count++;
    for (const word of row.match(/[\u2e80-\u9fff\uf900-\ufaff\uff00-\uff60\u3000-\u30ff]|[^\s\u2e80-\u9fff\uf900-\ufaff\uff00-\uff60\u3000-\u30ff]+|\s+/g) || []) {
      const wide = widthOf(word, size);
      if (at && at + wide > width) { count++; at = 0; }
      at += wide;
    }
  }
  return count;
}
const heightOf = (text, size, width) => linesOf(text, size, width - 0.05) * size * LINE / 72;

const str = value => value === undefined || value === null ? '' : String(value).trim();
const list = value => Array.isArray(value) ? value.map(str).filter(Boolean) : str(value) ? [str(value)] : [];
/** 「減法：退位最弱」 -> its first words stand out. */
const lead = text => { const found = /^(.{1,14}?)[：:]\s*(.+)$/s.exec(text); return found ? [found[1], found[2]] : null; };
const num = value => typeof value === 'number' ? value : value === null || value === undefined || str(value) === '' ? null : Number(String(value).replace(/[%,分\s]/g, ''));

function points(boxes, items, area, problem, { most = 22, least = 16 } = {}) {
  const pairs = items.map(lead), led = items.length > 1 && pairs.every(Boolean) && area.w > 7, side = led ? Math.min(3.4, Math.max(...pairs.map(pair => widthOf(pair[0], most))) + 0.45) : 0;
  for (let size = most; size >= least; size -= 2) {
    const tall = items.map((text, i) => led ? Math.max(heightOf(pairs[i][1], size, area.w - side), heightOf(pairs[i][0], size, side)) : heightOf(text, size, area.w - 0.4));
    const used = tall.reduce((sum, value) => sum + value, 0), room = area.h - used;
    if (room < 0.14 * items.length && size > least) continue;
    if (room < 0) problem(`文字太多，放不下。最多約 ${Math.floor(area.h / (least * LINE / 72))} 行，請刪短或分成兩張`);
    const gap = Math.max(0.08, Math.min(led ? 0.6 : 0.42, room / items.length));
    let y = area.y;
    items.forEach((text, i) => {
      if (led) {
        boxes.push({ type: 'text', x: area.x, y, w: side, h: tall[i], text: pairs[i][0], size, bold: true, color: COLOR.teal }, { type: 'text', x: area.x + side, y, w: area.w - side, h: tall[i], text: pairs[i][1], size, color: COLOR.ink });
        if (i < items.length - 1) boxes.push({ type: 'rect', x: area.x, y: y + tall[i] + gap / 2, w: area.w, h: 0.012, fill: COLOR.line });
      } else boxes.push({ type: 'text', x: area.x, y, w: area.w, h: tall[i], text, size, color: COLOR.ink, bullet: true, lead: pairs[i]?.[0] });
      y += tall[i] + gap;
    });
    return;
  }
}

function heading(boxes, slide, problem, advise) {
  const text = str(slide.title) || (problem('沒有標題'), '');
  let size = 30;
  while (size > 24 && linesOf(text, size, WIDE) > 1) size -= 2;
  if (linesOf(text, size, WIDE) > 2) problem('標題超過兩行，請縮短');
  // A heading that only names the subject leaves the audience to find the point themselves.
  if (['chart', 'numbers', 'table'].includes(slide.layout) && /(分析|概覽|概況|總覽|一覽表?|對比|比較|數字|數據|統計|情況|表現|成績|報告|弱項|分佈|結果)(\s*[（(][^）)]*[）)])?$/.test(text)) advise(`標題「${text}」只說了主題。改成一句結論會更好`);
  boxes.push({ type: 'text', role: 'title', x: LEFT, y: 0.5, w: WIDE, h: 1.0, text, size, bold: true, color: COLOR.ink, valign: 'middle' });
}

function tableBox(slide, problem, compact) {
  let columns = list(slide.columns), rows = Array.isArray(slide.rows) ? slide.rows.filter(Array.isArray) : [];
  // Column names given as the first row are still column names.
  const words = row => row?.length > 1 && row.every(cell => str(cell) && !Number.isFinite(num(cell)));
  if (!columns.length && rows.length > 1 && words(rows[0]) && !words(rows[1])) [columns, rows] = [rows[0].map(str), rows.slice(1)];
  if (!columns.length && rows.length) problem(`表格欠了 columns（欄名）。這張投影片要加上 "columns": [共 ${rows[0].length} 個欄名]`);
  else if (!rows.length) problem('表格欠了 rows（資料行）');
  if (!columns.length || !rows.length) return [];
  if (columns.length > 9) problem('表格超過 9 欄，投影時看不清楚');
  for (const row of rows) if (row.length !== columns.length) { problem(`表格有一行是 ${row.length} 格，但有 ${columns.length} 欄`); break; }
  const cells = rows.map(row => columns.map((_, i) => str(row[i]))), numeric = columns.map((_, i) => cells.every(row => row[i] === '' || row[i] === '-' || Number.isFinite(num(row[i]))));
  const room = BOTTOM - TOP - (compact ? 0.75 : 0), most = Math.floor(room / 0.41) - 1, size = rows.length > 9 ? 15 : 17;
  const need = columns.map((name, i) => Math.max(widthOf(name, size) * 1.05, ...cells.map(row => widthOf(row[i], size))) + 0.45), total = need.reduce((a, b) => a + b, 0);
  const scale = total > WIDE ? WIDE / total : Math.min(columns.length > 2 ? 9 : 2, WIDE / total), widths = need.map(value => value * scale);
  if (total > WIDE * 1.15) problem('表格文字太長，請縮短格內文字或減少欄數');
  const pages = [];
  for (let at = 0; at < rows.length; at += most) {
    const part = cells.slice(at, at + most), high = Math.min(0.6, room / (part.length + 1));
    pages.push({ type: 'table', x: LEFT, w: widths.reduce((a, b) => a + b, 0), columns, rows: part, widths, rowHeight: high, h: high * (part.length + 1), size, numeric, marked: (Array.isArray(slide.highlight) ? slide.highlight : []).map(str).filter(Boolean) });
  }
  return pages;
}

function chartBox(slide, area, problem) {
  const labels = list(slide.labels), kind = ['bar', 'line', 'pie'].includes(slide.chart) ? slide.chart : 'bar';
  const series = (Array.isArray(slide.series) ? slide.series : []).map(item => ({ name: str(item?.name), values: (item?.values || []).map(num) }));
  if (!labels.length || !series.length) { problem('圖表要有 labels 和 series'); return null; }
  for (const item of series) {
    if (item.values.length !== labels.length) problem(`圖表「${item.name || '數列'}」有 ${item.values.length} 個數值，但有 ${labels.length} 個標籤`);
    if (item.values.some(value => value !== null && !Number.isFinite(value))) problem('圖表的數值必須是數字');
  }
  if (labels.length > 16) problem('圖表超過 16 項，請只選重點');
  if (kind === 'pie' && (series.length > 1 || labels.length > 6)) problem('圓形圖只可有一組數列，最多 6 項');
  const flat = kind === 'bar' && (labels.length > 8 || Math.max(...labels.map(label => widthOf(label, 14))) > area.w / labels.length * 0.92);
  return { type: 'chart', ...area, kind, flat, labels, series, unit: str(slide.unit), marked: (Array.isArray(slide.highlight) ? slide.highlight : []).map(str) };
}

/** One outline -> one or more pages (a long table runs on), and what is wrong with it. */
export function layoutSlide(slide, deck) {
  const problems = [], advice = [], problem = text => problems.push(text), advise = text => advice.push(text), kind = str(slide.layout), pages = [];
  const page = (boxes, dark = false) => pages.push({ boxes, dark, title: str(slide.title), notes: str(slide.notes) });
  if (kind === 'title' || kind === 'section') {
    const first = kind === 'title', boxes = [], text = str(slide.title) || (problem('沒有標題'), '');
    let size = first ? 46 : 38;
    while (size > 30 && linesOf(text, size, 10.6) > 2) size -= 2;
    const under = str(slide.subtitle);
    boxes.push({ type: 'text', role: 'title', x: LEFT, y: 1.5, w: WIDE, h: 2.2, text, size, bold: true, color: 'FFFFFF', valign: 'bottom' }, { type: 'rect', x: LEFT, y: 3.98, w: 1.1, h: 0.06, fill: COLOR.mark });
    if (under) boxes.push({ type: 'text', x: LEFT, y: 4.3, w: 10.6, h: heightOf(under, 22, 10.6), text: under, size: 22, color: COLOR.pale });
    page(boxes, true);
    return { pages, problems, advice };
  }
  const items = list(slide.points), remark = str(slide.takeaway);
  if (kind === 'table') {
    const parts = tableBox(slide, problem, Boolean(remark));
    // A table that cannot be drawn keeps its place, so that the others keep their numbers.
    if (!parts.length) { const boxes = []; heading(boxes, slide, problem, advise); page(boxes); }
    parts.forEach((table, i) => {
      const boxes = [];
      heading(boxes, i ? { ...slide, title: `${str(slide.title)}（續）` } : slide, problem, i ? () => {} : advise);
      if (remark) boxes.push({ type: 'text', x: LEFT, y: TOP - 0.2, w: WIDE, h: 0.6, text: remark, size: 18, color: COLOR.muted, valign: 'middle' });
      if (remark && linesOf(remark, 18, WIDE) > 1 && !i) advise('takeaway 縮短至一行會更好');
      boxes.push({ ...table, y: TOP + (remark ? 0.6 : 0) });
      page(boxes);
    });
    return { pages, problems, advice };
  }
  const boxes = [];
  heading(boxes, slide, problem, advise);
  if (kind === 'chart') {
    const words = items.length ? items : remark ? [remark] : [], wide = words.length ? 7.9 : WIDE;
    const chart = chartBox(slide, { x: LEFT, y: TOP - 0.05, w: wide, h: BOTTOM - TOP + 0.05 }, problem);
    if (chart) boxes.push(chart);
    if (words.length) points(boxes, words, { x: LEFT + wide + 0.45, y: TOP + 0.2, w: WIDE - wide - 0.45, h: BOTTOM - TOP - 0.3 }, problem, { most: 20, least: 16 });
  } else if (kind === 'numbers') {
    const numbers = (Array.isArray(slide.numbers) ? slide.numbers : []).map(item => ({ value: str(item?.value), label: str(item?.label), note: str(item?.note) })).filter(item => item.value);
    if (numbers.length < 2 || numbers.length > 4) problem('numbers 版面要有 2 至 4 個數字');
    const gap = 0.25, wide = (WIDE + gap) / Math.max(1, numbers.length), below = items.length || remark, pad = 0.3;
    let size = 60;
    while (size > 32 && numbers.some(item => widthOf(item.value, size) > wide - 0.9)) size -= 4;
    numbers.forEach((item, i) => {
      const y = below ? TOP : TOP + 0.75, x = LEFT + i * wide + pad;
      boxes.push({ type: 'rect', x: x - pad, y, w: wide - gap, h: below ? 2.75 : 2.9, fill: COLOR.soft });
      boxes.push({ type: 'text', x, y: y + 0.1, w: wide - 0.8, h: 1.15, text: item.value, size, bold: true, color: i ? COLOR.teal : COLOR.mark, valign: 'bottom' });
      boxes.push({ type: 'text', x, y: y + 1.35, w: wide - 0.8, h: heightOf(item.label, 18, wide - 0.8), text: item.label, size: 18, bold: true, color: COLOR.ink });
      if (item.note) boxes.push({ type: 'text', x, y: y + 1.4 + heightOf(item.label, 18, wide - 0.8), w: wide - 0.8, h: heightOf(item.note, 15, wide - 0.8), text: item.note, size: 15, color: COLOR.muted });
      if (linesOf(item.label, 18, wide - 0.8) > 2 || linesOf(item.note, 15, wide - 0.8) > 2) problem('數字下面的說明太長');
    });
    if (below) points(boxes, items.length ? items : [remark], { x: LEFT, y: 4.85, w: WIDE, h: BOTTOM - 4.85 }, problem, { most: 20 });
  } else if (kind === 'two') {
    const wide = (WIDE - 0.7) / 2;
    [slide.left, slide.right].forEach((side, i) => {
      const x = LEFT + i * (wide + 0.7), words = list(side?.points);
      if (!str(side?.heading) || !words.length) problem(`two 版面的 ${i ? 'right' : 'left'} 要有 heading 和 points`);
      boxes.push({ type: 'text', x, y: TOP, w: wide, h: 0.5, text: str(side?.heading), size: 22, bold: true, color: i ? COLOR.mark : COLOR.teal, valign: 'middle' });
      points(boxes, words, { x, y: TOP + 0.75, w: wide, h: BOTTOM - TOP - 0.75 }, problem, { most: 20 });
    });
    boxes.push({ type: 'rect', x: LEFT + wide + 0.34, y: TOP + 0.05, w: 0.012, h: BOTTOM - TOP - 0.1, fill: COLOR.line });
  } else {
    if (kind !== 'points') problem(`沒有「${kind}」這種版面`);
    if (!items.length) problem('points 版面要有 points');
    if (items.length > 7) problem('超過 7 點，請合併或分成兩張');
    points(boxes, items, { x: LEFT, y: TOP + 0.1, w: WIDE, h: BOTTOM - TOP - 0.1 }, problem, { most: items.length < 5 ? 26 : 22 });
  }
  page(boxes);
  return { pages, problems, advice };
}

export function layoutDeck(deck) {
  const pages = [], problems = [], advice = [];
  (Array.isArray(deck.slides) ? deck.slides : []).forEach((slide, i) => {
    const made = layoutSlide(slide || {}, deck);
    pages.push(...made.pages.map(page => ({ ...page, slide: i + 1 })));
    for (const [all, own] of [[problems, made.problems], [advice, made.advice]]) all.push(...own.map(text => `第 ${i + 1} 張：${text}`));
  });
  pages.forEach((page, i) => { if (!page.dark) page.boxes.push({ type: 'text', x: LEFT, y: 6.98, w: 10, h: 0.3, text: str(deck.title), size: 11, color: COLOR.muted, valign: 'middle' }, { type: 'text', x: W - LEFT - 1.5, y: 6.98, w: 1.5, h: 0.3, text: String(i + 1), size: 11, color: COLOR.muted, align: 'right', valign: 'middle' }); });
  return { pages, problems, advice };
}
