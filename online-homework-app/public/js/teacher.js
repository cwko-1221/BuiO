import { core, t, esc, lines, api, media, setAccount, toast, showDate, areaName, soundHtml, promptOf, NOTES } from './common.js';
import { speak, hush, prepareSound } from './voice.js';
import { areasHtml, boardHtml, boxStyle, pinHtml } from './board.js';
import { markedText, punctuated } from './text.js';
import { toolReview, toolData } from './tools.js';
import { createPlayer } from './player.js?v=guide21';
import { reviewHtml, boardOf, workHtml, levelButtons } from './review.js';
import { openMarking } from './marking.js';
import { openWorksheet } from './worksheet.js?v=20261227-5';
import { mountAiUsage, refreshAiUsage } from './ai-usage.js?v=20261228-7';
import { mountAudienceEditor, getAudienceGroupNames, countMatchedStudents } from '/shared/classroom-audience-editor.mjs';

const app = document.getElementById('app');
const areas = window.BuiHomeworkAreas;
const SUBJECTS = ['chinese', 'english', 'math', 'science', 'humanities', 'general-studies', 'putonghua', 'computer', 'visual-arts', 'music', 'pe'];
const SUBJECT_GROUP = { chinese: 'chineseGroup', english: 'englishGroup', math: 'mathGroup' };
const GRADES = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'];
const lang = document.cookie.includes('buiLang=en-US') ? 'en-US' : 'zh-HK';
let meta, homework, content, mine, rosterData = null, saveTimer, saveState = 'saved', saving = Promise.resolve(), scope = 'mine';
const sortGroups = values => [...values].sort((a, b) => a.localeCompare(b, 'zh-Hant', { numeric: true }));
async function loadRoster(fresh = false) {
  if (!fresh && rosterData) return rosterData;
  const response = await fetch('/api/classroom-audience/options', { credentials: 'include', cache: 'no-store' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.success) throw new Error(data.message || t('failed'));
  rosterData = data;
  return rosterData;
}
function groupsFor(roster, grade, subject) {
  const field = SUBJECT_GROUP[subject];
  return field && roster ? sortGroups(getAudienceGroupNames(roster, { classNames: grade ? [grade] : [], groupField: field })) : [];
}
function hasSplitGroups(roster, grade, subject) {
  const field = SUBJECT_GROUP[subject];
  if (!field || !roster?.students || !groupsFor(roster, grade, subject).length) return false;
  const inClass = roster.students.filter(student => String(student.className || '').trim() === grade);
  return new Set(inClass.map(student => String(student[field] || '').trim())).size > 1;
}
function formatAudience(text) {
  if (!text) return '';
  const translated = window.BuiI18n.server(text);
  if (lang !== 'en-US' || translated !== text) return translated;
  return text.replace(/所有學生/g, 'All pupils').replace(/所有班級/g, 'All classes').replace(/全部組別/g, 'All groups')
    .replace(/(^|· )中文 /g, '$1Chinese ').replace(/(^|· )英文 /g, '$1English ').replace(/(^|· )數學 /g, '$1Maths ');
}
// The finished recordings, the chosen voice with its corrections, and what the server holds of it.
let clips = {}, readings = { fixed: [], doubts: [] }, speech, savedSpeech = '', making = null, heard = '';
const newId = () => Array.from({ length: 10 }, () => 'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 32)]).join('');
const options = (values, chosen, label) => values.map(value => `<option value="${esc(value)}" ${value === chosen ? 'selected' : ''}>${esc(label(value))}</option>`).join('');
const button = (action, label, kind = 'ghost', extra = '') => `<button type="button" class="${kind}" data-do="${action}" ${extra}>${label}</button>`;
const editable = () => mine && homework.status === 'draft';

function dialog(html, kind = '') {
  const node = document.createElement('dialog');
  node.className = `sheet ${kind}`;
  node.innerHTML = html;
  node.addEventListener('close', () => node.remove());
  node.addEventListener('click', event => { if (event.target.closest('[data-close]')) node.close(); });
  document.body.append(node);
  node.showModal();
  return node;
}
function confirmed(message, yes, danger = false) {
  return new Promise(resolve => {
    const node = dialog(`<p>${lines(message)}</p><div class="actions"><button type="button" class="ghost" data-close>${t('cancel')}</button><button type="button" class="${danger ? 'danger' : 'primary'}" data-yes>${esc(yes)}</button></div>`, 'small');
    let answer = false;
    node.querySelector('[data-yes]').onclick = () => { answer = true; node.close(); };
    node.addEventListener('close', () => resolve(answer));
  });
}
async function working(target, label, run) {
  const before = target.innerHTML;
  target.disabled = true;
  target.innerHTML = `<span class="spin"></span>${esc(label)}`;
  try { return await run(); } catch (error) { toast(error.message, true); return null; }
  finally { target.disabled = false; target.innerHTML = before; }
}

// ================================================================ list
async function list() {
  const { homeworks } = await api(`/?scope=${scope}`);
  app.innerHTML = `<header class="top"><a class="ghost" href="/">← ${t('backHome')}</a><h1>${t('title')}</h1>${button('new', `＋ ${t('newHomework')}`, 'primary')}</header>
    <div class="wrap wide"><nav class="tabs">${['mine', 'all'].map(name => `<button type="button" data-scope="${name}" class="${scope === name ? 'on' : ''}">${t(`scope.${name}`)}</button>`).join('')}</nav>
    <div class="hws">${homeworks.map(row => `<div class="hw teacher"><a href="#${row.status === 'draft' ? 'edit' : 'results'}/${row.id}"><span class="subject ${esc(row.subject)}">${t(`subject.${row.subject}`)}</span>
      <strong>${esc(row.title || t('untitled'))}</strong><span class="meta">${row.grade}${row.status === 'draft' && row.group ? ` ${esc(row.group)}` : ''}${areaName(row) ? ` · ${areaName(row)}` : ''} · ${t('countN', { n: row.questionCount })}${row.dueDate ? ` · ${t('dueOn', { date: showDate(row.dueDate) })}` : ''}${row.audienceText ? ` · ${esc(formatAudience(row.audienceText))}` : ''}${scope === 'all' ? ` · ${esc(row.ownerName)}` : ''}</span></a>
      <span class="status ${row.status}">${t(`status.${row.status}`)}</span>${row.status === 'draft' ? '' : `<span class="handed"><b>${row.submitted}</b> / ${row.expected} ${t('handed')}${row.waiting ? `<em>${t('toMarkN', { n: row.waiting })}</em>` : ''}</span>`}
      <span class="tools">${button('copy', t('copy'), 'ghost', `data-id="${row.id}"`)}${scope === 'mine' ? button('delete', t('delete'), 'ghost', `data-id="${row.id}" data-title="${esc(row.title)}" data-count="${row.submitted}"`) : ''}</span></div>`).join('')
      || `<p class="empty">${t(scope === 'mine' ? 'noneMine' : 'noneAll')}</p>`}</div></div>`;
  app.onclick = async event => {
    const target = event.target.closest('button');
    if (!target) return;
    const { id } = target.dataset;
    if (target.dataset.scope) { scope = target.dataset.scope; route(); }
    else if (target.dataset.do === 'new') await working(target, t('opening'), async () => { location.hash = `edit/${(await api('/', { method: 'POST', body: { content: {} } })).homework.id}`; });
    else if (target.dataset.do === 'copy') await working(target, t('opening'), async () => { location.hash = `edit/${(await api(`/${id}/copy`, { method: 'POST' })).homework.id}`; });
    else if (target.dataset.do === 'delete') {
      const count = Number(target.dataset.count);
      if (await confirmed(t(count ? 'deleteWork' : 'deleteAsk', { title: target.dataset.title || t('untitled'), n: count }), t('delete'), true)) { await working(target, t('delete'), () => api(`/${id}`, { method: 'DELETE' })); route(); }
    }
  };
}

// ================================================================ saving
function showSaved() { const node = document.querySelector('.saved'); if (node) { node.textContent = t(`save.${saveState}`); node.classList.toggle('bad', saveState === 'failed'); } }
function changed() {
  saveState = 'dirty';
  showSaved();
  refreshPics();
  refreshAsk();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 1200);
}
const optedInToHints=()=>content?.subject==='math'&&document.getElementById('prepareMathHints')?.checked===true;
function save() {
  clearTimeout(saveTimer);
  saving = saving.then(async () => {
    if (saveState === 'saved' || !homework || !editable()) return true;
    const id = homework.id;
    saveState = 'saving';
    showSaved();
    try {
      const data = await api(`/${id}`, { method: 'PUT', body: { content, revision: homework.revision, prepareMathHints: optedInToHints() } });
      homework.revision = data.homework.revision;
      ({ clips, readings } = data);
      drawSpeech();
      if (saveState === 'saving') saveState = 'saved';
    } catch (error) {
      saveState = 'failed';
      if (error.code === 'STALE' || error.code === 'PUBLISHED') toast(error.message, true);
      else saveTimer = setTimeout(save, 8000);
    }
    showSaved();
    return saveState === 'saved';
  });
  return saving;
}
addEventListener('beforeunload', event => { if (saveState !== 'saved' && homework && editable()) event.preventDefault(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && saveState === 'dirty') save(); });

// ================================================================ editor
const DEFAULTS = {
  choice: { options: ['', '', '', ''], answer: 0 }, multi: { options: ['', '', '', ''], answers: [] }, listen: { script: '', plays: 2, options: ['', '', ''], answer: 0 },
  spot: { areas: [], pick: 0 }, label: { labels: [], extras: [] }, fill: { text: '', bank: true, extras: [] }, sort: { groups: [{ name: '', items: [] }, { name: '', items: [] }] },
  order: { items: [], alternatives: [], layout: 'sentence' }, match: { pairs: [['', ''], ['', ''], ['', '']] }, dictation: { word: '', lang: 'zh', write: true }, word: { word: '', jyutping: '', meaning: '', write: true, say: true }, calc: { answer: '', expression: '', unit: '' }, short: { sample: '' },
  mark: { text: '' }, fix: { text: '' }, punct: { text: '' }, tool: { tool: 'clock' }, speak: { text: '', model: true }, write: { hand: 'photo', min: 80, words: [], sample: '' }, photo: { photos: 2 },
};
const TOOL = {
  ...Object.fromEntries(Object.entries(core.UNIT_TASKS).map(([tool,s])=>[tool,core.unitTask(tool,1,s.mixed?Math.ceil(s.factor/4):0)])),
  ...Object.fromEntries(Object.entries(core.DIAGRAMS).map(([tool,spec])=>[tool,core.reading(tool,spec.steps[0],13,tool==='ruler'?2:0)])),
  clock: { mode: 'set', time: 225 }, line: { from: '0', to: '10', parts: 10, answer: '', ends: false }, fraction: { shape: 'bar', parts: 8, answer: '' },
  polygon: {sides:5,mode:'read'},
  chart: { mode: 'read', title: '', step: 1, unit: '', answer: '', bars: [{ name: '', value: 0 }, { name: '', value: 0 }, { name: '', value: 0 }] },
};
const toolFields = question => Object.assign(question, { ...JSON.parse(JSON.stringify(TOOL[question.tool])), ...question });
// Wording the platform can write itself. It follows the question until a teacher changes it.
function suggested(question) {
  const english = content.subject === 'english', say = (zh, en) => english ? en : zh;
  if (question.type === 'speak') return question.text ? say('朗讀下面的文字，並錄音。', 'Read the text aloud and record yourself.') : '';
  if (question.type !== 'tool') return '';
  if (Object.hasOwn(core.UNIT_TASKS,question.tool)) return core.unitTask(question.tool,question.major,question.minor)?.prompt || '';
  if (Object.hasOwn(core.DIAGRAMS,question.tool)) return core.readingPrompt(question.tool,question.unit);
  const time = question.time ?? 0, hour = Math.floor(time / 60) || 12, minute = time % 60;
  if (question.tool === 'clock') return question.mode === 'read' ? say('時鐘顯示的是甚麼時間？', 'What time does the clock show?') : say(`把時鐘撥到 ${hour} 時${minute ? ` ${minute} 分` : '正'}。`, `Set the clock to ${core.showTime(time)}.`);
  if (question.tool==='polygon') return say('圖中多邊形有多少條邊？','How many sides does this polygon have?');
  if (question.tool === 'line') return question.answer ? say(`在數線上標出 ${question.answer}。`, `Mark ${question.answer} on the number line.`) : '';
  if (question.tool === 'fraction') return question.answer ? say(`把圖形的 ${question.answer} 塗上顏色。`, `Colour ${question.answer} of the shape.`) : '';
  return question.mode === 'draw' ? say('根據表中的數據，完成棒形圖。', 'Use the table to complete the bar chart.') : '';
}
function suggest(question, before, card) {
  if (question.prompt && question.prompt !== before) return;
  question.prompt = suggested(question);
  const box = card?.querySelector('[data-f="prompt"]');
  if (box) box.value = question.prompt;
}
const field = (label, control, note = '') => `<label class="field"><span>${label}</span>${control}${note ? `<small>${note}</small>` : ''}</label>`;
const inputBox = (name, value, extra = '') => `<input data-f="${name}" value="${esc(value)}" ${extra}>`;
const area = (name, value, rows = 2, extra = '') => `<textarea data-f="${name}" rows="${rows}" ${extra}>${esc(value)}</textarea>`;
const pictureButtons = (action, extra = '') => `${button(action, t('addImage'), 'ghost', `data-icon="image" ${extra}`)}${meta.ai ? button(`ai${action[0].toUpperCase()}${action.slice(1)}`, t('aiImage'), 'ghost', `data-icon="magic" ${extra}`) : ''}`;
// Pupils hear the script in the chosen AI voice, or the teacher's own sound instead.
const soundRow = (id, extra = '') => `<div class="record">${id ? `<audio class="sound" controls preload="none" src="${media(id)}"></audio>${button('dropSound', t('dropAudio'), 'link', extra)}` : `${button('recordSound', t('record'), 'ghost', `data-icon="mic" ${extra}`)}${button('uploadSound', t('uploadSound'), 'ghost', `data-icon="upload" ${extra}`)}`}<small>${t(id ? 'hasAudio' : 'scriptVoice')}</small></div>`;
const playsField = (value, control) => field(t('playsAllowed'), `<select ${control}>${options([0, 1, 2, 3], value || 0, many => t(many ? 'playsN' : 'playsAny', { n: many }))}</select>`);
// A picture to work on: areas are drawn by dragging, names are put down by a tap.
function boardEditor(question) {
  if (!question.image) return `<p class="notice">${t('needPicture')}</p><div class="row">${pictureButtons('image')}</div>`;
  const spot = question.type === 'spot';
  const inside = spot ? question.areas.map((area, i) => `<div class="area edit" style="${boxStyle(area)}" data-area="${i}" tabindex="0" role="group" aria-label="${esc(t('areaN', { n: i + 1 }))}"><b>${i + 1}</b><i class="corner" data-corner></i>${button('dropArea', '×', 'icon', `data-i="${i}" aria-label="${esc(t('delete'))}"`)}</div>`).join('')
    : question.labels.map((label, i) => `<i class="dot edit" style="left:${label.x}%;top:${label.y}%" data-dot="${i}" tabindex="0" role="group" aria-label="${esc(t('labelN', { n: i + 1 }))}">${i + 1}</i>`).join('');
  return `<p class="how">${t(spot ? 'howAreas' : 'howLabels')}</p>${boardHtml(question, inside, `data-edit="${question.type}"`)}
    <div class="row">${spot ? button('addArea', `＋ ${t('addArea')}`, 'link') : ''}${pictureButtons('image').replace(esc(t('addImage')), esc(t('changeImage')))}</div>
    ${spot ? question.areas.length > 1 ? field(t('pickHow'), `<select data-f="pick" data-number="1">${options([0, ...question.areas.slice(1).map((_, i) => i + 1)], question.pick || 0, many => many ? t('pickN', { n: many }) : t('pickAll', { n: question.areas.length }))}</select>`) : ''
      : `<div class="labelrows">${question.labels.map((label, i) => `<div><b class="qno">${i + 1}</b><input data-label="${i}" value="${esc(label.text)}" maxlength="40" placeholder="${esc(t('labelText'))}" aria-label="${esc(t('labelN', { n: i + 1 }))}">${button('dropLabel', '×', 'icon', `data-i="${i}" aria-label="${esc(t('delete'))}"`)}</div>`).join('')}</div>${button('addLabel', `＋ ${t('addLabel')}`, 'link')}${field(t('extraLabels'), inputBox('extras', (question.extras || []).join('、'), 'data-list="1"'), t('commaNote'))}`}`;
}
function optionRows(question) {
  const many = question.type === 'multi';
  return `${many ? `<p class="how">${t('howAnswers')}</p>` : ''}<div class="optionrows">${question.options.map((option, i) => `<div><input type="${many ? 'checkbox' : 'radio'}" name="answer-${question.id}" data-answer="${i}" ${(many ? question.answers.includes(i) : question.answer === i) ? 'checked' : ''} aria-label="${esc(t('isAnswer'))}"><b>${'ABCDEF'[i]}</b><input data-option="${i}" value="${esc(option)}" placeholder="${esc(t(question.images?.[i] ? 'optionWords' : 'optionN', { n: 'ABCDEF'[i] }))}">
    ${question.images?.[i] ? `<img src="${media(question.images[i])}" alt="">${button('dropOptionImage', t('dropImage'), 'link', `data-i="${i}"`)}` : `${button('optionImage', '', 'icon', `data-icon="image" data-i="${i}" title="${esc(t('addImage'))}" aria-label="${esc(t('addImage'))}"`)}${meta.ai ? button('aiOptionImage', '', 'icon', `data-icon="magic" data-i="${i}" title="${esc(t('aiImage'))}" aria-label="${esc(t('aiImage'))}"`) : ''}`}${question.options.length > 2 ? button('dropOption', '×', 'icon', `data-i="${i}" aria-label="${esc(t('delete'))}"`) : ''}</div>`).join('')}</div><div class="row">${question.options.length < 6 ? button('addOption', `＋ ${t('addOption')}`, 'link') : ''}</div>`;
}
// What pupils will see or what counts as right, drawn again while the teacher types.
function previewOf(question) {
  if (question.type === 'tool') { const now = core.clean(question); return toolData(now) + (now.tool === 'clock' && now.time < 0 ? '' : toolReview(now)); }
  if (!question.text?.trim()) return '';
  if (question.type === 'mark') { const pieces = core.textPieces(question); return markedText(question, [...pieces.keys()].filter(i => pieces[i].target !== undefined), { right: true }); }
  if (question.type === 'fix') return markedText(question, core.textPieces(question).flatMap((piece, i) => piece.accept ? [[i, piece.accept[0]]] : []), { right: true });
  return punctuated(question, []);
}
const numberBox = (name, value, min, max) => `<input type="number" data-f="${name}" data-number="1" min="${min}" max="${max}" value="${esc(value)}">`;
function toolEditor(question) {
  toolFields(question);
  const head = field(t('toolKind'), `<select data-f="tool" data-redraw="1">${options(core.TOOLS.filter(k=>!core.UNIT_TASKS[k]||k===question.tool), question.tool, value => t(`tool.${value}`))}</select>`);
  if(question.tool==='polygon') return head+field(t('tool.sides'),numberBox('sides',question.sides,3,10));
  const unitsTask = core.UNIT_TASKS[question.tool];
  if (unitsTask) {
    const {large,small,mixed,factor} = unitsTask;
    return '<div class="row">'+head+field(large,inputBox('major',question.major,'inputmode="decimal" maxlength="7"'))+
      (mixed?field(small,numberBox('minor',question.minor,1,factor-1)):'')+'</div>';
  }
  const spec = core.DIAGRAMS[question.tool];
  if (spec) {
    const range = Array.from({length:spec.ticks+1},(_,i)=>i);
    const picker = (label,name,values,scale=1) => field(t(label), '<select data-f="'+name+'" data-number="1" data-redraw="1">'+options(values,question[name],v=>v*scale+' '+spec.unit)+'</select>');
    const ruler = question.tool==='ruler';
    const units = instrumentChoices([question.tool]).map(key=>key.split(':')[1] || spec.unit);
    const output = units.length>1 ? field(t('readingUnit'),'<select data-f="unit" data-redraw="1">'+options(units,question.unit,u=>u)+'</select>') : '';
    return '<div class="row">'+head+picker('minorStep','step',spec.steps)+
      (ruler?picker('pencilStart','start',range.slice(0,-1),question.step):'')+
      picker(ruler?'pencilEnd':'readingAt','tick',range.slice(question.start+1),question.step)+output+'</div>';
  }
  const mode = names => field(t('toolTask'), `<select data-f="mode" data-redraw="1">${options(names, question.mode, value => t(`${question.tool}.${value}`))}</select>`);
  if (question.tool === 'clock') return `<div class="row">${head}${mode(['set', 'read'])}${field(t('time'), `<input data-time value="${question.time < 0 ? '' : core.showTime(question.time)}" maxlength="8" placeholder="3:45">`)}</div>`;
  if (question.tool === 'line') return `<div class="row">${head}${field(t('lineFrom'), inputBox('from', question.from, 'maxlength="20"'))}${field(t('lineTo'), inputBox('to', question.to, 'maxlength="20"'))}${field(t('lineParts'), numberBox('parts', question.parts, 2, 20))}${field(t('answer'), inputBox('answer', question.answer, 'maxlength="20"'))}</div><label class="tick"><input type="checkbox" data-check-field="ends" ${question.ends ? 'checked' : ''}> ${t('endsOnly')}</label>`;
  if (question.tool === 'fraction') return `<div class="row">${head}${field(t('shape'), `<select data-f="shape">${options(['bar', 'circle'], question.shape, value => t(`shape.${value}`))}</select>`)}${field(t('shapeParts'), numberBox('parts', question.parts, 2, 24))}${field(t('fractionAnswer'), inputBox('answer', question.answer, 'maxlength="20" placeholder="3/4"'))}</div>`;
  return `<div class="row">${head}${mode(['read', 'draw'])}${question.mode==='read'?field(t('tool.chart'),`<select data-f="chartKind">${options(core.CHARTS,question.chartKind||'bar',k=>t('chart.'+k))}</select>`):''}${field(t('chartTitle'), inputBox('title', question.title, 'maxlength="60"'))}${field(t('chartStep'), numberBox('step', question.step, 1, 1000))}${field(t('unit'), inputBox('unit', question.unit, 'maxlength="20"'))}</div>
    <div class="pairrows">${question.bars.map((bar, i) => `<div><input data-bar="${i}-name" value="${esc(bar.name)}" maxlength="20" placeholder="${esc(t('barName'))}" aria-label="${esc(t('barName'))}"><input type="number" data-bar="${i}-value" min="0" max="20000" value="${bar.value}" aria-label="${esc(t('barValue'))}">${question.bars.length > 2 ? button('dropBar', '×', 'icon', `data-i="${i}" aria-label="${esc(t('delete'))}"`) : ''}</div>`).join('')}</div>${question.bars.length < 8 ? button('addBar', `＋ ${t('addBar')}`, 'link') : ''}${question.mode === 'read' ? field(t('answer'), inputBox('answer', question.answer, 'maxlength="40"'), t('chartAnswerHow')) : ''}`;
}
// Wrong words for the bank: the AI's, to tick, and the teacher's own.
const chosen = (question, word) => (question.extras || []).some(item => core.sameText(item, word));
function bankFields(question) {
  const spare = question.spare || [];
  return `<div class="bankwords">${spare.length ? `<p class="how">${t('spareHow')}</p><div class="sparewords">${spare.map((word, i) => `<label class="tick"><input type="checkbox" data-spare="${i}" ${chosen(question, word) ? 'checked' : ''}> ${esc(word)}</label>`).join('')}</div>` : ''}
    ${field(t('extraWords'), inputBox('extras', (question.extras || []).join('、'), 'data-list="1"'), t('commaNote'))}${meta.ai ? button('moreWords', t(spare.length ? 'moreWords' : 'thinkWords'), 'ghost', 'data-icon="magic"') : ''}</div>`;
}
function typeFields(question) {
  switch (question.type) {
    case 'mark': return `${field(t('markText'), area('text', question.text, 4, `maxlength="1500" placeholder="${esc(t('markExample'))}"`), t('markHow'))}<div class="row">${button('wrapText', t('wrapMark'), 'ghost')}${/[\u4e00-\u9fff]/.test(question.text) || content.subject !== 'english' ? button('cutText', t('cutWords'), 'ghost') : ''}</div><div class="preview">${previewOf(question)}</div>`;
    case 'fix': return `${field(t('fixText'), area('text', question.text, 4, `maxlength="1500" placeholder="${esc(t(content.subject === 'english' ? 'fixExampleEn' : 'fixExampleZh'))}"`), t('fixTextHow'))}<div class="row">${button('wrapText', t('wrapFix'), 'ghost')}</div><div class="preview">${previewOf(question)}</div>`;
    case 'punct': return `${field(t('punctText'), area('text', question.text, 3, `maxlength="1500" placeholder="${esc(t(content.subject === 'english' ? 'punctExampleEn' : 'punctExample'))}"`), t('punctTextHow'))}<div class="preview">${previewOf(question)}</div>`;
    case 'tool': return `${toolEditor(question)}<div class="preview toolbox">${previewOf(question)}</div>`;
    case 'speak': return `${field(t('speakText'), area('text', question.text, 4, 'maxlength="1000"'), t('speakTextHow'))}<label class="tick"><input type="checkbox" data-check-field="model" ${question.model === false ? '' : 'checked'}> ${t('giveModel')}</label><p class="muted">${t('manualNote')}</p>`;
    case 'write': return `<div class="row">${field(t('hand'), `<select data-f="hand">${options(core.HANDS, core.handOf(question), value => t(`hand.${value}`))}</select>`)}${field(t('writeMin'), numberBox('min', question.min || 0, 0, 1000), t('writeMinHow'))}${field(t('writeWords'), inputBox('words', (question.words || []).join('、'), 'data-list="1"'), t('commaNote'))}</div>${field(t('sampleWriting'), area('sample', question.sample || '', 3, 'maxlength="1500"'), t('sampleSeen'))}<p class="muted">${t('manualNote')}</p>`;
    case 'photo': return `<div class="row">${field(t('photoMost'), `<select data-f="photos" data-number="1">${options([1, 2, 3], question.photos, n => t('photosN', { n }))}</select>`)}</div><p class="muted">${t('photoNote')}</p>`;
    case 'listen': return `${field(t('script'), area('script', question.script, 3, `maxlength="1500" placeholder="${esc(t('scriptExample'))}"`), t('scriptHow'))}${soundRow(question.audio)}<div class="row">${playsField(question.plays, 'data-f="plays" data-number="1"')}</div>${optionRows(question)}`;
    case 'spot': case 'label': return boardEditor(question);
    case 'choice': case 'multi': return optionRows(question);
    case 'fill': return `${field(t('fillText'), area('text', question.text, 3, `placeholder="${esc(t('fillExample'))}"`), t('fillHow'))}
      <label class="tick"><input type="checkbox" data-check-field="bank" ${question.bank ? 'checked' : ''}> ${t('useBank')}</label>${question.bank ? bankFields(question) : ''}`;
    case 'sort': return `<div class="groups">${question.groups.map((group, i) => `<div>${field(t('groupName'), `<input data-group="${i}" value="${esc(group.name)}">`)}${field(t('groupItems'), `<textarea data-group-items="${i}" rows="4">${esc(group.items.join('\n'))}</textarea>`, t('linePer'))}${question.groups.length > 2 ? button('dropGroup', t('delete'), 'link', `data-i="${i}"`) : ''}</div>`).join('')}</div>${question.groups.length < 4 ? button('addGroup', `＋ ${t('addGroup')}`, 'link') : ''}`;
    case 'order': return `${field(t('layout'), `<select data-f="layout">${options(['sentence', 'steps'], question.layout, value => t(`layout.${value}`))}</select>`)}
      ${field(t('orderItems'), `<textarea data-lines="items" rows="5">${esc(question.items.join('\n'))}</textarea>`, t('orderHow'))}
      ${field(t('orderOther'), `<textarea data-orders="alternatives" rows="2" placeholder="${esc(t('orderOtherExample'))}">${esc((question.alternatives || []).map(order => order.join('／')).join('\n'))}</textarea>`, t('orderOtherHow'))}`;
    case 'match': return `<div class="pairrows">${question.pairs.map((pair, i) => `<div><input data-pair="${i}-0" value="${esc(pair[0])}" placeholder="${esc(t('left'))}"><span>＝</span><input data-pair="${i}-1" value="${esc(pair[1])}" placeholder="${esc(t('right'))}">${question.pairs.length > 2 ? button('dropPair', '×', 'icon', `data-i="${i}" aria-label="${esc(t('delete'))}"`) : ''}</div>`).join('')}</div>${question.pairs.length < 8 ? button('addPair', `＋ ${t('addPair')}`, 'link') : ''}`;
    case 'dictation': return `<div class="row">${field(t('language'), `<select data-f="lang" data-redraw="1">${options(['zh', 'en'], question.lang, value => t(`lang.${value}`))}</select>`)}${field(t('word'), inputBox('word', question.word, 'maxlength="60"'))}${field(t('meaningHint'), inputBox('meaning', question.meaning || '', 'maxlength="120"'))}</div>
      ${question.lang === 'zh' ? `<label class="tick"><input type="checkbox" data-check-field="write" ${question.write ? 'checked' : ''}> ${t('useStrokes')}</label>` : ''}
      <div class="record">${button('hear', t('listen'), 'ghost', 'data-icon="sound"')}${button('record', t(question.audio ? 'recordAgain' : 'record'), 'ghost', 'data-icon="mic"')}${question.audio ? button('dropAudio', t('dropAudio'), 'link') : ''}<small>${t(question.audio ? 'hasAudio' : 'noAudio')}</small></div>`;
    case 'word': return `<div class="row">${field(t('word'), inputBox('word', question.word, 'maxlength="12"'))}${field(t('jyutping'), inputBox('jyutping', question.jyutping || '', 'maxlength="100" autocapitalize="none" autocomplete="off" spellcheck="false"'), t('jyutpingAuto'))}${field(t('meaningShown'), inputBox('meaning', question.meaning || '', 'maxlength="120"'))}</div>
      <div class="readings">${readingChoices(question)}</div>
      <fieldset><legend>${t('wordSteps')}</legend><label class="tick"><input type="checkbox" checked disabled> ${t('stepHear')}</label><label class="tick"><input type="checkbox" data-check-field="write" ${question.write === false ? '' : 'checked'}> ${t('stepWrite')}</label><label class="tick"><input type="checkbox" data-check-field="say" ${question.say === false ? '' : 'checked'}> ${t('stepSay')}</label></fieldset>
      <p class="muted">${t(meta.scoring ? 'sayNote' : 'sayNoScoring')}</p>
      <div class="record">${button('hear', t('listen'), 'ghost', 'data-icon="sound"')}${button('record', t(question.audio ? 'recordAgain' : 'record'), 'ghost', 'data-icon="mic"')}${question.audio ? button('dropAudio', t('dropAudio'), 'link') : ''}<small>${t(question.audio ? 'hasAudio' : 'noAudio')}</small></div>`;
    case 'calc': return `<div class="row">${field(t('expression'), inputBox('expression', question.expression || '', 'placeholder="(12 + 8) × 3"'), t('expressionHow'))}${field(t('answer'), inputBox('answer', question.answer))}${field(t('unit'), inputBox('unit', question.unit || '', 'maxlength="20"'))}</div>`;
    default: return `${field(t('sample'), area('sample', question.sample || '', 2), t('shortHow'))}<label class="tick"><input type="checkbox" data-check-field="voice" ${question.voice === false ? '' : 'checked'}> ${t('allowVoice')}</label>`;
  }
}
// Characters with more than one reading, each to be picked. Known once the word was looked up.
const lookedUp = new Map();
function readingChoices(question) {
  const now = core.parseJyutping(question.jyutping) || [];
  return (lookedUp.get(question.word) || []).map((item, i) => item.readings.length < 2 ? '' : `<div><b>${esc(item.char)}</b>${item.readings.map(reading => `<button type="button" data-do="reading" data-i="${i}" data-reading="${esc(reading)}" class="${now[i] === reading ? 'on' : ''}">${esc(reading)}</button>`).join('')}</div>`).join('');
}
// Typing a word fills in its usual reading.
let lookingUp;
function lookUp(question) {
  clearTimeout(lookingUp);
  const { word } = question;
  if (!/^\p{Script=Han}{1,12}$/u.test(word)) { question.jyutping = ''; showReading(question); return; }
  lookingUp = setTimeout(async () => {
    try { if (!lookedUp.has(word)) lookedUp.set(word, (await api(`/speech/readings?word=${encodeURIComponent(word)}`)).characters); } catch { return; } // The teacher can type it.
    if (question.word !== word || !content.questions.includes(question)) return;
    question.jyutping = lookedUp.get(word).map(item => item.readings[0] || '').join(' ');
    showReading(question); changed();
  }, 300);
}
function showReading(question) {
  const card = app.querySelector(`.qcard[data-id="${question.id}"]`);
  if (!card) return;
  card.querySelector('[data-f="jyutping"]').value = question.jyutping;
  card.querySelector('.readings').innerHTML = readingChoices(question);
  card.querySelector('.problems').innerHTML = problemHtml(question);
}
function problemHtml(question) {
  const heard = content.passage.mode === 'listen' && ['evidence', 'noEvidence', 'notInPassage'];
  return core.problems(core.clean(question), content.passage.text).map(item => `<li class="${item.level}" data-icon="${item.level === 'stop' ? 'ban' : 'warning'}"><span>${esc(t(`problem.${item.code}${heard && heard.includes(item.code) ? 'Heard' : ''}`, { text: question.evidence || '' }))}</span></li>`).join('');
}
const onPicture = question => ['spot', 'label'].includes(question.type);
function questionCard(question, i) {
  if (!editable()) return `<article class="qcard" data-id="${question.id}"><div class="qhead"><span class="qno">${i + 1}</span><span class="tag ${question.type}">${t(question.chartKind?'chart.'+question.chartKind:Object.hasOwn(core.UNIT_TASKS,question.tool)?'type.calc':`type.${question.type}`)}</span></div><h3>${lines(promptOf(question))}</h3>${question.image && !onPicture(question) ? `<img class="qimage" src="${media(question.image)}" alt="">` : ''}${question.script ? `<p class="script"><small>${t('script')}</small>${lines(question.script)}</p>` : ''}${boardOf(question)}${core.correctText(question) && question.type !== 'punct' ? `<p class="correct"><small>${t('answer')}</small>${lines(core.correctText(question))}</p>` : ''}</article>`;
  return `<article class="qcard" data-id="${question.id}"><div class="qhead"><span class="qno">${i + 1}</span><span class="tag ${question.type}">${t(question.chartKind?'chart.'+question.chartKind:Object.hasOwn(core.UNIT_TASKS,question.tool)?'type.calc':`type.${question.type}`)}</span>${question.byAi || question.bankId ? `<span class="aimark">${t('byAi')}</span>` : ''}
      <span class="tools">${button('up', '↑', 'icon', `aria-label="${esc(t('moveUp'))}" ${i ? '' : 'disabled'}`)}${button('down', '↓', 'icon', `aria-label="${esc(t('moveDown'))}" ${i < content.questions.length - 1 ? '' : 'disabled'}`)}${(meta.ai || content.subject === 'math') && core.AI_TYPES.includes(question.type) && (content.subject!=='math'||areaNow().types.includes(question.type)) ? button('again', t('another'), 'ghost', 'data-icon="magic"') : ''}${content.subject==='math'&&question.type==='short'?'':button('twin', t('copy'))}${button('drop', t('delete'))}</span></div>
    ${field(t(['dictation', 'word', 'fix', 'punct'].includes(question.type) ? 'promptOptional' : 'prompt'), area('prompt', question.prompt, 2, question.type==='tool' && Object.hasOwn(core.UNIT_TASKS,question.tool) ? 'readonly' : ''))}${typeFields(question)}
    ${question.image && !onPicture(question) ? `<div class="thumb"><img src="${media(question.image)}" alt="">${button('dropImage', t('dropImage'), 'link')}</div>` : ''}
    <details><summary>${t('more')}</summary>${field(t('hint'), area('hint', question.hint || '', 2), t('hintHow'))}${field(t('explain'), area('explain', question.explain || '', 2))}${content.passage.text ? field(t(content.passage.mode === 'listen' ? 'evidenceHeard' : 'evidence'), area('evidence', question.evidence || '', 2)) : ''}${question.image || onPicture(question) ? '' : `<div class="row">${button('image', t('addImage'), 'ghost', 'data-icon="image"')}${meta.ai ? button('aiImage', t('aiImage'), 'ghost', 'data-icon="magic"') : ''}</div>`}</details>
    <ul class="problems">${problemHtml(question)}</ul></article>`;
}
function drawQuestions() { document.getElementById('questions').innerHTML = content.questions.map(questionCard).join('') || `<p class="empty">${t('noQuestions')}</p>`; const count = document.getElementById('count'); if (count) count.textContent = content.questions.length; }
// What the strand asks for decides what is on the page.
const areaNow = () => areas.get(content.subject, content.category);
const english = () => content.subject === 'english';
const pair = ([zh, en]) => lang === 'en-US' ? en : zh;
const hasPassage = () => { const { passage } = content; return Boolean(passage.text || passage.audio || passage.title || passage.images.length); };
let addText = false; // The teacher asked for an information text where none is usual.
const showsPassage = area => ['text', 'script', 'sound', 'any'].includes(area.source) || addText || hasPassage();
function setArea(category) {
  content.category = category;
  addText = false;
  const { source } = areaNow(), { passage } = content;
  if (['script', 'sound'].includes(source)) passage.mode = 'listen';
  else if (source === 'text' || !hasPassage()) passage.mode = 'read';
}
function drawPassage() {
  const { passage } = content;
  const box = document.getElementById('passage');
  const heardOnly = passage.mode === 'listen';
  if (!editable()) { box.innerHTML = passage.text || passage.audio ? `<h2>${esc(passage.title || t(heardOnly ? 'listening' : 'passage'))}</h2>${heardOnly ? `<p class="muted">${t('heardOnly')}</p>` : ''}${passage.audio ? `<audio class="sound" controls preload="none" src="${media(passage.audio)}"></audio>` : ''}${passage.images.map(id => `<img class="qimage" src="${media(id)}" alt="">`).join('')}<p class="passagetext">${lines(passage.text)}</p>` : ''; box.hidden = !passage.text && !passage.audio; return; }
  const area = areaNow(), { source } = area;
  const shown = showsPassage(area);
  box.hidden = !shown && !area.extra;
  box.classList.toggle('bare', !shown);
  if (!shown) { box.innerHTML = area.extra ? button('addText', `＋ ${t('addText')}`, 'link') : ''; return; }
  const music = source === 'sound' && heardOnly;
  const heading = music ? 'music' : heardOnly ? 'script' : ['text', 'any'].includes(source) ? 'passage' : 'infoText';
  const words = music && !passage.text ? '' : field(t(heardOnly ? 'script' : heading === 'infoText' ? 'infoWords' : 'passageText'), `<textarea data-p="text" rows="${passage.text ? 10 : 5}" maxlength="6000" placeholder="${esc(t(heardOnly ? 'listeningHow' : source === 'text' ? 'passageOwn' : 'passageHow'))}">${esc(passage.text)}</textarea>`);
  box.innerHTML = `<h2>${t(heading)} ${['text', 'script', 'sound'].includes(source) ? '' : `<small>${t('optional')}</small>`}</h2>${heardOnly ? `<p class="muted">${t(music ? 'musicHow' : 'heardOnly')}</p>` : ''}
    <div class="row">${source === 'any' ? field(t('passageMode'), `<select data-p="mode">${options(['read', 'listen'], heardOnly ? 'listen' : 'read', value => t(`mode.${value}`))}</select>`) : ''}${field(t(heardOnly ? 'soundTitle' : heading === 'infoText' ? 'infoTitle' : 'passageTitle'), `<input data-p="title" value="${esc(passage.title)}" maxlength="120">`)}${heardOnly ? playsField(passage.plays, 'data-p="plays" data-number="1"') : ''}</div>
    ${music ? soundRow(passage.audio, 'data-passage="1"') : ''}${words}${heardOnly && !music ? soundRow(passage.audio, 'data-passage="1"') : ''}
    <div class="thumbs">${passage.images.map((id, i) => `<div class="thumb"><img src="${media(id)}" alt="">${button('dropPassageImage', t('dropImage'), 'link', `data-i="${i}"`)}</div>`).join('')}</div>
    ${passage.images.length < 3 ? `<div class="row">${button('passageImage', t('addImage'), 'ghost', 'data-icon="image"')}${meta.ai ? button('passageAiImage', t('aiImage'), 'ghost', 'data-icon="magic"') : ''}</div>` : ''}`;
}
// Dictation starts from a list of words, one to a line, each with a meaning if wanted.
const typedWords = value => linesOf(value).map(line => /^(.+?)\s*[：:＝=]\s*(.+)$/.exec(line) || [line, line, '']).map(([, word, meaning]) => ({ word: word.trim().slice(0, 60), meaning: meaning.trim().slice(0, 120) }));
const toSay = () => areaNow().list === 'word';
function drawWords() {
  const box = document.getElementById('words');
  if (!box) return;
  box.hidden = !areaNow().list;
  if (box.hidden) { box.innerHTML = ''; return; }
  box.innerHTML = `<h2>${t(toSay() ? 'wordListSay' : 'wordList')}${toSay() ? ` <small>${t('optional')}</small>` : ''}</h2>${field(t(toSay() ? 'wordListSayHow' : 'wordListHow'), `<textarea id="wordlist" rows="6" placeholder="${esc(t(toSay() ? 'wordListSayExample' : english() ? 'wordListExampleEn' : 'wordListExample'))}"></textarea>`)}${button('addWords', t(toSay() ? 'addWordsSay' : 'addWords'), 'primary')}`;
}
const addButton = type => `<button type="button" data-add="${type}"><span class="tag ${type}">${content.subject==='math'&&content.category==='data'?t('tool.chart'):t(`type.${type}`)}</span><small>${content.subject==='math'&&content.category==='data'?core.CHARTS.map(k=>t('chart.'+k)).join(' · '):t(`about.${type}`)}</small></button>`;
const canUseUnit = key=> !key.includes(':') || areas.yearOf(content.grade)>=4;
const instrumentChoices = tools => tools.flatMap(tool => [tool,...Object.keys(core.CONVERSIONS).filter(key=>key.startsWith(tool+':'))]);
const mathTopics = () => content.subject !== 'math' ? [] : [
  ...(['measures','mixed'].includes(content.category)?Object.keys(core.UNIT_TASKS).map(tool=>({id:tool,name:t('tool.'+tool)})):[]),
  ...instrumentChoices(Object.keys(core.DIAGRAMS).filter(tool=>areas.mathTools(content.grade,content.category).includes(tool))).filter(canUseUnit).map(tool=>({id:tool,name:t('tool.'+tool)})),
  ...(['number','algebra','mixed'].includes(content.category) ? meta.mathTopics.filter(topic=>content.category!=='algebra'||/方程/.test(topic.name)):[])
];
function drawAdders() {
  const box = document.getElementById('adders');
  if (!box) return;
  const { types } = areaNow(), others = content.subject==='math'?[]:core.TYPES.filter(type=>!types.includes(type));
  box.innerHTML = `<h3>${t('addQuestion')}</h3><div class="types">${types.map(addButton).join('')}</div>
    <div class="row">${mathTopics().length ? button('math', t('mathMaker'), 'ghost', 'data-icon="number"') : ''}${button('bank', t('fromBank'), 'ghost', 'data-icon="book"')}</div>
    ${others.length?`<details><summary>${t('otherTypes')}</summary><p class="muted">${t('otherTypesNote')}</p><div class="types">${others.map(addButton).join('')}</div></details>`:''}`;
}

// ---------------------------------------------------------------- the AI helper
const ai = { model: 'auto', reviewModel: 'auto', blindModel: 'auto', topic: '', level: 'normal', focus: [], units: [], genre: '', length: '', words: '', writing: '', min: '', give: true, kind: 'read', long: '', counts: {}, at: '' };
const isMathBankMode = () => content.subject === 'math';
const mathUnitsForNow = () => (meta.mathUnits || []).filter(u => u.grade === content.grade && (content.category === 'mixed' || u.category === content.category));
const modelRoles = ['model', 'reviewModel', 'blindModel'];
const writerKey = role => `online-homework:writer:${meta.account}` + (role === 'model' ? '' : ":" + role);
function writerField() {
  const choices = meta.writers || [];
  if (!choices.length) return '';
  const names = new Map(choices.map(item => [item.id, `${item.name} · ${item.provider}`]));
  return modelRoles.map(role => {
    const select = `<select data-ai="${role}" aria-describedby="writerNote">${options(['auto', ...names.keys()], ai[role], id => names.get(id) || t('writerAuto'))}</select>`;
    return field(t(role === 'model' ? 'writerLabel' : role), select);
  }).join('') + '<p class="muted" id="writerNote"></p>';
}
function refreshWriter() {
  const note = document.getElementById('writerNote');
  if (!note) return;
  const choices = modelRoles.map(role => ai[role]);
  for (const role of modelRoles) { const el = app.querySelector(`[data-ai="${role}"]`); if (el) el.disabled = Boolean(aiWork); }
  const hints = [t(choices.every(id => id === 'auto') ? 'writerAutomatic' : 'writerManual')];
  if (meta.writers.some(item => choices.includes(item.id) && item.provider === 'Google')) hints.push(t('writerGoogle'));
  if (choices.includes('nemotron')) hints.push(t('writerPrivacy'));
  note.textContent = hints.join(' ');
}
const LENGTHS = { zh: ['80', '120', '200', '300', '400', '600'], en: ['50', '80', '120', '200', '300', '400'] };
// About how much one voice reads in 30 seconds, 1, 1.5 and 2 minutes.
const TIMES = { zh: ['110', '220', '330', '440'], en: ['65', '130', '195', '260'] };
const ALOUD = { zh: ['30', '60', '100', '150'], en: ['20', '40', '60', '80'] };
const LEAST = { zh: ['30', '50', '80', '100', '150', '200', '250', '300'], en: ['20', '30', '50', '60', '80', '100', '120'] };
const LEAST_FOR = { zh: ['30', '50', '100', '150', '200', '250'], en: ['20', '30', '50', '60', '80', '100'] };
const sizes = table => table[english() ? 'en' : 'zh'];
const exampleOf = () => { const area = areaNow(); return t('example', { text: pair(area.eg || areas.get(content.subject, areas.idsOf(content.subject)[0]).eg) }); };
const nameExample = () => content.subject === 'chinese' && content.category === 'reading' ? t('nameExample') : exampleOf();
const aiTypes = area => (area.ai || area.types).filter(type => core.AI_TYPES.includes(type) && (type!=='tool'||content.subject!=='math'||areas.mathTools(content.grade,content.category).length));
const genresNow = area => content.passage.mode === 'listen' ? areas.SCRIPTS : area.genres;
// A new strand starts afresh; within it, what the teacher chose stays.
function suitArea(area) {
  const at = `${homework.id}/${content.subject}/${content.category}/${content.grade}`, fresh = ai.at !== at;
  if (fresh) Object.assign(ai, { at, customCounts:false, instrument: '', counts: { ...area.counts }, focus: [], units: [], genre: '', length: '', writing: '', own: false, result: null, passageTrace: null });
  const names = areas.focusFor(area, content.grade).map(item => item[0]);
  ai.focus = ai.focus.filter(name => names.includes(name));
  const unitCodes = new Set(mathUnitsForNow().map(u => u.code));
  ai.units = (ai.units || []).filter(code => unitCodes.has(code));
  const genres = genresNow(area), lengths = sizes(content.passage.mode === 'listen' ? TIMES : LENGTHS);
  if (!genres.includes(ai.genre)) ai.genre = genres[0];
  if (!lengths.includes(ai.length)) ai.length = lengths[content.passage.mode === 'listen' ? 1 : 2];
  if (area.task === 'write' && !area.genres.includes(ai.writing)) ai.writing = area.genres[0];
  if (!ai.own || !sizes(LEAST).includes(ai.min)) ai.min = sizes(LEAST_FOR)[areas.yearOf(content.grade) - 1];
  if (!sizes(ALOUD).includes(ai.long)) ai.long = sizes(ALOUD)[1];
}
const totalAsked = (counts = ai.counts) => Object.values(counts).reduce((a, b) => a + b, 0);
// Questions on a strand with no passage never use one left over from another strand.
const passageNow = () => { const area = areaNow(); return area.task || area.source === 'words' ? '' : content.passage.text; };
// Reading and listening are about a text, so that comes first.
const waitsForText = () => ['text', 'script'].includes(areaNow().source) && !content.passage.text.trim() && Object.entries(ai.counts).some(([type, count]) => count && !['listen', 'speak'].includes(type));
function refreshAsk() {
  const make = app.querySelector('[data-do="aiQuestions"]');
  // A subject input event precedes the change event that selects its first strand.
  if (!make || !areaNow()) return;
  const total = totalAsked(), waits = waitsForText(), { source } = areaNow();
  const room = core.MAX_QUESTIONS - content.questions.length;
  const passageInfo = document.getElementById('passageModel');
  if (passageInfo) passageInfo.textContent = aiWork?.kind !== 'passage' && ai.passageTrace?.text === content.passage.text ? ai.passageTrace.label : '';
  if (ai.result && ai.result.scope !== askScope()) ai.result = null;
  const missing = ai.result && totalAsked(ai.result.missing);
  make.hidden = Boolean(missing);
  make.textContent = t('makeQuestions', { n: total });
  make.disabled = Boolean(aiWork) || !total || total > 15 || total > room || waits;
  document.getElementById('asknote').textContent = total > 15 ? t('askMost') : total > room ? t('tooMany', { n: core.MAX_QUESTIONS }) : waits ? t(source === 'script' ? 'scriptFirst' : 'textFirst') : passageNow() ? t(content.passage.mode === 'listen' ? 'fromListening' : 'fromPassage') : source === 'sound' ? t('notHeard') : '';
  const box = document.getElementById('aiResult');
  box.hidden = !ai.result || aiWork?.kind === 'questions';
  if (!box.hidden && box.result !== ai.result) {
    box.result = ai.result;
    const { asked, rounds, reason } = ai.result;
    const types = Object.entries(ai.result.missing).map(([type, n]) => `${t(`type.${type}`)} × ${n}`).join(' · ');
    const trace = rounds.map((round, i) => `<div>${rounds.length > 1 ? `<strong>${t('aiRound', { n: i + 1, kept: round.kept })}</strong>` : ''}${esc(modelText(round, true))}</div>`).join('');
    box.innerHTML = `<b>${t(missing ? 'pendingCount' : 'addedCount', { n: asked - missing, asked })}</b>
      ${missing ? `<p>${esc(reason)}</p><p>${t('stillNeed', { types })}</p>${ai.result.bankShortage ? (asked > missing ? button('useBankReady', t('useBankReady',{n:asked-missing}), 'primary') : '') : (asked > missing ? `<p>${t('pendingNote')}</p>` : '') + button('aiMissing', t('onlyMissing', { n: missing }), 'primary', 'data-icon="magic"')}` : ''}
      ${trace ? `<details open><summary>${t('modelHistory')}</summary>${trace}</details>` : ''}`;
  }
  const refill = box.querySelector('[data-do="aiMissing"],[data-do="useBankReady"]');
  if (refill) refill.disabled = Boolean(aiWork) || total > room || waits;
}
function modelText(trace, finished = false) {
  if (trace.bank) {
    const units = Array.isArray(trace.units) && trace.units.length ? trace.units.join('、') : '';
    return units ? t('mathBankTrace', { units }) : t('mathBankTraceAll');
  }
  if(trace.local)return window.BuiI18n.pick('本機補題 · 已驗算及核對互動提示','Local supplement · arithmetic and interactive hint verified');
  return ['passage', 'write', 'review', 'blind'].flatMap(name => {
    const chain = trace.attempts?.[name];
    if (!chain?.length) return [];
    const status = trace.models?.[name] ? '' : finished ? t('notCompleted') : '…';
    return [`${t(`model.${name}`)}  ${chain.join(' → ')}${status}`];
  }).join('\n');
}
const stepper = type => `<div class="step"><span>${content.subject==='math'&&content.category==='data'?t('tool.chart'):t(`type.${type}`)}</span>${button('less', '−', 'icon', `data-type="${type}" aria-label="${esc(t('fewer', { type: t(`type.${type}`) }))}"`)}<input type="number" min="0" max="10" data-count="${type}" value="${ai.counts[type] || 0}" aria-label="${esc(t(`type.${type}`))}">${button('more', '＋', 'icon', `data-type="${type}" aria-label="${esc(t('moreOf', { type: t(`type.${type}`) }))}"`)}</div>`;
const aiSelect = (name, label, values, say) => field(t(label), `<select data-ai="${name}">${options(values, ai[name], say)}</select>`);
const aboutLength = value => t(english() ? 'aboutWords' : 'aboutN', { n: value });
function drawAi() {
  const box = document.getElementById('ai');
  if (!editable()) { box.hidden = true; return; }
  const mathBankMode = isMathBankMode();
  const title = `<h2 data-icon="magic">${t('aiTitle')}</h2><p class="aifor">${t(`subject.${content.subject}`)} · ${areaName(content, true)} · ${content.grade}${content.group ? ` · ${esc(content.group)}` : ''}</p>${!mathBankMode && meta.ai ? '<div class="ai-usage" id="aiUsage" hidden></div>' : ''}`;
  if (!meta.ai && !mathBankMode) { box.innerHTML = `${title}<p>${t('aiOff')}</p>`; return; }
  const area = areaNow(), types = aiTypes(area), heard = content.passage.mode === 'listen', first = ['text', 'script'].includes(area.source);
  suitArea(area);
  ai.style = ai.style || content.look?.style || STYLES[0];
  const pics = !mathBankMode && meta.ai ? `<fieldset id="picsbox"><legend>${t(first ? 'step3' : 'picsTitle')}</legend><p class="muted" id="picsnote"></p>${aiSelect('style', 'style', STYLES, value => t(`style.${value}`))}${button('allPics', t('picsMake'), 'primary', 'data-icon="magic"')}<div data-progress="illustrate"></div><small id="picmodels" style="overflow-wrap:anywhere"></small>${button('undoPics', t('picsUndo'), 'link', 'hidden')}</fieldset>` : '';
  if (!types.length) { box.innerHTML = `${title}<p>${t('aiNone')}</p>${pics}`; showAiWork(); if (!mathBankMode) mountAiUsage(box.querySelector('#aiUsage')); return; }
  const focus = areas.focusFor(area, content.grade);
  const units = mathBankMode ? mathUnitsForNow() : [];
  const unitPicker = units.length ? `<div class="focus"><b>${t('mathBankUnits')}</b> <small>${t('mathBankUnitsHow')}</small><div>${units.map(u => `<button type="button" data-do="unit" data-code="${esc(u.code)}" aria-pressed="${ai.units.includes(u.code)}">${esc(u.code)} ${esc(lang === 'en-US' && u.en ? u.en : u.name)}</button>`).join('')}</div></div>` : '';
  const folded = !mathBankMode && !first && area.source !== 'sound' && (area.source === 'any' || (area.extra && showsPassage(area)));
  const opened = [...box.querySelectorAll('details[open]')].map(node => node.id);
  const fold = (id, summary, inside) => `<details id="${id}" ${opened.includes(id) ? 'open' : ''}><summary>${summary}</summary>${inside}</details>`;
  const text = `<div class="row">${aiSelect('genre', heard ? 'scriptKind' : 'genre', genresNow(area), value => t(`genre.${value}`))}${heard ? aiSelect('length', 'length', sizes(TIMES), value => t(`time.${sizes(TIMES).indexOf(value)}`)) : aiSelect('length', 'length', sizes(LENGTHS), aboutLength)}</div>
    ${field(t('words'), `<input data-ai="words" value="${esc(ai.words)}" ${['chinese', 'english'].includes(content.subject) ? `placeholder="${esc(t(english() ? 'wordsExampleEn' : 'wordsExample'))}"` : ''}>`)}${button('aiPassage', t(heard ? 'makeScript' : 'makePassage'), first ? 'primary' : 'ghost', 'data-icon="magic"')}<div data-progress="passage"></div><div class="aiModels" id="passageModel"></div>`;
  const task = area.task === 'write' ? `<fieldset><legend>${t('writeTask')}</legend><div class="row">${aiSelect('writing', 'genre', area.genres, value => t(`genre.${value}`))}${aiSelect('min', 'writeMin', sizes(LEAST), value => t(english() ? 'wordsN' : 'charsN', { n: value }))}</div><label class="tick"><input type="checkbox" data-ai-check="give" ${ai.give ? 'checked' : ''}> ${t('giveWords')}</label></fieldset>`
    : area.task === 'speak' ? `<fieldset><legend>${t('speakTask')}</legend><div class="row">${aiSelect('kind', 'speakKind', ['read', 'talk', 'answer'], value => t(`speak.${value}`))}${ai.kind === 'read' ? aiSelect('long', 'length', sizes(ALOUD), aboutLength) : ''}</div></fieldset>` : '';
  const usual = [...Object.keys(area.counts), ...types.filter(type => !(type in area.counts))], shown = usual.length <= 8 ? usual : usual.slice(0, 6), rest = usual.slice(shown.length);
  if (rest.some(type => ai.counts[type])) opened.push('moretypes');
  const instruments=areas.mathTools(content.grade,content.category);
  const picker = content.subject==='math' && content.category==='data' ? '<p class="muted">'+pair(['每題都要看圖作答。可在上方選擇圖種。','Choose a graph above. Every question uses a graph.'])+'</p>' : types.includes('tool') ? aiSelect('instrument','toolKind',['',...instrumentChoices(instruments).filter(canUseUnit)],id=>id?t('tool.'+id):t('chooseInstrument')) : '';
  const ask = `${picker}<div class="counts">${shown.map(stepper).join('')}</div>${rest.length ? fold('moretypes', t('otherTypes'), `<div class="counts">${rest.map(stepper).join('')}</div>`) : ''}<p class="muted" id="asknote"></p>${button('aiQuestions', '', 'primary', 'data-icon="magic"')}<div data-progress="questions"></div><div id="aiResult" aria-live="polite" hidden></div>`;
  box.innerHTML = `${title}${mathBankMode ? '' : writerField()}
    ${focus.length ? `<div class="focus"><b>${t('focus')}</b> <small>${t('focusHow')}</small><div>${focus.map(item => `<button type="button" data-do="focus" data-name="${esc(item[0])}" aria-pressed="${ai.focus.includes(item[0])}">${esc(pair(item))}</button>`).join('')}</div></div>` : ''}
    ${unitPicker}
    ${field(t('topic'), `<input data-ai="topic" value="${esc(ai.topic)}" maxlength="400" placeholder="${esc(exampleOf())}">`)}${aiSelect('level', 'level', ['easy', 'normal', 'hard', 'ncs'], value => t(`level.${value}`))}
    ${first ? `<fieldset><legend>${t(heard ? 'step1Script' : 'step1')}</legend>${text}</fieldset>` : ''}${task}
    <fieldset><legend>${t(first ? 'step2' : 'makeTitle')}</legend>${ask}</fieldset>${pics}${folded ? fold('withtext', t('withText'), `<p class="muted">${t('withTextNote')}</p>${text}`) : ''}<p class="muted ainote">${t('aiNote')}</p>`;
  if (!mathBankMode) mountAiUsage(box.querySelector('#aiUsage'));
  showAiWork();
}
// What the teacher picked and typed, in the language of the homework.
const topicNow = () => [...areaNow().focus.filter(([zh]) => ai.focus.includes(zh)).map(([zh, en]) => english() ? en : zh), ...(ai.units || []), ai.topic.trim(), ai.counts.tool && ai.instrument ? t('tool.'+ai.instrument) : ''].filter(Boolean).join('；');
const askTask = () => ({ instrument:ai.instrument, genre: ai.writing && t(`genre.${ai.writing}`), min: ai.min, give: ai.give, kind: ai.kind, length: ai.long });
const askScope = () => JSON.stringify([ai.at, content.grade, ai.level, ai.focus, ai.units, topicNow(), passageNow(), content.passage.mode, ai.counts, askTask(), content.questions.map(item => item.id)]);
const askBody = counts => ({ homeworkId: homework.id, topic: topicNow(), focus: ai.focus, units: ai.units, passage: passageNow(), listening: content.passage.mode === 'listen', counts, avoid: content.questions.map(core.questionCue), task: askTask() });
function stopReason({ stop = 'unavailable', issues = [] }) {
  if (stop !== 'stalled') return t(`stop.${stop}`);
  const reasons = issues.map(key => t(`issue.${key}`)).join(' ');
  return [t('stop.stalled'), reasons, t('stop.retry')].filter(Boolean).join(' ');
}
function generateQuestions(previous) {
  const counts = { ...(previous?.missing || ai.counts) }, scope = askScope(), pending = previous?.pending || [];
  if (previous && previous.scope !== scope) return;
  return helperWork('questions', 'start', async progress => {
    const body = askBody(counts), asked = totalAsked(), rounds = previous?.rounds || [];
    body.avoid.unshift(...pending.map(core.questionCue));
    let made;
    try {
      made = await runAi('questions', body, now => progress(now.round ? { ...now, asked, round: rounds.length + now.round, kept: pending.length + now.kept } : now));
    } catch (error) {
      if (error.incomplete) made = error.incomplete;
      else if (error.offline || error.code === 'AI_TIMEOUT') made = { questions: [], stop: error.offline ? 'offline' : 'timeout' };
      else throw error;
    }
    if (scope !== askScope()) throw new Error(t('aiChanged'));
    // Count each type independently, including on resume and with an older server.
    const missing = { ...ai.counts }, ready = [];
    for (const question of [...pending, ...made.questions, ...(made.pending || [])]) {
      if (!missing[question.type]) continue;
      ready.push(question);
      missing[question.type]--;
    }
    for (const type of Object.keys(missing)) if (!missing[type]) delete missing[type];
    const complete = ready.length === asked && !Object.keys(missing).length;
    if (complete) {
      if (content.questions.length + asked > core.MAX_QUESTIONS) throw new Error(t('tooMany', { n: core.MAX_QUESTIONS }));
      add(ready, true);
    }
    const reason = complete ? '' : stopReason(made);
    ai.result = { bankShortage: made.stop === 'bankShortage', scope: askScope(), asked, missing, pending: complete ? [] : ready, reason, rounds: [...rounds, ...(made.rounds || [])] };
    toast(complete ? t('madeAll', { n: asked }) : t('madeSome', { n: ready.length, asked }) + ' ' + reason, !complete);
  });
}
function drawAll() { drawPassage(); drawWords(); drawQuestions(); drawAdders(); drawAi(); drawSpeech(); }
const availableCategories=()=>content.subject==='math'?areas.mathAreas(content.grade):areas.idsOf(content.subject);
const areaOptions = () => options(availableCategories(), content.category, id => areaName({ ...content, category: id }, true));
const printLink = (id, from) => `<a class="ghost" href="#print/${id}/${from}" data-icon="file">${t('sheet.open')}</a>`;
function drawGroupField(resetMissing = false) {
  const box = document.getElementById('groupField'), setup = app.querySelector('.setup');
  if (!box || !setup) return;
  const available = groupsFor(rosterData, content.grade, content.subject);
  if (resetMissing && content.group && !available.includes(content.group)) content.group = '';
  const choices = content.group && !available.includes(content.group) ? sortGroups([...available, content.group]) : available;
  const shown = Boolean(SUBJECT_GROUP[content.subject] && choices.length);
  box.hidden = !shown;
  setup.classList.toggle('has-group', shown);
  if (shown) box.querySelector('[data-c="group"]').innerHTML = options(['', ...choices], content.group, value => value || t('allGroups'));
}
async function edit(id) {
  let audienceText = '';
  ([{ homework, mine, clips, readings, audienceText }] = await Promise.all([api(`/${id}`), loadRoster(true).catch(() => rosterData || { classes: [], students: [] })]));
  speech = homework.speech; savedSpeech = JSON.stringify(speech); heard = ''; addText = false;
  content = homework.content;
  content.category = areas.areaOf(content);
  content.group = SUBJECT_GROUP[content.subject] ? (content.group || '') : '';
  saveState = 'saved';
  const draft = editable();
  // Questions made before quotes were put right are put right when opened.
  let mended = false;
  if (draft && content.passage.text) for (const question of content.questions) if (question.evidence) { const said = core.supported(content.passage.text, question.evidence); if (said !== question.evidence) { question.evidence = said; mended = true; } }
  app.innerHTML = `<header class="top"><button type="button" class="ghost" data-do="leave">← ${t('backList')}</button><h1>${esc(t(draft ? 'editTitle' : 'viewTitle'))}</h1><span class="saved" role="status"></span>${printLink(id, 'edit')}${button('try', t('trial'))}${draft ? button('publish', `${t('publish')} →`, 'primary') : `<a class="primary" href="#results/${id}">${t('results')}</a>`}</header>
    <div class="editor"><section class="panel setup">${draft ? `${field(t('name'), `<input data-c="title" value="${esc(content.title)}" maxlength="120" placeholder="${esc(nameExample())}">`)}${field(t('subject'), `<select data-c="subject">${options(SUBJECTS, content.subject, value => t(`subject.${value}`))}</select>`)}${field(t('grade'), `<select data-c="grade">${options(GRADES, content.grade, value => value)}</select>`)}<label class="field" id="groupField" hidden><span>${t('group')}</span><select data-c="group"></select></label>${field(t('category'), `<select data-c="category">${areaOptions()}</select>`)}`
      : `<div><h2>${esc(content.title)}</h2><p>${t(`subject.${content.subject}`)} · ${areaName(content, true)} · ${content.grade}${content.group ? ` · ${esc(content.group)}` : audienceText ? ` · ${esc(formatAudience(audienceText))}` : ''}</p><p class="notice">${t(mine ? 'lockedNote' : 'othersNote')}</p><div class="row">${mine ? button('withdraw', t('withdraw')) : ''}${button('copyThis', t('copyToEdit'))}</div></div>`}</section>
      <aside class="panel" id="ai"></aside>
      <div class="maincol">${draft?'<label id="prepConsent" class="notice tick" '+(content.subject==='math'?'':'hidden')+'><input type="checkbox" id="prepareMathHints"> '+esc(window.BuiI18n.pick('我同意在本次編輯儲存及發佈時，將本機無法辨認的數學題文遮蓋姓名後交給 Cloudflare AI 預備提示。請勿輸入個人資料。取消勾選可停止後續傳送。','I agree to send unrecognised maths questions with names masked to Cloudflare AI for hint preparation on save and publish in this editing session. Omit personal details. Uncheck to stop future requests.'))+'</label>':''}${draft ? '<section class="panel" id="words"></section>' : ''}<section class="panel" id="passage"></section><h2 class="qtitle">${t('questions')} <em id="count">${content.questions.length}</em></h2><div id="questions"></div>
      ${draft ? '<section class="panel adders" id="adders"></section>' : ''}<section class="panel" id="speech"></section></div></div><input type="file" id="file" accept="image/*" hidden>`;
  if (mended) changed();
  if (draft) { drawGroupField(); drawAll(); } else { drawPassage(); drawQuestions(); drawAi(); drawSpeech(); }
  showSaved();
  app.onclick = editorClick;
  app.oninput = editorInput;
  app.onpointerdown = boardDown;
  app.onkeydown = boardKey;
  app.onchange = event => { const { c } = event.target.dataset;
    if (['subject', 'grade', 'group', 'category'].includes(c)) {
      if (c === 'subject') { const consent=document.getElementById('prepConsent'); if(consent){consent.hidden=content.subject!=='math';consent.querySelector('input').checked=false;} const ids = availableCategories(); setArea(ids.includes(content.category) ? content.category : ids[0]); app.querySelector('[data-c="category"]').innerHTML = areaOptions(); drawGroupField(true); }
      if (c === 'grade'){
        drawGroupField(true);
        if(content.subject==='math'){
          if(!availableCategories().includes(content.category))setArea('number');
          app.querySelector('[data-c="category"]').innerHTML=areaOptions();
          drawAdders();
        }
      }
      if (c === 'group') content.group = event.target.value;
      if (c === 'category') setArea(event.target.value);
      if (c === 'grade' || c === 'group') { drawAi(); changed(); } else { drawAll(); changed(); }
      app.querySelector('[data-c="title"]').placeholder = nameExample();
    }
    if (event.target.dataset.ai === 'kind') drawAi(); if (event.target.dataset.voice !== undefined) { speech.voice = event.target.value; keepSpeech(); } if (event.target.dataset.cCheck) drawSpeech(); if (event.target.dataset.p === 'mode') { drawPassage(); drawAi(); drawSpeech(); } if (event.target.dataset.redraw || event.target.dataset.checkField) drawQuestions(); };
}
const cardOf = target => target.closest('.qcard');
const questionOf = target => content.questions.find(item => item.id === cardOf(target)?.dataset.id);
const linesOf = value => value.split('\n').map(line => line.trim()).filter(Boolean);
function editorInput(event) {
  const { target } = event, data = target.dataset;
  if (data.ai) {
    ai[data.ai] = target.value;
    if(data.ai==='instrument') ai.customCounts=true;
    if (data.ai==='instrument' && target.value && !ai.counts.tool) {
      ai.counts.tool=1;
      app.querySelector('[data-count="tool"]').value=1;
    }
    if (data.ai === 'min') ai.own = true;
    if (modelRoles.includes(data.ai)) {
      try { localStorage.setItem(writerKey(data.ai), ai[data.ai]); } catch { /* session only */ }
      refreshWriter();
    }
    refreshAsk();
    return;
  }
  if (data.aiCheck) { ai[data.aiCheck] = target.checked; refreshAsk(); return; }
  if (data.count) { ai.customCounts=true; ai.counts[data.count] = Math.min(10, Math.max(0, Number.parseInt(target.value, 10) || 0)); refreshAsk(); return; }
  if (target.id === 'prepareMathHints') { if(editable()) changed(); return; }
  if (target.id === 'wordlist') return;
  if (!editable()) return;
  if (data.c === 'category') return; // Set when the choice is made.
  if (data.c) content[data.c] = target.value;
  else if (data.cCheck) content[data.cCheck] = target.checked;
  else if (data.p) { content.passage[data.p] = data.number ? Number(target.value) : target.value; if (data.p === 'text') refreshAsk(); }
  else {
    const question = questionOf(target);
    if (!question) return;
    const before = suggested(question);
    if (data.f) question[data.f] = data.list ? target.value.split(/[、,，\n]/).map(item => item.trim()).filter(Boolean) : data.number ? Number(target.value) : target.value;
    else if (data.label) question.labels[data.label].text = target.value;
    else if (data.checkField) question[data.checkField] = target.checked;
    else if (data.spare) {
      const word = question.spare[data.spare], rest = (question.extras || []).filter(item => !core.sameText(item, word));
      question.extras = target.checked ? [...rest, word] : rest;
      cardOf(target).querySelector('[data-f="extras"]').value = question.extras.join('、');
    }
    else if (data.option) question.options[data.option] = target.value;
    else if (data.answer && question.type === 'multi') question.answers = target.checked ? [...question.answers, Number(data.answer)].sort((a, b) => a - b) : question.answers.filter(i => i !== Number(data.answer));
    else if (data.answer) question.answer = Number(data.answer);
    else if (data.group) question.groups[data.group].name = target.value;
    else if (data.groupItems) question.groups[data.groupItems].items = linesOf(target.value);
    else if (data.lines) question[data.lines] = linesOf(target.value);
    else if (data.orders) question[data.orders] = linesOf(target.value).map(line => line.split(/[／/|]/).map(item => item.trim()).filter(Boolean));
    else if (data.pair) { const [row, side] = data.pair.split('-'); question.pairs[row][side] = target.value; }
    else if (data.bar) { const [row, part] = data.bar.split('-'); question.bars[row][part] = part === 'value' ? Math.max(0, Number.parseInt(target.value, 10) || 0) : target.value; }
    else if ('time' in data) question.time = core.parseTime(target.value) ?? -1;
    if (data.f === 'tool') { for (const name of ['mode', 'answer', 'parts', 'time', 'step', 'tick', 'start', 'major', 'minor', 'unit', 'bars', 'title','sides','chartKind']) delete question[name]; toolFields(question); }
    if (question.type==='tool' && Object.hasOwn(core.UNIT_TASKS,question.tool)) {
      const task = core.unitTask(question.tool,question.major,question.minor);
      question.prompt = task?.prompt || '';
      cardOf(target).querySelector('[data-f="prompt"]').value=question.prompt;
      question.answer = task?.answer || '';
      question.unit = core.UNIT_TASKS[question.tool].small;
    }
    if (question.type==='tool' && Object.hasOwn(core.DIAGRAMS,question.tool)) {
      question.tick = Math.max(question.tick,question.start+1);
      Object.assign(question,core.reading(question.tool,question.step,question.tick,question.start,question.unit));
    }
    if (data.f !== 'prompt' && ['tool', 'speak'].includes(question.type)) suggest(question, before, cardOf(target));
    if (data.f === 'extras') cardOf(target).querySelectorAll('[data-spare]').forEach(box => { box.checked = chosen(question, question.spare[box.dataset.spare]); });
    const preview = cardOf(target).querySelector('.preview');
    if (preview && !data.redraw) preview.innerHTML = previewOf(question);
    if (data.f === 'lang') question.write = question.lang === 'zh';
    if (question.type === 'word' && data.f === 'word') { question.word = question.word.trim(); lookUp(question); }
    if (data.f === 'jyutping') cardOf(target).querySelector('.readings').innerHTML = readingChoices(question);
    // The platform does the sum itself, so the stored answer follows it.
    if (data.f === 'expression') { const worked = core.evaluate(target.value); if (worked) { question.answer = core.showNumber(worked, /\//.test(target.value)); cardOf(target).querySelector('[data-f="answer"]').value = question.answer; } }
    cardOf(target).querySelector('.problems').innerHTML = problemHtml(question);
  }
  changed();
}
// ---------------------------------------------------------------- places in a picture
const within = (value, from, to) => Math.round(Math.min(to, Math.max(from, value)) * 10) / 10;
function redrawCard(question, focus) {
  const card = app.querySelector(`.qcard[data-id="${question.id}"]`);
  const opened = card.querySelector('details')?.open;
  card.outerHTML = questionCard(question, content.questions.indexOf(question));
  const now = app.querySelector(`.qcard[data-id="${question.id}"]`);
  if (opened) now.querySelector('details').open = true;
  if (focus) now.querySelector(focus)?.focus();
  changed();
}
const newArea = (question, area) => { if (question.areas.length < 10) question.areas.push(area); else toast(t('tooManyAreas'), true); };
const newLabel = (question, x, y) => { if (question.labels.length < 12) question.labels.push({ x, y, text: '' }); else toast(t('tooManyLabels'), true); };
// Drag on the picture to frame a place, drag a frame to move it and its corner to
// resize it. For names, tap to put a number down and drag it to move it.
function boardDown(event) {
  const board = event.target.closest('[data-edit]');
  if (!board || event.button > 0 || event.target.closest('button')) return;
  const question = questionOf(board), box = board.getBoundingClientRect();
  const place = at => [within((at.clientX - box.left) / box.width * 100, 0, 100), within((at.clientY - box.top) / box.height * 100, 0, 100)];
  const [x, y] = place(event), spot = question.type === 'spot';
  const node = event.target.closest('[data-area],[data-dot]'), corner = event.target.closest('[data-corner]');
  const thing = node && (spot ? question.areas[node.dataset.area] : question.labels[node.dataset.dot]), before = thing && { ...thing };
  let drawn, frame, moved = false;
  const move = at => {
    if (!moved && Math.hypot(at.clientX - event.clientX, at.clientY - event.clientY) < 5) return;
    moved = true;
    const [nowX, nowY] = place(at);
    if (thing && corner) Object.assign(thing, { w: within(before.w + nowX - x, 3, 100 - before.x), h: within(before.h + nowY - y, 3, 100 - before.y) });
    else if (thing) Object.assign(thing, { x: within(before.x + nowX - x, 0, 100 - (before.w || 0)), y: within(before.y + nowY - y, 0, 100 - (before.h || 0)) });
    else if (spot) {
      frame = { x: Math.min(x, nowX), y: Math.min(y, nowY), w: within(Math.abs(nowX - x), 0, 100), h: within(Math.abs(nowY - y), 0, 100) };
      if (!drawn) { drawn = document.createElement('i'); drawn.className = 'area'; board.append(drawn); }
      drawn.style.cssText = boxStyle(frame);
    }
    if (thing) { node.style.cssText = spot ? boxStyle(thing) : `left:${thing.x}%;top:${thing.y}%`; }
  };
  const end = ending => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
    drawn?.remove();
    if (ending.type === 'pointercancel') { if (thing) { Object.assign(thing, before); redrawCard(question); } return; }
    if (thing) { if (moved) redrawCard(question); return; }
    if (spot) newArea(question, frame && frame.w >= 3 && frame.h >= 3 ? frame : { x: within(x - 7, 0, 86), y: within(y - 7, 0, 86), w: 14, h: 14 });
    else if (!moved) newLabel(question, x, y);
    else return;
    redrawCard(question, spot ? '' : '.labelrows > div:last-child input');
  };
  addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
}
// The same with a keyboard: arrows move, Shift and arrows resize, Delete removes.
function boardKey(event) {
  if (!event.target.matches('[data-area],[data-dot]')) return;
  const question = questionOf(event.target), spot = question.type === 'spot', i = Number(event.target.dataset.area ?? event.target.dataset.dot);
  const list = spot ? question.areas : question.labels, thing = list[i];
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
  if (step && spot && event.shiftKey) Object.assign(thing, { w: within(thing.w + step[0], 3, 100 - thing.x), h: within(thing.h + step[1], 3, 100 - thing.y) });
  else if (step) Object.assign(thing, { x: within(thing.x + step[0], 0, 100 - (thing.w || 0)), y: within(thing.y + step[1], 0, 100 - (thing.h || 0)) });
  else if (['Delete', 'Backspace'].includes(event.key)) list.splice(i, 1);
  else return;
  event.preventDefault();
  redrawCard(question, `[data-${spot ? 'area' : 'dot'}="${i}"]`);
}
function add(questions, byAi = false) {
  if(content.subject==='math' && questions.some(q=>q.type==='short')){
    toast(t('noMathShort'),true);
    questions=questions.filter(q=>q.type!=='short');
  }
  const room = core.MAX_QUESTIONS - content.questions.length;
  if (questions.length > room) toast(t('tooMany', { n: core.MAX_QUESTIONS }), true);
  const added = questions.slice(0, room).map(question => ({ ...question, id: question.id || newId(), ...(byAi && !question.localSupplement && !question.bankId ? { byAi: true } : {}) }));
  content.questions.push(...added);
  drawQuestions(); changed();
  if (added[0]) app.querySelector(`[data-id="${added[0].id}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  return added.length;
}
// The bar for AI work: { step, percent } from the server, or nothing to take it away.
function setBar(box, work) {
  if (!box) return;
  if (!work) { box.innerHTML = ''; return; }
  if (!box.firstChild) box.innerHTML = '<div class="aiprogress" role="progressbar" aria-valuemin="0" aria-valuemax="100"><p><span></span><b></b></p><i><u style="width:0"></u></i></div><div class="aiModels" aria-live="polite"></div>';
  const bar = box.firstChild, say = t(`step.${work.step}`);
  bar.setAttribute('aria-valuenow', work.percent);
  bar.setAttribute('aria-label', say);
  bar.querySelector('span').textContent = say;
  bar.querySelector('b').textContent = `${work.percent}%`;
  bar.querySelector('u').style.width = `${work.percent}%`;
  const info = [work.round > 1 ? t('refillProgress', { n: work.round, kept: work.kept, asked: work.asked }) : '', modelText(work)].filter(Boolean).join('\n');
  if (bar.nextElementSibling.textContent !== info) bar.nextElementSibling.textContent = info;
}
async function runAi(kind, body, progress) {
  const { id } = homework;
  try {
    const model = ['passage', 'questions', 'distractors'].includes(kind) ? ai.model : undefined;
    const { job } = await api(`/ai/${kind}`, { method: 'POST', body: { subject: content.subject, category: content.category, grade: content.grade, level: ai.level, model, ...(kind === 'questions' ? { reviewModel: ai.reviewModel, blindModel: ai.blindModel } : {}), ...body } });
    const made = await finished(job, progress, kind === 'illustrate' ? 15 : 5);
    // What was asked for one homework never lands in another.
    if (homework?.id !== id || !editable()) throw new Error(t('aiLeft'));
    return made;
  } finally {
    refreshAiUsage();
  }
}
// The helper may be drawn again while the AI works, so its bar and buttons follow this.
let aiWork = null;
function showAiWork() {
  refreshWriter();
  for (const box of app.querySelectorAll('[data-progress]')) setBar(box, aiWork?.kind === box.dataset.progress ? aiWork : null);
  const write = app.querySelector('[data-do="aiPassage"]');
  if (write) write.disabled = Boolean(aiWork);
  refreshAsk();
  refreshPics();
}
async function helperWork(kind, step, run) {
  if (aiWork) return;
  const progress = now => { aiWork = { kind, ...now }; showAiWork(); };
  progress({ step, percent: 1 });
  try { await run(progress); } catch (error) { toast(error.message, true); }
  finally { aiWork = null; showAiWork(); }
}
async function finished(job, progress = () => {}, minutes = 5) {
  const until = Date.now() + minutes * 60000;
  let misses = 0, firstPoll = true;
  while (Date.now() < until) {
    await new Promise(resolve => setTimeout(resolve, firstPoll ? 120 : 1000));
    firstPoll = false;
    let state;
    try { state = await api(`/ai/${job}`, { timeout: 12000 }); misses = 0; } catch (error) { if (!error.offline || ++misses > 8) throw error; continue; }
    if (state.progress) progress(state.progress);
    if (state.done) { if (state.error) throw Object.assign(new Error(window.BuiI18n.server(state.error.message)), state.error, { message: window.BuiI18n.server(state.error.message) }); return state.result; }
  }
  throw Object.assign(new Error(t('aiSlow')), { code: 'AI_TIMEOUT' });
}
function pickFile(accept = 'image/*') {
  return new Promise(resolve => { const input = document.getElementById('file'); input.accept = accept; input.value = ''; input.onchange = () => resolve(input.files[0] || null); input.click(); });
}
const dataUrl = blob => new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(blob); });
async function upload(blob, long) { return (await api('/media', { method: 'POST', body: { data: await dataUrl(blob), ...(long ? { long } : {}) }, timeout: 90000 })).id; }
const lengthOf = blob => new Promise(resolve => { const player = new Audio(URL.createObjectURL(blob)); player.onloadedmetadata = () => resolve(player.duration); player.onerror = () => resolve(0); });

// ---------------------------------------------------------------- recorded reading
const cleanQuestions = () => content.questions.map(core.clean).filter(Boolean);
const readingNow = () => core.readingGroups({ ...content, questions: cleanQuestions() });
// "old": made before the voice's misreadings were known. Pupils still hear it.
const missingNow = () => readingNow().filter(group => !clips[group.key] || clips[group.key].old).length;
function drawSpeech() {
  const box = document.getElementById('speech');
  if (!box) return;
  box.hidden = !mine;
  if (!mine) return;
  const groups = readingNow(), missing = missingNow(), working = making?.id === homework.id ? making : null, altered = JSON.stringify(speech) !== savedSpeech;
  const name = key => { const at = content.questions.findIndex(item => key.slice(2) === item.id); return at < 0 ? `${t(content.passage.mode === 'listen' ? 'listening' : 'passage')}${groups.filter(group => /^p\d/.test(group.key)).length > 1 ? ` ${Number(key.slice(1)) + 1}` : ''}` : `${t('questionN', { n: at + 1 })}${/^l:/.test(key) ? ` ${t('listening')}` : ''}`; };
  box.innerHTML = `<h2 data-icon="sound">${t('readingTitle')}</h2>${editable() ? `<label class="tick"><input type="checkbox" data-c-check="readAloud" ${content.readAloud === false ? '' : 'checked'}> ${t('allowReading')}</label>` : ''}
    ${!meta.speech ? `<p class="notice">${t('speechOff')}</p>` : !groups.length ? `<p class="muted">${t('nothingToRead')}</p>` : `<p class="muted">${t('readingNote')}</p>
    <div class="row voicepick">${field(t('voice'), `<select data-voice ${working ? 'disabled' : ''}>${options(meta.voices, speech.voice, value => t(`voice.${value}`))}</select>`)}${button('sampleVoice', t('tryVoice'), 'ghost', 'data-icon="play"')}</div>
    ${content.subject === 'putonghua' ? '' : `<div class="fixes"><b>${t('fixTitle')}</b>${speech.fixes.map((fix, i) => `<span class="fix"><b>${esc(fix.word)}</b> ${esc(fix.jyutping)}${button('hearFix', '', 'icon', `data-icon="play" data-i="${i}" aria-label="${esc(t('listen'))}"`)}${working ? '' : button('dropFix', '×', 'icon', `data-i="${i}" aria-label="${esc(t('delete'))}"`)}</span>`).join('')}${working ? '' : button('addFix', `＋ ${t('addFix')}`, 'link')}</div>
    ${readings.fixed.length ? `<div class="fixes"><b>${t('autoFixed')}</b>${readings.fixed.map(item => `<span class="fix"><b>${esc(item.word)}</b> ${esc(item.jyutping)}${button('hearWord', '', 'icon', `data-icon="play" data-word="${esc(item.word)}" data-jyutping="${esc(item.jyutping)}" aria-label="${esc(t('listen'))}"`)}</span>`).join('')}</div>` : ''}
    ${readings.doubts.length && !working ? `<div class="notice doubts"><p>${t('doubtHow')}</p><div class="fixes">${readings.doubts.map(item => button('doubt', esc(item.word), 'ghost', `data-icon="sound" data-word="${esc(item.word)}"`)).join('')}</div></div>` : ''}`}
    <p class="readingstate" role="status" ${working ? '' : `data-icon="${missing || altered ? 'warning' : 'check'}"`}>${working ? `<span class="spin"></span>${t('makingReading', working)}` : missing || altered ? (altered && !missing ? t('readingChanged') : t(groups.some(group => clips[group.key]?.old) ? 'readingOld' : 'readingMissing', { n: missing, total: groups.length })) : t('readingReady', { n: groups.length })}</p>
    ${working || (!missing && !altered) ? '' : button('makeReading', t(missing === groups.length ? 'makeReading' : 'updateReading'), 'primary')}
    <div class="heard">${groups.filter(group => clips[group.key]).map(group => button('hearGroup', esc(name(group.key)), 'ghost', `data-icon="${heard === group.key ? 'stop' : 'play'}" data-key="${esc(group.key)}"`)).join('')}</div>`}`;
}
// A draft's voice is kept at once. For homework already given out it is kept only
// when the new recordings are ready, so pupils go on hearing the old ones.
async function keepSpeech() {
  drawSpeech();
  if (!editable()) return;
  try { const data = await api(`/${homework.id}/speech`, { method: 'PUT', body: speech }); savedSpeech = JSON.stringify(data.speech); ({ clips, readings } = data); } catch (error) { toast(error.message, true); }
  drawSpeech();
}
async function makeReading() {
  if (editable() && !await save()) throw new Error(t('save.failed'));
  const { id } = homework, wanted = JSON.stringify(speech);
  making = { id, done: 0, total: missingNow() || readingNow().length };
  drawSpeech();
  try {
    const { job } = await api(`/${id}/speech`, { method: 'POST', body: speech });
    const { groups, readings: found } = await finished(job, progress => { making = { id, ...progress }; drawSpeech(); });
    if (homework?.id === id) { clips = groups; readings = found; savedSpeech = wanted; }
  } finally { making = null; drawSpeech(); }
}
const hearGroup = key => {
  const again = heard === key;
  hush(); heard = '';
  if (!again) { heard = key; prepareSound()(media(clips[key].clip), () => { if (heard === key) { heard = ''; drawSpeech(); } }); }
  drawSpeech();
};
async function hearSample(target, body) {
  if (heard) { heard = ''; drawSpeech(); }
  const play = prepareSound();
  await working(target, '', async () => play((await api('/speech/sample', { method: 'POST', body })).sound));
}
// The teacher types the word, sees every reading each character can have, and picks.
function fixDialog(start = '') {
  const node = dialog(`<h2>${t('addFix')}</h2>${field(t('fixWord'), `<input id="fixword" maxlength="12" placeholder="${esc(t('fixExample'))}">`, t('fixHow'))}<div class="readings"></div><div hidden id="fixrest">${field(t('jyutping'), '<input id="jyutping" autocapitalize="none" autocomplete="off" spellcheck="false">', t('jyutpingHow'))}</div>
    <div class="actions"><button type="button" class="ghost" data-close>${t('cancel')}</button><button type="button" class="ghost" id="showreadings">${t('showReadings')}</button><button type="button" class="ghost" id="tryfix" data-icon="play" hidden>${t('listen')}</button><button type="button" class="primary" id="savefix" hidden>${t('useReading')}</button></div>`);
  const find = id => node.querySelector(`#${id}`), word = find('fixword'), sound = find('jyutping');
  const known = shown => { find('fixrest').hidden = find('tryfix').hidden = find('savefix').hidden = !shown; find('showreadings').hidden = shown; if (!shown) node.querySelector('.readings').innerHTML = ''; };
  const valid = () => core.parseJyutping(sound.value)?.length === Array.from(word.value.trim()).length;
  const mark = () => { const now = core.parseJyutping(sound.value) || []; node.querySelectorAll('[data-reading]').forEach(item => item.classList.toggle('on', now[item.dataset.at] === item.dataset.reading)); };
  word.oninput = () => known(false);
  word.onkeydown = event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); find('showreadings').click(); } };
  sound.oninput = mark;
  find('showreadings').onclick = event => working(event.currentTarget, t('opening'), async () => {
    const { characters } = await api(`/speech/readings?word=${encodeURIComponent(word.value.trim())}`);
    const now = speech.fixes.find(fix => fix.word === word.value.trim());
    sound.value = now?.jyutping || characters.map(item => item.readings[0] || '').join(' ');
    node.querySelector('.readings').innerHTML = characters.map((item, i) => `<div><b>${esc(item.char)}</b>${item.readings.map(reading => `<button type="button" data-at="${i}" data-reading="${esc(reading)}">${esc(reading)}</button>`).join('')}</div>`).join('');
    known(true); mark();
  });
  node.querySelector('.readings').onclick = event => {
    const chosen = event.target.closest('[data-reading]');
    if (!chosen) return;
    const picked = [...node.querySelectorAll('.readings > div')].map((row, i) => String(i) === chosen.dataset.at ? chosen.dataset.reading : row.querySelector('.on')?.dataset.reading || row.querySelector('[data-reading]')?.dataset.reading || '');
    sound.value = picked.join(' '); mark();
  };
  find('tryfix').onclick = event => valid() ? hearSample(event.currentTarget, { voice: speech.voice, word: word.value.trim(), jyutping: sound.value }) : toast(t('badJyutping'), true);
  find('savefix').onclick = () => {
    if (!valid()) { toast(t('badJyutping'), true); return; }
    const fix = { word: word.value.trim(), jyutping: core.parseJyutping(sound.value).join(' ') };
    speech.fixes = [...speech.fixes.filter(item => item.word !== fix.word), fix];
    node.close();
    if (!readingNow().some(group => group.parts.some(part => part.say.includes(fix.word)))) toast(t('fixUnused', { word: fix.word }), true);
    keepSpeech();
  };
  node.addEventListener('close', hush);
  if (start) { word.value = start; find('showreadings').click(); } else word.focus();
}

// What pictures for a question are about: its own recording, or the homework's text.
const storyOf = question => (question?.type === 'listen' && question.script) || content.passage.text || '';
/** A picture for one choice, drawn to match those the question already has. */
function matchPicture(question, i) {
  if (!question.options[i].trim()) { toast(t('optionsFirst'), true); return; }
  let look = { ...content.look }, scene = '', image = null, force = false, who = false;
  const node = dialog(`<h2 data-icon="magic">${t('aiImage')}</h2><p class="muted">${t('picsHow')}</p>
    <div class="row">${field(t('look'), `<textarea rows="2" maxlength="200" id="look" placeholder="${esc(t('lookExample'))}">${esc(look.text || '')}</textarea>`)}${field(t('style'), `<select id="style">${options(STYLES, look.style || 'storybook', value => t(`style.${value}`))}</select>`)}</div>
    <div class="picset"></div><p class="notice" id="unfit" hidden></p><div id="drawbar" aria-live="polite"></div>
    <div class="actions"><button type="button" class="ghost" data-close>${t('cancel')}</button><button type="button" class="ghost" id="make" data-icon="magic"></button><button type="button" class="primary" id="use" disabled>${t('useImage')}</button></div>`, 'big');
  const find = id => node.querySelector(`#${id}`), set = node.querySelector('.picset');
  function paint() {
    const shown = image || question.images?.[i];
    set.innerHTML = `<figure>${shown ? `<img src="${media(shown)}" alt="">` : '<div class="blank" data-icon="image"></div>'}<figcaption><b>${'ABCDEF'[i]}</b> ${esc(question.options[i])}</figcaption>${scene ? `<textarea rows="2" maxlength="120" data-scene="${i}" aria-label="${esc(t('sceneOf', { n: 'ABCDEF'[i] }))}">${esc(scene)}</textarea>` : ''}</figure>`;
    find('make').textContent = t(force && !image ? 'drawAnyway' : image ? 'drawAgainOne' : 'draw');
    find('use').disabled = !image;
  }
  find('make').onclick = async () => {
    look = { ...(look.text === find('look').value.trim() ? look : { text: find('look').value.trim() }), style: find('style').value };
    for (const button of node.querySelectorAll('button:not([data-close]), textarea, select')) button.disabled = true;
    try {
      const result = await runAi('pictures', { assessment: pictureTasks(), passage: storyOf(question), prompt: question.prompt, options: question.options, look, style: look.style, force, wanted: [i], like: question.images?.find((item, n) => item && n !== i) || content.passage.images[0] || look.like, scenes: question.options.map((_, n) => n === i ? scene : '') }, now => setBar(find('drawbar'), now));
      Object.assign(look, result.look);
      who = result.who;
      find('look').value = look.text;
      scene = result.items[0].scene;
      image = result.items[0].image || image;
      force ||= !result.fits;
      find('unfit').hidden = Boolean(result.items[0].image);
      find('unfit').textContent = t('picsUnfit');
    } catch (error) { toast(error.message, true); }
    for (const button of node.querySelectorAll('button, textarea, select')) button.disabled = false;
    setBar(find('drawbar'), null);
    paint();
  };
  set.oninput = event => { scene = event.target.value.trim(); };
  find('use').onclick = () => {
    (question.images ||= [])[i] = image;
    if (who && !look.like) look.like = image;
    if (look.text) content.look = look;
    node.close(); drawQuestions(); changed();
  };
  paint();
}

// ---------------------------------------------------------------- pictures at one press
const STYLES = ['storybook', 'cartoon', 'realistic'];
const EACH = 104; // Neurons for one drawing, measured on 2026-12-27.
let lastPics = null;
const pictureTasks = () => content.questions.map(({ prompt, script, options }) => ({ prompt, script, options }));
function picturePlaces() {
  const { passage } = content;
  return { cover: Boolean(passage.mode !== 'listen' && passage.text.trim().length > 20 && !passage.images.length && showsPassage(areaNow())),
    questions: content.questions.filter(question => core.WITH_OPTIONS.includes(question.type) && question.options.length > 1 && question.options.every(option => option.trim()) && !question.images?.some(Boolean)) };
}
function refreshPics() {
  const box = document.getElementById('picsbox');
  if (!box) return;
  const { cover, questions } = picturePlaces(), many = questions.length + (cover ? 1 : 0);
  box.querySelector('#picsnote').textContent = many ? `${t('picsPlaces', { places: [cover ? t('picsPassage') : '', questions.length ? t('picsQuestions', { n: questions.length }) : ''].filter(Boolean).join(t('picsAnd')) })}${t('picsCost', { n: (Number(cover) + questions.reduce((n, q) => n + q.options.length, 0)) * EACH })}` : t('picsNone');
  box.querySelector('[data-do="allPics"]').disabled = Boolean(aiWork) || !many;
  box.querySelector('[data-do="undoPics"]').hidden = lastPics?.homework !== homework.id;
}
async function illustrate(progress) {
  const { cover, questions } = picturePlaces(), { passage } = content, before = passage.text;
  const words = new Map(questions.map(question => [question.id, question.options.join('\n')]));
  const look = { ...content.look, style: ai.style || content.look?.style || 'storybook' };
  if (passage.images[0]) look.like = passage.images[0];
  const assessment = JSON.stringify(pictureTasks());
  const made = await runAi('illustrate', { assessment: JSON.parse(assessment), existingCover: passage.images[0], passage: passage.text, title: passage.title, cover, look, style: look.style,
    questions: questions.map(({ id, prompt, script, options: list }) => ({ id, prompt, script, options: list })) }, progress);
  if (made.models) {
    const { planners, draw, review } = made.models;
    const note = document.getElementById('picmodels');
    if (note) note.textContent = [made.coverWarning && t('coverWarning'), planners.length && 'Prompt · ' + planners.join(', '), draw && 'Image · ' + draw, review && 'Review · ' + review].filter(Boolean).join(' / ');
  }
  if (passage.text !== before || assessment !== JSON.stringify(pictureTasks())) return toast(t('picsChanged'), true);
  const put = { homework: homework.id, image: null, questions: [] };
  if (made.image && passage.text === before && !passage.images.length) { passage.images.push(made.image); put.image = made.image; }
  for (const { id, images } of made.sets) {
    const question = content.questions.find(item => item.id === id);
    if (question && question.options?.join('\n') === words.get(id) && !question.images?.some(Boolean)) { question.images = images; put.questions.push({ id, first: images[0] }); }
  }
  if (made.look) content.look = { ...made.look, style: look.style };
  const some = put.image || put.questions.length;
  if (some) { lastPics = put; drawPassage(); drawQuestions(); changed(); }
  toast([some ? t('picsDone', { places: [put.image ? t('picsPassage') : '', put.questions.length ? t('picsQuestions', { n: put.questions.length }) : ''].filter(Boolean).join(t('picsAnd')) }) : t('picsNothing'),
    made.skipped ? t('picsSkipped', { n: made.skipped }) : '', made.failed ? t('picsFailed', { n: made.failed }) : '', made.stopped ? window.BuiI18n.server(made.stopped) : ''].filter(Boolean).join(' '), Boolean(made.failed));
}
function undoPics() {
  const { passage } = content;
  passage.images = passage.images.filter(id => id !== lastPics.image);
  for (const { id, first } of lastPics.questions) { const question = content.questions.find(item => item.id === id); if (question?.images?.[0] === first) delete question.images; }
  lastPics = null;
  drawPassage(); drawQuestions(); refreshPics(); changed();
}

// A picture made by AI is shown first and used only if the teacher takes it.
function aiPicture(start, passage = content.passage.text) {
  return new Promise(resolve => {
    const node = dialog(`<h2 data-icon="magic">${t('aiImage')}</h2>${field(t('describeImage'), `<textarea rows="3" maxlength="500" id="describe">${esc(start)}</textarea>`, t('imageNote'))}${field(t('style'), `<select id="style">${options(['storybook', 'cartoon', 'realistic'], 'storybook', value => t(`style.${value}`))}</select>`)}<div class="madeimage"></div><div id="drawbar"></div><div class="actions"><button type="button" class="ghost" data-close>${t('cancel')}</button><button type="button" class="ghost" id="make" data-icon="magic">${t('makeImage')}</button><button type="button" class="primary" id="use" disabled>${t('useImage')}</button></div>`);
    let made = null, used = false;
    node.querySelector('#make').onclick = event => working(event.currentTarget, t('drawing'), async () => {
      ({ image: made } = await runAi('picture', { assessment: pictureTasks(), description: node.querySelector('#describe').value, style: node.querySelector('#style').value, passage, look: content.look?.text }, now => setBar(node.querySelector('#drawbar'), now)));
      node.querySelector('.madeimage').innerHTML = `<img src="${media(made)}" alt=""><p class="muted">${t('checkImage')}</p>`;
      node.querySelector('#use').disabled = false;
    }).finally(() => setBar(node.querySelector('#drawbar'), null));
    node.querySelector('#use').onclick = () => { used = true; node.close(); };
    node.addEventListener('close', () => resolve(used ? made : null));
  });
}
function recordDialog(question, seconds = 25) {
  return new Promise(resolve => {
    const node = dialog(`<h2 data-icon="mic">${esc(question.word || t('record'))}</h2><p>${t('recordHow')}</p><p class="rectime" role="status"></p><audio controls hidden></audio><div class="actions"><button type="button" class="ghost" data-close>${t('cancel')}</button><button type="button" class="primary" id="rec" data-icon="mic">${t('startRecord')}</button><button type="button" class="primary" id="keep" hidden>${t('useRecording')}</button></div>`, 'small');
    const rec = node.querySelector('#rec'), keepIt = node.querySelector('#keep'), player = node.querySelector('audio');
    let recorder, stream, blob, saved = null, timer;
    const stop = () => { clearTimeout(timer); if (recorder?.state === 'recording') recorder.stop(); stream?.getTracks().forEach(track => track.stop()); };
    rec.onclick = async () => {
      if (recorder?.state === 'recording') { stop(); return; }
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); recorder = new MediaRecorder(stream); } catch { toast(t('noMic'), true); return; }
      const parts = [];
      recorder.ondataavailable = event => parts.push(event.data);
      recorder.onstop = () => { blob = new Blob(parts, { type: recorder.mimeType || 'audio/webm' }); player.src = URL.createObjectURL(blob); player.hidden = false; keepIt.hidden = false; rec.dataset.icon = 'mic'; rec.textContent = t('recordAgain'); node.querySelector('.rectime').textContent = ''; };
      recorder.start();
      rec.dataset.icon = 'stop'; rec.textContent = t('stopRecord');
      node.querySelector('.rectime').textContent = t('recording');
      timer = setTimeout(stop, seconds * 1000);
    };
    keepIt.onclick = () => working(keepIt, t('saving'), async () => { saved = await upload(blob, seconds > 25); node.close(); });
    node.addEventListener('close', () => { stop(); if (player.src) URL.revokeObjectURL(player.src); resolve(saved); });
  });
}

async function editorClick(event) {
  const target = event.target.closest('button');
  if (!target) return;
  const { add: type, do: action } = target.dataset;
  if (type) { add([{ id: newId(), type, prompt: '', ...JSON.parse(JSON.stringify(DEFAULTS[type])), ...(type === 'dictation' && content.subject === 'english' ? { lang: 'en', write: false } : {}), ...(type === 'tool' ? { tool: areaNow().tool || 'clock' } : {}) }]); const made = content.questions[content.questions.length - 1]; if (made?.type === type && type === 'tool') { toolFields(made); suggest(made, ''); drawQuestions(); } return; }
  const question = questionOf(target), index = content.questions.indexOf(question), i = Number(target.dataset.i);
  const redraw = () => { drawQuestions(); changed(); };
  const keepSound = id => { const at = target.dataset.passage ? content.passage : question; if (id) at.audio = id; else delete at.audio; if (at === question) redraw(); else { drawPassage(); drawSpeech(); changed(); } };
  const swap = to => { content.questions.splice(to, 0, content.questions.splice(index, 1)[0]); redraw(); app.querySelector(`[data-id="${question.id}"]`).scrollIntoView({ block: 'nearest' }); };
  const count = by => { ai.customCounts=true; const { type: kind } = target.dataset; ai.counts[kind] = Math.min(10, Math.max(0, (ai.counts[kind] || 0) + by)); app.querySelector(`[data-count="${kind}"]`).value = ai.counts[kind]; refreshAsk(); };
  const actions = {
    leave: async () => { if (await save() === false && !await confirmed(t('leaveUnsaved'), t('leave'), true)) return; saveState = 'saved'; location.hash = ''; },
    try: () => trial(),
    publish: () => working(target, t('saving'), async () => { if (!await save()) throw new Error(t('save.failed')); await publishDialog(); }),
    withdraw: () => working(target, t('saving'), async () => { await api(`/${homework.id}/withdraw`, { method: 'POST' }); await edit(homework.id); }),
    copyThis: () => working(target, t('opening'), async () => { location.hash = `edit/${(await api(`/${homework.id}/copy`, { method: 'POST' })).homework.id}`; }),
    up: () => swap(index - 1), down: () => swap(index + 1),
    twin: () => { content.questions.splice(index + 1, 0, { ...JSON.parse(JSON.stringify(question)), id: newId() }); redraw(); },
    drop: async () => { if (await confirmed(t('dropAsk', { n: index + 1 }), t('delete'), true)) { content.questions.splice(content.questions.indexOf(question), 1); redraw(); } },
    optionImage: async () => { const file = await pickFile(); if (file) await working(target, '', async () => { const id = await upload(file); (question.images ||= [])[i] = id; redraw(); }); },
    aiOptionImage: () => matchPicture(question, i),
    allPics: () => helperWork('illustrate', 'planPictures', illustrate), undoPics: () => undoPics(),
    moreWords: () => working(target, t('asking'), async () => {
      const { words } = await runAi('distractors', { passage: passageNow() || content.passage.text, question: { prompt: question.prompt, text: question.text }, avoid: [...(question.spare || []), ...(question.extras || [])] });
      const none = !question.extras?.length && !question.spare?.length;
      question.spare = [...(question.spare || []), ...words].slice(0, 12);
      // The first time, a few are ticked, or the bank would hold only the answer.
      if (none) question.extras = words.slice(0, core.blanksOf(question).length > 1 ? 2 : 3);
      redraw();
    }),
    dropOptionImage: () => { question.images[i] = null; redraw(); },
    addArea: () => { newArea(question, { x: 40, y: 40, w: 20, h: 20 }); redrawCard(question, `[data-area="${question.areas.length - 1}"]`); },
    dropArea: () => { question.areas.splice(i, 1); if (question.pick >= question.areas.length) question.pick = 0; redrawCard(question); },
    addLabel: () => { newLabel(question, 50, 50); redrawCard(question, '.labelrows > div:last-child input'); },
    dropLabel: () => { question.labels.splice(i, 1); redrawCard(question); },
    recordSound: async () => { const id = await recordDialog({}, core.MAX_TRACK); if (id) keepSound(id); },
    uploadSound: async () => {
      const file = await pickFile('audio/*');
      if (!file) return;
      if (await lengthOf(file) > core.MAX_TRACK) { toast(t('soundTooLong'), true); return; }
      await working(target, t('uploading'), async () => keepSound(await upload(file, true)));
    },
    dropSound: () => keepSound(null),
    addOption: () => { question.options.push(''); redraw(); },
    dropOption: () => { question.options.splice(i, 1); question.images?.splice(i, 1); if (question.type === 'multi') question.answers = question.answers.filter(item => item !== i).map(item => item > i ? item - 1 : item); else if (question.answer === i) question.answer = 0; else if (question.answer > i) question.answer--; redraw(); },
    addBar: () => { question.bars.push({ name: '', value: 0 }); redraw(); }, dropBar: () => { question.bars.splice(i, 1); redraw(); },
    // The words selected in the text become the answer, or the mistake to correct.
    wrapText: () => {
      const box = cardOf(target).querySelector('[data-f="text"]'), { selectionStart: from, selectionEnd: to } = box, chosen = box.value.slice(from, to).trim();
      if (!chosen || /[[\]]/.test(chosen)) { toast(t('selectFirst'), true); return; }
      const start = from + box.value.slice(from, to).indexOf(chosen), inside = question.type === 'fix' ? `[${chosen}>]` : `[${chosen}]`;
      box.value = question.text = box.value.slice(0, start) + inside + box.value.slice(start + chosen.length);
      box.dispatchEvent(new Event('input', { bubbles: true }));
      const end = start + inside.length - (question.type === 'fix' ? 1 : 0);
      box.focus(); box.setSelectionRange(end, end);
    },
    cutText: () => { question.text = core.cutWords(question.text); redraw(); },
    addGroup: () => { question.groups.push({ name: '', items: [] }); redraw(); }, dropGroup: () => { question.groups.splice(i, 1); redraw(); },
    addPair: () => { question.pairs.push(['', '']); redraw(); }, dropPair: () => { question.pairs.splice(i, 1); redraw(); },
    dropImage: () => { delete question.image; redraw(); }, dropAudio: () => { delete question.audio; redraw(); },
    reading: () => {
      const now = core.parseJyutping(question.jyutping) || [];
      question.jyutping = lookedUp.get(question.word).map((item, n) => n === i ? target.dataset.reading : now[n] || item.readings[0] || '').join(' ');
      showReading(question); changed();
    },
    hear: () => {
      // Heard with the reading chosen, even before the recordings are made.
      if (question.type === 'word' && question.word && !question.audio && meta.speech && core.jyutpingOf(question) && !(saveState === 'saved' && clips[`w:${question.id}`])) return hearSample(target, { voice: speech.voice, word: question.word, jyutping: question.jyutping });
      if (question.word) speak(question, saveState === 'saved' && clips[`w:${question.id}`]);
      return undefined;
    },
    sampleVoice: () => hearSample(target, { voice: speech.voice }), hearFix: () => hearSample(target, { voice: speech.voice, ...speech.fixes[i] }), hearGroup: () => hearGroup(target.dataset.key),
    hearWord: () => hearSample(target, { voice: speech.voice, word: target.dataset.word, jyutping: target.dataset.jyutping }),
    addFix: () => fixDialog(), doubt: () => fixDialog(target.dataset.word), dropFix: () => { speech.fixes.splice(i, 1); return keepSpeech(); }, makeReading: () => makeReading().catch(error => toast(error.message, true)),
    record: async () => { const id = await recordDialog(question); if (id) { question.audio = id; redraw(); } },
    image: async () => { const file = await pickFile(); if (file) await working(target, t('uploading'), async () => { question.image = await upload(file); redraw(); }); },
    aiImage: async () => { const id = await aiPicture(question.prompt, storyOf(question)); if (id) { question.image = id; redraw(); } },
    passageImage: async () => { const file = await pickFile(); if (file) await working(target, t('uploading'), async () => { content.passage.images.push(await upload(file)); drawPassage(); changed(); }); },
    passageAiImage: async () => { const id = await aiPicture(content.passage.title || topicNow()); if (id) { content.passage.images.push(id); drawPassage(); changed(); } },
    dropPassageImage: () => { content.passage.images.splice(i, 1); drawPassage(); changed(); },
    aiPassage: async () => {
      if (content.passage.text && !await confirmed(t('replacePassage'), t('replace'))) return;
      await helperWork('passage', 'start', async progress => {
        const made = await runAi('passage', { topic: topicNow(), genre: t(`genre.${ai.genre}`), length: ai.length, listening: content.passage.mode === 'listen', words: ai.words.split(/[、,，]/) }, progress);
        ai.passageTrace = { text: made.text, label: modelText(aiWork, true) };
        Object.assign(content.passage, made);
        delete content.passage.audio;
        if (!content.title) { content.title = made.title; app.querySelector('[data-c="title"]').value = made.title; }
        drawPassage(); drawQuestions(); drawSpeech(); changed(); toast(t(content.passage.mode === 'listen' ? 'scriptReady' : 'passageReady'));
      });
      drawAi();
    },
    aiQuestions: () => generateQuestions(),
    useBankReady: () => {
      const result = ai.result;
      if (!result?.bankShortage || result.scope !== askScope() || !result.pending.length) return;
      if (content.questions.length + result.pending.length > core.MAX_QUESTIONS) throw new Error(t('tooMany', { n: core.MAX_QUESTIONS }));
      ai.result = null;
      add(result.pending, true);
      showAiWork();
    },
    aiMissing: () => ai.result && generateQuestions(ai.result),
    again: () => working(target, t('asking'), async () => {
      const made = await runAi('questions', { ...askBody({ [question.type]: 1 }), units: question.unitCode ? [question.unitCode] : ai.units, task:{...askTask(),instrument:question.type!=='tool'?'':Object.hasOwn(core.CONVERSIONS,question.tool+':'+question.unit)?question.tool+':'+question.unit:question.tool}, topic:question.chartKind?t('chart.'+question.chartKind):question.tool ? t('tool.'+question.tool) : topicNow() || content.title }, now => { target.textContent = `${now.percent}% ${modelText(now)}`; });
      if (made.rounds?.length) toast(made.rounds.map(round => modelText(round, true)).join(' · '));
      const now = content.questions.indexOf(question);
      if (made.stop === 'bankShortage') throw new Error(stopReason(made));
      if (now >= 0 && made.questions?.[0]) {
        const picked = made.questions[0];
        content.questions.splice(now, 1, { ...picked, ...(question.type === 'write' ? { hand: core.handOf(question) } : {}), ...(!picked.localSupplement && !picked.bankId ? { byAi: true } : {}) });
        redraw();
      }
    }),
    // The numbers of questions, and the points to test.
    less: () => count(-1), more: () => count(1),
    unit: () => { const { code } = target.dataset, on = !ai.units.includes(code); ai.units = on ? [...ai.units, code] : ai.units.filter(item => item !== code); target.setAttribute('aria-pressed', on); refreshAsk(); },
    focus: () => { const { name } = target.dataset, on = !ai.focus.includes(name); ai.focus = on ? [...ai.focus, name] : ai.focus.filter(item => item !== name); target.setAttribute('aria-pressed', on);
      if(content.subject==='math' && content.category!=='data' && !ai.customCounts){
        const visual={分數:'fraction',重量:'scale',容量:'jug',時間:'clock',長度和距離:'ruler',量角器:'angle',平面圖形:'polygon'};
        const counts={...areaNow().counts};
        const kinds=ai.focus.map(label=>visual[label]).filter(Boolean);
        if(ai.focus.length===1 && ai.focus[0]==='單位換算') Object.assign(counts,{tool:0,calc:6,choice:0});
        else if(kinds.length) counts.tool=4;
        else if(ai.focus.length && areaNow().types.includes('tool')) counts.tool=0;
        ai.instrument=kinds.length===1?kinds[0]:'';
        ai.counts=counts;
        for(const el of app.querySelectorAll('[data-count]'))el.value=counts[el.dataset.count]||0;
        const picker=app.querySelector('[data-ai="instrument"]');
        if(picker)picker.value=ai.instrument;
      }
      refreshAsk(); },
    addText: () => { addText = true; drawPassage(); drawAi(); app.querySelector('[data-p="title"]').focus(); },
    addWords: async () => {
      const box = document.getElementById('wordlist'), had = new Set(content.questions.map(item => item.word)), words = typedWords(box.value).filter(({ word }) => word && !had.has(word) && had.add(word));
      if (!words.length) { toast(t(box.value.trim() ? 'wordsHad' : 'wordsFirst'), true); return; }
      if (toSay()) {
        const fit = words.filter(({ word }) => /^\p{Script=Han}{1,12}$/u.test(word));
        if (!fit.length) { toast(t('problem.wordHan'), true); return; }
        await working(target, t('opening'), async () => {
          const { words: sounds } = await api(`/speech/readings?words=${encodeURIComponent(fit.map(({ word }) => word).join('、'))}`);
          const n = add(fit.map(({ word, meaning }) => ({ type: 'word', prompt: '', word, meaning, jyutping: sounds[word] || '', write: true, say: true })));
          box.value = typedWords(box.value).filter(({ word }) => !content.questions.some(item => item.word === word)).map(({ word, meaning }) => meaning ? `${word}：${meaning}` : word).join('\n');
          drawSpeech(); toast(t(n < words.length ? 'wordsSome' : 'wordsAdded', { n }), n < words.length);
        });
        return;
      }
      const n = add(words.map(({ word, meaning }) => { const chinese = /^\p{Script=Han}+$/u.test(word); return { type: 'dictation', prompt: '', word, meaning, lang: /\p{Script=Han}/u.test(word) ? 'zh' : 'en', write: chinese }; }));
      box.value = typedWords(box.value).filter(({ word }) => !content.questions.some(item => item.word === word)).map(({ word, meaning }) => meaning ? `${word}：${meaning}` : word).join('\n');
      drawSpeech(); if (n === words.length) toast(t('wordsAdded', { n }));
    },
    math: () => mathDialog(), bank: () => bankDialog(target),
  };
  await actions[action]?.();
}
function mathDialog() {
  const node = dialog(`<h2 data-icon="number">${t('mathMaker')}</h2><p class="muted">${t('mathNote')}</p>${field(t('mathTopic'), `<select id="topic">${mathTopics().map(item => `<option value="${esc(item.id)}">${esc(item.name)}</option>`).join('')}</select>`)}${field(t('howMany'), '<input type="number" id="many" min="1" max="20" value="5">')}<div class="actions"><button type="button" class="ghost" data-close>${t('cancel')}</button><button type="button" class="primary" id="make">${t('addThem')}</button></div>`, 'small');
  node.querySelector('#make').onclick = event => working(event.currentTarget, t('opening'), async () => { const { questions } = await api('/math', { method: 'POST', body: { topic: node.querySelector('#topic').value, count: node.querySelector('#many').value } }); node.close(); add(questions); });
}
async function bankDialog(target) {
  const data = await working(target, t('opening'), () => api('/bank'));
  if (!data) return;
  const node = dialog(`<h2 data-icon="book">${t('fromBank')}</h2><div class="banklist">${data.sets.map(set => `<button type="button" data-set="${esc(set.id)}"><strong>${esc(set.title)}</strong><small>${t('countN', { n: set.questionCount })}</small></button>`).join('') || `<p class="empty">${t('noBank')}</p>`}</div><div class="actions"><button type="button" class="ghost" data-close>${t('close')}</button></div>`);
  node.querySelector('.banklist').onclick = event => { const set = event.target.closest('[data-set]'); if (set) working(set, t('opening'), async () => { const { questions } = await api(`/bank/${set.dataset.set}`, { timeout: 60000 }); node.close(); add(questions); }); };
}
// While trying a homework, a word is scored but nothing is kept.
const trySaying = async (_id, question, blob) => {
  const data = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(reader.error); reader.readAsDataURL(blob); });
  return (await api('/say', { method: 'POST', timeout: 60000, body: { word: question.word, jyutping: question.jyutping, data } })).saying;
};
function trial() {
  const node = dialog('<div class="trialroot"></div>', 'full');
  node.addEventListener('close', hush);
  createPlayer(node.querySelector('.trialroot'), { content: JSON.parse(JSON.stringify({ ...content, questions: content.questions.map(core.clean).filter(item => item && !core.problems(item).some(problem => problem.level === 'stop')) })), seed: 'trial', preview: true, clips, recordings: { say: trySaying }, onExit: () => node.close(), onSubmit: async () => node.close() });
}

async function publishDialog() {
  const clean = content.questions.map(core.clean);
  const stopped = clean.map((question, i) => core.problems(question).some(item => item.level === 'stop') ? i + 1 : 0).filter(Boolean);
  const looks = clean.map((question, i) => core.problems(question, content.passage.text).some(item => item.level === 'look') ? i + 1 : 0).filter(Boolean);
  const missing = [!content.title.trim() && t('needTitle'), !clean.length && t('needQuestion'), stopped.length && t('needFix', { n: stopped.join('、') })].filter(Boolean);
  if (missing.length) { toast(missing.join(' '), true); app.querySelector(stopped.length ? `[data-id="${content.questions[stopped[0] - 1].id}"]` : '[data-c="title"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
  const roster = await loadRoster(true);
  const groupField = SUBJECT_GROUP[content.subject] || '';
  const available = groupsFor(roster, content.grade, content.subject);
  // Start with the homework's own year and subject group, so a slip never sends it to the wrong class or group.
  const first = homework.publishedAt
    ? homework.audience
    : roster.classes.includes(content.grade)
      ? [{ classNames: [content.grade], groupField: groupField && (content.group || available.length) ? groupField : '', groupNames: groupField && content.group ? [content.group] : [] }]
      : [];
  const week = new Date(Date.parse(meta.today) + 7 * 86400000).toISOString().slice(0, 10);
  const node = dialog(`<h2>${t('publish')}</h2>${looks.length ? `<p class="notice" data-icon="warning">${t('lookAgain', { n: looks.join('、') })}</p>` : ''}${clean.some(item => core.MANUAL.includes(item.type)) ? `<p class="notice">${t('hasShort')}</p>` : ''}${clean.some(item => item.type === 'word' && item.say) ? `<p class="notice">${t(meta.scoring ? 'hasSaying' : 'hasSayingOff')}</p>` : ''}<div class="row">${field(t('dueDate'), `<input type="date" id="due" min="${meta.today}" value="${esc(homework.dueDate || (homework.publishedAt ? '' : week))}">`, t('dueNote'))}${field(t('coins'), `<input type="number" id="coins" min="0" max="${meta.maxCoins}" value="${homework.coins}">`, t('coinsNote'))}</div><p class="notice" id="groupNote" hidden></p><div id="audience"></div><div class="actions"><button type="button" class="ghost" data-close>${t('cancel')}</button><button type="button" class="primary" id="go">${t(homework.publishedAt ? 'saveSettings' : 'publishNow')}</button></div>`);
  const go = node.querySelector('#go'), groupNote = node.querySelector('#groupNote');
  const updateAudienceUi = (rules, count) => {
    go.disabled = rules.length > 0 && !rules.some(rule => !rule.classNames.length && !rule.groupNames.length) && count === 0;
    if (!groupField) { groupNote.hidden = true; return; }
    const splitClasses = [...new Set(rules.filter(rule => rule.classNames.length && !rule.groupNames.length).flatMap(rule => rule.classNames).filter(cls => hasSplitGroups(roster, cls, content.subject)))];
    if (!splitClasses.length) { groupNote.hidden = true; return; }
    const names = sortGroups(new Set(splitClasses.flatMap(cls => groupsFor(roster, cls, content.subject))));
    groupNote.textContent = t('splitGroupNote', { classes: splitClasses.join('、'), subject: t(`subject.${content.subject}`), groups: names.join('、') });
    groupNote.hidden = false;
  };
  const editor = mountAudienceEditor(node.querySelector('#audience'), { roster, rules: first, language: lang, onChange: updateAudienceUi });
  updateAudienceUi(editor.getRules(), countMatchedStudents(roster, editor.getRules()));
  node.addEventListener('close', () => editor.destroy());
  go.onclick = () => working(go, t('saving'), async () => {
    // Only the explicit recording button may start speech generation.
    await api(`/${homework.id}/publish`, { method: 'POST', body: { prepareMathHints: optedInToHints(), audience: editor.getRules(), dueDate: node.querySelector('#due').value, coins: Number(node.querySelector('#coins').value) } });
    node.close();
    window.BuiSound?.play('saved');
    toast(t('published'));
    if (location.hash === `#results/${homework.id}`) route(); else location.hash = `results/${homework.id}`;
  });
}

// ================================================================ results
let data;
function wrongAnswers(question) {
  const rows = new Map();
  for (const student of data.students.filter(item => item.answers)) {
    const first = student.answers[question.id]?.[0];
    if (first === undefined) continue;
    const right = core.partsRight(question, first);
    const note = (key, label, accept) => { const row = rows.get(key) || { label, accept, names: [] }; row.names.push(student.name); rows.set(key, row); };
    if (['mark', 'fix'].includes(question.type)) {
      const pieces = core.textPieces(question), given = question.type === 'fix' ? core.fixesOf(first) : new Set(first), missed = new Set();
      pieces.forEach((piece, i) => {
        const has = given.has(i), target = piece.target !== undefined;
        if (has && !target) note(`x${i}`, t('markedWrongly', { word: piece.text }));
        else if (has && question.type === 'fix' && !core.corrects(piece, given.get(i))) note(`${i}:${given.get(i)}`, `${piece.text} → ${given.get(i) || '✗'}`);
        else if (target && !has && !missed.has(piece.target)) { missed.add(piece.target); note(`m${piece.target}`, t('missedWord', { word: core.targetsText(question)[piece.target] })); }
      });
    } else if (question.type === 'punct') right.forEach((ok, i) => { if (!ok) note(`${i}:${first[i]}`, `(${i + 1}) ${first[i] || '—'}`); });
    else if (question.type === 'fill') right.forEach((ok, i) => { if (!ok) note(`${i}:${core.plain(first[i])}`, `${right.length > 1 ? `(${i + 1}) ` : ''}${first[i]}`, { blank: i, answer: first[i] }); });
    else if (!right.every(Boolean)) note(JSON.stringify(first), core.answerText(question, first), question.type === 'order' ? { answer: first } : null);
  }
  return [...rows.values()].sort((a, b) => b.names.length - a.names.length).slice(0, 12);
}
function questionStats(question) {
  const done = data.students.filter(item => item.answers);
  const marks = done.map(item => item.result.marks[question.id]).filter(mark => typeof mark === 'number');
  if (core.MANUAL.includes(question.type) || question.type === 'word') return { rate: marks.length ? Math.round(marks.reduce((a, b) => a + b, 0) / marks.length * 100) : null, waiting: done.length - marks.length };
  return { rate: marks.length ? Math.round(done.filter(item => core.partsRight(question, item.answers[question.id]?.[0]).every(Boolean)).length / marks.length * 100) : null, waiting: done.length - marks.length };
}
// Where everyone first tapped, so a common mistake shows at a glance.
function spotBoard(question, done) {
  const pins = done.flatMap(student => { const first = student.answers[question.id]?.[0] || [], right = core.partsRight(question, first); return first.map((point, i) => point ? pinHtml(point, `small ${right[i] ? 'right' : 'wrong'}`, `disabled title="${esc(student.name)}"`) : ''); });
  return `<p class="muted">${t('firstTaps')}</p>${boardHtml(question, areasHtml(question) + pins.join(''))}`;
}
function drawResults() {
  const { students } = data;
  const { questions } = data.homework.content;
  const done = students.filter(item => item.state === 'submitted');
  const percents = done.map(item => item.result.percent).filter(value => value !== null);
  const manual = question => core.MANUAL.includes(question.type) || question.type === 'word';
  const opened = new Set([...app.querySelectorAll('details[open]')].map(node => node.dataset.q));
  app.innerHTML = `<header class="top"><a class="ghost" href="#">← ${t('backList')}</a><h1>${esc(data.homework.content.title)}</h1><a class="ghost" href="#edit/${data.homework.id}">${t('seeQuestions')}</a>${printLink(data.homework.id, 'results')}${data.mine ? `${button('settings', t(data.homework.status === 'closed' ? 'reopen' : 'settings'))}${data.homework.status === 'published' ? button('close', t('closeIt')) : ''}` : ''}${button('refresh', t('refresh'))}</header>
    <div class="wrap wide"><p class="meta"><span class="status ${data.homework.status}">${t(`status.${data.homework.status}`)}</span> ${esc(formatAudience(data.audienceText))}${data.homework.dueDate ? ` · ${t('dueOn', { date: showDate(data.homework.dueDate) })}` : ''}</p>
    <div class="stats"><div><b>${done.length} / ${students.length}</b><span>${t('handed')}</span></div><div><b>${percents.length ? `${Math.round(percents.reduce((a, b) => a + b, 0) / percents.length)}%` : '—'}</b><span>${t('average')}</span></div><div><b>${done.filter(item => item.result.waiting).length}</b><span>${t('toMark')}</span></div></div>
    ${data.mine && done.some(item => item.result.waiting) ? `<div class="notice markcall"><strong>${t('toMarkN', { n: done.filter(item => item.result.waiting).length })}</strong>${button('mark', t('startMarking'), 'primary', 'data-icon="pencil"')}</div>` : ''}
    <h2>${t('byQuestion')}</h2><p class="muted">${t('rateNote')}</p><div class="qstats">${questions.map((question, i) => ({ question, i, ...questionStats(question) })).sort((a, b) => (a.rate ?? 101) - (b.rate ?? 101) || a.i - b.i).map(({ question, i, rate, waiting }) => {
      const wrong = manual(question) || question.type === 'spot' ? [] : wrongAnswers(question);
      return `<details data-q="${esc(question.id)}" ${opened.has(question.id) ? 'open' : ''}><summary><span class="qno">${i + 1}</span><span class="qname">${esc(question.prompt || question.word || promptOf(question)).slice(0, 80)}</span><span class="bar"><i class="${rate === null ? '' : rate < 50 ? 'low' : rate < 80 ? 'mid' : 'high'}" style="width:${rate ?? 0}%"></i></span><b>${rate === null ? '—' : `${rate}%`}</b>${waiting ? `<em>${t('toMarkN', { n: waiting })}</em>` : ''}</summary>
        ${question.type === 'spot' ? '' : boardOf(question)}${['spot', 'punct', 'word'].includes(question.type) || (manual(question) && !core.correctText(question)) ? '' : `<p class="correct"><small>${t(manual(question) ? 'sample' : 'answer')}</small>${lines(core.correctText(question)) || '—'}</p>`}${core.byTeacher(question) && data.mine && done.length ? button('mark', t('markOneByOne'), 'primary', `data-question="${esc(question.id)}" data-icon="pencil"`) : ''}
        ${question.type === 'spot' ? spotBoard(question, done) : manual(question) ? done.map(student => `<div class="shortanswer" data-student="${esc(student.id)}"><strong>${esc(student.name)}</strong><div class="given">${workHtml(question, student.answers[question.id]?.[0])}${student.teacherMarks?.[NOTES]?.[question.id] ? `<p class="comment"><small>${t('teacherSays')}</small>${lines(student.teacherMarks[NOTES][question.id])}</p>` : ''}</div>${data.mine && core.byTeacher(question) ? levelButtons(question, core.levelOf(question, student)) : ''}</div>`).join('') || `<p class="muted">${t('nobodyYet')}</p>`
          : wrong.length ? `<ul class="wrongs">${wrong.map((row, n) => `<li><span>${lines(row.label) || '—'}</span><small>${row.names.length} · ${esc(row.names.join('、'))}</small>${row.accept && data.mine ? button('accept', `✓ ${t('acceptThis')}`, 'ghost', `data-question="${esc(question.id)}" data-n="${n}"`) : ''}</li>`).join('')}</ul>` : `<p class="muted">${t(done.length ? 'noWrong' : 'nobodyYet')}</p>`}</details>`; }).join('')}</div>
    <h2>${t('byStudent')}</h2><div class="tablebox"><table><thead><tr><th>${t('class')}</th><th>${t('student')}</th><th>${t('progress')}</th><th>${t('scoreHead')}</th><th></th></tr></thead><tbody>${students.map(student => `<tr class="${student.state}"><td>${esc(student.className)} ${esc(student.classNo ?? '')}${student.group ? ` <span class="grouptag">${esc(student.group)}</span>` : ''}</td><td>${esc(student.name)}</td><td>${student.state === 'submitted' ? `✓ ${t(student.late ? 'handedLate' : 'handed')}` : student.state === 'working' ? t('doneN', { n: student.answeredCount, total: questions.length }) : t('notBegun')}</td><td>${student.state === 'submitted' ? `${student.result.percent === null ? '—' : `${student.result.percent}%`}${student.result.waiting ? ` <em>${t('toMark')}</em>` : ''}` : ''}</td><td>${student.state === 'submitted' ? button('see', t('see'), 'ghost', `data-student="${esc(student.id)}"`) : ''}</td></tr>`).join('') || `<tr><td colspan="5">${t('noStudents')}</td></tr>`}</tbody></table></div></div>`;
}
async function saveMarks(student, body) { Object.assign(student, await api(`/${data.homework.id}/marks/${encodeURIComponent(student.id)}`, { method: 'PUT', body }).then(({ result, teacherMarks }) => ({ result, teacherMarks }))); }
async function suggestMark(student, question, turn, progress) {
  try {
    const { job } = await api(`/${data.homework.id}/suggest/${encodeURIComponent(student.id)}`, { method: 'POST', body: { questionId: question.id, turn } });
    return await finished(job, progress);
  } finally {
    refreshAiUsage();
  }
}
function marking(questionId) {
  openMarking(app, { data, account: meta.account, questionId, save: saveMarks, suggest: meta.ai && data.mine ? suggestMark : null, back: () => { results(data.homework.id).catch(error => toast(error.message, true)); window.scrollTo(0, 0); } });
}
async function mark(studentId, questionId, amount) {
  await saveMarks(data.students.find(item => item.id === studentId), { marks: { [questionId]: amount } });
  drawResults();
}
async function results(id) {
  data = await api(`/${id}/results`);
  homework = data.homework; content = homework.content; mine = data.mine;
  app.innerHTML = '';
  drawResults();
  app.oninput = app.onchange = app.onpointerdown = app.onkeydown = null;
  app.onclick = async event => {
    const target = event.target.closest('button');
    if (!target) return;
    const { do: action, student: studentId } = target.dataset;
    if (target.dataset.mark !== undefined) { await working(target, '', () => mark(target.closest('[data-student]').dataset.student, target.closest('[data-mark-question]').dataset.markQuestion, Number(target.dataset.mark))); return; }
    if (action === 'mark') { marking(target.dataset.question); return; }
    if (action === 'refresh') await working(target, t('refresh'), () => results(id));
    else if (action === 'settings') await working(target, t('opening'), publishDialog);
    else if (action === 'close') { if (await confirmed(t('closeAsk'), t('closeIt'))) { await working(target, t('saving'), () => api(`/${id}/close`, { method: 'POST' })); await results(id); } }
    else if (action === 'accept') {
      const question = data.homework.content.questions.find(item => item.id === target.dataset.question);
      const row = wrongAnswers(question)[target.dataset.n];
      if (!await confirmed(t('acceptAsk', { answer: row.label, n: row.names.length }), t('acceptThis'))) return;
      await working(target, t('saving'), async () => { data = { ...data, ...await api(`/${id}/accept`, { method: 'POST', body: { questionId: question.id, ...row.accept } }) }; drawResults(); toast(t('remarked')); });
    } else if (action === 'see') {
      const show = () => { const student = data.students.find(item => item.id === studentId); return `<header class="sheethead"><h2>${esc(student.name)}</h2><b>${student.result.percent === null ? '' : `${student.result.percent}%`}</b><button type="button" class="ghost" data-close>${t('close')}</button></header><div class="reviews" data-student="${esc(student.id)}">${reviewHtml(data.homework.content, student, { teacher: data.mine })}</div>`; };
      const node = dialog(show(), 'big');
      node.addEventListener('click', async clicked => {
        const chosen = clicked.target.closest('[data-mark]');
        if (chosen) { await working(chosen, '', () => mark(studentId, chosen.closest('[data-mark-question]').dataset.markQuestion, Number(chosen.dataset.mark))); const { scrollTop } = node; node.innerHTML = show(); node.scrollTop = scrollTop; }
      });
    }
  };
}

let shown = '';
const pageTitle = document.title;
async function route() {
  // Coming back with unsaved work must not lose it.
  if (shown.startsWith('edit') && saveState !== 'saved' && editable() && !await save()) { if (location.hash.slice(1) !== shown) history.replaceState(null, '', `#${shown}`); toast(t('save.failed'), true); return; }
  document.querySelectorAll('dialog').forEach(node => node.close());
  app.onclick = app.oninput = app.onchange = app.onpointerdown = app.onkeydown = null;
  shown = location.hash.slice(1);
  const [page, id, from] = shown.split('/');
  document.title = pageTitle;
  try {
    if (!meta) {
      const session = await api('/meta');
      if (session.role !== 'teacher') {
        location.replace('/online-homework?view=student' + location.hash);
        return;
      }
      meta = session;
      setAccount(meta.account);
      try {
        for (const role of modelRoles) {
          const saved = localStorage.getItem(writerKey(role));
          if (meta.writers?.some(item => item.id === saved && item.provider !== 'Google')) ai[role] = saved;
        }
      } catch { /* use automatic selection */ }
    }
    if (page === 'edit') await edit(id); else if (page === 'results') await results(id); else if (page === 'print') { ({ homework } = await api(`/${id}`)); mine = false; openWorksheet(app, { content: homework.content, back: `#${from === 'results' ? 'results' : 'edit'}/${id}` }); } else { homework = null; await list(); }
    window.scrollTo(0, 0);
  } catch (error) {
    app.innerHTML = `<header class="top"><a class="ghost" href="${id ? '#' : '/'}">← ${t(id ? 'backList' : 'backHome')}</a><h1>${t('title')}</h1></header><div class="wrap"><div class="empty" role="alert"><p>${esc(error.message)}</p>${button('retry', t('retry'), 'primary')}</div></div>`;
    app.onclick = event => { if (event.target.closest('[data-do="retry"]')) route(); };
  }
}
addEventListener('hashchange', route);
route();
