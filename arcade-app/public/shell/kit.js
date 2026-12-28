// Small things every arcade page uses: words, elements, pictures cut from atlases, saved games.
export const english = window.BuiI18n?.lang === 'en-US';
/** L('中文', 'English') or L(['中文', 'English']) */
export const L = (zh, en) => (Array.isArray(zh) ? zh[english ? 1 : 0] : english ? en : zh);
export const server = message => window.BuiI18n?.server?.(message) ?? message;
export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
export const time = seconds => `${Math.floor(Math.max(0, Math.ceil(seconds)) / 60)}:${String(Math.max(0, Math.ceil(seconds)) % 60).padStart(2, '0')}`;
export function element(html) { const box = document.createElement('template'); box.innerHTML = html.trim(); return box.content.firstElementChild; }
/** Runs fn when a button is pressed, also with a second finger while the first one is steering: browsers send no click for that one. */
export function press(button, fn, on = 'pointerdown') {
  let held = null, handled = false;
  button.addEventListener('pointerdown', e => { if (e.button) return; held = e.pointerId; handled = on === 'pointerdown'; if (handled && !button.disabled) fn(e); });
  if (on === 'pointerup') button.addEventListener('pointerup', e => { if (e.pointerId !== held || button.disabled) return; const r = button.getBoundingClientRect(); held = null; if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return; handled = true; fn(e); });
  button.addEventListener('click', e => { if (e.detail && handled) { handled = false; return; } handled = false; if (!button.disabled) fn(e); });
}
export function uuid() { if (crypto.randomUUID) return crypto.randomUUID(); const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; const h = [...b].map(x => x.toString(16).padStart(2, '0')).join(''); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; }

const params = new URLSearchParams(location.search);
export const preview = location.pathname.endsWith('/preview');
/** A light picture for weak graphics; the pupil never has to choose it. ?graphics=lite forces it. */
export const lite = params.get('graphics') === 'lite' || (() => {
  if (params.get('graphics') === 'full') return false;
  try { const gl = document.createElement('canvas').getContext('webgl'), info = gl?.getExtension('WEBGL_debug_renderer_info'), name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : ''; gl?.getExtension('WEBGL_lose_context')?.loseContext(); return !gl || /swiftshader|llvmpipe|basic render|software/i.test(name); } catch { return true; }
})();

export const store = {
  get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* A full or blocked store only means no resuming. */ } },
  drop(key) { try { localStorage.removeItem(key); } catch { /* nothing kept */ } },
};

// ------------------------------------------------------------------ pictures
const atlases = new Map();
async function fetched(url, kind, tries = 3) {
  for (let i = 0; ; i++) try {
    const response = await fetch(url); if (!response.ok) throw new Error(`${response.status} ${url}`);
    return await response[kind]();
  } catch (error) { if (i + 1 >= tries) throw error; await wait(500 * (i + 1)); }
}
export const json = url => { if (!atlases.has(url)) atlases.set(url, fetched(url, 'json').catch(error => { atlases.delete(url); throw error; })); return atlases.get(url); };
/** One picture sheet, fetched and decoded once: { image, frames, url }. */
export function atlas(base) {
  if (!atlases.has(base)) atlases.set(base, (async () => {
    const [data, blob] = await Promise.all([fetched(base + '.json', 'json'), fetched(base + '.webp', 'blob')]), image = new Image(); image.src = URL.createObjectURL(blob); await image.decode();
    const sheet = { image, data, frames: data.frames, size: data.meta.size, url: image.src }; ready.set(base, sheet); return sheet;
  })().catch(error => { atlases.delete(base); throw error; }));
  return atlases.get(base);
}
const ready = new Map();
export const sheet = base => ready.get(base);
/** A sprite as an element, `size` pixels across its longer side. The sheet must already be loaded. */
export function icon(base, name, size = 48, extra = '') {
  const from = ready.get(base), frame = from?.frames[name]; if (!frame) return `<i class="pic" style="width:${size}px;height:${size}px"></i>`;
  const { frame: f, sourceSize: s, spriteSourceSize: o } = frame, k = size / Math.max(s.w, s.h);
  return `<i class="pic ${extra}" style="width:${(s.w * k).toFixed(1)}px;height:${(s.h * k).toFixed(1)}px"><i style="left:${(o.x * k).toFixed(2)}px;top:${(o.y * k).toFixed(2)}px;width:${(f.w * k).toFixed(2)}px;height:${(f.h * k).toFixed(2)}px;background:url(${from.url}) ${(-f.x * k).toFixed(2)}px ${(-f.y * k).toFixed(2)}px/${(from.size.w * k).toFixed(2)}px auto"></i></i>`;
}

// ------------------------------------------------------------------ line icons, drawn once
const PATHS = { sound: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11', mute: 'M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6', full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', back: 'M19 12H5M11 6l-6 6 6 6', close: 'M6 6l12 12M18 6L6 18', check: 'M5 13l4 4L19 7', lock: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5z', clock: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a6.5 6.5 0 0 1 3.5 6', star: 'M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.4 6.4 20.4l1.1-6.3L3 9.7l6.2-.9z', plus: 'M12 5v14M5 12h14', arrow: 'M5 12h14M13 6l6 6-6 6', up: 'M12 19V5M6 11l6-6 6 6', heart: 'M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z', bolt: 'M13 3L5 14h6l-1 7 8-11h-6z' };
export const line = (name, filled) => `<svg class="line${filled ? ' fill' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;
