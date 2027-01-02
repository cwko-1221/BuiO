// Texts worked on directly: words to mark, mistakes to correct, punctuation to add.
// The answering page, the review and the teacher's results all draw them here.
import { core, t, esc, lines } from './common.js';

// "live": can be tapped. "right": also shows what was right. "lock": pieces already found.
export function markedText(question, value, { live = false, right = false, lock = new Set(), now = null } = {}) {
  const pieces = core.textPieces(question), fix = question.type === 'fix';
  const given = fix ? core.fixesOf(value) : null, chosen = new Set(fix ? given.keys() : value || []);
  return `<div class="marktext ${live ? 'live' : ''} ${/[\u4e00-\u9fff]/.test(question.text) ? '' : 'spaced'}">${pieces.map((piece, i) => {
    if (!piece.tap) return lines(piece.text);
    const on = chosen.has(i), target = piece.target !== undefined, good = on && target && (!fix || core.corrects(piece, given.get(i)));
    const state = right ? good ? 'right' : on ? 'wrong' : target ? 'missed' : '' : lock.has(i) ? 'right' : on ? 'on' : '';
    const change = !fix || (!on && !(right && target)) ? '' : `<small>${on ? esc(given.get(i)) || '✗' : ''}${right && target && !good ? `${on ? ' ' : ''}<em>${esc(piece.accept[0]) || '✗'}</em>` : ''}</small>`;
    // A mistake of several characters looks like its neighbours until it is tapped.
    const parts = live && fix && !state && !question.text.includes('/') ? piece.text.match(/[A-Za-z0-9\u00c0-\u024f'’-]+|[^\s]/g) || [] : [];
    if (parts.length > 1) return `<button type="button" class="${now === i ? 'now' : ''} several" data-piece="${i}" aria-pressed="false">${parts.map(part => `<i>${esc(part)}</i>`).join(/[A-Za-z]/.test(piece.text) ? ' ' : '')}</button>`;
    const inside = `${change}<span>${lines(piece.text)}</span>`, name = `${state} ${change ? 'changed' : ''} ${now === i ? 'now' : ''}`;
    return live ? `<button type="button" class="${name}" data-piece="${i}" aria-pressed="${on}" ${lock.has(i) ? 'disabled' : ''}>${inside}</button>` : state ? `<span class="piece ${name}">${inside}</span>` : lines(piece.text);
  }).join('')}</div>`;
}
// The box under the text for the word being corrected.
export const fixBox = (question, i, given) => { const piece = core.textPieces(question)[i]; return `<div class="fixbox"><label><span>${t('changeTo', { word: esc(piece.text) })}</span><input class="answer" data-fix="${i}" value="${esc(given || '')}" maxlength="40" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></label><button type="button" class="primary" data-fixdone>${t('fixDone')}</button><button type="button" class="ghost" data-fixdrop="${i}">${t('fixDrop')}</button><button type="button" class="link" data-fixundo="${i}">${t('fixUndo')}</button></div>`; };

export function punctuated(question, value, { live = false, right = false, lock = [], now = null } = {}) {
  let at = -1;
  const good = right ? core.partsRight(question, value) : [], marks = core.punctMarks(question);
  return `<div class="marktext punct">${core.punctParts(question.text).map(part => {
    if (!part.mark) return lines(part.text);
    at++;
    const state = right ? good[at] ? 'right' : 'wrong' : lock[at] ? 'right' : value?.[at] ? 'on' : '';
    const inside = `${esc(value?.[at] || '') || '&nbsp;'}${right && !good[at] ? `<small>${esc(marks[at])}</small>` : ''}`;
    return live ? `<button type="button" class="${state} ${now === at ? 'now' : ''}" data-gap="${at}" aria-label="${esc(t('blankN', { n: at + 1 }))} ${esc(value?.[at] || '')}" ${lock[at] ? 'disabled' : ''}>${inside}</button>` : `<span class="gap ${state}">${inside}</span>`;
  }).join('')}</div>`;
}
