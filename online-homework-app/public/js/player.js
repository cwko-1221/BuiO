// Works through one homework. The pupil page and the teacher's trial run share it.
import { core, t, esc, lines, media, toast } from './common.js';
import { speak, hush, createReader, canRecord, startRecording, clock } from './voice.js';

let writerLibrary;
function loadWriter() {
  if (window.HanziWriter) return Promise.resolve(window.HanziWriter);
  if (!writerLibrary) writerLibrary = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const timer = setTimeout(() => reject(Error('timeout')), 15000);
    script.src = 'https://cdn.jsdelivr.net/npm/hanzi-writer@3.7/dist/hanzi-writer.min.js';
    script.onload = () => { clearTimeout(timer); resolve(window.HanziWriter); };
    script.onerror = () => { clearTimeout(timer); reject(Error('load')); };
    document.head.append(script);
  }).catch(error => { writerLibrary = null; throw error; });
  return writerLibrary;
}
async function strokes(char) {
  const response = await fetch(`https://cdn.jsdelivr.net/npm/hanzi-writer-data@2/${encodeURIComponent(char)}.json`);
  if (!response.ok) throw Error('strokes');
  return response.json();
}

export function createPlayer(root, { content, answers = {}, seed = '', preview = false, clips = {}, recordings = {}, onChange = () => {}, onSubmit, onExit }) {
  const questions = content.questions;
  const isDone = question => core.answered(question, answers[question.id]);
  let at = Math.max(0, questions.findIndex(question => !isDone(question)));
  if (core.unanswered(questions, answers).length === 0) at = questions.length;
  let value, held = null, checked = false, passageOpen = true, writing = null, typed = false, busy = false, note = '';
  // One recording at a time. New ones stay in memory until the answer is saved.
  let taking = null;
  const taken = new Map();
  const reader = createReader({ paint: paintReading });

  const triesOf = question => answers[question.id] || [];
  function blank(question) {
    const size = question.type === 'fill' ? core.blanksOf(question).length : question.type === 'sort' ? core.sortItems(question).length : question.pairs?.length;
    if (question.type === 'fill') return Array(size).fill('');
    if (['sort', 'match'].includes(question.type)) return Array(size).fill(null);
    return question.type === 'order' ? [] : question.type === 'choice' ? null : question.type === 'dictation' ? { text: '' } : question.type === 'short' ? { text: '', audio: '' } : '';
  }
  // After a wrong try the right parts stay, so only the wrong ones are done again.
  function open(question) {
    held = null; writing = null; typed = false;
    const tries = triesOf(question);
    const last = tries[tries.length - 1];
    checked = isDone(question);
    if (checked) { value = question.type === 'short' ? core.shortAnswer(last) : last; return; }
    value = blank(question);
    if (last && ['fill', 'sort', 'match'].includes(question.type)) {
      const right = core.partsRight(question, last);
      value = value.map((empty, i) => right[i] ? last[i] : empty);
    }
  }
  const locked = question => {
    const tries = triesOf(question);
    return tries.length && Array.isArray(value) ? core.partsRight(question, tries[tries.length - 1]) : [];
  };
  const seedOf = question => `${seed}:${question.id}`;

  // ------------------------------------------------------------ one question
  function chip(label, attributes, extra = '') { return `<button type="button" class="chip ${extra}" ${attributes}>${esc(label)}</button>`; }
  const mark = right => checked ? (right ? 'right' : 'wrong') : '';
  function body(question) {
    const lock = locked(question);
    const right = checked ? core.partsRight(question, value) : [];
    const off = checked ? 'disabled' : '';
    switch (question.type) {
      case 'choice': {
        const before = triesOf(question)[0];
        return `<div class="options">${question.options.map((option, i) => {
          const wrongBefore = !checked && before === i;
          const state = checked && i === question.answer ? 'right' : (checked && i === value) || wrongBefore ? 'wrong' : value === i ? 'on' : '';
          return `<button type="button" class="option ${state}" data-option="${i}" aria-pressed="${value === i}" ${off || (wrongBefore ? 'disabled' : '')}><b>${'ABCDEF'[i]}</b><span>${esc(option)}</span></button>`;
        }).join('')}</div>`;
      }
      case 'fill': {
        let i = -1;
        const text = core.parseBlanks(question.text).map(part => {
          if (!part.accept) return lines(part.text);
          i++;
          const size = Math.min(16, Math.max(4, ...part.accept.map(item => [...item].reduce((sum, char) => sum + (char > '\u00ff' ? 2 : 1), 1))));
          const state = checked ? mark(right[i]) : lock[i] ? 'right' : '';
          if (question.bank) return `<button type="button" class="slot inline ${state}" data-blank="${i}" ${off || (lock[i] ? 'disabled' : '')}>${esc(value[i]) || '&nbsp;'.repeat(6)}</button>`;
          return `<input class="blank ${state}" data-input="${i}" style="width:${size + 2}ch" value="${esc(value[i])}" maxlength="60" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="${esc(t('blankN', { n: i + 1 }))}" ${off || (lock[i] ? 'disabled' : '')}>`;
        }).join('');
        if (!question.bank) return `<p class="filltext">${text}</p>`;
        const words = bankOf(question);
        const used = value.slice();
        return `<p class="filltext">${text}</p><div class="tray" aria-label="${esc(t('wordBank'))}">${words.map(word => {
          const index = used.indexOf(word);
          if (index >= 0) used[index] = undefined;
          return chip(word, `data-word="${esc(word)}" ${off || (index >= 0 ? 'disabled' : '')}`, index >= 0 ? 'used' : '');
        }).join('')}</div>`;
      }
      case 'sort': {
        const items = core.sortItems(question);
        const show = i => chip(items[i].text, `data-item="${i}" ${off || (lock[i] ? 'disabled' : '')}`, `${held === i ? 'held' : ''} ${checked ? mark(right[i]) : lock[i] ? 'right' : ''}`);
        const free = core.shuffled(items.length, seedOf(question)).filter(i => value[i] === null);
        return `${checked ? '' : `<p class="how">${t('howSort')}</p><div class="tray" data-drop="tray">${free.map(show).join('') || `<span class="muted">${t('allPlaced')}</span>`}</div>`}
          <div class="bins">${question.groups.map((group, g) => `<div class="bin" data-drop="${g}" ${checked ? '' : 'role="button" tabindex="0"'}><h4>${esc(group.name)}</h4><div>${value.map((chosen, i) => chosen === g ? show(i) : '').join('')}</div></div>`).join('')}</div>`;
      }
      case 'match': {
        const free = core.shuffled(question.pairs.length, seedOf(question)).filter(i => !value.includes(i));
        const show = (i, state = '') => chip(question.pairs[i][1], `data-item="${i}" ${off || (state === 'right' ? 'disabled' : '')}`, `${held === i ? 'held' : ''} ${state}`);
        return `${checked ? '' : `<p class="how">${t('howMatch')}</p>`}<div class="pairs">${question.pairs.map((pair, i) => `<div class="pair"><span class="left">${esc(pair[0])}</span>
            <div class="slot" data-drop="${i}" ${checked ? '' : 'role="button" tabindex="0"'}>${value[i] === null ? '' : show(value[i], checked ? mark(right[i]) : lock[i] ? 'right' : '')}</div></div>`).join('')}</div>
          ${checked ? '' : `<div class="tray" data-drop="tray">${free.map(i => show(i)).join('') || `<span class="muted">${t('allPlaced')}</span>`}</div>`}`;
      }
      case 'order': {
        const free = core.shuffled(question.items.length, seedOf(question)).filter(i => !value.includes(i));
        const steps = question.layout === 'steps';
        return `${checked ? '' : `<p class="how">${t('howOrder')}</p>`}<div class="line ${steps ? 'steps' : ''} ${checked ? mark(right[0]) : ''}">${value.map((i, n) => `${steps ? `<i>${n + 1}</i>` : ''}${chip(question.items[i], `data-back="${i}" ${off}`)}`).join('') || `<span class="muted">${t('tapInOrder')}</span>`}</div>
          ${checked ? '' : `<div class="tray ${steps ? 'steps' : ''}">${free.map(i => chip(question.items[i], `data-next="${i}"`)).join('')}</div>`}`;
      }
      case 'dictation': {
        const write = question.write && !typed;
        return `<div class="listen"><button type="button" class="play" data-icon="sound" data-play>${t('listen')}</button>${question.meaning ? `<p>${t('meaning')}：${esc(question.meaning)}</p>` : ''}</div>
          ${checked ? `<p class="bigword ${mark(right[0])}">${esc(question.word)}</p>` : write ? `<div class="write"><div class="cells">${[...question.word].map((_, i) => `<span data-cell="${i}"></span>`).join('')}</div><div class="pad" id="pad"></div><button type="button" class="link" data-typed>${t('typeInstead')}</button></div>`
            : `<input class="answer" data-text value="${esc(value.text)}" maxlength="60" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="${esc(t('typeWord'))}" aria-label="${esc(t('typeWord'))}">`}`;
      }
      case 'calc': return `<div class="calc"><input class="answer ${mark(right[0])}" data-value inputmode="${/\//.test(question.answer) ? 'text' : 'decimal'}" value="${esc(value)}" maxlength="30" autocomplete="off" aria-label="${esc(t('yourAnswer'))}" placeholder="${esc(t('yourAnswer'))}" ${off}>${question.unit ? `<span>${esc(question.unit)}</span>` : ''}</div>${/\//.test(question.answer) && !checked ? `<p class="how">${t('howFraction')}</p>` : ''}`;
      default: {
        const player = value.audio ? `<audio class="sound" controls data-sound="${esc(value.audio)}" aria-label="${esc(t('spokenAnswer'))}"></audio>` : '';
        const typing = checked && !value.text ? '' : `<textarea class="answer" data-value rows="${value.audio ? 3 : 5}" maxlength="1500" placeholder="${esc(t('ownWords'))}" aria-label="${esc(t('yourAnswer'))}" ${off}>${esc(value.text)}</textarea>`;
        if (checked || question.voice === false || !canRecord()) return typing + player;
        return `${typing}<div class="voice">${taking ? `<button type="button" class="recbtn on" data-recstop><i aria-hidden="true"></i>${t('stopRecord')} <b data-clock>0:00 / ${clock(core.MAX_RECORDING)}</b></button>`
          : value.audio ? `${player}<button type="button" class="ghost" data-icon="mic" data-rec>${t('recordAgain')}</button><button type="button" class="link" data-recdrop>${t('dropAudio')}</button>`
            : `<button type="button" class="recbtn" data-icon="mic" data-rec>${t('answerAloud')}</button><small>${t('answerAloudHow')}</small>`}</div>`;
      }
    }
  }
  const banks = {};
  function bankOf(question) {
    if (!banks[question.id]) {
      const words = [...core.blanksOf(question).map(part => part.accept[0]), ...(question.extras || [])];
      banks[question.id] = core.shuffled(words.length, seedOf(question)).map(i => words[i]);
    }
    return banks[question.id];
  }
  function ready(question) {
    if (question.type === 'choice') return value !== null && value !== triesOf(question)[0];
    if (['fill', 'sort', 'match'].includes(question.type)) return value.every(item => item !== null && String(item).trim() !== '');
    if (question.type === 'order') return value.length === question.items.length;
    if (question.type === 'dictation') return Boolean(value.strokes || value.text.trim());
    if (question.type === 'calc') return core.parseNumber(value) !== null;
    return Boolean(value.text.trim() || value.audio) && !taking;
  }
  function feedback(question) {
    const tries = triesOf(question);
    if (!tries.length) return '';
    if (question.type === 'short') return checked ? `<div class="feedback wait">${t('teacherWillMark')}</div>` : '';
    const right = core.partsRight(question, tries[tries.length - 1]).every(Boolean);
    if (right) return `<div class="feedback good" role="status"><b>${t(tries.length === 1 ? 'rightFirst' : 'rightSecond')}</b>${question.explain ? `<p>${lines(question.explain)}</p>` : ''}</div>`;
    if (!checked) return `<div class="feedback try" role="status"><b>${t('tryAgain')}</b>${question.hint ? `<p data-icon="bulb">${lines(question.hint)}</p>` : ''}</div>`;
    return `<div class="feedback bad" role="status"><b>${t('answerIs')}</b><p>${lines(core.correctText(question))}</p>${question.explain ? `<p>${lines(question.explain)}</p>` : ''}${question.evidence ? `<p class="evidence">${t('fromText')}：「${lines(question.evidence)}」</p>` : ''}</div>`;
  }

  // ------------------------------------------------------------ reading aloud
  // Each piece of the homework that can be heard, with its recording if there is one.
  const paragraphs = core.passageLines(content.passage?.text);
  const tracks = core.readingGroups(content).map(({ key, parts }) => ({ key, parts, ...(clips[key]?.marks.length === parts.length ? { src: media(clips[key].clip), marks: clips[key].marks } : {}) }));
  const tracksOf = key => tracks.filter(track => key === 'passage' ? /^p\d+$/.test(track.key) : track.key === `q:${questions[at]?.id}`);
  const readable = key => tracksOf(key).length && (window.speechSynthesis || tracksOf(key).every(track => track.src));
  const readButton = key => readable(key) ? `<button type="button" class="read" data-read="${key}"></button>` : '';
  function paintReading() {
    const { key, at: place, stopped } = reader.state;
    root.querySelectorAll('.saying').forEach(node => node.classList.remove('saying'));
    root.querySelectorAll('[data-read]').forEach(node => {
      const mine = node.dataset.read, on = mine === key;
      node.classList.toggle('on', on);
      const onward = !on && mine === 'passage' && stopped.passage;
      node.dataset.icon = on ? 'stop' : onward ? 'play' : 'sound';
      node.textContent = t(on ? 'stopReading' : onward ? 'carryOnReading' : mine === 'passage' ? 'readPassage' : 'readQuestion');
    });
    if (!place) return;
    root.querySelectorAll(place).forEach(node => node.classList.add('saying'));
    // Follow along only where the passage scrolls by itself, never the whole page.
    const spoken = key === 'passage' && root.querySelector('.saying'), panel = root.querySelector('.passage');
    if (spoken && panel.scrollHeight > panel.clientHeight + 4) {
      const line = spoken.getBoundingClientRect(), box = panel.getBoundingClientRect();
      if (line.bottom > box.bottom - 20 || line.top < box.top) panel.scrollTop += line.top - box.top - 60;
    }
  }

  // ------------------------------------------------------------ spoken answers
  function newId() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = bytes[6] & 15 | 64; bytes[8] = bytes[8] & 63 | 128;
    return [...bytes].map((byte, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + byte.toString(16).padStart(2, '0')).join('');
  }
  async function takeRecording() {
    if (taking) return;
    const answer = value;
    const session = taking = { stop() { session.early = true; } };
    render('[data-recstop]');
    const recorder = await startRecording({
      tick: seconds => { const node = root.querySelector('[data-clock]'); if (node) node.textContent = `${clock(seconds)} / ${clock(core.MAX_RECORDING)}`; },
      done: blob => {
        taking = null;
        if (blob) { answer.audio = newId(); taken.set(answer.audio, { blob, url: URL.createObjectURL(blob) }); }
        if (root.querySelector('.player')) render(blob ? '[data-check]' : '[data-rec]');
      },
    });
    if (!recorder) { taking = null; if (root.querySelector('.player')) render('[data-rec]'); return; }
    Object.assign(session, recorder);
    if (session.early) recorder.stop();
    else if (!root.querySelector('.player')) recorder.cancel();
  }
  async function fillSounds() {
    for (const node of root.querySelectorAll('[data-sound]')) node.src = taken.get(node.dataset.sound)?.url || await (recordings.url || media)(node.dataset.sound);
  }

  // ------------------------------------------------------------ screen
  function render(focus) {
    const question = questions[at];
    const { passage } = content;
    // The word to be written may well be in the passage.
    const hasPassage = passage && (passage.text || passage.images?.length) && question?.type !== 'dictation';
    const done = questions.filter(isDone).length;
    let s = 0;
    const passageHtml = paragraphs.map(line => `<p>${line.map(text => `<span data-s="${s++}">${esc(text)}</span>`).join('')}</p>`).join('');
    root.innerHTML = `<div class="player ${hasPassage && question ? 'withpassage' : ''}">
      <header class="playbar"><button type="button" class="ghost" data-exit>← ${t(preview ? 'endTrial' : 'saveExit')}</button><strong>${esc(content.title)}</strong><span class="count">${done} / ${questions.length}</span></header>
      <div class="dots">${questions.map((item, i) => { const m = isDone(item) ? core.markOf(item, answers[item.id]) : undefined;
        return `<button type="button" data-go="${i}" class="${i === at ? 'now' : ''} ${m === undefined ? '' : m === null ? 'wait' : m === 1 ? 'right' : m > 0 ? 'part' : 'wrong'}" aria-label="${esc(t('questionN', { n: i + 1 }))}">${i + 1}</button>`; }).join('')}</div>
      ${preview ? `<p class="trial">${t('trialNote')}</p>` : ''}
      ${question ? `<main>${hasPassage ? `<section class="passage"><button type="button" class="passagehead" data-passage aria-expanded="${passageOpen}"><b>${esc(passage.title || t('passage'))}</b><span>${passageOpen ? '▲' : '▼'}</span></button>${passageOpen ? `<div class="passagetext">${(passage.images || []).map(id => `<img src="${media(id)}" alt="">`).join('')}${passage.text ? readButton('passage') : ''}${passageHtml}</div>` : ''}</section>` : ''}
        <section class="question"><div class="qhead"><span class="qno">${at + 1}</span><span class="tag ${question.type}">${t(`type.${question.type}`)}</span>${question.byAi ? `<span class="aimark">${t('byAi')}</span>` : ''}${question.type === 'dictation' ? '' : readButton('question')}</div>
          ${question.prompt || question.type === 'dictation' ? `<h2>${lines(question.prompt || t('dictationPrompt'))}</h2>` : ''}${question.image ? `<img class="qimage" src="${media(question.image)}" alt="">` : ''}
          <div class="qbody">${body(question)}</div>${feedback(question)}
          <div class="actions">${checked ? `<button type="button" class="primary" data-forward>${t(at === questions.length - 1 ? 'toEnd' : 'next')} →</button>` : `<button type="button" class="primary" data-check ${ready(question) ? '' : 'disabled'}>${t(question.type === 'short' ? 'saveAnswer' : 'check')}</button>`}</div></section></main>` : finish()}
    </div>`;
    if (question?.type === 'dictation' && question.write && !typed && !checked) startWriting(question);
    paintReading();
    fillSounds();
    if (focus) root.querySelector(focus)?.focus();
  }
  function finish() {
    const left = core.unanswered(questions, answers);
    return `<main><section class="question end">${left.length ? `<h2>${t('leftN', { n: left.length })}</h2>${note ? `<p class="notice" role="alert">${esc(note)}</p>` : ''}<p>${t('leftNote')}</p><div class="actions"><button type="button" class="primary" data-go="${questions.indexOf(left[0])}">${t('goLeft')}</button></div>`
      : `<div class="bigicon" data-icon="letter" aria-hidden="true"></div><h2>${t('allDone')}</h2><p>${t(preview ? 'trialDone' : 'readyToSend')}</p>${note ? `<p class="notice" role="alert">${esc(note)}</p>` : ''}<div class="actions"><button type="button" class="primary big" data-send ${busy ? 'disabled' : ''}>${t(preview ? 'endTrial' : busy ? 'sending' : 'send')}</button></div>`}</section></main>`;
  }

  // ------------------------------------------------------------ stroke writing
  async function startWriting(question) {
    const session = writing = {};
    const letters = [...question.word];
    const results = [];
    const second = triesOf(question).length > 0;
    const alive = () => writing === session && root.contains(document.getElementById('pad'));
    try {
      const HanziWriter = await loadWriter();
      // Fetch every character first, so writing never stops half way for a download.
      const data = await Promise.all(letters.map(strokes));
      for (let i = 0; i < letters.length; i++) {
        if (!alive()) return;
        const pad = document.getElementById('pad');
        pad.innerHTML = '';
        root.querySelectorAll('[data-cell]').forEach((cell, n) => cell.classList.toggle('now', n === i));
        const writer = HanziWriter.create(pad, letters[i], { width: 260, height: 260, padding: 16, showCharacter: false, showOutline: second, outlineColor: '#e3e9f1', strokeColor: '#1b7f79', drawingColor: '#162033', drawingWidth: 14, highlightColor: '#f4b942', charDataLoader: (_char, done) => done(data[i]) });
        const mistakes = await new Promise(resolve => writer.quiz({ showHintAfterMisses: 3, onComplete: summary => resolve(summary.totalMistakes) }));
        if (!alive()) return;
        results.push(mistakes);
        root.querySelectorAll('[data-cell]')[i].textContent = letters[i];
        await new Promise(resolve => setTimeout(resolve, 450));
      }
      if (!alive()) return;
      value = { strokes: results };
      check(question);
    } catch {
      if (!alive()) return;
      typed = true;
      render();
    }
  }

  // ------------------------------------------------------------ actions
  function check(question) {
    if (checked || !ready(question)) return;
    hush();
    let given = Array.isArray(value) ? value.slice() : value;
    if (question.type === 'short') {
      given = value.audio ? { ...value } : value.text;
      if (value.audio) recordings.keep?.(value.audio, question.id, taken.get(value.audio).blob);
    }
    answers[question.id] = [...triesOf(question), given];
    onChange(answers);
    open(question);
    render('.actions button');
    root.querySelector('.feedback')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function go(index) {
    hush();
    at = Math.min(questions.length, Math.max(0, index));
    if (questions[at]) open(questions[at]);
    render();
    if (content.passage?.text) root.querySelector('.question')?.scrollIntoView({ block: 'nearest' });
    else window.scrollTo(0, 0);
  }
  function place(drop) {
    const question = questions[at];
    if (held === null || checked) return;
    const lock = locked(question);
    if (question.type === 'sort') value[held] = drop === 'tray' ? null : Number(drop);
    else {
      const from = value.indexOf(held);
      if (drop !== 'tray' && lock[drop]) return;
      const previous = drop === 'tray' ? null : value[drop];
      if (from >= 0) value[from] = drop === 'tray' ? null : previous;
      if (drop !== 'tray') value[drop] = held;
    }
    held = null;
    render();
  }
  const syncCheck = () => { const button = root.querySelector('[data-check]'); if (button) button.disabled = !ready(questions[at]); };
  let dragged = false;
  async function click(event) {
    if (dragged) { dragged = false; return; }
    const target = event.target.closest('button,[data-drop]');
    if (!target || target.disabled) return;
    const question = questions[at], data = target.dataset;
    if ('recstop' in data) return taking?.stop();
    if (taking) return toast(t('stopFirst'), true);
    if ('exit' in data) { hush(); return onExit(answers); }
    if ('send' in data) return send();
    if (data.go) return go(Number(data.go));
    if ('forward' in data) {
      const next = questions.findIndex((item, i) => i > at && !isDone(item));
      return go(at === questions.length - 1 ? questions.length : next > 0 && isDone(questions[at + 1]) ? next : at + 1);
    }
    if (data.read) return reader.toggle(data.read, tracksOf(data.read), data.read === 'passage');
    if ('passage' in data) { if (reader.state.key === 'passage') hush(); passageOpen = !passageOpen; return render(); }
    if ('play' in data) return speak(question, clips[`w:${question.id}`]);
    if (checked) return undefined;
    if ('check' in data) return check(question);
    if ('rec' in data) return takeRecording();
    if ('recdrop' in data) { value.audio = ''; return render('[data-rec]'); }
    if ('typed' in data) { typed = true; writing = null; return render('[data-text]'); }
    if (data.option) { value = Number(data.option); return render(`[data-option="${data.option}"]`); }
    if (data.word) { const i = value.indexOf(''); if (i >= 0) value[i] = data.word; return render(); }
    if (data.blank) { value[Number(data.blank)] = ''; return render(); }
    if (data.next) { value.push(Number(data.next)); return render(); }
    if (data.back) { value = value.filter(i => i !== Number(data.back)); return render(); }
    if (data.item) {
      const item = Number(data.item);
      // Tapping a second answer over an occupied place swaps them.
      const drop = target.closest('[data-drop]').dataset.drop;
      if (held !== null && held !== item && drop !== 'tray') return place(drop);
      held = held === item ? null : item;
      return render(`[data-item="${item}"]`);
    }
    if (data.drop) return place(data.drop);
    return undefined;
  }
  function input(event) {
    const { dataset } = event.target;
    if (dataset.input) value[Number(dataset.input)] = event.target.value;
    else if ('text' in dataset) value = { text: event.target.value };
    else if ('value' in dataset && questions[at].type === 'short') value.text = event.target.value;
    else if ('value' in dataset) value = event.target.value;
    syncCheck();
  }
  function key(event) {
    if (event.key === 'Enter' && !event.isComposing && event.target.matches('input')) { event.preventDefault(); check(questions[at]); }
    else if (['Enter', ' '].includes(event.key) && event.target.matches('[data-drop]')) { event.preventDefault(); place(event.target.dataset.drop); }
  }
  // Dragging works with a finger, a pencil or a mouse; tapping does the same job.
  function down(event) {
    const item = event.target.closest('[data-item]');
    if (!item || item.disabled || checked || event.button > 0) return;
    const startX = event.clientX, startY = event.clientY;
    let ghost, over;
    const move = moving => {
      if (!ghost) {
        if (Math.hypot(moving.clientX - startX, moving.clientY - startY) < 9) return;
        ghost = item.cloneNode(true);
        ghost.classList.add('ghostchip');
        document.body.append(ghost);
        item.classList.add('lifting');
      }
      ghost.style.transform = `translate(${moving.clientX}px, ${moving.clientY}px) translate(-50%, -60%)`;
      const next = document.elementFromPoint(moving.clientX, moving.clientY)?.closest('[data-drop]');
      if (next !== over) { over?.classList.remove('over'); next?.classList.add('over'); over = next; }
    };
    const end = ending => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
      if (!ghost) return;
      ghost.remove();
      item.classList.remove('lifting');
      over?.classList.remove('over');
      // Only a mouse sends a click after a drag; a quick next tap must count.
      if (ending.pointerType === 'mouse') { dragged = true; setTimeout(() => { dragged = false; }, 0); }
      if (ending.type === 'pointerup' && over && root.contains(over)) { held = Number(item.dataset.item); place(over.dataset.drop); }
    };
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }
  async function send() {
    if (busy) return;
    hush();
    busy = true; note = '';
    render();
    try { await onSubmit(answers); } catch (error) { note = error.message; }
    busy = false;
    if (root.querySelector('.player')) render();
  }
  root.onclick = click; root.oninput = input; root.onkeydown = key; root.onpointerdown = down;
  if (questions[at]) open(questions[at]);
  render();
  return { answers };
}
