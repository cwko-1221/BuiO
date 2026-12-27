// The web pages an answer rests on: its [1] becomes a link, and they are listed below it.
import { t, esc } from './core.js?v=20261226-1';

const safe = (sources = []) => sources.filter(({ url }) => /^https?:\/\//i.test(url));
const link = ({ url, title }, words, extra = '') => `<a ${extra}href="${esc(url)}" target="_blank" rel="noopener noreferrer"${words === title ? '' : ` title="${esc(title)}" aria-label="${esc(t('sources.open', { title }))}"`}>${esc(words)}</a>`;
const host = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };

/** `html`: an answer already made safe. Marks in code and in other links are left alone. */
export function cite(html, sources) {
  const byNumber = new Map(safe(sources).map(source => [source.n, source]));
  if (!byNumber.size) return html;
  let inside = 0;
  return html.split(/(<[^>]*>)/).map((part, i) => {
    if (i % 2) { if (/^<(?:a|code|pre)\b/i.test(part)) inside++; else if (/^<\/(?:a|code|pre)>/i.test(part)) inside--; return part; }
    return inside ? part : part.replace(/\s?\[(\d{1,2}(?:\s*[,，、]\s*\d{1,2})*)\]/g, (whole, list) => {
      const found = list.split(/\D+/).map(Number);
      return found.every(n => byNumber.has(n)) ? found.map(n => link(byNumber.get(n), `[${n}]`, 'class="ref" ')).join('') : whole;
    });
  }).join('');
}
export const sourcesHtml = ({ sources }) => (safe(sources).length ? `<section class="sources"><h3>${esc(t('sources.title'))}</h3><ol>${safe(sources).map(source => `<li value="${Number(source.n)}">${link(source, source.title)}<small>${esc(host(source.url))}</small></li>`).join('')}</ol><p>${esc(t('sources.note'))}</p></section>` : '');
/** The same list for Word and for plain text. */
export const sourcesCopy = sources => (safe(sources).length ? { html: `<p><b>${esc(t('sources.title'))}</b></p>${safe(sources).map(source => `<p>[${Number(source.n)}] ${link(source, source.title)}</p>`).join('')}`, text: `\n\n${t('sources.title')}\n${safe(sources).map(({ n, title, url }) => `[${n}] ${title} ${url}`).join('\n')}` } : { html: '', text: '' });
