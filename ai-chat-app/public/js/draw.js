// A picture for one slide, drawn by the AI: the platform suggests what to draw, the teacher
// changes the words, chooses the model, and takes the picture only when it is right.
import { t, esc, call } from './core.js?v=20261226-1';
import { BRUSHES } from './asking.js?v=20261227-16';
import { artModels, chosenArt, chooseArt } from './models.js?v=20261227-16';

const last = new Map();   // the look chosen before for each file
/** `ask`: { id, slide, changes, account, room (the slide has a place for a picture), brush (how the pictures of this file look) }. Resolves to the picture, or '' when it is left. */
export const drawPicture = ({ id, slide, changes, account, room, brush = '' }) => new Promise(resolve => {
  const box = document.createElement('dialog'), from = document.activeElement;
  box.className = 'remembered drawing'; box.setAttribute('aria-label', t('art.title'));
  box.innerHTML = `<h2>${esc(t('art.title'))}</h2>
    <label class="say"><b>${esc(t('art.what'))}</b><textarea rows="4" maxlength="300"></textarea></label>
    <label class="brush"><b>${esc(t('ask.brush'))}</b><select>${['', ...BRUSHES].map(value => `<option value="${value}"${value === (last.get(id) ?? brush) ? ' selected' : ''}>${esc(t(value ? `brush.${value}` : 'brush.auto'))}${esc(t('brush.dash'))}${esc(t(value ? `brush.${value}.about` : 'brush.auto.about'))}</option>`).join('')}</select></label>
    <fieldset class="arts"><legend>${esc(t('art.model'))}</legend>${artModels().map(item => `<label class="pick"><input type="radio" name="drawer" value="${esc(item.id)}"${item.id === chosenArt() ? ' checked' : ''}><span><b>${esc(item.name)}</b><small>${esc(t('art.each', { n: item.neurons }))}</small><small>${esc(t(`art.${item.id}`))}</small></span></label>`).join('')}</fieldset>
    <div class="made" hidden><img alt="${esc(t('art.made'))}"></div>
    <div class="row"><p class="how" role="status"></p><button type="button" class="quiet" data-art="leave">${esc(t('deck.cancel'))}</button><button type="button" class="quiet" data-art="draw" data-icon="magic"></button><button type="button" class="give" data-art="take" data-icon="check" hidden>${esc(t('art.take'))}</button></div>`;
  const words = box.querySelector('textarea'), made = box.querySelector('.made'), how = box.querySelector('.how'), again = box.querySelector('[data-art="draw"]'), take = box.querySelector('[data-art="take"]');
  let picture = '', busy = false, open = true;
  const say = (text, wrong = false) => { how.textContent = text; how.classList.toggle('warn', wrong); };
  const ready = () => {
    const item = artModels().find(one => one.id === chosenArt()) || artModels()[0];
    again.textContent = t(picture ? 'art.again' : 'art.draw', { n: item.neurons });
    again.className = picture ? 'quiet' : 'give';
    again.disabled = busy || !words.value.trim(); take.hidden = !picture; take.disabled = busy;
    box.setAttribute('aria-busy', String(busy));
  };
  const ask = body => call(`/api/ai-chat/files/${id}/draw`, { method: 'POST', body: JSON.stringify({ slide, changes, ...body }) }, account);
  async function draw() {
    busy = true; ready(); say(t('art.drawing'));
    try { const { picture: drawn } = await ask({ description: words.value, model: chosenArt(), brush: box.querySelector('select').value }); if (!open) return; picture = drawn; made.querySelector('img').src = picture; made.hidden = false; say(t('art.look')); await made.querySelector('img').decode().catch(() => {}); box.scrollTop = box.scrollHeight; } catch (error) { if (open) say(error.message, true); }
    dispatchEvent(new Event('ai-used'));
    busy = false; if (open) { ready(); if (picture) take.focus({ preventScroll: true }); }
  }
  box.addEventListener('click', event => {
    const does = event.target.closest('[data-art]')?.dataset.art;
    if (does === 'leave') { picture = ''; box.close(); } else if (does === 'take') box.close('take'); else if (does === 'draw') void draw();
  });
  box.addEventListener('input', event => { if (event.target.tagName === 'SELECT') last.set(id, event.target.value); if (event.target.name === 'drawer') chooseArt(event.target.value); ready(); });
  box.onclose = () => { open = false; box.remove(); from?.focus?.(); resolve(box.returnValue === 'take' ? picture : ''); };
  document.body.append(box); box.showModal();
  void (async () => {
    words.placeholder = t('art.thinking'); busy = true; ready(); say('');
    try { const { description } = await ask({}); if (open && !words.value.trim()) words.value = description; } catch (error) { if (open) say(`${error.message} ${t('art.own')}`, true); }
    if (!open) return;
    words.placeholder = t('art.own'); busy = false; ready();
    if (!how.textContent) say(t(room ? 'art.note' : 'art.after'));
  })();
});
