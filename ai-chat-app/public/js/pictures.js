// Pictures to go with a question: made smaller on the device, with a pen to cover names.
import { t, esc } from './core.js?v=20261226-1';

const SIDE = 1600;
const draw = (image, scale = 1) => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#fff'; pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
};
const load = src => new Promise((resolve, reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error(t('photo.bad'))); image.src = src; });
// iPads keep the memory of a canvas that is only dropped.
const finish = canvas => { const url = canvas.toDataURL('image/jpeg', 0.82); canvas.width = canvas.height = 0; if (url.length < 100) throw new Error(t('photo.bad')); return url; };

/** A chosen file as a JPEG data address, the right way up and no larger than needed. */
export async function shrink(file) {
  const url = URL.createObjectURL(file);
  try { const image = await load(url); return finish(draw(image, Math.min(1, SIDE / Math.max(image.naturalWidth, image.naturalHeight)))); } finally { URL.revokeObjectURL(url); }
}

/** A badge keeps what is clear in it, so it stays a PNG. */
export async function badge(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = await load(url), scale = Math.min(1, 600 / Math.max(image.naturalWidth || 600, image.naturalHeight || 600)), canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round((image.naturalWidth || 600) * scale)); canvas.height = Math.max(1, Math.round((image.naturalHeight || 600) * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const out = canvas.toDataURL('image/png'); canvas.width = canvas.height = 0;
    if (out.length < 100) throw new Error(t('photo.bad'));
    return out;
  } finally { URL.revokeObjectURL(url); }
}

function sheet(label, inside) {
  const node = document.createElement('div'), from = document.activeElement;
  node.className = 'cover'; node.setAttribute('role', 'dialog'); node.setAttribute('aria-modal', 'true'); node.setAttribute('aria-label', label);
  node.innerHTML = inside;
  document.body.append(node);
  return { node, close() { node.remove(); from?.focus?.(); } };
}
/** The picture as large as it fits. */
export function view(src) {
  const { node, close } = sheet(t('photo.view'), `<header><span></span><button type="button" class="quiet" data-icon="cross">${esc(t('close'))}</button></header><div class="paper"><img src="${esc(src)}" alt=""></div>`);
  const key = event => { if (event.key === 'Escape') done(); };
  const done = () => { removeEventListener('keydown', key); close(); };
  addEventListener('keydown', key);
  node.addEventListener('click', event => { if (!event.target.closest('img')) done(); });
  node.querySelector('button').focus();
}
/** Black boxes drawn over names. Resolves to the new picture, or null when left as it was. */
export async function cover(src) {
  const image = await load(src);
  return new Promise(resolve => {
    const { node, close } = sheet(t('photo.cover'), `<header><p>${esc(t('photo.coverNote'))}</p><button type="button" class="quiet" data-do="undo" data-icon="redo" disabled>${esc(t('photo.undo'))}</button><button type="button" class="quiet" data-do="cancel">${esc(t('photo.cancel'))}</button><button type="button" class="new" data-do="done">${esc(t('photo.done'))}</button></header><div class="paper"></div>`);
    const canvas = draw(image), pen = canvas.getContext('2d'), boxes = [], undo = node.querySelector('[data-do="undo"]');
    let now = null;
    node.querySelector('.paper').append(canvas);
    const paint = () => {
      pen.drawImage(image, 0, 0, canvas.width, canvas.height);
      pen.fillStyle = '#111';
      for (const [x, y, w, h] of now ? [...boxes, now] : boxes) pen.fillRect(x, y, w, h);
      undo.disabled = !boxes.length;
    };
    const at = event => { const box = canvas.getBoundingClientRect(); return [(event.clientX - box.left) * canvas.width / box.width, (event.clientY - box.top) * canvas.height / box.height]; };
    let from = null;
    canvas.addEventListener('pointerdown', event => { event.preventDefault(); from = at(event); try { canvas.setPointerCapture(event.pointerId); } catch { /* it has gone */ } });
    canvas.addEventListener('pointermove', event => { if (!from) return; const [x, y] = at(event); now = [Math.min(from[0], x), Math.min(from[1], y), Math.abs(x - from[0]), Math.abs(y - from[1])]; paint(); });
    const lift = () => { if (now && now[2] > 4 && now[3] > 4) boxes.push(now.map(Math.round)); from = now = null; paint(); };
    canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
    const key = event => { if (event.key === 'Escape') end(false); };
    const end = keep => { removeEventListener('keydown', key); now = null; paint(); const result = keep && boxes.length ? finish(canvas) : null; close(); resolve(result); };
    addEventListener('keydown', key);
    node.querySelector('header').addEventListener('click', event => { const what = event.target.closest('[data-do]')?.dataset.do; if (what === 'undo') { boxes.pop(); paint(); } else if (what) end(what === 'done'); });
    node.querySelector('[data-do="done"]').focus();
  });
}
