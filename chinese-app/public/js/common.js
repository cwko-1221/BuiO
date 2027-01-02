// Shared helpers across all Chinese-module pages. Wrapped in an IIFE so only
// window.ChineseApp leaks into the global scope — pages destructure freely
// without colliding with these declarations.
(function () {
  'use strict';

  const t = window.BuiI18n.t;

  const API = '/api/chinese';

  async function api(path, opts = {}) {
    const isForm = opts.body instanceof FormData;
    const headers = { Accept: 'application/json', ...(opts.headers || {}) };
    if (opts.body && !isForm) headers['Content-Type'] = 'application/json';
    const res = await (window.BuiReliable?.request || fetch)(path, {
      credentials: 'same-origin',
      method: opts.method || 'GET',
      body: opts.body && !isForm ? JSON.stringify(opts.body) : opts.body,
      headers,
    });
    if (!res.ok) {
      let msg;
      try { msg = (await res.json()).message; } catch { msg = res.statusText; }
      const err = new Error(msg || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    if (res.headers.get('content-type')?.includes('application/json')) return res.json();
    return res;
  }

  async function getMe() {
    try { const me = (await api('/api/auth/me')).student; window.BuiReliable?.remember(me.id); window.BuiReliable?.resume().catch(() => {}); return me; }
    catch (error) { if ([401, 403].includes(error.status)) return null; throw error; }
  }

  async function logout() {
    await window.BuiReliable?.clear();
    try { await api('/api/auth/logout', { method: 'POST' }); } catch {}
    window.location.href = '/';
  }

  function toast(message, type = '') {
    if (window.BuiLoading?.notify(message)) return;
    let el = document.querySelector('.toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.className = `toast show ${type}`;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.classList.remove('show'); }, 2400);
  }

  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') node.className = v;
      else if (k === 'style') Object.assign(node.style, v);
      else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) node.setAttribute(k, v);
    }
    // A row that can be pressed is a button for the keyboard and for VoiceOver too.
    if (typeof attrs.onclick === 'function' && (tag === 'div' || tag === 'li')) {
      if (!attrs.role) node.setAttribute('role', 'button');
      node.tabIndex = 0;
      node.addEventListener('keydown', event => {
        if (event.target !== node || (event.key !== 'Enter' && event.key !== ' ')) return;
        event.preventDefault();
        node.click();
      });
    }
    for (const c of children.flat()) {
      if (c == null || c === false) continue;
      node.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    }
    return node;
  }

  // ISO-style dates read the same in both languages, so only the chrome
  // around them needs translating.
  function fmtDate(s) {
    if (!s) return '';
    const d = new Date(s);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }

  function renderTopbar({ title, user, backUrl = '/' }) {
    return el('header', { class: 'topbar' },
      el('button', { class: 'btn-back', onclick: () => location.href = backUrl }, t('c.back')),
      el('h1', {}, title),
      user ? el('span', { class: 'user' }, t('c.userTag', { name: user.name, role: t(user.role === 'teacher' ? 'c.roleTeacher' : 'c.roleStudent') })) : null,
    );
  }

  async function ensureAuth(requireRole) {
    const me = await getMe();
    if (!me) { window.location.href = '/'; return null; }
    if (requireRole && me.role !== requireRole) {
      if (me.role === 'teacher') window.location.href = '/chinese/teacher';
      else window.location.href = '/chinese/student';
      return null;
    }
    return me;
  }

  window.ChineseApp = { api, API, getMe, logout, toast, el, fmtDate, renderTopbar, ensureAuth };
})();
