// A handed-in homework, question by question. Used by pupils and teachers.
import { core, t, esc, lines, media, soundHtml } from './common.js';
export function reviewHtml(content, work, { teacher = false } = {}) {
  return content.questions.map((question, i) => {
    const tries = work.answers[question.id] || [];
    const mark = work.result?.marks?.[question.id];
    const state = mark === null || mark === undefined ? 'wait' : mark === 1 ? 'right' : mark > 0 ? 'part' : 'wrong';
    const marker = teacher && question.type === 'short' ? `<div class="marker" data-mark-question="${esc(question.id)}">${[[1, 'markFull'], [0.5, 'markHalf'], [0, 'markNone']].map(([amount, label]) => `<button type="button" data-mark="${amount}" class="${mark === amount ? 'on' : ''}">${t(label)}</button>`).join('')}</div>` : '';
    return `<article class="review ${state}"><div class="qhead"><span class="qno">${i + 1}</span><span class="tag ${question.type}">${t(`type.${question.type}`)}</span><span class="result">${t(`state.${state}`)}</span></div>
      <h3>${lines(question.prompt || t('dictationPrompt'))}</h3>${question.image ? `<img class="qimage" src="${media(question.image)}" alt="">` : ''}
      ${tries.map((value, n) => `<p class="tried"><small>${question.type === 'short' ? t('theirAnswer') : t('tryN', { n: n + 1 })}</small>${lines(core.answerText(question, value)) || (question.type === 'short' && core.shortAnswer(value).audio ? '' : '—')}</p>${question.type === 'short' ? soundHtml(core.shortAnswer(value).audio) : ''}`).join('')}
      ${mark !== 1 || question.type === 'short' ? (core.correctText(question) ? `<p class="correct"><small>${t(question.type === 'short' ? 'sample' : 'answerIs')}</small>${lines(core.correctText(question))}</p>` : '') : ''}
      ${question.explain && !teacher ? `<p class="explain">${lines(question.explain)}</p>` : ''}${marker}</article>`;
  }).join('');
}
