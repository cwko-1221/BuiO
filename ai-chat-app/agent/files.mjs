// Writes the finished files, and the same pages as HTML for the preview.
import { W, H, COLOR, SERIES, FONT } from './layout.mjs';

// Each library is read only when a file of its kind is first made.
const load = async name => { const found = await name; return found.default?.default || found.default || found; };

export const esc = text => String(text ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

// ---------------------------------------------------------------- PowerPoint
const isMarked = (marked, ...values) => values.some(value => marked.includes(String(value)));

function drawChart(slide, pptx, box) {
  const { kind, flat, labels, series, unit, marked } = box, type = kind === 'line' ? pptx.ChartType.line : kind === 'pie' ? pptx.ChartType.pie : pptx.ChartType.bar;
  const single = series.length === 1, colors = kind === 'pie' ? labels.map((_, i) => SERIES[i % SERIES.length]) : single && kind === 'bar' ? labels.map(label => isMarked(marked, label) ? COLOR.mark : COLOR.teal) : series.map((_, i) => SERIES[i % SERIES.length]);
  const text = { fontFace: FONT, color: COLOR.muted }, top = Math.max(...series.flatMap(item => item.values.map(value => value || 0)));
  slide.addChart(type, series.map((item, i) => ({ name: item.name || `數列 ${i + 1}`, labels, values: item.values.map(value => value ?? 0) })), {
    x: box.x, y: box.y, w: box.w, h: box.h, chartColors: colors, altText: `圖表：${series.map(item => item.name).join('、')}`,
    showLegend: kind === 'pie' || !single, legendPos: 'b', legendFontFace: FONT, legendFontSize: 14, legendColor: COLOR.ink,
    showValue: true, dataLabelFontFace: FONT, dataLabelFontSize: 13, dataLabelColor: kind === 'pie' ? 'FFFFFF' : COLOR.ink, dataLabelFormatCode: unit === '%' ? 'General"%"' : 'General', ...(kind === 'bar' ? { dataLabelPosition: 'outEnd' } : kind === 'line' ? { dataLabelPosition: 't' } : { showPercent: false }),
    catAxisLabelFontFace: FONT, catAxisLabelFontSize: 14, catAxisLabelColor: COLOR.ink, valAxisLabelFontFace: FONT, valAxisLabelFontSize: 12, valAxisLabelColor: text.color, valAxisMinVal: 0, ...(unit === '%' ? { valAxisMaxVal: 100 } : { valAxisMaxVal: Math.ceil(top * 1.12 / 10) * 10 || 10 }),
    valGridLine: flat ? { style: 'none' } : { color: COLOR.line, size: 0.75 }, catGridLine: { style: 'none' }, valAxisLineShow: false, ...(unit && unit !== '%' && !flat ? { showValAxisTitle: true, valAxisTitle: unit, valAxisTitleFontFace: FONT, valAxisTitleFontSize: 12, valAxisTitleColor: COLOR.muted } : {}),
    ...(kind === 'bar' ? { barDir: flat ? 'bar' : 'col', barGapWidthPct: 55, ...(flat ? { catAxisOrientation: 'maxMin', valAxisHidden: true } : {}) } : {}), ...(kind === 'line' ? { lineSize: 3, lineDataSymbolSize: 9 } : {}),
  });
}

export async function writeSlides({ deck, pages }) {
  const PptxGenJS = await load(import('pptxgenjs')), pptx = new PptxGenJS();
  pptx.defineLayout({ name: 'WIDE', width: W, height: H });
  pptx.layout = 'WIDE'; pptx.title = String(deck.title || ''); pptx.theme = { headFontFace: FONT, bodyFontFace: FONT }; pptx.lang = 'zh-HK';
  for (const [name, dark] of [['內容', false], ['標題', true]]) pptx.defineSlideMaster({ title: name, background: { color: dark ? COLOR.deep : COLOR.paper }, objects: [{ placeholder: { options: { name: 'title', type: 'title', x: 0.75, y: dark ? 1.5 : 0.5, w: W - 1.5, h: dark ? 2.2 : 1, valign: dark ? 'bottom' : 'middle', fontFace: FONT, fontSize: dark ? 46 : 30, bold: true, color: dark ? 'FFFFFF' : COLOR.ink, align: 'left', margin: 0 }, text: '' } }] });
  for (const page of pages) {
    const slide = pptx.addSlide({ masterName: page.dark ? '標題' : '內容' });
    for (const box of page.boxes) {
      const { x, y, w, h } = box;
      if (box.type === 'rect') slide.addShape(pptx.ShapeType.rect, { x, y, w, h, fill: { color: box.fill }, line: { color: box.fill, width: 0 } });
      else if (box.type === 'chart') drawChart(slide, pptx, box);
      else if (box.type === 'table') {
        const cell = (text, i, extra) => ({ text, options: { align: box.numeric[i] && i ? 'right' : 'left', valign: 'middle', fontFace: FONT, fontSize: box.size, color: COLOR.ink, margin: [0.03, 0.14, 0.03, 0.14], border: [{ type: 'none' }, { type: 'none' }, { type: 'solid', pt: 0.75, color: COLOR.line }, { type: 'none' }], ...extra } });
        slide.addTable([box.columns.map((text, i) => cell(text, i, { bold: true, color: 'FFFFFF', fill: { color: COLOR.teal } })), ...box.rows.map(row => { const hit = isMarked(box.marked, row[0]); return row.map((text, i) => cell(text, i, hit ? { bold: true, color: COLOR.mark } : {})); })], { x, y, w: box.w, colW: box.widths, rowH: box.rowHeight });
      } else {
        const options = { x, y, w, h, fontFace: FONT, fontSize: box.size, bold: Boolean(box.bold), color: box.color, align: box.align || 'left', valign: box.valign || 'top', margin: 0, wrap: true, fit: 'none', lang: 'zh-HK', ...(box.role === 'title' ? { placeholder: 'title' } : {}), ...(box.bullet ? { bullet: { indent: 18 } } : {}) };
        if (box.lead) { const at = box.lead.length + 1; slide.addText([{ text: box.text.slice(0, at), options: { bold: true, color: COLOR.teal, bullet: { indent: 18 } } }, { text: box.text.slice(at) }], options); } else slide.addText(box.text, options);
      }
    }
    if (page.notes) slide.addNotes(page.notes);
  }
  return Buffer.from(await pptx.write({ outputType: 'nodebuffer' }));
}

const at = value => `${(value / W * 100).toFixed(3)}cqw`, pt = size => at(size / 72);
/** The least height above `value` whose four steps are round numbers. */
const round4 = value => { const unit = 10 ** Math.floor(Math.log10(value / 4)); return [1, 2, 2.5, 5, 10].map(step => step * unit * 4).find(top => top >= value * 0.999); };
function chartSvg(box) {
  const { kind, flat, labels, series, marked, unit } = box, w = box.w * 100, h = box.h * 100, out = [], legend = kind === 'pie' || series.length > 1, bottom = legend ? 40 : 0;
  const text = (x, y, value, size, anchor = 'middle', color = COLOR.ink) => out.push(`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${size}" text-anchor="${anchor}" fill="#${color}">${esc(value)}</text>`);
  const top = unit === '%' ? 100 : round4((Math.max(...series.flatMap(item => item.values.map(value => value || 0))) || 1) * 1.12), small = 100 / 72 * 13, tag = value => value === null || value === undefined ? '' : `${value}${unit === '%' ? '%' : ''}`;
  if (kind === 'pie') {
    const values = series[0].values.map(value => value || 0), all = values.reduce((a, b) => a + b, 0) || 1, r = Math.min(w, h - bottom) * 0.42, cx = w / 2, cy = (h - bottom) / 2;
    let turn = -Math.PI / 2;
    values.forEach((value, i) => { const next = turn + value / all * Math.PI * 2, mid = (turn + next) / 2; out.push(value === all ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#${SERIES[i % 6]}"/>` : `<path d="M${cx} ${cy}L${cx + r * Math.cos(turn)} ${cy + r * Math.sin(turn)}A${r} ${r} 0 ${next - turn > Math.PI ? 1 : 0} 1 ${cx + r * Math.cos(next)} ${cy + r * Math.sin(next)}Z" fill="#${SERIES[i % 6]}"/>`); if (value) text(cx + r * 0.65 * Math.cos(mid), cy + r * 0.65 * Math.sin(mid), tag(value), small, 'middle', 'FFFFFF'); turn = next; });
  } else if (flat) {
    const side = Math.min(w * 0.42, Math.max(...labels.map(label => [...label].length)) * small * 1.05 + 16), row = (h - bottom) / labels.length, bar = row * 0.62 / series.length;
    labels.forEach((label, i) => { text(side - 10, row * (i + 0.5) + 6, label, small, 'end'); series.forEach((item, j) => { const value = item.values[i] || 0, long = value / top * (w - side - 60), y = row * (i + 0.19) + bar * j; out.push(`<rect x="${side}" y="${y}" width="${long}" height="${bar}" fill="#${series.length === 1 ? isMarked(marked, label) ? COLOR.mark : COLOR.teal : SERIES[j % 6]}"/>`); text(side + long + 8, y + bar / 2 + 6, tag(item.values[i]), small, 'start'); }); });
  } else {
    const left = 60, base = h - bottom - 34, step = (w - left) / labels.length;
    for (let i = 0; i <= 4; i++) { const y = base - (base - 26) * i / 4; out.push(`<line x1="${left}" x2="${w}" y1="${y}" y2="${y}" stroke="#${COLOR.line}"/>`); text(left - 8, y + 5, Math.round(top * i / 4 * 10) / 10, 16, 'end', COLOR.muted); }
    const y = value => base - (base - 26) * value / top;
    labels.forEach((label, i) => text(left + step * (i + 0.5), base + 26, label, small));
    series.forEach((item, j) => {
      const color = SERIES[j % 6], bar = step * 0.62 / series.length;
      if (kind === 'line') { out.push(`<polyline fill="none" stroke="#${color}" stroke-width="4" points="${item.values.map((value, i) => value === null ? '' : `${left + step * (i + 0.5)},${y(value)}`).join(' ')}"/>`); item.values.forEach((value, i) => { if (value === null) return; out.push(`<circle cx="${left + step * (i + 0.5)}" cy="${y(value)}" r="6" fill="#${color}"/>`); text(left + step * (i + 0.5), y(value) - 14, tag(value), small); }); }
      else item.values.forEach((value, i) => { const x = left + step * (i + 0.19) + bar * j, tall = base - y(value || 0); out.push(`<rect x="${x}" y="${base - tall}" width="${bar * 0.96}" height="${tall}" fill="#${series.length === 1 ? isMarked(marked, labels[i]) ? COLOR.mark : COLOR.teal : color}"/>`); text(x + bar / 2, base - tall - 8, tag(value), small); });
    });
  }
  if (legend) { const names = kind === 'pie' ? labels : series.map(item => item.name), wide = w / names.length; names.forEach((name, i) => { out.push(`<rect x="${wide * i + wide / 2 - 50}" y="${h - 24}" width="14" height="14" fill="#${SERIES[i % 6]}"/>`); text(wide * i + wide / 2 - 30, h - 11, name, small, 'start'); }); }
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="圖表">${out.join('')}</svg>`;
}
export function slidesHtml(pages) {
  return pages.map((page, i) => `<div class="slide" style="background:#${page.dark ? COLOR.deep : COLOR.paper}" role="img" aria-label="第 ${i + 1} 張：${esc(page.title)}">${page.boxes.map(box => {
    const place = `left:${at(box.x)};top:${at(box.y)};width:${at(box.w)};height:${at(box.h)};`;
    if (box.type === 'rect') return `<i style="${place}background:#${box.fill}"></i>`;
    if (box.type === 'chart') return `<div style="${place}">${chartSvg(box)}</div>`;
    if (box.type === 'table') return `<table style="left:${at(box.x)};top:${at(box.y)};width:${at(box.w)};font-size:${pt(box.size)}"><colgroup>${box.widths.map(wide => `<col style="width:${at(wide)}">`).join('')}</colgroup>${[box.columns, ...box.rows].map((row, r) => `<tr style="height:${at(box.rowHeight)}"${!r ? ' class="top"' : isMarked(box.marked, row[0]) ? ' class="hit"' : ''}>${row.map((text, c) => `<td${box.numeric[c] && c ? ' class="n"' : ''}>${esc(text)}</td>`).join('')}</tr>`).join('')}</table>`;
    const body = box.lead ? `<b style="color:#${COLOR.teal}">${esc(box.text.slice(0, box.lead.length + 1))}</b>${esc(box.text.slice(box.lead.length + 1))}` : esc(box.text);
    return `<p class="${box.bullet ? 'dot ' : ''}${box.valign || ''}" style="${place}font-size:${pt(box.size)};color:#${box.color};${box.bold ? 'font-weight:700;' : ''}text-align:${box.align || 'left'}"><span>${body}</span></p>`;
  }).join('')}</div>`).join('');
}

// ---------------------------------------------------------------- Word
/** Markdown as models write it -> plain blocks. A line of underscores is a line to write on; --- starts a new page. */
export function readMarkdown(source) {
  const blocks = [], rows = String(source || '').replace(/\r/g, '').split('\n'), cells = row => row.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim());
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i], text = row.trim();
    let found;
    if (!text) continue;
    if (/^_{6,}$/.test(text)) blocks.push({ kind: 'write' });
    else if (/^(-{3,}|\*{3,})$/.test(text)) blocks.push({ kind: 'page' });
    else if ((found = /^(#{1,4})\s+(.*)$/.exec(text))) blocks.push({ kind: 'heading', level: Math.min(3, found[1].length), text: found[2] });
    else if (text.startsWith('|') && /^\|?[\s:|-]+\|?$/.test(rows[i + 1]?.trim() || '-x')) { const table = { kind: 'table', columns: cells(text), rows: [] }; for (i += 2; rows[i]?.trim().startsWith('|'); i++) table.rows.push(cells(rows[i])); i--; blocks.push(table); }
    else if ((found = /^(\s*)[-*•]\s+(.*)$/.exec(row))) blocks.push({ kind: 'bullet', level: found[1].length > 1 ? 1 : 0, text: found[2] });
    else if ((found = /^(\s*)((?:\d+|[a-zA-Z])[.)、]|[（(][\da-z一二三四五六七八九十]+[)）])\s*(.*)$/.exec(row))) blocks.push({ kind: 'item', mark: found[2], level: found[1].length > 1 ? 1 : 0, text: found[3] });
    else blocks.push({ kind: 'text', text });
  }
  return blocks;
}
const bold = text => String(text).split(/\*\*(.+?)\*\*/g).map((part, i) => ({ text: part.replace(/(?<!\*)\*([^*\s][^*]*)\*(?!\*)/g, '$1').replace(/`([^`]+)`/g, '$1'), bold: i % 2 === 1 })).filter(part => part.text);
// 1⁄5 is drawn upright, as pupils write it.
const FRACTION = /([\p{L}\p{N}_＿□?？]+|\([^()]+\))⁄([\p{L}\p{N}_＿□?？]+|\([^()]+\))/u;
/** Word shrinks a fraction within a line; young pupils need it as large as the words. */
const large = (docx, text) => { const run = new docx.MathRun(text); run.root.unshift(new docx.RunProperties({ size: 34 })); return run; };
export async function writeDocument({ title, blocks }) {
  const docx = await import('docx'), { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, BorderStyle, HeadingLevel, AlignmentType, Footer, PageNumber, TableLayoutType, VerticalAlign } = docx;
  const font = { ascii: FONT, hAnsi: FONT, eastAsia: FONT, cs: FONT }, runs = (text, extra = {}) => bold(text).flatMap(part => part.text.split(FRACTION).map((piece, i) => (i % 3 === 0 ? piece && new TextRun({ ...extra, text: piece, bold: extra.bold || part.bold }) : i % 3 === 1 ? new docx.Math({ children: [new docx.MathFraction({ numerator: [large(docx, piece)], denominator: [large(docx, part.text.split(FRACTION)[i + 1])] })] }) : null)).filter(Boolean));
  const thin = { style: BorderStyle.SINGLE, size: 6, color: 'AAB8B7' }, FULL = 9638;
  const children = [new Paragraph({ heading: HeadingLevel.TITLE, children: runs(title) })];
  let breaking = false;
  for (const block of blocks) {
    if (block.kind === 'page') { breaking = true; continue; }
    const extra = breaking ? { pageBreakBefore: true } : {};
    if (block.kind === 'table') {
      if (breaking) children.push(new Paragraph({ ...extra, children: [] }));
      const count = block.columns.length, weight = block.columns.map((name, i) => Math.min(30, Math.max(4, ...[name, ...block.rows.map(row => row[i] || '')].map(text => [...text].length)))), all = weight.reduce((a, b) => a + b, 0), widths = weight.map(value => Math.round(value / all * FULL));
      const line = (cells, head) => new TableRow({ tableHeader: head, cantSplit: true, children: Array.from({ length: count }, (_, i) => new TableCell({ width: { size: widths[i], type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER, margins: { top: 70, bottom: 70, left: 110, right: 110 }, ...(head ? { shading: { fill: 'DFEEEC' } } : {}), children: [new Paragraph({ spacing: { after: 0 }, children: runs(cells[i] || '', { bold: head }) })] })) });
      children.push(new Table({ width: { size: FULL, type: WidthType.DXA }, columnWidths: widths, layout: TableLayoutType.FIXED, borders: { top: thin, bottom: thin, left: thin, right: thin, insideHorizontal: thin, insideVertical: thin }, rows: [line(block.columns, true), ...block.rows.map(row => line(row, false))] }), new Paragraph({ spacing: { after: 80 }, children: [] }));
    } else if (block.kind === 'heading') children.push(new Paragraph({ ...extra, heading: [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3][block.level - 1], children: runs(block.text) }));
    else if (block.kind === 'bullet') children.push(new Paragraph({ ...extra, bullet: { level: block.level }, spacing: { after: 60 }, children: runs(block.text) }));
    else if (block.kind === 'item') children.push(new Paragraph({ ...extra, indent: { left: 480 + block.level * 420, hanging: 480 }, tabStops: [{ type: 'left', position: 480 + block.level * 420 }], spacing: { before: 60, after: 80 }, children: [new TextRun({ text: `${block.mark}\t` }), ...runs(block.text)] }));
    else if (block.kind === 'write') children.push(new Paragraph({ ...extra, spacing: { before: 300, after: 60 }, border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '7A8784', space: 1 } }, children: [] }));
    else children.push(new Paragraph({ ...extra, children: runs(block.text) }));
    breaking = false;
  }
  const heading = (size, color, before) => ({ run: { size, bold: true, color, font }, paragraph: { spacing: { before, after: 100 }, keepNext: true } });
  const doc = new Document({ title, creator: 'AI 助手', styles: { default: { document: { run: { font, size: 24, color: '22303C' }, paragraph: { spacing: { after: 120, line: 320 } } }, title: { run: { size: 36, bold: true, color: COLOR.deep, font }, paragraph: { spacing: { after: 200 } } }, heading1: heading(30, COLOR.teal, 280), heading2: heading(26, COLOR.teal, 220), heading3: heading(24, COLOR.ink, 160) } },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } }, footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], size: 18, color: COLOR.muted })] })] }) }, children }] });
  return Packer.toBuffer(doc);
}
export function documentHtml({ title, blocks }) {
  const words = text => text.split(FRACTION).map((piece, i, all) => (i % 3 === 0 ? esc(piece) : i % 3 === 1 ? `<span class="frac"><span>${esc(piece)}</span><span>${esc(all[i + 1])}</span></span>` : '')).join('');
  const line = text => bold(text).map(part => part.bold ? `<b>${words(part.text)}</b>` : words(part.text)).join('');
  return `<div class="paper"><h1>${esc(title)}</h1>${blocks.map(block => ({ heading: () => `<h${block.level + 1}>${line(block.text)}</h${block.level + 1}>`, text: () => `<p>${line(block.text)}</p>`, bullet: () => `<p class="li l${block.level}"><span>•</span><span>${line(block.text)}</span></p>`, item: () => `<p class="li l${block.level}"><span>${esc(block.mark)}</span><span>${line(block.text)}</span></p>`, write: () => '<p class="write"></p>', page: () => '<hr>', table: () => tableHtml(block.columns, block.rows, line) })[block.kind]()).join('')}</div>`;
}
const tableHtml = (columns, rows, line = esc) => `<table><tr>${columns.map(cell => `<th>${line(cell)}</th>`).join('')}</tr>${rows.map(row => `<tr>${columns.map((_, i) => `<td>${line(row[i] ?? '')}</td>`).join('')}</tr>`).join('')}</table>`;

// ---------------------------------------------------------------- Excel
export async function writeSpreadsheet({ sheets }) {
  const ExcelJS = await load(import('exceljs')), book = new ExcelJS.Workbook();
  for (const [i, { name, columns, rows }] of sheets.entries()) {
    const sheet = book.addWorksheet((name || `工作表${i + 1}`).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] });
    sheet.addRow(columns);
    for (const row of rows) sheet.addRow(row.map(cell => typeof cell === 'string' && /^=/.test(cell) ? { formula: cell.slice(1) } : cell));
    sheet.getRow(1).eachCell(cell => { cell.font = { name: FONT, bold: true, color: { argb: 'FFFFFFFF' } }; cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${COLOR.teal}` } }; });
    columns.forEach((title, c) => { sheet.getColumn(c + 1).width = Math.min(48, Math.max(...[title, ...rows.map(row => row[c])].map(value => [...String(value ?? '')].reduce((sum, char) => sum + (char > '\u2e80' ? 2 : 1), 0))) + 3); });
    sheet.eachRow((row, r) => { if (r > 1) row.eachCell(cell => { cell.font = { name: FONT }; }); });
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  }
  return Buffer.from(await book.xlsx.writeBuffer());
}
export const spreadsheetHtml = ({ sheets }) => `<div class="paper wide">${sheets.map(sheet => `<h2>${esc(sheet.name)}</h2>${tableHtml(sheet.columns, sheet.rows)}`).join('')}</div>`;
