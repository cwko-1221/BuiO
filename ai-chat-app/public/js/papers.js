// Word, PDF, Excel and PowerPoint files to go with a question. The server reads each one and gives
// back its words; the page holds them until the question is sent.
import { t, esc, call } from './core.js?v=20261226-1';

export const PAPERS = 3;
const LARGE = 10 * 1024 * 1024, ICONS = { word: 'file', pdf: 'file', sheet: 'number', slides: 'chart' }, LONG = 12000;
export const isPaper = file => /\.(?:docx?|pdf|xlsx?|pptx?)$/i.test(file.name) || /pdf|officedocument|msword|ms-excel|ms-powerpoint/.test(file.type);
/** A file as { name, kind, count, cut, text, bare, pictures }. */
export async function readPaper(file, account, signal) {
  if (file.size > LARGE) throw new Error(t('error.PAPER_BIG'));
  const { paper } = await call('/api/ai-chat/papers', { method: 'POST', body: file, signal, headers: { 'Content-Type': 'application/octet-stream' } }, account);
  return { ...paper, name: file.name };
}
const about = ({ kind, count, size, text }) => t(`paper.${kind}`, { n: count, size: (size ?? text.length).toLocaleString() });
const card = (paper, more = '') => `<span class="paperCard"><i data-icon="${ICONS[paper.kind] || 'file'}"></i><span><b>${esc(paper.name)}</b><small>${paper.reading ? `<span class="busy">${esc(t('paper.reading'))}</span>` : esc(about(paper))}</small></span>${more}</span>`;
/** Those of a question that was sent. */
export const papersHtml = (papers = []) => (papers.length ? `<span class="papers">${papers.map(paper => card(paper)).join('')}</span>` : '');
/** Those waiting above the box, with what the teacher should know about each. */
export function waitingHtml(papers) {
  if (!papers.length) return '';
  const ready = papers.filter(paper => !paper.reading), notes = ready.flatMap(({ name, cut, bare = [], pictures }) => [cut && t('paper.cut', { name }), bare.length && t('paper.bare', { name, n: bare.slice(0, 8).join('、') + (bare.length > 8 ? '…' : '') }), pictures && t('paper.pictures', { name })].filter(Boolean));
  if (ready.reduce((sum, paper) => sum + paper.text.length, 0) > LONG) notes.push(t('paper.long'));
  return `<div class="papers">${papers.map((paper, i) => card(paper, `<button type="button" class="drop" data-shed="${i}" data-icon="cross" aria-label="${esc(t('paper.remove'))}：${esc(paper.name)}"></button>`)).join('')}</div><p>${esc(t('paper.note'))}</p>${notes.map(note => `<p class="warn">${esc(note)}</p>`).join('')}`;
}
