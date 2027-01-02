export const core = window.BuiHomeworkCore;
export const t = (key, vars) => window.BuiI18n.t(`oh.${key}`, vars);
export const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
export const lines = value => esc(value).replace(/\n/g, '<br>');
// The strand of a subject, such as 閱讀理解. 綜合 is left out of lists.
export const areaName = ({ subject, category }, always = false) => category && (always || category !== 'mixed') ? t(`area.${subject}.${category}`) : '';
export const media = id => `/api/online-homework/media/${id}`;
export const pick = (...args) => window.BuiI18n.pick(...args);

let account = '';
export const setAccount = id => { account = id; };
export async function api(path, { method = 'GET', body, timeout = 30000, keepalive = false } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(`/api/online-homework${path}`, { method, credentials: 'include', cache: 'no-store', signal: controller.signal, keepalive,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(account ? { 'X-BuiO-Account': account } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) throw Object.assign(new Error(data.message || t('failed')), { status: response.status, code: data.code, question: data.question });
    return data;
  } catch (error) {
    // Anything without a reply from the server is a connection problem.
    if (!error.status) throw Object.assign(new Error(t('offline')), { offline: true });
    throw error;
  } finally { clearTimeout(timer); }
}
let toastTimer;
export function toast(message, bad = false) {
  let node = document.querySelector('.toast');
  if (!node) { node = document.createElement('div'); node.className = 'toast'; node.setAttribute('role', 'status'); document.body.append(node); }
  node.textContent = message;
  node.classList.toggle('bad', bad);
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.hidden = true; }, bad ? 6000 : 2600);
}
export function showDate(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return pick(`${month}月${day}日（${'日一二三四五六'[weekday]}）`, `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][weekday]} ${day}/${month}`);
}

// Some kinds explain themselves when the teacher writes no question.
const ASKS = { dictation: 'dictationPrompt', word: 'wordPrompt', fix: 'fixPrompt', punct: 'punctPrompt' };
export function promptOf(question) {
  const prompt = question.prompt || (ASKS[question.type] ? t(ASKS[question.type]) : '');
  if (question.tool !== 'fraction' || /\d+\s*\/\s*\d+/.test(prompt) || !core.partsToColour(question)) return prompt;
  // The proportion is part of the question. Never display the number of sectors to select.
  const target = core.parseNumber(question.answer);
  return prompt + pick(' 要塗的分數為 ', ' Fraction to colour: ') + target.n + '/' + target.d;
}
export const NOTES = '*'; // Where a teacher's comments sit beside the marks.
export const photosHtml = ids => ids.length ? `<div class="photos">${ids.map((id, i) => `<a href="${media(id)}" target="_blank" rel="noopener"><img src="${media(id)}" alt="${esc(t('photoN', { n: i + 1 }))}" loading="lazy"></a>`).join('')}</div>` : '';
export const soundHtml = id => id ? `<audio class="sound" controls preload="none" src="${media(id)}" aria-label="${esc(t('spokenAnswer'))}"></audio>` : '';
