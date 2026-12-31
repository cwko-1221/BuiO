const NS = 'http://www.w3.org/2000/svg';

// Hand-drawn single-stroke glyphs in a 32x50 writing cell (from original BuiO rescue pen).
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

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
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
  if (el.closest('defs, clipPath, mask')) return false;
  if (el.getAttribute('display') === 'none' || el.getAttribute('visibility') === 'hidden') return false;
  const op = el.getAttribute('opacity');
  if (op !== null && Number(op) === 0) return false;
  try {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
  } catch {}
  return true;
}

function createPencil(scale) {
  const g = svgEl('g', { class: 'rg-pencil', 'pointer-events': 'none', opacity: '0' });
  const inner = svgEl('g', { transform: `rotate(32) scale(${scale.toFixed(3)})` });
  // Graphite tip at (0,0), wood cone, iconic yellow body (#efab29), ferrule, pink eraser (#d66257)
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

export function animateStep(wrap) {
  if (!wrap || typeof window === 'undefined') return () => {};
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return () => {};

  const runningAnims = [];
  const pEl = wrap.querySelector('p');
  if (pEl && typeof pEl.animate === 'function') {
    runningAnims.push(pEl.animate(
      [{ clipPath: 'inset(0 100% 0 0)', opacity: 0.45 }, { clipPath: 'inset(0 0% 0 0)', opacity: 1 }],
      { duration: 1350, easing: 'ease-out', fill: 'both' }
    ));
  }
  const outEl = wrap.querySelector('output');
  if (outEl && typeof outEl.animate === 'function') {
    runningAnims.push(outEl.animate(
      [{ clipPath: 'inset(0 100% 0 0)', opacity: 0.5 }, { clipPath: 'inset(0 0% 0 0)', opacity: 1 }],
      { duration: 950, delay: 750, easing: 'ease-out', fill: 'both' }
    ));
  }
  const statusEl = wrap.querySelector('[role=status]:not(:empty)');
  if (statusEl && typeof statusEl.animate === 'function') {
    runningAnims.push(statusEl.animate(
      [{ opacity: 0, transform: 'translateY(3px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { duration: 240, easing: 'ease-out', fill: 'both' }
    ));
  }

  const svg = wrap.querySelector('.rg-controls svg');
  if (!svg) {
    return () => { for (const a of runningAnims) try { a.finish(); } catch {} };
  }
  const rectBox = svg.getBoundingClientRect?.();
  if (!rectBox || rectBox.width < 20 || rectBox.height < 16) {
    return () => { for (const a of runningAnims) try { a.finish(); } catch {} };
  }

  const vb = svg.viewBox?.baseVal;
  const vbW = vb && vb.width > 0 ? vb.width : 340;
  const pencilScale = Math.max(0.46, Math.min(0.84, vbW / 540));

  const cleanups = [];
  const tasks = [];
  let cursor = 0;

  const allNodes = [...svg.querySelectorAll('path, line, polyline, rect, circle, ellipse, polygon, text')].filter(isVisible);
  const shapeCount = allNodes.filter(el => /^(rect|circle|ellipse|polygon)$/i.test(el.tagName)).length;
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
      el.style.opacity = '0';
      let center = { x: vbW / 2, y: 40 };
      try {
        const b = el.getBBox();
        center = toSvgPoint(svg, el, b.x + b.width / 2, b.y + b.height / 2);
      } catch {}
      cleanups.push(() => { el.style.opacity = origOp; });
      return { el, origOp, center };
    });
    tasks.push({
      start: cursor,
      weight,
      apply(t) {
        const n = entries.length;
        let tip = null;
        for (let i = 0; i < n; i++) {
          const local = Math.max(0, Math.min(1, t * n - i + 0.6));
          entries[i].el.style.opacity = local >= 1 ? entries[i].origOp : String(local);
          if (local > 0 && local < 1) tip = entries[i].center;
        }
        return tip || entries[Math.min(n - 1, Math.floor(t * n))].center;
      },
      done() {
        for (const e of entries) e.el.style.opacity = e.origOp;
      }
    });
    cursor += weight;
  };

  for (const el of allNodes) {
    const tag = el.tagName.toLowerCase();

    if (tag === 'path' || tag === 'line' || tag === 'polyline') {
      flushGridBatch();
      let len = 0;
      try { len = el.getTotalLength(); } catch { continue; }
      if (!Number.isFinite(len) || len < 0.5) continue;
      const origDash = el.style.strokeDasharray;
      const origOff = el.style.strokeDashoffset;
      const origFillOp = el.style.fillOpacity;
      const hasFill = (el.getAttribute('fill') || '').toLowerCase() !== 'none' && el.getAttribute('fill') !== 'transparent';
      el.style.strokeDasharray = `${len} ${len + 2}`;
      el.style.strokeDashoffset = String(len);
      if (hasFill) el.style.fillOpacity = '0';
      const restore = () => {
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
      cursor += weight;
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
        el.style.strokeDasharray = `${len} ${len + 2}`;
        el.style.strokeDashoffset = String(len);
        el.style.fillOpacity = '0';
        const restore = () => {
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
        cursor += weight + 8;
      } else {
        const origOp = el.style.opacity;
        el.style.opacity = '0';
        const restore = () => { el.style.opacity = origOp; };
        cleanups.push(restore);
        const weight = Math.max(8, Math.min(18, (bbox.width + bbox.height) * 0.08));
        tasks.push({
          start: cursor,
          weight,
          apply(t) {
            el.style.opacity = String(t);
            return toSvgPoint(svg, el, bbox.x + bbox.width * t, bbox.y + bbox.height * 0.55);
          },
          done: restore
        });
        cursor += weight;
      }
      continue;
    }

    if (tag === 'text') {
      flushGridBatch();
      let bbox;
      try { bbox = el.getBBox(); } catch { continue; }
      if (!bbox || bbox.width < 0.5 || bbox.height < 0.5) continue;

      const inkChars = normalizeInk(el.textContent || '');
      if (inkChars && el.parentNode) {
        // Real handwritten pen strokes for digits & math operators!
        const origOp = el.style.opacity;
        el.style.opacity = '0';
        let strokeColor = el.getAttribute('fill');
        if (!strokeColor) {
          try { strokeColor = getComputedStyle(el).fill; } catch {}
        }
        strokeColor = strokeColor || '#153c4b';

        const ghostGroup = svgEl('g', { class: 'rg-ink-ghost', 'pointer-events': 'none' });
        const slotW = bbox.width / inkChars.length;
        const padY = bbox.height * 0.14;
        const drawH = Math.max(4, bbox.height - padY * 2);
        const drawW = Math.max(3, slotW * 0.84);
        const charScale = Math.min(drawW / 32, drawH / 50);

        const strokes = [];
        let subTotal = 0;
        inkChars.forEach((ch, idx) => {
          const ox = bbox.x + idx * slotW + (slotW - 32 * charScale) / 2;
          const oy = bbox.y + (bbox.height - 50 * charScale) / 2;
          const cg = svgEl('g', { transform: `translate(${ox.toFixed(2)},${oy.toFixed(2)}) scale(${charScale.toFixed(4)})` });
          for (const d of INK[ch]) {
            const p = svgEl('path', {
              d,
              fill: 'none',
              stroke: strokeColor,
              'stroke-width': '4.4',
              'stroke-linecap': 'round',
              'stroke-linejoin': 'round'
            });
            cg.append(p);
            strokes.push({ path: p, start: subTotal, len: 0 });
          }
          ghostGroup.append(cg);
        });
        el.parentNode.insertBefore(ghostGroup, el.nextSibling);

        for (const st of strokes) {
          try { st.len = Math.max(1, st.path.getTotalLength()); } catch { st.len = 20; }
          st.start = subTotal;
          subTotal += st.len + 5;
          st.path.setAttribute('stroke-dasharray', `${st.len} ${st.len + 2}`);
          st.path.setAttribute('stroke-dashoffset', String(st.len));
        }

        const restore = () => {
          el.style.opacity = origOp;
          ghostGroup.remove();
        };
        cleanups.push(restore);
        const weight = Math.max(18, Math.min(56, inkChars.length * 20));
        tasks.push({
          start: cursor,
          weight,
          apply(t) {
            const drawn = t * subTotal;
            let tip = null;
            for (const st of strokes) {
              const local = drawn - st.start;
              if (local <= 0) {
                st.path.setAttribute('stroke-dashoffset', String(st.len));
              } else if (local < st.len) {
                st.path.setAttribute('stroke-dashoffset', String(st.len - local));
                try {
                  const pt = st.path.getPointAtLength(local);
                  tip = toSvgPoint(svg, st.path, pt.x, pt.y);
                } catch {}
              } else {
                st.path.setAttribute('stroke-dashoffset', '0');
              }
            }
            if (t > 0.82) {
              const blend = (t - 0.82) / 0.18;
              el.style.opacity = String(blend);
              ghostGroup.setAttribute('opacity', String(1 - blend));
            }
            return tip || toSvgPoint(svg, el, bbox.x + bbox.width * t, bbox.y + bbox.height * 0.65);
          },
          done: restore
        });
        cursor += weight + 8;
      } else {
        // Smooth left-to-right handwritten clip reveal for Chinese/mixed labels
        const cid = 'rg-clip-' + (++clipSeq);
        const cp = svgEl('clipPath', { id: cid });
        const cr = svgEl('rect', {
          x: (bbox.x - 3).toFixed(1),
          y: (bbox.y - 4).toFixed(1),
          width: '0',
          height: (bbox.height + 8).toFixed(1)
        });
        cp.append(cr);
        ensureDefs().append(cp);
        const origClip = el.getAttribute('clip-path');
        el.setAttribute('clip-path', `url(#${cid})`);
        const restore = () => {
          if (origClip === null) el.removeAttribute('clip-path');
          else el.setAttribute('clip-path', origClip);
          cp.remove();
        };
        cleanups.push(restore);
        const weight = Math.max(14, Math.min(38, bbox.width * 0.2));
        tasks.push({
          start: cursor,
          weight,
          apply(t) {
            cr.setAttribute('width', ((bbox.width + 6) * t).toFixed(1));
            const bob = Math.sin(t * Math.PI * 5) * Math.min(2.2, bbox.height * 0.14);
            return toSvgPoint(svg, el, bbox.x + bbox.width * t, bbox.y + bbox.height * 0.72 + bob);
          },
          done: restore
        });
        cursor += weight + 7;
      }
    }
  }

  flushGridBatch();

  if (!tasks.length) {
    if (createdDefs) defs?.remove();
    return () => { for (const a of runningAnims) try { a.finish(); } catch {} };
  }

  const totalWeight = cursor;
  const duration = Math.max(5200, Math.min(10500, totalWeight * 30));
  const pencil = createPencil(pencilScale);
  svg.classList.add('rg-animating');
  svg.append(pencil);

  let frame = 0;
  let finished = false;
  let lastTip = null;
  const started = new Set();
  const completed = new Set();
  const t0 = performance.now() + 450;

  function cleanupAll() {
    if (finished) return;
    finished = true;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    pencil.remove();
    svg.classList.remove('rg-animating');
    for (const fn of cleanups) try { fn(); } catch {}
    if (createdDefs && defs && !defs.childNodes.length) defs.remove();
    for (const a of runningAnims) try { a.finish(); } catch {}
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
        started.add(i);
        const localT = Math.max(0, Math.min(1, (pos - task.start) / task.weight));
        tip = task.apply(localT);
      }
    }

    if (tip && Number.isFinite(tip.x) && Number.isFinite(tip.y)) {
      lastTip = tip;
      pencil.setAttribute('transform', `translate(${tip.x.toFixed(1)},${tip.y.toFixed(1)})`);
      pencil.setAttribute('opacity', progress > 0.96 ? String(Math.max(0, (1 - progress) / 0.04)) : '1');
    } else if (lastTip) {
      // Gentle pen-lift between strokes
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
