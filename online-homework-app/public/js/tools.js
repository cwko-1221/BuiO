// The maths tools: a clock to set, a number line to mark, a shape to colour and a
// chart to read or draw. Each is a picture made from the question and the answer so
// far, and each can be worked by dragging, by tapping or with the buttons below it.
import { instrument } from './instruments.js';
import { core, t, esc } from './common.js';

const turn = (angle, length, x = 120, y = 120) => [x + Math.sin(angle * Math.PI / 180) * length, y - Math.cos(angle * Math.PI / 180) * length].map(n => n.toFixed(1));
const step = question => question.time % 5 ? 1 : 5;

function clockSvg(time, live, blank) {
  const hand = (angle, length, width, name) => { const [x, y] = turn(angle, length); return `<line data-guide="${name}" x1="120" y1="120" x2="${x}" y2="${y}" stroke="${name === 'hour' ? '#162033' : '#0b7276'}" stroke-width="${width}" stroke-linecap="round"/>`; };
  const ticks = Array.from({ length: 60 }, (_, i) => { const [x1, y1] = turn(i * 6, 110), [x2, y2] = turn(i * 6, i % 5 ? 105 : 99); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#51606f" stroke-width="${i % 5 ? 1.2 : 2.6}"/>`; }).join('');
  const numbers = Array.from({ length: 12 }, (_, i) => { const [x, y] = turn((i + 1) * 30, 84); return `<text x="${x}" y="${y}" dy=".35em">${i + 1}</text>`; }).join('');
  return `<svg class="mathtool round ${live ? 'live' : ''}" viewBox="0 0 240 240" ${live ? 'data-tool="clock"' : ''} role="img" aria-label="${esc(t('tool.clock'))}"><circle cx="120" cy="120" r="115" fill="#fff" stroke="#162033" stroke-width="5"/>${ticks}<g font-size="20" font-weight="700" text-anchor="middle" fill="#162033">${numbers}</g>${blank ? '' : hand(time / 2, 54, 8, 'hour') + hand((time % 60) * 6, 82, 5, 'minute')}<circle cx="120" cy="120" r="6" fill="#162033"/></svg>`;
}
function lineSvg(question, chosen, right, live) {
  const ticks = core.lineTicks(question), n = ticks.length - 1;
  if (n < 1) return '';
  const x = i => 26 + 388 * i / n, fraction = /\//.test(`${question.answer}${question.from}${question.to}`);
  const labels = ticks.map(tick => core.showNumber(tick, fraction));
  // Labels that would touch are left out evenly.
  const every = Math.ceil(Math.max(...labels.map(text => text.length)) * 9.5 / (388 / n));
  const flag = (i, color) => `<path d="M${x(i)} 46l-10 -18a11 11 0 1 1 20 0z" fill="${color}" stroke="#fff" stroke-width="1.5"/>`;
  return `<svg class="mathtool ${live ? 'live' : ''}" data-parts="${n}" viewBox="0 0 440 92" ${live ? 'data-tool="line"' : ''} role="img" aria-label="${esc(t('tool.line'))}"><path d="M10 50H430M10 50l9-6M10 50l9 6M430 50l-9-6M430 50l-9 6" stroke="#162033" stroke-width="2.5" fill="none"/>
    ${ticks.map((_, i) => `<line x1="${x(i)}" y1="42" x2="${x(i)}" y2="58" stroke="#162033" stroke-width="2.5"/>${i === 0 || i === n || (!question.ends && i % every === 0 && n - i >= every) ? `<text x="${x(i)}" y="78" font-size="16" text-anchor="middle" fill="#162033">${labels[i]}</text>` : ''}`).join('')}
    ${right !== undefined && right !== chosen ? flag(right, '#16855b') : ''}${Number.isInteger(chosen) ? flag(chosen, right === undefined ? '#2f6fd0' : right === chosen ? '#16855b' : '#c0392b') : ''}</svg>`;
}
function shapeSvg(question, chosen, live) {
  const { parts } = question, on = new Set(chosen || []);
  const attributes = i => `fill="${on.has(i) ? '#f0a63c' : '#fff'}" stroke="#162033" stroke-width="2" ${live ? `data-part="${i}" tabindex="0" role="button" aria-pressed="${on.has(i)}" aria-label="${i + 1} / ${parts}"` : ''}`;
  if (question.shape === 'circle') {
    const slice = i => { const [x1, y1] = turn(360 * i / parts, 108), [x2, y2] = turn(360 * (i + 1) / parts, 108); return `<path d="M120 120L${x1} ${y1}A108 108 0 ${parts < 2 ? 1 : 0} 1 ${x2} ${y2}Z" ${attributes(i)}/>`; };
    return `<svg class="mathtool round ${live ? 'live tap' : ''}" viewBox="0 0 240 240" role="group" aria-label="${esc(t('tool.fraction'))}">${Array.from({ length: parts }, (_, i) => slice(i)).join('')}</svg>`;
  }
  const rows = parts > 12 && parts % 2 === 0 ? 2 : 1, across = parts / rows, wide = 420 / across, high = rows === 2 ? 60 : 84;
  return `<svg class="mathtool ${live ? 'live tap' : ''}" viewBox="0 0 440 ${rows * high + 20}" role="group" aria-label="${esc(t('tool.fraction'))}">${Array.from({ length: parts }, (_, i) => `<rect x="${10 + wide * (i % across)}" y="${10 + high * Math.floor(i / across)}" width="${wide}" height="${high}" ${attributes(i)}/>`).join('')}</svg>`;
}
const PLOT = { left: 48, top: 34, height: 190 };
function chartSvg(question, values, right, live) {
  const {chartKind:kind,bars}=question;
  const colors=['#147974','#cb5028','#375baf','#875397','#ae7415','#9b3450','#377f39','#455366'];
  if(kind==='pie'||kind==='icons'){
    let angle=-Math.PI/2;
    const pt=a=>[134+106*Math.cos(a),153+106*Math.sin(a)].join(' ');
    const row=210/bars.length;
    const marks=bars.map(({name,value},i)=>{
      const y=46+row*(i+.5),color=colors[i];
      if(kind==='icons')return `<text data-category="${i}" x="88" y="${y+5}" text-anchor="end" font-size="15">${esc(name)}</text>`+
        Array.from({length:Math.min(20,value)},(_,j)=>`<circle data-icon="${i}" cx="${103+16*j}" cy="${y}" r="6" fill="${color}"/>`).join('');
      const start=angle;
      angle+=value*Math.PI/50;
      return `<path data-sector="${i}" d="M134 153 L${pt(start)} A106 106 0 ${value>50?1:0} 1 ${pt(angle)} Z" fill="${color}" stroke="white" stroke-width="2"/>
      <rect x="262" y="${y-9}" width="18" height="18" rx="4" fill="${color}"/>
      <text data-category="${i}" x="288" y="${y+6}" font-size="16">${esc(name)}</text><text x="430" y="${y+6}" font-size="17" text-anchor="end">${i===bars.length-1?'?':value}%</text>`;
    }).join('');
    return `<svg class="mathtool" data-chart="${kind}" viewBox="0 0 440 280" role="img" aria-label="${esc(question.title)}"><text x="220" y="24" text-anchor="middle" font-weight="700" font-size="${Math.min(18,Math.floor(410/Math.max(1,question.title.length)))}">${esc(question.title)}</text>${marks}${kind==='icons'?'<text data-axis="legend" x="220" y="267" text-anchor="middle" font-size="16">● = 1</text>':''}</svg>`;
  }
  const top = core.chartTop(question), n = question.bars.length, wide = 380 / n, lines = Math.round(top / question.step), y = value => PLOT.top + PLOT.height * (1 - value / top);
  const every = Math.ceil(lines / 10);
  const color = i => kind==='grouped'?(i%2?'#c85826':'#187578'):right ? right[i] ? '#23946a' : '#c0392b' : '#3f86c9';
  return `<svg data-chart="${kind||'bar'}" class="mathtool ${live ? 'live' : ''}" viewBox="0 0 440 268" ${live ? 'data-tool="chart"' : ''} role="img" aria-label="${esc(question.title || t('tool.chart'))}"><text x="236" y="20" font-size="${Math.min(17,Math.floor(385/Math.max(1,question.title.length)))}" font-weight="700" text-anchor="middle" fill="#162033">${esc(question.title)}</text>
    ${Array.from({ length: lines + 1 }, (_, i) => `<line x1="${PLOT.left}" x2="430" y1="${y(i * question.step)}" y2="${y(i * question.step)}" stroke="${i ? '#d5dde6' : '#162033'}" stroke-width="${i ? 1 : 2.5}"/>${i % every ? '' : `<text data-axis="${i}" x="${PLOT.left - 7}" y="${y(i * question.step)}" dy=".35em" font-size="14" text-anchor="end" fill="#3b475c">${i * question.step}</text>`}`).join('')}<line x1="${PLOT.left}" x2="${PLOT.left}" y1="${PLOT.top - 8}" y2="${PLOT.top + PLOT.height}" stroke="#162033" stroke-width="2.5"/>
    ${kind==='trend'?`<polyline points="${values.map((v,i)=>(PLOT.left+wide*(i+.5))+','+y(v)).join(' ')}" stroke="#147974" stroke-width="4" fill="none"/>`:''}
    ${question.bars.map((bar, i) => { const value = values[i] || 0, x = PLOT.left + wide * i + wide * (kind==='grouped'?(i%2 ? .05 : .31):.18); const name = [...bar.name], small = name.reduce((sum, char) => sum + (char > '\u00ff' ? 15 : 8), 0) > wide - 4;
      return `${right && !right[i] ? `<rect x="${x}" y="${y(bar.value)}" width="${wide * 0.64}" height="${y(0) - y(bar.value)}" fill="none" stroke="#16855b" stroke-width="2.5" stroke-dasharray="6 4"/>` : ''}${kind==='trend'?`<circle data-dot="${i}" cx="${x+wide*.32}" cy="${y(value)}" r="6" fill="#147974"/>`:`<rect x="${x}" y="${y(value)}" width="${wide * 0.64}" height="${y(0) - y(value)}" fill="${color(i)}" rx="2"/>`}${live ? `<rect x="${x - 2}" y="${y(value) - 5}" width="${wide * 0.64 + 4}" height="10" rx="5" fill="#0b4f7a"/>` : ''}<text data-category="${i}" x="${x + wide * 0.32}" y="${PLOT.top + PLOT.height + 20}" font-size="${small ? 11 : 15}" text-anchor="middle" fill="#162033">${kind==='grouped'?esc(bar.name.split('·')[0])+'<tspan x="'+(x+wide*.32)+'" dy="16">'+esc(bar.name.split('·')[1]||'')+'</tspan>':esc(bar.name)}</text>`; }).join('')}
    ${question.unit ? `<text x="${PLOT.left - 40}" y="20" font-size="13" fill="#3b475c">${esc(question.unit)}</text>` : ''}</svg>`;
}
// Bars move a whole step at a time, or in smaller ones when an answer needs it.
const barStep = question => { const fits = size => Number.isInteger(size) && question.bars.every(bar => bar.value % size === 0); return [question.step, question.step / 2, question.step / 5, question.step / 10].find(fits) || 1; };

const adjust = (name, label) => `<span class="adjust"><button type="button" data-adjust="${name}" data-by="-1" aria-label="${esc(label)} −">−</button><b>${esc(label)}</b><button type="button" data-adjust="${name}" data-by="1" aria-label="${esc(label)} ＋">＋</button></span>`;
export const typed = question => question.tool !== 'line' && question.mode === 'read';
// The clock never starts at the answer.
export const startTool = question => typed(question) ? '' : question.tool === 'clock' ? question.time === 0 ? 180 : 0 : question.tool === 'fraction' ? [] : question.tool === 'chart' ? question.bars.map(() => 0) : null;

// "live" can be worked; "right" also shows what was right; with neither it is a picture.
// "blank" leaves out the hands of a clock that is to be drawn on paper.
export function toolSvg(question, value, { live = false, right = false, blank = false } = {}) {
  if(question.tool==='polygon'){
    const points=Array.from({length:question.sides},(_,i)=>{
      const a=2*Math.PI*i/question.sides-.9;
      return [220+134*Math.cos(a),137+116*Math.sin(a)].join(',');
    });
    return `<svg class="mathtool" viewBox="0 0 440 270" role="img" aria-label="${t('tool.polygon')}"><circle data-first-vertex cx="${points[0].split(',')[0]}" cy="${points[0].split(',')[1]}" r="6" fill="transparent"/><polygon points="${points.join(' ')}" fill="#d7f3ed" stroke="#0b706d" stroke-width="5" stroke-linejoin="round"/></svg>`;
  }
  if (Object.hasOwn(core.UNIT_TASKS,question.tool)) {
    const {major,minor,tool} = question;
    const task=core.unitTask(tool,major,minor);
    if (!task) return '';
    const {large,small,mixed}=core.UNIT_TASKS[tool];
    const x=mixed?112:220;
    const card=(cx,y,text,ink,bg)=>`<rect x="${cx-87}" y="${y-31}" width="174" height="62" rx="14" fill="${bg}" stroke="${ink}" stroke-width="2"/>
      <text x="${cx}" y="${y}" dy=".35em" text-anchor="middle" font-size="${text.length>9?22:27}" font-weight="700" fill="${ink}">${text}</text>`;
    const big=(y,text)=>card(x,y,text,'#08635f','#dcf5eb');
    const little=y=>card(328,y,minor+' '+small,'#954511','#fff1d4');
    const plus=y=>`<path d="M210 ${y}h20m-10 -10v20" stroke="#35495a" stroke-width="4" stroke-linecap="round"/>`;
    const down=cx=>`<path d="M${cx} 81v30m-9 -9l9 9 9 -9" fill="none" stroke="#12645e" stroke-width="4" stroke-linecap="round"/>`;
    const reveal=(from,html)=>`<g data-unit-stage="${from}" display="none" aria-hidden="true">${html}</g>`;
    return `<svg class="mathtool" viewBox="0 0 440 88" data-major="${task.major}" data-minor="${task.minor}" role="img" aria-label="${esc(task.prompt)}">
      ${big(42,task.major+' '+large)}${mixed?plus(42)+little(42):''}
      ${reveal(1,'<rect x="'+(x-94)+'" y="4" width="188" height="76" rx="20" stroke="#ee842b" fill="none" stroke-width="4"/>')}
      ${reveal(2,down(x)+big(153,(mixed?Number(task.answer)-minor:'?')+' '+small))}
      ${mixed?reveal(3,down(328)+little(153)+plus(153)):''}</svg>`;
  }
  if (Object.hasOwn(core.DIAGRAMS,question.tool)) return instrument(question,core.DIAGRAMS[question.tool],esc(t('tool.'+question.tool)));
  if (question.tool === 'clock') return clockSvg(question.mode === 'read' ? Math.max(0, question.time) : value ?? 0, live && question.mode !== 'read', blank && question.mode !== 'read');
  if (question.tool === 'line') return lineSvg(question, value, right ? core.lineAnswer(question) : undefined, live);
  if (question.tool === 'fraction') return shapeSvg(question, value, live);
  if (question.mode === 'read') return chartSvg(question, question.bars.map(bar => bar.value));
  return chartSvg(question, value || [], right ? core.partsRight(question, value) : null, live);
}
// The table a chart is drawn from.
export const toolData = question => question.tool === 'chart' && question.mode === 'draw' ? `<div class="tablebox data"><table><tr>${question.bars.map(bar => `<th>${esc(bar.name)}</th>`).join('')}</tr><tr>${question.bars.map(bar => `<td>${bar.value}</td>`).join('')}</tr></table></div>` : '';
export const toolButtons = question => typed(question) || question.tool === 'fraction' ? '' : `<div class="adjusts">${question.tool === 'clock' ? adjust('hour', t('hourHand')) + adjust('minute', t('minuteHand')) : question.tool === 'line' ? adjust('line', t('marker')) : question.bars.map((bar, i) => adjust(String(i), bar.name)).join('')}</div>`;

export function adjusted(question, value, name, by) {
  if (name === 'hour') return ((value ?? 0) + by * 60 + 720) % 720;
  if (name === 'minute') return ((value ?? 0) + by * step(question) + 720) % 720;
  if (name === 'line') return Math.min(question.parts, Math.max(0, value === null ? by > 0 ? 0 : question.parts : value + by));
  const next = value.slice(), top = core.chartTop(question);
  next[name] = Math.min(top, Math.max(0, (value[name] || 0) + by * barStep(question)));
  return next;
}
// Follows a finger or mouse. "change" is told each new answer while it moves.
export function dragTool(event, question, value, change) {
  const svg = event.target.closest('[data-tool]');
  if (!svg || event.button > 0) return;
  const box = svg.getBoundingClientRect(), [, , width, height] = svg.getAttribute('viewBox').split(' ').map(Number);
  const place = at => [(at.clientX - box.left) / box.width * width, (at.clientY - box.top) / box.height * height];
  let now = value, hand = '', bar = 0;
  const [x0, y0] = place(event);
  const angleOf = (x, y) => (Math.atan2(x - 120, 120 - y) * 180 / Math.PI + 360) % 360;
  if (question.tool === 'clock') {
    // The hand under the finger; away from both, the longer one.
    const apart = angle => { const gap = Math.abs(angleOf(x0, y0) - angle) % 360; return Math.min(gap, 360 - gap); };
    const time = value ?? 0, inside = Math.hypot(x0 - 120, y0 - 120) < 62;
    hand = inside && apart(time / 2) <= apart((time % 60) * 6) ? 'hour' : 'minute';
  }
  if (question.tool === 'chart') { bar = Math.floor((x0 - PLOT.left) / (380 / question.bars.length)); if (bar < 0 || bar >= question.bars.length) return; }
  const move = at => {
    const [x, y] = place(at);
    if (question.tool === 'line') now = Math.min(question.parts, Math.max(0, Math.round((x - 26) / 388 * question.parts)));
    else if (question.tool === 'chart') { const unit = barStep(question), top = core.chartTop(question); now = now.slice(); now[bar] = Math.min(top, Math.max(0, Math.round((1 - (y - PLOT.top) / PLOT.height) * top / unit) * unit)); }
    else if (hand === 'hour') { const time = now ?? 0, minutes = time % 60; now = (Math.round((angleOf(x, y) - minutes / 2) / 30 + 12) % 12) * 60 + minutes; }
    else {
      // Past twelve the hour changes too, as on a real clock.
      const size = step(question), minutes = Math.round(angleOf(x, y) / 6 / size) * size % 60, time = now ?? 0, gap = ((minutes - time % 60 + 90) % 60) - 30;
      now = (time + gap + 720) % 720;
    }
    change(now);
  };
  const end = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); };
  addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  if (question.tool !== 'clock') move(event);
}
// The finished tool for a review: what was given, and the answer when that was wrong.
export function toolReview(question, value) {
  if (typed(question)) return toolSvg(question);
  const correct = question.tool === 'clock' ? question.time : question.tool === 'line' ? core.lineAnswer(question) : question.tool === 'fraction' ? Array.from({ length: core.partsToColour(question) }, (_, i) => i) : question.bars.map(bar => bar.value);
  return value === undefined ? toolSvg(question, correct) : toolSvg(question, value, { right: true });
}
