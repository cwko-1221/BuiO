// Work of several steps: its plan, what was done, and the PowerPoint, Word and Excel files it
// made, with a preview beside the conversation. A preview is only looked at: its frame runs nothing.
// A web presentation is played there instead, in a closed frame: no address, no network, no sign-in.
import { t, esc, $, call, stepsHtml, toast } from './core.js?v=20261226-1';

const DEEDS = /^(?:compute|slides|web|document|sheet|change|remember|check|skill\..+)$/;
const ICONS = { slides: 'chart', web: 'play', document: 'file', sheet: 'number' };
const PREVIEW = `*{box-sizing:border-box}body{margin:0;padding:16px;background:#f3efe6;color:#33291f;font:16px/1.6 "Noto Sans HK","PingFang HK","Microsoft JhengHei",sans-serif}
.slide{position:relative;aspect-ratio:16/9;margin:0 auto 14px;max-width:1100px;overflow:hidden;border:1px solid #ddd3c2;border-radius:6px;background:#fff;container-type:inline-size;line-height:1.25}.slide>*{position:absolute;margin:0}.slide p{display:flex;flex-direction:column}.slide p.middle{justify-content:center}.slide p.bottom{justify-content:flex-end}.slide p.dot>span{position:relative;padding-left:1.875cqw}.slide p.dot>span::before{content:"•";position:absolute;left:0}.slide svg{display:block;width:100%;height:100%}.slide table{border-collapse:collapse;table-layout:fixed}.slide td{padding:0 1cqw;border-bottom:1px solid #dfe5e2}.slide td.n{text-align:right}.slide tr.top{background:#0b7276;color:#fff;font-weight:700}.slide tr.hit{color:#b9432e;font-weight:700}
.paper{max-width:820px;margin:0 auto;padding:34px 38px;border:1px solid #ddd3c2;border-radius:6px;background:#fff;overflow-wrap:anywhere}.paper.wide{max-width:none;overflow-x:auto}.paper h1{margin:0 0 14px;font-size:1.4rem}.paper h2,.paper h3,.paper h4{margin:18px 0 6px;color:#0b7276;font-size:1.1rem}.paper table{width:100%;border-collapse:collapse}.paper td,.paper th{padding:6px 9px;border:1px solid #aab8b7;text-align:left}.paper th{background:#dfeeec}.paper p{margin:7px 0}.paper .li{display:flex;gap:10px}.paper .frac{display:inline-flex;flex-direction:column;vertical-align:middle;margin:0 3px;font-size:.88em;line-height:1.2;text-align:center}.paper .frac>span+span{border-top:1.5px solid}.paper .l1{margin-left:26px}.paper .write{height:34px;border-bottom:1px solid #7a8784}.paper hr{margin:26px -38px;border:0;border-top:2px dashed #cfc4b1}
@media(max-width:560px){body{padding:8px}.paper{padding:18px 16px}.paper hr{margin:20px -16px}}`;

const about = ({ kind, count, version }) => `${t(`file.${kind}`, { n: count })}${version > 1 ? `・${t('file.version', { n: version })}` : ''}`;
/** What stands above the words of an answer. */
export function workHtml({ steps = [], plan = [], coded }) {
  const looked = steps.filter(step => !DEEDS.test(step.name)), done = steps.filter(step => DEEDS.test(step.name));
  return `${plan.length ? `<ol class="plan" aria-label="${esc(t('plan.title'))}">${plan.map(item => `<li${item.done ? ' class="done"' : ''}><span>${esc(item.text)}</span>${item.done ? `<small>${esc(t('plan.done'))}</small>` : ''}</li>`).join('')}</ol>` : ''}${stepsHtml(looked, coded)}${done.length ? `<p class="steps"><span>${esc(t('did'))}</span>${done.map(({ name, who }) => `<b>${esc(t(`did.${name}`))}${who ? `<small>${esc(who)}</small>` : ''}</b>`).join('')}</p>` : ''}`;
}
/** The files of an answer, below its words. `newest`: the version each file has now; a card for an earlier one only says so. */
export const filesHtml = ({ files = [], check }, live = false, newest = {}) => `${files.map(file => (newest[file.id] > file.version ? `<div class="game file old"><i data-icon="${ICONS[file.kind] || 'file'}"></i><div><b>${esc(file.name)}</b><small>${esc(t('file.newer', { n: newest[file.id] }))}</small></div></div>` : `<div class="game file"><i data-icon="${ICONS[file.kind] || 'file'}"></i><div><b>${esc(file.name)}</b><small>${esc(about(file))}</small></div><span class="acts"><button type="button" class="quiet" data-file="${esc(file.id)}">${esc(t(file.kind === 'web' ? 'file.play' : 'file.open'))}</button>${live ? '' : `<a class="play" href="/api/ai-chat/files/${esc(file.id)}" download data-icon="download">${esc(t('file.get'))}</a>`}</span></div>`)).join('')}${check && !live ? `<p class="care" data-icon="warning">${esc(t('file.check'))}</p>` : ''}`;

let panel = null, shown = '';
export function closeFile() { if (!panel) return; panel.remove(); panel = null; shown = ''; document.body.classList.remove('staged'); }
export const openedFile = () => panel?.dataset.id || '';
/** `quiet`: a file still being worked on, whose preview is only brought up to date. */
export async function openFile(id, account, quiet = false) {
  let data;
  try { data = await call(`/api/ai-chat/files/${id}/preview`, {}, account); } catch (error) { if (!quiet) toast(error.message, true); return; }
  const { file, html } = data, key = `${id}/${file.version}`;
  if (panel && shown === key) return;
  if (!panel) {
    panel = document.createElement('aside');
    panel.className = 'stage';
    panel.innerHTML = `<header><h2></h2><a class="give" data-icon="download" download>${esc(t('file.get'))}</a><button type="button" class="quiet wider" aria-pressed="false">${esc(t('game.wide'))}</button><button type="button" class="quiet shut" data-icon="cross" aria-label="${esc(t('close'))}"></button></header><p class="given"></p><div class="broken problems" hidden></div><div class="floor"></div>`;
    const wider = panel.querySelector('.wider');
    wider.onclick = () => { const wide = panel.classList.toggle('wide'); wider.setAttribute('aria-pressed', String(wide)); wider.textContent = t(wide ? 'game.narrow' : 'game.wide'); };
    panel.querySelector('.shut').onclick = closeFile;
    document.querySelector('.columns').append(panel);
    document.body.classList.add('staged');
  }
  shown = key; panel.dataset.id = id; panel.setAttribute('aria-label', file.name);
  panel.querySelector('h2').textContent = file.name;
  panel.querySelector('.give').href = `/api/ai-chat/files/${id}`;
  panel.querySelector('.given').textContent = t(file.kind === 'web' ? 'file.playing' : 'file.preview', { about: about(file) });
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
}
addEventListener('keydown', event => { if (event.key === 'Escape' && !document.querySelector('dialog[open]')) closeFile(); });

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
