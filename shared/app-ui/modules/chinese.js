// 中文 and 英文拼字: the two modules are built alike, and modules/english.js loads this file.
// Pages: /<module>/student (list), /practice (one word at a time) and /teacher.
(function () {
  'use strict';
  const { each, make, say, clean, isPhone, tabs, bar, segments, menu, ask, icon, refresh, toast } = BuiOAppUI;
  const $ = (selector, from = document) => from.querySelector(selector);
  const english = BuiOAppUI.section === 'english', page = location.pathname.replace(/\/$/, '').split('/').pop();
  const put = (node, name, value = '') => { if (node && node.getAttribute(name) !== value) node.setAttribute(name, value); };
  const text = (node, value) => { if (node && node.textContent !== value) node.textContent = value; };
  /** The words of a button without the small picture typed in front of them. */
  const plain = node => { if (node && /^[^\p{L}\p{N}「（(“]+/u.test(node.textContent) && !node.firstElementChild) node.textContent = clean(node.textContent.replace(/^[^\p{L}\p{N}「（(“]+/u, '').replace(/\s*[→▸▾]\s*$/u, '')); };
  const name = () => english ? say('英文拼字', 'Spelling') : say('中文', 'Chinese');

  bar({ bar: '.topbar', back: '.btn-back', title: 'h1', drop: '.user' });
  segments('.lg-mode');
  // While the page still waits for its lists there is a way back already.
  bar({ bar: '.lg-wait', back: 'a', title: 'strong' });
  each(() => {
    const own = $('.topbar'), wait = $('.lg-wait');
    if (own || !isPhone()) return wait?.remove();
    if (wait || !document.body || !$('#root')) return;
    const head = make('header', 'lg-wait'), link = make('a', '', say('返回', 'Back'));
    link.href = '/';
    head.append(link, make('strong', '', name()));
    $('#root').before(head);
  });

  // ------------------------------------------------------------ leaving a screen inside the page
  // Its own "back" button is hidden; the arrow of the bar presses it.
  document.addEventListener('click', event => {
    if (!isPhone() || !event.target.closest?.('.topbar .btn-back')) return;
    const inner = back();
    if (!inner) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    inner();
    scrollTo(0, 0);
    refresh();
  }, true);
  function back() {
    if (page !== 'teacher') return null;
    // The page keeps one pupil's answers below the assignment until it is drawn again.
    if (view === 'attempt') return () => { state.attemptDetail = null; render(); };
    const button = $('.container > div .btn-back:not(.assignment-item-form .btn-back)');
    return view === 'main' || !button ? null : () => button.click();
  }

  if (page === 'practice') {
    let kept = '';
    each(() => {
      const reason = typeof state === 'object' && (state.recording || state.submitting) ? say('正在錄音和評分，離開便要再讀一次。', 'You are recording. If you leave, you will have to read it again.') : '';
      if (reason !== kept) { kept = reason; BuiOAppUI.guard?.('language-practice', reason); }
    });
  }

  // ------------------------------------------------------------ teachers
  let view = 'main', tab = 'list', mode = 'bank', adding = false;
  const nav = make('nav', 'nav lg-nav');
  nav.hidden = true;
  if (page === 'teacher') {
    const names = { list: ['作業', 'Assignments'], make: ['出題', 'Create'], bank: ['題庫', 'Bank'] };
    Object.keys(names).forEach(id => {
      const button = make('button', '', say(...names[id]));
      button.type = 'button';
      button.dataset.to = id;
      button.addEventListener('click', () => go(id));
      nav.append(button);
    });
    document.addEventListener('DOMContentLoaded', () => document.body.append(nav));
    if (document.body) document.body.append(nav);
    tabs({ from: '.lg-nav', items: 'button', icons: ['folder', 'plus', 'book'] });
  }
  function go(id) {
    for (let i = 0; i < 3 && where() !== 'main'; i++) { const inner = $('.container > div .btn-back'); if (!inner) break; inner.click(); }
    adding = false;
    tab = id;
    if (id === 'bank') $('.lg-entry, .container > .card[style*="cursor"]')?.click();
    refresh();
  }
  function where() {
    const box = $('.container');
    if (!box) return '';
    if (typeof state === 'object') {
      if (state.selected) return state.attemptDetail ? 'attempt' : 'detail';
      if (state.browse) return 'browse';
      if (state.bankAdmin) return state.bankAdmin.category ? 'items' : 'bank';
    }
    return 'main';
  }

  /** Runs a button that asks "are you sure" with the app's own question. */
  async function sure(button) {
    const old = window.confirm;
    let asked = '';
    const press = answer => { window.confirm = words => { asked = words; return answer; }; passing = true; try { button.click(); } finally { window.confirm = old; passing = false; } };
    press(false);
    if (asked && await ask({ title: say('刪除', 'Delete'), text: asked, yes: say('刪除', 'Delete'), danger: true })) press(true);
  }
  let passing = false;
  document.addEventListener('click', event => { const row = isPhone() && !event.target.closest('button') && event.target.closest('.lg-attempts tbody tr'); if (row) $('button', row)?.click(); });
  document.addEventListener('click', event => {
    const button = event.target.closest?.('.lg-delete');
    if (!button || passing || !isPhone()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    sure(button);
  }, true);

  function teacher() {
    const box = $('.container');
    if (!box) return;
    view = where();
    put(document.body, 'data-view', view);
    if (view === 'bank' || view === 'items') tab = 'bank'; else if (view === 'main' && tab === 'bank') tab = 'list';
    put(document.body, 'data-tab', tab);
    const hidden = !['main', 'bank'].includes(view);
    if (nav.hidden !== hidden) nav.hidden = hidden;
    [...nav.children].forEach(button => { if (button.classList.contains('active') !== (button.dataset.to === tab)) button.classList.toggle('active', button.dataset.to === tab); });
    const head = $('.topbar'), part = $('.container > div:not(.page-head)');
    const title = { main: tab === 'make' ? say('出題', 'Create') : name(), bank: say('題庫', 'Question bank'), browse: say('選 5 題', 'Pick 5'), items: state.bankAdmin?.category || '', detail: state.selected?.title || '', attempt: state.attemptDetail?.studentName || '' }[view];
    text($('h1', head), title || name());

    if (view === 'main') main(box);
    if (view === 'browse') {
      const status = part.children[0];
      put(status, 'data-app-dock');
      status.classList.add('lg-pick');
      part.classList.add('lg-list');
      [...part.children[1].children].forEach(row => { row.classList.add('lg-row'); row.toggleAttribute('data-on', $('input', row)?.checked); });
    }
    if (view === 'bank') part.classList.add('lg-bank');
    if (view === 'items') {
      part.classList.add('lg-list');
      const form = $('.card', part), grid = form?.nextElementSibling;
      form.classList.add('lg-form');
      form.hidden = !adding;
      for (const row of grid?.children || []) {
        row.classList.add('lg-row');
        const button = row.querySelector(':scope > button');
        if (button && !button.classList.contains('lg-delete')) { button.classList.add('lg-delete'); button.setAttribute('aria-label', clean(button.textContent)); button.replaceChildren(icon('trash')); }
      }
      if (!$('.lg-add', head)) {
        const add = make('button', 'app-more lg-add');
        add.type = 'button';
        add.setAttribute('aria-label', say('新增題目', 'Add an item'));
        add.append(icon('plus'));
        add.addEventListener('click', () => { adding = !adding; refresh(); if (adding) scrollTo(0, 0); });
        head.append(add);
      }
      put($('.lg-add', head), 'aria-expanded', String(adding));
    } else adding = false;
    if (view === 'detail') detail(head, part);
    // A picture to be chosen shows a drawing, and a field on a phone has room for its name only.
    for (const input of document.querySelectorAll('.assignment-item-form input[type="file"], .lg-form input[type="file"]')) {
      const box = input.parentElement, spot = [...box.children].find(node => node.tagName === 'DIV' && (node.style.backgroundSize || node.matches('.item-image-preview')));
      if (!spot) continue;
      let row = box, part = spot;
      while (row && !row.querySelector('input[type="text"]')) { part = row; row = row.parentElement; }
      if (!row) continue;
      row.classList.add('lg-fields');
      part.classList.add('lg-picture-place');
      spot.classList.add('lg-picture');
      if (!spot.firstElementChild && spot.textContent && spot.textContent !== '...') spot.replaceChildren(icon('camera'));
    }
    for (const field of document.querySelectorAll('.assignment-item-form input, .lg-form input')) { if (field.placeholder.startsWith('Traditional character')) field.placeholder = 'Character'; const short = field.placeholder.replace(/\s*(?:[（(—]|[，,]\s*(?:例如|e\.g)).*$/, ''); if (short !== field.placeholder) field.placeholder = short; }
    for (const table of document.querySelectorAll('.container table')) {
      put(table, 'data-app-native');
      if (table.hasAttribute('data-app-table')) table.removeAttribute('data-app-table');
      table.classList.add(table.tHead.rows[0].cells.length > 5 ? 'lg-attempts' : 'lg-items');
    }
  }
  function main(box) {
    const [entry, bank, own, list] = [...box.children].filter(node => !node.matches('.page-head, .lg-mode, .app-segments'));
    if (!list) return;
    entry.classList.add('lg-entry');
    bank.classList.add('lg-card');
    own.classList.add('lg-card');
    list.classList.add('lg-classes');
    put(bank, 'data-mode', 'bank');
    put(own, 'data-mode', 'own');
    put(document.body, 'data-mode', mode);
    put($('.btn-primary', own).parentElement, 'data-app-dock');
    document.querySelectorAll('.lg-card .btn').forEach(plain);
    if (!$('.lg-mode', box)) {
      const select = make('select', 'lg-mode');
      select.setAttribute('aria-label', say('出題方法', 'How to create'));
      select.append(new Option(say('從題庫選題', 'From the bank'), 'bank'), new Option(say('自己出題', 'Write my own'), 'own'));
      select.value = mode;
      select.addEventListener('change', () => { mode = select.value; refresh(); });
      bank.before(select);
    }
    for (const card of list.querySelectorAll('.assignment-card')) {
      const fold = $(':scope > .badge.info', card);
      if (fold) { card.classList.add('lg-class'); card.toggleAttribute('data-open', Boolean(card.nextElementSibling && !card.nextElementSibling.matches('.assignment-card'))); }
    }
  }
  function detail(head, part) {
    const buttons = $('.row.between > .row', part);
    part.classList.add('lg-detail');
    if (!buttons || $('.lg-more', head)) return;
    const more = make('button', 'app-more lg-more');
    more.type = 'button';
    more.setAttribute('aria-label', say('更多', 'More'));
    more.append(icon('more'));
    more.addEventListener('click', () => {
      const [turn, remove] = $('.lg-detail .row.between > .row').children;
      menu(clean($('.topbar h1').textContent), [
        { text: clean(turn.textContent), icon: state.selected.status === 'published' ? 'hide' : 'send', act: () => turn.click() },
        { text: clean(remove.textContent), icon: 'trash', danger: true, act: () => sure(remove) }
      ]);
    });
    head.append(more);
  }

  /** Nothing here yet: a drawing, and the way to begin. */
  function nothing() {
    const card = $('.card.empty, .container .empty');
    if (!card || $('.app-icon', card)) return;
    card.prepend(icon(card.closest('.lg-classes') ? 'folder' : 'book'));
    if (!card.closest('.lg-classes')) return;
    const begin = make('button', 'btn btn-primary', say('出題', 'Create'));
    begin.type = 'button';
    begin.addEventListener('click', () => document.querySelectorAll('.app-tab')[1]?.click());
    card.append(begin);
  }

  // ------------------------------------------------------------ pupils
  function student() {
    text($('.topbar h1'), name());
    const box = $('.container');
    if (!box) return;
    for (const card of box.querySelectorAll('.assignment-card')) {
      const score = $('.score', card), done = /^\d/.test(score.textContent.trim());
      if (score.dataset.state === 'new' && !done) continue;
      if (!score.dataset.state) score.dataset.state = done ? 'done' : 'new';
      if (!done && score.textContent !== say('開始', 'Start')) score.textContent = say('開始', 'Start');
      // Begun, not finished: the list still has it under what is to be done.
      let above = card.previousElementSibling;
      while (above && above.tagName !== 'H2') above = above.previousElementSibling;
      if (done && above && ['c.pending', 'e.pending'].some(key => above.textContent === window.BuiI18n?.t(key)) && score.dataset.state !== 'new') { score.dataset.state = 'new'; score.textContent = say('繼續', 'Continue'); }
    }
    const empty = $('.card.empty', box);
    if (empty && !$('.app-icon', empty)) empty.prepend(icon('check'));
    if (!$('.lg-hero') && (empty || $('.assignment-card', box))) {
      const hero = make('div', 'bui-hero lg-hero'), hello = clean($('.topbar .user')?.textContent || '').split(/\s*[・·(（]/)[0];
      hero.style.setProperty('--hero', `url('/shared/art/${english ? 'english' : 'chinese'}.webp')`);
      hero.style.setProperty('--hero-wall', english ? '#a9cfe4' : '#f2cb98');
      hero.append(make('h1', '', say('你好，' + hello + '！', 'Hi, ' + hello + '!')));
      box.prepend(hero);
    }
  }
  // Refused by the phone itself: the page speaks of a browser, and there is none here.
  // The name in the phone's Settings: the phone's language decides it, not the page's. Android has the Chinese name only.
  const APP = /Android/.test(navigator.userAgent) || /^zh/i.test(navigator.language) ? '杯澳學習平台' : 'BuiO Learning';
  const microphone = () => /Android/.test(navigator.userAgent)
    ? say(`未能使用麥克風。請到手機「設定」→「應用程式」→「${APP}」→「權限」，開啟「麥克風」，再回來讀一次。`, `${APP} cannot use the microphone. Open the phone’s Settings → Apps → ${APP} → Permissions, turn on Microphone, then come back and read again.`)
    : say(`未能使用麥克風。請到 ${isPhone() ? 'iPhone' : 'iPad'}「設定」→「${APP}」，開啟「麥克風」，再回來讀一次。`, `${APP} cannot use the microphone. Open ${isPhone() ? 'iPhone' : 'iPad'} Settings → ${APP}, turn on Microphone, then come back and read again.`);
  let answered = '';
  function practice() {
    const told = $('.message-card');
    if (told && told.textContent === window.BuiI18n?.t('c.noMic')) told.textContent = microphone();
    document.querySelectorAll('.tts-btn, .record-btn, .message-card').forEach(plain);
    put($('.tts-btn'), 'data-app-icon', 'sound');
    const record = $('.record-btn');
    if (record) put(record, 'data-app-icon', record.classList.contains('recording') ? 'stop' : 'mic');
    const next = $('.container > .btn-block');
    if (next && !next.parentElement.matches('[data-app-dock]')) { const dock = make('div', 'lg-dock'); dock.setAttribute('data-app-dock', ''); next.before(dock); dock.append(next); }
    // The answer to what was just done is never below the button that stays on screen.
    if (told && next) next.parentElement.prepend(told);
    // Reading once more is the next thing to do: its button comes up beside the answer.
    const said = told && record ? told.textContent : '';
    if (said && said !== answered) requestAnimationFrame(() => scrollTo(0, document.documentElement.scrollHeight));
    answered = said;
    const party = $('.container > .card > h1');
    put(document.body, 'data-view', party ? 'done' : 'practice');
    if (party && !$('.app-icon', party)) party.replaceChildren(icon('trophy'));
    for (const card of document.querySelectorAll('.container > .card')) if (!card.dataset.part) card.dataset.part = $('#hanzi-writer-target', card) ? 'write' : $('.record-btn, .btn-success', card) ? 'say' : 'done';
    const slots = $('.word-row');
    if (slots) slots.style.setProperty('--letters', slots.children.length);
    const art = $('div.item-image');
    if (art && !$('.app-icon', art)) art.replaceChildren(icon('image'));
  }

  // How a recording came out, in words a teacher uses; and a player without the browser's own menu.
  function plainWords() {
    for (const node of document.querySelectorAll('.container :is(div, p, span)')) {
      if (node.firstElementChild || !/ms\b|SNR/.test(node.textContent)) continue;
      const words = node.textContent.replace(/\s*[・·]\s*(\d+)\s*ms\b/, (_, ms) => say(' · ' + (ms / 1000).toFixed(1) + ' 秒', ' · ' + (ms / 1000).toFixed(1) + ' s')).replace(/\s*[・·]\s*SNR\s*[\d.\-—]*\s*dB/, '');
      text(node, words);
    }
    for (const node of document.querySelectorAll('.assignment-card .sub')) if (/^1 (assignment|practice)s$/.test(node.textContent)) node.textContent = node.textContent.slice(0, -1);
    for (const player of document.querySelectorAll('audio')) put(player, 'controlslist', 'nodownload noplaybackrate');
  }

  each(() => {
    if (!isPhone() || !$('.topbar')) return;
    if (page === 'teacher') { teacher(); nothing(); plainWords(); }
    else if (page === 'student') student();
    else if (page === 'practice') {
      practice();
      if (BuiOAppUI.isPad() && document.body.dataset.view === 'practice') put(document.documentElement, 'data-app-play', 'any');
      else document.documentElement.removeAttribute('data-app-play');
    }
  });
})();
