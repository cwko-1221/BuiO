// The app's frame on an iPad: a sidebar with every place, folded to a rail of icons where
// there is less room. It shows BuiOAppUI.nav and presses it; it keeps no list of its own.
// Drawn before the page itself, so that it is there from the first moment. Styles: pad.css.
(function () {
  'use strict';
  const UI = window.BuiOAppUI, { say, make, icon } = UI, root = document.documentElement;
  const FOLDED = 'buio:app:side', TOP = 'buio:app:side-top', RAIL = 5;
  const roomy = matchMedia('(min-width: 1000px)');
  const read = (store, key) => { try { return window[store].getItem(key); } catch { return null; } }, keep = (store, key, value) => { try { window[store].setItem(key, value); } catch { /* only for now */ } };
  // Modules that are not part of the app.
  const LEFT_OUT = (document.currentScript?.dataset.leftOut || '').split(' ');
  // Names too long for the rail.
  const SHORT = { 'multiplication-checklist': ['乘數表', 'Times Tables'], 'science-inquiry': ['探究閣', 'Science Inquiry'] };
  let coming = false; // the list is on its way
  let side = null, shade = null, over = null, drawn = '', from = null, asleep = [];

  const letter = name => [...name || ''][0] || '?';
  const tint = name => [...name || ''].reduce((sum, c) => sum + c.codePointAt(0), 0) % 5;
  function toggle() {
    if (over) { over(); return; }
    if (!roomy.matches) { slide(); return; }
    const fold = root.getAttribute('data-app-side') === 'full';
    root.setAttribute('data-app-moving', ''); // only now does it move; not when a page opens
    setTimeout(() => root.removeAttribute('data-app-moving'), 320);
    keep('localStorage', FOLDED, fold ? 'rail' : 'full');
    draw();
    side.querySelector('.pad-fold')?.focus({ preventScroll: true, focusVisible: !root.hasAttribute('data-app-touch') });
  }
  /** Upright the whole list comes over the page, until something is chosen. */
  function slide() {
    from = document.activeElement;
    const gone = () => {
      if (!over) return;
      over = null;
      root.removeAttribute('data-app-side-over');
      for (const node of asleep.splice(0)) node.inert = false;
      draw();
      if (from?.isConnected) from.focus?.({ preventScroll: true, focusVisible: !root.hasAttribute('data-app-touch') });
    };
    const shut = UI.back(gone);
    over = () => { gone(); shut(); };
    root.setAttribute('data-app-side-over', '');
    // What is under it cannot be reached; a window opened from the list can.
    asleep = [...document.body.children].filter(node => !node.inert);
    for (const node of asleep) node.inert = true;
    UI.settle();
    draw();
    side.querySelector('.pad-fold').focus({ preventScroll: true, focusVisible: !root.hasAttribute('data-app-touch') });
  }
  addEventListener('keydown', event => { if (event.key === 'Escape' && over) { event.preventDefault(); over(); } });

  function entry(item, active, whole) {
    const brief = !whole && SHORT[item.id], node = make('button', 'pad-item'), words = make('span', 'pad-name', brief ? say(...brief) : item.title);
    if (brief) node.setAttribute('aria-label', item.title);
    node.type = 'button';
    node.dataset.id = item.id;
    node.append(icon(item.icon), words);
    if (item.badge) { const count = make('b', 'pad-badge', item.badge > 99 ? '99+' : String(item.badge)); node.append(count); node.setAttribute('aria-label', `${item.title}${say('，', ', ')}${item.badge}`); }
    if (item.id === active) node.setAttribute('aria-current', 'page');
    // Asked first while something is not saved, as by every way out (guard()).
    else node.setAttribute('data-app-leave', '');
    node.addEventListener('click', () => { over?.(); UI.nav.open(item.id); });
    return node;
  }
  function account(person) {
    const node = make('button', 'pad-person'), face = make('span', 'pad-face', letter(person.name || person.id)), words = make('span', 'pad-name', person.name || person.id);
    node.type = 'button';
    face.dataset.tint = tint(person.name || person.id);
    if (person.name) words.append(make('small', '', person.id));
    node.setAttribute('aria-label', say('我的帳戶：', 'My account: ') + (person.name || person.id));
    node.append(face, words);
    node.addEventListener('click', () => UI.menu(say('我的帳戶', 'My account'), [
      { text: say('設定', 'Settings'), icon: 'gear', act: () => void UI.leave(() => { over?.(); UI.nav.open('settings'); }) },
      { text: say('登出', 'Sign out'), icon: 'logout', danger: true, act: () => void out() },
    ]));
    return node;
  }
  async function out() {
    if (!await UI.leave(() => {})) return;
    if (!await UI.ask({ title: say('要登出嗎？', 'Sign out?'), text: say('下次使用要再輸入帳號和密碼。', 'You will need your ID and password next time.'), yes: say('登出', 'Sign out'), danger: true })) return;
    over?.();
    const own = document.querySelector('#app #logoutBtn');
    if (own) { own.click(); return; }
    try { if (!(await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })).ok) throw 0; } catch { UI.toast(say('未能登出，請檢查網絡後再試。', 'Could not sign out. Check the connection and try again.')); return; }
    UI.nav.set(null);
    location.replace('/');
  }

  let sized = null;
  /** The present place in sight, clear of the fade at the bottom of the list. */
  function reveal(list) {
    const at = list.querySelector('[aria-current]');
    if (!at) return;
    const box = list.getBoundingClientRect(), own = at.getBoundingClientRect(), under = own.bottom + 26 - box.bottom, above = box.top + 4 - own.top;
    if (under > 0) list.scrollTop += under; else if (above > 0) list.scrollTop -= above;
  }
  function draw() {
    const data = UI.nav.data() || (coming ? { role: '', items: [], active: '' } : null), show = Boolean(UI.isPad() && (data?.items?.length || coming) && !root.hasAttribute('data-app-play') && !root.hasAttribute('data-app-dark') && !root.hasAttribute('data-home-login'));
    if (!show) { over?.(); if (root.hasAttribute('data-app-side')) { root.removeAttribute('data-app-side'); UI.refresh(); } if (side) side.hidden = shade.hidden = true; return; }
    const state = roomy.matches && read('localStorage', FOLDED) !== 'rail' ? 'full' : 'rail', whole = state === 'full' || Boolean(over);
    if (over && roomy.matches) { over(); return; }
    if (root.getAttribute('data-app-side') !== state) { root.setAttribute('data-app-side', state); UI.refresh(); }
    if (!side) {
      side = make('nav', 'pad-side');
      shade = make('div', 'pad-shade');
      shade.addEventListener('click', () => over?.());
      // Beside the body, not in it: the pages draw their body anew as they like.
      root.insertBefore(side, document.body || null);
      side.after(shade);
      side.addEventListener('scroll', event => { if (event.target.matches?.('.pad-list')) keep('sessionStorage', TOP, String(event.target.scrollTop)); }, { capture: true, passive: true });
    }
    side.hidden = shade.hidden = false;
    side.setAttribute('aria-label', say('主選單', 'Main menu'));
    const now = JSON.stringify([data, whole, root.lang, roomy.matches]);
    if (now === drawn) return;
    drawn = now;
    const top = side.querySelector('.pad-list')?.scrollTop ?? Number(read('sessionStorage', TOP)) ?? 0, on = document.activeElement?.closest?.('.pad-side') && document.activeElement.dataset.id;
    const fold = make('button', 'pad-fold'), head = make('header', 'pad-head'), list = make('div', 'pad-list'), foot = make('footer', 'pad-foot');
    fold.type = 'button';
    fold.setAttribute('aria-label', whole ? say('收起選單', 'Fold the menu') : say('展開選單', 'Open the menu'));
    fold.setAttribute('aria-expanded', String(whole));
    fold.append(make('i'));
    fold.addEventListener('click', toggle);
    if (whole) head.append(make('strong', '', say('杯澳學習平台', 'Bui O Learning')));
    head.append(fold);
    const tabs = data.items.filter(item => item.view && item.id !== 'settings'), settings = data.items.find(item => item.id === 'settings');
    list.append(...tabs.map(item => entry(item, data.active, whole)));
    let used = [];
    if (!whole) {
      // The rail has the last few modules, always in the order of the list, so that they stay put.
      let last = [];
      try { last = JSON.parse(read('localStorage', 'buio:app:recent:' + data.role)) || []; } catch { /* none yet */ }
      last = [...new Set([data.active, ...last])].filter(id => data.items.some(item => item.id === id && !item.view)).slice(0, RAIL);
      used = data.items.filter(item => last.includes(item.id));
    }
    let group = '';
    for (const item of whole ? data.items.filter(item => !item.view) : used) {
      if (whole && item.group !== group) list.append(make('h2', '', group = item.group));
      else if (!whole && !group) { group = '-'; list.append(make('hr')); }
      list.append(entry(item, data.active, whole));
    }
    foot.append(...[settings && entry(settings, data.active, whole), data.person?.id && account(data.person)].filter(Boolean));
    side.classList.toggle('is-whole', whole);
    side.replaceChildren(head, list, foot);
    list.scrollTop = top;
    reveal(list);
    // Also when the list becomes shorter later: the edges of the screen are told after the first drawing.
    sized?.disconnect();
    sized = new ResizeObserver(() => reveal(list));
    sized.observe(list);
    if (on) side.querySelector(`[data-id="${on}"]`)?.focus({ preventScroll: true });
  }
  addEventListener('buio-app-nav', draw);
  roomy.addEventListener('change', draw);
  new MutationObserver(draw).observe(root, { attributes: true, attributeFilter: ['data-app-pad', 'data-app-play', 'data-app-dark', 'data-home-login', 'lang'] });
  draw();
  // A page opened directly (a reminder, a link) before home has been: the same list, from the
  // same sources as home's, with the place one is at. A page the list does not offer this
  // account is on it while one is there.
  async function complete() {
    const at = UI.nav.at(), kept = UI.nav.data(), read = url => fetch(url, { credentials: 'include' }).then(reply => reply.json());
    if (UI.section === 'home' || !UI.isPad() || kept?.items.some(item => item.id === at)) return;
    coming = !kept; draw();
    try {
      const { student } = await read('/api/auth/me');
      if (!student?.id) return;
      const role = student.role === 'teacher' ? 'teacher' : 'student';
      const [{ ALL_MODULES }, { I18N }, open, homework] = await Promise.all([import('/src/config.js'), import('/src/i18n.js'), read('/api/classroom/sessions').catch(() => ({})), role === 'teacher' ? { canAccess: true } : read('/api/homework/meta').catch(() => ({}))]);
      const some = url => role === 'teacher' ? {} : read(url).catch(() => ({}));
      const closed = new Set([...LEFT_OUT, ...open.hiddenModules || []]), names = I18N[say('zh-HK', 'en-US')];
      const has = id => !closed.has(id) && (id !== 'homework' || homework.canAccess) && (id !== 'ai-chat' || role === 'teacher' || open.aiChat?.open);
      const modules = ALL_MODULES.filter(module => module.id === at || !module.disabled && module.roleAccess.includes(role) && has(module.id)).map(module => ({ id: module.id, title: names[module.name] || module.name }));
      const fill = badges => UI.nav.fill({ role, person: { id: student.id, name: student.name || '' }, modules, badges });
      const early = { whiteboard: role === 'teacher' ? 0 : [open.whiteboards, open.buzzers].flat().filter(Boolean).length, 'ai-chat': open.aiChat?.waiting || 0 };
      fill(early);
      // The numbers of home, a moment after the list.
      const [paper, online] = await Promise.all([!closed.has('homework') ? some('/api/homework/pending') : {}, has('online-homework') ? some('/api/online-homework/mine') : {}]);
      fill({ ...early, homework: new Set((paper.pending || []).map(one => [one.date, one.subject || one.subjectName, one.homework].join('|').toLowerCase())).size, 'online-homework': (online.homeworks || []).filter(row => row.state !== 'submitted').length });
    } catch { /* the arrow back is still there */ } finally { coming = false; draw(); }
  }
  void complete();
})();
