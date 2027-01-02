// Turns a teacher's Word, PowerPoint, Excel or PDF file into plain words for the AI. It runs in a
// process of its own (reader.js) that can read this folder only, for one file, and then ends:
// a file may be broken, or made to do harm. Nothing outside the file is ever fetched.
import path from 'node:path';
import JSZip from 'jszip';
import { SaxesParser } from 'saxes';
import ExcelJS from 'exceljs';
import { getDocumentProxy } from 'unpdf';

const MOST = 60000;             // characters kept of one file
const UNPACKED = 80e6;          // of XML in one file: a small file can be made to unpack without end
/** `code`: a key of PROBLEMS in reader.js. */
const refuse = code => { throw Object.assign(new Error(code), { code }); };
const tidy = text => text.replace(/[^\S\n]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
/** One line for each row; a sign that would break the table is written another way. */
const row = cells => `| ${cells.map(cell => String(cell ?? '').replace(/\s*\n\s*/g, ' / ').replaceAll('|', '｜').trim()).join(' | ')} |`;
const table = rows => (rows.length ? [row(rows[0]), row(rows[0].map(() => '---')), ...rows.slice(1).map(row)].join('\n') : '');

// ---------------------------------------------------------------- the parts of an Office file
/** A part as a tree: { name, at: attributes, in: children, text }. Prefixes are dropped, except that m:t and w:t both stay t. */
function tree(xml) {
  const top = { name: '', at: {}, in: [] }, stack = [top], parser = new SaxesParser();
  const bare = name => name.slice(name.indexOf(':') + 1);
  parser.on('error', () => refuse('BROKEN'));
  parser.on('opentag', tag => {
    const node = { name: bare(tag.name), at: {}, in: [] };
    for (const [key, value] of Object.entries(tag.attributes)) node.at[/^r:/.test(key) ? key : bare(key)] = value;
    stack.at(-1).in.push(node); stack.push(node);
  });
  parser.on('closetag', () => stack.pop());
  parser.on('text', text => { stack.at(-1).text = (stack.at(-1).text || '') + text; });
  parser.write(xml).close();
  return top;
}
const child = (node, ...names) => names.reduce((at, name) => at?.in.find(item => item.name === name), node);
const all = (node, name, out = []) => { for (const item of node?.in || []) { if (item.name === name) out.push(item); else all(item, name, out); } return out; };
async function open(bytes) {
  const zip = await JSZip.loadAsync(bytes).catch(() => refuse('BROKEN'));
  let size = 0;
  const part = async name => {
    const file = zip.file(name.replace(/^\//, ''));
    if (!file) return null;
    size += file._data?.uncompressedSize || 0;
    if (size > UNPACKED) refuse('TOO_LONG');
    return tree(await file.async('string'));
  };
  /** Where a part points to: id -> address. */
  const links = async name => { const at = name.lastIndexOf('/'), found = await part(`${name.slice(0, at)}/_rels/${name.slice(at + 1)}.rels`); return new Map((child(found, 'Relationships')?.in || []).filter(item => item.at.TargetMode !== 'External').map(item => [item.at.Id, path.posix.normalize(item.at.Target.startsWith('/') ? item.at.Target.slice(1) : `${name.slice(0, at)}/${item.at.Target}`)])); };
  return { zip, part, links };
}

/** A formula as it is written on one line: 1/5, x^2. */
function sum(node) {
  const inside = name => sum(child(node, name) || { in: [] }), group = text => (/^[\p{L}\p{N}.]*$/u.test(text) ? text : `(${text})`);
  if (node.name === 't') return node.text || '';
  if (node.name === 'f') return `${group(inside('num'))}/${group(inside('den'))}`;
  if (node.name === 'sSup') return `${group(inside('e'))}^${group(inside('sup'))}`;
  if (node.name === 'rad') return `√${group(inside('e'))}`;
  if (node.name === 'd') return `(${node.in.map(sum).join('')})`;
  // 2 and 1/3 side by side are 2 1/3, not 21/3.
  return node.in.filter(item => !/Pr$/.test(item.name)).reduce((out, item) => { const next = sum(item); return out + (/\d$/.test(out) && item.name === 'f' ? ' ' : '') + next; }, '');
}

// ---------------------------------------------------------------- Word
const HAN = '零一二三四五六七八九十', han = n => (n <= 10 ? HAN[n] : n < 20 ? `十${HAN[n - 10]}` : n < 100 ? `${HAN[Math.floor(n / 10)]}十${n % 10 ? HAN[n % 10] : ''}` : String(n));
const roman = n => [[100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']].reduce(([left, out], [size, sign]) => [left % size, out + sign.repeat(Math.floor(left / size))], [n, ''])[1];
const counted = (n, kind = 'decimal') => (/chinese|ideograph|taiwanese/i.test(kind) ? han(n) : /Letter$/.test(kind) ? (letter => (kind.startsWith('upper') ? letter.toUpperCase() : letter))(String.fromCharCode(97 + (n - 1) % 26)) : /Roman$/.test(kind) ? (kind.startsWith('upper') ? roman(n).toUpperCase() : roman(n)) : String(n));

async function word(bytes) {
  const { part, links, zip } = await open(bytes), main = 'word/document.xml', body = child(await part(main), 'document', 'body') || refuse('BROKEN');
  const styles = new Map((child(await part('word/styles.xml'), 'styles')?.in || []).filter(item => item.name === 'style').map(item => [item.at.styleId, item]));
  /** What a paragraph has of its own or from its style: its heading, its place in a list. */
  const set = (props, ...names) => { for (let at = props, style = styles.get(child(props, 'pStyle')?.at.val), i = 0; i < 9; i++) { const found = child(at, ...names); if (found) return found; if (!style) return null; at = child(style, 'pPr'); style = styles.get(child(style, 'basedOn')?.at.val); } return null; };
  const heading = props => { for (let style = styles.get(child(props, 'pStyle')?.at.val), i = 0; style && i < 9; i++, style = styles.get(child(style, 'basedOn')?.at.val)) { const name = child(style, 'name')?.at.val || ''; if (/^title$/i.test(name)) return 1; const level = /^heading (\d)$/i.exec(name); if (level) return Number(level[1]); } return 0; };
  // Numbers of questions are not written in the file, only counted by Word.
  const numbering = child(await part('word/numbering.xml'), 'numbering'), kinds = new Map((numbering?.in || []).filter(item => item.name === 'abstractNum').map(item => [item.at.abstractNumId, item])), counts = new Map();
  const lists = new Map((numbering?.in || []).filter(item => item.name === 'num').map(item => [item.at.numId, { kind: child(item, 'abstractNumId')?.at.val, first: new Map(item.in.filter(over => over.name === 'lvlOverride' && child(over, 'startOverride')).map(over => [Number(over.at.ilvl), Number(child(over, 'startOverride').at.val)])), fresh: true }]));
  function mark(props) {
    const list = lists.get(set(props, 'numPr', 'numId')?.at.val), depth = Number(set(props, 'numPr', 'ilvl')?.at.val || 0);
    if (!list) return '';
    const levels = (kinds.get(list.kind)?.in || []).filter(item => item.name === 'lvl'), level = n => levels.find(item => Number(item.at.ilvl) === n), here = level(depth);
    if (!here) return '';
    const kind = child(here, 'numFmt')?.at.val || 'decimal';
    if (kind === 'none') return '';
    if (kind === 'bullet') return `${'  '.repeat(depth)}- `;
    const now = counts.get(list.kind) || [];
    counts.set(list.kind, now);
    if (list.fresh) { list.fresh = false; for (const [n] of list.first) now[n] = undefined; }
    now[depth] = (now[depth] ?? (list.first.get(depth) ?? Number(child(here, 'start')?.at.val ?? 1)) - 1) + 1;
    now.length = depth + 1;
    return `${'  '.repeat(depth)}${(child(here, 'lvlText')?.at.val ?? `%${depth + 1}.`).replace(/%(\d)/g, (_, n) => counted(now[n - 1] ?? 1, child(level(n - 1), 'numFmt')?.at.val))} `;
  }
  let pictures = 0;
  const drawn = [];
  function run(node) {
    const props = child(node, 'rPr'), line = child(props, 'u');
    if (child(props, 'vanish')) return '';
    const text = node.in.map(inline).join('');
    // A gap to fill in is often drawn as underlined spaces.
    return line && line.at.val !== 'none' && text && !text.trim() ? '_'.repeat(Math.max(4, Math.min(20, text.length))) : text;
  }
  function inline(node) {
    switch (node.name) {
      case 't': return node.text || '';
      case 'tab': case 'ptab': return '\t';
      case 'br': case 'cr': return '\n';
      case 'noBreakHyphen': return '-';
      case 'r': return run(node);
      case 'oMath': return sum(node);
      case 'del': case 'moveFrom': case 'instrText': case 'delText': case 'Fallback': case 'pPr': case 'rPr': return '';
      case 'txbxContent': { const words = blocks(node); if (words) drawn.push(words); return ''; }
      case 'blip': case 'imagedata': pictures++; return '［圖片］';
      default: return node.in.map(inline).join('');
    }
  }
  function blocks(node) {
    const out = [];
    for (const item of node.in) {
      if (item.name === 'p') {
        const props = child(item, 'pPr'), level = heading(props), text = item.in.map(inline).join(''), sign = text.trim() ? mark(props) : '';
        if (text.trim()) out.push(`${level ? `${'#'.repeat(Math.min(level, 4))} ` : ''}${sign}${text.trim()}`);
        out.push(...drawn.splice(0));
      } else if (item.name === 'tbl') {
        const rows = item.in.filter(line => line.name === 'tr').map(line => line.in.flatMap(cell => (cell.name === 'sdt' ? child(cell, 'sdtContent')?.in || [] : [cell])).filter(cell => cell.name === 'tc').map(cell => { const merge = child(cell, 'tcPr', 'vMerge'); return merge && merge.at.val !== 'restart' ? '' : blocks(cell); }));
        if (rows.some(cells => cells.some(Boolean))) out.push('', table(rows), '');
      } else if (['sdt', 'sdtContent', 'ins', 'customXml', 'moveTo'].includes(item.name)) out.push(blocks(item));
    }
    return out.join('\n');
  }
  const text = blocks(body), top = [];
  // The school's name is often only in the header.
  for (const [, name] of await links(main)) if (/header\d*\.xml$/.test(name) && zip.file(name)) { const said = tidy(blocks(child(await part(name), 'hdr') || { in: [] })).replaceAll('［圖片］', '').trim(); if (said && !top.includes(said)) top.push(said); }
  return { kind: 'word', count: 0, pictures, text: `${top.length ? `（頁首：${top.join('；').replace(/\n/g, ' ')}）\n` : ''}${text}` };
}

// ---------------------------------------------------------------- PowerPoint
const spoken = node => all(node, 'p').map(line => line.in.map(item => (item.name === 'r' || (item.name === 'fld' && item.at.type !== 'slidenum') ? child(item, 't')?.text || '' : item.name === 'br' ? '\n' : all(item, 'oMath').map(sum).join(''))).join('')).filter(line => line.trim());
function chartOf(top) {
  const values = node => { const cache = child(node, 'numRef', 'numCache') || child(node, 'strRef', 'strCache') || child(node, 'numLit') || child(node, 'strLit') || child(node, 'multiLvlStrRef', 'multiLvlStrCache', 'lvl'), out = []; for (const point of (cache?.in || []).filter(item => item.name === 'pt')) out[Number(point.at.idx)] = child(point, 'v')?.text || ''; return out; };
  const series = all(top, 'ser').map(item => ({ name: values(child(item, 'tx') || { in: [] })[0] || '數值', labels: values(child(item, 'cat') || child(item, 'xVal') || { in: [] }), values: values(child(item, 'val') || child(item, 'yVal') || { in: [] }) }));
  const labels = series.reduce((most, item) => (item.labels.length > most.length ? item.labels : most), []), long = Math.min(200, Math.max(labels.length, ...series.map(item => item.values.length), 0));
  return long ? `圖表數據：\n${table([['項目', ...series.map(item => item.name)], ...Array.from({ length: long }, (_, i) => [labels[i] ?? i + 1, ...series.map(item => (item.values[i] === undefined || item.values[i] === '' ? '' : Number.isFinite(Number(item.values[i])) ? Math.round(Number(item.values[i]) * 1e4) / 1e4 : item.values[i]))])])}` : '';
}
async function slides(bytes) {
  const { part, links } = await open(bytes), main = 'ppt/presentation.xml', to = await links(main), list = (child(await part(main), 'presentation', 'sldIdLst')?.in || []).map(item => to.get(item.at['r:id'])).filter(Boolean);
  if (!list.length) refuse('EMPTY');
  let pictures = 0, size = 0;
  const out = [];
  for (const [i, name] of list.entries()) {
    if (size > MOST) break;
    const slide = child(await part(name), 'sld'), at = await links(name), words = [], titles = [];
    const visit = async node => {
      for (const item of node?.in || []) {
        if (item.name === 'Fallback') continue;
        if (item.name === 'sp') {
          const place = child(item, 'nvSpPr', 'nvPr', 'ph')?.at.type || '', lines = spoken(child(item, 'txBody'));
          if (['sldNum', 'dt', 'ftr'].includes(place) || !lines.length) continue;
          if (/^(?:ctrT|t)itle$/.test(place)) titles.push(lines.join(' ')); else words.push(lines.length > 1 ? lines.map(line => `- ${line}`).join('\n') : lines[0]);
        } else if (item.name === 'graphicFrame') {
          const grid = all(item, 'tbl')[0], chart = all(item, 'chart')[0]?.at['r:id'], art = all(item, 'relIds')[0]?.at['r:dm'];
          if (grid) words.push(table(grid.in.filter(line => line.name === 'tr').map(line => line.in.filter(cell => cell.name === 'tc').map(cell => (cell.at.vMerge || cell.at.hMerge ? '' : spoken(cell).join(' / '))))));
          if (chart && at.get(chart)) words.push(chartOf(await part(at.get(chart))));
          if (art && at.get(art)) words.push(all(await part(at.get(art)), 'pt').flatMap(spoken).map(line => `- ${line}`).join('\n'));
        } else if (item.name === 'pic') { pictures++; words.push('［圖片］'); } else await visit(item);
      }
    };
    await visit(child(slide, 'cSld', 'spTree'));
    const page = [...at.values()].find(item => /notesSlide\d+\.xml$/.test(item)), notes = page ? all(await part(page), 'sp').filter(item => child(item, 'nvSpPr', 'nvPr', 'ph')?.at.type === 'body').flatMap(item => spoken(child(item, 'txBody'))).join(' ') : '';
    const text = `【第 ${i + 1} 張${slide?.at.show === '0' ? '，已隱藏' : ''}】${titles.join(' ')}\n${words.filter(Boolean).join('\n')}${notes ? `\n（講者備忘：${notes}）` : ''}`;
    size += text.length; out.push(text);
  }
  return { kind: 'slides', count: list.length, pictures, text: out.join('\n\n'), more: out.length < list.length };
}

// ---------------------------------------------------------------- Excel
const two = n => String(n).padStart(2, '0');
function cellText(cell) {
  let { value } = cell;
  if (value && typeof value === 'object' && !(value instanceof Date)) value = 'sharedFormula' in value || 'formula' in value ? value.result ?? `=${cell.formula}` : 'richText' in value ? value.richText.map(item => item.text).join('') : 'hyperlink' in value ? (value.text?.richText?.map(item => item.text).join('') ?? value.text) : 'error' in value ? value.error : value;
  if (value === null || value === undefined) return '';
  if (value instanceof Date) { const day = `${value.getUTCFullYear()}-${two(value.getUTCMonth() + 1)}-${two(value.getUTCDate())}`, time = `${two(value.getUTCHours())}:${two(value.getUTCMinutes())}`; return value.getUTCFullYear() < 1901 ? time : time === '00:00' ? day : `${day} ${time}`; }
  if (typeof value === 'object') return value.error || '';
  if (typeof value === 'number') return /%/.test(cell.numFmt || '') ? `${Math.round(value * 1e4) / 100}%` : String(Math.round(value * 1e6) / 1e6);
  return typeof value === 'boolean' ? (value ? 'TRUE' : 'FALSE') : String(value);
}
async function sheets(bytes) {
  // Its size is looked at before all of it is unpacked.
  const { zip } = await open(bytes);
  if (Object.values(zip.files).reduce((sum, file) => sum + (/\.xml$/.test(file.name) ? file._data?.uncompressedSize || 0 : 0), 0) > UNPACKED / 2) refuse('TOO_LONG');
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(bytes).catch(() => refuse('BROKEN'));
  let size = 0, more = false;
  const out = [];
  for (const sheet of book.worksheets) {
    if (size > MOST) { more = true; break; }
    const rows = [];
    let wide = 0;
    sheet.eachRow((line, n) => {
      if (size > MOST) { more = true; return; }
      const cells = [];
      line.eachCell((cell, at) => { if (at <= 60 && !(cell.isMerged && cell.master !== cell)) cells[at - 1] = cellText(cell); });
      if (!cells.some(Boolean)) return;
      wide = Math.max(wide, cells.length); rows.push([n, ...cells]); size += cells.join('').length + cells.length * 3 + 8;
    });
    if (rows.length) out.push(`【工作表「${sheet.name}」${sheet.state === 'visible' ? '' : '（已隱藏）'}】\n${table([['行', ...Array.from({ length: wide }, (_, i) => sheet.getColumn(i + 1).letter)], ...rows.map(cells => Array.from({ length: wide + 1 }, (_, i) => cells[i] ?? ''))])}`);
  }
  return { kind: 'sheet', count: book.worksheets.length, pictures: 0, text: out.join('\n\n'), more };
}

// ---------------------------------------------------------------- PDF
/** The words of a page, line by line in the order they were written. A PDF has no fractions, only a number above another. */
function lines(items) {
  const bits = items.filter(item => item.str?.trim()).map(item => ({ text: item.str, x: item.transform[4], y: item.transform[5], wide: item.width, high: Math.hypot(item.transform[2], item.transform[3]) || item.height || 10 }));
  for (const [i, top] of bits.entries()) {
    if (top.gone || !/^\d{1,4}$/.test(top.text.trim())) continue;
    const under = bits.slice(i + 1, i + 6).find(low => !low.gone && /^\d{1,4}$/.test(low.text.trim()) && Math.abs(low.high - top.high) < top.high * 0.2 && top.y - low.y > top.high * 0.7 && top.y - low.y < top.high * 2 && Math.abs(top.x + top.wide / 2 - low.x - low.wide / 2) < top.high * 0.25);
    if (!under) continue;
    // Something stands between the two, beside them: that is what tells a fraction from a column of figures.
    const middle = (top.y + under.y) / 2, beside = bits.find(item => item !== top && item !== under && !item.gone && Math.abs(item.y - middle) < top.high * 0.55 && item.y < top.y - top.high * 0.2 && item.y > under.y + top.high * 0.2 && Math.min(Math.abs(item.x - top.x - top.wide), Math.abs(top.x - item.x - item.wide)) < top.high * 6);
    if (!beside) continue;
    under.gone = true;
    Object.assign(top, { text: `${top.text.trim()}/${under.text.trim()}`, x: Math.min(top.x, under.x), y: beside.y, wide: Math.max(top.wide, under.wide), whole: true });
  }
  const made = [];
  let last = null;
  for (const bit of bits.filter(item => !item.gone)) {
    const line = made.at(-1), cell = line?.at(-1), gap = last ? bit.x - last.x - last.wide : 0, near = last ? Math.max(bit.high, last.high) : 0;
    if (!last || Math.abs(bit.y - last.y) > near * 0.45 || gap < -near * 2) made.push([{ x: bit.x, end: bit.x + bit.wide, y: bit.y, high: bit.high, text: bit.text }]);
    else if (gap > near * 1.8) line.push({ x: bit.x, end: bit.x + bit.wide, text: bit.text });
    else {
      const apart = (gap > near * 0.18 || (bit.whole && /\d$/.test(last.text)) || (last.whole && /^\d/.test(bit.text))) && !/\s$/.test(cell.text) && !/^\s/.test(bit.text);
      cell.text += (apart ? ' ' : '') + bit.text; cell.end = bit.x + bit.wide;
    }
    last = bit;
  }
  const out = [];
  for (let i = 0; i < made.length;) {
    let end = i;
    // The foot of the page is no row of the table above it.
    while (end < made.length && made[end].length > 1 && (end === i || Math.abs(made[end - 1][0].y - made[end][0].y) < made[end][0].high * 3.5)) end++;
    if (end - i > 1) out.push(...grid(made.slice(i, end)));
    else out.push(made[end = i].map(cell => cell.text).join('　'));
    i = Math.max(end, i + 1);
  }
  return out.join('\n');
}
/** Lines with wide gaps, one below another. An empty cell would move the rest of its line one column over, so each is put under its own heading. */
function grid(rows) {
  const plain = rows.map(cells => cells.map(cell => cell.text).join('　')), widest = rows.reduce((most, cells) => (cells.length > most.length ? cells : most));
  if (rows.every(cells => cells.length === widest.length)) return [table(rows.map(cells => cells.map(cell => cell.text)))];
  const off = (cell, column) => Math.min(Math.abs(cell.x - column.x), Math.abs(cell.end - column.end), Math.abs(cell.x + cell.end - column.x - column.end) / 2);
  const filled = rows.map(cells => { const line = widest.map(() => ''); let before = -1; for (const cell of cells) { const at = widest.reduce((best, column, j) => (off(cell, column) < off(cell, widest[best]) ? j : best), 0); if (at <= before) return null; line[at] = cell.text; before = at; } return line; });
  return filled.every(Boolean) ? [table(filled)] : plain;
}
async function pdf(bytes) {
  const here = import.meta.dirname, doc = await getDocumentProxy(new Uint8Array(bytes), { cMapUrl: `${path.join(here, 'cmaps').replaceAll('\\', '/')}/`, cMapPacked: true, isEvalSupported: false, verbosity: 0 }).catch(error => { if (error?.name === 'PasswordException') refuse('LOCKED'); throw error; });
  const out = [];
  const bare = [];
  let size = 0;
  for (let n = 1; n <= doc.numPages && size <= MOST; n++) {
    const page = await doc.getPage(n), text = lines((await page.getTextContent()).items);
    page.cleanup();
    // Only a page number or the mark of a scanning app: the page is a photograph of paper.
    if (!text.replace(/(?:scanned (?:by|with) )?camscanner|掃描全能王|[\s\d\-–—/.]/gi, '')) bare.push(n);
    size += text.length; out.push(`【第 ${n} 頁】\n${text}`);
  }
  if (bare.length === out.length) refuse('SCANNED');
  return { kind: 'pdf', count: doc.numPages, pictures: 0, bare, text: out.join('\n\n'), more: out.length < doc.numPages };
}

async function read(given) {
  const bytes = Buffer.from(given), start = bytes.subarray(0, 1024).toString('latin1');
  let made;
  if (start.includes('%PDF-')) made = await pdf(bytes);
  else if (start.startsWith('\xD0\xCF\x11\xE0')) refuse(bytes.includes(Buffer.from('EncryptedPackage', 'utf16le')) ? 'LOCKED' : 'OLD');
  else if (start.startsWith('PK')) {
    const { zip } = await open(bytes);
    made = zip.file('word/document.xml') ? await word(bytes) : zip.file('ppt/presentation.xml') ? await slides(bytes) : zip.file('xl/workbook.xml') ? await sheets(bytes) : refuse('KIND');
  } else refuse('KIND');
  const text = tidy(made.text.replace(/[\u0000\u200b\ufeff]/g, '').toWellFormed());
  if (!text.replace(/【[^】]*】|［圖片］|[\s|\-#]/g, '')) refuse(made.pictures ? 'SCANNED' : 'EMPTY');
  const cut = text.length > MOST || Boolean(made.more);
  return { kind: made.kind, count: made.count, pictures: made.pictures, bare: made.bare || [], cut, text: text.length > MOST ? text.slice(0, MOST).replace(/\n[^\n]*$/, '') : text };
}

process.once('message', async bytes => {
  let answer;
  try { answer = { value: await read(bytes) }; } catch (error) { answer = { error: error?.code && /^[A-Z_]+$/.test(error.code) && !/^ERR_/.test(error.code) ? error.code : 'BROKEN', why: String(error?.message || error).slice(0, 200) }; }
  process.send(answer, () => process.exit(0));
});
process.on('disconnect', () => process.exit(0));
