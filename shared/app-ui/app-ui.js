// The app's phone layout, added to every page by shared/app-client.cjs and to no page
// of the website. It works on what the pages already show, so a module needs no
// second version: drop-down lists open as a sheet from the bottom, sections become a
// tab bar at the bottom, and tables become cards. Styles are in app-ui.css.
(function () {
  'use strict';
  if (window.BuiOAppUI) return;
  const root = document.documentElement;
  // A phone, upright or on its side, or an iPad's window as narrow as one. Wider windows keep the
  // website's own layout, except in the sections named in PAD (shared/app-client.cjs): those have
  // the phone's parts there as well, in the iPad's frame (pad.css, pad.js).
  const small = matchMedia('(max-width: 640px), (max-height: 480px) and (max-width: 960px)');
  const padded = document.currentScript?.hasAttribute('data-pad');
  const phone = { get matches() { return small.matches || padded; } }, isPad = () => padded && !small.matches;
  // The pages name their language on <html lang> only once they are read to the end. A module's
  // own file runs before that, so the language is taken here from where shared/i18n.js takes it.
  const languageOf = () => {
    const known = value => typeof value === 'string' && /^(?:en|zh)/i.test(value) ? (/^en/i.test(value) ? 'en-US' : 'zh-HK') : '';
    const from = [() => window.BuiI18n?.lang, () => new URLSearchParams(location.search).get('lang'), () => decodeURIComponent(/(?:^|;\s*)buiLang=([^;]+)/.exec(document.cookie)?.[1] || ''), () => JSON.parse(localStorage.getItem('buiSettings') || '{}')?.language];
    for (const read of from) try { const found = known(read()); if (found) return found; } catch { /* the next place */ }
    return '';
  };
  const english = () => root.lang.toLowerCase().startsWith('en');
  { const wanted = languageOf(); if (wanted && english() !== (wanted === 'en-US')) root.lang = wanted; }
  const say = (zh, en) => english() ? en : zh;
  // Named by the server (shared/app-client.cjs), which also adds modules/<name>.css and .js.
  const section = document.currentScript?.dataset.section || 'home', chooserAt = document.currentScript?.dataset.audience;
  const SIDE = { full: 264, rail: 84 };
  function size() {
    root.toggleAttribute('data-app-phone', phone.matches);
    root.toggleAttribute('data-app-pad', isPad());
    root.toggleAttribute('data-app-wide', !small.matches); // room for windows in the middle and at their button
    root.toggleAttribute('data-app-two', isPad() && root.clientWidth - (SIDE[root.getAttribute('data-app-side')] || 0) >= 640); // a list with its detail beside it
  }
  root.setAttribute('data-app-ui', section);
  root.setAttribute('data-app-path', location.pathname.replace(/\/$/, '') || '/');
  size();
  small.addEventListener('change', () => { size(); refresh(); });
  addEventListener('resize', () => { if (isPad()) refresh(); });

  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  // ---------------------------------------------------------------- touch, keyboard and pages
  // Rings around what is chosen are for keyboards. iOS also needs a touch listener before :active works.
  root.setAttribute('data-app-touch', '');
  addEventListener('pointerdown', () => root.setAttribute('data-app-touch', ''), { capture: true, passive: true });
  addEventListener('touchstart', () => {}, { passive: true });
  addEventListener('keydown', event => { if (event.key === 'Tab' || /^Arrow/.test(event.key) && !typing(event.target)) root.removeAttribute('data-app-touch'); }, true);
  // A window that closes gives the focus back to the button that opened it: kept for readers, without a ring.
  document.addEventListener('close', event => {
    const node = document.activeElement;
    if (event.target.tagName !== 'DIALOG' || !root.hasAttribute('data-app-touch') || !node || node === document.body || typing(node)) return;
    node.blur();
    node.focus({ preventScroll: true, focusVisible: false });
  }, true);

  // The app makes the page shorter while its keyboard is open. The bar at the bottom steps
  // aside, so that it does not ride up over the field being filled in.
  const typing = node => node instanceof Element && (node.isContentEditable || node.matches('textarea, input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"], [type="submit"], [type="reset"], [type="file"], [type="color"], [type="date"], [type="time"], [type="month"])')) && !node.readOnly && !node.disabled;
  let resting = 0;
  document.addEventListener('focusin', event => {
    if (!typing(event.target)) return;
    clearTimeout(resting);
    root.setAttribute('data-app-keyboard', '');
    const field = event.target;
    if (phone.matches) setTimeout(() => {
      const box = field.getBoundingClientRect();
      if (document.activeElement === field && box.height < 200 && box.bottom > innerHeight - 12) field.scrollIntoView({ block: 'center' });
    }, 340);
  });
  document.addEventListener('focusout', () => { clearTimeout(resting); resting = setTimeout(() => { if (!typing(document.activeElement)) root.removeAttribute('data-app-keyboard'); }, 80); });
  // Going home slides the other way.
  const homeward = to => { try { return new URL(to, location.href).pathname === '/'; } catch { return false; } };
  // A page left before it has finished sliding in is no fault.
  const quiet = move => { for (const part of ['ready', 'finished', 'updateCallbackDone']) move?.[part]?.catch(() => {}); };
  // The browser also reports it by itself on a page that does not slide in.
  addEventListener('unhandledrejection', event => { if (event.reason?.name === 'AbortError' && /transition was skipped/i.test(event.reason.message)) event.preventDefault(); });
  for (const type of ['pageswap', 'pagereveal']) addEventListener(type, event => quiet(event.viewTransition));
  addEventListener('pageswap', event => { if (event.viewTransition && homeward(event.activation?.entry?.url)) event.viewTransition.types.add('back'); });
  addEventListener('pagereveal', event => { if (event.viewTransition && homeward(location.href)) event.viewTransition.types.add('back'); });

  const icon = name => { const node = make('i', 'app-icon'); node.setAttribute('data-app-icon', name); node.setAttribute('aria-hidden', 'true'); return node; };
  const mark = (node, name) => { if (node && !node.hasAttribute(name)) node.setAttribute(name, ''); };

  // The second tap of a double tap is meant for what was there before a sheet or screen came
  // up; without this it would press whatever now lies under the finger.
  let still = 0;
  const settle = () => { still = performance.now() + 360; };
  addEventListener('click', event => { if (event.isTrusted && event.detail && performance.now() < still) { event.preventDefault(); event.stopImmediatePropagation(); } }, true);

  // ---------------------------------------------------------------- sheet
  /** A sheet from the bottom of the screen. Swiping down, the shade, Escape and the phone's back all close it. */
  const sheets = []; // from the lowest to the one on top
  /** `guard`: the key of guard() whose question comes first when the person closes the sheet; close() does not ask. */
  function openSheet(title, { done = say('完成', 'Done'), guard: held, at: anchor } = {}) {
    const dialog = make('dialog', 'app-sheet'), grip = make('div', 'app-sheet-grip'), head = make('div', 'app-sheet-head');
    const heading = make('h2', '', title), close = make('button', 'app-sheet-close', done), body = make('div', 'app-sheet-body');
    close.type = 'button';
    dialog.setAttribute('aria-label', title);
    head.append(heading, close);
    dialog.append(grip, head, body);
    document.body.append(dialog);
    let closing = false;
    // byHand: the person closed it, so nothing follows and its step can go from the history at once.
    const shut = byHand => {
      if (closing) return;
      closing = true;
      const step = LAYERS.indexOf(entry);
      if (step >= 0) LAYERS.splice(step, 1);
      // What was opened from this sheet goes with it.
      const at = sheets.indexOf(entry);
      for (const above of sheets.splice(at).slice(1)) above.shut();
      dialog.classList.add('is-closing');
      setTimeout(() => { if (dialog.open) dialog.close(); dialog.remove(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180);
      if (byHand === true) void tidy(); else tidyLater();
    };
    const request = async () => {
      if (closing || held && GUARDS.has(held) && !await wantsOut(GUARDS.get(held))) return;
      if (held) guard(held, '');
      shut(true);
    };
    const entry = { shut, request, sheet: true, close: () => shut(true), asks: () => Boolean(held && GUARDS.has(held)) };
    close.addEventListener('click', request);
    dialog.addEventListener('cancel', event => { event.preventDefault(); void request(); });
    dialog.addEventListener('click', event => { if (event.target === dialog) void request(); });
    // Presses in the sheet are not presses on the page under it.
    for (const type of ['click', 'pointerdown', 'pointerup', 'touchstart', 'touchend']) dialog.addEventListener(type, event => event.stopPropagation());
    let from = null, moved = 0;
    const top = event => small.matches && (event.target.closest('.app-sheet-grip, .app-sheet-head') || body.scrollTop <= 0);
    dialog.addEventListener('touchstart', event => { from = top(event) ? event.touches[0].clientY : null; moved = 0; }, { passive: true });
    dialog.addEventListener('touchmove', event => {
      if (from === null) return;
      moved = Math.max(0, event.touches[0].clientY - from);
      dialog.style.transform = moved > 6 ? `translateY(${moved}px)` : '';
    }, { passive: true });
    const release = () => { dialog.style.transform = ''; if (moved > 90) void request(); from = null; moved = 0; };
    dialog.addEventListener('touchend', release);
    dialog.addEventListener('touchcancel', () => { moved = 0; release(); });
    dialog.addEventListener('close', () => { if (!closing) shut(true); });
    sheets.push(entry);
    LAYERS.push(entry);
    dialog.showModal();
    if (anchor && !small.matches) popover(dialog, anchor);
    pushStep();
    settle();
    return { body, close: () => shut(), dialog };
  }
  // Where there is room, a list of choices stands at the button that opened it, as on every iPad.
  let pressed = null, pressedAt = 0;
  for (const type of ['pointerdown', 'click']) addEventListener(type, event => { const node = event.target instanceof Element && event.target.closest('button, a, summary, label, [role="button"]'); if (node) { pressed = node; pressedAt = performance.now(); } }, true);
  const justPressed = () => performance.now() - pressedAt < 900 ? pressed : null;
  function popover(dialog, anchor) {
    const edge = 12, box = anchor.isConnected && anchor.getBoundingClientRect();
    if (!box || !box.width || box.bottom < 0 || box.top > innerHeight) return; // in the middle, then
    dialog.classList.add('is-popover');
    dialog.style.setProperty('--pop-width', Math.round(Math.min(Math.max(280, box.width), 420, innerWidth - 2 * edge)) + 'px');
    const place = () => {
      const now = anchor.isConnected ? anchor.getBoundingClientRect() : box, wide = dialog.offsetWidth, tall = dialog.querySelector('.app-sheet-body').scrollHeight + 2;
      const below = innerHeight - now.bottom - 6 - edge, above = now.top - 6 - edge - (parseFloat(getComputedStyle(root).getPropertyValue('--buio-safe-top')) || 0), up = below < Math.min(tall, 260) && above > below;
      const height = Math.min(tall, Math.max(120, up ? above : below), 520);
      // Its left edge under a wide field, its right edge under a button on the right.
      const left = Math.max(edge, Math.min(now.left + now.width / 2 > innerWidth / 2 && now.width < 200 ? now.right - wide : now.left, innerWidth - wide - edge));
      Object.assign(dialog.style, { left: left + 'px', top: (up ? now.top - 6 - height : now.bottom + 6) + 'px', height: height + 'px', transformOrigin: `${Math.round(now.left + now.width / 2 - left)}px ${up ? '100%' : '0'}` });
    };
    const seen = new ResizeObserver(place);
    place();
    queueMicrotask(() => { // its rows are put in after it opens
      place();
      const list = dialog.querySelector('.app-sheet-body'), chosen = list.querySelector('[aria-selected="true"]');
      if (chosen) list.scrollTop += chosen.getBoundingClientRect().top - list.getBoundingClientRect().top - list.clientHeight / 2;
    });
    for (const part of dialog.querySelectorAll('.app-sheet-body')) new MutationObserver(place).observe(part, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    seen.observe(root);
    dialog.addEventListener('close', () => seen.disconnect());
  }
  // Up and down with the keys of a keyboard, in every list of choices.
  addEventListener('keydown', event => {
    if (!/^Arrow(Up|Down)$/.test(event.key)) return;
    const list = event.target.closest?.('dialog.app-sheet')?.querySelector('.app-options'), rows = [...list?.querySelectorAll('.app-option:not([hidden], :disabled)') || []];
    if (!rows.length || event.target.matches('input[type="range"]')) return;
    event.preventDefault();
    const to = rows.indexOf(event.target) + (event.key === 'ArrowDown' ? 1 : -1);
    rows[(to + rows.length) % rows.length].focus();
  });
  /** Rows to press in a sheet: [{ text, note, icon, danger, disabled, selected, act }]. */
  function menu(title, rows) {
    const { body, close, dialog } = openSheet(title, { done: say('取消', 'Cancel'), at: justPressed() }), list = make('div', 'app-options');
    for (const item of rows) {
      if (!item) continue;
      const row = make('button', 'app-option' + (item.danger ? ' is-danger' : '')), words = make('span', 'app-option-text', item.text);
      row.type = 'button';
      row.disabled = Boolean(item.disabled);
      if (item.icon) row.append(icon(item.icon));
      if (item.note) words.append(make('small', '', item.note));
      row.append(words);
      if (item.selected !== undefined) row.setAttribute('aria-selected', String(Boolean(item.selected)));
      row.addEventListener('click', () => { close(); item.act?.(); });
      list.append(row);
    }
    body.append(list);
    return { body, close, dialog };
  }
  /** A question with two buttons. Resolves to true or false. */
  function ask({ title, text = '', yes = say('確定', 'OK'), no = say('取消', 'Cancel'), danger = false, more }) {
    return new Promise(resolve => {
      const { body, close, dialog } = openSheet(title), row = make('div', 'app-ask');
      let answer = false;
      dialog.classList.add('is-ask');
      if (text) body.append(make('p', 'app-ask-text', text));
      if (more) body.append(more);
      for (const [words, value, name] of [[yes, true, danger ? 'is-danger' : 'is-main'], [no, false, 'is-plain']]) {
        const button = make('button', 'app-button ' + name, words);
        button.type = 'button';
        button.addEventListener('click', () => { answer = value; close(); resolve(answer); });
        row.append(button);
      }
      body.append(row);
      dialog.addEventListener('close', () => resolve(answer));
    });
  }
  // A page asks "are you sure?" with the browser's own box. In the app the question stands on
  // a sheet, and the page's button is pressed only after yes.
  let passing = false;
  function pressAs(node, answer) {
    const own = window.confirm; let words = '';
    passing = true;
    window.confirm = text => { words = String(text ?? ''); return answer; };
    try { node.click(); } finally { window.confirm = own; passing = false; }
    return words;
  }
  /** Asks, then presses. The words come from the page's own question unless they are given. */
  async function confirmed(node, { title, text, yes, no, danger = true, more } = {}) {
    if (text === undefined) { text = pressAs(node, false); if (!text) return true; } // the page did not ask
    const words = clean(node.textContent) || node.getAttribute('aria-label') || '';
    if (!await ask({ title: title || words || say('請確認', 'Please confirm'), text, yes: yes || words || undefined, no, danger, more })) return false;
    const now = node.isConnected || !node.id ? node : document.getElementById(node.id);
    if (now) pressAs(now, true);
    return Boolean(now);
  }
  // ---------------------------------------------------------------- work that is not saved
  // guard('quiz', '你的答案還未提交。') while leaving would lose something, guard('quiz', '') when
  // it is safe again. Each key stands for itself. While there is one, the arrow back, the
  // phone's own way back, the tab bar and links to other pages ask first. Whatever the page
  // does by itself (signed out, room closed, an error) is never held up.
  const GUARDS = new Map();
  let shield = null, asking = false, letting = null, answered = -1e4, armTimer = 0; // shield: its step in the history, under every other
  function guard(key, reason) {
    if (letting?.has(key)) { letting.set(key, reason); return; } // on the way out: just answered
    reason ? GUARDS.set(key, String(reason)) : GUARDS.delete(key);
    showStay();
    armGuard();
  }
  // The iPhone's swipe from the edge is off meanwhile. A page that sets the attribute itself keeps its own.
  function showStay() {
    if (GUARDS.size) { if (!root.hasAttribute('data-app-stay')) root.setAttribute('data-app-stay', 'guard'); }
    else if (root.getAttribute('data-app-stay') === 'guard') root.removeAttribute('data-app-stay');
  }
  function armGuard() {
    clearTimeout(armTimer);
    if (Boolean(GUARDS.size) === Boolean(shield)) return;
    if (moving) { armTimer = setTimeout(armGuard, 60); return; }
    if (GUARDS.size) { shield = { close() {} }; LAYERS.unshift(shield); pushStep(); return; }
    // Not at once: a form that is checked at every letter may be unsaved again in a moment.
    armTimer = setTimeout(() => { if (moving) armGuard(); else if (!GUARDS.size) void unshield(); }, 500);
  }
  /** Takes the guard's step out of the history. */
  function unshield() {
    if (shield) LAYERS.splice(LAYERS.indexOf(shield), 1);
    shield = null;
    return tidy();
  }
  async function wantsOut(reason) {
    if (asking) return false;
    asking = true;
    try { return await ask({ title: say('要離開嗎？', 'Leave?'), text: reason, yes: say('離開', 'Leave'), no: say('留下', 'Stay'), danger: true }); } finally { asking = false; }
  }
  /** Does it at once, or after the question if something is not saved. For a module's own buttons that leave. */
  async function leave(act) {
    if (GUARDS.size) {
      if (!await wantsOut([...new Set(GUARDS.values())].join(' '))) return false;
      const mine = letting = new Map([...GUARDS.keys()].map(key => [key, '']));
      GUARDS.clear();
      showStay();
      clearTimeout(armTimer);
      await unshield();
      dispatchEvent(new Event('app-discard')); // a page that keeps a draft can drop it
      answered = performance.now();
      // Still here a moment later, and still not saved: guarded again.
      setTimeout(() => { if (letting !== mine) return; letting = null; for (const [key, reason] of mine) if (reason) guard(key, reason); }, 800);
    }
    act();
    return true;
  }
  // The browser's own question would be the second one.
  addEventListener('beforeunload', event => { if (performance.now() - answered < 3000) event.stopImmediatePropagation(); });
    /** Pressing it takes the person away from what is on the screen. */
  function leaves(node) {
    if (node.closest('[data-app-leave]')) return true;
    // While a part of the page fills the screen, the arrow closes that part.
    if (node.closest('.bui-back, [data-app-back], .home-back, .app-back')) return !LAYERS.some(layer => layer !== shield && !layer.sheet);
    const link = node.closest('a[href]');
    if (!link || link.target === '_blank' || link.hasAttribute('download') || !/^https?:$/.test(link.protocol)) return false;
    return link.origin + link.pathname + link.search !== location.origin + location.pathname + location.search;
  }
  addEventListener('click', event => {
    if (!GUARDS.size || !event.isTrusted || passing || !(event.target instanceof Element) || !leaves(event.target)) return;
    const node = event.target.closest('[data-app-leave], .bui-back, [data-app-back], .home-back, .app-back, a[href]');
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!node.disabled) void leave(() => { if (node.isConnected) pressAs(node, true); });
  }, true);
  /** Back, by the phone: true when the guard has dealt with it. */
  function guardedBack() {
    if (!shield || LAYERS.length > 1 || (history.state?.appLayer || 0) > 0) return false;
    if (!GUARDS.size) { LAYERS.pop(); shield = null; history.back(); return true; } // saved a moment ago
    pushStep();
    void leave(() => { if (window.navigation ? navigation.canGoBack : history.length > 1) history.back(); else if (location.pathname !== '/') location.href = '/'; });
    return true;
  }

  const SURE = [];
  addEventListener('click', event => {
    if (passing || !(event.target instanceof Element)) return;
    for (const { find, describe } of SURE) {
      const node = event.target.closest(find);
      if (!node || node.disabled) continue;
      const options = describe ? describe(node) : {};
      if (!options) continue;
      event.preventDefault();
      event.stopImmediatePropagation();
      void confirmed(node, options);
      return;
    }
  }, true);

  // ---------------------------------------------------------------- the way back
  // A part that fills the screen without being a <dialog> or a page of its own is a step in
  // the history while it is open, so the phone's gesture and button close it first.
  // LAYERS is what is open now; the number on an entry of the history (appLayer) is how much was
  // open there. Where the history has more steps than parts, the spare one is given to whatever
  // opens next, or taken out by tidy(), or stepped over when the person goes back.
  const LAYERS = [];
  const push = history.pushState.bind(history), put = history.replaceState.bind(history);
  const depth = () => history.state?.appLayer;
  let at = depth() ?? -1, moving = null, landed = null, renamed = null, tidyTimer = 0, going = -1e4;
  // The page's own steps take the place of a spare one, and keep the number of the entry they rewrite.
  history.pushState = (state, title, url) => { const spare = !moving && depth() > LAYERS.length; at = -1; return (spare ? put : push)(state, title, url); };
  history.replaceState = (state, title, url) => { if (depth() && url != null) renamed = url; return put(depth() ? { ...state, appLayer: depth() } : state, title, url); };
  /** Takes the spare steps out. Not while the page is on its way to another address: that would call it back. */
  function tidy() {
    clearTimeout(tidyTimer);
    if (moving) return moving.then(tidy);
    const spare = depth() - LAYERS.length;
    if (!(spare > 0)) return Promise.resolve();
    return moving = new Promise(resolve => {
      const end = () => {
        clearTimeout(late); landed = moving = null; at = depth() ?? -1;
        if (renamed != null) { put(history.state, '', renamed); renamed = null; hash = location.hash; }
        // Something has opened in the meantime.
        while (depth() < LAYERS.length) pushStep(depth() + 1);
        resolve();
      };
      const late = setTimeout(end, 600);
      landed = end;
      history.go(-spare);
    });
  }
  // After a row of a sheet the page may be leaving. Browsers without the Navigation API cannot tell
  // (iOS before 26.2): there the spare step waits until it is used or stepped over.
  window.navigation?.addEventListener('navigate', event => { if (!event.destination.sameDocument && event.downloadRequest == null) going = performance.now(); });
  function tidyLater() {
    clearTimeout(tidyTimer);
    if (window.navigation) tidyTimer = setTimeout(() => { if (performance.now() - going > 10000) void tidy(); }, 350);
  }
  // Loaded anew on such a step: the part it stood for is gone.
  if (depth()) addEventListener('load', tidyLater, { once: true });
  /** One step more in the history, over an entry that is known as the page itself. */
  function pushStep(number = LAYERS.length) {
    if (moving && landed) return; // done when it has arrived
    if (depth() === undefined) put({ ...history.state, appLayer: 0 }, '');
    if (depth() < number) push({ ...history.state, appLayer: number }, '');
    at = depth();
  }
  let hash = location.hash;
  /** back(close) when it opens; call what it returns when it closes in another way. */
  function back(close) {
    const layer = { close };
    LAYERS.push(layer);
    pushStep();
    // What was opened inside it goes with it; a sheet on top closes by itself.
    return () => { const i = LAYERS.indexOf(layer); if (i < 0) return; LAYERS.push(...LAYERS.splice(i).filter(above => above.sheet)); void tidy(); };
  }
  addEventListener('popstate', event => {
    if (landed) { event.stopImmediatePropagation(); landed(); return; }
    // A link to a place on the same page goes on, not back.
    const onward = history.state === null && location.hash !== hash, was = at, here = depth() || 0;
    hash = location.hash;
    at = depth() ?? -1;
    if (onward) return;
    // A step whose part has closed: over it, to what the person means.
    if (here > LAYERS.length) { event.stopImmediatePropagation(); at = LAYERS.length; history.go(LAYERS.length - here); return; }
    if (was > LAYERS.length && here === LAYERS.length) { event.stopImmediatePropagation(); history.back(); return; }
    if (!LAYERS.length || here >= LAYERS.length) return;
    event.stopImmediatePropagation();
    if (guardedBack()) return;
    while (LAYERS.length > Math.max(shield ? 1 : 0, depth() || 0)) {
      const top = LAYERS.at(-1);
      if (top.asks?.()) { pushStep(); void top.request(); return; } // it stays until the answer
      LAYERS.pop().close();
    }
    if (shield && !depth()) pushStep();
  });

  let noteTimer = 0;
  /** A short message that goes away by itself. */
  function toast(text) {
    document.querySelectorAll('.app-toast').forEach(node => node.remove());
    const note = make('div', 'app-toast', text);
    note.setAttribute('role', 'status');
    // Above the main button of the screen, if there is one.
    const dock = [...document.querySelectorAll('[data-app-dock]')].map(node => node.getBoundingClientRect()).find(box => box.height && box.bottom > innerHeight - 120 && box.top < innerHeight);
    if (dock) note.style.bottom = innerHeight - dock.top + 8 + 'px';
    // A window on top of the page would cover it.
    const window = [...document.querySelectorAll('dialog[open]:not(.is-closing)')].at(-1);
    (window || document.body).append(note);
    let over = false;
    // It outlives a window that closes straight after ("saved").
    window?.addEventListener('close', () => { if (!over) document.body.append(note); }, { once: true });
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => { over = true; note.remove(); }, 2600);
  }

  // ---------------------------------------------------------------- forms
  // What is wrong with a field is said under the field, in the app's language, for every
  // form of every module: the browser's own bubble speaks the phone's language and hides
  // the next field. A page needs to do nothing for this.
  const wrong = [];
  document.addEventListener('invalid', event => {
    if (!(event.target instanceof Element)) return;
    event.preventDefault();
    if (!wrong.length) setTimeout(() => { const fields = wrong.splice(0); fields.forEach((field, i) => fieldError(field, problem(field), { focus: !i })); });
    wrong.push(event.target);
  }, true);
  for (const type of ['input', 'change']) document.addEventListener(type, event => { if (event.target instanceof Element && event.target.hasAttribute('data-app-wrong')) fieldError(event.target, ''); }, true);
  function problem(field) {
    const v = field.validity, name = nameOf(field, true).replace(/\s*[（(].*$/, ''), type = field.type;
    const number = type === 'number' || type === 'range';
    if (v.customError) return field.validationMessage;
    if (v.valueMissing) {
      if (type === 'checkbox' || type === 'radio') return say('請先選擇這一項。', 'Please select this first.');
      if (type === 'file') return say('請先選擇檔案。', 'Choose a file first.');
      if (field.tagName === 'SELECT' || /^(?:date|time|month|week|datetime-local)$/.test(type)) return name ? say(`請選擇${name}。`, `Choose: ${name}.`) : say('請選擇一項。', 'Choose one.');
      return name ? say(`請填寫${name}。`, `Fill in: ${name}.`) : say('請填寫這一欄。', 'Fill this in.');
    }
    if (v.badInput) return number ? say('請輸入數字。', 'Enter a number.') : say('請檢查這一欄。', 'Check this.');
    if (v.tooShort) return say(`最少要 ${field.minLength} 個字元，現在有 ${field.value.length} 個。`, `At least ${field.minLength} characters; you have ${field.value.length}.`);
    if (v.tooLong) return say(`最多 ${field.maxLength} 個字元。`, `At most ${field.maxLength} characters.`);
    if (v.rangeUnderflow || v.rangeOverflow) return field.min && field.max ? say(`請輸入 ${field.min} 至 ${field.max}。`, `Enter ${field.min} to ${field.max}.`) : v.rangeUnderflow ? say(`不可小於 ${field.min}。`, `Not less than ${field.min}.`) : say(`不可大於 ${field.max}。`, `Not more than ${field.max}.`);
    if (v.stepMismatch) return Number(field.step || 1) === 1 ? say('請輸入整數。', 'Enter a whole number.') : say('請檢查這個數字。', 'Check this number.');
    if (v.typeMismatch) return type === 'email' ? say('請輸入正確的電郵地址。', 'Enter a correct e-mail address.') : say('請輸入正確的網址。', 'Enter a correct web address.');
    return field.title || say('格式不正確，請檢查。', 'This is not in the right form.');
  }
  /** Says under a field what is wrong with it; no words take the message away. */
  function fieldError(field, text, { focus = false } = {}) {
    const old = field.getAttribute('data-app-wrong');
    if (old) document.getElementById(old)?.remove();
    if (!text) { field.removeAttribute('data-app-wrong'); field.removeAttribute('aria-invalid'); field.removeAttribute('aria-describedby'); return; }
    const label = field.labels?.[0], chips = field.nextElementSibling?.matches('.app-segments') ? field.nextElementSibling : null;
    let place = field.closest('[data-app-field]') || chips || field;
    if (!place.checkVisibility() && !chips) { toast(text); return; }
    // In a row (the name on the left, the field on the right) the message goes under the row.
    if (label?.contains(field)) { const style = getComputedStyle(label); if (/flex/.test(style.display) && !/column/.test(style.flexDirection) || label.matches('[data-app-row]')) place = label; }
    const note = make('span', 'app-field-error', text);
    note.id = 'app-wrong-' + ++wrongs;
    note.setAttribute('role', 'alert');
    place.after(note);
    field.setAttribute('data-app-wrong', note.id);
    field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-describedby', note.id);
    if (!focus) return;
    field.focus({ preventScroll: true });
    const show = () => { if (note.isConnected) (label && label.getBoundingClientRect().height < 260 ? label : place).scrollIntoView({ block: 'center' }); };
    show();
    // Once more when the keyboard has opened.
    if (typing(field)) setTimeout(show, 360);
  }
  let wrongs = 0;

  // ---------------------------------------------------------------- lists
  const clean = text => String(text || '').replace(/\s+/g, ' ').replace(/[：:]\s*$/, '').trim();
  function nameOf(select, only) {
    const label = select.labels?.[0];
    if (label) {
      const copy = label.cloneNode(true);
      copy.querySelectorAll('select,input,button,textarea,small,.app-field-error').forEach(node => node.remove());
      if (clean(copy.textContent)) return clean(copy.textContent);
    }
    const named = select.getAttribute('aria-labelledby');
    const text = select.getAttribute('aria-label') || (named && document.getElementById(named)?.textContent) || select.title;
    if (clean(text)) return clean(text);
    const before = select.previousElementSibling;
    return before && !before.matches('select,input,button') && clean(before.textContent).length < 24 && clean(before.textContent) || (only ? '' : say('請選擇', 'Choose'));
  }

  function choose(select, value) {
    // The page may have drawn its controls again while the sheet was open.
    const live = select.isConnected ? select : select.id && document.getElementById(select.id);
    if (!live || live.value === value) return;
    live.value = value;
    live.dispatchEvent(new Event('input', { bubbles: true }));
    live.dispatchEvent(new Event('change', { bubbles: true }));
    refresh();
  }

  function pick(select) {
    if (select.disabled || select.matches(':disabled')) return;
    const { body, close, dialog } = openSheet(nameOf(select), { at: select.checkVisibility() ? select : justPressed() });
    const options = [...select.options].filter(option => !option.hidden && getComputedStyle(option).display !== 'none');
    const list = make('div', 'app-options');
    list.setAttribute('role', 'listbox');
    if (options.length > 14) {
      const search = make('input', 'app-search');
      search.type = 'search';
      search.placeholder = say('搜尋', 'Search');
      search.setAttribute('aria-label', search.placeholder);
      search.addEventListener('input', () => {
        const wanted = search.value.trim().toLowerCase();
        for (const row of list.querySelectorAll('button')) row.hidden = !row.textContent.toLowerCase().includes(wanted);
        for (const group of list.querySelectorAll('.app-option-group')) group.hidden = Boolean(wanted);
      });
      body.append(search);
    }
    let group = null, current = null;
    for (const option of options) {
      if (option.parentElement !== group && option.parentElement.tagName === 'OPTGROUP') list.append(make('div', 'app-option-group', option.parentElement.label));
      group = option.parentElement;
      const row = make('button', 'app-option', clean(option.label || option.textContent) || '—');
      row.type = 'button';
      row.disabled = option.disabled || Boolean(option.parentElement.disabled);
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', String(option.selected));
      if (option.selected) current = row;
      row.addEventListener('click', () => { close(); choose(select, option.value); });
      list.append(row);
    }
    body.append(list);
    current?.scrollIntoView({ block: 'center' });
    (current || dialog).focus?.({ preventScroll: true });
  }

  // iOS opens its own list whatever a page asks, so on a phone app-ui.css lets presses
  // pass through a list to what is behind it, and the list is found here by its place.
  const plain = select => !select.multiple && select.size <= 1 && !select.matches('[data-app-native], [data-app-segmented]');
  document.addEventListener('click', event => {
    if (!phone.matches || !(event.target instanceof Element) || event.target.closest('.app-options')) return;
    let select = event.target.closest('select');
    if (!select && event.detail) {
      select = [...event.target.querySelectorAll('select')].find(node => {
        const box = node.getBoundingClientRect();
        return event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
      });
    }
    if (!select && !event.target.closest('button, a, input, textarea')) { const label = event.target.closest('label'); if (label?.control?.tagName === 'SELECT') select = label.control; }
    if (!select || !plain(select)) return;
    event.preventDefault();
    event.stopPropagation();
    pick(select);
  }, true);
  document.addEventListener('keydown', event => {
    if (phone.matches && event.target.tagName === 'SELECT' && plain(event.target) && ['Enter', ' ', 'ArrowDown'].includes(event.key)) { event.preventDefault(); pick(event.target); }
  }, true);

  // ---------------------------------------------------------------- choices side by side
  // BuiOAppUI.segments('select.level') shows a list of 2 to 4 short options as buttons next
  // to each other; { chips: true } makes a row of any length that slides sideways. The list
  // stays on the page, hidden, and still does the work.
  const SEGMENTS = [];
  const wide = text => [...text].reduce((sum, letter) => sum + (letter > '\u00ff' ? 2 : 1.1), 3);
  function drawSegments() {
    for (const { find, chips, max } of SEGMENTS) for (const select of typeof find === 'string' ? document.querySelectorAll(find) : find.isConnected ? [find] : []) {
      const old = select.nextElementSibling?.matches('.app-segments') ? select.nextElementSibling : null;
      const options = [...select.options].filter(option => !option.hidden);
      const fits = phone.matches && options.length > 1 && (chips || (options.length <= max && options.reduce((sum, option) => sum + wide(clean(option.label)), 0) <= 46));
      if (!fits) { old?.remove(); if (select.hasAttribute('data-app-segmented')) select.removeAttribute('data-app-segmented'); continue; }
      const state = JSON.stringify([options.map(option => [option.value, option.label, option.disabled]), select.value, select.disabled]);
      if (old && old.dataset.state === state) continue;
      const row = old || make('div', 'app-segments' + (chips ? ' is-chips' : ''));
      row.dataset.state = state;
      row.setAttribute('role', 'radiogroup');
      row.setAttribute('aria-label', nameOf(select));
      if (!old || row.children.length !== options.length) row.replaceChildren(...options.map(() => { const button = make('button', 'app-segment'); button.type = 'button'; button.setAttribute('role', 'radio'); return button; }));
      options.forEach((option, i) => {
        const button = row.children[i], on = option.value === select.value;
        if (button.textContent !== clean(option.label)) button.textContent = clean(option.label);
        button.disabled = option.disabled || select.disabled;
        button.setAttribute('aria-checked', String(on));
        button.onclick = event => { event.preventDefault(); choose(select, option.value); };
      });
      if (!old) { select.setAttribute('data-app-segmented', ''); select.after(row); }
      if (chips) { const on = row.querySelector('[aria-checked="true"]'); if (on) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2; }
    }
  }
  document.addEventListener('change', event => { if (event.target instanceof Element && event.target.matches('[data-app-segmented]')) refresh(); }, true);

  // The sound button of a bar (shared/sound.js) draws itself apart from the page's styles.
  function drawSound() {
    for (const node of document.querySelectorAll('buio-sound[compact]')) {
      const inside = node.shadowRoot;
      if (!inside?.querySelector('button') || inside.querySelector('style[data-app]')) continue;
      const look = make('style', '', `:host{color:inherit}header{display:block}button{display:grid;place-items:center;align-content:center;width:44px;height:44px;padding:0;border-radius:50%;background:none;font-size:0}button:active{opacity:.6}
        button::before{content:"";width:24px;height:24px;background:currentColor;-webkit-mask:var(--app-sound-on) center/contain no-repeat;mask:var(--app-sound-on) center/contain no-repeat}
        button[aria-pressed="true"]::before{-webkit-mask-image:var(--app-sound-off);mask-image:var(--app-sound-off)}`);
      look.setAttribute('data-app', '');
      inside.append(look);
    }
    // The switch for the waiting music, in a bar: a note, crossed out while it is off.
    for (const node of document.querySelectorAll(':is(.bui-bar, [data-app-bar]) buio-music')) {
      const inside = node.shadowRoot;
      if (!inside?.querySelector('button') || inside.querySelector('style[data-app]')) continue;
      const look = make('style', '', `:host{color:inherit}button,button[aria-pressed=true]{position:relative;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:#0b7276;font-size:0}button[aria-pressed="false"]{color:#6d6051}button:active{opacity:.6}
        button::before{content:"";width:24px;height:24px;background:currentColor;-webkit-mask:var(--app-music) center/contain no-repeat;mask:var(--app-music) center/contain no-repeat}
        button[aria-pressed="false"]::after{content:"";position:absolute;width:26px;height:2px;border-radius:1px;background:currentColor;transform:rotate(45deg)}`);
      look.setAttribute('data-app', '');
      inside.append(look);
    }
  }

  // The chooser of classes and groups (shared/classroom-audience-editor.mjs) opens in several
  // sections. Its phone layout is modules/audience.js, fetched when the first one appears.
  let chooser = null;
  function drawChooser() {
    if (chooser || !chooserAt || !phone.matches || window.BuiOAudience || !document.querySelector('.classroom-audience')) return;
    chooser = make('script');
    chooser.src = chooserAt;
    chooser.addEventListener('error', () => { chooser.remove(); chooser = null; });
    document.head.append(chooser);
  }

  // The AI help (shared/rescue.js) is one card in every module: the same heading, clear of what
  // it speaks of, and as far as there is room clear of the place for the answer too.
  const ANSWERS = '.answer-input-wrapper, .word-row, .practice-stage .char-display';
  let hint = null, hinted = '';
  function drawRescue() {
    const host = document.getElementById('buio-rescue');
    if (!host) return;
    const title = host.querySelector('header strong'), launch = host.querySelector('.launch'), show = host.querySelector('.show'), card = host.querySelector('section'), ring = host.querySelector('ellipse');
    if (!title || !launch || !show || !card || !ring) return;
    // "本機提示 · 1 / 2", "AI 看圖提示 · 1 / 2": where it comes from means nothing to a pupil.
    const [, at, of] = /·\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(title.textContent) || [];
    if (at) title.textContent = say('提示', 'Hint') + ` ${at} / ${of}`;
    const busy = launch.getAttribute('aria-busy') === 'true', words = say('取消', 'Cancel');
    if (busy && launch.textContent !== words) { launch.textContent = words; launch.setAttribute('aria-label', say('正在準備提示，按一下取消', 'Preparing a hint. Press to cancel')); }
    else if (!busy && launch.hasAttribute('aria-label')) launch.removeAttribute('aria-label');
    if (section === 'online-homework' || !phone.matches) return; // that module places it by its own rows
    if (!hint) {
      hint = new MutationObserver(placeHint);
      hint.observe(ring, { attributes: true, attributeFilter: ['cx', 'cy', 'rx', 'ry'] });
      addEventListener('resize', placeHint);
    }
    if (show.hidden) { hinted = ''; return; }
    placeHint();
    if (hinted !== title.textContent) { hinted = title.textContent; requestAnimationFrame(() => clearOf(card, ring)); }
  }
  const spot = ring => { const [x, y, rx, ry] = ['cx', 'cy', 'rx', 'ry'].map(name => Number(ring.getAttribute(name)) || 0); return { x, top: y - ry, bottom: y + ry }; };
  const under = () => Math.max(0, ...[...document.querySelectorAll('.bui-bar, [data-app-bar]')].map(node => node.getBoundingClientRect()).filter(box => box.height && box.top < 100).map(box => box.bottom));
  function placeHint() {
    const host = document.getElementById('buio-rescue'), card = host?.querySelector('section'), ring = host?.querySelector('ellipse');
    if (!card || !card.offsetHeight) return;
    const about = spot(ring), head = under() + 6, tall = card.offsetHeight;
    const low = innerHeight - tall - 8 - (parseFloat(getComputedStyle(root).getPropertyValue('--buio-safe-bottom')) || 0);
    const hides = from => Math.max(0, Math.min(about.bottom, from + tall) - Math.max(about.top, from));
    const wanted = innerWidth > innerHeight ? (about.x < innerWidth / 2 ? 'right' : 'left') : hides(low) > hides(head) ? 'high' : 'low';
    host.style.setProperty('--app-hint-top', head + 'px');
    if (card.getAttribute('data-app-hint') !== wanted) card.setAttribute('data-app-hint', wanted);
  }
  /** Moves the page up a little when the card lies on the answer, while the question stays in view. */
  function clearOf(card, ring) {
    if (card.getAttribute('data-app-hint') !== 'low' || !card.offsetHeight) return;
    const about = spot(ring), answer = [...document.querySelectorAll(ANSWERS)].map(node => node.getBoundingClientRect()).filter(box => box.height).map(box => box.bottom);
    const over = Math.min(Math.max(about.bottom, ...answer) + 10 - card.getBoundingClientRect().top, about.top - under() - 8);
    if (over > 4) scrollBy({ top: over, behavior: 'instant' });
  }

  // Words of the pages that read oddly in the app: a date as people write it, "Admin" in Chinese.
  function drawWords() {
    const find = { chinese: '.sub', english: '.sub', homework: '.empty' }[section];
    if (!find) return;
    for (const node of document.querySelectorAll(find)) for (const part of node.childNodes) {
      if (part.nodeType !== 3) continue;
      const text = section === 'homework' ? (english() ? part.data : part.data.replace(/\s*Admin\s*/g, '管理員')) : part.data.replace(/\b(\d{4})-(\d\d)-(\d\d)\b/g, (_, y, m, d) => dayOf(Number(y), Number(m), Number(d)));
      if (text !== part.data) part.data = text;
    }
  }
  const dayOf = (y, m, d) => {
    const other = y !== new Date().getFullYear();
    return english() ? `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]}${other ? ' ' + y : ''}` : `${other ? y + '年' : ''}${m}月${d}日`;
  };

  // Windows of a module that are not <dialog>, and rows of figures: named by the module's own file.
  const PANELS = [], STATS = [];
  function drawMarks() {
    if (!phone.matches) return;
    for (const find of PANELS) for (const node of document.querySelectorAll(find)) mark(node, 'data-app-panel');
    for (const find of STATS) for (const node of document.querySelectorAll(find)) mark(node, 'data-app-stats');
  }

  // ---------------------------------------------------------------- tabs
  // Where a module keeps its sections, and an icon for each: BuiOAppUI.tabs({ from, items,
  // icons, short }) in its own file. The page's own buttons do the work: the bar only
  // presses them, and follows which one is active.
  // On an iPad they are a row under the title; `side: true` leaves them to the frame's own list.
  let tabs = null, bar = null, drawn = '';
  const active = node => node.matches('.active, .selected, .on, [aria-selected="true"], [aria-current]:not([aria-current="false"]), [aria-pressed="true"]');
  function drawTabs() {
    if (!tabs) return;
    const from = phone.matches && document.querySelector(tabs.from), items = from ? [...from.querySelectorAll(tabs.items)].filter(node => !node.closest('[hidden]')) : [];
    const none = items.length < 2 || tabs.side && isPad();
    root.toggleAttribute('data-app-tabs', !none);
    if (none) { bar?.remove(); bar = null; drawn = ''; return; }
    const names = items.map((node, i) => (english() ? tabs.shortEn?.[i] : tabs.short?.[i]) || clean(node.textContent)), on = items.findIndex(active);
    const state = JSON.stringify([names, on, isPad()]);
    if (state === drawn && bar?.isConnected) return;
    drawn = state;
    if (!bar?.isConnected) { bar = make('nav', 'app-tabs'); document.body.append(bar); }
    bar.setAttribute('aria-label', say('分頁', 'Sections'));
    const press = i => leave(() => { [...document.querySelector(tabs.from).querySelectorAll(tabs.items)].filter(node => !node.closest('[hidden]'))[i]?.click(); scrollTo({ top: 0 }); });
    const button = (name, icon, selected, act) => {
      const node = make('button', 'app-tab'), picture = make('i');
      node.type = 'button';
      picture.setAttribute('data-app-icon', icon);
      picture.setAttribute('aria-hidden', 'true');
      node.append(picture, make('span', '', name));
      if (selected) node.setAttribute('aria-current', 'page');
      node.addEventListener('click', act);
      return node;
    };
    const shown = items.length > 5 && !isPad() ? 4 : items.length;
    bar.replaceChildren(...items.slice(0, shown).map((_, i) => button(names[i], tabs.icons?.[i] || 'folder', i === on, () => press(i))));
    if (items.length > shown) bar.append(button(say('更多', 'More'), 'more', on >= shown, () => {
      const { body, close } = openSheet(say('更多', 'More')), list = make('div', 'app-options');
      items.slice(shown).forEach((node, i) => {
        const row = make('button', 'app-option', clean(node.textContent));
        row.type = 'button';
        row.setAttribute('aria-selected', String(on === shown + i));
        row.addEventListener('click', () => { close(); press(shown + i); });
        list.append(row);
      });
      body.append(list);
    }));
  }

  // ---------------------------------------------------------------- where one can go
  // One list for whoever shows it: the iPad's sidebar (pad.js) now, native tabs later. Kept by
  // home.js, which knows the account and its modules, for every page of this window.
  // { role, person: { id, name }, items: [{ id, title, icon, group, path, view, badge }] }
  // After a change the window gets "buio-app-nav". Everything in it can be sent as JSON.
  const NAV = 'buio:app:nav', PLACES = {
    whiteboard: ['/whiteboard', 'board'], buzzer: ['/buzzer', 'bell'], 'ai-chat': ['/ai-chat', 'chat'], 'online-homework': ['/online-homework', 'pencil'], homework: ['/homework', 'check'], math: ['/math', 'abacus'],
    'multiplication-checklist': ['/multiplication-checklist', 'times'], report: ['/report.html', 'chart'], chinese: ['/chinese', 'mic'], english: ['/english', 'letter'], phonics: ['/phonics', 'train'], 'science-lab': ['/science-lab', 'magic'],
    'science-inquiry': ['/science-inquiry', 'camera'], pet: ['/pet', 'star'], game: ['/games', 'dice'], 'class-games': ['/class-games', 'trophy'], 'tower-defense': ['/tower-defense', 'shield'] };
  const GROUPS = [
    { zh: '課堂', en: 'In class', ids: ['whiteboard', 'buzzer', 'ai-chat'] },
    { zh: '功課與練習', en: 'Homework and practice', ids: ['online-homework', 'homework', 'math', 'multiplication-checklist', 'report'] },
    { zh: '語文', en: 'Languages', ids: ['chinese', 'english', 'phonics'] },
    { zh: '科學', en: 'Science', ids: ['science-lab', 'science-inquiry'] },
    { zh: '遊戲與寵物', en: 'Games and pets', ids: ['pet', 'game', 'class-games', 'tower-defense'] },
  ];
  const BELONGS = { games: 'game', 'quiz-mode': 'game', arcade: 'game', 'tower-defense': 'game' };
  let places = null, here = section === 'home' ? '' : section, handler = null;
  const activePlace = () => places?.items?.some(item => item.id === here) ? here : BELONGS[here] || here;
  try { places = JSON.parse(sessionStorage.getItem(NAV)); } catch { /* home.js writes it anew */ }
  const told = () => dispatchEvent(new CustomEvent('buio-app-nav', { detail: nav.data() }));
  const nav = {
    data: () => places && { ...places, active: activePlace() },
    set(next) {
      const items = next?.items?.map(item => ({ ...item, path: item.view ? '/' : item.id === 'math' && next.role === 'teacher' ? '/dashboard.html' : PLACES[item.id]?.[0] || '/' + item.id, icon: item.icon || PLACES[item.id]?.[1] || 'grid' })), wanted = next && { ...next, items };
      if (JSON.stringify(wanted) === JSON.stringify(places)) return;
      places = wanted;
      try { places ? sessionStorage.setItem(NAV, JSON.stringify(places)) : sessionStorage.removeItem(NAV); } catch { /* only for this page, then */ }
      told();
    },
    /** The place one is at; without an id it is only told. */
    at(id) { if (id !== undefined && here !== id) { here = id; told(); } return activePlace(); },
    /** The groups of modules. A pupil opens no lessons, but may be in one; the chat joins the exercises. */
    groups: role => role === 'teacher' ? GROUPS : GROUPS.map((part, i) => i > 1 ? part : { ...part, ids: i ? [...part.ids, 'ai-chat'] : part.ids.filter(id => id !== 'ai-chat') }),
    /** The whole list: the tabs of the app, and in their groups the modules this account has, [{ id, title }]. */
    fill({ role, person, modules, badges = {} }) {
      const tab = (id, zh, en, icon) => ({ id, title: say(zh, en), icon, view: true, group: '' }), left = new Map(modules.map(item => [item.id, item])), items = [];
      for (const { zh, en, ids } of nav.groups(role)) for (const id of ids) if (left.has(id)) { items.push({ ...left.get(id), group: say(zh, en), badge: badges[id] || 0 }); left.delete(id); }
      for (const item of left.values()) items.push({ ...item, group: say('其他', 'More'), badge: badges[item.id] || 0 });
      nav.set({ role, person, items: [tab('dashboard', '首頁', 'Home', 'home'), ...(role === 'teacher' ? [tab('students', '學生', 'Pupils', 'people')] : []), tab('modules', '模組', 'Modules', 'grid'), ...items, tab('settings', '設定', 'Settings', 'gear')] });
    },
    /** The page takes over what it can open itself: return true. */
    handle(take) { handler = take; },
    open(id) {
      const item = places?.items.find(one => one.id === id);
      if (!item || handler?.(id)) return;
      try {
        // Home opens on this tab; a class is started from there, where its question is.
        if (item.view) sessionStorage.setItem('buio:app:place', JSON.stringify({ name: id, pane: '', top: 0 }));
        else { const key = 'buio:app:recent:' + places.role, old = JSON.parse(localStorage.getItem(key)) || []; localStorage.setItem(key, JSON.stringify([id, ...old.filter(other => other !== id)].slice(0, 8))); }
        if (id === 'whiteboard') sessionStorage.setItem('buio:app:open', id);
      } catch { /* it opens at home */ }
      const to = id === 'whiteboard' ? '/' : item.path;
      if (window.BuiNetwork?.goTo) window.BuiNetwork.goTo(to); else location.assign(to);
    },
  };

  // ---------------------------------------------------------------- a list with its detail
  // split(box, list): on an iPad the list stands on the left and the rest of the box on the right.
  // In a narrow window the list comes first and open() brings the detail over it, one step back
  // away. On a phone it does nothing. Call it at every drawing; it may be called twice.
  // A detail that was opened or worked in stays in sight when the window becomes narrow; `key`
  // names the screen, so that another one starts with its list.
  let pushed = null, splitBox = null, splitKey = '', busy = false;
  const unpush = () => { pushed?.(); pushed = null; root.removeAttribute('data-app-pushed'); }, shut = () => { busy = false; unpush(); };
  document.addEventListener('change', event => { if (event.target.matches?.('input:not([type="date"], [type="search"]), textarea') && !event.target.closest('dialog, [data-app-list]')) busy = true; }, true);
  function split(box, list, key = '') {
    if (box && key !== splitKey) { if (splitKey) { busy = false; unpush(); } splitKey = key; }
    if (splitBox && splitBox !== box) for (const node of [splitBox, ...splitBox.querySelectorAll('[data-app-list]')]) { node.removeAttribute('data-app-split'); node.removeAttribute('data-app-list'); }
    splitBox = isPad() ? box : null;
    if (box && list && isPad()) { mark(box, 'data-app-split'); mark(list, 'data-app-list'); }
    else box?.removeAttribute('data-app-split');
    if (pushed && (!splitBox || root.hasAttribute('data-app-two'))) unpush();
    const it = { two: root.hasAttribute('data-app-two'), close: shut, open() {
      busy = true;
      if (!isPad() || root.hasAttribute('data-app-two') || pushed) return;
      root.setAttribute('data-app-pushed', '');
      pushed = back(() => { pushed = null; busy = false; root.removeAttribute('data-app-pushed'); refresh(); });
      settle();
      scrollTo({ top: 0 });
    } };
    // Only once the list is there: a page that is still fetching has nothing to open.
    if (splitBox && busy && !it.two && !pushed && list?.querySelector('.app-rows-row')) it.open();
    return it;
  }
  addEventListener('click', event => {
    if (!pushed || !(event.target instanceof Element) || !event.target.closest('.bui-back, [data-app-back], .home-back')) return;
    event.preventDefault(); event.stopImmediatePropagation();
    shut();
  }, true);
  /** The rows of such a list: [{ key, text, note, badge, icon, act }], the one with `on` as its key chosen. */
  function rows(place, items, on) {
    let list = place.querySelector(':scope > .app-rows');
    if (!list) { list = make('div', 'app-rows'); place.append(list); }
    const state = JSON.stringify([items.map(({ act, ...item }) => item), on]);
    list.acts = items.map(item => item.act);
    if (list.dataset.state === state) return list;
    const held = [...list.children].indexOf(document.activeElement);
    list.dataset.state = state;
    list.hidden = !items.length;
    list.replaceChildren(...items.map((item, i) => {
      const row = make('button', 'app-rows-row' + (item.icon ? ' is-act' : '')), words = make('span', '', item.text);
      row.type = 'button';
      if (item.icon) row.append(icon(item.icon));
      if (item.note) words.append(make('small', '', item.note));
      row.append(words);
      if (item.badge) row.append(make('b', '', String(item.badge)));
      if (item.key === on) row.setAttribute('aria-current', 'true');
      row.addEventListener('click', () => list.acts[i]?.());
      return row;
    }));
    if (held >= 0) list.children[held]?.focus({ preventScroll: true });
    return list;
  }

  // ---------------------------------------------------------------- bars
  // Pages whose bar is their own. Each is given the same three parts: an arrow back,
  // the title, and one main button, with any others behind "more".
  // BuiOAppUI.bar({ bar, back, title, drop }) in the module's own file.
  const BARS = [], extras = [];
  function drawBars() {
    if (!phone.matches) return;
    for (const { bar: find, back, title, drop } of BARS) for (const head of document.querySelectorAll(find)) {
      const arrow = head.querySelector(back);
      if (!arrow) continue;
      mark(head, 'data-app-bar');
      mark(arrow, 'data-app-back');
      mark(head.querySelector(title), 'data-app-title');
      if (drop) head.querySelectorAll(drop).forEach(node => mark(node, 'data-app-hide'));
      const others = [...head.children].filter(node => node !== arrow && node.matches('button, a') && !node.matches('[data-app-title], .app-more') && !node.hidden && !(drop && node.matches(drop)));
      if (others.length < 2) continue;
      const main = others.find(node => node.classList.contains('primary')), rest = others.filter(node => node !== main);
      rest.forEach(node => mark(node, 'data-app-hide'));
      if (head.querySelector('.app-more')) continue;
      const more = make('button', 'app-more', '⋯');
      more.type = 'button';
      more.setAttribute('data-app-core', '');
      more.setAttribute('aria-label', say('更多', 'More'));
      more.addEventListener('click', event => {
        event.stopPropagation();
        const { body, close } = openSheet(say('更多', 'More')), list = make('div', 'app-options');
        for (const node of [...head.children].filter(item => item.hasAttribute('data-app-hide') && item.matches('button, a') && !item.hidden && !(drop && item.matches(drop)))) {
          const row = make('button', 'app-option', clean(node.textContent) || node.getAttribute('aria-label') || node.title);
          row.type = 'button';
          row.disabled = Boolean(node.disabled);
          row.addEventListener('click', () => { close(); if (leaves(node)) void leave(() => node.click()); else node.click(); });
          list.append(row);
        }
        body.append(list);
      });
      head.append(more);
    }
    // Every page says what it is.
    for (const head of document.querySelectorAll('.bui-bar')) {
      if (head.querySelector('.bui-title, [data-app-made]') || !head.querySelector('.bui-back')) continue;
      if ([...head.children].some(node => !node.matches('.bui-back, button') && clean(node.textContent).length > 1 && node.getBoundingClientRect().width > 60)) continue;
      const name = make('strong', 'bui-title', clean(document.title.split(/[|·–—-]/)[0]));
      name.setAttribute('data-app-made', '');
      head.querySelector('.bui-back').after(name);
    }
  }

  // ---------------------------------------------------------------- tables
  // A table of a few columns reads as one card for each row. Wide mark tables and
  // tables with joined cells keep their rows, and slide sideways under a fixed name.
  function drawTables() {
    for (const table of document.querySelectorAll('table:not([data-app-native])')) {
      const heads = [...(table.tHead?.rows[0]?.cells || [])], rows = [...table.tBodies].flatMap(body => [...body.rows]);
      const cards = phone.matches && table.tHead?.rows.length === 1 && heads.length >= 3 && heads.length <= 8 && rows.length > 0
        && heads.every(cell => cell.colSpan === 1) && rows.every(row => row.cells.length === heads.length || (row.cells.length === 1 && row.cells[0].colSpan > 1));
      const kind = cards ? 'cards' : phone.matches ? 'wide' : '';
      if ((table.getAttribute('data-app-table') || '') !== kind) kind ? table.setAttribute('data-app-table', kind) : table.removeAttribute('data-app-table');
      if (!cards) continue;
      const names = heads.map(cell => clean(cell.textContent));
      for (const row of rows) if (row.cells.length === names.length) names.forEach((name, i) => { if (row.cells[i].getAttribute('data-app-name') !== name) row.cells[i].setAttribute('data-app-name', name); });
    }
  }

  // The "loading" notice of shared/loading.js: a thin line under the clock while something
  // is on its way, and a line of words that moves the page down when there is something to
  // know (no connection, or a long wait). Neither lies on top of the page.
  function drawNote() {
    const note = document.getElementById('buio-loading-status');
    const kind = !phone.matches || !note || note.hidden ? '' : !navigator.onLine || clean(note.querySelector('small')?.textContent) || note.querySelector('button:not([hidden])') ? 'words' : 'line';
    if ((root.getAttribute('data-app-note') || '') !== kind) kind ? root.setAttribute('data-app-note', kind) : root.removeAttribute('data-app-note');
  }
  for (const type of ['online', 'offline']) addEventListener(type, () => refresh());
  // A line appears under a title that stays while the page moves under it.
  addEventListener('scroll', () => { const on = scrollY > 4; if (on !== root.hasAttribute('data-app-scrolled')) root.toggleAttribute('data-app-scrolled', on); }, { passive: true });

  let waiting = false;
  function refresh() {
    if (waiting || !document.body) return;
    waiting = true;
    requestAnimationFrame(() => { waiting = false; size(); drawBars(); drawTabs(); drawTables(); drawSegments(); drawSound(); drawMarks(); drawNote(); drawChooser(); drawRescue(); drawWords(); extras.forEach(run => run()); showStay(); });
  }
  // Games draw many times a second. Their pages are not watched:
  // a module's own file calls BuiOAppUI.refresh() after it changes something.
  const watched = !/^\/(?:game|arcade|pet|pokemon-rpg)(?:\/|$)/.test(location.pathname);
  // The others are not watched while a play screen is up (html[data-app-play]), only looked
  // at now and then and after a press, so that the end of the game is still noticed.
  const start = () => {
    refresh();
    if (!watched) return;
    const watch = new MutationObserver(refresh);
    let clock = 0;
    const press = () => setTimeout(refresh, 60);
    const follow = () => {
      const play = root.hasAttribute('data-app-play');
      if (play && clock) return;
      if (play) { watch.disconnect(); clock = setInterval(() => { if (!document.hidden) refresh(); }, 600); document.addEventListener('click', press, true); return; }
      clearInterval(clock); clock = 0;
      document.removeEventListener('click', press, true);
      watch.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'aria-selected', 'aria-current', 'aria-pressed', 'hidden'] });
      refresh();
    };
    follow();
    new MutationObserver(follow).observe(root, { attributes: true, attributeFilter: ['data-app-play'] });
  };
  // Another language: the core's own words are written again.
  let spoken = english();
  new MutationObserver(() => {
    if (english() === spoken) return;
    spoken = english();
    drawn = '';
    for (const node of document.querySelectorAll('.app-more[data-app-core]')) node.setAttribute('aria-label', say('更多', 'More'));
    refresh();
  }).observe(root, { attributes: true, attributeFilter: ['lang'] });
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start, { once: true }) : start();
  /** For the modules' own files. each(fn) runs now and after the page changes; it must change nothing the second time. */
  window.BuiOAppUI = Object.freeze({ openSheet, menu, ask, toast, settle, fieldError, confirmed, guard, leave, tidy, sure: (find, describe) => { SURE.push({ find, describe }); }, back, icon, pick, choose, say, make, clean, section, isPhone: () => phone.matches, isPad, nav, split, rows, refresh,
    tabs: config => { tabs = config; drawn = ''; refresh(); }, bar: config => { BARS.push(config); refresh(); },
    segments: (find, { chips = false, max = 4 } = {}) => { SEGMENTS.push({ find, chips, max }); refresh(); },
    panels: find => { PANELS.push(find); refresh(); }, stats: find => { STATS.push(find); refresh(); }, each: run => { extras.push(run); refresh(); } });
})();
