// Choosing the AI model: a button under the question box, and a card for each model that
// says when to use it and how much of the day's allowance it takes.
import { t, esc, $ } from './core.js?v=20261226-1';

const button = $('model'), panel = $('modelPanel');
let list = [], choice = 'auto', key = '', pictured = false;
let drawers = [], drawer = 'schnell', working = false;   // who draws the pictures of a web presentation, in 工作 mode

const find = id => list.find(item => item.id === id);
const nameOf = item => item.name || t('model.auto');
const levelOf = item => (pictured && item.picturesLevel) || item.level;
export const modelName = id => find(id)?.name || '';
export const chosenModel = () => choice;
export const artModels = () => drawers;
export const chosenArt = () => drawer;
export function chooseArt(id) { if (!drawers.some(item => item.id === id)) return; drawer = id; try { localStorage.setItem(`${key}:art`, id); } catch { /* kept until the page closes */ } }
export function forWork(value) { working = value; if (!panel.hidden) cards(); }

function draw() {
  const item = find(choice);
  if (!item) return;
  const level = t(`model.${levelOf(item)}`);
  button.dataset.level = levelOf(item);
  button.innerHTML = `<b>${esc(nameOf(item))}</b><small>${esc(level)}</small>`;
  button.setAttribute('aria-label', `${t('model.title')}：${nameOf(item)}，${level}`);
}
function cards() {
  panel.innerHTML = `<fieldset><legend>${esc(t('model.title'))}</legend>${list.map(item => {
    const both = item.picturesLevel && item.picturesLevel !== item.level;
    return `<label class="pick"><input type="radio" name="model" value="${esc(item.id)}"${item.id === choice ? ' checked' : ''}><span>
      <span class="pickHead"><b>${esc(nameOf(item))}</b><em data-level="${item.level}">${esc(t(`model.${item.level}`))}</em>${both ? `<em data-level="${item.picturesLevel}">${esc(t('model.withPictures', { level: t(`model.${item.picturesLevel}`) }))}</em>` : ''}</span>
      <small>${esc(t(`model.${item.id}.use`, item))}</small>
      ${item.id === 'auto' ? '' : `<small>${esc(t(`model.${item.id}.care`))}</small><small>${esc(t('model.each', { n: item.neurons }))}</small>`}</span></label>`;
  }).join('')}</fieldset>${working && drawers.length ? `<fieldset><legend>${esc(t('art.model'))}</legend><p>${esc(t('art.when'))}</p>${drawers.map(item => `<label class="pick"><input type="radio" name="drawer" value="${esc(item.id)}"${item.id === drawer ? ' checked' : ''}><span><span class="pickHead"><b>${esc(item.name)}</b><em${item.neurons > 80 ? ' data-level="medium"' : ''}>${esc(t('art.each', { n: item.neurons }))}</em></span><small>${esc(t(`art.${item.id}`))}</small></span></label>`).join('')}</fieldset>` : ''}<p>${esc(t('model.note'))}</p>`;
}
function show(open) {
  panel.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
  if (open) { cards(); panel.querySelector('input[name="model"]:checked')?.focus({ preventScroll: true }); }
}
/** Notes whether pictures are part of the question or the conversation: they change what is used. */
export function withPictures(value) { pictured = value; draw(); }

/** `account`: each teacher's choice is remembered apart, also on a shared computer. */
export function setModels(models, account, changed, artists) {
  list = models || []; drawers = artists || [];
  if (!list.length) return;
  key = `buio-ai-model:${account}`;
  try { const kept = localStorage.getItem(key); if (find(kept)) choice = kept; } catch { /* private browsing */ }
  try { const kept = localStorage.getItem(`${key}:art`); if (drawers.some(item => item.id === kept)) drawer = kept; } catch { /* private browsing */ }
  button.hidden = false;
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
