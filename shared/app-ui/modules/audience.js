/* Which pupils: the shared chooser of classes and groups (shared/classroom-audience-editor.mjs)
   on a phone. Two choices first, 全部學生 or 選擇班別; groups and further ranges are behind a
   small link. It only presses the chooser's own controls, so what is saved is what they say.
   To the chooser an empty set means everybody. Here only 全部學生 may mean that: an empty set is
   never left in it beside a chosen one, and with nothing chosen the page's button is off. */
(function () {
  'use strict';
  const ui = window.BuiOAppUI, here = document.currentScript?.src || '/shared/app-ui/modules/audience.js';
  if (!ui || window.BuiOAudience) return;
  window.BuiOAudience = true;
  const { make, say } = ui, section = document.documentElement.dataset.appUi, gives = ['online-homework', 'ai-chat', 'class-games'].includes(section);
  const sheet = make('link');
  sheet.rel = 'stylesheet'; sheet.href = here.replace(/audience\.js/, 'audience.css');
  document.head.append(sheet);
  const text = (node, value) => { if (node && node.textContent !== value) node.textContent = value; };
  const flag = (node, name, on) => { if (node && node.hasAttribute(name) !== on) node.toggleAttribute(name, on); };
  const button = (cls, name, act) => { const node = make('button', cls, name); node.type = 'button'; node.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); act(); ui.refresh(); }); return node; };
  const ticked = (row, kind) => [...row.querySelectorAll(`input[data-audience-control="${kind}"]`)].filter(input => input.checked);
  ui.segments('.classroom-audience__subject', { chips: true });

  const kept = new WeakMap(), modes = new WeakMap(); // the sets put aside by 全部學生; 'all' or 'some'
  const rowsOf = root => [...root.querySelectorAll('.classroom-audience__range-wrapper')], press = (row, action) => row.querySelector(`[data-audience-action="${action}"]`).click();
  const usable = (row, action) => { const node = row.querySelector(`[data-audience-action="${action}"]`); return Boolean(node) && !node.hidden; };
  // Groups that have left the roster are not among the boxes, but still count as chosen.
  const filled = row => ticked(row, 'class').length > 0 || usable(row, 'clear-groups');
  let own = false; // while this file presses the chooser's controls
  const quietly = act => { const was = own; own = true; try { act(); } finally { own = was; } };
  const addTo = root => { root.querySelector('[data-audience-action="add"]').click(); return rowsOf(root).at(-1); };
  const tick = (row, kind, names) => { for (const name of names) { const input = [...row.querySelectorAll(`input[data-audience-control="${kind}"]`)].find(node => node.value === name); if (input && !input.checked) input.click(); } };

  function choose(root, mode) {
    if (modes.get(root) === mode) return;
    modes.set(root, mode);
    quietly(() => {
      if (mode === 'all') {
        // A set with a group the roster no longer has cannot be put back as it was, so it is not kept.
        kept.set(root, rowsOf(root).filter(row => filled(row) && !usable(row, 'clear-missing')).map(row => ({ classes: ticked(row, 'class').map(node => node.value), subject: row.querySelector('select').value, groups: ticked(row, 'group').map(node => node.value) })));
        root.querySelector('.au-draft')?.remove();
        for (const row of rowsOf(root)) press(row, 'remove');
      } else {
        for (const set of kept.get(root) || []) {
          const row = addTo(root), subject = row.querySelector('select');
          tick(row, 'class', set.classes);
          if (set.subject) { subject.value = set.subject; subject.dispatchEvent(new Event('change', { bubbles: true })); tick(row, 'group', set.groups); }
        }
      }
    });
    tidy(root);
  }
  /** A further set nobody has filled yet: it stands beside the chooser's own, and becomes one of them with its first class. */
  function draft(root, place = null) {
    if (root.querySelector('.au-draft')) return;
    const box = make('div', 'au-draft'), chips = make('div', 'classroom-audience__choices');
    box.append(make('p', 'au-more'), button('classroom-audience__button au-drop', say('移除', 'Remove'), () => { box.remove(); tidy(root); }), chips);
    for (const from of rowsOf(root)[0]?.querySelectorAll('input[data-audience-control="class"]') || []) {
      const chip = make('label', 'classroom-audience__choice'), input = make('input');
      input.type = 'checkbox'; input.value = from.value;
      input.addEventListener('change', () => { quietly(() => { const row = addTo(root); box.replaceWith(row); tick(row, 'class', [from.value]); }); tidy(root); });
      chip.append(input, make('span', '', from.value));
      chips.append(chip);
    }
    root.querySelector('.classroom-audience__ranges').insertBefore(box, place);
  }
  /** What the chooser holds is always what the page may send. */
  function tidy(root) {
    if (!modes.has(root)) {
      // One empty set among the saved ones has meant everybody: say so.
      const rows = rowsOf(root), all = !rows.length || !rows.every(filled);
      modes.set(root, 'some');
      if (all) choose(root, 'all');
    }
    if (modes.get(root) === 'some') quietly(() => {
      const some = rowsOf(root).some(filled), empty = rowsOf(root).filter(row => !filled(row));
      if (some) for (const row of empty) { draft(root, row); press(row, 'remove'); }
      else { root.querySelector('.au-draft')?.remove(); if (!empty.length) addTo(root); for (const row of empty.slice(1)) press(row, 'remove'); }
    });
    guard(root);
    ui.refresh();
  }
  const nothing = root => modes.get(root) === 'some' && !rowsOf(root).some(filled);
  const goes = root => root.closest('dialog, form')?.querySelector('#go, [data-save], #createClass, button[type="submit"]');
  const watched = new WeakSet();
  /** The page's button is off, with the reason beside it, until a class is chosen; the choice stands still while it is sent. */
  function guard(root) {
    const go = goes(root), off = nothing(root);
    if (!go) return;
    if (!watched.has(go)) { watched.add(go); new MutationObserver(() => { if (root.isConnected) guard(root); }).observe(go, { attributes: true, attributeFilter: ['disabled'] }); }
    const matched = Number(/\d+/.exec(root.querySelector('.classroom-audience__count')?.textContent)?.[0] || 0);
    if (off) { if (!go.disabled) go.disabled = true; flag(go, 'data-au-off', true); }
    else if (go.hasAttribute('data-au-off')) { go.removeAttribute('data-au-off'); go.disabled = !matched; }
    const sending = !off && go.disabled && matched > 0;
    if (root.inert !== sending) root.inert = sending;
    const actions = go.parentElement.matches('form') ? go : go.parentElement;
    let why = actions.previousElementSibling?.matches('.au-why') ? actions.previousElementSibling : null;
    if (off && !why) { why = make('p', 'au-why', say('請先選班別', 'Choose a class first')); why.setAttribute('role', 'status'); actions.before(why); }
    else if (!off && why) why.remove();
  }
  function fit(root) {
    if (!modes.has(root)) tidy(root);
    const rows = rowsOf(root), mode = modes.get(root), spare = root.querySelector('.au-draft'), list = [...root.querySelectorAll('.classroom-audience__range-wrapper, .au-draft')];
    if (root.dataset.auMode !== mode) root.dataset.auMode = mode;
    let head = root.querySelector(':scope > .au-head');
    if (!head) {
      head = make('div', 'au-head');
      const sides = make('div', 'app-segments');
      sides.setAttribute('role', 'radiogroup');
      for (const [key, name] of [['all', say('全部學生', 'All pupils')], ['some', say('選擇班別', 'Choose classes')]]) { const node = button('app-segment', name, () => choose(root, key)); node.dataset.key = key; node.setAttribute('role', 'radio'); sides.append(node); }
      const title = gives ? say('派給誰', 'Who gets it') : say('誰可以參加', 'Who can join');
      sides.setAttribute('aria-label', title);
      head.append(make('h3', '', title), sides, make('p', 'au-count'));
      head.lastChild.setAttribute('role', 'status');
      root.prepend(head);
      text(root.querySelector('[data-audience-action="add"]'), say('＋ 再加一組班別', '+ Add another set of classes'));
    }
    for (const node of head.children[1].children) { const on = String(node.dataset.key === mode); if (node.getAttribute('aria-checked') !== on) node.setAttribute('aria-checked', on); }
    // Another set is offered when there is a first one; the last one cannot be taken away.
    flag(root, 'data-au-first', mode === 'some' && !rows.some(filled));
    flag(root, 'data-au-spare', Boolean(spare));
    flag(root, 'data-au-single', list.length < 2);
    list.forEach((row, i) => text(row.querySelector('.au-more'), i ? say(`另一組（${i + 1}）`, `Another set (${i + 1})`) : ''));
    rows.forEach(row => {
      text(row.querySelector('[data-audience-action="remove"]'), say('移除', 'Remove'));
      const column = row.querySelector('.classroom-audience__subject-column'), groups = ticked(row, 'group').length > 0;
      if (groups && !row.dataset.auGroups) row.dataset.auGroups = '1';
      if (!row.querySelector('.au-link')) {
        const name = make('p', 'au-more');
        row.querySelector('.classroom-audience__range').prepend(name);
        column.before(button('au-link', '', () => {
          const open = row.dataset.auGroups === '1';
          row.dataset.auGroups = open ? '0' : '1';
          // Closed means no group is asked for.
          if (open) row.querySelector('[data-audience-action="clear-groups"]:not([hidden])')?.click();
        }));
      }
      text(row.querySelector('.au-link'), row.dataset.auGroups === '1' ? say('不分組別', 'Whole classes instead') : say('只給某些組別…', 'Only some groups…'));
    });
    const [matched = 0, total = 0] = (root.querySelector('.classroom-audience__count')?.textContent.match(/\d+/g) || []).map(Number), none = nothing(root);
    const count = head.lastChild;
    text(count, mode === 'all' ? (gives ? say(`全部 ${total} 位學生都會收到`, `All ${total} pupils will get it`) : say(`全部 ${total} 位學生都可以參加`, `All ${total} pupils can join`))
      : none ? say('還沒有選班別', 'No class chosen yet')
        : !matched ? say('沒有學生符合這個選擇', 'No pupils match this choice')
          : gives ? say(`${matched} 位學生會收到`, matched === 1 ? '1 pupil will get it' : `${matched} pupils will get it`) : say(`${matched} 位學生可以參加`, matched === 1 ? '1 pupil can join' : `${matched} pupils can join`));
    flag(count, 'data-au-look', mode === 'some' && (none || !matched));
  }
  document.addEventListener('change', event => { const root = !own && ui.isPhone() && event.target.closest?.('.classroom-audience'); if (root) tidy(root); });
  document.addEventListener('click', event => {
    const root = !own && ui.isPhone() && event.target.closest?.('.classroom-audience'), action = root && event.target.closest('[data-audience-action]')?.dataset.audienceAction;
    if (action === 'add') { event.preventDefault(); event.stopPropagation(); if (!nothing(root)) draft(root); tidy(root); }
    else if (action) { queueMicrotask(() => tidy(root)); setTimeout(() => tidy(root), 0); }
  }, true);
  const stop = event => {
    if (!ui.isPhone()) return;
    for (const root of document.querySelectorAll('.classroom-audience')) if (nothing(root) && (event.type === 'submit' ? event.target.contains(root) : goes(root)?.contains(event.target))) { event.preventDefault(); event.stopImmediatePropagation(); guard(root); }
  };
  document.addEventListener('click', stop, true);
  document.addEventListener('submit', stop, true);
  ui.each(() => { if (ui.isPhone()) document.querySelectorAll('.classroom-audience').forEach(fit); });
})();
