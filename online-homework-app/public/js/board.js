// Pictures that questions are asked on. Every place is a percentage of the picture,
// so it stays on the same spot whatever the size of the screen.
import { core, t, esc, media } from './common.js';

export const boardHtml = (question, inside, attributes = '') => `<div class="board" ${attributes}><img src="${media(question.image)}" alt="" draggable="false">${inside}</div>`;
export const boxStyle = area => `left:${area.x}%;top:${area.y}%;width:${area.w}%;height:${area.h}%`;
export const areasHtml = question => question.areas.map(area => `<i class="area" style="${boxStyle(area)}"></i>`).join('');
export const pinHtml = ([x, y], state = '', attributes = '') => `<button type="button" class="pin ${state}" style="left:${x}%;top:${y}%" ${attributes}></button>`;
// A number marks the exact place. Its name sits under it, or above near the bottom
// edge, and leans inwards at the sides so that it never leaves the picture. When the
// names would cover each other they go in a numbered list under the picture instead.
const above = label => label.y > 78, listed = new Set();
export const namesHtml = (question, slot) => `<div class="board names ${listed.has(question.id) ? 'listed' : ''}" data-names="${esc(JSON.stringify([question.id, question.labels.map(({ x, y }) => ({ x, y })), widest(core.labelWords(question))]))}">
  <div class="canvas"><img src="${media(question.image)}" alt="" draggable="false">${question.labels.map((label, i) => `<i class="dot" style="left:${label.x}%;top:${label.y}%">${i + 1}</i>`).join('')}</div>${question.labels.map((label, i) => {
    const { inside, state = '', attributes = '' } = slot(i);
    return `<div class="slot onpicture ${state}" data-n="${i + 1}" style="left:${label.x}%;top:${label.y}%;transform:translate(-${label.x}%,${above(label) ? 'calc(-100% - 14px)' : '14px'})" ${attributes}>${inside}</div>`; }).join('')}</div>`;
const widest = words => Math.max(...words.map(word => [...word].reduce((sum, char) => sum + (char > '\u00ff' ? 16 : 9), 24)));
function fit(board) {
  const { clientWidth: width, clientHeight: height } = board.querySelector('.canvas');
  if (!width || height < 40) return;
  const [id, labels, text] = JSON.parse(board.dataset.names);
  const w = Math.min(width * 0.38, Math.max(64, text)), h = 20 * Math.ceil(text / w) + 22;
  const boxes = labels.map(label => { const x = label.x / 100 * width, y = label.y / 100 * height; return { x, y, left: x - w * label.x / 100, top: above(label) ? y - 14 - h : y + 14 }; });
  const crowded = boxes.some((a, i) => boxes.some((b, j) => i !== j && ((Math.abs(a.left - b.left) < w && Math.abs(a.top - b.top) < h)
    || (b.x > a.left - 12 && b.x < a.left + w + 12 && b.y > a.top - 12 && b.y < a.top + h + 12))));
  if (crowded) listed.add(id); else listed.delete(id);
  board.classList.toggle('listed', crowded);
}
document.addEventListener('load', event => { const board = event.target.closest?.('[data-names]'); if (board) fit(board); }, true);
addEventListener('resize', () => document.querySelectorAll('[data-names]').forEach(fit));

// The picture with the right places, and one pupil's answer when there is one.
export function answerBoard(question, value) {
  if (!question.image) return '';
  if (question.type === 'spot') {
    const right = value ? core.partsRight(question, value) : [];
    return boardHtml(question, areasHtml(question) + (value || []).map((point, i) => point ? pinHtml(point, right[i] ? 'right' : 'wrong', 'disabled') : '').join(''));
  }
  if (question.type !== 'label') return '';
  const right = value ? core.partsRight(question, value) : [], words = core.labelWords(question);
  return namesHtml(question, i => ({ inside: esc(value ? words[value[i]] ?? '—' : question.labels[i].text), state: value ? right[i] ? 'right' : 'wrong' : 'right' }));
}
// Options that are pictures, each with its letter.
export const optionPictures = question => question.images?.some(Boolean) ? `<div class="optionstrip">${question.images.map((id, i) => id ? `<figure><img src="${media(id)}" alt="${esc(question.options[i] || t('optionN', { n: 'ABCDEF'[i] }))}"><figcaption>${'ABCDEF'[i]}</figcaption></figure>` : '').join('')}</div>` : '';
