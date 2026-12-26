// Games and teaching tools the AI writes: a card in the answer, and a stage to play them on.
// Nothing runs until it is opened. It runs in a frame that has no address of its own, so it
// cannot read this page or the sign-in, and it may not fetch, send or go anywhere.
import { render } from './markdown.js?v=20261226-4';
import { t, esc } from './core.js?v=20261226-1';

const RULES = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; form-action 'none'; base-uri 'none'";
// Runs before the game: says when it breaks, and stands in for what such a frame lacks.
const FIRST = `(function(){
  function tell(text){ parent.postMessage({ buioGame: String(text || '').slice(0, 300) }, '*'); }
  addEventListener('error', function(event){ if (event.message) tell(event.message + (event.lineno ? ' (line ' + event.lineno + ')' : '')); });
  addEventListener('unhandledrejection', function(event){ tell(event.reason && event.reason.message || event.reason); });
  ['localStorage', 'sessionStorage'].forEach(function(name){
    try { window[name].length; } catch (error) {
      var kept = {};
      Object.defineProperty(window, name, { value: { getItem: function(key){ return key in kept ? kept[key] : null; }, setItem: function(key, value){ kept[key] = String(value); }, removeItem: function(key){ delete kept[key]; }, clear: function(){ kept = {}; } } });
    }
  });
  window.alert = function(text){
    var note = document.createElement('div');
    note.textContent = text; note.setAttribute('role', 'status');
    note.style.cssText = 'position:fixed;left:50%;top:18%;transform:translateX(-50%);z-index:99999;max-width:86vw;padding:14px 22px;border-radius:14px;background:#33291f;color:#fff;font:600 20px/1.5 sans-serif;white-space:pre-wrap';
    document.body.appendChild(note); setTimeout(function(){ note.remove(); }, 2600);
  };
  window.confirm = function(){ return true; };
}());`;

const plain = value => { const node = document.createElement('textarea'); node.innerHTML = value; return node.value.trim(); };
export const titleOf = code => plain(/<title[^>]*>([^<]*)/i.exec(code)?.[1] || '') || t('game.untitled');
/** The pages in an answer, in order: [{ code, done }]. */
export function pagesIn(text) { const found = []; render(text, (code, done) => { found.push({ code, done }); return ''; }); return found; }
/** An answer as HTML, with a card in place of each page's code. */
export function renderAnswer(text, writing = false) {
  let n = 0;
  return render(text, (code, done) => {
    const i = n++, busy = writing && !done;
    return `<div class="game${busy ? ' busy' : ''}"><i data-icon="play"></i><div><b>${esc(busy && !/<\/title>/i.test(code) ? t('game.making') : titleOf(code))}</b><small>${esc(busy ? t('game.lines', { n: code.split('\n').length }) : t(done ? 'game.ready' : 'game.unfinished'))}</small></div>${done && !writing ? `<button type="button" class="play" data-game="${i}">${esc(t('game.open'))}</button>` : ''}</div>`;
  });
}

let stage = null, broken = '';
// The first problem is usually the cause of the rest.
function wrong(problem) { if (!stage) return; broken = broken || problem; stage.querySelector('.broken').hidden = false; }
export function closeGame() { if (!stage) return; stage.remove(); stage = null; document.body.classList.remove('staged'); }
/** `fix(problem)` is offered when the game reports an error. */
export function openGame(code, fix) {
  closeGame();
  stage = document.createElement('aside');
  stage.className = 'stage'; stage.setAttribute('aria-label', titleOf(code));
  stage.innerHTML = `<header><h2>${esc(titleOf(code))}</h2><button type="button" class="quiet" data-stage="again" data-icon="redo">${esc(t('game.again'))}</button><button type="button" class="quiet wider" data-stage="wide" aria-pressed="false">${esc(t('game.wide'))}</button><button type="button" class="quiet" data-stage="close" data-icon="cross" aria-label="${esc(t('close'))}"></button></header><div class="floor"></div><p class="broken" role="alert" hidden><span>${esc(t('game.broken'))}</span><button type="button" class="quiet" data-stage="fix">${esc(t('game.fix'))}</button></p>`;
  const run = () => {
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts allow-forms');
    frame.setAttribute('referrerpolicy', 'no-referrer');
    frame.title = titleOf(code);
    frame.srcdoc = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${RULES}"><script>${FIRST}</script>${code.replace(/^\s*<!doctype[^>]*>/i, '')}`;
    // Going to an address is refused, and leaves the frame empty.
    let loads = 0;
    frame.addEventListener('load', () => { if (++loads > 1) wrong('It tried to open another page. Links, form submission and location changes are not allowed.'); });
    broken = ''; stage.querySelector('.broken').hidden = true;
    const floor = stage.querySelector('.floor');
    floor.textContent = ''; floor.append(frame);
  };
  stage.addEventListener('click', event => {
    const button = event.target.closest('[data-stage]');
    if (!button) return;
    const what = button.dataset.stage;
    if (what === 'close') closeGame();
    if (what === 'again') run();
    if (what === 'wide') { const wide = stage.classList.toggle('wide'); button.setAttribute('aria-pressed', String(wide)); button.textContent = t(wide ? 'game.narrow' : 'game.wide'); }
    if (what === 'fix') { const problem = broken; closeGame(); fix(problem); }
  });
  document.querySelector('.columns').append(stage);
  document.body.classList.add('staged');
  run();
}
addEventListener('message', event => {
  if (!stage || event.source !== stage.querySelector('iframe')?.contentWindow || typeof event.data?.buioGame !== 'string') return;
  const problem = event.data.buioGame.slice(0, 300);
  // Safari does not say what went wrong inside such a frame.
  wrong(problem && !/^Script error/i.test(problem) ? problem : 'The browser gave no details. Check the whole script for undefined names, missing elements and code that runs before the page is ready.');
});
addEventListener('keydown', event => { if (event.key === 'Escape') closeGame(); });
