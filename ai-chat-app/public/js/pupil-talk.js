// A pupil's conversation, drawn for the pupil and for the teacher who reads it.
import { render } from './markdown.js?v=20261226-4';
import { t, esc } from './core.js?v=20261226-1';

/** Shown as soon as a pupil's words may be a call for help, whether or not the AI answers. */
export const helpHtml = () => `<aside class="help" role="note"><h2>${esc(t('help.title'))}</h2><p>${esc(t('help.text'))}</p>
  <div><a href="tel:18111">${esc(t('help.line'))}</a><a class="now" href="tel:999">${esc(t('help.now'))}</a></div></aside>`;
export const questionHtml = message => `<article class="question" aria-label="${esc(t('you'))}">${esc(message.text)}</article>`;
export const answerHtml = (message, tools = '') => `<article class="answer" aria-label="${esc(t('ai'))}"><div class="words">${render(message.text)}</div>${message.cut ? `<p class="cut">${esc(t(`cut.${message.cut}`))}</p>` : ''}${tools}</article>`;
/** Past conversations by day: [[heading, rows]]. */
export function byDay(rows) {
  const day = 86400000, start = new Date().setHours(0, 0, 0, 0), groups = [['today', []], ['week', []], ['older', []]];
  for (const row of rows) { const at = new Date(row.updatedAt).getTime(); groups[at >= start ? 0 : at >= start - 6 * day ? 1 : 2][1].push(row); }
  return groups.filter(([, list]) => list.length);
}
/** The list slides in on a small screen, and the page keeps to what an on-screen keyboard leaves. */
export function frame(down = () => {}) {
  const $ = id => document.getElementById(id), side = $('chats');
  const show = open => { side.classList.toggle('open', open); $('veil').hidden = !open; $('openChats').setAttribute('aria-expanded', String(open)); };
  $('openChats').onclick = () => show(!side.classList.contains('open'));
  $('veil').onclick = () => show(false);
  side.addEventListener('click', event => { if (event.target.closest('a')) show(false); });
  addEventListener('keydown', event => { if (event.key === 'Escape') show(false); });
  const fit = () => document.documentElement.style.setProperty('--tall', `${Math.round(window.visualViewport?.height || innerHeight)}px`);
  window.visualViewport?.addEventListener('resize', () => { fit(); down(); });
  addEventListener('resize', fit);
  fit();
  return show;
}
