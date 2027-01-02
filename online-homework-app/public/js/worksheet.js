// A homework on paper: a preview the teacher prints, for pupils who write by hand and
// send a photo. It is an ordinary page, so it runs over as many sheets as it needs.
import { core, t, esc, lines, media, areaName, promptOf } from './common.js';
import { answerBoard } from './board.js';
import { markedText } from './text.js';
import { toolSvg, toolData, startTool, typed } from './tools.js';

const BY_HAND = ['write', 'photo'];
// Squares across a sheet, and how high a line is, by size.
const ACROSS = { big: 12, middle: 15, small: 20 };
const PER_LINE = { big: 6, middle: 8, small: 10 };
const SIZES = ['big', 'middle', 'small'];
const PAPERS = ['squares', 'lines', 'four'];
const times = (n, html) => Array.from({ length: n }, () => html).join('');
const mixed = (items, question) => core.shuffled(items.length, `paper:${question.id}`).map(i => items[i]);

export function openWorksheet(root, { content, back }) {
  const english = content.subject === 'english', say = (zh, en) => english ? en : zh;
  const year = Number(String(content.grade).slice(1)) || 3;
  const set = { paper: english ? year <= 2 ? 'four' : 'lines' : 'squares', size: SIZES[Math.min(2, Math.floor((year - 1) / 2))], only: 'all', answers: false };
  const someByHand = content.questions.some(question => BY_HAND.includes(question.type)) && content.questions.some(question => !BY_HAND.includes(question.type));

  const rule = n => `<div class="rules">${times(n, '<i></i>')}</div>`;
  const box = words => words.length ? `<p class="wordbox">${words.map(word => `<span>${esc(word)}</span>`).join('')}</p>` : '';
  const answerLine = (unit = '') => `<p class="answerline">${say('答案', 'Answer')}：<i></i>${unit ? ` ${esc(unit)}` : ''}</p>`;
  // Room for more than the target, as pupils cross out and add.
  function writingSpace(question) {
    const wanted = question.min || (english ? 60 : 100);
    if (set.paper === 'squares') return `<div class="squares">${times(Math.max(5, Math.ceil(wanted * 1.6 / ACROSS[set.size])), `<div>${times(ACROSS[set.size], '<i></i>')}</div>`)}</div>`;
    const rows = Math.max(6, Math.ceil(wanted * 1.6 / (english ? PER_LINE[set.size] : ACROSS[set.size])));
    return set.paper === 'four' ? `<div class="fours">${times(rows, '<div><i></i><i></i><i></i></div>')}</div>` : rule(rows);
  }
  function options(question) {
    const short = question.options.every((option, i) => option.length <= (english ? 26 : 14) || question.images?.[i]);
    return `<ol class="choices ${short ? 'two' : ''}">${question.options.map((option, i) => `<li><b>${question.type === 'multi' ? '☐' : '○'} ${'ABCDEF'[i]}.</b> ${esc(option)}${question.images?.[i] ? `<img src="${media(question.images[i])}" alt="">` : ''}</li>`).join('')}</ol>`;
  }
  function work(question) {
    switch (question.type) {
      case 'choice': case 'multi': return options(question);
      case 'listen': return `<p class="aside">${say('（聽錄音作答）', '(Listen, then answer.)')}</p>${options(question)}`;
      case 'fill': return `${question.bank ? box(mixed([...core.blanksOf(question).map(part => part.accept[0]), ...(question.extras || [])], question)) : ''}<p class="gaps">${core.parseBlanks(question.text).map(part => part.accept ? `<i style="width:${Math.min(60, Math.max(22, ...part.accept.map(item => item.length * (english ? 4 : 9))))}mm"></i>` : lines(part.text)).join('')}</p>`;
      case 'sort': return `${box(mixed(core.sortItems(question).map(item => item.text), question))}<table class="sortbox"><tr>${question.groups.map(group => `<th>${esc(group.name)}</th>`).join('')}</tr><tr>${times(question.groups.length, '<td></td>')}</tr></table>`;
      case 'match': { const right = mixed(question.pairs.map(pair => pair[1]), question); return `<table class="joins">${question.pairs.map((pair, i) => `<tr><td>${esc(pair[0])}</td><td>●</td><td></td><td>●</td><td>${esc(right[i])}</td></tr>`).join('')}</table>`; }
      case 'order': return question.layout === 'steps' ? `<p class="aside">${say('（在括號內填上次序：1、2、3……）', '(Number the steps in order: 1, 2, 3 …)')}</p>${mixed(question.items, question).map(item => `<p class="step">（　　） ${esc(item)}</p>`).join('')}` : `${box(mixed(question.items, question))}${rule(1)}`;
      case 'dictation': return `${question.meaning ? `<p>${say('意思', 'Meaning')}：${esc(question.meaning)}</p>` : ''}${question.lang === 'zh' ? `<div class="squares few"><div>${times([...question.word].length, '<i></i>')}</div></div>` : answerLine()}`;
      case 'word': return `<p class="wordline"><b>${esc(question.word)}</b> <span>${esc(core.jyutpingOf(question))}</span>${question.meaning ? ` <span>${esc(question.meaning)}</span>` : ''}</p>${question.write ? `<div class="squares few"><div>${times(Math.min(12, [...question.word].length * 3), '<i></i>')}</div></div>` : ''}${question.say ? '<p class="aside">（在「網上功課」錄音）</p>' : ''}`;
      case 'calc': return `<div class="room"></div>${answerLine(question.unit)}`;
      case 'mark': case 'fix': return markedText(question, []);
      case 'punct': return `<p class="gaps">${core.punctParts(question.text).map(part => part.mark ? '<b class="sign"></b>' : lines(part.text)).join('')}</p>`;
      case 'tool': return `${toolData(question)}${toolSvg(question, startTool(question), { blank: true })}${typed(question) ? answerLine(question.unit) : ''}`;
      case 'label': return `${question.image ? `<div class="board"><img src="${media(question.image)}" alt="">${question.labels.map((label, i) => `<b class="spotno" style="left:${label.x}%;top:${label.y}%">${i + 1}</b>`).join('')}</div>` : ''}${box(mixed(core.labelWords(question), question))}<div class="names">${question.labels.map((_, i) => `<p class="answerline">${i + 1}. <i></i></p>`).join('')}</div>`;
      case 'spot': return question.image ? `<img class="picture" src="${media(question.image)}" alt="">` : '';
      case 'speak': return `${question.text ? `<p class="readthis">${lines(question.text)}</p>` : ''}<p class="aside">${say('（在「網上功課」錄音）', '(Record this in Online Homework.)')}</p>`;
      case 'write': return `${question.words?.length ? `<p class="aside">${say('可用詞語', 'Words to use')}</p>${box(question.words)}` : ''}${writingSpace(question)}`;
      case 'photo': return '<div class="room tall"></div>';
      default: return rule(3);
    }
  }
  const answerOf = question => question.type === 'spot' ? answerBoard(question) : lines(core.correctText(question)) || '—';

  function render() {
    const chosen = content.questions.map((question, i) => ({ question, n: i + 1 })).filter(({ question }) => set.only === 'all' || BY_HAND.includes(question.type));
    const { passage } = content, heard = core.isHeard(passage);
    const pick = (name, values, label) => `<label><span>${t(`sheet.${name}`)}</span><select data-set="${name}">${values.map(value => `<option value="${value}" ${set[name] === value ? 'selected' : ''}>${esc(label(value))}</option>`).join('')}</select></label>`;
    const writes = chosen.some(({ question }) => question.type === 'write');
    const sends = chosen.some(({ question }) => core.photosMost(question));
    const facts = [t(`subject.${content.subject}`), areaName(content), content.grade, content.group].filter(Boolean).join(' · ');
    root.innerHTML = `<header class="top"><a class="ghost" href="${back}">← ${t('sheet.back')}</a><h1>${t('sheet.title')}</h1><button type="button" class="primary" data-print ${chosen.length ? '' : 'disabled'}>${t('sheet.print')}</button></header>
      <div class="sheetset">${writes ? pick('paper', english ? PAPERS : PAPERS.slice(0, 2), value => t(`paper.${value}`)) + pick('size', SIZES, value => t(`size.${value}`)) : ''}${someByHand ? pick('only', ['all', 'hand'], value => t(`only.${value}`)) : ''}<label class="tick"><input type="checkbox" data-set="answers" ${set.answers ? 'checked' : ''}> ${t('sheet.answers')}</label></div>
      <div class="desk"><article class="paper size-${set.size}" lang="${english ? 'en' : 'zh-Hant'}">
        <h2>${esc(content.title || t('untitled'))}</h2><p class="facts">${esc(facts)}</p>
        <p class="who"><span>${say('姓名', 'Name')}：<i></i></span><span>${say('班別', 'Class')}：<i class="s"></i></span><span>${say('學號', 'No.')}：<i class="s"></i></span><span>${say('日期', 'Date')}：<i class="m"></i></span></p>
        ${set.only === 'all' && (passage.text || passage.images?.length) ? heard ? `<p class="aside">${say('先聽錄音，再回答問題。', 'Listen to the recording, then answer the questions.')}</p>` : `<section class="reading">${passage.title ? `<h3>${esc(passage.title)}</h3>` : ''}${(passage.images || []).map(id => `<img class="picture" src="${media(id)}" alt="">`).join('')}<p>${lines(passage.text)}</p></section>` : ''}
        ${chosen.map(({ question, n }) => `<section class="ask on-${question.type}"><div class="asked"><b>${n}.</b><div>${lines(promptOf(question))}${question.image && !['spot', 'label'].includes(question.type) ? `<br><img class="picture" src="${media(question.image)}" alt="">` : ''}</div></div>${work(question)}</section>`).join('') || `<p class="empty">${t('noQuestions')}</p>`}
        ${sends ? `<p class="sendit">${say('寫好後，拍下你寫的部分（不用拍到姓名），在「網上功課」交相片。', 'When you finish, take a photo of your work (not your name) and send it in Online Homework.')}</p>` : ''}
        ${set.answers ? `<section class="key"><h2>${say('答案（老師用）', 'Answers (for the teacher)')}</h2>${chosen.map(({ question, n }) => `<div class="keyrow"><b>${n}.</b><div>${answerOf(question)}</div></div>`).join('')}</section>` : ''}
      </article></div>`;
  }
  render();
  document.title = content.title || t('sheet.title'); // The name a saved PDF gets.
  root.oninput = root.onpointerdown = root.onkeydown = null;
  root.onchange = event => {
    const { set: name } = event.target.dataset;
    if (!name) return;
    set[name] = name === 'answers' ? event.target.checked : event.target.value;
    render();
    root.querySelector(`[data-set="${name}"]`)?.focus();
  };
  root.onclick = async event => {
    if (!event.target.closest('[data-print]')) return;
    const waiting = [...root.querySelectorAll('.paper img')].filter(image => !image.complete);
    if (waiting.length) await Promise.allSettled(waiting.map(image => image.decode()));
    window.print();
  };
}
