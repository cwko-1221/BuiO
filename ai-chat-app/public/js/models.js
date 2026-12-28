// Choosing the AI model: a button under the question box, and a card for each model that
// says when to use it and how much of the day's allowance it takes.
import { t, esc, $ } from './core.js?v=20261226-1';

const button = $('model'), panel = $('modelPanel'), thinking = $('thinking');
let list = [], choice = 'auto', key = '', pictured = false;
let drawers = [], drawer = '', working = false;   // who draws the pictures of a web presentation, in 工作 mode

const find = id => list.find(item => item.id === id);
const nameOf = item => item.name || t('model.auto');
const levelOf = item => (pictured && item.picturesLevel) || item.level;
export const modelName = id => find(id)?.name || (id === 'gemini' ? 'Gemini' : '');
/** What must be said under the question box about the chosen model: whoever keeps what it is sent. */
export const modelCare = () => { const item = find(choice); return item?.logs ? `model.${item.id}.note` : item?.level === 'google' ? 'model.gemini.note' : ''; };
export const thinkingOn = () => !thinking.hidden && thinking.getAttribute('aria-pressed') === 'true';
function setThinking(on) {
  thinking.setAttribute('aria-pressed', String(on));
  thinking.textContent = t(on ? 'model.thinkOn' : 'model.thinkOff');
  thinking.title = t('model.thinkTip');
}
export const chosenModel = () => choice;
export const artModels = () => drawers;
export const chosenArt = () => drawer;
export function chooseArt(id) { if (!drawers.some(item => item.id === id)) return; drawer = id; try { localStorage.setItem(`${key}:art`, id); } catch { /* kept until the page closes */ } }
export function forWork(value) { working = value; draw(); if (!panel.hidden) cards(); }

function draw() {
  const item = find(choice);
  if (!item) return;
  thinking.hidden = working || !(item.first || ['glm', 'nemotron', 'gemma31'].includes(item.id));
  const level = t(`model.${levelOf(item)}`);
  button.dataset.level = levelOf(item);
  button.innerHTML = `<b>${esc(item.id === 'gemini' ? 'Gemini' : item.id === 'gemma31' ? 'Gemma 31B' : nameOf(item))}</b><small>${esc(level)}</small>`;
  button.setAttribute('aria-label', `${t('model.title')}：${nameOf(item)}，${level}`);
}
function cards() {
  panel.innerHTML = `<fieldset><legend>${esc(t('model.title'))}</legend>${list.map(item => {
    const both = item.picturesLevel && item.picturesLevel !== item.level;
    return `<label class="pick"><input type="radio" name="model" value="${esc(item.id)}"${item.id === choice ? ' checked' : ''}><span>
      <span class="pickHead"><b>${esc(nameOf(item))}</b><em data-level="${item.level}">${esc(t(`model.${item.level}`))}</em>${both ? `<em data-level="${item.picturesLevel}">${esc(t('model.withPictures', { level: t(`model.${item.picturesLevel}`) }))}</em>` : ''}</span>
      <small>${esc(t(`model.${item.level === 'manualOnly' ? 'manualOnly' : item.first ? `${item.first}Auto` : item.id}.use`, item))}</small>
      ${item.id === 'auto' ? '' : `<small>${esc(t(`model.${item.id}.care`))}</small>`}
      ${item.id !== 'auto' && item.neurons ? `<small>${esc(t('model.each', { n: item.neurons }))}</small>` : ''}</span></label>`;
  }).join('')}</fieldset>${working && drawers.length ? `<fieldset><legend>${esc(t('art.model'))}</legend><p>${esc(t('art.when'))}</p>${drawers.map(item => `<label class="pick"><input type="radio" name="drawer" value="${esc(item.id)}"${item.id === drawer ? ' checked' : ''}><span><span class="pickHead"><b>${esc(item.name)}</b><em${item.neurons > 80 ? ' data-level="medium"' : ''}>${esc(t('art.each', { n: item.neurons }))}</em></span><small>${esc(t(`art.${item.id}`))}</small></span></label>`).join('')}</fieldset>` : ''}<p>${esc(t('model.note'))}</p>`;
}
// The header wraps on a phone and the attachment tray can be taller than the chat.
function fitPanel() {
  if (panel.hidden) return;
  const room = panel.getBoundingClientRect().bottom - document.querySelector('.bui-bar').getBoundingClientRect().bottom;
  panel.style.maxHeight = `${Math.max(100, room - 8)}px`;
}
function show(open) {
  panel.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
  if (open) {
    cards();
    fitPanel();
    const current = panel.querySelector('input[name="model"]:checked');
    current?.focus({ preventScroll: true });
    current?.closest('.pick').scrollIntoView({ block: 'nearest' });
  }
}
/** Notes whether pictures are part of the question or the conversation: they change what is used. */
export function withPictures(value) { pictured = value; draw(); }

/** `account`: each teacher's choice is remembered apart, also on a shared computer. */
export function setModels(models, account, changed, artists) {
  list = models || []; drawers = artists || []; drawer ||= drawers[0]?.id || '';
  if (!list.length) return;
  choice = list[0].id;
  key = `buio-ai-model:${account}`;
  try { const kept = localStorage.getItem(key); if (find(kept) && find(kept).level !== 'google') choice = kept; } catch { /* private browsing */ }
  try { const kept = localStorage.getItem(`${key}:art`); if (drawers.some(item => item.id === kept)) drawer = kept; } catch { /* private browsing */ }
  setThinking(false);
  try { setThinking(localStorage.getItem(key + ':thinking') === 'true'); } catch { /* private browsing */ }
  thinking.onclick = () => {
    setThinking(!thinkingOn());
    try { localStorage.setItem(key + ':thinking', String(thinkingOn())); } catch { /* session only */ }
  };
  button.hidden = false;
  new ResizeObserver(fitPanel).observe(document.querySelector('main'));
  draw();
  button.onclick = () => show(panel.hidden);
  panel.addEventListener('change', event => {
    if (event.target.name === 'drawer') { chooseArt(event.target.value); return; }
    choice = event.target.value;
    try { localStorage.setItem(key, choice); } catch { /* kept until the page closes */ }
    draw(); changed();
  });
  // A tap chooses and closes; the arrow keys go through the choices and leave it open.
  // (Safari passes a tap on the words on to the round button without saying that it was one.)
  let tapped = false;
  panel.addEventListener('click', event => {
    if (event.detail) tapped = true;
    if (!event.target.matches('input')) return;
    if (tapped) { show(false); button.focus({ preventScroll: true }); }
    tapped = false;
  });
  document.addEventListener('click', event => { if (!panel.hidden && !event.target.closest('#model, #modelPanel')) show(false); });
  document.addEventListener('keydown', event => { if (!panel.hidden && ['Escape', 'Enter'].includes(event.key) && !event.target.closest('#model')) { event.preventDefault(); show(false); button.focus(); } });
}
