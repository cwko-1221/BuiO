import { core, t, esc, lines, api, media, setAccount, toast, showDate, soundHtml } from './common.js';
import { speak, hush, prepareSound } from './voice.js';
import { createPlayer } from './player.js';
import { reviewHtml } from './review.js';
import { mountAudienceEditor } from '/shared/classroom-audience-editor.mjs';

const app = document.getElementById('app');
const SUBJECTS = ['chinese', 'english', 'math', 'science', 'humanities', 'general-studies', 'putonghua', 'computer', 'visual-arts', 'music', 'pe'];
const GRADES = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'];
const lang = document.cookie.includes('buiLang=en-US') ? 'en-US' : 'zh-HK';
let meta, homework, content, mine, saveTimer, saveState = 'saved', saving = Promise.resolve(), scope = 'mine';
// The finished recordings, the chosen voice with its corrections, and what the server holds of it.
let clips = {}, speech, savedSpeech = '', making = null, heard = '';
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
      <strong>${esc(row.title || t('untitled'))}</strong><span class="meta">${row.grade} · ${t('countN', { n: row.questionCount })}${row.dueDate ? ` · ${t('dueOn', { date: showDate(row.dueDate) })}` : ''}${row.audienceText ? ` · ${esc(window.BuiI18n.server(row.audienceText))}` : ''}${scope === 'all' ? ` · ${esc(row.ownerName)}` : ''}</span></a>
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
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 1200);
}
function save() {
  clearTimeout(saveTimer);
  saving = saving.then(async () => {
    if (saveState === 'saved' || !homework || !editable()) return true;
    const id = homework.id;
    saveState = 'saving';
    showSaved();
    try {
      const data = await api(`/${id}`, { method: 'PUT', body: { content, revision: homework.revision } });
      homework.revision = data.homework.revision;
      clips = data.clips;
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
  choice: { options: ['', '', '', ''], answer: 0 }, fill: { text: '', bank: false, extras: [] }, sort: { groups: [{ name: '', items: [] }, { name: '', items: [] }] },
  order: { items: [], alternatives: [], layout: 'sentence' }, match: { pairs: [['', ''], ['', ''], ['', '']] }, dictation: { word: '', lang: 'zh', write: true }, calc: { answer: '', expression: '', unit: '' }, short: { sample: '' },
};
const field = (label, control, note = '') => `<label class="field"><span>${label}</span>${control}${note ? `<small>${note}</small>` : ''}</label>`;
const inputBox = (name, value, extra = '') => `<input data-f="${name}" value="${esc(value)}" ${extra}>`;
const area = (name, value, rows = 2, extra = '') => `<textarea data-f="${name}" rows="${rows}" ${extra}>${esc(value)}</textarea>`;
function typeFields(question) {
  switch (question.type) {
    case 'choice': return `<div class="optionrows">${question.options.map((option, i) => `<div><input type="radio" name="answer-${question.id}" data-answer="${i}" ${question.answer === i ? 'checked' : ''} aria-label="${esc(t('isAnswer'))}"><b>${'ABCDEF'[i]}</b><input data-option="${i}" value="${esc(option)}" placeholder="${esc(t('optionN', { n: 'ABCDEF'[i] }))}">${question.options.length > 2 ? button('dropOption', '×', 'icon', `data-i="${i}" aria-label="${esc(t('delete'))}"`) : ''}</div>`).join('')}</div>${question.options.length < 6 ? button('addOption', `＋ ${t('addOption')}`, 'link') : ''}`;
    case 'fill': return `${field(t('fillText'), area('text', question.text, 3, `placeholder="${esc(t('fillExample'))}"`), t('fillHow'))}
      <label class="tick"><input type="checkbox" data-check-field="bank" ${question.bank ? 'checked' : ''}> ${t('useBank')}</label>${question.bank ? field(t('extraWords'), inputBox('extras', (question.extras || []).join('、'), 'data-list="1"'), t('commaNote')) : ''}`;
    case 'sort': return `<div class="groups">${question.groups.map((group, i) => `<div>${field(t('groupName'), `<input data-group="${i}" value="${esc(group.name)}">`)}${field(t('groupItems'), `<textarea data-group-items="${i}" rows="4">${esc(group.items.join('\n'))}</textarea>`, t('linePer'))}${question.groups.length > 2 ? button('dropGroup', t('delete'), 'link', `data-i="${i}"`) : ''}</div>`).join('')}</div>${question.groups.length < 4 ? button('addGroup', `＋ ${t('addGroup')}`, 'link') : ''}`;
    case 'order': return `${field(t('layout'), `<select data-f="layout">${options(['sentence', 'steps'], question.layout, value => t(`layout.${value}`))}</select>`)}
      ${field(t('orderItems'), `<textarea data-lines="items" rows="5">${esc(question.items.join('\n'))}</textarea>`, t('orderHow'))}
      ${field(t('orderOther'), `<textarea data-orders="alternatives" rows="2" placeholder="${esc(t('orderOtherExample'))}">${esc((question.alternatives || []).map(order => order.join('／')).join('\n'))}</textarea>`, t('orderOtherHow'))}`;
    case 'match': return `<div class="pairrows">${question.pairs.map((pair, i) => `<div><input data-pair="${i}-0" value="${esc(pair[0])}" placeholder="${esc(t('left'))}"><span>＝</span><input data-pair="${i}-1" value="${esc(pair[1])}" placeholder="${esc(t('right'))}">${question.pairs.length > 2 ? button('dropPair', '×', 'icon', `data-i="${i}" aria-label="${esc(t('delete'))}"`) : ''}</div>`).join('')}</div>${question.pairs.length < 8 ? button('addPair', `＋ ${t('addPair')}`, 'link') : ''}`;
    case 'dictation': return `<div class="row">${field(t('language'), `<select data-f="lang" data-redraw="1">${options(['zh', 'en'], question.lang, value => t(`lang.${value}`))}</select>`)}${field(t('word'), inputBox('word', question.word, 'maxlength="60"'))}${field(t('meaningHint'), inputBox('meaning', question.meaning || '', 'maxlength="120"'))}</div>
      ${question.lang === 'zh' ? `<label class="tick"><input type="checkbox" data-check-field="write" ${question.write ? 'checked' : ''}> ${t('useStrokes')}</label>` : ''}
      <div class="record">${button('hear', t('listen'), 'ghost', 'data-icon="sound"')}${button('record', t(question.audio ? 'recordAgain' : 'record'), 'ghost', 'data-icon="mic"')}${question.audio ? button('dropAudio', t('dropAudio'), 'link') : ''}<small>${t(question.audio ? 'hasAudio' : 'noAudio')}</small></div>`;
    case 'calc': return `<div class="row">${field(t('expression'), inputBox('expression', question.expression || '', 'placeholder="(12 + 8) × 3"'), t('expressionHow'))}${field(t('answer'), inputBox('answer', question.answer))}${field(t('unit'), inputBox('unit', question.unit || '', 'maxlength="20"'))}</div>`;
    default: return `${field(t('sample'), area('sample', question.sample || '', 2), t('shortHow'))}<label class="tick"><input type="checkbox" data-check-field="voice" ${question.voice === false ? '' : 'checked'}> ${t('allowVoice')}</label>`;
  }
}
function problemHtml(question) {
  return core.problems(core.clean(question), content.passage.text).map(item => `<li class="${item.level}" data-icon="${item.level === 'stop' ? 'ban' : 'warning'}">${t(`problem.${item.code}`)}</li>`).join('');
}
function questionCard(question, i) {
  if (!editable()) return `<article class="qcard" data-id="${question.id}"><div class="qhead"><span class="qno">${i + 1}</span><span class="tag ${question.type}">${t(`type.${question.type}`)}</span></div><h3>${lines(question.prompt || t('dictationPrompt'))}</h3>${question.image ? `<img class="qimage" src="${media(question.image)}" alt="">` : ''}<p class="correct"><small>${t('answer')}</small>${lines(core.correctText(question))}</p></article>`;
  return `<article class="qcard" data-id="${question.id}"><div class="qhead"><span class="qno">${i + 1}</span><span class="tag ${question.type}">${t(`type.${question.type}`)}</span>${question.byAi ? `<span class="aimark">${t('byAi')}</span>` : ''}
      <span class="tools">${button('up', '↑', 'icon', `aria-label="${esc(t('moveUp'))}" ${i ? '' : 'disabled'}`)}${button('down', '↓', 'icon', `aria-label="${esc(t('moveDown'))}" ${i < content.questions.length - 1 ? '' : 'disabled'}`)}${meta.ai ? button('again', t('another'), 'ghost', 'data-icon="magic"') : ''}${button('twin', t('copy'))}${button('drop', t('delete'))}</span></div>
    ${field(t(question.type === 'dictation' ? 'promptOptional' : 'prompt'), area('prompt', question.prompt, 2))}${typeFields(question)}
    ${question.image ? `<div class="thumb"><img src="${media(question.image)}" alt="">${button('dropImage', t('dropImage'), 'link')}</div>` : ''}
    <details><summary>${t('more')}</summary>${field(t('hint'), area('hint', question.hint || '', 2), t('hintHow'))}${field(t('explain'), area('explain', question.explain || '', 2))}${content.passage.text ? field(t('evidence'), area('evidence', question.evidence || '', 2)) : ''}${question.image ? '' : `<div class="row">${button('image', t('addImage'), 'ghost', 'data-icon="image"')}${meta.ai ? button('aiImage', t('aiImage'), 'ghost', 'data-icon="magic"') : ''}</div>`}</details>
    <ul class="problems">${problemHtml(question)}</ul></article>`;
}
function drawQuestions() { document.getElementById('questions').innerHTML = content.questions.map(questionCard).join('') || `<p class="empty">${t('noQuestions')}</p>`; const count = document.getElementById('count'); if (count) count.textContent = content.questions.length; }
function drawPassage() {
  const { passage } = content;
  const box = document.getElementById('passage');
  if (!editable()) { box.innerHTML = passage.text ? `<h2>${esc(passage.title || t('passage'))}</h2>${passage.images.map(id => `<img class="qimage" src="${media(id)}" alt="">`).join('')}<p class="passagetext">${lines(passage.text)}</p>` : ''; box.hidden = !passage.text; return; }
  box.innerHTML = `<h2>${t('passage')} <small>${t('optional')}</small></h2>${field(t('passageTitle'), `<input data-p="title" value="${esc(passage.title)}" maxlength="120">`)}${field(t('passageText'), `<textarea data-p="text" rows="${passage.text ? 10 : 4}" maxlength="6000" placeholder="${esc(t('passageHow'))}">${esc(passage.text)}</textarea>`)}
    <div class="thumbs">${passage.images.map((id, i) => `<div class="thumb"><img src="${media(id)}" alt="">${button('dropPassageImage', t('dropImage'), 'link', `data-i="${i}"`)}</div>`).join('')}</div>
    ${passage.images.length < 3 ? `<div class="row">${button('passageImage', t('addImage'), 'ghost', 'data-icon="image"')}${meta.ai ? button('passageAiImage', t('aiImage'), 'ghost', 'data-icon="magic"') : ''}</div>` : ''}`;
}
const ai = { topic: '', genre: 'narrative', length: '200', level: 'normal', words: '', counts: {}, own: false };
// What suits each subject: the numbers of questions to start from, and the kinds of text.
const COUNTS = { chinese: { choice: 3, fill: 2, sort: 1, order: 1 }, english: { choice: 3, fill: 3, order: 1, match: 1 }, math: { calc: 4, choice: 2, fill: 2 }, putonghua: { choice: 3, match: 1, dictation: 3 }, computer: { choice: 3, fill: 1, order: 1, match: 1 } };
const LANGUAGES = ['chinese', 'english'];
const GENRES = ['narrative', 'expository', 'letter', 'diary', 'story', 'dialogue', 'poem'], FACTS = ['expository', 'situation', 'dialogue', 'story'];
const genres = () => LANGUAGES.includes(content.subject) ? GENRES : FACTS;
const topicExample = () => t('example', { text: t(`topic.${content.subject}`) });
const nameExample = () => content.subject === 'chinese' ? t('nameExample') : topicExample();
// Keeps the numbers a teacher typed; otherwise they follow the subject.
function suitSubject() {
  if (!ai.own) ai.counts = { ...(COUNTS[content.subject] || { choice: 3, fill: 2, sort: 1, match: 1 }) };
  if (!genres().includes(ai.genre)) ai.genre = genres()[0];
}
function drawAi() {
  const box = document.getElementById('ai');
  if (!editable()) { box.hidden = true; return; }
  if (!meta.ai) { box.innerHTML = `<h2 data-icon="magic">${t('aiTitle')}</h2><p>${t('aiOff')}</p>`; return; }
  suitSubject();
  const reading = LANGUAGES.includes(content.subject);
  const total = Object.values(ai.counts).reduce((a, b) => a + b, 0);
  const text = `<div class="row">${field(t('genre'), `<select data-ai="genre">${options(genres(), ai.genre, value => t(`genre.${value}`))}</select>`)}${field(t('length'), `<select data-ai="length">${options(['80', '120', '200', '300', '400', '600'], ai.length, value => t(content.subject === 'english' ? 'aboutWords' : 'aboutN', { n: value }))}</select>`)}</div>
      ${field(t('words'), `<input data-ai="words" value="${esc(ai.words)}" ${reading ? `placeholder="${esc(t(content.subject === 'english' ? 'wordsExampleEn' : 'wordsExample'))}"` : ''}>`)}${button('aiPassage', t('makePassage'), reading ? 'primary' : 'ghost', 'data-icon="magic"')}`;
  const ask = `<div class="counts">${core.TYPES.map(type => `<label><span>${t(`type.${type}`)}</span><input type="number" min="0" max="10" data-count="${type}" value="${ai.counts[type] || 0}"></label>`).join('')}</div>
      <p class="muted">${content.passage.text ? t('fromPassage') : t('fromTopic', { subject: t(`subject.${content.subject}`) })}</p>${button('aiQuestions', t('makeQuestions', { n: total }), 'primary', `data-icon="magic" ${total ? '' : 'disabled'}`)}`;
  const opened = box.querySelector('details')?.open;
  box.innerHTML = `<h2 data-icon="magic">${t('aiTitle')} <small>${t(`subject.${content.subject}`)} · ${content.grade}</small></h2><p class="muted">${t('aiNote')}</p>${field(t('topic'), `<input data-ai="topic" value="${esc(ai.topic)}" maxlength="500" placeholder="${esc(topicExample())}">`)}
    <div class="row">${field(t('level'), `<select data-ai="level">${options(['easy', 'normal', 'hard', 'ncs'], ai.level, value => t(`level.${value}`))}</select>`)}</div>
    ${reading ? `<fieldset><legend>${t('step1')}</legend>${text}</fieldset><fieldset><legend>${t('step2')}</legend>${ask}</fieldset>`
      : `<fieldset><legend>${t('makeTitle')}</legend>${ask}</fieldset><details ${opened ? 'open' : ''}><summary>${t('withText')}</summary><p class="muted">${t('withTextNote')}</p>${text}</details>`}`;
}
async function edit(id) {
  ({ homework, mine, clips } = await api(`/${id}`));
  speech = homework.speech; savedSpeech = JSON.stringify(speech); heard = ''; ai.own = false;
  content = homework.content;
  saveState = 'saved';
  const draft = editable();
  app.innerHTML = `<header class="top"><button type="button" class="ghost" data-do="leave">← ${t('backList')}</button><h1>${esc(t(draft ? 'editTitle' : 'viewTitle'))}</h1><span class="saved" role="status"></span>${button('try', t('trial'))}${draft ? button('publish', `${t('publish')} →`, 'primary') : `<a class="primary" href="#results/${id}">${t('results')}</a>`}</header>
    <div class="editor"><div class="maincol"><section class="panel">${draft ? `${field(t('name'), `<input data-c="title" value="${esc(content.title)}" maxlength="120" placeholder="${esc(nameExample())}">`)}<div class="row">${field(t('subject'), `<select data-c="subject">${options(SUBJECTS, content.subject, value => t(`subject.${value}`))}</select>`)}${field(t('grade'), `<select data-c="grade">${options(GRADES, content.grade, value => value)}</select>`)}</div>`
      : `<h2>${esc(content.title)}</h2><p>${t(`subject.${content.subject}`)} · ${content.grade}</p><p class="notice">${t(mine ? 'lockedNote' : 'othersNote')}</p><div class="row">${mine ? button('withdraw', t('withdraw')) : ''}${button('copyThis', t('copyToEdit'))}</div>`}</section>
      <section class="panel" id="passage"></section><h2 class="qtitle">${t('questions')} <em id="count">${content.questions.length}</em></h2><div id="questions"></div>
      ${draft ? `<section class="panel adders"><h3>${t('addQuestion')}</h3><div class="types">${core.TYPES.map(type => `<button type="button" data-add="${type}"><span class="tag ${type}">${t(`type.${type}`)}</span><small>${t(`about.${type}`)}</small></button>`).join('')}</div><div class="row">${button('math', t('mathMaker'), 'ghost', 'data-icon="number"')}${button('bank', t('fromBank'), 'ghost', 'data-icon="book"')}</div></section>` : ''}<section class="panel" id="speech"></section></div>
      <aside class="panel" id="ai"></aside></div><input type="file" id="file" accept="image/*" hidden>`;
  drawPassage(); drawQuestions(); drawAi(); drawSpeech(); showSaved();
  app.onclick = editorClick;
  app.oninput = editorInput;
  app.onchange = event => { if (['subject', 'grade'].includes(event.target.dataset.c)) { drawAi(); const name = app.querySelector('[data-c="title"]'); if (name) name.placeholder = nameExample(); } if (event.target.dataset.voice !== undefined) { speech.voice = event.target.value; keepSpeech(); } if (event.target.dataset.cCheck) drawSpeech(); if (event.target.dataset.redraw || event.target.dataset.checkField) drawQuestions(); };
}
const cardOf = target => target.closest('.qcard');
const questionOf = target => content.questions.find(item => item.id === cardOf(target)?.dataset.id);
const linesOf = value => value.split('\n').map(line => line.trim()).filter(Boolean);
function editorInput(event) {
  const { target } = event, data = target.dataset;
  if (data.ai) { ai[data.ai] = target.value; return; }
  if (data.count) { ai.own = true; ai.counts[data.count] = Math.min(10, Math.max(0, Number.parseInt(target.value, 10) || 0)); const total = Object.values(ai.counts).reduce((a, b) => a + b, 0); const make = app.querySelector('[data-do="aiQuestions"]'); make.textContent = t('makeQuestions', { n: total }); make.disabled = !total; return; }
  if (!editable()) return;
  if (data.c) content[data.c] = target.value;
  else if (data.cCheck) content[data.cCheck] = target.checked;
  else if (data.p) content.passage[data.p] = target.value;
  else {
    const question = questionOf(target);
    if (!question) return;
    if (data.f) question[data.f] = data.list ? target.value.split(/[、,，\n]/).map(item => item.trim()).filter(Boolean) : target.value;
    else if (data.checkField) question[data.checkField] = target.checked;
    else if (data.option) question.options[data.option] = target.value;
    else if (data.answer) question.answer = Number(data.answer);
    else if (data.group) question.groups[data.group].name = target.value;
    else if (data.groupItems) question.groups[data.groupItems].items = linesOf(target.value);
    else if (data.lines) question[data.lines] = linesOf(target.value);
    else if (data.orders) question[data.orders] = linesOf(target.value).map(line => line.split(/[／/|]/).map(item => item.trim()).filter(Boolean));
    else if (data.pair) { const [row, side] = data.pair.split('-'); question.pairs[row][side] = target.value; }
    if (data.f === 'lang') question.write = question.lang === 'zh';
    // The platform does the sum itself, so the stored answer follows it.
    if (data.f === 'expression') { const worked = core.evaluate(target.value); if (worked) { question.answer = core.showNumber(worked, /\//.test(target.value)); cardOf(target).querySelector('[data-f="answer"]').value = question.answer; } }
    cardOf(target).querySelector('.problems').innerHTML = problemHtml(question);
  }
  changed();
}
function add(questions, byAi = false) {
  const room = core.MAX_QUESTIONS - content.questions.length;
  if (questions.length > room) toast(t('tooMany', { n: core.MAX_QUESTIONS }), true);
  const added = questions.slice(0, room).map(question => ({ ...question, id: question.id || newId(), ...(byAi ? { byAi: true } : {}) }));
  content.questions.push(...added);
  drawQuestions(); changed();
  if (added[0]) app.querySelector(`[data-id="${added[0].id}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  return added.length;
}
async function runAi(kind, body) {
  const { job } = await api(`/ai/${kind}`, { method: 'POST', body: { subject: content.subject, grade: content.grade, level: ai.level, ...body } });
  return finished(job);
}
async function finished(job, progress = () => {}) {
  const until = Date.now() + 5 * 60000;
  let misses = 0;
  while (Date.now() < until) {
    await new Promise(resolve => setTimeout(resolve, 1500));
    let state;
    try { state = await api(`/ai/${job}`, { timeout: 12000 }); misses = 0; } catch (error) { if (!error.offline || ++misses > 8) throw error; continue; }
    if (state.progress) progress(state.progress);
    if (state.done) { if (state.error) throw Object.assign(new Error(window.BuiI18n.server(state.error.message)), state.error, { message: window.BuiI18n.server(state.error.message) }); return state.result; }
  }
  throw new Error(t('aiSlow'));
}
function pickFile(accept = 'image/*') {
  return new Promise(resolve => { const input = document.getElementById('file'); input.accept = accept; input.value = ''; input.onchange = () => resolve(input.files[0] || null); input.click(); });
}
const dataUrl = blob => new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(blob); });
async function upload(blob) { return (await api('/media', { method: 'POST', body: { data: await dataUrl(blob) }, timeout: 60000 })).id; }

// ---------------------------------------------------------------- recorded reading
const cleanQuestions = () => content.questions.map(core.clean).filter(Boolean);
const readingNow = () => core.readingGroups({ ...content, questions: cleanQuestions() });
const missingNow = () => readingNow().filter(group => !clips[group.key]).length;
function drawSpeech() {
  const box = document.getElementById('speech');
  if (!box) return;
  box.hidden = !mine;
  if (!mine) return;
  const groups = readingNow(), missing = missingNow(), working = making?.id === homework.id ? making : null, altered = JSON.stringify(speech) !== savedSpeech;
  const name = key => { const at = content.questions.findIndex(item => key.slice(2) === item.id); return at < 0 ? `${t('passage')}${groups.filter(group => /^p\d/.test(group.key)).length > 1 ? ` ${Number(key.slice(1)) + 1}` : ''}` : t('questionN', { n: at + 1 }); };
  box.innerHTML = `<h2 data-icon="sound">${t('readingTitle')}</h2>${editable() ? `<label class="tick"><input type="checkbox" data-c-check="readAloud" ${content.readAloud === false ? '' : 'checked'}> ${t('allowReading')}</label>` : ''}
    ${!meta.speech ? `<p class="notice">${t('speechOff')}</p>` : !groups.length ? `<p class="muted">${t('nothingToRead')}</p>` : `<p class="muted">${t('readingNote')}</p>
    <div class="row voicepick">${field(t('voice'), `<select data-voice ${working ? 'disabled' : ''}>${options(meta.voices, speech.voice, value => t(`voice.${value}`))}</select>`)}${button('sampleVoice', t('tryVoice'), 'ghost', 'data-icon="play"')}</div>
    ${content.subject === 'putonghua' ? '' : `<div class="fixes"><b>${t('fixTitle')}</b>${speech.fixes.map((fix, i) => `<span class="fix"><b>${esc(fix.word)}</b> ${esc(fix.jyutping)}${button('hearFix', '', 'icon', `data-icon="play" data-i="${i}" aria-label="${esc(t('listen'))}"`)}${working ? '' : button('dropFix', '×', 'icon', `data-i="${i}" aria-label="${esc(t('delete'))}"`)}</span>`).join('')}${working ? '' : button('addFix', `＋ ${t('addFix')}`, 'link')}</div>`}
    <p class="readingstate" role="status" ${working ? '' : `data-icon="${missing || altered ? 'warning' : 'check'}"`}>${working ? `<span class="spin"></span>${t('makingReading', working)}` : missing || altered ? (altered && !missing ? t('readingChanged') : t('readingMissing', { n: missing, total: groups.length })) : t('readingReady', { n: groups.length })}</p>
    ${working || (!missing && !altered) ? '' : button('makeReading', t(missing === groups.length ? 'makeReading' : 'updateReading'), 'primary')}
    <div class="heard">${groups.filter(group => clips[group.key]).map(group => button('hearGroup', esc(name(group.key)), 'ghost', `data-icon="${heard === group.key ? 'stop' : 'play'}" data-key="${esc(group.key)}"`)).join('')}</div>`}`;
}
// A draft's voice is kept at once. For homework already given out it is kept only
// when the new recordings are ready, so pupils go on hearing the old ones.
async function keepSpeech() {
  drawSpeech();
  if (!editable()) return;
  try { const data = await api(`/${homework.id}/speech`, { method: 'PUT', body: speech }); savedSpeech = JSON.stringify(data.speech); clips = data.clips; } catch (error) { toast(error.message, true); }
  drawSpeech();
}
async function makeReading() {
  if (editable() && !await save()) throw new Error(t('save.failed'));
  const { id } = homework, wanted = JSON.stringify(speech);
  making = { id, done: 0, total: missingNow() || readingNow().length };
  drawSpeech();
  try {
    const { job } = await api(`/${id}/speech`, { method: 'POST', body: speech });
    const { groups } = await finished(job, progress => { making = { id, ...progress }; drawSpeech(); });
    if (homework?.id === id) { clips = groups; savedSpeech = wanted; }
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
function fixDialog() {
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
  word.focus();
}

// A picture made by AI is shown first and used only if the teacher takes it.
function aiPicture(start) {
  return new Promise(resolve => {
    const node = dialog(`<h2 data-icon="magic">${t('aiImage')}</h2>${field(t('describeImage'), `<textarea rows="3" maxlength="500" id="describe">${esc(start)}</textarea>`, t('imageNote'))}${field(t('style'), `<select id="style">${options(['storybook', 'cartoon', 'realistic'], 'storybook', value => t(`style.${value}`))}</select>`)}<div class="madeimage"></div><div class="actions"><button type="button" class="ghost" data-close>${t('cancel')}</button><button type="button" class="ghost" id="make" data-icon="magic">${t('makeImage')}</button><button type="button" class="primary" id="use" disabled>${t('useImage')}</button></div>`);
    let made = null, used = false;
    node.querySelector('#make').onclick = event => working(event.currentTarget, t('drawing'), async () => {
      ({ image: made } = await runAi('picture', { description: node.querySelector('#describe').value, style: node.querySelector('#style').value }));
      node.querySelector('.madeimage').innerHTML = `<img src="${media(made)}" alt=""><p class="muted">${t('checkImage')}</p>`;
      node.querySelector('#use').disabled = false;
    });
    node.querySelector('#use').onclick = () => { used = true; node.close(); };
    node.addEventListener('close', () => resolve(used ? made : null));
  });
}
function recordDialog(question) {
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
      timer = setTimeout(stop, 25000);
    };
    keepIt.onclick = () => working(keepIt, t('saving'), async () => { saved = await upload(blob); node.close(); });
    node.addEventListener('close', () => { stop(); if (player.src) URL.revokeObjectURL(player.src); resolve(saved); });
  });
}

async function editorClick(event) {
  const target = event.target.closest('button');
  if (!target) return;
  const { add: type, do: action } = target.dataset;
  if (type) { add([{ id: newId(), type, prompt: '', ...JSON.parse(JSON.stringify(DEFAULTS[type])), ...(type === 'dictation' && content.subject === 'english' ? { lang: 'en', write: false } : {}) }]); return; }
  const question = questionOf(target), index = content.questions.indexOf(question), i = Number(target.dataset.i);
  const redraw = () => { drawQuestions(); changed(); };
  const swap = to => { content.questions.splice(to, 0, content.questions.splice(index, 1)[0]); redraw(); app.querySelector(`[data-id="${question.id}"]`).scrollIntoView({ block: 'nearest' }); };
  const actions = {
    leave: async () => { if (await save() === false && !await confirmed(t('leaveUnsaved'), t('leave'), true)) return; saveState = 'saved'; location.hash = ''; },
    try: () => trial(),
    publish: () => working(target, t('saving'), async () => { if (!await save()) throw new Error(t('save.failed')); await publishDialog(); }),
    withdraw: () => working(target, t('saving'), async () => { await api(`/${homework.id}/withdraw`, { method: 'POST' }); await edit(homework.id); }),
    copyThis: () => working(target, t('opening'), async () => { location.hash = `edit/${(await api(`/${homework.id}/copy`, { method: 'POST' })).homework.id}`; }),
    up: () => swap(index - 1), down: () => swap(index + 1),
    twin: () => { content.questions.splice(index + 1, 0, { ...JSON.parse(JSON.stringify(question)), id: newId() }); redraw(); },
    drop: async () => { if (await confirmed(t('dropAsk', { n: index + 1 }), t('delete'), true)) { content.questions.splice(content.questions.indexOf(question), 1); redraw(); } },
    addOption: () => { question.options.push(''); redraw(); },
    dropOption: () => { question.options.splice(i, 1); if (question.answer === i) question.answer = 0; else if (question.answer > i) question.answer--; redraw(); },
    addGroup: () => { question.groups.push({ name: '', items: [] }); redraw(); }, dropGroup: () => { question.groups.splice(i, 1); redraw(); },
    addPair: () => { question.pairs.push(['', '']); redraw(); }, dropPair: () => { question.pairs.splice(i, 1); redraw(); },
    dropImage: () => { delete question.image; redraw(); }, dropAudio: () => { delete question.audio; redraw(); },
    hear: () => { if (question.word) speak(question, saveState === 'saved' && clips[`w:${question.id}`]); },
    sampleVoice: () => hearSample(target, { voice: speech.voice }), hearFix: () => hearSample(target, { voice: speech.voice, ...speech.fixes[i] }), hearGroup: () => hearGroup(target.dataset.key),
    addFix: () => fixDialog(), dropFix: () => { speech.fixes.splice(i, 1); return keepSpeech(); }, makeReading: () => makeReading().catch(error => toast(error.message, true)),
    record: async () => { const id = await recordDialog(question); if (id) { question.audio = id; redraw(); } },
    image: async () => { const file = await pickFile(); if (file) await working(target, t('uploading'), async () => { question.image = await upload(file); redraw(); }); },
    aiImage: async () => { const id = await aiPicture(question.prompt); if (id) { question.image = id; redraw(); } },
    passageImage: async () => { const file = await pickFile(); if (file) await working(target, t('uploading'), async () => { content.passage.images.push(await upload(file)); drawPassage(); changed(); }); },
    passageAiImage: async () => { const id = await aiPicture(content.passage.title || ai.topic); if (id) { content.passage.images.push(id); drawPassage(); changed(); } },
    dropPassageImage: () => { content.passage.images.splice(i, 1); drawPassage(); changed(); },
    aiPassage: async () => {
      if (content.passage.text && !await confirmed(t('replacePassage'), t('replace'))) return;
      await working(target, t('writing'), async () => {
        const made = await runAi('passage', { topic: ai.topic, genre: t(`genre.${ai.genre}`), length: ai.length, words: ai.words.split(/[、,，]/) });
        Object.assign(content.passage, made);
        if (!content.title) { content.title = made.title; app.querySelector('[data-c="title"]').value = made.title; }
        drawPassage(); drawQuestions(); changed(); toast(t('passageReady'));
      });
      drawAi();
    },
    aiQuestions: () => working(target, t('asking'), async () => {
      const made = await runAi('questions', { topic: ai.topic, passage: content.passage.text, counts: ai.counts, avoid: content.questions.map(item => item.prompt || item.word || '') });
      const count = add(made.questions, true);
      toast(count < made.asked ? t('madeSome', { n: count, asked: made.asked }) : t('madeAll', { n: count }));
    }),
    again: () => working(target, t('asking'), async () => {
      const made = await runAi('questions', { topic: ai.topic || content.title, passage: content.passage.text, counts: { [question.type]: 1 }, avoid: content.questions.map(item => item.prompt || item.word || '') });
      const now = content.questions.indexOf(question);
      if (now >= 0) { content.questions.splice(now, 1, { ...made.questions[0], byAi: true }); redraw(); }
    }),
    math: () => mathDialog(), bank: () => bankDialog(target),
  };
  await actions[action]?.();
}
function mathDialog() {
  const node = dialog(`<h2 data-icon="number">${t('mathMaker')}</h2><p class="muted">${t('mathNote')}</p>${field(t('mathTopic'), `<select id="topic">${meta.mathTopics.map(item => `<option value="${esc(item.id)}">${esc(item.name)}</option>`).join('')}</select>`)}${field(t('howMany'), '<input type="number" id="many" min="1" max="20" value="5">')}<div class="actions"><button type="button" class="ghost" data-close>${t('cancel')}</button><button type="button" class="primary" id="make">${t('addThem')}</button></div>`, 'small');
  node.querySelector('#make').onclick = event => working(event.currentTarget, t('opening'), async () => { const { questions } = await api('/math', { method: 'POST', body: { topic: node.querySelector('#topic').value, count: node.querySelector('#many').value } }); node.close(); add(questions); });
}
async function bankDialog(target) {
  const data = await working(target, t('opening'), () => api('/bank'));
  if (!data) return;
  const node = dialog(`<h2 data-icon="book">${t('fromBank')}</h2><div class="banklist">${data.sets.map(set => `<button type="button" data-set="${esc(set.id)}"><strong>${esc(set.title)}</strong><small>${t('countN', { n: set.questionCount })}</small></button>`).join('') || `<p class="empty">${t('noBank')}</p>`}</div><div class="actions"><button type="button" class="ghost" data-close>${t('close')}</button></div>`);
  node.querySelector('.banklist').onclick = event => { const set = event.target.closest('[data-set]'); if (set) working(set, t('opening'), async () => { const { questions } = await api(`/bank/${set.dataset.set}`, { timeout: 60000 }); node.close(); add(questions); }); };
}
function trial() {
  const node = dialog('<div class="trialroot"></div>', 'full');
  node.addEventListener('close', hush);
  createPlayer(node.querySelector('.trialroot'), { content: JSON.parse(JSON.stringify({ ...content, questions: content.questions.map(core.clean).filter(item => item && !core.problems(item).some(problem => problem.level === 'stop')) })), seed: 'trial', preview: true, clips, onExit: () => node.close(), onSubmit: async () => node.close() });
}

async function publishDialog() {
  const clean = content.questions.map(core.clean);
  const stopped = clean.map((question, i) => core.problems(question).some(item => item.level === 'stop') ? i + 1 : 0).filter(Boolean);
  const looks = clean.map((question, i) => core.problems(question, content.passage.text).some(item => item.level === 'look') ? i + 1 : 0).filter(Boolean);
  const missing = [!content.title.trim() && t('needTitle'), !clean.length && t('needQuestion'), stopped.length && t('needFix', { n: stopped.join('、') })].filter(Boolean);
  if (missing.length) { toast(missing.join(' '), true); app.querySelector(stopped.length ? `[data-id="${content.questions[stopped[0] - 1].id}"]` : '[data-c="title"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
  const response = await fetch('/api/classroom-audience/options', { credentials: 'include' });
  const roster = await response.json();
  if (!response.ok || !roster.success) throw new Error(roster.message || t('failed'));
  // Start with the homework's own year, so a slip never sends it to the whole school.
  const first = homework.publishedAt ? homework.audience : roster.classes.includes(content.grade) ? [{ classNames: [content.grade], groupField: '', groupNames: [] }] : [];
  const week = new Date(Date.parse(meta.today) + 7 * 86400000).toISOString().slice(0, 10);
  const node = dialog(`<h2>${t('publish')}</h2>${looks.length ? `<p class="notice" data-icon="warning">${t('lookAgain', { n: looks.join('、') })}</p>` : ''}${clean.some(item => item.type === 'short') ? `<p class="notice">${t('hasShort')}</p>` : ''}<div class="row">${field(t('dueDate'), `<input type="date" id="due" min="${meta.today}" value="${esc(homework.dueDate || (homework.publishedAt ? '' : week))}">`, t('dueNote'))}${field(t('coins'), `<input type="number" id="coins" min="0" max="${meta.maxCoins}" value="${homework.coins}">`, t('coinsNote'))}</div><div id="audience"></div><div class="actions"><button type="button" class="ghost" data-close>${t('cancel')}</button><button type="button" class="primary" id="go">${t(homework.publishedAt ? 'saveSettings' : 'publishNow')}</button></div>`);
  const go = node.querySelector('#go');
  const editor = mountAudienceEditor(node.querySelector('#audience'), { roster, rules: first, language: lang, onChange: (rules, count) => { go.disabled = rules.length > 0 && !rules.some(rule => !rule.classNames.length && !rule.groupNames.length) && count === 0; } });
  node.addEventListener('close', () => editor.destroy());
  go.onclick = () => working(go, t('saving'), async () => {
    // Pupils should find the recordings ready the first time they open it.
    if (meta.speech && homework.status === 'draft' && missingNow()) {
      const show = setInterval(() => { if (making) go.innerHTML = `<span class="spin"></span>${t('makingReading', making)}`; }, 300);
      try { await makeReading(); } catch (error) { if (!await confirmed(t('publishUnread', { why: error.message }), t('publishAnyway'))) return; } finally { clearInterval(show); }
    }
    await api(`/${homework.id}/publish`, { method: 'POST', body: { audience: editor.getRules(), dueDate: node.querySelector('#due').value, coins: Number(node.querySelector('#coins').value) } });
    node.close();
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
    if (question.type === 'fill') right.forEach((ok, i) => { if (!ok) note(`${i}:${core.plain(first[i])}`, `${right.length > 1 ? `(${i + 1}) ` : ''}${first[i]}`, { blank: i, answer: first[i] }); });
    else if (!right.every(Boolean)) note(JSON.stringify(first), core.answerText(question, first), question.type === 'order' ? { answer: first } : null);
  }
  return [...rows.values()].sort((a, b) => b.names.length - a.names.length).slice(0, 12);
}
function questionStats(question) {
  const done = data.students.filter(item => item.answers);
  const marks = done.map(item => item.result.marks[question.id]).filter(mark => typeof mark === 'number');
  return { rate: marks.length ? Math.round(done.filter(item => question.type === 'short' ? item.result.marks[question.id] === 1 : core.partsRight(question, item.answers[question.id]?.[0]).every(Boolean)).length / marks.length * 100) : null, waiting: done.length - marks.length };
}
function drawResults() {
  const { students } = data;
  const { questions } = data.homework.content;
  const done = students.filter(item => item.state === 'submitted');
  const percents = done.map(item => item.result.percent).filter(value => value !== null);
  const opened = new Set([...app.querySelectorAll('details[open]')].map(node => node.dataset.q));
  app.innerHTML = `<header class="top"><a class="ghost" href="#">← ${t('backList')}</a><h1>${esc(data.homework.content.title)}</h1><a class="ghost" href="#edit/${data.homework.id}">${t('seeQuestions')}</a>${data.mine ? `${button('settings', t(data.homework.status === 'closed' ? 'reopen' : 'settings'))}${data.homework.status === 'published' ? button('close', t('closeIt')) : ''}` : ''}${button('refresh', t('refresh'))}</header>
    <div class="wrap wide"><p class="meta"><span class="status ${data.homework.status}">${t(`status.${data.homework.status}`)}</span> ${esc(window.BuiI18n.server(data.audienceText))}${data.homework.dueDate ? ` · ${t('dueOn', { date: showDate(data.homework.dueDate) })}` : ''}</p>
    <div class="stats"><div><b>${done.length} / ${students.length}</b><span>${t('handed')}</span></div><div><b>${percents.length ? `${Math.round(percents.reduce((a, b) => a + b, 0) / percents.length)}%` : '—'}</b><span>${t('average')}</span></div><div><b>${done.filter(item => item.result.waiting).length}</b><span>${t('toMark')}</span></div></div>
    <h2>${t('byQuestion')}</h2><p class="muted">${t('rateNote')}</p><div class="qstats">${questions.map((question, i) => ({ question, i, ...questionStats(question) })).sort((a, b) => (a.rate ?? 101) - (b.rate ?? 101) || a.i - b.i).map(({ question, i, rate, waiting }) => {
      const wrong = question.type === 'short' ? [] : wrongAnswers(question);
      return `<details data-q="${esc(question.id)}" ${opened.has(question.id) ? 'open' : ''}><summary><span class="qno">${i + 1}</span><span class="qname">${esc(question.prompt || question.word || core.correctText(question)).slice(0, 80)}</span><span class="bar"><i class="${rate === null ? '' : rate < 50 ? 'low' : rate < 80 ? 'mid' : 'high'}" style="width:${rate ?? 0}%"></i></span><b>${rate === null ? '—' : `${rate}%`}</b>${waiting ? `<em>${t('toMarkN', { n: waiting })}</em>` : ''}</summary>
        <p class="correct"><small>${t(question.type === 'short' ? 'sample' : 'answer')}</small>${lines(core.correctText(question)) || '—'}</p>
        ${question.type === 'short' ? done.map(student => `<div class="shortanswer" data-student="${esc(student.id)}"><strong>${esc(student.name)}</strong><div class="given">${lines(core.answerText(question, student.answers[question.id]?.[0]))}${soundHtml(core.shortAnswer(student.answers[question.id]?.[0]).audio)}</div>${data.mine ? `<div class="marker" data-mark-question="${esc(question.id)}">${[[1, 'markFull'], [0.5, 'markHalf'], [0, 'markNone']].map(([amount, label]) => `<button type="button" data-mark="${amount}" class="${student.result.marks[question.id] === amount ? 'on' : ''}">${t(label)}</button>`).join('')}</div>` : ''}</div>`).join('') || `<p class="muted">${t('nobodyYet')}</p>`
          : wrong.length ? `<ul class="wrongs">${wrong.map((row, n) => `<li><span>${lines(row.label) || '—'}</span><small>${row.names.length} · ${esc(row.names.join('、'))}</small>${row.accept && data.mine ? button('accept', `✓ ${t('acceptThis')}`, 'ghost', `data-question="${esc(question.id)}" data-n="${n}"`) : ''}</li>`).join('')}</ul>` : `<p class="muted">${t(done.length ? 'noWrong' : 'nobodyYet')}</p>`}</details>`; }).join('')}</div>
    <h2>${t('byStudent')}</h2><div class="tablebox"><table><thead><tr><th>${t('class')}</th><th>${t('student')}</th><th>${t('progress')}</th><th>${t('scoreHead')}</th><th></th></tr></thead><tbody>${students.map(student => `<tr class="${student.state}"><td>${esc(student.className)} ${esc(student.classNo ?? '')}</td><td>${esc(student.name)}</td><td>${student.state === 'submitted' ? `✓ ${t(student.late ? 'handedLate' : 'handed')}` : student.state === 'working' ? t('doneN', { n: student.answeredCount, total: questions.length }) : t('notBegun')}</td><td>${student.state === 'submitted' ? `${student.result.percent === null ? '—' : `${student.result.percent}%`}${student.result.waiting ? ` <em>${t('toMark')}</em>` : ''}` : ''}</td><td>${student.state === 'submitted' ? button('see', t('see'), 'ghost', `data-student="${esc(student.id)}"`) : ''}</td></tr>`).join('') || `<tr><td colspan="5">${t('noStudents')}</td></tr>`}</tbody></table></div></div>`;
}
async function mark(studentId, questionId, amount) {
  const { result } = await api(`/${data.homework.id}/marks/${encodeURIComponent(studentId)}`, { method: 'PUT', body: { marks: { [questionId]: amount } } });
  data.students.find(item => item.id === studentId).result = result;
  drawResults();
}
async function results(id) {
  data = await api(`/${id}/results`);
  homework = data.homework; content = homework.content; mine = data.mine;
  app.innerHTML = '';
  drawResults();
  app.oninput = app.onchange = null;
  app.onclick = async event => {
    const target = event.target.closest('button');
    if (!target) return;
    const { do: action, student: studentId } = target.dataset;
    if (target.dataset.mark !== undefined) { await working(target, '', () => mark(target.closest('[data-student]').dataset.student, target.closest('[data-mark-question]').dataset.markQuestion, Number(target.dataset.mark))); return; }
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
async function route() {
  // Coming back with unsaved work must not lose it.
  if (shown.startsWith('edit') && saveState !== 'saved' && editable() && !await save()) { if (location.hash.slice(1) !== shown) history.replaceState(null, '', `#${shown}`); toast(t('save.failed'), true); return; }
  document.querySelectorAll('dialog').forEach(node => node.close());
  app.onclick = app.oninput = app.onchange = null;
  shown = location.hash.slice(1);
  const [page, id] = shown.split('/');
  try {
    if (!meta) { meta = await api('/meta'); setAccount(meta.account); }
    if (page === 'edit') await edit(id); else if (page === 'results') await results(id); else { homework = null; await list(); }
    window.scrollTo(0, 0);
  } catch (error) {
    app.innerHTML = `<header class="top"><a class="ghost" href="${id ? '#' : '/'}">← ${t(id ? 'backList' : 'backHome')}</a><h1>${t('title')}</h1></header><div class="wrap"><div class="empty" role="alert"><p>${esc(error.message)}</p>${button('retry', t('retry'), 'primary')}</div></div>`;
    app.onclick = event => { if (event.target.closest('[data-do="retry"]')) route(); };
  }
}
addEventListener('hashchange', route);
route();
