// Turns the AI's Markdown into HTML. Everything is escaped first, so what the AI or
// a pasted text contains can only ever be shown, never run.
const esc = value => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

// The AI is asked not to use LaTeX. When it does, the usual signs become plain text.
const SIGNS = { times: '×', div: '÷', cdot: '·', pm: '±', le: '≤', leq: '≤', ge: '≥', geq: '≥', neq: '≠', approx: '≈', degree: '°', circ: '°', angle: '∠', triangle: '△', pi: 'π', rightarrow: '→', to: '→', ldots: '…', dots: '…', quad: ' ', '%': '%', ',': ' ' };
function plainMath(tex) {
  return tex.replace(/\\(?:text|mathrm|mathbf)\{([^{}]*)\}/g, '$1').replace(/(\d)\s*\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, '$1 $2/$3').replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, '$1/$2')
    .replace(/\\sqrt\{([^{}]*)\}/g, '√$1').replace(/\^\{?\\circ\}?/g, '°').replace(/\\([a-zA-Z]+|[%,])/g, (all, name) => SIGNS[name] ?? '').replace(/\^\{?2\}?/g, '²').replace(/\^\{?3\}?/g, '³').replace(/[{}]/g, '').replace(/ {2,}/g, ' ').trim();
}
const withoutMath = text => text.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => plainMath(tex)).replace(/\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)/g, (_, a, b) => plainMath(a ?? b))
  .replace(/\$([^$\n]*(?:\\[a-zA-Z]+|\^)[^$\n]*)\$/g, (_, tex) => plainMath(tex))
  // $3/4$, but not the prices in 「由 $3 至 $5」.
  .replace(/\$(\d[\d\s+\-−×÷*/=.()]*)\$(?!\d)/g, '$1');

function inline(raw) {
  const kept = [];
  const keep = html => `\u0001${kept.push(html) - 1}\u0001`;
  let text = raw.replace(/\u0001/g, '').replace(/`([^`\n]+)`/g, (_, code) => keep(`<code>${esc(code)}</code>`));
  text = esc(text).replace(/&lt;br\s*\/?&gt;/gi, '<br>')
    .replace(/!?\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => keep(`<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`))
    .replace(/\*\*\*([^*\n]+)\*\*\*/g, '<strong><em>$1</em></strong>').replace(/\*\*(?=\S)([^\n]*?\S)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*(?=[^\s*])([^*\n]*[^\s*])\*(?![*\w])/g, '$1<em>$2</em>').replace(/~~([^~\n]+)~~/g, '<del>$1</del>')
    .replace(/\\([*_#`~|.\-[\]()])/g, '$1');
  return text.replace(/\u0001(\d+)\u0001/g, (_, i) => kept[i]);
}

const ITEM = /^(\s*)(?:([-*+•])|(\d{1,3})[.)、])\s+(.*)$/;
const width = space => space.replace(/\t/g, '    ').length;
const cells = row => row.trim().replace(/^\||\|$/g, '').replace(/\\\|/g, "\u0002").split("|").map(cell => cell.trim().replace(/\u0002/g, "|"));

function list(rows) {
  // Each row: { depth, ordered, start, text }. Deeper rows belong to the one above.
  let html = '';
  for (let i = 0; i < rows.length;) {
    const { depth, ordered, start } = rows[i];
    let items = '';
    while (i < rows.length && rows[i].depth <= depth && rows[i].ordered === ordered) {
      const text = rows[i++].text, inner = [];
      while (i < rows.length && rows[i].depth > depth) inner.push(rows[i++]);
      const box = /^\[([ xX])\]\s+/.exec(text);
      items += `<li>${box ? `${box[1] === ' ' ? '☐' : '☑'} ` : ''}${inline(box ? text.slice(box[0].length) : text)}${inner.length ? list(inner) : ''}</li>`;
    }
    html += ordered ? `<ol${start > 1 ? ` start="${start}"` : ''}>${items}</ol>` : `<ul>${items}</ul>`;
  }
  return html;
}

/** `page(code, done)` may show a whole web page the AI wrote in place of its code. */
export function render(source, page) {
  const rows = String(source ?? '').replace(/\r\n?/g, '\n').split('\n');
  let html = '', words = [];
  const flush = () => { if (words.length) html += `<p>${words.map(inline).join('<br>')}</p>`; words = []; };
  for (let i = 0; i < rows.length; i++) {
    const fence = /^\s*(```|~~~)\s*(\w*)/.exec(rows[i]);
    if (fence) {
      flush();
      const code = [];
      while (++i < rows.length && !rows[i].trim().startsWith(fence[1])) code.push(rows[i]);
      const whole = code.join('\n');
      html += page && (/^html?$/i.test(fence[2]) || /^\s*<(?:!doctype html|html)\b/i.test(whole)) ? page(whole, i < rows.length) : `<pre><code>${esc(whole)}</code></pre>`;
      continue;
    }
    const row = withoutMath(rows[i]);
    if (!row.trim()) { flush(); continue; }
    const head = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*$/.exec(row);
    if (head) { flush(); const level = Math.min(4, head[1].length + 1); html += `<h${level}>${inline(head[2])}</h${level}>`; continue; }
    if (/^\s*([-*_])(?:\s*\1){2,}\s*$/.test(row)) { flush(); html += '<hr>'; continue; }
    if (row.includes('|') && /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/.test(rows[i + 1] || '') && (rows[i + 1].includes('|'))) {
      flush();
      const top = cells(row);
      let body = '';
      for (i += 2; i < rows.length && rows[i].includes('|') && rows[i].trim(); i++) { const line = cells(withoutMath(rows[i])); body += `<tr>${top.map((_, at) => `<td>${inline(line[at] || '')}</td>`).join('')}</tr>`; }
      i--;
      html += `<div class="table"><table><thead><tr>${top.map(cell => `<th>${inline(cell)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
      continue;
    }
    if (/^\s*>/.test(row)) {
      flush();
      const quote = [];
      for (; i < rows.length && /^\s*>/.test(rows[i]); i++) quote.push(rows[i].replace(/^\s*>\s?/, ''));
      i--;
      html += `<blockquote>${render(quote.join('\n'))}</blockquote>`;
      continue;
    }
    if (ITEM.test(row)) {
      flush();
      const items = [];
      for (; i < rows.length; i++) {
        const item = ITEM.exec(withoutMath(rows[i]));
        if (item) items.push({ depth: width(item[1]), ordered: Boolean(item[3]), start: Number(item[3]) || 1, text: item[4] });
        // A blank line inside a list does not end it when the list goes on.
        else if (!rows[i].trim()) { const next = rows[i + 1] || ''; if (!ITEM.test(next) && !/^\s{2,}\S/.test(next)) break; }
        else if (/^\s{2,}\S/.test(rows[i]) && !/^\s*(```|~~~)/.test(rows[i])) items[items.length - 1].text += `<br>${withoutMath(rows[i]).trim()}`;
        else break;
      }
      i--;
      // An item one space out of line is still the same level.
      const levels = [];
      for (const item of items) { while (levels.length && item.depth < levels[levels.length - 1] - 1) levels.pop(); if (!levels.length || item.depth > levels[levels.length - 1] + 1) levels.push(item.depth); item.depth = levels.length; }
      html += list(items);
      continue;
    }
    words.push(row.trim());
  }
  flush();
  return html;
}
