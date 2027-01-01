const NS = 'http://www.w3.org/2000/svg';

// Hand-drawn stroke paths in a 32x50 cell — used to guide the yellow pencil smoothly
// across digits and math symbols without swapping or rewriting fonts.
const INK = {
  0:['M21 3C-1 -2 -3 47 14 48S37 5 21 3'],
  1:['M6 14L18 3L14 47'],
  2:['M4 14C8 -4 36 0 26 18Q22 26 2 46L28 45'],
  3:['M5 9C24 -7 40 14 14 23C40 19 26 60 2 43'],
  4:['M19 2L2 32L30 31','M24 13L21 48'],
  5:['M29 3H9L5 23C37 5 33 59 3 44'],
  6:['M26 3C4 13 -6 52 16 48C34 44 32 14 6 26'],
  7:['M3 5L31 3Q13 31 10 48'],
  8:['M17 23C-9 9 22 -6 28 9C32 23 1 26 3 39C6 55 34 48 27 33L17 23'],
  9:['M26 20C9 36 -4 16 12 5C39 -7 23 38 9 48'],
  '+':['M2 25H30','M17 10L15 40'],
  '-':['M2 25H30'],
  '=':['M2 18H30','M2 32H30'],
  '×':['M4 12L28 38','M30 12L3 39'],
  '÷':['M16 10v1','M1 25H31','M16 39v1'],
  '?':['M4 12C7 -3 32 0 28 14C26 23 14 21 14 33','M13 46v1'],
  '<':['M29 9L3 25L27 39'],
  '≤':['M29 7L3 21L27 34','M3 44H28'],
  '>':['M3 9L29 25L5 39'],
  '.':['M12 46v1'],
  '/':['M29 2L2 49'],
  '%':['M29 2L2 49','M9 5a5 6 0 1 0 .1 0','M24 33a5 6 0 1 0 .1 0'],
  '(':['M23 0Q0 25 20 50'],
  ')':['M10 0Q32 25 9 50'],
  '[':['M24 1H9V49H24'],
  ']':['M9 1H24V49H9']
};

let clipSeq = 0;
const inkCache = new Map();

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

function getInkMetrics(ch) {
  if (inkCache.has(ch)) return inkCache.get(ch);
  const ds = INK[ch] || [];
  let total = 0;
  const parts = ds.map(d => {
    const p = svgEl('path', { d });
    let len = 20;
    try { len = Math.max(1, p.getTotalLength()); } catch {}
    const part = { path: p, len, start: total };
    total += len + 4;
    return part;
  });
  const entry = { parts, total: Math.max(1, total) };
  inkCache.set(ch, entry);
  return entry;
}

function toSvgPoint(svg, el, x, y) {
  try {
    const mEl = el.getCTM?.();
    const mSvg = svg.getCTM?.();
    if (mEl && mSvg) {
      const m = mSvg.inverse().multiply(mEl);
      return { x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f };
    }
  } catch {}
  return { x, y };
}

function isVisible(el) {
  if (el.closest('defs, clipPath, mask, .rg-pencil')) return false;
  if (el.getAttribute('display') === 'none' || el.getAttribute('visibility') === 'hidden') return false;
  const op = el.getAttribute('opacity');
  if (op !== null && Number(op) === 0) return false;
  try {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
  } catch {}
  return true;
}

function nodeKey(el) {
  const tag = el.tagName.toLowerCase();
  const a = n => el.getAttribute(n) || '';
  if (tag === 'text') return `t:${a('x')},${a('y')},${a('class')}:${(el.textContent || '').trim()}`;
  if (tag === 'line') return `l:${a('x1')},${a('y1')},${a('x2')},${a('y2')}:${a('stroke')}`;
  if (tag === 'path') return `p:${a('d')}:${a('fill')}:${a('stroke')}`;
  if (tag === 'rect') return `r:${a('x')},${a('y')},${a('width')},${a('height')}:${a('fill')}:${a('stroke')}`;
  if (tag === 'circle') return `c:${a('cx')},${a('cy')},${a('r')}:${a('fill')}:${a('stroke')}`;
  if (tag === 'ellipse') return `e:${a('cx')},${a('cy')},${a('rx')},${a('ry')}:${a('fill')}`;
  return `${tag}:${a('points')}:${a('fill')}:${a('stroke')}`;
}

export function snapshotSvg(wrap) {
  const svg = wrap?.querySelector?.('.rg-controls svg');
  if (!svg) return null;
  const map = new Map();
  const nodes = [...svg.querySelectorAll('path, line, polyline, rect, circle, ellipse, polygon, text')].filter(isVisible);
  for (const el of nodes) {
    const k = nodeKey(el);
    map.set(k, (map.get(k) || 0) + 1);
  }
  return map.size ? map : null;
}

function createPencil(scale) {
  const g = svgEl('g', { class: 'rg-pencil', 'pointer-events': 'none', opacity: '0' });
  const inner = svgEl('g', { transform: `rotate(32) scale(${scale.toFixed(3)})` });
  inner.append(
    svgEl('path', { d: 'M-5 -8 L5 -8 L0 0 Z', fill: '#f3d29b' }),
    svgEl('path', { d: 'M-2.2 -3.5 L2.2 -3.5 L0 0 Z', fill: '#4b3421' }),
    svgEl('rect', { x: -5, y: -33, width: 10, height: 25, rx: 1, fill: '#efab29', stroke: '#b87a10', 'stroke-width': 0.8 }),
    svgEl('line', { x1: -1.7, y1: -33, x2: -1.7, y2: -8, stroke: '#f8cb66', 'stroke-width': 1.2 }),
    svgEl('rect', { x: -5, y: -36.5, width: 10, height: 3.5, fill: '#d2d6da' }),
    svgEl('rect', { x: -5, y: -42.5, width: 10, height: 6, rx: 2, fill: '#d66257' })
  );
  g.append(inner);
  return g;
}

function normalizeInk(raw) {
  const s = raw.trim()
    .replace(/−/g, '-')
    .replace(/？/g, '?')
    .replace(/＝/g, '=')
    .replace(/＋/g, '+')
    .replace(/\s+/g, '');
  if (!s || s.length > 9) return null;
  const chars = [...s];
  return chars.every(ch => INK[ch]) ? chars : null;
}

export function animateStep(wrap, prevKeys = null) {
  if (!wrap || typeof window === 'undefined') return () => {};
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return () => {};

  const runningAnims = [];
  const styleCleanups = [];

  const pEl = wrap.querySelector('p .rg-say') || wrap.querySelector('p');
  if (pEl && typeof pEl.animate === 'function') {
    pEl.getAnimations?.().forEach(a => a.cancel());
    pEl.style.clipPath = 'inset(0 100% 0 0)';
    pEl.style.opacity = '0';
    const a = pEl.animate(
      [{ clipPath: 'inset(0 100% 0 0)', opacity: 0 }, { clipPath: 'inset(0 100% 0 0)', opacity: 1, offset: 0.02 }, { clipPath: 'inset(0 0% 0 0)', opacity: 1 }],
      { duration: 700, easing: 'ease-out', fill: 'both' }
    );
    const clearP = () => { pEl.style.clipPath = ''; pEl.style.opacity = ''; };
    a.onfinish = clearP;
    runningAnims.push(a);
    styleCleanups.push(clearP);
  }
  const outEl = wrap.querySelector('output');
  if (outEl && typeof outEl.animate === 'function') {
    outEl.getAnimations?.().forEach(a => a.cancel());
    outEl.style.clipPath = 'inset(0 100% 0 0)';
    outEl.style.opacity = '0';
    const a = outEl.animate(
      [{ clipPath: 'inset(0 100% 0 0)', opacity: 0 }, { clipPath: 'inset(0 100% 0 0)', opacity: 1, offset: 0.02 }, { clipPath: 'inset(0 0% 0 0)', opacity: 1 }],
      { duration: 680, delay: 260, easing: 'ease-out', fill: 'both' }
    );
    const clearOut = () => { outEl.style.clipPath = ''; outEl.style.opacity = ''; };
    a.onfinish = clearOut;
    runningAnims.push(a);
    styleCleanups.push(clearOut);
  }
  const statusEl = wrap.querySelector('[role=status]:not(:empty)');
  if (statusEl && typeof statusEl.animate === 'function') {
    runningAnims.push(statusEl.animate(
      [{ opacity: 0, transform: 'translateY(3px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { duration: 240, easing: 'ease-out', fill: 'both' }
    ));
  }

  const finishHtml = () => {
    for (const a of runningAnims) try { a.finish(); } catch {}
    for (const fn of styleCleanups) try { fn(); } catch {}
  };

  const svg = wrap.querySelector('.rg-controls svg');
  if (!svg) return finishHtml;
  const rectBox = svg.getBoundingClientRect?.();
  if (!rectBox || rectBox.width < 20 || rectBox.height < 16) return finishHtml;

  const vb = svg.viewBox?.baseVal;
  const vbW = vb && vb.width > 0 ? vb.width : 340;
  const pencilScale = Math.max(0.46, Math.min(0.84, vbW / 540));

  const cleanups = [];
  const tasks = [];
  let cursor = 0;

  const remainingPrev = prevKeys ? new Map(prevKeys) : null;
  const allNodes = [...svg.querySelectorAll('path, line, polyline, rect, circle, ellipse, polygon, text')].filter(isVisible);
  const newNodes = [];
  for (const el of allNodes) {
    if (remainingPrev) {
      const k = nodeKey(el);
      const cnt = remainingPrev.get(k) || 0;
      if (cnt > 0) {
        remainingPrev.set(k, cnt - 1);
        continue; // Already drawn on previous step — keep visible, never erase & rewrite!
      }
    }
    newNodes.push(el);
  }

  if (!newNodes.length) return finishHtml;

  const shapeCount = newNodes.filter(el => /^(rect|circle|ellipse|polygon)$/i.test(el.tagName)).length;
  const denseShapes = shapeCount > 24;

  let defs = svg.querySelector('defs');
  let createdDefs = false;
  const ensureDefs = () => {
    if (!defs) {
      defs = svgEl('defs');
      svg.prepend(defs);
      createdDefs = true;
    }
    return defs;
  };

  let gridBatch = [];
  const flushGridBatch = () => {
    if (!gridBatch.length) return;
    const batch = gridBatch;
    gridBatch = [];
    const weight = Math.min(48, 12 + batch.length * 0.35);
    const entries = batch.map(el => {
      const origOp = el.style.opacity;
      const origVis = el.style.visibility;
      el.style.opacity = '0';
      el.style.visibility = 'hidden';
      let center = { x: vbW / 2, y: 40 };
      try {
        const b = el.getBBox();
        center = toSvgPoint(svg, el, b.x + b.width / 2, b.y + b.height / 2);
      } catch {}
      cleanups.push(() => { el.style.opacity = origOp; el.style.visibility = origVis; });
      return { el, origOp, origVis, center };
    });
    tasks.push({
      start: cursor,
      weight,
      apply(t) {
        const n = entries.length;
        let tip = null;
        for (let i = 0; i < n; i++) {
          const local = Math.max(0, Math.min(1, t * n - i + 0.6));
          if (local > 0) entries[i].el.style.visibility = entries[i].origVis;
          entries[i].el.style.opacity = local >= 1 ? entries[i].origOp : String(local);
          if (local > 0 && local < 1) tip = entries[i].center;
        }
        return tip || entries[Math.min(n - 1, Math.floor(t * n))].center;
      },
      done() {
        for (const e of entries) { e.el.style.opacity = e.origOp; e.el.style.visibility = e.origVis; }
      }
    });
    cursor += weight + 4;
  };

  for (const el of newNodes) {
    const tag = el.tagName.toLowerCase();

    if (tag === 'path' || tag === 'line' || tag === 'polyline') {
      flushGridBatch();
      let len = 0;
      try { len = el.getTotalLength(); } catch { continue; }
      if (!Number.isFinite(len) || len < 0.5) continue;
      const origDash = el.style.strokeDasharray;
      const origOff = el.style.strokeDashoffset;
      const origFillOp = el.style.fillOpacity;
      const origVis = el.style.visibility;
      const hasFill = (el.getAttribute('fill') || '').toLowerCase() !== 'none' && el.getAttribute('fill') !== 'transparent';
      el.style.visibility = 'hidden';
      el.style.strokeDasharray = `${len} ${len + 2}`;
      el.style.strokeDashoffset = String(len);
      if (hasFill) el.style.fillOpacity = '0';
      const restore = () => {
        el.style.visibility = origVis;
        el.style.strokeDasharray = origDash;
        el.style.strokeDashoffset = origOff;
        if (hasFill) el.style.fillOpacity = origFillOp;
      };
      cleanups.push(restore);
      const weight = Math.max(12, Math.min(54, len * 0.24));
      tasks.push({
        start: cursor,
        weight,
        apply(t) {
          el.style.visibility = origVis;
          const cur = Math.max(0.01, len * t);
          el.style.strokeDashoffset = String(Math.max(0, len - cur));
          if (hasFill) el.style.fillOpacity = String(Math.max(0, (t - 0.35) / 0.65));
          try {
            const pt = el.getPointAtLength(Math.min(len, cur));
            return toSvgPoint(svg, el, pt.x, pt.y);
          } catch { return null; }
        },
        done: restore
      });
      cursor += weight + 4;
      continue;
    }

    if (tag === 'rect' || tag === 'circle' || tag === 'ellipse' || tag === 'polygon') {
      if (denseShapes) {
        gridBatch.push(el);
        continue;
      }
      flushGridBatch();
      let bbox;
      try { bbox = el.getBBox(); } catch { continue; }
      if (!bbox || (bbox.width < 0.5 && bbox.height < 0.5)) continue;
      let csStroke = 'none';
      try { csStroke = getComputedStyle(el).stroke; } catch {}
      const strokeAttr = el.getAttribute('stroke');
      const hasStroke = (strokeAttr && strokeAttr !== 'none') || (csStroke && csStroke !== 'none');
      let len = 0;
      if (hasStroke) {
        try { len = el.getTotalLength(); } catch { len = 0; }
      }
      if (hasStroke && Number.isFinite(len) && len >= 2) {
        const origDash = el.style.strokeDasharray;
        const origOff = el.style.strokeDashoffset;
        const origFillOp = el.style.fillOpacity;
        const origVis = el.style.visibility;
        el.style.visibility = 'hidden';
        el.style.strokeDasharray = `${len} ${len + 2}`;
        el.style.strokeDashoffset = String(len);
        el.style.fillOpacity = '0';
        const restore = () => {
          el.style.visibility = origVis;
          el.style.strokeDasharray = origDash;
          el.style.strokeDashoffset = origOff;
          el.style.fillOpacity = origFillOp;
        };
        cleanups.push(restore);
        const weight = Math.max(12, Math.min(34, len * 0.1));
        tasks.push({
          start: cursor,
          weight,
          apply(t) {
            el.style.visibility = origVis;
            const cur = Math.max(0.01, len * t);
            el.style.strokeDashoffset = String(Math.max(0, len - cur));
            el.style.fillOpacity = String(Math.max(0, (t - 0.35) / 0.65));
            try {
              const pt = el.getPointAtLength(Math.min(len, cur));
              return toSvgPoint(svg, el, pt.x, pt.y);
            } catch { return null; }
          },
          done: restore
        });
        cursor += weight + 6;
      } else {
        const origOp = el.style.opacity;
        const origVis = el.style.visibility;
        el.style.opacity = '0';
        el.style.visibility = 'hidden';
        const restore = () => { el.style.opacity = origOp; el.style.visibility = origVis; };
        cleanups.push(restore);
        const weight = Math.max(8, Math.min(18, (bbox.width + bbox.height) * 0.08));
        tasks.push({
          start: cursor,
          weight,
          apply(t) {
            el.style.visibility = origVis;
            el.style.opacity = String(t);
            return toSvgPoint(svg, el, bbox.x + bbox.width * t, bbox.y + bbox.height * 0.55);
          },
          done: restore
        });
        cursor += weight + 3;
      }
      continue;
    }

    if (tag === 'text') {
      flushGridBatch();
      let bbox;
      try { bbox = el.getBBox(); } catch { continue; }
      if (!bbox || bbox.width < 0.5 || bbox.height < 0.5) continue;

      // Strictly hide element via visibility:hidden BEFORE its turn so zero-area clipPath never flashes text!
      const cid = 'rg-clip-' + (++clipSeq);
      const cp = svgEl('clipPath', { id: cid });
      const inkChars = normalizeInk(el.textContent || '');
      const singleChar = inkChars && inkChars.length === 1;
      const cr = svgEl('rect', {
        x: (bbox.x - 3).toFixed(1),
        y: (bbox.y - 4).toFixed(1),
        width: singleChar ? (bbox.width + 6).toFixed(1) : '0.5',
        height: singleChar ? '0.5' : (bbox.height + 8).toFixed(1)
      });
      cp.append(cr);
      ensureDefs().append(cp);
      const origClip = el.getAttribute('clip-path');
      const origVis = el.style.visibility;
      el.style.visibility = 'hidden';
      el.setAttribute('clip-path', `url(#${cid})`);
      const restore = () => {
        el.style.visibility = origVis;
        if (origClip === null) el.removeAttribute('clip-path');
        else el.setAttribute('clip-path', origClip);
        cp.remove();
      };
      cleanups.push(restore);

      if (inkChars) {
        // Guide the yellow pencil along the true hand-drawn INK stroke curve while revealing crisp text!
        const slotW = bbox.width / inkChars.length;
        const padY = bbox.height * 0.14;
        const drawH = Math.max(4, bbox.height - padY * 2);
        const drawW = Math.max(3, slotW * 0.84);
        const charScale = Math.min(drawW / 32, drawH / 50);
        const charInfos = inkChars.map((ch, idx) => ({
          metrics: getInkMetrics(ch),
          ox: bbox.x + idx * slotW + (slotW - 32 * charScale) / 2,
          oy: bbox.y + (bbox.height - 50 * charScale) / 2
        }));
        const weight = Math.max(16, Math.min(52, inkChars.length * 18));
        tasks.push({
          start: cursor,
          weight,
          apply(t) {
            el.style.visibility = origVis;
            if (singleChar) cr.setAttribute('height', Math.max(0.5, (bbox.height + 8) * Math.min(1, t * 1.08)).toFixed(1));
            else cr.setAttribute('width', Math.max(0.5, (bbox.width + 6) * t).toFixed(1));

            const scaledIdx = t * charInfos.length;
            const ci = Math.min(charInfos.length - 1, Math.floor(scaledIdx));
            const localFrac = Math.min(1, Math.max(0, scaledIdx - ci));
            const info = charInfos[ci];
            const dist = localFrac * info.metrics.total;
            for (const part of info.metrics.parts) {
              if (dist <= part.start + part.len || part === info.metrics.parts.at(-1)) {
                const along = Math.max(0, Math.min(part.len, dist - part.start));
                try {
                  const pt = part.path.getPointAtLength(along);
                  return toSvgPoint(svg, el, info.ox + pt.x * charScale, info.oy + pt.y * charScale);
                } catch {}
              }
            }
            return toSvgPoint(svg, el, bbox.x + bbox.width * t, bbox.y + bbox.height * 0.65);
          },
          done: restore
        });
        cursor += weight + 6;
      } else {
        const weight = Math.max(14, Math.min(38, bbox.width * 0.2));
        tasks.push({
          start: cursor,
          weight,
          apply(t) {
            el.style.visibility = origVis;
            cr.setAttribute('width', Math.max(0.5, (bbox.width + 6) * t).toFixed(1));
            const bob = Math.sin(t * Math.PI * 5) * Math.min(2.2, bbox.height * 0.14);
            return toSvgPoint(svg, el, bbox.x + bbox.width * t, bbox.y + bbox.height * 0.72 + bob);
          },
          done: restore
        });
        cursor += weight + 5;
      }
    }
  }

  flushGridBatch();

  if (!tasks.length) {
    if (createdDefs) defs?.remove();
    return finishHtml;
  }

  const totalWeight = cursor;
  const incremental = !!prevKeys;
  const duration = incremental
    ? Math.max(1300, Math.min(5400, totalWeight * 28))
    : Math.max(4600, Math.min(9800, totalWeight * 28));
  const pencil = createPencil(pencilScale);
  svg.classList.add('rg-animating');
  svg.append(pencil);

  let frame = 0;
  let finished = false;
  let lastTip = null;
  const completed = new Set();
  const t0 = performance.now() + (incremental ? 200 : 380);

  function cleanupAll() {
    if (finished) return;
    finished = true;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    pencil.remove();
    svg.classList.remove('rg-animating');
    for (const fn of cleanups) try { fn(); } catch {}
    if (createdDefs && defs && !defs.childNodes.length) defs.remove();
    finishHtml();
  }

  function tick(now) {
    if (finished) return;
    const elapsed = now - t0;
    if (elapsed < 0) {
      frame = requestAnimationFrame(tick);
      return;
    }
    const progress = Math.min(1, elapsed / duration);
    const pos = progress * totalWeight;
    let tip = null;

    for (let i = 0; i < tasks.length; i++) {
      const task = tasks[i];
      if (pos >= task.start + task.weight) {
        if (!completed.has(i)) {
          task.done();
          completed.add(i);
        }
      } else if (pos >= task.start) {
        const localT = Math.max(0, Math.min(1, (pos - task.start) / task.weight));
        tip = task.apply(localT);
      }
    }

    if (tip && Number.isFinite(tip.x) && Number.isFinite(tip.y)) {
      lastTip = tip;
      pencil.setAttribute('transform', `translate(${tip.x.toFixed(1)},${tip.y.toFixed(1)})`);
      pencil.setAttribute('opacity', progress > 0.96 ? String(Math.max(0, (1 - progress) / 0.04)) : '1');
    } else if (lastTip) {
      pencil.setAttribute('transform', `translate(${(lastTip.x + 2.5).toFixed(1)},${(lastTip.y - 3.5).toFixed(1)})`);
    }

    if (progress >= 1) {
      cleanupAll();
    } else {
      frame = requestAnimationFrame(tick);
    }
  }

  frame = requestAnimationFrame(tick);
  return cleanupAll;
}
