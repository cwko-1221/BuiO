// The questions before a new presentation is made, as a card to tap through. Everything may be left
// to the AI, so one press is enough; what is chosen goes back as the teacher's next message.
import { t, esc } from './core.js?v=20261226-1';
import { artModels, chosenArt, chooseArt } from './models.js?v=20261227-16';

const LOOKS = ['daisy', 'paper', 'pixel', 'capsule', 'grove', 'bold', 'sticky', 'stripes', 'window', 'block', 'cobalt', 'night', 'poster', 'tablet'];
const GAMES = ['quiz', 'cards', 'match', 'sort', 'order', 'fill', 'timer', 'wheel'], ONLY_WEB = ['style', 'pictures', 'brush', 'games'];
export const BRUSHES = ['film', 'story', 'real', 'flat', 'anime', 'clay', 'paper', 'pencil', 'ink'];   // drawing.js
let mine = null;   // { key, format, pages, style, pictures, brush, grade, games, more }: the choices so far, kept while the conversation is drawn anew

const format = ask => ask.format || mine.format;
const shown = ask => ask.questions.filter(name => !(format(ask) === 'ppt' && ONLY_WEB.includes(name)) && !(name === 'brush' && mine.pictures === 'none'));
const chip = (name, value, label, on, type = 'radio') => `<label class="chip"><input type="${type}" name="ask-${name}" value="${esc(value)}"${on ? ' checked' : ''}><span>${label}</span></label>`;
const group = (name, inside, extra = '') => `<fieldset class="q q-${name}"><legend>${esc(t(`ask.${name}`))}</legend><div class="chips">${inside}</div>${extra}</fieldset>`;
/** About how many pictures there will be, for the neurons beside the choice. */
const many = () => { const pages = Number(mine.pages) || 12; return mine.pictures === 'all' ? Math.round(pages * 0.7) : Math.max(3, Math.round(pages / 4)); };
const PARTS = {
  format: () => ['web', 'ppt'].map(value => chip('format', value, `<b>${esc(t(`ask.format.${value}`))}</b><small>${esc(t(`ask.format.${value}.about`))}</small>`, mine.format === value)).join(''),
  pages: () => `${['', '8', '12', '16', '20', '30'].map(value => chip('pages', value, esc(value ? t('ask.about', { n: value }) : t('ask.auto')), mine.pages === value)).join('')}<label class="other"><span>${esc(t('ask.pages.other'))}</span><input type="number" min="3" max="40" inputmode="numeric" data-ask="pages" value="${esc(['', '8', '12', '16', '20', '30'].includes(mine.pages) ? '' : mine.pages)}"></label>`,
  style: () => [chip('style', '', `<i class="any" data-icon="magic"></i>${esc(t('ask.auto'))}`, !mine.style), ...LOOKS.map(look => chip('style', look, `<img src="/ai-chat/css/looks/${look}.webp" alt="" width="160" height="90" loading="lazy">${esc(t(`look.${look}`))}`, mine.style === look))].join(''),
  pictures: () => ['none', 'some', 'all'].map(value => chip('pictures', value, esc(t(`ask.pictures.${value}`)), mine.pictures === value)).join(''),
  brush: () => ['', ...BRUSHES].map(value => chip('brush', value, `<b>${esc(t(value ? `brush.${value}` : 'brush.auto'))}</b><small>${esc(t(value ? `brush.${value}.about` : 'brush.auto.about'))}</small>`, mine.brush === value)).join(''),
  grade: () => ['', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'staff', 'parents'].map(value => chip('grade', value, esc(t(value ? `ask.for.${value}` : 'ask.auto')), mine.grade === value)).join(''),
  games: () => GAMES.map(value => chip('games', value, esc(t(`ask.games.${value}`)), mine.games.includes(value), 'checkbox')).join(''),
};
const models = () => (!artModels().length ? '' : `<p class="with">${esc(t('art.model'))}</p><div class="chips who">${artModels().map(item => chip('drawer', item.id, `${esc(item.name)}<small>${esc(t('ask.use', { n: Math.round(many() * item.neurons / 10) * 10, many: many() }))}</small>`, chosenArt() === item.id)).join('')}</div>`);

/** The card below the last answer. `key`: which conversation the choices belong to. */
export function askHtml(ask, key) {
  if (mine?.key !== key) mine = { key, format: ask.format || 'web', pages: '', style: '', pictures: ask.questions.includes('pictures') ? 'none' : 'some', brush: '', grade: '', games: [], more: '' };
  return `<form class="asking">${shown(ask).map(name => group(name, PARTS[name](), name === 'brush' ? models() : name === 'pictures' && mine.pictures !== 'none' ? `<p>${esc(t('ask.pictures.note'))}</p>` : name === 'games' ? `<p>${esc(t('ask.games.note'))}</p>` : '')).join('')}
    <label class="q more"><b>${esc(t('ask.more'))}</b><textarea rows="2" maxlength="600" data-ask="more" placeholder="${esc(t('ask.more.hint'))}">${esc(mine.more)}</textarea></label>
    <div class="begin"><button type="button" class="quiet" data-ask-free>${esc(t('ask.free'))}</button><button type="submit" class="give" data-icon="play">${esc(t('ask.start'))}</button></div></form>`;
}
/** The choices as the teacher's message, and as the server checks them. */
function answer(ask, free) {
  const asked = shown(ask), kind = format(ask), wish = { format: kind }, said = [t(`ask.format.${kind}`)];
  if (!free) {
    if (asked.includes('pages') && Number(mine.pages)) { wish.pages = Math.min(40, Math.max(3, Math.round(Number(mine.pages)))); said.push(t('ask.about', { n: wish.pages })); }
    if (asked.includes('style') && mine.style) { wish.style = mine.style; said.push(t(`look.${mine.style}`)); }
    if (asked.includes('pictures')) { wish.pictures = mine.pictures; said.push(t(`ask.pictures.${mine.pictures}.said`)); }
    if (asked.includes('brush') && mine.brush) { wish.brush = mine.brush; said.push(t('brush.said', { name: t(`brush.${mine.brush}`) })); }
    if (asked.includes('grade') && mine.grade) { wish.grade = mine.grade; said.push(t(`ask.for.${mine.grade}`)); }
    if (asked.includes('games') && mine.games.length) { wish.games = mine.games; said.push(mine.games.map(name => t(`ask.games.${name}`)).join(t('ask.and'))); }
  } else said.push(t('ask.free.said'));
  const more = mine.more.trim();
  return { text: said.join('・') + (more ? `\n${more}` : ''), wish };
}
/** Listens for the card inside `talk`. `asking()`: the questions now open, or null; `send(text, wish)`: the teacher is ready. */
export function setAsking(talk, asking, send) {
  const redraw = (ask, form) => { const at = document.activeElement?.closest?.('.asking') && document.activeElement, name = at?.name, value = at?.value, scroll = form.querySelector('.q-style .chips')?.scrollLeft || 0; form.outerHTML = askHtml(ask, mine.key); const next = talk.querySelector('.asking'), strip = next.querySelector('.q-style .chips'); if (strip) strip.scrollLeft = scroll; if (name) [...next.querySelectorAll('input')].find(input => input.name === name && input.value === value)?.focus({ preventScroll: true }); };
  talk.addEventListener('change', event => {
    const input = event.target, form = input.closest('.asking'), ask = asking();
    if (!form || !ask || !input.name?.startsWith('ask-')) return;
    const name = input.name.slice(4);
    if (name === 'drawer') { chooseArt(input.value); return; }
    if (name === 'games') { mine.games = GAMES.filter(game => (game === input.value ? input.checked : mine.games.includes(game))); return; }
    mine[name] = input.value;
    if (name === 'pages') form.querySelector('[data-ask="pages"]').value = '';
    // These change what else is asked, or what it would use.
    if (name === 'format' || name === 'pictures' || (name === 'pages' && mine.pictures !== 'none')) redraw(ask, form);
  });
  talk.addEventListener('input', event => {
    const name = event.target.dataset?.ask;
    if (!name || !mine) return;
    mine[name] = event.target.value;
    if (name === 'pages') for (const input of event.target.closest('.asking').querySelectorAll('[name="ask-pages"]')) input.checked = !mine.pages && !input.value;
  });
  const done = free => { const ask = asking(); if (!ask || !mine) return; const { text, wish } = answer(ask, free); mine = null; send(text, wish); };
  talk.addEventListener('submit', event => { if (event.target.matches('.asking')) { event.preventDefault(); done(false); } });
  talk.addEventListener('click', event => { if (event.target.closest('[data-ask-free]')) done(true); });
}
