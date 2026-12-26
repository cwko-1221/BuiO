// Marking one question at a time through the whole class: the work, five grades on
// keys 1 to 5, and comments that can be used again.
import { core, t, esc, lines, media, toast, promptOf, NOTES } from './common.js';
import { boardOf, workHtml, LEVELS } from './review.js';

// Written in the language of the work, whatever language the teacher's screen is in.
const STOCK = {
  zh: { all: ['做得很好，繼續努力！', '內容豐富，很有心思。', '有進步！', '請再仔細看看題目。'], write: ['句子通順，用詞恰當。', '描寫生動。', '可以多寫一些細節。', '留意錯別字。', '留意標點符號。'], speak: ['讀音清楚，聲音響亮。', '讀得很有感情。', '可以讀慢一點。', '聲音可以再大一些。', '留意個別字的讀音。'], photo: ['很有創意！', '做得整齊美觀。', '步驟清楚。', '書寫可以更整齊。', '相片不夠清楚。'], short: ['答案完整。', '可以多加一點解釋。', '試從課文找出依據。'] },
  en: { all: ['Well done! Keep it up!', 'Good ideas.', 'You are improving!', 'Please read the question again.'], write: ['Clear sentences and good word choice.', 'Lively description.', 'Add more details.', 'Check your spelling.', 'Check your punctuation.', 'Check your tenses.'], speak: ['Clear and loud.', 'You read with feeling.', 'Try reading more slowly.', 'Speak a little louder.', 'Watch the ending sounds.'], photo: ['Very creative!', 'Neat work.', 'Clear steps.', 'Write more neatly.', 'The photo is not clear.'], short: ['A complete answer.', 'Explain a little more.', 'Look for evidence in the text.'] },
};

// What the AI suggested, kept while the page is open: it costs a little each time.
const advice = new Map();

export function openMarking(root, { data, account, questionId, save, suggest, back }) {
  const { content } = data.homework;
  const questions = content.questions.filter(core.byTeacher);
  const students = data.students.filter(item => item.state === 'submitted');
  const markOf = (student, question) => student.result.marks[question.id];
  const place = `buio:online-homework:comments:${account}`, words = STOCK[content.subject === 'english' ? 'en' : 'zh'];
  let own = [];
  try { own = JSON.parse(localStorage.getItem(place)) || []; } catch { /* Only the ready-made comments then. */ }
  const keepOwn = () => { try { localStorage.setItem(place, JSON.stringify(own)); } catch { toast(t('failed'), true); } };
  let question = questions.find(item => item.id === questionId) || questions.find(item => students.some(student => typeof markOf(student, item) !== 'number')) || questions[0];
  const firstLeft = () => { const i = students.findIndex(student => typeof markOf(student, question) !== 'number'); return i < 0 ? 0 : i; };
  let at = firstLeft(), draft = null, turned = 0, queue = Promise.resolve();
  const noteOf = student => student.teacherMarks?.[NOTES]?.[question.id] || '';

  function render(focus) {
    const student = students[at], mark = core.levelOf(question, student), left = students.filter(item => typeof markOf(item, question) !== 'number').length;
    turned = 0;
    root.innerHTML = `<header class="top"><button type="button" class="ghost" data-m="back">← ${t('backResults')}</button><h1>${t('marking')}</h1><span class="saved" role="status">${left ? t('leftToMark', { n: left }) : t('allMarked')}</span></header>
      <div class="marking"><section class="panel"><div class="qhead">${questions.length > 1 ? `<select data-m="question" aria-label="${esc(t('questions'))}">${questions.map(item => `<option value="${esc(item.id)}" ${item === question ? 'selected' : ''}>${t('questionN', { n: content.questions.indexOf(item) + 1 })} · ${t(`type.${item.type}`)}</option>`).join('')}</select>` : `<span class="tag ${question.type}">${t(`type.${question.type}`)}</span>`}</div>
          <h3>${lines(promptOf(question))}</h3>${question.image ? `<img class="qimage" src="${media(question.image)}" alt="">` : ''}${boardOf(question)}${question.sample ? `<p class="correct"><small>${t('sample')}</small>${lines(question.sample)}</p>` : ''}
          <nav class="pupils" aria-label="${esc(t('byStudent'))}">${students.map((item, i) => `<button type="button" data-pupil="${i}" class="${i === at ? 'now' : ''} ${typeof markOf(item, question) === 'number' ? 'done' : ''}">${esc(item.className)} ${esc(item.classNo ?? '')} ${esc(item.name)}</button>`).join('')}</nav></section>
        <section class="panel work"><div class="qhead"><h2>${esc(student.name)} <small>${esc(student.className)} ${esc(student.classNo ?? '')}</small></h2>${core.shortAnswer(student.answers[question.id]?.[0]).photos.length ? `<button type="button" class="ghost" data-m="turn">${t('turnPhoto')}</button>` : ''}</div>
          <div class="handedwork">${workHtml(question, student.answers[question.id]?.[0])}</div>
          <div class="advice"></div>${question.type === 'word' ? `<p class="muted">${t('changeSaying')}</p>` : ''}
          <div class="levels" role="group" aria-label="${esc(t('grade5'))}">${LEVELS.map(([amount, label], i) => `<button type="button" data-level="${amount}" class="l${i + 1} ${mark === amount ? 'on' : ''}" aria-pressed="${mark === amount}"><kbd>${i + 1}</kbd>${t(label)}</button>`).join('')}</div>
          <label class="field"><span>${t('comment')}</span><textarea data-m="note" rows="2" maxlength="500" placeholder="${esc(t('commentHow'))}">${esc(draft ?? noteOf(student))}</textarea></label>
          <div class="stock">${[...own.map((text, i) => `<span class="ownword"><button type="button" data-say="${esc(text)}">${esc(text)}</button><button type="button" class="icon" data-forget="${i}" aria-label="${esc(t('delete'))}">×</button></span>`), ...[...words[question.type === 'word' ? 'speak' : question.type], ...words.all].map(text => `<button type="button" data-say="${esc(text)}">${esc(text)}</button>`)].join('')}</div>
          <button type="button" class="link" data-m="keep">＋ ${t('keepComment')}</button>
          <div class="actions"><button type="button" class="ghost" data-m="before" ${at ? '' : 'disabled'}>← ${t('pupilBefore')}</button><button type="button" class="primary" data-m="after">${t(at < students.length - 1 ? 'pupilAfter' : 'finishMarking')} →</button></div><p class="muted">${t('markKeys')}</p></section></div>`;
    paintAdvice();
    root.querySelector('.pupils .now')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (focus) root.querySelector(focus)?.focus();
  }
  // ---------------------------------------------------------------- the AI's suggestion
  // It is only shown. A level and a comment are kept when the teacher takes them.
  const keyOf = student => `${data.homework.id}/${question.id}/${student.id}`;
  const readable = student => { const { text, photos } = core.shortAnswer(student.answers[question.id]?.[0]); return question.type !== 'speak' && Boolean(text.trim() || photos.length); };
  const unseen = () => students.filter(student => typeof markOf(student, question) !== 'number' && readable(student) && !advice.has(keyOf(student)));
  function adviceHtml(student) {
    if (!suggest || !readable(student)) return '';
    const now = advice.get(keyOf(student));
    if (!now) {
      const left = unseen().length;
      return `<div class="row"><button type="button" class="ghost" data-m="advise" data-icon="magic">${t('advise')}</button>${left > 1 ? `<button type="button" class="ghost" data-m="adviseall">${t('adviseAll', { n: left })}</button>` : ''}</div><p class="muted">${t('adviseNote')}</p>`;
    }
    if (now.error) return `<p class="notice" role="alert">${esc(now.error)}</p><button type="button" class="ghost" data-m="advise">${t('retry')}</button>`;
    if (!now.result) { const { step, percent } = now.progress || { step: 'waitTurn', percent: 0 }; return `<div class="aiprogress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}" aria-label="${esc(t(`step.${step}`))}"><p><span>${t(`step.${step}`)}</span><b>${percent}%</b></p><i><u style="width:${percent}%"></u></i></div>`; }
    const { text, mark, reason, comment, mistakes, unclear } = now.result;
    const again = `<button type="button" class="link" data-m="advise">${t('adviseAgain')}</button>`;
    if (!text) return `<p class="notice">${t('adviseNone')}</p>${again}`;
    return `<div class="suggested"><p><b data-icon="magic">${t('suggests', { level: t(LEVELS.find(([amount]) => amount === mark)[1]) })}</b> <span>${esc(reason)}</span></p><p class="says">${esc(comment)}</p>
      ${mistakes.length ? `<p class="slips"><small>${t('slips')}</small>${mistakes.map(({ wrong, right }) => `<span>${esc(wrong)} → <b>${esc(right)}</b></span>`).join('')}</p>` : ''}${unclear ? `<p class="notice">${t('unclear', { n: unclear })}</p>` : ''}
      ${core.shortAnswer(student.answers[question.id]?.[0]).photos.length ? `<details><summary>${t('asRead')}</summary><p>${lines(text)}</p></details><p class="muted">${t('asReadNote')}</p>` : ''}
      <div class="row"><button type="button" class="primary" data-m="take">${t('takeBoth')}</button><button type="button" class="ghost" data-m="takewords">${t('takeWords')}</button>${again}</div></div>`;
  }
  // Only this box is drawn again, so a comment being typed is left alone.
  function paintAdvice() { const box = root.querySelector('.advice'), open = box?.querySelector('details')?.open; if (!box) return; box.innerHTML = adviceHtml(students[at]); if (open) box.querySelector('details')?.setAttribute('open', ''); }
  const line = [];
  let running = 0;
  async function work() {
    const next = line.shift();
    if (!next) return;
    running++;
    const { key, student, about, turn } = next;
    const paint = now => { advice.set(key, now); if (root.querySelector('.marking')) paintAdvice(); };
    try { paint({ result: await suggest(student, about, turn, progress => paint({ progress })) }); } catch (error) {
      paint({ error: error.message });
      // With nothing left for today or no connection, the rest would fail too.
      if (['AI_QUOTA', 'AI_KEY', 'AI_NOT_SET'].includes(error.code) || error.offline) for (const { key: other } of line.splice(0)) advice.delete(other);
    }
    running--;
    if (root.querySelector('.marking')) work(); else for (const { key: other } of line.splice(0)) advice.delete(other);
  }
  function advise(list, turn) {
    for (const student of list) { const key = keyOf(student); advice.set(key, {}); line.push({ key, student, about: question, turn }); }
    while (running < 2 && line.length) work();
    paintAdvice();
  }
  // Marks go on in order while the teacher is already looking at the next pupil.
  function store(student, marks) {
    const about = question, notes = draft !== null && draft !== noteOf(student) ? { [about.id]: draft } : undefined;
    draft = null;
    if (!marks && !notes) return;
    const before = { result: student.result, teacherMarks: student.teacherMarks };
    student.result = { ...student.result, marks: { ...student.result.marks, ...marks } };
    student.teacherMarks = { ...student.teacherMarks, ...marks, [NOTES]: { ...student.teacherMarks?.[NOTES], ...notes } };
    queue = queue.then(() => save(student, { marks, notes })).catch(error => {
      Object.assign(student, before);
      toast(t('markFailed', { name: student.name, why: error.message }), true);
      if (root.querySelector('.marking')) render();
    });
  }
  function show(index) { store(students[at]); at = Math.min(students.length - 1, Math.max(0, index)); render(); window.scrollTo(0, 0); }
  function grade(amount) {
    const wasNew = typeof markOf(students[at], question) !== 'number';
    store(students[at], { [question.id]: amount });
    // On to the next one not marked yet; changing a mark stays with the pupil.
    const next = wasNew ? [...students.keys()].slice(at + 1).concat([...students.keys()].slice(0, at)).find(i => typeof markOf(students[i], question) !== 'number') : undefined;
    if (next !== undefined) { at = next; render(); window.scrollTo(0, 0); return; }
    render();
    if (wasNew) toast(t('allMarked'));
  }
  async function leave() { store(students[at]); await queue; back(); }
  root.onclick = event => {
    const target = event.target.closest('button');
    if (!target) return;
    const { m, pupil, level, say, forget } = target.dataset, note = root.querySelector('[data-m="note"]');
    if (pupil) show(Number(pupil));
    else if (level) grade(Number(level));
    else if (say) { draft = [note.value.trim(), say].filter(Boolean).join(content.subject === 'english' ? ' ' : ''); note.value = draft; store(students[at]); }
    else if (forget) { own.splice(Number(forget), 1); keepOwn(); draft = note.value; render(); }
    else if (m === 'back') leave();
    else if (m === 'before') show(at - 1);
    else if (m === 'after') { if (at < students.length - 1) show(at + 1); else leave(); }
    else if (m === 'advise') advise([students[at]], turned % 360);
    else if (m === 'adviseall') advise([...new Set([students[at], ...unseen()])].filter(student => !advice.has(keyOf(student))));
    else if (m === 'take' || m === 'takewords') {
      const { mark, comment } = advice.get(keyOf(students[at])).result;
      draft = comment; note.value = comment;
      if (m === 'take') grade(mark); else store(students[at]);
    }
    else if (m === 'turn') { turned += 90; root.querySelectorAll('.handedwork .photos img').forEach(image => { image.style.transform = `rotate(${turned}deg)`; }); }
    else if (m === 'keep') { const text = note.value.trim(); if (!text) { toast(t('commentFirst'), true); return; } own = [text, ...own.filter(item => item !== text)].slice(0, 20); keepOwn(); draft = note.value; render(); }
  };
  root.oninput = event => { if (event.target.dataset.m === 'note') draft = event.target.value; };
  root.onchange = event => { if (event.target.dataset.m === 'question') { store(students[at]); question = questions.find(item => item.id === event.target.value); at = firstLeft(); render(); } else if (event.target.dataset.m === 'note') store(students[at]); };
  root.onkeydown = event => {
    if (event.target.matches('textarea,select,input,audio') || event.ctrlKey || event.metaKey || event.altKey) return;
    if (/^[1-5]$/.test(event.key)) { event.preventDefault(); grade(LEVELS[event.key - 1][0]); }
    else if (event.key === 'ArrowRight') show(at + 1);
    else if (event.key === 'ArrowLeft') show(at - 1);
  };
  // Keys work before anything on the page has been clicked.
  const onKey = event => { if (!root.querySelector('.marking')) { document.removeEventListener('keydown', onKey); return; } if (event.target === document.body) root.onkeydown?.(event); };
  document.addEventListener('keydown', onKey);
  render();
}
