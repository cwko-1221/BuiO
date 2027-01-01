// Rich Word document engine: structured blocks + enhanced Markdown -> auto-repair, validation,
// .docx output (docx@9) and synced HTML preview. Supports blank/lined/grid work boxes, multi-column
// grids, merged/styled tables, callout boxes, MCQ choices, headers/footers, landscape pages, and
// platform-drawn math figures.
import { COLOR, FONT } from './layout.mjs';
import { figure as buildFigure } from './figure.mjs';
import check from './check.js';

const { plainMath, same } = check;

const PORTRAIT_W = 11906, PORTRAIT_H = 16838, MARGIN = 1134;
const FULL_PORTRAIT = PORTRAIT_W - MARGIN * 2;   // 9638 DXA
const FULL_LANDSCAPE = PORTRAIT_H - MARGIN * 2;  // 14570 DXA
const PAGE_BODY_H = PORTRAIT_H - MARGIN * 2;     // ~14570 DXA usable vertical height

const esc = text => String(text ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const clamp = (value, low, high, fallback) => { const n = Math.round(Number(value)); return Number.isFinite(n) ? Math.max(low, Math.min(high, n)) : fallback; };
const str = value => (value === undefined || value === null ? '' : String(value));
const trim = value => str(value).trim();
const HEX = /^[0-9a-fA-F]{6}$/;

// Print-friendly colours for platform-drawn SVG figures (works in preview and B&W school copiers).
const FIG_VARS = { 'var(--ink)': `#${COLOR.ink}`, 'var(--c1)': `#${COLOR.teal}`, 'var(--c2)': `#${COLOR.mark}`, 'var(--c3)': '#7A9E3B', 'var(--c4)': '#4A6FA5', 'var(--c5)': '#B08A1E', 'var(--card,#fff)': '#FFFFFF', 'var(--card)': '#FFFFFF' };
// Geometric vector fallback for common emoji when rasterising SVG to PNG on servers without emoji fonts.
const VECTOR_GLYPH = {
  '⭐': (x, y, s) => { const r = s * 0.46, r2 = r * 0.44, pts = Array.from({ length: 10 }, (_, i) => { const a = (i * 36 - 90) * Math.PI / 180, d = i % 2 ? r2 : r; return `${(x + d * Math.cos(a)).toFixed(1)},${(y + d * Math.sin(a)).toFixed(1)}`; }).join(' '); return `<polygon points="${pts}" fill="#E6A817" stroke="#22303C" stroke-width="4" stroke-linejoin="round"/>`; },
  '🌟': (x, y, s) => VECTOR_GLYPH['⭐'](x, y, s),
  '🔴': (x, y, s) => `<circle cx="${x}" cy="${y}" r="${(s * 0.4).toFixed(1)}" fill="#D9622B" stroke="#22303C" stroke-width="4"/>`,
  '🔵': (x, y, s) => `<circle cx="${x}" cy="${y}" r="${(s * 0.4).toFixed(1)}" fill="#4A6FA5" stroke="#22303C" stroke-width="4"/>`,
  '🟢': (x, y, s) => `<circle cx="${x}" cy="${y}" r="${(s * 0.4).toFixed(1)}" fill="#7A9E3B" stroke="#22303C" stroke-width="4"/>`,
  '🟡': (x, y, s) => `<circle cx="${x}" cy="${y}" r="${(s * 0.4).toFixed(1)}" fill="#E6B800" stroke="#22303C" stroke-width="4"/>`,
  '🍎': (x, y, s) => `<circle cx="${x}" cy="${(y + s * 0.04).toFixed(1)}" r="${(s * 0.36).toFixed(1)}" fill="#D94E3B" stroke="#22303C" stroke-width="4"/><path d="M${x} ${(y - s * 0.32).toFixed(1)} Q${(x + s * 0.14).toFixed(1)} ${(y - s * 0.5).toFixed(1)} ${(x + s * 0.22).toFixed(1)} ${(y - s * 0.36).toFixed(1)}" fill="none" stroke="#4D7C2C" stroke-width="5" stroke-linecap="round"/>`,
  '❤️': (x, y, s) => `<path d="M${x} ${(y + s * 0.34).toFixed(1)} C${(x - s * 0.48).toFixed(1)} ${(y + s * 0.04).toFixed(1)} ${(x - s * 0.42).toFixed(1)} ${(y - s * 0.42).toFixed(1)} ${x} ${(y - s * 0.14).toFixed(1)} C${(x + s * 0.42).toFixed(1)} ${(y - s * 0.42).toFixed(1)} ${(x + s * 0.48).toFixed(1)} ${(y + s * 0.04).toFixed(1)} ${x} ${(y + s * 0.34).toFixed(1)}Z" fill="#D94E3B" stroke="#22303C" stroke-width="4"/>`,
  '▲': (x, y, s) => `<polygon points="${x},${(y - s * 0.4).toFixed(1)} ${(x - s * 0.42).toFixed(1)},${(y + s * 0.36).toFixed(1)} ${(x + s * 0.42).toFixed(1)},${(y + s * 0.36).toFixed(1)}" fill="#0B6E72" stroke="#22303C" stroke-width="4"/>`,
  '■': (x, y, s) => `<rect x="${(x - s * 0.36).toFixed(1)}" y="${(y - s * 0.36).toFixed(1)}" width="${(s * 0.72).toFixed(1)}" height="${(s * 0.72).toFixed(1)}" rx="6" fill="#0B6E72" stroke="#22303C" stroke-width="4"/>`,
};
const NON_BMP = /[\u{10000}-\u{10FFFF}]/u;

/** Standalone SVG with concrete print colours. `raster`: replace emoji text with crisp vector shapes for headless PNG conversion. */
export function figureSvg(made, { raster = false } = {}) {
  let inner = made.svg;
  for (const [token, hex] of Object.entries(FIG_VARS)) inner = inner.replaceAll(token, hex);
  if (raster) {
    inner = inner.replace(/<text x="([^"]+)" y="([^"]+)" font-size="([^"]+)"[^>]*>([^<]+)<\/text>/g, (whole, x, y, size, glyph) => {
      const key = glyph.trim();
      if (VECTOR_GLYPH[key]) return VECTOR_GLYPH[key](Number(x), Number(y), Number(size));
      if (NON_BMP.test(key) || /[\u2600-\u27BF]/.test(key)) return `<circle cx="${x}" cy="${y}" r="${(Number(size) * 0.4).toFixed(1)}" fill="#${COLOR.teal}" stroke="#${COLOR.ink}" stroke-width="4"/>`;
      return whole;
    });
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${made.w} ${made.h}" width="${made.w}" height="${made.h}" role="img" aria-label="${esc(made.about)}">${inner}</svg>`;
}

// ---------------------------------------------------------------- inline text cleanup
/** Simple HTML inline quirks models sometimes emit -> clean text / Markdown. Leaves complex tags so validator flags them. */
function cleanHtml(value) {
  let text = str(value).replace(/\r\n?/g, '\n');
  text = text.replace(/<br\s*\/?>/gi, '\n')
    .replace(/&nbsp;/gi, ' ')
    .replace(/<(?:b|strong)\b[^>]*>([\s\S]*?)<\/(?:b|strong)>/gi, '**$1**')
    .replace(/<(?:i|em)\b[^>]*>([\s\S]*?)<\/(?:i|em)>/gi, '*$1*')
    .replace(/<u\b[^>]*>([\s\S]*?)<\/u>/gi, '$1')
    .replace(/<\/?(?:p|div|span)\b[^>]*>/gi, '\n');
  return text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
}
const cleanLine = value => cleanHtml(value).trim();
const tidyMath = value => {
  let text = plainMath(cleanHtml(value));
  if (/⁄/.test(text)) text = text.replace(/(?<![\d/.⁄])(\d{1,3})\/(\d{1,3})(?![\d/.⁄])/g, '$1⁄$2');
  return text;
};

// ---------------------------------------------------------------- enhanced Markdown -> blocks
const BOX_TAG = /^\[(?:(?:空白|計算|作答|直式|直式計算|繪圖|畫圖|草稿|列式|寫字)?框|(?:blank|work|working)\s*box)(?:[\s:：]+([^\]\d]*?))?(?:[\s:：]*(\d+)\s*(?:行|lines?))?\]$/i;
const GRID_TAG = /^\[(?:(?:直式|計算|方|田字|寫字|作文)?格|grid)(?:[\s:：]*(\d+)\s*[x×*]\s*(\d+))?\]$/i;
const WRITE_TAG = /^\[(?:書寫線|橫線|作答線|lines?)(?:[\s:：]*(\d+)\s*(?:行|條|lines?)?)?\]$/i;
const CUT_TAG = /^(?:✂\s*[-─–—]{3,}|[-─–—]{3,}\s*✂\s*[-─–—]*)$/;

/** Markdown as models write it -> unified blocks. Backward compatible + supports [框], [方格], [橫線], ✂ ---, and <br> in tables. */
export function readMarkdown(source) {
  const blocks = [];
  const raw = str(source).replace(/\r\n?/g, '\n').replace(/^\s*\\(?:newpage|pagebreak|clearpage)\s*$/gm, '\n---\n');
  const rows = raw.split('\n');
  const splitCells = row => row.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim());
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i], text = row.trim();
    let found;
    if (!text) continue;
    if (/^_{6,}$/.test(text)) blocks.push({ type: 'write', lines: 1 });
    else if (CUT_TAG.test(text)) blocks.push({ type: 'divider', style: 'dashed', label: '✂ 沿虛線剪下' });
    else if (/^(-{3,}|\*{3,})$/.test(text)) blocks.push({ type: 'page' });
    else if ((found = BOX_TAG.exec(text))) blocks.push({ type: 'box', ...(trim(found[1]) ? { label: trim(found[1]) } : {}), lines: clamp(found[2], 1, 20, 5) });
    else if ((found = GRID_TAG.exec(text))) blocks.push({ type: 'box', style: 'grid', rows: clamp(found[1], 2, 12, 5), cols: clamp(found[2], 2, 14, /田字|寫字|作文/.test(text) ? 10 : 6) });
    else if ((found = WRITE_TAG.exec(text))) blocks.push({ type: 'write', lines: clamp(found[1], 1, 15, 2) });
    else if ((found = /^(#{1,4})\s+(.*)$/.exec(text))) blocks.push({ type: 'heading', level: Math.min(3, found[1].length), text: found[2] });
    else if (text.startsWith('|') && /^\|?[\s:|-]+\|?$/.test(rows[i + 1]?.trim() || '-x')) {
      const columns = splitCells(text), dataRows = [];
      for (i += 2; rows[i]?.trim().startsWith('|'); i++) dataRows.push(splitCells(rows[i]));
      i--;
      blocks.push({ type: 'table', columns, rows: dataRows, header: columns.some(cell => trim(cell) !== '') });
    } else if ((found = /^>\s*(.*)$/.exec(text))) {
      const lines = [found[1]];
      while (rows[i + 1] && /^>\s*/.test(rows[i + 1].trim())) { i++; lines.push(rows[i].trim().replace(/^>\s*/, '')); }
      blocks.push({ type: 'callout', text: lines.join('\n'), tone: 'info' });
    } else if ((found = /^(\s*)[-*•]\s+(.*)$/.exec(row))) blocks.push({ type: 'bullet', level: found[1].length > 1 ? 1 : 0, text: found[2] });
    else if ((found = /^(\s*)((?:\d+|[a-zA-Z])[.)、]|[（(][\da-z一二三四五六七八九十]+[)）])\s*(.*)$/.exec(row))) blocks.push({ type: 'item', mark: found[2], level: found[1].length > 1 ? 1 : 0, text: found[3] });
    else blocks.push({ type: 'text', text });
  }
  return blocks;
}

// ---------------------------------------------------------------- normalize structured blocks
const TYPE_ALIAS = {
  heading: 'heading', h1: 'heading', h2: 'heading', h3: 'heading', title: 'heading',
  text: 'text', paragraph: 'text', p: 'text',
  info: 'info', meta: 'info', headerbar: 'info',
  callout: 'callout', note: 'callout', tip: 'callout', notice: 'callout',
  box: 'box', blank: 'box', workbox: 'box',
  write: 'write', lines: 'write', writing: 'write',
  item: 'item', bullet: 'bullet', list: 'list',
  choices: 'choices', options: 'choices', mcq: 'choices',
  grid: 'grid', columns: 'grid',
  table: 'table',
  divider: 'divider', hr: 'divider', rule: 'divider',
  figure: 'figure',
  page: 'page', pagebreak: 'page', break: 'page',
};
const ALIGN = new Set(['left', 'center', 'right']);
const VALIGN = new Set(['top', 'center', 'bottom']);
const alignOf = value => (ALIGN.has(String(value || '').toLowerCase()) ? String(value).toLowerCase() : undefined);

function normalizeCell(cell) {
  if (cell && typeof cell === 'object' && !Array.isArray(cell)) {
    const out = { text: str(cell.text ?? cell.value ?? '') };
    const colSpan = clamp(cell.colSpan ?? cell.colspan, 1, 12, 1), rowSpan = clamp(cell.rowSpan ?? cell.rowspan, 1, 30, 1);
    if (colSpan > 1) out.colSpan = colSpan;
    if (rowSpan > 1) out.rowSpan = rowSpan;
    const align = alignOf(cell.align); if (align) out.align = align;
    if (cell.bold) out.bold = true;
    const fill = trim(cell.fill).replace(/^#/, ''); if (HEX.test(fill)) out.fill = fill.toUpperCase();
    const valign = String(cell.valign || '').toLowerCase(); if (VALIGN.has(valign)) out.valign = valign;
    return out;
  }
  return { text: str(cell ?? '') };
}

function normalizeBox(raw) {
  const style = ['blank', 'lined', 'grid', 'writing'].includes(raw.style) ? raw.style : (raw.rows || raw.cols || raw.cells ? 'grid' : 'blank');
  const border = ['solid', 'dashed', 'double'].includes(raw.border) ? raw.border : 'solid';
  const lines = clamp(raw.lines, 1, 20, style === 'lined' ? 3 : 5);
  const out = { type: 'box', style, border, lines };
  if (trim(raw.prompt)) out.prompt = str(raw.prompt);
  if (trim(raw.label)) out.label = str(raw.label);
  if (str(raw.text).length) out.text = str(raw.text);
  if (style === 'grid' || style === 'writing') {
    out.rows = clamp(raw.rows, 2, 12, Math.min(12, Math.max(2, lines)));
    out.cols = clamp(raw.cols, 2, 14, style === 'writing' ? 10 : 6);
    if (Array.isArray(raw.cells)) out.cells = raw.cells.slice(0, out.rows).map(r => (Array.isArray(r) ? r.slice(0, out.cols).map(c => str(c ?? '')) : []));
  }
  return out;
}

function normalizeBlock(raw) {
  if (raw === null || raw === undefined) return [];
  if (typeof raw === 'string') return readMarkdown(raw);
  if (typeof raw !== 'object') return [];
  const rawType = String(raw.type || raw.kind || '').toLowerCase().replace(/[\s_-]/g, '');
  const type = TYPE_ALIAS[rawType] || (raw.rows && Array.isArray(raw.rows) ? 'table' : raw.items && raw.columns ? 'grid' : raw.figure ? 'figure' : raw.text !== undefined ? 'text' : '');
  if (!type) return [];
  if (type === 'page') return [{ type: 'page' }];
  if (type === 'divider') return [{ type: 'divider', style: raw.style === 'dashed' ? 'dashed' : 'solid', ...(trim(raw.label) ? { label: str(raw.label) } : {}) }];
  if (type === 'heading') {
    const level = rawType === 'h1' ? 1 : rawType === 'h2' ? 2 : rawType === 'h3' ? 3 : clamp(raw.level, 1, 3, 2);
    return trim(raw.text) ? [{ type: 'heading', level, text: str(raw.text), ...(alignOf(raw.align) ? { align: alignOf(raw.align) } : {}) }] : [];
  }
  if (type === 'text') {
    const text = str(raw.text ?? '');
    if (!trim(text)) return [];
    const size = ['small', 'normal', 'large'].includes(raw.size) ? raw.size : undefined;
    return [{ type: 'text', text, ...(alignOf(raw.align) ? { align: alignOf(raw.align) } : {}), ...(raw.bold ? { bold: true } : {}), ...(raw.italic ? { italic: true } : {}), ...(raw.muted ? { muted: true } : {}), ...(size && size !== 'normal' ? { size } : {}) }];
  }
  if (type === 'info') {
    const items = (Array.isArray(raw.items) ? raw.items : [raw.text]).map(item => trim(item)).filter(Boolean);
    return items.length ? [{ type: 'info', items }] : [];
  }
  if (type === 'callout') {
    const items = Array.isArray(raw.items) ? raw.items.map(item => str(item)).filter(trim) : [];
    const text = str(raw.text ?? '');
    if (!trim(text) && !items.length && !trim(raw.title)) return [];
    const tone = ['info', 'tip', 'warn', 'plain'].includes(raw.tone) ? raw.tone : 'info';
    return [{ type: 'callout', tone, ...(trim(raw.title) ? { title: str(raw.title) } : {}), ...(trim(text) ? { text } : {}), ...(items.length ? { items } : {}) }];
  }
  if (type === 'box') return [normalizeBox(raw)];
  if (type === 'write') return [{ type: 'write', lines: clamp(raw.lines, 1, 15, 1), ...(trim(raw.label) ? { label: str(raw.label) } : {}) }];
  if (type === 'bullet') return trim(raw.text) ? [{ type: 'bullet', level: raw.level ? 1 : 0, text: str(raw.text) }] : [];
  if (type === 'item') return trim(raw.text) || trim(raw.mark) ? [{ type: 'item', mark: trim(raw.mark) || '1.', level: raw.level ? 1 : 0, text: str(raw.text) }] : [];
  if (type === 'list') {
    const items = Array.isArray(raw.items) ? raw.items : [], ordered = Boolean(raw.ordered), start = clamp(raw.start, 1, 999, 1);
    const out = [];
    items.forEach((entry, idx) => {
      if (typeof entry === 'string') { if (trim(entry)) out.push(ordered ? { type: 'item', mark: `${start + idx}.`, level: 0, text: entry } : { type: 'bullet', level: 0, text: entry }); }
      else if (entry && typeof entry === 'object') {
        if (trim(entry.text)) out.push(ordered ? { type: 'item', mark: trim(entry.mark) || `${start + idx}.`, level: 0, text: str(entry.text) } : { type: 'bullet', level: 0, text: str(entry.text) });
        for (const sub of Array.isArray(entry.sub) ? entry.sub : []) if (trim(sub)) out.push({ type: 'bullet', level: 1, text: str(sub) });
      }
    });
    return out;
  }
  if (type === 'choices') {
    const items = (Array.isArray(raw.items) ? raw.items : []).map(item => str(item)).filter(trim);
    if (!items.length) return [];
    const columns = [1, 2, 4].includes(Number(raw.columns)) ? Number(raw.columns) : items.length <= 4 && items.every(item => [...item].length <= 16) ? Math.min(4, items.length) : 2;
    return [{ type: 'choices', items, columns, ...(raw.checkbox ? { checkbox: true } : {}) }];
  }
  if (type === 'table') {
    const columns = Array.isArray(raw.columns) ? raw.columns.map(cell => normalizeCell(cell)) : [];
    const rows = Array.isArray(raw.rows) ? raw.rows.filter(Array.isArray).map(row => row.map(normalizeCell)) : [];
    const header = raw.header === false ? false : columns.length > 0 && columns.some(cell => trim(cell.text) !== '');
    const allRows = header ? rows : (columns.length && columns.some(cell => trim(cell.text) !== '') ? [columns, ...rows] : rows);
    const out = { type: 'table', columns: header ? columns : [], rows: allRows, header };
    if (['solid', 'horizontal', 'none'].includes(raw.border)) out.border = raw.border;
    if (Array.isArray(raw.widths) && raw.widths.length) out.widths = raw.widths.map(w => Math.max(1, Number(w) || 1));
    if (Array.isArray(raw.align) && raw.align.length) out.align = raw.align.map(a => alignOf(a) || 'left');
    if (raw.rowHeight !== undefined) out.rowHeight = clamp(raw.rowHeight, 1, 20, 1);
    return [out];
  }
  if (type === 'grid') {
    const columns = clamp(raw.columns, 2, 4, 2);
    const items = (Array.isArray(raw.items) ? raw.items : []).map(entry => normalizeGridCell(entry)).filter(cell => cell.blocks.length > 0);
    const out = { type: 'grid', columns, bordered: Boolean(raw.bordered), items };
    if (Array.isArray(raw.widths) && raw.widths.length === columns) out.widths = raw.widths.map(w => Math.max(1, Number(w) || 1));
    if (raw.rowHeight !== undefined) out.rowHeight = clamp(raw.rowHeight, 1, 20, 1);
    return [out];
  }
  if (type === 'figure') {
    const spec = raw.figure && typeof raw.figure === 'object' ? raw.figure : raw.kind && raw.kind !== 'figure' ? raw : null;
    if (!spec) return [];
    return [{ type: 'figure', figure: { ...spec }, ...(trim(raw.caption) ? { caption: str(raw.caption) } : {}), ...(raw.width ? { width: clamp(raw.width, 80, 620, 260) } : {}) }];
  }
  return [];
}

function normalizeGridCell(entry) {
  if (typeof entry === 'string') return { blocks: readMarkdown(entry) };
  if (!entry || typeof entry !== 'object') return { blocks: [] };
  if (entry.type && TYPE_ALIAS[String(entry.type).toLowerCase().replace(/[\s_-]/g, '')]) return { blocks: normalizeBlock(entry) };
  const blocks = [];
  if (trim(entry.title)) blocks.push({ type: 'heading', level: 3, text: str(entry.title), ...(alignOf(entry.align) ? { align: alignOf(entry.align) } : {}) });
  if (trim(entry.prompt)) blocks.push({ type: 'text', text: str(entry.prompt), ...(alignOf(entry.align) ? { align: alignOf(entry.align) } : {}) });
  if (trim(entry.text)) blocks.push({ type: 'text', text: str(entry.text), ...(alignOf(entry.align) ? { align: alignOf(entry.align) } : {}) });
  if (entry.figure) blocks.push(...normalizeBlock({ type: 'figure', figure: entry.figure, caption: entry.caption }));
  if (Array.isArray(entry.choices) && entry.choices.length) blocks.push(...normalizeBlock({ type: 'choices', items: entry.choices, columns: entry.choiceColumns || 2 }));
  if (entry.box) blocks.push(normalizeBox(typeof entry.box === 'object' ? entry.box : {}));
  if (entry.write) blocks.push({ type: 'write', lines: clamp(entry.write === true ? 1 : entry.write, 1, 15, 1) });
  if (Array.isArray(entry.blocks)) for (const inner of entry.blocks) blocks.push(...normalizeBlock(inner));
  return { blocks };
}

// ---------------------------------------------------------------- auto-repair
function mapBlockText(block, fn) {
  const mapped = { ...block };
  for (const field of ['text', 'title', 'label', 'prompt', 'caption']) if (typeof mapped[field] === 'string') mapped[field] = fn(mapped[field]);
  if (Array.isArray(mapped.items)) {
    if (mapped.type === 'grid') mapped.items = mapped.items.map(cell => ({ ...cell, blocks: cell.blocks.map(inner => mapBlockText(inner, fn)) }));
    else mapped.items = mapped.items.map(item => (typeof item === 'string' ? fn(item) : item));
  }
  if (mapped.type === 'table') {
    mapped.columns = mapped.columns.map(cell => ({ ...cell, text: fn(cell.text) }));
    mapped.rows = mapped.rows.map(row => row.map(cell => ({ ...cell, text: fn(cell.text) })));
  }
  if (mapped.type === 'box' && Array.isArray(mapped.cells)) mapped.cells = mapped.cells.map(row => row.map(cell => fn(cell)));
  return mapped;
}

/** Fixes mechanical AI mistakes before rendering so the teacher never sees <br> boxes or awkward lines. */
function repairBlocks(blocks, title, notes) {
  const bare = value => str(value).replace(/[\s#*：:，,\-–—]/g, '');
  let htmlFixed = false, boxFixed = false, eqLineFixed = false;
  const clean = value => {
    const before = str(value);
    const after = tidyMath(before);
    if (/<(?:br|\/?(?:b|strong|i|em|u|p|div|span))\b|&nbsp;/i.test(before) && after !== before) htmlFixed = true;
    return after;
  };
  let list = blocks.map(block => mapBlockText(block, clean));
  // If fractions appear anywhere in the document (e.g. 1⁄5 + 2⁄5), also draw standalone fractions (e.g. 3/5 on the answer page) upright.
  if (list.some(block => /⁄/.test(textOfBlock(block)))) {
    const fracAll = value => str(value).replace(/(?<![\d/.⁄])(\d{1,3})\/(\d{1,3})(?![\d/.⁄])/g, '$1⁄$2');
    list = list.map(block => mapBlockText(block, fracAll));
  }
  // Auto-strip redundant empty placeholder cells models sometimes put under a rowSpan cell.
  list = list.map(block => {
    if (block.type !== 'table' || !block.rows.length) return block;
    const allRows = block.header && block.columns.length ? [block.columns, ...block.rows] : block.rows;
    const expected = allRows[0].reduce((sum, cell) => sum + (cell.colSpan || 1), 0);
    const active = Array(expected).fill(0);
    const cleaned = allRows.map((row, rIdx) => {
      const covered = active.filter(v => v > 0).length;
      const kept = (rIdx > 0 && covered > 0 && row.length === expected)
        ? row.filter((cell, cIdx) => !(active[cIdx] > 0 && trim(cell.text) === '' && !(cell.colSpan > 1) && !(cell.rowSpan > 1)))
        : row;
      let col = 0;
      for (const cell of kept) {
        while (active[col] > 0) col++;
        const cs = cell.colSpan || 1, rs = cell.rowSpan || 1;
        for (let k = 0; k < cs; k++) active[col + k] = Math.max(active[col + k] || 0, rs);
        col += cs;
      }
      for (let k = 0; k < active.length; k++) if (active[k] > 0) active[k]--;
      return kept;
    });
    return block.header && block.columns.length ? { ...block, columns: cleaned[0], rows: cleaned.slice(1) } : { ...block, rows: cleaned };
  });

  // 1. Strip duplicate title heading at very start.
  if (list[0]?.type === 'heading' && list[0].level === 1 && bare(list[0].text) && (bare(title).includes(bare(list[0].text)) || bare(list[0].text).includes(bare(title)))) {
    list = list.slice(1);
  }

  // 2. Convert fake 1-column blank-box tables (e.g. | 直式計算框 | + | <br><br><br> |) into real box blocks.
  const out = [];
  for (let i = 0; i < list.length; i++) {
    let block = list[i];
    if (block.type === 'grid') {
      block = { ...block, items: block.items.map(cell => ({ ...cell, blocks: repairInner(cell.blocks) })) };
    } else if (block.type === 'table' && block.header && block.columns.length === 1 && block.rows.length === 1 && block.rows[0].length === 1) {
      const body = block.rows[0][0].text;
      if (/^[\s\n_＿]*$/.test(body)) {
        const breaks = (body.match(/\n/g) || []).length;
        block = { type: 'box', style: 'blank', border: 'solid', label: trim(block.columns[0].text), lines: clamp(breaks || 5, 4, 10, 5) };
        boxFixed = true;
      }
    }
    // 3. Equation ending in "=" immediately followed by a single standalone writing line -> inline blank.
    const prev = out.at(-1);
    if (block.type === 'write' && block.lines === 1 && !block.label && prev && (prev.type === 'item' || prev.type === 'text') && /[=＝]\s*$/.test(prev.text)) {
      prev.text = `${prev.text.trimEnd()} __________`;
      eqLineFixed = true;
      continue;
    }
    // 4. Collapse consecutive page breaks.
    if (block.type === 'page' && (!out.length || out.at(-1).type === 'page')) continue;
    out.push(block);
  }
  while (out.at(-1)?.type === 'page') out.pop();

  // 5. Mid-document "---" in short Markdown: keep page breaks before answers or when page has enough content (same behaviour as legacy pagesOf).
  const pageIndexes = out.flatMap((block, idx) => (block.type === 'page' ? [idx] : []));
  if (pageIndexes.length > 1) {
    const kept = [];
    let charsSinceBreak = 0;
    for (let i = 0; i < out.length; i++) {
      const block = out[i];
      if (block.type === 'page') {
        const next = out[i + 1], nextHead = next && (next.type === 'heading' || next.type === 'text') ? trim(next.text) : '';
        const isAnswer = /^(?:答案|解答|參考答案|評分標準|回條|家長回條|answers?\b|reply slip\b)/i.test(nextHead);
        if (isAnswer || charsSinceBreak > 700) { kept.push(block); charsSinceBreak = 0; }
        continue;
      }
      charsSinceBreak += textOfBlock(block).length;
      kept.push(block);
    }
    out.splice(0, out.length, ...kept);
  }

  if (htmlFixed) notes.push('平台已把 HTML 換行或格式標籤轉為 Word 原生格式');
  if (boxFixed) notes.push('平台已把單欄空白表格改為真正的空白作答框（下次可直接用 box 區塊）');
  if (eqLineFixed) notes.push('平台已把算式等號下的獨立橫線移回題目行內');
  return out;

  function repairInner(inner) {
    const fixed = [];
    for (const item of inner) {
      const prev = fixed.at(-1);
      if (item.type === 'write' && item.lines === 1 && !item.label && prev && (prev.type === 'item' || prev.type === 'text') && /[=＝]\s*$/.test(prev.text)) {
        prev.text = `${prev.text.trimEnd()} __________`;
        eqLineFixed = true;
        continue;
      }
      fixed.push(item);
    }
    return fixed;
  }
}

// ---------------------------------------------------------------- text extraction (for checkSums / sources / validation)
function textOfBlock(block) {
  if (!block) return '';
  if (block.type === 'page') return '\n---\n';
  if (block.type === 'divider') return block.label ? block.label : '';
  if (block.type === 'heading' || block.type === 'text') return block.text || '';
  if (block.type === 'bullet') return `- ${block.text || ''}`;
  if (block.type === 'item') return `${block.mark} ${block.text || ''}`;
  if (block.type === 'info') return (block.items || []).join('　');
  if (block.type === 'callout') return [block.title, block.text, ...(block.items || [])].filter(Boolean).join('\n');
  if (block.type === 'box') return [block.prompt, block.label, block.text, ...(block.cells || []).map(row => row.join(' '))].filter(Boolean).join('\n');
  if (block.type === 'write') return block.label ? `${block.label}\n__________` : '__________';
  if (block.type === 'choices') return (block.items || []).join('　');
  if (block.type === 'grid') return (block.items || []).map(cell => cell.blocks.map(textOfBlock).join('\n')).join('\n');
  if (block.type === 'table') {
    const lines = [];
    if (block.header && block.columns.length) lines.push(`| ${block.columns.map(c => c.text.replace(/\n/g, ' ')).join(' | ')} |`);
    for (const row of block.rows) lines.push(`| ${row.map(c => c.text.replace(/\n/g, ' ')).join(' | ')} |`);
    return lines.join('\n');
  }
  if (block.type === 'figure') return block.caption || '';
  return '';
}

/** Plain text representation of a normalized document, preserving page breaks (`---`) for checkSums. */
export function textOfDocument(doc) {
  return (doc?.blocks || []).map(textOfBlock).filter(Boolean).join('\n\n');
}

// ---------------------------------------------------------------- validation
const RAW_HTML = /<\/?(?:br|div|span|table|tr|td|th|thead|tbody|p|ul|ol|li|hr|input|textarea|svg|style|script|font|center|iframe|img)\b[^>]*>|&(?:nbsp|lt|gt|amp|quot);/i;
const RAW_LATEX = /\\(?:frac|dfrac|tfrac|times|div|sqrt|left|right|begin|end|textbf|mathrm|text|newpage|pagebreak|clearpage|boxed)\b|\$[^$\n]{1,60}\$/;
const ASCII_BOX = /[┌┐└┘├┤┬┴┼─│]{3,}|^\s*\+[-=]{3,}\+\s*$/m;
const WANTS_BOX = /(?:空白|計算|作答|直式|繪圖|畫圖|草稿|列式|寫字|方格|田字)?[框格]|\b(?:blank|working|work|answer|drawing)\s*box(?:es)?\b|\bgrid\b/i;
const WANTS_ANSWERS = /(?:附|連|含|加|提供)[^。\n]{0,8}答案|答案頁|教師版|老師版|參考答案|\b(?:with\s+answers?|answer\s+key)\b/i;
const ASKS_COUNT = /(?:共|合共|總共)\s*(\d{1,2})\s*[題條]|(?:做|擬|出|設計|製作)[^。\n]{0,16}?(\d{1,2})\s*[題條]|\b(\d{1,2})\s*questions?\b/i;
const ANSWER_SECTION = /(?:答案|解答|參考答案|評分標準|教師用|老師用|\banswers?\b|\banswer key\b)/i;

/** Column count of a table taking colSpan and rowSpan into account. */
function tableGridMetrics(block) {
  const rows = block.header && block.columns.length ? [block.columns, ...block.rows] : block.rows;
  if (!rows.length) return { cols: 0, badRows: [] };
  const active = []; // remaining rowSpan count per column
  const counts = [];
  for (let r = 0; r < rows.length; r++) {
    let col = 0;
    for (const cell of rows[r]) {
      while (active[col] > 0) col++;
      const cs = cell.colSpan || 1, rs = cell.rowSpan || 1;
      for (let k = 0; k < cs; k++) active[col + k] = Math.max(active[col + k] || 0, rs);
      col += cs;
    }
    while (active[col] > 0) col++;
    counts.push(col);
    for (let k = 0; k < active.length; k++) if (active[k] > 0) active[k]--;
  }
  const expected = counts[0] || 0;
  const badRows = counts.flatMap((n, idx) => (n !== expected ? [idx + 1] : []));
  return { cols: Math.max(...counts, 0), badRows };
}

/** Splits blocks into student/main section vs answer section for worksheet checks. */
function splitAnswerSection(blocks) {
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if ((b.type === 'heading' || b.type === 'text') && ANSWER_SECTION.test(b.text) && trim(b.text).length <= 36) {
      // Only treat as answer section if it appears after some content (or after a page break).
      if (i >= 2 || blocks.slice(0, i).some(x => x.type === 'page')) return { main: blocks.slice(0, i), answers: blocks.slice(i) };
    }
  }
  const pageIdx = blocks.findIndex(b => b.type === 'page');
  if (pageIdx >= 0) {
    const tail = blocks.slice(pageIdx + 1);
    if (ANSWER_SECTION.test(tail.map(textOfBlock).join('\n'))) return { main: blocks.slice(0, pageIdx), answers: tail };
  }
  return { main: blocks, answers: [] };
}

/** Extracts numbered question entries (e.g. "1. 452 - 128 =") from blocks including inside grid cells. */
function numberedQuestions(blocks) {
  const found = [];
  const scan = list => {
    for (const block of list) {
      if (block.type === 'item') {
        const m = /^(\d+)[.)、]$/.exec(trim(block.mark));
        if (m) found.push({ n: Number(m[1]), stem: trim(block.text) });
      } else if (block.type === 'text' || block.type === 'heading') {
        const firstLine = trim(block.text).split('\n')[0];
        const m = /^(\d+)[.)、]\s*(.+)$/.exec(firstLine);
        if (m) found.push({ n: Number(m[1]), stem: trim(m[2]) });
      } else if (block.type === 'box' && trim(block.prompt)) {
        const m = /^(\d+)[.)、]\s*(.+)$/.exec(trim(block.prompt));
        if (m) found.push({ n: Number(m[1]), stem: trim(m[2]) });
      } else if (block.type === 'grid') {
        for (const cell of block.items) scan(cell.blocks);
      }
    }
  };
  scan(blocks);
  return found;
}

/** Estimates vertical height in twips of a list of blocks (for A4 layout advice). */
function estimateHeight(blocks) {
  let h = 0;
  for (const b of blocks) {
    if (b.type === 'heading') h += 640;
    else if (b.type === 'text' || b.type === 'bullet' || b.type === 'item') h += 420 * Math.max(1, (b.text || '').split('\n').length);
    else if (b.type === 'info') h += 520;
    else if (b.type === 'callout') h += 900 + (b.items?.length || 0) * 380;
    else if (b.type === 'box') h += (b.prompt ? 420 : 0) + (b.style === 'grid' ? (b.rows || 5) * 440 : (b.lines || 5) * 420) + 320;
    else if (b.type === 'write') h += (b.lines || 1) * 460 + 180;
    else if (b.type === 'choices') h += Math.ceil((b.items?.length || 1) / (b.columns || 2)) * 420 + 120;
    else if (b.type === 'table') h += ((b.header ? 1 : 0) + b.rows.length) * Math.max(460, (b.rowHeight || 1) * 420) + 260;
    else if (b.type === 'grid') {
      const cols = b.columns || 2;
      for (let i = 0; i < b.items.length; i += cols) {
        const rowH = Math.max(...b.items.slice(i, i + cols).map(cell => estimateHeight(cell.blocks)), (b.rowHeight || 1) * 420);
        h += rowH + 220;
      }
    } else if (b.type === 'figure') h += 2400;
    else if (b.type === 'divider') h += 420;
  }
  return h;
}

/**
 * Normalizes, auto-repairs, validates and prepares figures for a Word document.
 * `input`: { title, subtitle?, orientation?, header?, footer?, blocks?, content? }
 */
export function prepareDocument(input, { asked = '' } = {}) {
  const title = tidyMath(trim(input?.title || '文件'));
  const subtitle = trim(input?.subtitle) ? tidyMath(trim(input.subtitle)) : '';
  const orientation = input?.orientation === 'landscape' ? 'landscape' : 'portrait';
  const header = trim(input?.header) ? tidyMath(trim(input.header)) : '';
  const footer = trim(input?.footer) ? tidyMath(trim(input.footer)) : '';

  const rawBlocks = Array.isArray(input?.blocks) && input.blocks.length
    ? input.blocks.flatMap(normalizeBlock)
    : readMarkdown(input?.content || '');

  const notes = [], problems = [], advice = [];
  const blocks = repairBlocks(rawBlocks, title, notes);
  const doc = { title, ...(subtitle ? { subtitle } : {}), orientation, ...(header ? { header } : {}), ...(footer ? { footer } : {}), blocks };

  // Build and validate any math figures (top-level or inside grid cells).
  const figures = {};
  let figSeq = 0;
  const checkFigures = (list, contextWords) => {
    for (const block of list) {
      if (block.type === 'figure') {
        const made = buildFigure(block.figure, `${contextWords} ${block.caption || ''}`, msg => problems.push(msg));
        if (made) {
          const key = `fig_${++figSeq}`;
          block._figKey = key;
          block._fig = made;
          figures[key] = made;
        }
      } else if (block.type === 'grid') {
        for (const cell of block.items) checkFigures(cell.blocks, cell.blocks.map(textOfBlock).join(' '));
      }
    }
  };
  checkFigures(blocks, textOfDocument(doc));

  // Hard checks on structure and leakage.
  const allText = [title, subtitle, header, footer, textOfDocument(doc)].join('\n');
  const htmlHit = RAW_HTML.exec(allText);
  if (htmlHit) problems.push(`文件內仍有 HTML 標籤「${htmlHit[0].slice(0, 24)}」，Word 不會解析 HTML；改用純文字、換行 \\n 或結構化區塊（box / grid / table）`);
  const latexHit = RAW_LATEX.exec(allText);
  if (latexHit) problems.push(`文件內仍有未轉換的 LaTeX「${latexHit[0].slice(0, 24)}」，請改用純文字或分數寫法（例如 1/5）`);
  if (ASCII_BOX.test(allText)) problems.push('不要用符號線條畫框，改用 box 區塊（{ type: "box", lines: 5 }）');

  const maxCols = orientation === 'landscape' ? 12 : 8;
  let hasBox = false, standaloneBoxes = 0;
  const inspectBlocks = (list, inGrid = false) => {
    for (const block of list) {
      if (block.type === 'box') { hasBox = true; if (!inGrid) standaloneBoxes++; }
      else if (block.type === 'table') {
        const { cols, badRows } = tableGridMetrics(block);
        if (!block.rows.length && !block.columns.length) problems.push('有空的表格，請補齊內容或刪去');
        if (cols > maxCols) problems.push(`表格有 ${cols} 欄，超過 A4 ${orientation === 'landscape' ? '橫向（最多 12 欄）' : '直向（最多 8 欄，可改用 orientation: "landscape" 或減少欄數）'}`);
        if (badRows.length) problems.push(`表格第 ${badRows.slice(0, 5).join('、')} 行的格數與其他行不同，請修正`);
        if ((block.rowHeight || 0) >= 3) hasBox = true;
      } else if (block.type === 'grid') {
        if (!block.items.length) problems.push('grid 區塊沒有任何項目');
        if (block.bordered && (block.rowHeight || 0) >= 3) hasBox = true;
        for (const cell of block.items) inspectBlocks(cell.blocks, true);
      }
    }
  };
  inspectBlocks(blocks);

  // Teacher request compliance checks (when request text is supplied).
  if (asked) {
    if (WANTS_BOX.test(asked) && !hasBox) {
      problems.push('老師要求有空白框／計算框／方格，但文件內沒有使用 box（或帶高度的 grid）區塊。請為需要作答的地方加入 box 區塊');
    }
    const { main, answers } = splitAnswerSection(blocks);
    if (WANTS_ANSWERS.test(asked) && !answers.length && !ANSWER_SECTION.test(allText)) {
      problems.push('老師要求附答案，但文件缺少答案部分。請用 page 分頁並在最後加上「答案（老師用）」');
    }
    const countMatch = ASKS_COUNT.exec(asked);
    const wantedCount = countMatch ? Number(countMatch[1] || countMatch[2] || countMatch[3]) : 0;
    const qs = numberedQuestions(main);
    // Single-part sequential numbering check (skip if restarts at 1 across multiple sections).
    const ones = qs.filter(q => q.n === 1).length;
    if (wantedCount >= 3 && wantedCount <= 50 && qs.length > 0 && ones <= 1 && qs.length !== wantedCount) {
      problems.push(`老師要求 ${wantedCount} 題，但題目部分目前有 ${qs.length} 題，請核對題數`);
    }
    // Duplicate question stems in main section.
    const seen = new Map(), dupes = [];
    for (const q of qs) {
      const key = same(q.stem.replace(/[_＿\s]+$/g, ''));
      if (key.length < 4) continue;
      if (seen.has(key)) dupes.push(`第 ${seen.get(key)} 與第 ${q.n} 題（${q.stem.slice(0, 22)}）`);
      else seen.set(key, q.n);
    }
    if (dupes.length) problems.push(`工作紙題目重複：${dupes.slice(0, 4).join('、')}，請改成不重複的題目`);

    // Friendly layout advice when many single-column boxes stretch over > 2 A4 pages.
    if (orientation === 'portrait' && standaloneBoxes >= 6 && estimateHeight(main) > PAGE_BODY_H * 2.1) {
      advice.push('學生題目頁以單欄排列預計會超過 2 頁，建議用 2 欄 grid 並排題目與計算框，會更緊湊好印');
    }
  }

  const count = 1 + blocks.filter(block => block.type === 'page').length;
  // Clean outline for storage / read_file (strip internal _fig / _figKey metadata).
  const stripMeta = list => list.map(block => {
    if (block.type === 'grid') return { ...block, items: block.items.map(cell => ({ ...cell, blocks: stripMeta(cell.blocks) })) };
    if (block.type === 'figure') { const { _fig, _figKey, ...clean } = block; return clean; }
    return block;
  });
  const outline = { title, ...(subtitle ? { subtitle } : {}), ...(orientation !== 'portrait' ? { orientation } : {}), ...(header ? { header } : {}), ...(footer ? { footer } : {}), blocks: stripMeta(blocks) };
  return { doc, outline, notes, problems, advice, count, figures };
}

// ---------------------------------------------------------------- inline rich runs
const INLINE = /\*\*(.+?)\*\*|(?<!\*)\*([^*\s][^*]*)\*(?!\*)|`([^`]+)`/g;
function inlineParts(text) {
  const parts = [];
  let at = 0;
  for (const m of str(text).matchAll(INLINE)) {
    if (m.index > at) parts.push({ text: str(text).slice(at, m.index) });
    if (m[1] !== undefined) parts.push({ text: m[1], bold: true });
    else if (m[2] !== undefined) parts.push({ text: m[2], italic: true });
    else if (m[3] !== undefined) parts.push({ text: m[3], code: true });
    at = m.index + m[0].length;
  }
  if (at < str(text).length) parts.push({ text: str(text).slice(at) });
  return parts.filter(part => part.text);
}

// 1⁄5 is drawn upright, as pupils write it.
const FRACTION = /([\p{L}\p{N}_＿□?？]+|\([^()]+\))⁄([\p{L}\p{N}_＿□?？]+|\([^()]+\))/u;
const large = (docx, text) => { const run = new docx.MathRun(text); run.root.unshift(new docx.RunProperties({ size: 34 })); return run; };

// ---------------------------------------------------------------- Word (.docx) writer
export async function writeDocument(doc, images = {}) {
  const docx = await import('docx');
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, BorderStyle, HeadingLevel, AlignmentType, Header, Footer, PageNumber, TableLayoutType, VerticalAlign, HeightRule, PageOrientation, ImageRun } = docx;
  const font = { ascii: FONT, hAnsi: FONT, eastAsia: FONT, cs: FONT };
  const landscape = doc.orientation === 'landscape';
  const FULL = landscape ? FULL_LANDSCAPE : FULL_PORTRAIT;

  const alignMap = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT };
  const valignMap = { top: VerticalAlign.TOP, center: VerticalAlign.CENTER, bottom: VerticalAlign.BOTTOM };
  const borderOf = (style, size = 6, color = '7A8784') => ({
    style: style === 'dashed' ? BorderStyle.DASHED : style === 'double' ? BorderStyle.DOUBLE : style === 'none' ? BorderStyle.NONE : BorderStyle.SINGLE,
    size: style === 'none' ? 0 : size,
    color: style === 'none' ? 'FFFFFF' : color,
  });
  const NO_BORDER = borderOf('none');
  const ALL_NONE = { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER, insideHorizontal: NO_BORDER, insideVertical: NO_BORDER };
  const THIN = borderOf('solid', 6, 'AAB8B7');

  const runsOfLine = (line, extra = {}) => inlineParts(line).flatMap(part => part.text.split(FRACTION).map((piece, i, all) => (
    i % 3 === 0 ? piece && new TextRun({ ...extra, text: piece, bold: extra.bold || part.bold, italics: extra.italics || part.italic, ...(part.code ? { font: { ascii: 'Consolas', hAnsi: 'Consolas', eastAsia: FONT, cs: FONT } } : {}) })
      : i % 3 === 1 ? new docx.Math({ children: [new docx.MathFraction({ numerator: [large(docx, piece)], denominator: [large(docx, all[i + 1])] })] })
        : null
  )).filter(Boolean));

  const runs = (text, extra = {}) => {
    const lines = str(text).split('\n');
    if (lines.length <= 1) return runsOfLine(lines[0] || '', extra);
    const out = [];
    lines.forEach((line, idx) => {
      if (idx > 0) out.push(new TextRun({ ...extra, break: 1 }));
      out.push(...runsOfLine(line, extra));
    });
    return out;
  };

  const TONE = {
    info: { border: COLOR.teal, fill: 'EEF4F2' },
    tip: { border: '7A9E3B', fill: 'F3F7EC' },
    warn: { border: COLOR.mark, fill: 'FDF2EC' },
    plain: { border: '8C9A99', fill: 'F6F8F7' },
  };

  function renderBlock(block, availW, extra = {}) {
    const out = [];
    if (block.type === 'heading') {
      out.push(new Paragraph({ ...extra, heading: [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3][block.level - 1], ...(block.align ? { alignment: alignMap[block.align] } : {}), children: runs(block.text) }));
    } else if (block.type === 'text') {
      const size = block.size === 'small' ? 20 : block.size === 'large' ? 28 : undefined;
      const runOpt = { ...(block.bold ? { bold: true } : {}), ...(block.italic ? { italics: true } : {}), ...(block.muted ? { color: COLOR.muted } : {}), ...(size ? { size } : {}) };
      out.push(new Paragraph({ ...extra, ...(block.align ? { alignment: alignMap[block.align] } : {}), children: runs(block.text, runOpt) }));
    } else if (block.type === 'bullet') {
      out.push(new Paragraph({ ...extra, bullet: { level: block.level || 0 }, spacing: { after: 60 }, children: runs(block.text) }));
    } else if (block.type === 'item') {
      const indent = 480 + (block.level || 0) * 420;
      out.push(new Paragraph({ ...extra, indent: { left: indent, hanging: 480 }, tabStops: [{ type: 'left', position: indent }], spacing: { before: 60, after: 80 }, children: [new TextRun({ text: `${block.mark}\t` }), ...runs(block.text)] }));
    } else if (block.type === 'write') {
      if (block.label) out.push(new Paragraph({ ...extra, keepNext: true, spacing: { after: 40 }, children: runs(block.label, { size: 20, color: COLOR.muted }) }));
      const count = block.lines || 1;
      for (let k = 0; k < count; k++) {
        out.push(new Paragraph({ ...(k === 0 && !block.label ? extra : {}), spacing: { before: 300, after: 60 }, border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '7A8784', space: 1 } }, children: [] }));
      }
    } else if (block.type === 'info') {
      if (extra.pageBreakBefore) out.push(new Paragraph({ ...extra, children: [] }));
      const items = block.items || [], count = Math.max(1, items.length);
      const weights = items.map(item => Math.max(6, [...item].length)), sum = weights.reduce((a, b) => a + b, 0);
      const widths = weights.map(w => Math.round(w / sum * availW));
      out.push(new Table({
        width: { size: availW, type: WidthType.DXA }, columnWidths: widths, layout: TableLayoutType.FIXED, borders: ALL_NONE,
        rows: [new TableRow({
          cantSplit: true,
          children: items.map((item, idx) => new TableCell({
            width: { size: widths[idx], type: WidthType.DXA }, borders: ALL_NONE, margins: { top: 40, bottom: 80, left: idx ? 80 : 0, right: idx < count - 1 ? 80 : 0 },
            children: [new Paragraph({ spacing: { after: 0 }, alignment: idx === count - 1 && count > 1 ? AlignmentType.RIGHT : AlignmentType.LEFT, children: runs(item, { size: 22 }) })],
          })),
        })],
      }), new Paragraph({ spacing: { before: 0, after: 100 }, border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'D5DDDC', space: 4 } }, children: [] }));
    } else if (block.type === 'callout') {
      if (extra.pageBreakBefore) out.push(new Paragraph({ ...extra, children: [] }));
      const tone = TONE[block.tone] || TONE.info;
      const cellChildren = [];
      if (block.title) cellChildren.push(new Paragraph({ spacing: { after: 60 }, children: runs(block.title, { bold: true, color: tone.border }) }));
      if (block.text) cellChildren.push(new Paragraph({ spacing: { after: block.items?.length ? 60 : 0 }, children: runs(block.text) }));
      for (const item of block.items || []) cellChildren.push(new Paragraph({ bullet: { level: 0 }, spacing: { after: 40 }, children: runs(item) }));
      if (!cellChildren.length) cellChildren.push(new Paragraph({ children: [] }));
      out.push(new Table({
        width: { size: availW, type: WidthType.DXA }, columnWidths: [availW], layout: TableLayoutType.FIXED,
        borders: { top: NO_BORDER, bottom: NO_BORDER, right: NO_BORDER, left: { style: BorderStyle.SINGLE, size: 24, color: tone.border }, insideHorizontal: NO_BORDER, insideVertical: NO_BORDER },
        rows: [new TableRow({
          cantSplit: true,
          children: [new TableCell({ width: { size: availW, type: WidthType.DXA }, shading: { fill: tone.fill }, margins: { top: 110, bottom: 110, left: 180, right: 160 }, children: cellChildren })],
        })],
      }), new Paragraph({ spacing: { after: 80 }, children: [] }));
    } else if (block.type === 'box') {
      if (block.prompt) out.push(new Paragraph({ ...extra, keepNext: true, spacing: { before: 60, after: 60 }, children: runs(block.prompt) }));
      else if (extra.pageBreakBefore) out.push(new Paragraph({ ...extra, children: [] }));
      const outer = borderOf(block.border, 8, '64747A');
      if (block.style === 'grid' || block.style === 'writing') {
        if (block.label) out.push(new Paragraph({ keepNext: true, spacing: { after: 40 }, children: runs(block.label, { size: 18, color: COLOR.muted }) }));
        const rCount = block.rows || 5, cCount = block.cols || 6;
        const inner = borderOf(block.style === 'writing' ? 'dashed' : 'solid', 4, 'C5D0CF');
        const cellW = Math.min(block.style === 'writing' ? 680 : 820, Math.floor(availW / cCount));
        const gridW = cellW * cCount;
        const rowH = Math.min(620, Math.max(380, cellW));
        out.push(new Table({
          width: { size: gridW, type: WidthType.DXA }, columnWidths: Array(cCount).fill(cellW), layout: TableLayoutType.FIXED,
          borders: { top: outer, bottom: outer, left: outer, right: outer, insideHorizontal: inner, insideVertical: inner },
          rows: Array.from({ length: rCount }, (_, r) => new TableRow({
            cantSplit: true,
            height: { value: rowH, rule: HeightRule.ATLEAST },
            children: Array.from({ length: cCount }, (__, c) => {
              const val = block.cells?.[r]?.[c] || '';
              return new TableCell({
                width: { size: cellW, type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER, margins: { top: 20, bottom: 20, left: 30, right: 30 },
                children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 0 }, children: val ? runs(val, { size: 22 }) : [] })],
              });
            }),
          })),
        }), new Paragraph({ spacing: { after: 80 }, children: [] }));
      } else {
        const cellChildren = [];
        if (block.label) cellChildren.push(new Paragraph({ spacing: { after: 60 }, children: runs(block.label, { size: 18, color: COLOR.muted }) }));
        if (block.style === 'lined') {
          const lineCount = block.lines || 3;
          for (let k = 0; k < lineCount; k++) cellChildren.push(new Paragraph({ spacing: { before: 280, after: 40 }, border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'A4B0AF', space: 1 } }, children: [] }));
        } else if (block.text) {
          cellChildren.push(new Paragraph({ spacing: { after: 0 }, children: runs(block.text) }));
        }
        if (!cellChildren.length) cellChildren.push(new Paragraph({ spacing: { after: 0 }, children: [] }));
        const minH = block.style === 'lined' ? Math.max(1, block.lines || 3) * 380 + 240 : Math.max(1, block.lines || 5) * 420;
        out.push(new Table({
          width: { size: availW, type: WidthType.DXA }, columnWidths: [availW], layout: TableLayoutType.FIXED,
          borders: { top: outer, bottom: outer, left: outer, right: outer, insideHorizontal: NO_BORDER, insideVertical: NO_BORDER },
          rows: [new TableRow({
            cantSplit: true,
            height: { value: minH, rule: HeightRule.ATLEAST },
            children: [new TableCell({ width: { size: availW, type: WidthType.DXA }, verticalAlign: VerticalAlign.TOP, margins: { top: 90, bottom: 90, left: 140, right: 140 }, children: cellChildren })],
          })],
        }), new Paragraph({ spacing: { after: 80 }, children: [] }));
      }
    } else if (block.type === 'choices') {
      if (extra.pageBreakBefore) out.push(new Paragraph({ ...extra, children: [] }));
      const items = block.items || [], cols = block.columns || 2;
      const prefix = item => (block.checkbox && !/^[☐☑□■]/.test(trim(item)) ? `☐ ${item}` : item);
      if (cols === 1) {
        for (const item of items) out.push(new Paragraph({ indent: { left: 420 }, spacing: { after: 50 }, children: runs(prefix(item)) }));
      } else {
        const colW = Math.floor(availW / cols), rows = [];
        for (let r = 0; r < items.length; r += cols) {
          rows.push(new TableRow({
            cantSplit: true,
            children: Array.from({ length: cols }, (_, c) => new TableCell({
              width: { size: colW, type: WidthType.DXA }, borders: ALL_NONE, margins: { top: 35, bottom: 35, left: c ? 80 : 120, right: 80 },
              children: [new Paragraph({ spacing: { after: 0 }, children: items[r + c] ? runs(prefix(items[r + c])) : [] })],
            })),
          }));
        }
        out.push(new Table({ width: { size: availW, type: WidthType.DXA }, columnWidths: Array(cols).fill(colW), layout: TableLayoutType.FIXED, borders: ALL_NONE, rows }), new Paragraph({ spacing: { after: 60 }, children: [] }));
      }
    } else if (block.type === 'divider') {
      if (block.label) out.push(new Paragraph({ ...extra, alignment: AlignmentType.CENTER, spacing: { before: 160, after: 40 }, children: runs(block.label, { size: 18, color: COLOR.muted }) }));
      out.push(new Paragraph({ ...(!block.label ? extra : {}), spacing: { before: block.label ? 20 : 140, after: 140 }, border: { bottom: borderOf(block.style === 'dashed' ? 'dashed' : 'solid', 6, '9AA7A6') }, children: [] }));
    } else if (block.type === 'figure') {
      const pic = block._figKey && images[block._figKey];
      if (pic?.png) {
        const data = Buffer.isBuffer(pic.png) ? pic.png : Buffer.from(pic.png, 'base64');
        const maxPx = Math.min(block.width || 300, Math.round(availW / 15));
        const ratio = pic.w && pic.h ? pic.h / pic.w : 0.6;
        const w = Math.max(80, maxPx), h = Math.max(40, Math.round(w * ratio));
        out.push(new Paragraph({ ...extra, alignment: AlignmentType.CENTER, spacing: { before: 80, after: block.caption ? 40 : 100 }, children: [new ImageRun({ type: 'png', data, transformation: { width: w, height: h } })] }));
      } else if (block._fig?.about) {
        out.push(new Paragraph({ ...extra, alignment: AlignmentType.CENTER, spacing: { before: 80, after: 80 }, children: runs(`【圖示：${block._fig.about}】`, { size: 20, color: COLOR.muted }) }));
      }
      if (block.caption) out.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 100 }, children: runs(block.caption, { size: 20, color: COLOR.muted }) }));
    } else if (block.type === 'grid') {
      if (extra.pageBreakBefore) out.push(new Paragraph({ ...extra, children: [] }));
      const cols = block.columns || 2, items = block.items || [];
      const bordered = Boolean(block.bordered);
      const gapW = bordered ? 0 : 240;
      const usableW = availW - gapW * (cols - 1);
      const weights = block.widths?.length === cols ? block.widths : Array(cols).fill(1);
      const sumW = weights.reduce((a, b) => a + b, 0);
      const colWidths = weights.map(w => Math.round(w / sumW * usableW));
      const allWidths = bordered ? colWidths : colWidths.flatMap((w, i) => (i ? [gapW, w] : [w]));
      const cellBorder = bordered ? borderOf('solid', 6, '92A3A2') : NO_BORDER;
      const tableBorders = bordered ? { top: cellBorder, bottom: cellBorder, left: cellBorder, right: cellBorder, insideHorizontal: cellBorder, insideVertical: cellBorder } : ALL_NONE;
      const rows = [];
      for (let r = 0; r < items.length; r += cols) {
        const rowCells = [];
        for (let c = 0; c < cols; c++) {
          if (!bordered && c > 0) {
            rowCells.push(new TableCell({ width: { size: gapW, type: WidthType.DXA }, borders: ALL_NONE, margins: { top: 0, bottom: 0, left: 0, right: 0 }, children: [new Paragraph({ spacing: { after: 0 }, children: [] })] }));
          }
          const cell = items[r + c], innerW = Math.max(1200, colWidths[c] - (bordered ? 240 : 40));
          const cellChildren = cell ? cell.blocks.flatMap(inner => renderBlock(inner, innerW)) : [];
          // OOXML requires a <w:tc> to end with a <w:p>, never directly with a nested <w:tbl>.
          if (!cellChildren.length || !(cellChildren.at(-1) instanceof Paragraph)) {
            cellChildren.push(new Paragraph({ spacing: { before: 0, after: 0 }, children: [] }));
          }
          rowCells.push(new TableCell({
            width: { size: colWidths[c], type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            margins: bordered ? { top: 100, bottom: 100, left: 120, right: 120 } : { top: 40, bottom: 80, left: 0, right: 0 },
            children: cellChildren,
          }));
        }
        rows.push(new TableRow({
          cantSplit: true,
          ...(block.rowHeight ? { height: { value: block.rowHeight * 420, rule: HeightRule.ATLEAST } } : {}),
          children: rowCells,
        }));
      }
      if (rows.length) {
        out.push(new Table({ width: { size: availW, type: WidthType.DXA }, columnWidths: allWidths, layout: TableLayoutType.FIXED, borders: tableBorders, rows }), new Paragraph({ spacing: { after: 80 }, children: [] }));
      }
    } else if (block.type === 'table') {
      if (extra.pageBreakBefore) out.push(new Paragraph({ ...extra, children: [] }));
      const { cols: count } = tableGridMetrics(block);
      if (!count) return out;
      const allRows = block.header && block.columns.length ? [block.columns, ...block.rows] : block.rows;
      // Compute proportional column widths (accounting for explicit widths or text length).
      let widths;
      if (block.widths?.length === count) {
        const sum = block.widths.reduce((a, b) => a + b, 0);
        widths = block.widths.map(w => Math.round(w / sum * availW));
      } else {
        const weights = Array(count).fill(4);
        for (const row of allRows) {
          let c = 0;
          for (const cell of row) {
            const span = cell.colSpan || 1;
            const len = Math.min(30, Math.max(4, ...str(cell.text).split('\n').map(line => [...line].length)));
            if (span === 1 && c < count) weights[c] = Math.max(weights[c], len);
            c += span;
          }
        }
        const sum = weights.reduce((a, b) => a + b, 0);
        widths = weights.map(w => Math.round(w / sum * availW));
      }
      const borders = block.border === 'none' ? ALL_NONE
        : block.border === 'horizontal' ? { top: THIN, bottom: THIN, left: NO_BORDER, right: NO_BORDER, insideHorizontal: THIN, insideVertical: NO_BORDER }
          : { top: THIN, bottom: THIN, left: THIN, right: THIN, insideHorizontal: THIN, insideVertical: THIN };
      const active = Array(count).fill(0);
      const makeRow = (cells, head) => {
        let col = 0;
        const built = [];
        for (const cell of cells) {
          while (active[col] > 0) col++;
          if (col >= count) break;
          const cs = Math.min(cell.colSpan || 1, count - col), rs = cell.rowSpan || 1;
          for (let k = 0; k < cs; k++) active[col + k] = Math.max(active[col + k] || 0, rs);
          const cellW = widths.slice(col, col + cs).reduce((a, b) => a + b, 0);
          const colAlign = cell.align || block.align?.[col];
          const fill = cell.fill || (head ? 'DFEEEC' : '');
          const paras = str(cell.text).split('\n').map((line, idx, arr) => new Paragraph({
            spacing: { after: idx < arr.length - 1 ? 40 : 0 },
            ...(colAlign ? { alignment: alignMap[colAlign] } : {}),
            children: runsOfLine(line, { bold: head || cell.bold }),
          }));
          built.push(new TableCell({
            width: { size: cellW, type: WidthType.DXA },
            ...(cs > 1 ? { columnSpan: cs } : {}),
            ...(rs > 1 ? { rowSpan: rs } : {}),
            verticalAlign: valignMap[cell.valign] || (block.rowHeight >= 3 ? VerticalAlign.TOP : VerticalAlign.CENTER),
            margins: { top: 70, bottom: 70, left: 110, right: 110 },
            ...(fill ? { shading: { fill } } : {}),
            children: paras.length ? paras : [new Paragraph({ spacing: { after: 0 }, children: [] })],
          }));
          col += cs;
        }
        // Pad short rows so Word renders clean grid edges.
        while (col < count) {
          if (active[col] > 0) { col++; continue; }
          built.push(new TableCell({ width: { size: widths[col], type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER, margins: { top: 70, bottom: 70, left: 110, right: 110 }, ...(head ? { shading: { fill: 'DFEEEC' } } : {}), children: [new Paragraph({ spacing: { after: 0 }, children: [] })] }));
          col++;
        }
        for (let k = 0; k < active.length; k++) if (active[k] > 0) active[k]--;
        return new TableRow({
          tableHeader: head,
          cantSplit: true,
          ...(!head && block.rowHeight ? { height: { value: block.rowHeight * 420, rule: HeightRule.ATLEAST } } : {}),
          children: built,
        });
      };
      const builtRows = [];
      if (block.header && block.columns.length) builtRows.push(makeRow(block.columns, true));
      for (const row of block.rows) builtRows.push(makeRow(row, false));
      out.push(new Table({ width: { size: availW, type: WidthType.DXA }, columnWidths: widths, layout: TableLayoutType.FIXED, borders, rows: builtRows }), new Paragraph({ spacing: { after: 80 }, children: [] }));
    }
    return out;
  }

  const children = [new Paragraph({ heading: HeadingLevel.TITLE, children: runs(doc.title) })];
  if (doc.subtitle) children.push(new Paragraph({ spacing: { before: 0, after: 160 }, children: runs(doc.subtitle, { size: 22, color: COLOR.muted }) }));
  let breaking = false;
  for (const block of doc.blocks) {
    if (block.type === 'page') { breaking = true; continue; }
    children.push(...renderBlock(block, FULL, breaking ? { pageBreakBefore: true } : {}));
    breaking = false;
  }

  const heading = (size, color, before) => ({ run: { size, bold: true, color, font }, paragraph: { spacing: { before, after: 100 }, keepNext: true } });
  const footerRuns = doc.footer
    ? [new TextRun({ text: `${doc.footer}　|　`, size: 18, color: COLOR.muted }), new TextRun({ children: [PageNumber.CURRENT], size: 18, color: COLOR.muted })]
    : [new TextRun({ children: [PageNumber.CURRENT], size: 18, color: COLOR.muted })];
  const section = {
    properties: {
      page: {
        size: landscape ? { width: PORTRAIT_W, height: PORTRAIT_H, orientation: PageOrientation.LANDSCAPE } : { width: PORTRAIT_W, height: PORTRAIT_H },
        margin: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
      },
    },
    ...(doc.header ? { headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: doc.header, size: 18, color: COLOR.muted })] })] }) } } : {}),
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: footerRuns })] }) },
    children,
  };
  const built = new Document({
    title: doc.title, creator: 'AI 助手',
    styles: {
      default: {
        document: { run: { font, size: 24, color: '22303C' }, paragraph: { spacing: { after: 120, line: 320 } } },
        title: { run: { size: 36, bold: true, color: COLOR.deep, font }, paragraph: { spacing: { after: 160 } } },
        heading1: heading(30, COLOR.teal, 280), heading2: heading(26, COLOR.teal, 220), heading3: heading(24, COLOR.ink, 160),
      },
    },
    sections: [section],
  });
  return Packer.toBuffer(built);
}

// ---------------------------------------------------------------- synced HTML preview
export function documentHtml(doc) {
  const words = text => str(text).split(FRACTION).map((piece, i, all) => (i % 3 === 0 ? esc(piece) : i % 3 === 1 ? `<span class="frac"><span>${esc(piece)}</span><span>${esc(all[i + 1])}</span></span>` : '')).join('');
  const inline = text => str(text).split('\n').map(row => inlineParts(row).map(part => {
    const inner = words(part.text);
    return part.bold ? `<b>${inner}</b>` : part.italic ? `<i>${inner}</i>` : part.code ? `<code>${inner}</code>` : inner;
  }).join('')).join('<br>');

  const renderHtml = block => {
    if (block.type === 'heading') return `<h${block.level + 1}${block.align ? ` style="text-align:${block.align}"` : ''}>${inline(block.text)}</h${block.level + 1}>`;
    if (block.type === 'text') {
      const cls = [block.muted && 'muted', block.size && `sz-${block.size}`].filter(Boolean).join(' ');
      const style = [block.align && `text-align:${block.align}`, block.bold && 'font-weight:700', block.italic && 'font-style:italic'].filter(Boolean).join(';');
      return `<p${cls ? ` class="${cls}"` : ''}${style ? ` style="${style}"` : ''}>${inline(block.text)}</p>`;
    }
    if (block.type === 'bullet') return `<p class="li l${block.level || 0}"><span>•</span><span>${inline(block.text)}</span></p>`;
    if (block.type === 'item') return `<p class="li l${block.level || 0}"><span>${esc(block.mark)}</span><span>${inline(block.text)}</span></p>`;
    if (block.type === 'write') return `${block.label ? `<p class="box-label">${inline(block.label)}</p>` : ''}${Array.from({ length: block.lines || 1 }, () => '<p class="write"></p>').join('')}`;
    if (block.type === 'page') return '<hr>';
    if (block.type === 'divider') return `<div class="doc-div${block.style === 'dashed' ? ' dashed' : ''}">${block.label ? `<span>${inline(block.label)}</span>` : ''}</div>`;
    if (block.type === 'info') return `<div class="doc-info">${block.items.map(item => `<span>${inline(item)}</span>`).join('')}</div>`;
    if (block.type === 'callout') return `<div class="doc-callout tone-${block.tone || 'info'}">${block.title ? `<p class="callout-title">${inline(block.title)}</p>` : ''}${block.text ? `<p>${inline(block.text)}</p>` : ''}${block.items?.length ? `<ul>${block.items.map(item => `<li>${inline(item)}</li>`).join('')}</ul>` : ''}</div>`;
    if (block.type === 'box') {
      const prompt = block.prompt ? `<p class="box-prompt">${inline(block.prompt)}</p>` : '';
      if (block.style === 'grid' || block.style === 'writing') {
        const r = block.rows || 5, c = block.cols || 6;
        return `${prompt}${block.label ? `<p class="box-label">${inline(block.label)}</p>` : ''}<table class="doc-sqgrid${block.style === 'writing' ? ' writing' : ''}${block.border === 'dashed' ? ' dashed' : ''}">${Array.from({ length: r }, (_, ri) => `<tr>${Array.from({ length: c }, (__, ci) => `<td>${inline(block.cells?.[ri]?.[ci] || '')}</td>`).join('')}</tr>`).join('')}</table>`;
      }
      const minH = Math.max(1, block.lines || 5) * 28;
      const body = block.style === 'lined'
        ? Array.from({ length: block.lines || 3 }, () => '<div class="box-line"></div>').join('')
        : block.text ? `<div class="box-text">${inline(block.text)}</div>` : '';
      return `${prompt}<div class="doc-box border-${block.border || 'solid'}" style="min-height:${minH}px">${block.label ? `<div class="box-tag">${inline(block.label)}</div>` : ''}${body}</div>`;
    }
    if (block.type === 'choices') {
      const prefix = item => (block.checkbox && !/^[☐☑□■]/.test(trim(item)) ? `☐ ${item}` : item);
      return `<div class="doc-choices" style="--cols:${block.columns || 2}">${block.items.map(item => `<span>${inline(prefix(item))}</span>`).join('')}</div>`;
    }
    if (block.type === 'grid') {
      const tpl = block.widths?.length === block.columns ? block.widths.map(w => `${w}fr`).join(' ') : `repeat(${block.columns || 2},minmax(0,1fr))`;
      const rowStyle = block.rowHeight ? ` style="min-height:${block.rowHeight * 28}px"` : '';
      return `<div class="doc-grid${block.bordered ? ' bordered' : ''}" style="grid-template-columns:${tpl}">${block.items.map(cell => `<div class="doc-cell"${rowStyle}>${cell.blocks.map(renderHtml).join('')}</div>`).join('')}</div>`;
    }
    if (block.type === 'table') {
      const cls = ['doc-table', block.border === 'none' && 'b-none', block.border === 'horizontal' && 'b-horiz'].filter(Boolean).join(' ');
      const rowStyle = block.rowHeight ? ` style="height:${block.rowHeight * 28}px"` : '';
      const cellTag = (cell, tag, cIdx) => {
        const attrs = [
          cell.colSpan > 1 ? ` colspan="${cell.colSpan}"` : '',
          cell.rowSpan > 1 ? ` rowspan="${cell.rowSpan}"` : '',
        ].join('');
        const st = [
          (cell.align || block.align?.[cIdx]) && `text-align:${cell.align || block.align[cIdx]}`,
          cell.bold && 'font-weight:700',
          cell.fill && `background:#${cell.fill}`,
          cell.valign && `vertical-align:${cell.valign}`,
        ].filter(Boolean).join(';');
        return `<${tag}${attrs}${st ? ` style="${st}"` : ''}>${inline(cell.text)}</${tag}>`;
      };
      const headHtml = block.header && block.columns.length ? `<tr>${block.columns.map((cell, i) => cellTag(cell, 'th', i)).join('')}</tr>` : '';
      const bodyHtml = block.rows.map(row => `<tr${rowStyle}>${row.map((cell, i) => cellTag(cell, 'td', i)).join('')}</tr>`).join('');
      return `<table class="${cls}">${headHtml}${bodyHtml}</table>`;
    }
    if (block.type === 'figure') {
      const svg = block._fig ? figureSvg(block._fig) : '';
      return `<figure class="doc-fig"${block.width ? ` style="max-width:${block.width}px"` : ''}>${svg}${block.caption ? `<figcaption>${inline(block.caption)}</figcaption>` : ''}</figure>`;
    }
    return '';
  };

  return `<div class="paper${doc.orientation === 'landscape' ? ' landscape' : ''}">${doc.header ? `<p class="doc-head">${inline(doc.header)}</p>` : ''}<h1>${inline(doc.title)}</h1>${doc.subtitle ? `<p class="doc-sub">${inline(doc.subtitle)}</p>` : ''}${doc.blocks.map(renderHtml).join('')}${doc.footer ? `<p class="doc-foot">${inline(doc.footer)}</p>` : ''}</div>`;
}
