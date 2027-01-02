// Work of several steps: its plan, what was done, and the PowerPoint, Word and Excel files it
// made, with a preview beside the conversation. A preview is only looked at: its frame runs nothing.
// A web presentation is played there instead, in a closed frame: no address, no network, no sign-in.
import { t, esc, $, call, stepsHtml, toast } from './core.js?v=20261226-1';
import { shrink, badge } from './pictures.js?v=20261227-9';
import { drawPicture } from './draw.js?v=20261227-16';
import { artModels } from './models.js?v=20261227-16';

const DEEDS = /^(?:compute|draw|slides|web|document|sheet|change|remember|check|skill\..+)$/;
const ICONS = { slides: 'chart', web: 'play', document: 'file', sheet: 'number' };
const PREVIEW = `*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;padding:16px;background:#f3efe6;color:#33291f;font:16px/1.6 "Noto Sans HK","PingFang HK","Microsoft JhengHei",sans-serif}
.slide{position:relative;aspect-ratio:16/9;margin:0 auto 14px;max-width:1100px;overflow:hidden;border:1px solid #ddd3c2;border-radius:6px;background:#fff;container-type:inline-size;line-height:1.25}.slide>*{position:absolute;margin:0}.slide p{display:flex;flex-direction:column}.slide p.middle{justify-content:center}.slide p.bottom{justify-content:flex-end}.slide p.dot>span{position:relative;padding-left:1.875cqw}.slide p.dot>span::before{content:"•";position:absolute;left:0}.slide svg{display:block;width:100%;height:100%}.slide table{border-collapse:collapse;table-layout:fixed}.slide td{padding:0 1cqw;border-bottom:1px solid #dfe5e2}.slide td.n{text-align:right}.slide tr.top{background:#0b7276;color:#fff;font-weight:700}.slide tr.hit{color:#b9432e;font-weight:700}
.paper{max-width:820px;margin:0 auto;padding:34px 38px;border:1px solid #ddd3c2;border-radius:6px;background:#fff;overflow-wrap:anywhere}.paper.wide{max-width:none;overflow-x:auto}.paper.landscape{max-width:1080px}.paper h1{margin:0 0 10px;font-size:1.4rem;color:#0a4a50}.paper .doc-head{margin:0 0 10px;color:#5c6b78;font-size:.82rem;text-align:right}.paper .doc-sub{margin:0 0 14px;color:#5c6b78;font-size:.95rem}.paper .doc-foot{margin:20px 0 0;padding-top:8px;border-top:1px solid #e7e1d4;color:#5c6b78;font-size:.82rem;text-align:center}.paper h2,.paper h3,.paper h4{margin:18px 0 6px;color:#0b7276;font-size:1.1rem}.paper h4{color:#22303c;font-size:1rem}.paper table{width:100%;border-collapse:collapse;margin:8px 0 12px}.paper td,.paper th{padding:6px 9px;border:1px solid #aab8b7;text-align:left;vertical-align:middle}.paper th{background:#dfeeec}.paper .doc-table.b-none td,.paper .doc-table.b-none th{border:0}.paper .doc-table.b-horiz td,.paper .doc-table.b-horiz th{border-left:0;border-right:0}.paper p{margin:7px 0}.paper .muted{color:#5c6b78}.paper .sz-small{font-size:.88rem}.paper .sz-large{font-size:1.16rem}.paper code{padding:1px 4px;border-radius:4px;background:#eef4f2;font-family:Consolas,Menlo,monospace;font-size:.92em}.paper .li{display:flex;gap:10px}.paper .frac{display:inline-flex;flex-direction:column;vertical-align:middle;margin:0 3px;font-size:.88em;line-height:1.2;text-align:center}.paper .frac>span+span{border-top:1.5px solid}.paper .l1{margin-left:26px}.paper .write{height:34px;border-bottom:1px solid #7a8784}.paper hr{margin:26px -38px;border:0;border-top:2px dashed #cfc4b1}
.paper .doc-info{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px 18px;margin:4px 0 14px;padding:6px 0 10px;border-bottom:1px solid #d5dddc;font-size:.95rem}
.paper .doc-callout{margin:10px 0 12px;padding:10px 14px;border-left:4px solid #0b6e72;border-radius:0 6px 6px 0;background:#eef4f2}.paper .doc-callout.tone-tip{border-left-color:#7a9e3b;background:#f3f7ec}.paper .doc-callout.tone-warn{border-left-color:#d9622b;background:#fdf2ec}.paper .doc-callout.tone-plain{border-left-color:#8c9a99;background:#f6f8f7}.paper .doc-callout .callout-title{margin:0 0 4px;font-weight:700;color:#0a4a50}.paper .doc-callout ul{margin:4px 0 0;padding-left:1.3em}
.paper .box-prompt{margin:8px 0 4px}.paper .box-label{margin:8px 0 3px;color:#5c6b78;font-size:.85rem}.paper .doc-box{margin:4px 0 12px;padding:8px 12px;border:1.5px solid #64747a;border-radius:4px;background:#fff}.paper .doc-box.border-dashed{border-style:dashed}.paper .doc-box.border-double{border:3px double #64747a}.paper .doc-box .box-tag{color:#5c6b78;font-size:.82rem;margin-bottom:4px}.paper .doc-box .box-line{height:30px;border-bottom:1px solid #a4b0af}.paper .doc-box .box-text{white-space:pre-wrap}
.paper .doc-sqgrid{width:auto;margin:4px 0 12px;border:1.5px solid #64747a}.paper .doc-sqgrid.dashed{border-style:dashed}.paper .doc-sqgrid td{width:34px;height:34px;padding:2px;border:1px solid #c5d0cf;text-align:center;vertical-align:middle}.paper .doc-sqgrid.writing td{border-style:dashed}
.paper .doc-choices{display:grid;grid-template-columns:repeat(var(--cols,2),minmax(0,1fr));gap:6px 14px;margin:6px 0 10px;padding-left:16px}
.paper .doc-grid{display:grid;gap:12px 18px;margin:8px 0 14px}.paper .doc-grid.bordered{gap:0;border-top:1px solid #92a3a2;border-left:1px solid #92a3a2}.paper .doc-grid.bordered .doc-cell{padding:10px 12px;border-right:1px solid #92a3a2;border-bottom:1px solid #92a3a2}.paper .doc-cell>:first-child{margin-top:0}.paper .doc-cell>:last-child{margin-bottom:0}
.paper .doc-div{display:flex;align-items:center;gap:10px;margin:16px 0;color:#5c6b78;font-size:.85rem}.paper .doc-div::before,.paper .doc-div::after{content:"";flex:1;border-bottom:1px solid #9aa7a6}.paper .doc-div.dashed::before,.paper .doc-div.dashed::after{border-bottom-style:dashed}
.paper .doc-fig{margin:10px auto;max-width:340px;text-align:center}.paper .doc-fig svg{display:block;width:100%;height:auto;margin:0 auto}.paper .doc-fig figcaption{margin-top:4px;color:#5c6b78;font-size:.88rem}
@media(max-width:560px){body{padding:8px}.paper{padding:18px 16px}.paper hr{margin:20px -16px}.paper .doc-grid{gap:10px 10px}.paper .doc-sqgrid td{width:28px;height:28px}}`;

const about = ({ kind, count, version }) => `${t(`file.${kind}`, { n: count })}${version > 1 ? `・${t('file.version', { n: version })}` : ''}`;
/** What stands above the words of an answer. */
export function workHtml({ steps = [], plan = [], coded }) {
  const looked = steps.filter(step => !DEEDS.test(step.name)), done = steps.filter(step => DEEDS.test(step.name));
  return `${plan.length ? `<ol class="plan" aria-label="${esc(t('plan.title'))}">${plan.map(item => `<li${item.done ? ' class="done"' : ''}><span>${esc(item.text)}</span>${item.done ? `<small>${esc(t('plan.done'))}</small>` : ''}</li>`).join('')}</ol>` : ''}${stepsHtml(looked, coded)}${done.length ? `<p class="steps"><span>${esc(t('did'))}</span>${done.map(({ name, who }) => `<b>${esc(t(`did.${name}`))}${who ? `<small>${esc(who)}</small>` : ''}</b>`).join('')}</p>` : ''}`;
}
/** The files of an answer, below its words. `newest`: the version each file has now; a card for an earlier one only says so. */
export const filesHtml = ({ files = [], check }, live = false, newest = {}) => `${files.map(file => (newest[file.id] > file.version ? `<div class="game file old"><i data-icon="${ICONS[file.kind] || 'file'}"></i><div><b>${esc(file.name)}</b><small>${esc(t('file.newer', { n: newest[file.id] }))}</small></div></div>` : `<div class="game file"><i data-icon="${ICONS[file.kind] || 'file'}"></i><div><b>${esc(file.name)}</b><small>${esc(about(file))}</small></div><span class="acts"><button type="button" class="quiet" data-file="${esc(file.id)}">${esc(t(file.kind === 'web' ? 'file.play' : 'file.open'))}</button>${live ? '' : `<a class="play" href="/api/ai-chat/files/${esc(file.id)}" download data-icon="download">${esc(t('file.get'))}</a>`}</span></div>`)).join('')}${check && !live ? `<p class="care" data-icon="warning">${esc(t('file.check'))}</p>` : ''}`;

let panel = null, shown = '', deck = null, told = () => {};
/** What the page does when a teacher has changed a file by hand. */
export const onFile = fn => { told = fn; };
const leave = () => !deck?.changes.size || confirm(t('deck.lose'));
export function closeFile() { if (!panel) return; deck = null; panel.remove(); panel = null; shown = ''; document.body.classList.remove('staged'); }
export const openedFile = () => panel?.dataset.id || '';
/** `quiet`: a file still being worked on, whose preview is only brought up to date. */
export async function openFile(id, account, quiet = false) {
  // Words being changed are not swept away by a file that comes in by itself.
  if (quiet ? deck?.mode : !leave()) return;
  await show(id, account, quiet);
}
async function show(id, account, quiet, at = 0, mode = '') {
  let data;
  try { data = await call(`/api/ai-chat/files/${id}/preview`, {}, account); } catch (error) { if (!quiet) toast(error.message, true); return; }
  const { file, html } = data, key = `${id}/${file.version}`;
  if (panel && shown === key && !deck?.mode) return;
  if (!panel) {
    panel = document.createElement('aside');
    panel.className = 'stage';
    panel.innerHTML = `<header><h2></h2><a class="give" data-icon="download" download>${esc(t('file.get'))}</a><button type="button" class="quiet wider" aria-pressed="false">${esc(t('game.wide'))}</button><button type="button" class="quiet shut" data-icon="cross" aria-label="${esc(t('close'))}"></button></header><p class="given"></p><div class="deck" hidden></div><div class="broken problems" hidden></div><div class="floor"></div>`;
    const wider = panel.querySelector('.wider');
    wider.onclick = () => { const wide = panel.classList.toggle('wide'); wider.setAttribute('aria-pressed', String(wide)); wider.textContent = t(wide ? 'game.narrow' : 'game.wide'); };
    panel.querySelector('.shut').onclick = () => { if (leave()) closeFile(); };
    document.querySelector('.columns').append(panel);
    document.body.classList.add('staged');
  }
  shown = key; panel.dataset.id = id; panel.setAttribute('aria-label', file.name);
  panel.querySelector('h2').textContent = file.name;
  panel.querySelector('.give').href = `/api/ai-chat/files/${id}`;
  panel.querySelector('.given').textContent = t(file.kind === 'web' ? 'file.playing' : 'file.preview', { about: about(file) }) + (file.drawn?.length ? ` ${t('art.check', { n: file.drawn.length })}` : '');
  const wrong = panel.querySelector('.problems');
  wrong.hidden = !file.problems.length;
  wrong.innerHTML = file.problems.length ? `<b>${esc(t('file.check'))}</b><ul>${file.problems.map(problem => `<li>${esc(problem)}</li>`).join('')}</ul>` : '';
  // What a frame may do is settled before anything is put in it.
  const frame = document.createElement('iframe'), plays = file.kind === 'web';
  frame.setAttribute('sandbox', plays ? 'allow-scripts' : ''); frame.setAttribute('referrerpolicy', 'no-referrer');
  if (plays) { frame.setAttribute('allow', 'fullscreen'); frame.allowFullscreen = true; frame.onload = () => { if (!quiet) frame.focus(); }; }
  frame.title = file.name;
  frame.srcdoc = plays ? html : `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>${PREVIEW}</style>${html}`;
  panel.querySelector('.floor').replaceChildren(frame);
  deck = plays && file.slides ? { file, account, frame, mode, at, kind: '', changes: new Map(), busy: false } : null;
  bar();
}
addEventListener('keydown', event => { if (event.key === 'Escape' && !document.querySelector('dialog[open]') && leave()) closeFile(); });

// ---------------------------------------------------------------- a web presentation changed by hand
const PICTURED = ['cover', 'section', 'points', 'picture', 'quiz', 'fill'];   // kinds of slide with room for one
const LOOKS = ['daisy', 'paper', 'pixel', 'capsule', 'grove', 'bold', 'sticky', 'stripes', 'window', 'block', 'cobalt', 'night', 'poster', 'tablet'];
const tell = message => deck?.frame.contentWindow?.postMessage(message, '*');
/** The buttons above the slides, which are different while words are changed or a look is chosen. */
function bar() {
  const place = panel.querySelector('.deck'), button = (does, key, icon, main) => `<button type="button" class="${main ? 'give' : 'quiet'}" data-deck="${does}" data-icon="${icon}"${deck.busy ? ' disabled' : ''}>${esc(t(key))}</button>`;
  place.hidden = !deck;
  if (!deck) return;
  const { mode, file, at } = deck, has = Boolean(file.slides[at]?.picture);
  place.innerHTML = mode === 'edit' ? `<p>${esc(t('deck.how'))}</p>${button('picture', has ? 'deck.swap' : 'deck.picture', 'image')}${artModels().length ? button('draw', 'art.title', 'magic') : ''}${has ? button('away', 'deck.away', 'trash') : ''}${button('logo', file.logo ? 'deck.unlogo' : 'deck.logo', 'image')}${button('cancel', 'deck.cancel', 'cross')}${button('save', 'deck.save', 'check', true)}`
    : mode === 'looks' ? `<p>${esc(t('deck.pick'))}</p>${button('cancel', 'deck.back', 'redo')}` : `${button('edit', 'deck.edit', 'pencil')}${button('looks', 'deck.looks', 'magic')}`;
  panel.querySelector('.given').hidden = Boolean(mode);
  place.onclick = event => { const does = event.target.closest('[data-deck]')?.dataset.deck; if (does) void act[does](); };
}
/** A file from this device, or null when none is chosen. */
const choose = () => new Promise(resolve => { const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/*'; input.onchange = () => resolve(input.files[0] || null); input.oncancel = () => resolve(null); input.click(); });
/** Words still in their box are counted before anything is put away. */
const finish = () => new Promise(resolve => { deck.finished = resolve; tell({ deck: 'finish' }); setTimeout(resolve, 600); });
/** Puts the changes away and shows the new version; `mode`: what goes on after it. */
async function keep(more, mode = '') {
  const mine = deck;
  if (!mine || mine.busy) return;
  if (mine.mode === 'edit') await finish();
  const changes = [...mine.changes.values()];
  if (!changes.length && !more) { await show(mine.file.id, mine.account, true, mine.at); return; }
  mine.busy = true; bar(); toast(t('deck.saving'));
  try {
    const { file, at } = await call(`/api/ai-chat/files/${mine.file.id}/edit`, { method: 'POST', body: JSON.stringify({ version: mine.file.version, changes, ...more }) }, mine.account);
    told(file);
    if (deck !== mine) return;
    mine.changes.clear(); mine.mode = '';
    await show(file.id, mine.account, true, at ?? mine.at, mode);
    toast(t('deck.saved'));
  } catch (error) { toast(error.message, true); mine.busy = false; if (deck === mine) bar(); }
}
const act = {
  edit() { deck.mode = 'edit'; tell({ deck: 'edit', slides: deck.file.slides }); bar(); },
  async looks() {
    const mine = deck;
    mine.busy = true; bar();
    try {
      const { html } = await call(`/api/ai-chat/files/${mine.file.id}/looks`, {}, mine.account);
      if (deck !== mine) return;
      const frame = document.createElement('iframe');
      frame.setAttribute('sandbox', 'allow-scripts'); frame.setAttribute('referrerpolicy', 'no-referrer'); frame.title = t('deck.looks'); frame.srcdoc = html;
      mine.frame.replaceWith(frame); mine.frame = frame; mine.mode = 'looks';
    } catch (error) { toast(error.message, true); }
    mine.busy = false; if (deck === mine) bar();
  },
  async cancel() { if (!leave()) return; const { file, account, at } = deck; deck.changes.clear(); await show(file.id, account, true, at); },
  save: () => keep(),
  async picture() { const slide = deck.at, file = await choose(); if (!file || !deck) return; try { await keep({ picture: { slide, data: await shrink(file) } }, 'edit'); } catch (error) { toast(error.message, true); } },
  async draw() {
    const mine = deck, slide = mine.at;
    await finish();
    if (deck !== mine) return;
    const picture = await drawPicture({ id: mine.file.id, slide, changes: [...mine.changes.values()], account: mine.account, room: PICTURED.includes(mine.file.slides[slide]?.layout), brush: mine.file.brush });
    if (picture && deck === mine) await keep({ picture: { slide, data: picture, drawn: true } }, 'edit');
  },
  away: () => keep({ picture: { slide: deck.at, data: '' } }, 'edit'),
  async logo() { if (deck.file.logo) { await keep({ logo: '' }, 'edit'); return; } const file = await choose(); if (!file || !deck) return; try { await keep({ logo: await badge(file) }, 'edit'); } catch (error) { toast(error.message, true); } },
};
// Only the frame now shown is listened to, and what it says is only ever words for the server to check.
addEventListener('message', event => {
  const said = event.data;
  if (!deck || event.source !== deck.frame.contentWindow || !said || typeof said !== 'object') return;
  if (said.deck === 'ready') { if (deck.mode === 'looks') tell({ deck: 'names', names: Object.fromEntries(LOOKS.map(look => [look, t(`look.${look}`)])) }); else { if (deck.at) tell({ deck: 'go', n: deck.at }); if (deck.mode === 'edit') tell({ deck: 'edit', slides: deck.file.slides }); } deck.ready = true; }
  else if (said.deck === 'at' && deck.mode !== 'looks' && deck.ready && Number.isInteger(said.n)) { if (deck.at !== said.n) { deck.at = said.n; if (deck.mode === 'edit' && !deck.busy) bar(); } }
  else if (said.deck === 'change' && deck.mode === 'edit') deck.changes.set(`${said.slide} ${said.at}`, { slide: Number(said.slide), at: String(said.at), value: String(said.value) });
  else if (said.deck === 'finished') deck.finished?.();
  else if (said.deck === 'style' && deck.mode === 'looks' && LOOKS.includes(said.style)) void keep({ style: said.style });
});

// ---------------------------------------------------------------- what the teacher asked to have remembered
export function setNotes(account) {
  const button = $('notes');
  button.hidden = false;
  button.onclick = async () => {
    let notes;
    try { ({ notes } = await call('/api/ai-chat/notes', {}, account)); } catch (error) { toast(error.message, true); return; }
    const box = document.createElement('dialog');
    box.className = 'remembered';
    const draw = () => { box.innerHTML = `<h2>${esc(t('notes.title'))}</h2><p>${esc(t(notes.length ? 'notes.about' : 'notes.none'))}</p><ul>${notes.map((note, i) => `<li><span>${esc(note)}</span><button type="button" class="quiet" data-note="${i}" data-icon="trash" aria-label="${esc(t('notes.remove'))}：${esc(note)}"></button></li>`).join('')}</ul><button type="button" class="quiet" data-shut>${esc(t('close'))}</button>`; };
    draw();
    box.onclick = async event => {
      if (event.target === box || event.target.closest('[data-shut]')) { box.close(); return; }
      const remove = event.target.closest('[data-note]');
      if (!remove) return;
      remove.disabled = true;
      try { ({ notes } = await call('/api/ai-chat/notes/remove', { method: 'POST', body: JSON.stringify({ note: notes[remove.dataset.note] }) }, account)); } catch (error) { toast(error.message, true); }
      draw();
    };
    box.onclose = () => { box.remove(); button.focus(); };
    document.body.append(box);
    box.showModal();
  };
}
