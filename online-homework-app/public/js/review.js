// A handed-in homework, question by question. Used by pupils and teachers.
import { answerBoard, optionPictures } from './board.js';
import { core, t, esc, lines, media, soundHtml, photosHtml, promptOf, NOTES } from './common.js';
import { markedText, punctuated } from './text.js';
import { toolReview, toolData } from './tools.js';
import { wordHead, wordWork } from './word.js';

export const LEVELS = [[1, 'level1'], [0.75, 'level2'], [0.5, 'level3'], [0.25, 'level4'], [0, 'level5']];
export const levelName = mark => t(LEVELS.find(([amount]) => amount === mark)?.[1] || 'state.wait');
export const levelButtons = (question, mark) => `<div class="marker" data-mark-question="${esc(question.id)}">${LEVELS.map(([amount, label]) => `<button type="button" data-mark="${amount}" class="${mark === amount ? 'on' : ''}">${t(label)}</button>`).join('')}</div>`;
// The part of a question that is looked at: with an answer, or by itself with the right one.
export function boardOf(question, value) {
  switch (question.type) {
    case 'spot': case 'label': return answerBoard(question, value);
    case 'mark': case 'fix': return markedText(question, value, { right: true });
    case 'punct': return punctuated(question, value ?? core.punctMarks(question), { right: true });
    case 'tool': return toolData(question) + toolReview(question, value);
    case 'speak': return question.text ? `<div class="readout">${lines(question.text)}</div>` : '';
    case 'word': return wordHead(question);
    case 'write': return question.words.length ? `<div class="usewords"><small>${t('useWords')}</small>${question.words.map(word => `<span>${esc(word)}</span>`).join('')}</div>` : '';
    default: return optionPictures(question);
  }
}
// What a pupil handed in for the teacher to mark.
export function workHtml(question, value) {
  const { text, audio, photos } = core.shortAnswer(value);
  if (question.type === 'word') return wordWork(question, value) + soundHtml(audio);
  const length = question.type === 'write' && text ? `<small class="muted">${t(question.min ? 'writtenOf' : 'written', { n: core.lengthOf(text), min: question.min })}</small>` : '';
  return `${text ? `<p class="worktext">${lines(text)}</p>` : ''}${length}${soundHtml(audio)}${photosHtml(photos)}` || '—';
}
export function reviewHtml(content, work, { teacher = false } = {}) {
  const { passage } = content;
  // What was only heard before may be read now.
  const script = core.isHeard(passage) && passage.text ? `<details class="review"><summary>${t('script')}</summary><p>${lines(passage.text)}</p></details>` : '';
  return script + content.questions.map((question, i) => {
    const tries = work.answers[question.id] || [];
    const mark = work.result?.marks?.[question.id], word = question.type === 'word', manual = core.MANUAL.includes(question.type) || word, said = work.teacherMarks?.[question.id];
    const state = mark === null || mark === undefined ? 'wait' : mark === 1 ? 'right' : mark > 0 ? 'part' : 'wrong';
    const note = work.teacherMarks?.[NOTES]?.[question.id];
    const right = core.correctText(question);
    return `<article class="review ${state}"><div class="qhead"><span class="qno">${i + 1}</span><span class="tag ${question.type}">${t(`type.${question.type}`)}</span><span class="result">${manual && !word ? levelName(mark) : t(`state.${state}`)}</span></div>
      <h3>${lines(promptOf(question))}</h3>${question.image && !['spot', 'label'].includes(question.type) ? `<img class="qimage" src="${media(question.image)}" alt="">` : ''}${question.script ? `<p class="script"><small>${t('script')}</small>${lines(question.script)}</p>` : ''}${boardOf(question, tries[tries.length - 1])}
      ${manual ? `<div class="tried"><small>${t('theirAnswer')}</small>${tries.length ? workHtml(question, tries[0]) : '—'}${word && typeof said === 'number' ? `<p>${t('teacherSaid', { level: levelName(said) })}</p>` : ''}</div>` : tries.map((value, n) => `<p class="tried"><small>${t('tryN', { n: n + 1 })}</small>${lines(core.answerText(question, value)) || '—'}</p>`).join('')}
      ${right && !word && question.type !== 'punct' && (mark !== 1 || manual) ? `<p class="correct"><small>${t(manual ? 'sample' : 'answerIs')}</small>${lines(right)}</p>` : ''}
      ${note ? `<p class="comment"><small>${t('teacherSays')}</small>${lines(note)}</p>` : ''}${question.explain && !teacher ? `<p class="explain">${lines(question.explain)}</p>` : ''}${teacher && core.byTeacher(question) ? `${word ? `<p class="muted">${t('changeSaying')}</p>` : ''}${levelButtons(question, core.levelOf(question, work))}` : ''}</article>`;
  }).join('');
}
