// Shared by the chat page and the administrator's rules page.
export const t = (key, vars) => window.BuiI18n.t(`ac.${key}`, vars);
export const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
export const $ = id => document.getElementById(id);
export const problemText = (code, vars) => { const key = `error.${code}`, words = t(key, vars); return words === `ac.${key}` ? '' : words; };

export async function call(path, options = {}, account = '') {
  let response;
  try {
    response = await fetch(path, { credentials: 'include', cache: 'no-store', ...options,
      headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(account ? { 'X-BuiO-Account': account } : {}), ...options.headers } });
  } catch { throw new Error(t('offline')); }
  if (response.status === 401) throw new Error(t('signIn'));
  if (options.stream && response.ok) return response;
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.success) throw Object.assign(new Error(problemText(data.code, data) || data.message || t('error.FAILED')), data);
  return data;
}
let toastTimer;
export function toast(message, bad = false) {
  let node = document.querySelector('.toast');
  if (!node) { node = document.createElement('div'); node.className = 'toast'; node.setAttribute('role', 'status'); document.body.append(node); }
  node.textContent = message; node.classList.toggle('bad', bad); node.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { node.hidden = true; }, bad ? 6000 : 2600);
}

// What was looked up for an answer, so that a teacher can see where it comes from.
export function stepsHtml(steps, coded) {
  if (!steps?.length) return '';
  return `<p class="steps"><span>${esc(t('looked'))}</span>${steps.map(({ name, who }) => `<b>${esc(t(`tool.${name}`))}${who ? `<small>${esc(who)}</small>` : ''}</b>`).join('')}${coded ? `<em data-icon="lock">${esc(t('coded'))}</em>` : ''}</p>`;
}
export const thinking = key => `<p class="thinking"><span></span><span></span><span></span>${esc(t(key))}</p>`;

/** The server's stream, one event at a time. */
export async function* events(response) {
  const decoder = new TextDecoder();
  let left = '';
  const take = function* (rows) { for (const row of rows) if (row.startsWith('data:')) { try { yield JSON.parse(row.slice(5)); } catch { /* half a line */ } } };
  if (!response.body?.getReader) { yield* take((await response.text()).split('\n')); return; }
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    left += decoder.decode(value, { stream: true });
    const rows = left.split('\n');
    left = rows.pop();
    yield* take(rows);
  }
  yield* take([left]);
}
