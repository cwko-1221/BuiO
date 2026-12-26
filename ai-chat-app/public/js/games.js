// Games and teaching tools the AI writes: a card in the answer, and a stage to play them on.
// Nothing runs until it is opened, and then only in a closed frame (shared/game-frame.mjs).
import { render } from './markdown.js?v=20261226-4';
import { t, esc, call, toast } from './core.js?v=20261226-1';
import { runGame, titleOf as nameIn } from '/shared/game-frame.mjs?v=20261226-1';

export const titleOf = code => nameIn(code) || t('game.untitled');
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
/** `fix(problem)` is offered when the game reports an error. `from`: { chat, grade }, the conversation it comes from. */
export function openGame(code, fix, from = {}) {
  closeGame();
  stage = document.createElement('aside');
  stage.className = 'stage'; stage.setAttribute('aria-label', titleOf(code));
  stage.innerHTML = `<header><h2>${esc(titleOf(code))}</h2><button type="button" class="give" data-stage="publish" data-icon="people">${esc(t('give.button'))}</button><button type="button" class="quiet" data-stage="again" data-icon="redo" aria-label="${esc(t('game.again'))}"><span>${esc(t('game.again'))}</span></button><button type="button" class="quiet wider" data-stage="wide" aria-pressed="false">${esc(t('game.wide'))}</button><button type="button" class="quiet" data-stage="close" data-icon="cross" aria-label="${esc(t('close'))}"></button></header><p class="given" role="status" hidden></p><div class="floor"></div><p class="broken" role="alert" hidden><span>${esc(t('game.broken'))}</span><button type="button" class="quiet" data-stage="fix">${esc(t('game.fix'))}</button></p>`;
  const run = () => {
    broken = ''; stage.querySelector('.broken').hidden = true;
    runGame(stage.querySelector('.floor'), code, titleOf(code), wrong);
  };
  stage.addEventListener('click', event => {
    const button = event.target.closest('[data-stage]');
    if (!button) return;
    const what = button.dataset.stage;
    if (what === 'close') closeGame();
    if (what === 'again') run();
    if (what === 'wide') { const wide = stage.classList.toggle('wide'); button.setAttribute('aria-pressed', String(wide)); button.textContent = t(wide ? 'game.narrow' : 'game.wide'); }
    if (what === 'publish') void publish(button, code, from);
    if (what === 'fix') { const problem = broken; closeGame(); fix(problem); }
  });
  document.querySelector('.columns').append(stage);
  document.body.classList.add('staged');
  run();
}
/** Asks who may play it and gives it to them. A conversation's earlier game can take the new version. */
async function publish(button, code, { chat, grade }) {
  const here = stage, title = titleOf(code);
  if (!broken || confirm(t('give.broken'))) {
    button.disabled = true;
    try {
      const [{ openAudienceDialog }, { games }] = await Promise.all([import('/shared/classroom-audience-dialog.mjs?v=20261226-1'), call(`/api/class-games?chat=${encodeURIComponent(chat || '-')}`)]);
      let given = null;
      await openAudienceDialog({
        title: t('give.title', { title }), confirmLabel: t('give.confirm'), language: document.documentElement.lang.startsWith('en') ? 'en-US' : 'zh-HK',
        rules: games[0]?.audience || (grade ? [{ classNames: [`P${grade}`], groupField: '', groupNames: [] }] : []),
        choices: games.length ? [...games.map(game => ({ value: game.id, label: t('give.replace', { title: game.title }) })), { value: '', label: t('give.new') }] : [],
        onConfirm: async (audience, replaces) => { given = (await call('/api/class-games', { method: 'POST', body: JSON.stringify({ code, title, audience, chat, replaces }) })).game; },
      });
      if (given && stage === here) {
        const note = here.querySelector('.given');
        note.hidden = false;
        note.innerHTML = `<span>${esc(t('give.done', { audience: audienceText(given), n: given.pupils }))}</span><a href="/class-games">${esc(t('give.manage'))}</a>`;
      } else if (given) toast(t('give.done', { audience: audienceText(given), n: given.pupils }));
    } catch (error) { toast(error.message, true); }
    button.disabled = false;
  }
}
const audienceText = game => (game.audience.length ? game.audience.map(rule => [...rule.classNames, ...rule.groupNames].join('、')).join(' / ') : t('give.everybody'));
addEventListener('keydown', event => { if (event.key === 'Escape' && !document.querySelector('dialog[open]')) closeGame(); });
