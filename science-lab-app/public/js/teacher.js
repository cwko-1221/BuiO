import { experiments } from './data/experiments.js';

const t = window.BuiI18n.t;
const locale = window.BuiI18n.lang === 'en-US' ? 'en-GB' : 'zh-HK';
const CLASS_KEY = 'buio-science-lab:teacher-class';
const $ = (selector) => document.querySelector(selector);
const dom = {
  select: $('#classSelect'), refresh: $('#refreshButton'), overview: $('#overview'), wrap: $('#tableWrap'),
  head: $('#tableHead'), body: $('#tableBody'), message: $('#message'), dialog: $('#studentDialog'),
};
let request = 0;

// Names come from the school roll, so everything is written as text, never HTML.
function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = text;
  return element;
}

const date = (time) => new Date(time).toLocaleDateString(locale, { dateStyle: 'medium' });

function status(entry) {
  if (entry?.completed) {
    const stars = entry.bestScore;
    return { kind: 'done', text: '★'.repeat(stars) + '☆'.repeat(3 - stars), label: t('sl.tDone', { count: stars }) };
  }
  if (!entry) return { kind: 'none', text: '—', label: t('sl.tNotStarted') };
  const steps = entry.stepsTotal ? `${entry.stepsDone}/${entry.stepsTotal}` : '';
  return { kind: 'going', text: steps || t('sl.tGoing'), label: `${t('sl.tGoing')} ${steps}`.trim() };
}

function render({ classes, className, students }) {
  dom.select.replaceChildren(
    ...classes.map((name) => new Option(name, name)),
    new Option(t('sl.tAllClasses'), 'all'),
  );
  dom.select.value = className;
  dom.message.hidden = students.length > 0;
  dom.message.textContent = t('sl.tNoStudents');
  dom.wrap.hidden = !students.length;
  const maps = students.map((student) => new Map(student.progress.map((entry) => [entry.experimentId, entry])));
  const started = maps.filter((map) => map.size).length;
  dom.overview.textContent = students.length ? t('sl.tOverview', { started, total: students.length }) : '';

  const head = node('tr');
  const corner = node('th', '', t('sl.tStudent'));
  corner.scope = 'col';
  head.append(corner);
  for (const experiment of experiments) {
    const cell = node('th', '', experiment.title);
    cell.scope = 'col';
    const done = maps.filter((map) => map.get(experiment.id)?.completed).length;
    cell.append(node('small', '', t('sl.tClassDone', { done, total: students.length })));
    head.append(cell);
  }
  const totalHead = node('th', '', t('sl.tTotal'));
  totalHead.scope = 'col';
  head.append(totalHead);
  dom.head.replaceChildren(head);

  dom.body.replaceChildren(...students.map((student, index) => {
    const row = node('tr');
    const name = node('th');
    name.scope = 'row';
    const button = node('button', 'student-button');
    button.type = 'button';
    button.append(node('small', '', place(student, className === 'all')), node('span', '', student.name));
    button.addEventListener('click', () => openStudent(student, maps[index]));
    name.append(button);
    row.append(name);
    for (const experiment of experiments) {
      const state = status(maps[index].get(experiment.id));
      const cell = node('td', state.kind);
      const text = node('span', '', state.text);
      text.setAttribute('role', 'img');
      text.setAttribute('aria-label', state.label);
      cell.append(text);
      row.append(cell);
    }
    const done = experiments.filter((experiment) => maps[index].get(experiment.id)?.completed).length;
    row.append(node('td', 'total', `${done} / ${experiments.length}`));
    return row;
  }));
}

function place(student, withClass) {
  const number = student.classNo == null ? '' : `${student.classNo}`;
  return withClass ? [student.className, number].filter(Boolean).join(' · ') : number;
}

function openStudent(student, progress) {
  $('#studentClass').textContent = place(student, true);
  $('#studentName').textContent = student.name;
  $('#studentDetail').replaceChildren(...experiments.map((experiment) => {
    const entry = progress.get(experiment.id);
    const state = status(entry);
    const item = node('li');
    const when = entry?.completed ? entry.completedAt && t('sl.tDoneOn', { date: date(entry.completedAt) })
      : entry?.lastPlayedAt && t('sl.tLastOn', { date: date(entry.lastPlayedAt) });
    item.append(node('span', '', experiment.title), node('span', '', [entry?.completed ? state.text : state.label, when].filter(Boolean).join(' · ')));
    return item;
  }));
  dom.dialog.showModal();
}

async function load(className) {
  const current = ++request;
  dom.refresh.disabled = true;
  try {
    const response = await fetch(`/api/science-lab/teacher/summary?className=${encodeURIComponent(className)}`, { credentials: 'include' });
    if ([401, 403].includes(response.status)) { location.href = '/'; return; }
    if (!response.ok) throw Object.assign(new Error('summary unavailable'), { status: response.status });
    const data = await response.json();
    if (current !== request) return;
    render(data);
    try { localStorage.setItem(CLASS_KEY, data.className); } catch { /* private mode */ }
  } catch (error) {
    if (current !== request) return;
    // Never leave another class's figures under the newly chosen name.
    console.error('Class progress could not be loaded.', error);
    dom.wrap.hidden = true;
    dom.overview.textContent = '';
    dom.message.hidden = false;
    dom.message.textContent = t('sl.tFailed');
  } finally {
    if (current === request) { dom.refresh.disabled = false; dom.select.disabled = !dom.select.options.length; }
  }
}

let remembered = '';
try { remembered = localStorage.getItem(CLASS_KEY) || ''; } catch { /* private mode */ }
dom.select.addEventListener('change', () => load(dom.select.value));
dom.refresh.addEventListener('click', () => load(dom.select.value || remembered));
$('#closeDialog').addEventListener('click', () => dom.dialog.close());
load(remembered);
