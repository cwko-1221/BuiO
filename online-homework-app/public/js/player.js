import { paperMarkup, mountPaper } from './working-paper.js?v=ink1';
// Works through one homework. The pupil page and the teacher's trial run share it.
import { core, t, esc, lines, media, toast, promptOf } from './common.js';
import { boardHtml, areasHtml, pinHtml, namesHtml } from './board.js';
import { toolSvg, toolData, toolButtons, startTool, typed as typedTool, adjusted, dragTool } from './tools.js';
import { markedText, fixBox, punctuated } from './text.js';
import { shrink } from './photos.js';
import { wordHead, soundsHtml } from './word.js';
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

export function createPlayer(root, { content, answers = {}, seed = '', preview = false, clips = {}, recordings = {}, heard = {}, onHeard = () => {}, drafts = {}, onDraft = () => {}, onChange = () => {}, onSubmit, onExit }) {
  const questions = content.questions;
  const isDone = question => core.answered(question, answers[question.id]);
  let at = Math.max(0, questions.findIndex(question => !isDone(question)));
  if (core.unanswered(questions, answers).length === 0) at = questions.length;
  let value, held = null, checked = false, passageOpen = true, writing = null, typed = false, busy = false, note = '';
  // One recording at a time. New ones stay in memory until the answer is saved.
  let taking = null;
  const taken = new Map();
  const reader = createReader({ paint: paintReading, finished: key => { if (!isHearing(key)) return; heard[key] = (heard[key] || 0) + 1; onHeard(heard); paintReading(); } });
  let cursor = null; // Where the keyboard points in a picture.

  let noMic = false, writeFailed = false, reading = 0; // Photos still being made smaller.
  const manual = question => core.MANUAL.includes(question.type);
  let scoring = null; // The recording of a word being scored now.
  // Unfinished writing, recordings and photos stay when a pupil leaves the question.
  function draft(question) { drafts[question.id] = { ...value }; onDraft(drafts); }

  const triesOf = question => answers[question.id] || [];
  function blank(question) {
    const size = question.type === 'fill' ? core.blanksOf(question).length : question.type === 'sort' ? core.sortItems(question).length : question.type === 'spot' ? core.pickCount(question) : (question.pairs || question.labels)?.length;
    if (question.type === 'fill') return Array(size).fill('');
    if (question.type === 'punct') return core.punctMarks(question).map(() => '');
    if (question.type === 'tool') return startTool(question);
    if (question.type === 'word') return { strokes: null, audio: '', goes: 0, ...drafts[question.id] };
    if (manual(question)) return core.shortAnswer(drafts[question.id]);
    if (['sort', 'match', 'spot', 'label'].includes(question.type)) return Array(size).fill(null);
    return ['order', 'multi', 'mark', 'fix'].includes(question.type) ? [] : ['choice', 'listen'].includes(question.type) ? null : question.type === 'dictation' ? { text: '' } : '';
  }
  // After a wrong try the right parts stay, so only the wrong ones are done again.
  function open(question) {
    held = null; writing = null; typed = false; cursor = null; writeFailed = false;
    const tries = triesOf(question);
    const last = tries[tries.length - 1];
    checked = isDone(question);
    if (checked) { value = manual(question) ? core.shortAnswer(last) : last; return; }
    value = blank(question);
    if (last && ['multi', 'tool'].includes(question.type)) value = Array.isArray(last) ? last.slice() : last;
    if (last && question.type === 'mark') { const pieces = core.textPieces(question); value = last.filter(i => pieces[i].target !== undefined); }
    if (last && question.type === 'fix') value = last.filter(([i, text]) => fixedRight(question, i, text));
    if (last && ['fill', 'sort', 'match', 'spot', 'label', 'punct'].includes(question.type)) {
      const right = core.partsRight(question, last);
      value = value.map((empty, i) => right[i] ? last[i] : empty);
    }
  }
  const locked = question => {
    const tries = triesOf(question);
    return tries.length && Array.isArray(value) ? core.partsRight(question, tries[tries.length - 1]) : [];
  };
  const fixedRight = (question, i, text) => { const piece = core.textPieces(question)[i]; return Boolean(piece?.accept) && core.corrects(piece, text); };
  // The pieces of a text found on the first try.
  function found(question) {
    const last = triesOf(question)[0] || [];
    if (question.type === 'fix') return new Set(last.filter(([i, text]) => fixedRight(question, i, text)).map(([i]) => i));
    const pieces = core.textPieces(question);
    return new Set(last.filter(i => pieces[i].target !== undefined));
  }
  const seedOf = question => `${seed}:${question.id}`;

  // ------------------------------------------------------------ one question
  const isMath = content.subject === 'math';
  const showFrac = html => isMath ? html.replace(/(?:(\d+)\s+)?(\d+|？|\?)\s*\/\s*(\d+|？|\?)/g, (_, w, n, d) => {
    const f = `<span class="rg-frac"><span class="rg-fn">${n}</span><span class="rg-fd">${d}</span></span>`;
    return w ? `<span class="rg-mixed"><span>${w}</span>${f}</span>` : f;
  }) : html;
  const showText = value => showFrac(esc(value));
  const showLines = value => showFrac(lines(value));
  function chip(label, attributes, extra = '') { return `<button type="button" class="chip ${extra}" ${attributes}>${showText(label)}</button>`; }
  const mark = right => checked ? (right ? 'right' : 'wrong') : '';
  function body(question) {
    const lock = locked(question);
    const right = checked ? core.partsRight(question, value) : [];
    const off = checked ? 'disabled' : '';
    switch (question.type) {
      case 'choice': case 'multi': case 'listen': {
        const many = question.type === 'multi', before = many ? undefined : triesOf(question)[0];
        const chosen = i => many ? value.includes(i) : value === i;
        const correct = i => many ? question.answers.includes(i) : question.answer === i;
        const pictures = question.images?.some(Boolean);
        return `${question.type === 'listen' ? `${hearHtml(`l:${question.id}`)}${checked && question.script ? `<p class="script">${lines(question.script)}</p>` : ''}` : many && !checked ? `<p class="how">${t('howMulti')}</p>` : ''}
          <div class="options ${pictures ? 'pictures' : ''} ${many ? 'many' : ''}">${question.options.map((option, i) => {
            const wrongBefore = !checked && before === i;
            const state = checked ? correct(i) ? many && !chosen(i) ? 'missed' : 'right' : chosen(i) ? 'wrong' : '' : wrongBefore ? 'wrong' : chosen(i) ? 'on' : '';
            const image = question.images?.[i], letter = 'ABCDEF'[i];
            return `<button type="button" class="option ${state}" data-option="${i}" aria-pressed="${chosen(i)}" ${off || (wrongBefore ? 'disabled' : '')}><b>${letter}</b>${image ? `<img src="${media(image)}" alt="${option ? '' : esc(t('optionN', { n: letter }))}">` : ''}${option ? `<span>${showText(option)}</span>` : ''}</button>`;
          }).join('')}</div>`;
      }
      case 'spot': {
        const pins = value.map((point, i) => point ? pinHtml(point, checked ? mark(right[i]) : lock[i] ? 'right' : '', `data-pin="${i}" aria-label="${esc(t('takeAway'))}" ${off || (lock[i] ? 'disabled' : '')}`) : '').join('');
        return `${checked ? '' : `<p class="how">${t(value.length > 1 ? 'howSpots' : 'howSpot', { n: value.length, done: value.filter(Boolean).length })}</p>`}
          ${boardHtml(question, `${checked ? areasHtml(question) : ''}${pins}${cursor && !checked ? `<i class="cross" style="left:${cursor[0]}%;top:${cursor[1]}%"></i>` : ''}`, checked ? '' : `data-board tabindex="0" role="application" aria-label="${esc(t('spotKeys'))}"`)}`;
      }
      case 'label': {
        const words = core.labelWords(question), free = core.shuffled(words.length, seedOf(question)).filter(i => !value.includes(i));
        const show = (i, state = '') => chip(words[i], `data-item="${i}" ${off || (state === 'right' ? 'disabled' : '')}`, `${held === i ? 'held' : ''} ${state}`);
        return `${checked ? '' : `<p class="how">${t('howLabel')}</p>`}
          ${namesHtml(question, i => ({ inside: value[i] === null ? '' : show(value[i], checked ? mark(right[i]) : lock[i] ? 'right' : ''), state: value[i] === null ? 'empty' : '', attributes: checked ? '' : `data-drop="${i}" role="button" tabindex="0" aria-label="${i + 1}"` }))}
          ${checked ? '' : `<div class="tray" data-drop="tray">${free.map(i => show(i)).join('') || `<span class="muted">${t('allPlaced')}</span>`}</div>`}`;
      }
      case 'fill': {
        let i = -1;
        const text = core.parseBlanks(question.text).map(part => {
          if (!part.accept) return showLines(part.text);
          i++;
          const size = Math.min(16, Math.max(4, ...part.accept.map(item => [...item].reduce((sum, char) => sum + (char > '\u00ff' ? 2 : 1), 1))));
          const state = checked ? mark(right[i]) : lock[i] ? 'right' : '';
          if (question.bank) return `<button type="button" class="slot inline ${state}" data-blank="${i}" ${off || (lock[i] ? 'disabled' : '')}>${value[i] ? showText(value[i]) : '&nbsp;'.repeat(6)}</button>`;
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
          <div class="bins">${question.groups.map((group, g) => `<div class="bin" data-drop="${g}" ${checked ? '' : 'role="button" tabindex="0"'}><h4>${showText(group.name)}</h4><div>${value.map((chosen, i) => chosen === g ? show(i) : '').join('')}</div></div>`).join('')}</div>`;
      }
      case 'match': {
        const free = core.shuffled(question.pairs.length, seedOf(question)).filter(i => !value.includes(i));
        const show = (i, state = '') => chip(question.pairs[i][1], `data-item="${i}" ${off || (state === 'right' ? 'disabled' : '')}`, `${held === i ? 'held' : ''} ${state}`);
        return `${checked ? '' : `<p class="how">${t('howMatch')}</p>`}<div class="pairs">${question.pairs.map((pair, i) => `<div class="pair"><span class="left">${showText(pair[0])}</span>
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
      case 'word': {
        const head = wordHead(question, `<button type="button" class="play" data-icon="sound" data-play>${t('listen')}</button>`);
        const wrote = !question.write || core.wroteWord(question, value) || value.skipped;
        const writing = !question.write ? '' : `<section class="wordstep ${wrote ? 'done' : ''}"><h3>${t('stepWrite')}</h3>${wrote ? `<p class="stepdone" ${value.skipped ? '' : 'data-icon="check"'}>${t(value.skipped ? 'wroteSkipped' : 'wroteIt')}</p>`
          : writeFailed ? `<p class="notice" role="alert">${t('strokesFailed')}</p><div class="row"><button type="button" class="primary" data-strokes>${t('retry')}</button><button type="button" class="ghost" data-skipwrite>${t('skipWriting')}</button></div>`
          : `<p class="how">${t('howTrace')}</p><div class="write"><div class="cells">${[...question.word].map((_, i) => `<span data-cell="${i}"></span>`).join('')}</div><div class="pad" id="pad"></div><button type="button" class="ghost" data-icon="play" data-demo>${t('showStrokes')}</button></div>`}</section>`;
        return `${head}${writing}${question.say && (wrote || checked) ? `<section class="wordstep ${checked ? 'done' : ''}"><h3>${t('stepSay')}</h3>${sayingHtml(question)}</section>` : ''}`;
      }
      case 'calc': {
        const coins=[...question.prompt.matchAll(/(\d+)\s*個一元硬幣/g)].map(m=>Number(m[1]));
        const picture=coins.length&&coins.every(n=>n>0)&&coins.reduce((a,b)=>a+b,0)<=10?
          '<div aria-hidden="true" style="display:flex;flex-wrap:wrap;gap:10px;margin:8px 0">'+coins.map(n=>'<span style="display:flex;flex-wrap:wrap;gap:3px">'+
          '<span style="display:inline-grid;place-items:center;width:28px;height:28px;border-radius:50%;border:3px double #718084;background:#e5ecee;color:#31484c;font-weight:bold">$1</span>'.repeat(n)+'</span>').join('')+'</div>':'';
        return `${picture}${Object.hasOwn(core.UNIT_TASKS,question.tool)?toolSvg(question):''}<div class="calc"><input class="answer ${mark(right[0])}" data-value inputmode="${/\//.test(question.answer) ? 'text' : 'decimal'}" value="${esc(value)}" maxlength="30" autocomplete="off" aria-label="${esc(t('yourAnswer'))}" placeholder="${esc(t('yourAnswer'))}" ${off}>${question.unit ? `<span>${esc(question.unit)}</span>` : ''}</div>${/\//.test(question.answer) && !checked ? `<p class="how">${t('howFraction')}</p>` : ''}`;
      }
      case 'mark': case 'fix': {
        const all = core.targetCount(question), done = question.type === 'fix' ? value.length : new Set(value.map(i => core.textPieces(question)[i].target ?? `x${i}`)).size;
        return `${checked ? '' : `<p class="how">${t(question.type === 'fix' ? 'howFix' : 'howMark', { n: all, done })}</p>`}${markedText(question, value, checked ? { right: true } : { live: true, lock: found(question), now: held })}
          ${!checked && question.type === 'fix' && held !== null ? fixBox(question, held, core.fixesOf(value).get(held)) : ''}`;
      }
      case 'punct': return `${checked ? '' : `<p class="how">${t('howPunct')}</p>`}${punctuated(question, value, checked ? { right: true } : { live: true, lock, now: held ?? value.indexOf('') })}
        ${checked ? '' : `<div class="tray marks">${core.punctChoices(question).map(sign => chip(sign, `data-sign="${esc(sign)}"`)).join('')}</div>`}`;
      case 'tool': {
        const reads = typedTool(question);
        return `${checked || reads ? '' : `<p class="how">${t(`how.${question.tool}`)}</p>`}${toolData(question)}<div class="toolbox">${toolSvg(question, value, { live: !checked, right: checked })}</div>${checked || reads ? '' : toolButtons(question)}
          ${reads ? `<div class="calc"><input class="answer ${mark(right[0])}" data-value value="${esc(value)}" maxlength="30" autocomplete="off" ${question.tool !== 'clock' ? 'inputmode="decimal"' : ''} aria-label="${esc(t('yourAnswer'))}" placeholder="${esc(t(question.tool === 'clock' ? 'timeExample' : 'yourAnswer'))}" ${off}>${question.unit ? `<span>${esc(question.unit)}</span>` : ''}</div>` : ''}`;
      }
      case 'speak': {
        let line = 0;
        const player = value.audio ? `<audio class="sound" controls data-sound="${esc(value.audio)}" aria-label="${esc(t('spokenAnswer'))}"></audio>` : '';
        return `${question.text ? `<div class="readout">${readButton(`s:${question.id}`)}${core.passageLines(question.text).map(row => `<p>${row.map(text => `<span data-line="${line++}">${esc(text)}</span>`).join('')}</p>`).join('')}</div>` : ''}
          ${checked ? player || `<p>${esc(value.text)}</p>` : `<div class="voice">${canRecord() ? voiceHtml(player, t('startSpeaking'), t('speakHow')) : `<small>${t('noRecorder')}</small>`}${!canRecord() || noMic ? `<button type="button" class="ghost" data-cannot>${t('cannotRecord')}</button>` : ''}</div>`}`;
      }
      case 'write': {
        const hand = core.handOf(question);
        return `${question.words.length ? `<div class="usewords"><small>${t('useWords')}</small>${question.words.map(word => `<span data-use="${esc(word)}">${esc(word)}</span>`).join('')}</div>` : ''}
        ${hand === 'type' ? '' : `${checked || hand === 'both' ? '' : `<p class="how">${t(question.min ? 'onPaperOf' : 'onPaper', { min: question.min })}</p>`}${photoHtml(question)}`}
        ${hand === 'photo' && !value.text ? '' : checked && !value.text ? '' : `<textarea class="answer writing" data-value rows="${hand === 'type' ? 10 : 6}" maxlength="6000" placeholder="${esc(t(hand === 'type' ? 'writeHere' : 'orWriteHere'))}" aria-label="${esc(t('yourAnswer'))}" ${off}>${esc(value.text)}</textarea><p class="wordcount" data-count></p>`}`;
      }
      case 'photo': return `${photoHtml(question)}
        ${checked && !value.text ? '' : `<textarea class="answer" data-value rows="2" maxlength="1000" placeholder="${esc(t('photoWords'))}" aria-label="${esc(t('photoWords'))}" ${off}>${esc(value.text)}</textarea>`}`;
      default: {
        const player = value.audio ? `<audio class="sound" controls data-sound="${esc(value.audio)}" aria-label="${esc(t('spokenAnswer'))}"></audio>` : '';
        const typing = checked && !value.text ? '' : `<textarea class="answer" data-value rows="${value.audio ? 3 : 5}" maxlength="1500" placeholder="${esc(t('ownWords'))}" aria-label="${esc(t('yourAnswer'))}" ${off}>${esc(value.text)}</textarea>`;
        if (checked || question.voice === false || !canRecord()) return typing + player;
        return `${typing}<div class="voice">${voiceHtml(player, t('answerAloud'), t('answerAloudHow'))}</div>`;
      }
    }
  }
  const photoHtml = question => {
    const most = core.photosMost(question);
    return `<div class="photos">${value.photos.map((id, i) => `<figure><img data-photo="${esc(id)}" alt="${esc(t('photoN', { n: i + 1 }))}">${checked ? '' : `<button type="button" class="icon" data-dropphoto="${i}" aria-label="${esc(t('takeAway'))}">✕</button>`}</figure>`).join('')}</div>
      ${checked || value.photos.length >= most ? '' : `<label class="recbtn camera" data-icon="camera"><input type="file" accept="image/*" ${most - value.photos.length > 1 ? 'multiple' : ''} data-photos ${reading ? 'disabled' : ''}>${t(reading ? 'photoReading' : value.photos.length ? 'photoMore' : 'photoTake')}</label> <small class="muted">${t('photoHow', { n: most })}<span class="canpaste"> ${t('photoPaste')}</span></small>`}`;
  };
  // Saying a word: the best go counts, and the last one is shown with what was heard.
  function sayingHtml(question) {
    const shown = checked ? value : value.last, left = core.MAX_SAYINGS - value.goes;
    const why = shown?.why && t(`said.${shown.why}`);
    const result = scoring ? `<p class="scoring" role="status"><span class="spin"></span>${t('scoringNow')}</p>`
      : Number.isFinite(shown?.score) ? `<div class="saidit" role="status"><p class="sayscore ${shown.score >= core.PASS_SAYING ? 'good' : shown.score >= core.HALF_SAYING ? 'near' : 'low'}"><b>${shown.score}</b><span>${t(shown.score >= core.PASS_SAYING ? 'saidWell' : shown.score >= core.HALF_SAYING ? 'saidNear' : 'saidLow')}</span></p>${soundsHtml(question, shown)}</div>`
        : why ? `<p class="notice" role="status">${why}</p>` : '';
    const sound = value.audio ? `<audio class="sound" controls data-sound="${esc(value.audio)}" aria-label="${esc(t('spokenAnswer'))}"></audio>` : '';
    if (checked) return result + sound;
    const best = Number.isFinite(value.score) && value.goes > 1 ? `<small>${t('bestSaying', { n: value.score })}</small>` : '';
    const record = taking ? `<button type="button" class="recbtn on" data-recstop><i aria-hidden="true"></i>${t('stopRecord')} <b data-clock>0:00 / ${clock(core.SAYING_SECONDS)}</b></button>`
      : scoring || left < 1 ? '' : canRecord() ? `<button type="button" class="recbtn" data-icon="mic" data-rec>${t(value.audio ? 'sayAgain' : 'sayNow')}</button><small>${value.goes ? t('goesLeft', { n: left }) : t('sayHow')}</small>` : `<small>${t('noRecorder')}</small>`;
    return `${result}${sound}<div class="voice">${record}${best}${(!canRecord() || noMic) && !value.audio ? `<button type="button" class="ghost" data-cannot>${t('cannotRecord')}</button>` : ''}</div>`;
  }
  const voiceHtml = (player, start, how) => taking ? `<button type="button" class="recbtn on" data-recstop><i aria-hidden="true"></i>${t('stopRecord')} <b data-clock>0:00 / ${clock(core.MAX_RECORDING)}</b></button>`
    : value.audio ? `${player}<button type="button" class="ghost" data-icon="mic" data-rec>${t('recordAgain')}</button><button type="button" class="link" data-recdrop>${t('dropAudio')}</button>`
      : `<button type="button" class="recbtn" data-icon="mic" data-rec>${start}</button><small>${how}</small>`;
  // Length and the words used so far, while a pupil writes.
  function countWords() {
    const question = questions[at], node = root.querySelector('[data-count]');
    if (!node) return;
    const n = core.lengthOf(value.text), text = value.text.toLowerCase();
    node.textContent = t(question.min ? 'writtenOf' : 'written', { n, min: question.min });
    node.classList.toggle('enough', Boolean(question.min) && n >= question.min);
    root.querySelectorAll('[data-use]').forEach(word => word.classList.toggle('used', text.includes(word.dataset.use.toLowerCase())));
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
    if (['choice', 'listen'].includes(question.type)) return value !== null && value !== triesOf(question)[0];
    if (question.type === 'multi') return value.length > 0 && String(value) !== String(triesOf(question)[0]);
    if (['mark', 'fix'].includes(question.type)) return value.length > 0 && JSON.stringify(value) !== JSON.stringify(triesOf(question)[0]);
    if (question.type === 'tool') {
      if (typedTool(question)) return question.tool === 'clock' ? core.parseTime(value) !== null : core.parseNumber(value) !== null;
      return JSON.stringify(value) !== JSON.stringify(startTool(question)) && JSON.stringify(value) !== JSON.stringify(triesOf(question)[0]);
    }
    if (['fill', 'sort', 'match', 'spot', 'label', 'punct'].includes(question.type)) return value.every(item => item !== null && String(item).trim() !== '');
    if (question.type === 'order') return value.length === question.items.length;
    if (question.type === 'dictation') return Boolean(value.strokes || value.text.trim());
    if (question.type === 'word') return core.answered(question, [value]) && !taking && !scoring;
    if (question.type === 'calc') return core.parseNumber(value) !== null;
    return Boolean(value.text.trim() || value.audio || value.photos.length) && !taking && !reading;
  }
  function feedback(question) {
    const tries = triesOf(question);
    if (!tries.length) return '';
    if (manual(question)) return checked ? `<div class="feedback wait">${t('teacherWillMark')}</div>` : '';
    if (question.type === 'word') { const mark = core.markOf(question, tries); return mark === null ? `<div class="feedback wait">${t('teacherHears')}</div>` : `<div class="feedback ${mark === 1 ? 'good' : 'try'}" role="status"><b>${t(mark === 1 ? 'wordGood' : 'wordTry')}</b>${question.explain ? `<p>${lines(question.explain)}</p>` : ''}</div>`; }
    const right = core.partsRight(question, tries[tries.length - 1]).every(Boolean);
    if (right) return `<div class="feedback good" role="status"><b>${t(tries.length === 1 ? 'rightFirst' : 'rightSecond')}</b>${question.explain ? `<p>${showLines(question.explain)}</p>` : ''}</div>`;
    if (!checked && content.subject==='math' && question.byAi && question.hint) return '<div class="feedback try" role="status"><b>'+t('tryAgain')+'</b><p>'+t('mathRetry')+'</p></div>';
    if (!checked) return `<div class="feedback try" role="status"><b>${t('tryAgain')}</b>${question.hint ? `<p data-icon="bulb">${showLines(question.hint)}</p>` : ''}</div>`;
    return `<div class="feedback bad" role="status"><b>${t('answerIs')}</b><p>${question.type === 'spot' ? t('seeAreas') : ['mark', 'fix', 'punct'].includes(question.type) ? t('seeText') : showLines(core.correctText(question))}</p>${question.explain ? `<p>${showLines(question.explain)}</p>` : ''}${question.evidence ? `<p class="evidence">${t(heardPassage ? 'fromSound' : 'fromText')}：「${showLines(question.evidence)}」</p>` : ''}</div>`;
  }

  // ------------------------------------------------------------ reading aloud
  // Each piece of the homework that can be heard, with its recording if there is one.
  const heardPassage = core.isHeard(content.passage);
  const paragraphs = heardPassage ? [] : core.passageLines(content.passage?.text);
  // A teacher's own sound is one piece, played as it is.
  const own = (key, id) => ({ key, parts: [{}], marks: [0], src: media(id), own: true });
  const tracks = core.readingGroups(content).map(({ key, parts }) => ({ key, parts, ...(clips[key]?.marks.length === parts.length ? { src: media(clips[key].clip), marks: clips[key].marks } : {}) }));
  if (heardPassage && content.passage.audio) tracks.push(own('p0', content.passage.audio));
  for (const question of questions) if (question.type === 'listen' && question.audio) tracks.push(own(`l:${question.id}`, question.audio));
  const tracksOf = key => tracks.filter(track => key === 'passage' ? /^p\d+$/.test(track.key) : track.key === (key === 'question' ? `q:${questions[at]?.id}` : key));
  const readable = key => tracksOf(key).length && (window.speechSynthesis || tracksOf(key).every(track => track.src));
  const readButton = key => readable(key) ? `<button type="button" class="read" data-read="${key}"></button>` : '';
  // Sounds the pupil has to understand. The teacher may limit how often they are
  // played; stopping half way and going on counts as one time.
  const isHearing = key => /^l:/.test(key) || (key === 'passage' && heardPassage);
  const playsOf = key => key === 'passage' ? content.passage.plays || 0 : checked ? 0 : questions.find(item => `l:${item.id}` === key)?.plays || 0;
  const hearHtml = key => `<div class="hear"><button type="button" class="play" data-hear="${key}"></button><small></small></div>`;
  function paintReading() {
    const { key, at: place, stopped } = reader.state;
    root.querySelectorAll('.saying').forEach(node => node.classList.remove('saying'));
    root.querySelectorAll('[data-read]').forEach(node => {
      const mine = node.dataset.read, on = mine === key;
      node.classList.toggle('on', on);
      const onward = !on && mine === 'passage' && stopped.passage;
      node.dataset.icon = on ? 'stop' : onward ? 'play' : 'sound';
      node.textContent = t(on ? 'stopReading' : onward ? 'carryOnReading' : mine === 'passage' ? 'readPassage' : /^s:/.test(mine) ? 'hearModel' : 'readQuestion');
    });
    root.querySelectorAll('[data-hear]').forEach(node => {
      const mine = node.dataset.hear, on = mine === key, times = heard[mine] || 0, most = playsOf(mine), over = most > 0 && times >= most;
      node.dataset.icon = on ? 'stop' : stopped[mine] ? 'play' : 'sound';
      node.textContent = t(on ? 'pauseHearing' : over ? 'heardAll' : stopped[mine] ? 'goOnHearing' : times ? 'hearAgain' : 'startHearing');
      node.disabled = over;
      node.nextElementSibling.textContent = most ? t('heardTimes', { n: Math.min(times, most), total: most }) : '';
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
    const answer = value, question = questions[at];
    const keepFile = blob => hold(question, blob), word = question.type === 'word', most = word ? core.SAYING_SECONDS : core.MAX_RECORDING;
    const session = taking = { stop() { session.early = true; } };
    render('[data-recstop]');
    const recorder = await startRecording({ most,
      tick: seconds => { const node = root.querySelector('[data-clock]'); if (node) node.textContent = `${clock(seconds)} / ${clock(most)}`; },
      done: blob => {
        taking = null;
        if (blob && word) { scoreSaying(question, answer, keepFile(blob), blob); return; }
        if (blob) { answer.audio = keepFile(blob); draft(question); }
        if (root.querySelector('.player')) render(blob ? '[data-check]' : '[data-rec]');
      },
    });
    if (!recorder) { taking = null; noMic = true; if (root.querySelector('.player')) render('[data-rec]'); return; }
    Object.assign(session, recorder);
    if (session.early) recorder.stop();
    else if (!root.querySelector('.player')) recorder.cancel();
  }
  // The recording is kept whatever happens; without a score the teacher listens to it.
  async function scoreSaying(question, answer, id, blob) {
    scoring = id;
    if (root.querySelector('.player')) render();
    let said;
    try { said = await recordings.say?.(id, question, blob); } catch (error) { said = { score: null, why: error.offline ? 'later' : 'down' }; }
    said ||= { score: null, why: 'down' };
    scoring = null;
    const scored = Number.isFinite(said.score);
    if (scored) answer.goes++;
    if (said.why === 'enough') answer.goes = core.MAX_SAYINGS;
    if (scored ? said.score >= (answer.score ?? -1) : !Number.isFinite(answer.score) && !(said.why === 'short' && answer.audio)) {
      for (const name of ['score', 'heard', 'sounds', 'why']) delete answer[name];
      Object.assign(answer, { audio: id }, scored ? said : {});
    }
    answer.last = said;
    drafts[question.id] = { ...answer }; onDraft(drafts);
    // The pupil may have looked at another question and come back meanwhile.
    if (questions[at] === question && !checked) value = answer;
    if (root.querySelector('.player')) render(core.answered(question, [answer]) && said.score >= core.PASS_SAYING ? '[data-check]' : '[data-rec]');
  }
  function hold(question, blob) { const id = newId(); taken.set(id, { blob, url: URL.createObjectURL(blob) }); recordings.keep?.(id, question.id, blob); return id; }
  async function addPhotos(files) {
    const question = questions[at], answer = value;
    reading = files.length;
    render();
    for (const file of [...files].slice(0, core.photosMost(question) - answer.photos.length)) {
      try { answer.photos = [...answer.photos, hold(question, await shrink(file))]; } catch { toast(t('photoBad'), true); }
    }
    reading = 0;
    drafts[question.id] = { ...answer }; onDraft(drafts);
    if (root.querySelector('.player')) render('[data-check]');
  }
  // A copied picture can be pasted anywhere on the page. One handler, whichever homework is open.
  document.onpaste = event => {
    const question = questions[at], files = [...event.clipboardData?.files || []].filter(file => file.type.startsWith('image/'));
    if (!files.length || !root.isConnected || !root.querySelector('.player') || !question || checked || reading || value.photos?.length >= core.photosMost(question) || !core.photosMost(question)) return;
    event.preventDefault();
    addPhotos(files);
  };
  async function fillSounds() {
    for (const node of root.querySelectorAll('[data-photo]')) node.src = taken.get(node.dataset.photo)?.url || await (recordings.url || media)(node.dataset.photo);
    for (const node of root.querySelectorAll('[data-sound]')) node.src = taken.get(node.dataset.sound)?.url || await (recordings.url || media)(node.dataset.sound);
  }

  // ------------------------------------------------------------ screen
  // Unsaved working is separate from marked answers and never enters a submission.
  const workingPaper=new Map(), helped=new Set();
  function render(focus) {
    const question = questions[at];
    const { passage } = content;
    // The word to be written may well be in the passage.
    const hasPassage = passage && (passage.text || heardPassage || passage.images?.length) && question?.type !== 'dictation';
    const done = questions.filter(isDone).length;
    let s = 0;
    const passageHtml = paragraphs.map(line => `<p>${line.map(text => `<span data-s="${s++}">${esc(text)}</span>`).join('')}</p>`).join('');
    root.innerHTML = `<div class="player ${hasPassage && question ? 'withpassage' : ''}">
      <header class="playbar"><button type="button" class="ghost" data-exit>← ${t(preview ? 'endTrial' : 'saveExit')}</button><strong>${esc(content.title)}</strong><span class="count">${done} / ${questions.length}</span></header>
      <div class="dots">${questions.map((item, i) => { const m = isDone(item) ? core.markOf(item, answers[item.id]) : undefined;
        return `<button type="button" data-go="${i}" class="${i === at ? 'now' : ''} ${m === undefined ? '' : m === null ? 'wait' : m === 1 ? 'right' : m > 0 ? 'part' : 'wrong'}" aria-label="${esc(t('questionN', { n: i + 1 }))}">${i + 1}</button>`; }).join('')}</div>
      ${preview ? `<p class="trial">${t('trialNote')}</p>` : ''}
      ${question ? `<main>${hasPassage ? `<section class="passage"><button type="button" class="passagehead" data-passage aria-expanded="${passageOpen}"><b>${esc(passage.title || t(heardPassage ? 'listening' : 'passage'))}</b><span>${passageOpen ? '▲' : '▼'}</span></button>${passageOpen ? `<div class="passagetext">${(passage.images || []).map(id => `<img src="${media(id)}" alt="">`).join('')}${heardPassage ? `${hearHtml('passage')}<p class="muted">${t('hearFirst')}</p>` : passage.text ? readButton('passage') : ''}${passageHtml}</div>` : ''}</section>` : ''}
        <section class="question" data-exercise-kind="${esc(question.type)}" data-instrument="${esc(question.tool || '')}"><div class="qhead"><span class="qno">${at + 1}</span><span class="tag ${question.type}">${t(question.chartKind?'chart.'+question.chartKind:Object.hasOwn(core.UNIT_TASKS,question.tool)?'type.calc':`type.${question.type}`)}</span>${question.byAi ? `<span class="aimark">${t('byAi')}</span>` : ''}${['dictation', 'word'].includes(question.type) ? '' : readButton('question')}</div>
          ${promptOf(question) ? `<h2${isMath ? ` data-exercise="${esc(promptOf(question))}"` : ''}>${showLines(promptOf(question))}</h2>` : ''}${question.image && !['spot', 'label'].includes(question.type) ? `<img class="qimage" src="${media(question.image)}" alt="">` : ''}
          <div class="qbody">${body(question)}</div>
          ${!checked && content.subject==='math'?paperMarkup(t):''}${feedback(question)}
          <div class="actions">${checked && manual(question) ? `<button type="button" class="ghost" data-redo>${t('changeAnswer')}</button>` : ''}${checked ? `<button type="button" class="primary" data-forward>${t(at === questions.length - 1 ? 'toEnd' : 'next')} →</button>` : `<button type="button" class="primary" data-check ${ready(question) ? '' : 'disabled'}>${t(manual(question) ? 'saveAnswer' : question.type === 'word' ? 'finishWord' : 'check')}</button>`}</div></section></main>` : finish()}
    </div>`;
    if (question?.type === 'dictation' && question.write && !typed && !checked) startWriting(question);
    if (question?.type === 'word' && document.getElementById('pad')) startWriting(question);
    const pad = root.querySelector('.workpaper');
    if (pad) {
      if (!workingPaper.has(question.id)) workingPaper.set(question.id, { open: false, strokes: [] });
      mountPaper(pad, workingPaper.get(question.id));
    }
    const exercise=root.querySelector('.question[data-exercise-kind]');
    if(exercise && !checked){
      exercise.requestMathHelp=(automatic=false)=>{
        const previous=helped.has(question.id);
        if(!automatic)helped.add(question.id);
        const last=triesOf(question).at(-1);
        const result=question.expression && core.evaluate(question.expression);
        const expression=result && core.sameNumber(core.showNumber(result,true),question.answer)?question.expression:'';
        // Validate a proposed reading on this device. Never put a marking key
        // in the DOM or in the image request.
        const verify=proposed=>{
          const worked=core.evaluate(proposed);
          if(!worked)return false;
          const value=core.showNumber(worked,true);
          if(question.type==='calc')return core.sameNumber(value,question.answer);
          if(question.type==='fill'){
            const blanks=core.blanksOf(question);
            return blanks.length===1&&blanks[0].accept.some(x=>core.sameNumber(x,value));
          }
          if(question.type==='choice'){
            const rawOpt=core.optionText(question,question.answer).trim()
              .replace(/^(?:共|約|合共|一共|大約|[a-zA-Z□]\s*[=＝]|HK\$|\$|＄)\s*/i,'').trim();
            if(/餘|[:：]/.test(rawOpt))return false;
            const m=rawOpt.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)\s*(%|％|°C|℃|°|cm²|m²|cm³|m³|km\/h|m\/s|mm|cm|km|kg|mL|ml|L|g|m|[一-龥]*)$/i);
            if(m){
              if(core.sameNumber(m[1],value))return true;
              if(m[2]==='%'||m[2]==='％'){
                const dec=core.evaluate(m[1]+'÷100');
                if(dec&&core.sameNumber(core.showNumber(dec,true),value))return true;
              }
              return false;
            }
            if(/^[\d\s.+−\-×÷*/()]+$/.test(rawOpt)&&/[+−\-×÷*/]/.test(rawOpt)){
              const ev=core.evaluate(rawOpt);
              if(ev&&core.sameNumber(core.showNumber(ev,true),value))return true;
            }
            return false;
          }
          return false;
        };
        // Safe visible structural metadata only — never expose answer keys or correct option indices.
        const safeMeta={type:question.type,tool:question.tool||'',mode:question.mode||'',step:question.step,tick:question.tick,start:question.start,time:question.time,sides:question.sides,unit:question.unit||'',parts:question.parts,shape:question.shape||'',from:question.from,to:question.to,min:question.min,max:question.max,chartKind:question.chartKind||'',title:question.title||'',bars:Array.isArray(question.bars)?question.bars.map(b=>({name:b.name,value:b.value})):undefined,major:question.major,minor:question.minor};
        const qHash=window.BuiGuide?.questionHash?.(question)||'';
        const isWrong=last!==undefined && !core.partsRight(question,last).every(Boolean);
        const wrongVal=!isWrong?null:(question.type==='choice'?core.optionText(question,last).trim():last);
        return {previous,key:question,math:content.subject==='math',expression,verify,tool:question.tool||'',exerciseKind:question.type,question:safeMeta,storedPlan:question.rescuePlan||null,questionHash:qHash,wrong:wrongVal};
      };
    }
    paintReading();
    fillSounds();
    countWords();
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
    const word = question.type === 'word', second = word || triesOf(question).length > 0;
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
        const writer = HanziWriter.create(pad, letters[i], { width: 260, height: 260, padding: 16, showCharacter: false, showOutline: second, outlineColor: '#e3e9f1', strokeColor: '#1b7f79', drawingColor: '#162033', drawingWidth: 14, highlightColor: '#f4b942', strokeAnimationSpeed: 1.4, delayBetweenStrokes: 180, charDataLoader: (_char, done) => done(data[i]) });
        const mistakes = await new Promise(resolve => {
          const quiz = () => writer.quiz({ showHintAfterMisses: 3, onComplete: summary => resolve(summary.totalMistakes) });
          // Watching the strokes starts the character again.
          session.demo = () => { writer.cancelQuiz(); writer.animateCharacter({ onComplete: ({ canceled } = {}) => { if (!canceled && alive()) quiz(); } }); };
          quiz();
        });
        if (!alive()) return;
        results.push(mistakes);
        root.querySelectorAll('[data-cell]')[i].textContent = letters[i];
        await new Promise(resolve => setTimeout(resolve, 450));
      }
      if (!alive()) return;
      if (word) {
        value.strokes = results; draft(question);
        if (question.say) render('[data-rec]'); else check(question);
        return;
      }
      value = { strokes: results };
      check(question);
    } catch {
      if (!alive()) return;
      if (word) { writeFailed = true; render('[data-strokes]'); return; }
      typed = true;
      render();
    }
  }

  // ------------------------------------------------------------ actions
  // Pupils look through the questions while they listen, so that sound goes on.
  const quiet = next => { if (!(heardPassage && reader.state.key === 'passage' && next && next.type !== 'dictation')) hush(); };
  function check(question) {
    if (checked || !ready(question)) return;
    quiet(question);
    let given = Array.isArray(value) ? value.slice() : value;
    if (question.type === 'word') { const { goes, last, ...rest } = value; given = rest; delete drafts[question.id]; onDraft(drafts); }
    if (manual(question)) { given = value.audio || value.photos.length ? { ...value } : value.text; delete drafts[question.id]; onDraft(drafts); }
    if (question.type === 'mark') given.sort((a, b) => a - b);
    // Work for the teacher can be changed until it is handed in; other answers are tries.
    answers[question.id] = manual(question) ? [given] : [...triesOf(question), given];
    onChange(answers);
    if (core.byTeacher(question)) recordings.send?.();
    open(question);
    render('.actions button');
    if(!checked && content.subject==='math')window.BuiRescue?.review?.();
    else root.querySelector('.feedback')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function go(index) {
    at = Math.min(questions.length, Math.max(0, index));
    quiet(questions[at]);
    if (questions[at]) open(questions[at]);
    render();
    if (content.passage?.text || heardPassage) root.querySelector('.question')?.scrollIntoView({ block: 'nearest' });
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
  // Marks a place in the picture. With one place to find, a new tap moves the mark.
  function point(x, y) {
    const free = value.length === 1 ? locked(questions[at])[0] ? -1 : 0 : value.indexOf(null);
    if (free < 0) { toast(t('noMorePins')); return; }
    value[free] = [x, y].map(item => Math.round(Math.min(100, Math.max(0, item)) * 10) / 10);
    render('[data-board]');
  }
  function setFix(i, text) { value = value.filter(([piece]) => piece !== i); if (text !== null) value.push([i, text]); value.sort((a, b) => a[0] - b[0]); }
  function tapPiece(question, i) {
    if (question.type === 'fix') { held = held === i ? null : i; return render(held === null ? `[data-piece="${i}"]` : '[data-fix]'); }
    // Characters that belong together are one mark, however they are tapped.
    value = value.includes(i) ? value.filter(item => item !== i) : [...value, i].sort((a, b) => a - b);
    return render(`[data-piece="${i}"]`);
  }
  // Only the picture changes, so a finger can stay on it.
  function paintTool() {
    const svg = root.querySelector('.toolbox svg'), box = document.createElement('div');
    box.innerHTML = toolSvg(questions[at], value, { live: true });
    svg.innerHTML = box.firstElementChild.innerHTML;
    syncCheck();
  }
  const syncCheck = () => { const button = root.querySelector('[data-check]'); if (button) button.disabled = !ready(questions[at]); };
  let dragged = false;
  async function click(event) {
    if (dragged) { dragged = false; return; }
    const target = event.target.closest('button,[data-drop],[data-board],[data-part]');
    if (!target || target.disabled) return;
    const question = questions[at], data = target.dataset;
    if ('recstop' in data) return taking?.stop();
    if (taking) return toast(t('stopFirst'), true);
    if (scoring && !('exit' in data) && !('play' in data)) return undefined;
    if ('exit' in data) { hush(); return onExit(answers); }
    if ('send' in data) return send();
    if (data.go) return go(Number(data.go));
    if ('forward' in data) {
      const next = questions.findIndex((item, i) => i > at && !isDone(item));
      return go(at === questions.length - 1 ? questions.length : next > 0 && isDone(questions[at + 1]) ? next : at + 1);
    }
    if (data.read) return reader.toggle(data.read, tracksOf(data.read), data.read === 'passage');
    if (data.hear) return reader.toggle(data.hear, tracksOf(data.hear), true);
    if ('passage' in data) { if (reader.state.key === 'passage') hush(); passageOpen = !passageOpen; return render(); }
    if ('play' in data) return speak(question, clips[`w:${question.id}`]);
    if ('redo' in data) { checked = false; value = { ...value }; return render('textarea'); }
    if (checked) return undefined;
    if (data.adjust) { value = adjusted(question, value, data.adjust, Number(data.by)); return paintTool(); }
    if (data.piece) return tapPiece(question, Number(data.piece));
    if ('fixdone' in data) { held = null; return render('[data-check]'); }
    if (data.fixdrop || data.fixundo) { const i = Number(data.fixdrop || data.fixundo); setFix(i, data.fixdrop ? '' : null); held = null; return render(`[data-piece="${i}"]`); }
    if (data.gap) { held = Number(data.gap); value[held] = ''; return render('[data-sign]'); }
    if (data.sign) { const i = held ?? value.indexOf(''); if (i >= 0) value[i] = data.sign; held = null; return render(`[data-sign="${data.sign.replace(/["\\]/g, '\\$&')}"]`); }
    if ('demo' in data) return writing?.demo?.();
    if ('strokes' in data) { writeFailed = false; return render(); }
    if ('skipwrite' in data) { value.skipped = true; draft(question); if (question.say) return render('[data-rec]'); return check(question); }
    if ('cannot' in data && question.type === 'word') { value.cannot = true; return check(question); }
    if ('cannot' in data) { value.text = '（未能錄音）'; value.audio = ''; return check(question); }
    if (data.dropphoto) { value.photos = value.photos.filter((_, i) => i !== Number(data.dropphoto)); draft(question); return render('[data-photos]'); }
    if ('check' in data) return check(question);
    if ('rec' in data) return takeRecording();
    if ('recdrop' in data) { value.audio = ''; draft(question); return render('[data-rec]'); }
    if ('typed' in data) { typed = true; writing = null; return render('[data-text]'); }
    if ('board' in data) { const box = target.getBoundingClientRect(); cursor = null; return point((event.clientX - box.left) / box.width * 100, (event.clientY - box.top) / box.height * 100); }
    if (data.pin) { value[Number(data.pin)] = null; return render('[data-board]'); }
    if (data.part) { const i = Number(data.part); value = value.includes(i) ? value.filter(item => item !== i) : [...value, i].sort((a, b) => a - b); render(`[data-part="${i}"]`); return undefined; }
    if (data.option && question.type === 'multi') { const i = Number(data.option); value = value.includes(i) ? value.filter(item => item !== i) : [...value, i].sort((a, b) => a - b); return render(`[data-option="${i}"]`); }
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
    if ('photos' in dataset) { if (event.target.files.length) addPhotos(event.target.files); return; }
    if (dataset.fix) setFix(Number(dataset.fix), event.target.value.trim() || null);
    else if (dataset.input) value[Number(dataset.input)] = event.target.value;
    else if ('text' in dataset) value = { text: event.target.value };
    else if ('value' in dataset && manual(questions[at])) { value.text = event.target.value; draft(questions[at]); countWords(); }
    else if ('value' in dataset) value = event.target.value;
    syncCheck();
  }
  function key(event) {
    if (event.key === 'Enter' && !event.isComposing && event.target.matches('[data-fix]')) { event.preventDefault(); held = null; render('[data-check]'); }
    else if (['Enter', ' '].includes(event.key) && event.target.matches('[data-part]')) { event.preventDefault(); click(event); }
    else if (event.key === 'Enter' && !event.isComposing && event.target.matches('input')) { event.preventDefault(); check(questions[at]); }
    else if (event.target.matches('[data-board]')) {
      const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!move && !['Enter', ' '].includes(event.key)) return;
      event.preventDefault();
      if (!move) { if (cursor) point(...cursor); return; }
      cursor = (cursor || [50, 50]).map((item, i) => Math.min(100, Math.max(0, item + move[i] * (event.shiftKey ? 1 : 4))));
      render('[data-board]');
    } else if (['Enter', ' '].includes(event.key) && event.target.matches('[data-drop]')) { event.preventDefault(); place(event.target.dataset.drop); }
  }
  // Dragging works with a finger, a pencil or a mouse; tapping does the same job.
  function down(event) {
    if (!checked && event.target.closest('[data-tool]')) return dragTool(event, questions[at], value, next => { value = next; paintTool(); });
    const item = event.target.closest('[data-item]');
    if (!item || item.disabled || checked || event.button > 0) return undefined;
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
    return undefined;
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
