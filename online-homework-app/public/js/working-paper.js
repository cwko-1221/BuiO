// Per-question state lives only in createPlayer, separate from attempts and submissions.
export function paperMarkup(t) {
  const tools = ['pen', 'erase', 'undo', 'clear'].map(key =>
    '<button type="button" data-ink="' + key + '">' + t('paper.' + key) + '</button>');
  return '<details class="workpaper"><summary>' + t('workpaper') + '</summary>' +
    '<div class="paper-actions">' + tools.join('') + '</div>' +
    '<canvas width="1200" height="800" aria-label="' + t('workpaper') + '"></canvas><small>' +
    t('paper.note') + '</small></details>';
}

export function mountPaper(panel, state) {
  const canvas = panel.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  panel.open = state.open;
  panel.ontoggle = () => { if (panel.isConnected) state.open = panel.open; };
  let active = null, tool = 'pen', stroke;
  const button = key => panel.querySelector('[data-ink="' + key + '"]');
  const controls = () => {
    for (const name of ['pen', 'erase']) button(name).setAttribute('aria-pressed', String(tool === name));
    button('undo').disabled = !state.strokes.length;
    button('clear').disabled = !state.strokes.length || state.strokes.at(-1).tool === 'clear';
  };
  function draw(line, from = 0) {
    if (line.tool === 'clear') return ctx.clearRect(0, 0, canvas.width, canvas.height);
    const erase = line.tool === 'erase', points = line.points;
    ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
    ctx.strokeStyle = '#174469';
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.lineWidth = line.width;
    ctx.beginPath();
    ctx.moveTo(...points[from]);
    if (points.length === 1) ctx.lineTo(points[0][0] + 0.01, points[0][1]);
    for (let i = from + 1; i < points.length; i++) ctx.lineTo(...points[i]);
    ctx.stroke();
  }
  function replay() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const line of state.strokes) draw(line);
    controls();
  }
  panel.addEventListener('click', event => {
    event.stopPropagation();
    const key = event.target.closest('[data-ink]')?.dataset.ink;
    if (!key || active !== null) return;
    if (key === 'undo') state.strokes.pop();
    else if (key === 'clear') state.strokes.push({ tool: key });
    else tool = key;
    replay();
  });
  const point = (e, r) => [(e.clientX - r.left) * canvas.width / r.width, (e.clientY - r.top) * canvas.height / r.height];
  canvas.onpointerdown = e => {
    e.stopPropagation();
    if (e.button !== 0 || active !== null) return;
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    active = e.pointerId;
    canvas.setPointerCapture(active);
    stroke = { tool, width: (tool === 'pen' ? 2.6 : 24) * canvas.width / rect.width, points: [point(e, rect)] };
    state.strokes.push(stroke);
    state.open = true;
    draw(stroke);
    controls();
  };
  canvas.onpointermove = e => {
    if (e.pointerId !== active) return;
    const from = stroke.points.length - 1, rect = canvas.getBoundingClientRect();
    const samples = e.getCoalescedEvents?.();
    for (const pt of samples?.length ? samples : [e]) stroke.points.push(point(pt, rect));
    draw(stroke, from);
  };
  canvas.onpointercancel = canvas.onlostpointercapture = canvas.onpointerup = e => {
    if (e.pointerId === active) active = null;
  };
  replay();
}
