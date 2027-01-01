/* 欠交功課 on a phone: one class at a time, a row for each pupil with its choices under
   the thumb, and one button to save. Every control below only presses the page's own. */
(function () {
  'use strict';
  const ui = window.BuiOAppUI, { make, say, clean } = ui, $ = id => document.getElementById(id);
  // One word for the children in English, the same as in the rest of the app. The website keeps its own.
  const words = window.BuiI18n;
  if (words?.isEnglish) {
    const plain = words.t, seen = new Set();
    const pupil = key => {
      if (seen.has(key)) return;
      seen.add(key);
      const now = plain(key);
      if (/student/i.test(now) && now !== key) words.register({ [key]: { 'zh-HK': now, 'en-US': now.replace(/(\{?)\bstudent/g, (all, brace) => brace ? all : 'pupil').replace(/\bStudent/g, 'Pupil') } });
    };
    window.t = words.t = (key, vars) => { pupil(key); return plain(key, vars); };
    const marked = () => { for (const node of document.querySelectorAll('[data-i18n], [data-i18n-html], [data-i18n-attr]')) [node.dataset.i18n, node.dataset.i18nHtml, ...(node.dataset.i18nAttr || '').split(';').map(pair => pair.split(':')[1]?.trim())].filter(Boolean).forEach(pupil); };
    document.readyState === 'loading' ? addEventListener('DOMContentLoaded', marked) : marked();
  }
  ui.tabs({ from: '.nav:not(.app-tabs)', items: 'button', icons: ['people', 'person', 'pencil', 'chart', 'target', 'download'], short: ['班別', '科長', '記錄', '學生分析', '班級分析', '匯出'], shortEn: ['Classes', 'Monitors', 'Records', 'Pupils', 'Class', 'Export'] });
  ui.segments('#teacherClassTerm, #classAnalysisTerm, #summaryExportMode, #summaryExportScope');

  const press = (input, value) => { input.value = value; input.dispatchEvent(new Event('change', { bubbles: true })); };
  const text = (node, value) => { if (node.textContent !== value) node.textContent = value; };
  const flag = (node, name, on) => { if (node && node.hasAttribute(name) !== on) node.toggleAttribute(name, on); };
  const kept = (parent, selector, build) => parent.querySelector(selector) || build();
  const button = (className, name, act) => { const node = make('button', className, name); node.type = 'button'; node.addEventListener('click', act); return node; };

  // What was chosen on the phone itself. The page draws everything again after each change.
  const mine = { group: '', show: 'pending', piece: 0, pieces: 0, pupil: '', ran: '', started: false, armed: false };

  // ---------------------------------------------------------------- small parts
  // A message is news only after something was pressed; the page repeats it whenever it draws.
  document.addEventListener('click', event => { if (event.target.closest?.('#saveRecord, #submitRecord, #saveMonitors, #saveAnalysisMadeUp, .teacher-class-save, #deleteRecord, #exportSummary, #uploadWeeklyReport, .app-option')) mine.armed = true; }, true);
  function news() {
    const note = document.querySelector('.main > .notice, .student-message-bottom > .notice');
    if (!note || !mine.armed) return;
    mine.armed = false;
    // An error stays on the page, at the top; it comes up as well when the top is out of sight.
    if (!note.classList.contains('error') || note.getBoundingClientRect().bottom < 60) ui.toast(clean(note.textContent));
  }
  const confirmed = (node, title) => ui.confirmed(node, { title, yes: title });
  /** Buttons side by side for something the page has no list for: [[value, name]]. */
  function sides(row, choices, value, act) {
    row.className = 'app-segments';
    row.replaceChildren(...choices.map(([key, name]) => { const node = button('app-segment', name, () => act(key)); node.setAttribute('aria-checked', String(key === value)); node.setAttribute('role', 'radio'); return node; }));
  }
  const dayName = value => {
    const day = new Date(value + 'T12:00:00');
    return Number.isNaN(day.getTime()) ? '' : new Intl.DateTimeFormat(say('zh-HK', 'en-GB'), { month: say('long', 'short'), day: 'numeric', weekday: say(ui.isPad() ? 'short' : 'long', 'short') }).format(day);
  };
  /** The day as people say it, with the days before and after one press away. */
  function dayPicker(input) {
    if (!input) return;
    const field = input.closest('.field');
    flag(field, 'data-hw-day', true);
    const step = by => { const day = new Date(input.value + 'T12:00:00Z'); day.setUTCDate(day.getUTCDate() + by); press(input, day.toISOString().slice(0, 10)); };
    if (!field.querySelector('.hw-day')) {
      const before = button('hw-step', '', () => step(-1)), after = button('hw-step is-next', '', () => step(1));
      before.setAttribute('aria-label', say('前一天', 'Day before'));
      after.setAttribute('aria-label', say('後一天', 'Day after'));
      const name = make('span', 'hw-day'); name.setAttribute('aria-hidden', 'true');
      field.append(before, name, after);
    }
    const now = input.value === input.max;
    text(field.querySelector('.hw-day'), (now ? say('今天 · ', 'Today · ') : '') + (ui.isPad() ? dayName(input.value).replaceAll(' ', '\u00a0') : dayName(input.value)));
    const next = field.querySelector('.is-next');
    if (next.disabled !== now) next.disabled = now;
  }
  /** 2026-12-26 as 12月26日. */
  const shortDay = value => { const day = new Date(value + 'T12:00:00'); return Number.isNaN(day.getTime()) ? value : new Intl.DateTimeFormat(say('zh-HK', 'en-GB'), { month: say('long', 'short'), day: 'numeric' }).format(day); };
  function days(nodes) { for (const node of nodes) { const words = node.firstChild; if (words?.nodeType === 3 && /^\s*\d{4}-\d\d-\d\d\s*$/.test(words.data)) words.data = shortDay(words.data.trim()); } }
  const field = (id, name) => flag($(id)?.closest('.field'), 'data-hw-' + name, true);

  const about = (title, words) => { const { body } = ui.openSheet(title); words.forEach(text => body.append(make('p', 'hw-about', text))); };

  // One of three is always chosen: a second tap on it leaves it as it is.
  document.addEventListener('click', event => {
    const input = ui.isPhone() && event.isTrusted && event.target.closest?.('.status-options label:not(.made-up-option)')?.querySelector('input');
    // A tap on the box itself has already turned it when this runs.
    if (input && (event.target === input ? !input.checked : input.checked)) { event.preventDefault(); event.stopPropagation(); }
  }, true);

  // ---------------------------------------------------------------- asked, answered or failed
  // “Nothing missing” is said only when the server has said so.
  const asked = { analysis: '', 'class-analysis': '', 'all-users': '' }, turn = {};
  const get = window.fetch;
  window.fetch = function (...args) {
    const answer = get.apply(this, args), name = /\/(class-analysis|analysis|all-users)\?/.exec(String(args[0]?.url || args[0]))?.[1];
    if (name && !/^(?!get$)./i.test(args[1]?.method || 'GET')) {
      const mineNow = turn[name] = (turn[name] || 0) + 1, end = state => { if (mineNow === turn[name]) { asked[name] = state; setTimeout(ui.refresh, 0); } };
      asked[name] = 'loading';
      answer.then(result => end(result.ok ? 'ok' : 'failed'), () => end('failed'));
    }
    return answer;
  };
  const waiting = (app, words) => { const node = app.querySelector('.panel > .empty, .empty'); if (node) { flag(node, 'data-hw-wait', words === null); text(node, words ?? say('正在載入…', 'Loading…')); } };
  /** What could not be loaded, in the middle and with one button, as everywhere in the app. */
  function failed(app) {
    for (const panel of app.querySelectorAll('.buio-loading-panel:not(.buio-loading-floating)')) {
      if (app.querySelector('.hw-fail')) break;
      const again = panel.querySelector('button'), box = make('section', 'hw-closed hw-fail'), picture = make('span', 'hw-round'), sign = again && /登入|Sign in/i.test(again.textContent);
      picture.append(ui.icon(sign ? 'lock' : 'warning'));
      box.append(picture, make('h2', '', sign ? say('請重新登入', 'Please sign in again') : say('未能載入', 'This could not be loaded')), make('p', '', sign ? '' : say('請檢查網絡，再試一次。已儲存的記錄不會受影響。', 'Check the connection and try again. Saved records are safe.')),
        button('app-button', clean(again?.textContent) || say('再試一次', 'Try again'), () => { if (!again || !panel.isConnected) { location.reload(); return; } const node = box.querySelector('.app-button'); node.disabled = true; node.textContent = say('正在載入…', 'Loading…'); again.click(); setTimeout(() => { if (node.isConnected) { node.disabled = false; node.textContent = say('再試一次', 'Try again'); } }, 6000); }));
      // Under the choices that led to it, so that another can be made.
      const place = [...app.querySelectorAll('.panel > .empty')].at(-1);
      (place || panel).before(box);
    }
    const none = app.querySelector('.hw-fail');
    document.documentElement.toggleAttribute('data-hw-fail', Boolean(none));
  }

  // ---------------------------------------------------------------- the bar
  function bar(app) {
    let head = app.querySelector('.bui-bar');
    if (!head) {
      // While the page loads, and when it cannot open.
      head = make('header', 'bui-bar hw-made');
      const back = make('a', 'bui-back', say('返回', 'Back')); back.href = '/';
      head.append(back, make('h1', 'bui-title', say('欠交功課', 'Missing homework')));
      app.prepend(head);
      return;
    }
    const heading = clean(app.querySelector('.panel-head h2')?.textContent);
    if (heading && !head.matches('.hw-made')) text(head.querySelector('.bui-title'), heading);
    const print = $('printRecord'), remove = $('deleteRecord'), hint = clean(app.querySelector('.panel-head .hint')?.textContent);
    if (head.querySelector('.hw-more') || head.matches('.hw-made') || !(hint || print || remove)) return;
    const more = button('app-more hw-more', '⋯', event => {
      event.stopPropagation();
      ui.menu(say('更多', 'More'), [
        print && { text: clean(print.textContent), icon: 'download', disabled: print.disabled, act: () => print.click() },
        remove && { text: clean(remove.textContent), icon: 'trash', danger: true, act: () => confirmed(remove, clean(remove.textContent)) },
        hint && { text: say('這一頁怎樣用', 'About this page'), icon: 'info', act: () => about(say('這一頁怎樣用', 'About this page'), [hint]) },
      ]);
    });
    more.setAttribute('aria-label', say('更多', 'More'));
    head.append(more);
  }

  // ---------------------------------------------------------------- a teacher's classes
  function classes(app) {
    const panel = app.querySelector('.teacher-classes-panel');
    if (!panel) return;
    const cards = [...panel.querySelectorAll('.teacher-class-card')];
    if (!cards.length) return;
    const names = cards.map(card => clean(card.querySelector('.class-badge')?.textContent) + ' ' + clean(card.querySelector('h3')?.textContent));
    if (!names.includes(mine.group)) mine.group = names.find((_, i) => cards[i].querySelector('.missing-record-row')) || names[0];
    const now = names.indexOf(mine.group), rows = [...cards[now].querySelectorAll('.missing-record-row:not(.missing-record-heading)')];
    // Rows stay where they are until the ticks are saved.
    const done = row => Boolean(row.querySelector('.teacher-class-made-up')?.defaultChecked);
    const count = { pending: rows.filter(row => !done(row)).length, done: rows.filter(done).length, all: rows.length };
    const tools = kept(panel, '.hw-tools', () => { const node = make('div', 'hw-tools'); node.append(make('div', 'hw-chips'), make('div', 'app-segments')); panel.prepend(node); return node; });
    const state = JSON.stringify([names, mine.group, mine.show, count]);
    if (tools.dataset.state !== state) {
      tools.dataset.state = state;
      const [chips, show] = tools.children;
      chips.hidden = cards.length < 2;
      chips.replaceChildren(...names.map((name, i) => {
        const left = [...cards[i].querySelectorAll('.missing-record-row:not(.missing-record-heading)')].filter(row => !done(row)).length;
        const node = button('hw-chip', name, () => { mine.group = name; ui.refresh(); });
        if (left) node.append(make('b', '', String(left)));
        node.setAttribute('aria-pressed', String(i === now));
        return node;
      }));
      sides(show, [['pending', say('待補交', 'To do')], ['done', say('已補做', 'Caught up')], ['all', say('全部', 'All')]].map(([key, name]) => [key, name + ' ' + count[key]]), mine.show, key => { mine.show = key; ui.refresh(); });
      show.hidden = !rows.length;
      requestAnimationFrame(() => chips.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' }));
    }
    cards.forEach((card, i) => flag(card, 'data-hw-off', i !== now));
    let shown = 0;
    for (const row of rows) { const off = mine.show !== 'all' && done(row) !== (mine.show === 'done'); flag(row, 'data-hw-off', off); if (!off) shown++; }
    const none = kept(cards[now], '.hw-none', () => { const node = make('p', 'hw-none'); cards[now].append(node); return node; });
    text(none, mine.show === 'pending' ? say('全部都已補做。', 'Everything has been caught up.') : say('還沒有補做的功課。', 'Nothing has been caught up yet.'));
    if (none.hidden !== !(rows.length && !shown)) none.hidden = !(rows.length && !shown);
    flag(cards[now].querySelector('.teacher-class-card-actions'), 'data-app-dock', true);
    changed(cards[now], '.teacher-class-made-up');
  }
  const changed = (box, inputs) => flag(box, 'data-hw-changed', [...box.querySelectorAll(inputs)].some(input => input.checked !== input.defaultChecked));

  // ---------------------------------------------------------------- a day's record
  const LABELS = () => ({ complete: say('完成', 'Done'), missing: say('欠交', 'Missing'), absent: say('缺席', 'Absent') });
  function record(app) {
    const cards = [...app.querySelectorAll('.homework-card')];
    if (!cards.length) { mine.pieces = 0; mine.piece = 0; return; }
    if (cards.length > mine.pieces && mine.pieces) mine.piece = cards.length - 1; // one was just added
    mine.pieces = cards.length;
    mine.piece = Math.min(mine.piece, cards.length - 1);
    const add = $('addTeacherHomework') || $('addHomework'), names = cards.map(card => clean(card.querySelector('.homework-name')?.value)), panel = cards[0].parentElement;
    const strip = kept(panel, '.hw-pieces', () => { const node = make('div', 'hw-pieces hw-chips'); cards[0].before(node); return node; });
    const state = JSON.stringify([names, mine.piece, Boolean(add)]);
    if (strip.dataset.state !== state) {
      strip.dataset.state = state;
      strip.replaceChildren(...cards.map((_, i) => { const node = button('hw-chip', names[i] || say(`功課 ${i + 1}`, `Homework ${i + 1}`), () => { mine.piece = i; ui.refresh(); }); node.setAttribute('aria-pressed', String(i === mine.piece)); return node; }),
        ...(add ? [button('hw-chip is-add', say('新增功課', 'Add'), () => add.click())] : []));
      strip.hidden = cards.length < 2 && !add;
    }
    cards.forEach((card, i) => {
      flag(card, 'data-hw-off', i !== mine.piece);
      const table = card.querySelector('.status-table');
      if (table && !table.hasAttribute('data-app-native')) { table.setAttribute('data-app-native', ''); table.removeAttribute('data-app-table'); }
      const names = LABELS();
      for (const row of table?.tBodies[0]?.rows || []) {
        const options = [...row.querySelectorAll('.status-options input:not([data-made-up])')], on = options.find(input => input.checked)?.value || '';
        if ((row.getAttribute('data-hw-state') || '') !== on) row.setAttribute('data-hw-state', on);
        for (const input of options) if (input.nextSibling?.nodeType === 3 && input.nextSibling.data !== names[input.value]) input.nextSibling.data = names[input.value];
        const tag = row.querySelector('.status-summary .absent');
        if (tag) text(tag, names.absent);
      }
      const input = card.querySelector('.homework-name');
      if (input && !input.placeholder) input.placeholder = say('功課名稱，例如：作業 P.12', 'Name, such as Workbook p. 12');
      count(card);
    });
    const save = $('saveRecord') || $('submitRecord');
    if (save) flag(save.closest('.actions'), 'data-app-dock', true);
  }
  function count(card) {
    const rows = [...(card.querySelector('.status-table')?.tBodies[0]?.rows || [])], names = LABELS(), of = state => rows.filter(row => (row.getAttribute('data-hw-state') || '') === state).length;
    if (!card.querySelector('.status-options')) return;
    const left = of('');
    const line = kept(card, '.hw-count', () => { const node = make('div', 'hw-count'); node.append(make('span'), button('', '', () => {
      // One press for the many who have done it; the few who have not are then changed one by one.
      for (const row of card.querySelectorAll('tr[data-hw-state=""], tbody tr:not([data-hw-state])')) row.querySelector('input[value="complete"]')?.click();
    })); card.querySelector('.homework-title').after(node); return node; });
    text(line.firstChild, [['missing', of('missing')], ['absent', of('absent')], ['complete', of('complete')]].map(([key, n]) => `${names[key]} ${n}`).join('　'));
    text(line.lastChild, left === rows.length ? say('全部設為完成', 'Mark all done') : say(`其餘 ${left} 人設為完成`, `Mark other ${left} done`));
    if (line.lastChild.hidden !== !left) line.lastChild.hidden = !left;
  }
  // The name that is missing may be on a piece that is out of sight.
  document.addEventListener('click', event => {
    if (!event.target.closest?.('#saveRecord, #submitRecord')) return;
    const at = [...document.querySelectorAll('.homework-card')].findIndex(card => !card.querySelector('.homework-name')?.value.trim());
    const open = at >= 0 ? at : [...document.querySelectorAll('.homework-card')].findIndex(card => [...card.querySelectorAll('.status-options')].some(box => !box.querySelector('input:not([data-made-up]):checked')));
    if (open >= 0) mine.piece = open;
  }, true);

  // ---------------------------------------------------------------- on an iPad: a list and its detail
  // The classes, a day's homework or the pupils on the left, what belongs to the chosen one on
  // the right. The parts are the page's and the phone's own; only their places change.
  function beside(app, view) {
    const main = app.querySelector('.main'), panels = [...main?.querySelectorAll(':scope > .panel') || []], pad = ui.isPad();
    const title = (place, words) => { if (!place) return; const node = kept(place, '.app-detail-title', () => { const head = make('h2', 'app-detail-title'), total = place.querySelector(':scope > .analysis-total'); if (total) total.after(head); else place.prepend(head); return head; }); text(node, words || ''); if (node.hidden !== !words) node.hidden = !words; };
    const pupils = [...app.querySelectorAll('.class-analysis-student')];
    if (!pad) {
      ui.split(null);
      for (const node of pupils) flag(node, 'data-hw-off', false);
      return;
    }
    if (view === 'classes' && panels[1]) {
      const cards = [...panels[1].querySelectorAll('.teacher-class-card')], names = cards.map(card => [clean(card.querySelector('.class-badge')?.textContent), clean(card.querySelector('h3')?.textContent)]);
      const it = ui.split(main, panels[0], 'classes');
      ui.rows(panels[0], names.map(([group, subject], i) => ({ key: group + ' ' + subject, text: group + ' ' + subject, badge: [...cards[i].querySelectorAll('.missing-record-row:not(.missing-record-heading)')].filter(row => !row.querySelector('.teacher-class-made-up')?.defaultChecked).length, act: () => { mine.group = group + ' ' + subject; ui.refresh(); it.open(); } })), mine.group);
      title(panels[1], cards.length ? mine.group : '');
    } else if ((view === 'records' || !view) && panels[1]) {
      const cards = [...panels[1].querySelectorAll('.homework-card')], add = $('addTeacherHomework') || $('addHomework'), it = ui.split(main, panels[0], 'records'), names = LABELS();
      ui.rows(panels[0], [...cards.map((card, i) => {
        const all = [...card.querySelectorAll('tr[data-hw-state]')], of = state => all.filter(row => row.getAttribute('data-hw-state') === state).length, locked = !card.querySelector('.status-options');
        return { key: i, text: clean(card.querySelector('.homework-name')?.value) || say(`功課 ${i + 1}`, `Homework ${i + 1}`), note: locked ? '' : ['missing', 'absent'].filter(of).map(state => names[state] + ' ' + of(state)).join('　'), act: () => { mine.piece = i; ui.refresh(); it.open(); } };
      }), ...(add ? [{ key: 'add', icon: 'plus', text: say('新增功課', 'Add homework'), act: () => { add.click(); it.open(); } }] : [])], mine.piece);
      title(panels[1], '');
    } else if (view === 'analysis' && panels[0]) {
      const panel = panels[0], list = $('analysisStudent'), filters = panel.querySelector('.filters');
      const side = kept(panel, '.hw-side', () => { const node = make('div', 'hw-side'); panel.prepend(node); node.append(filters); return node; });
      const it = ui.split(panel, side, 'analysis');
      ui.rows(side, [...list.options].map(option => { const [, name, id] = /^(.*?)(?: \(([^()]*)\))?$/.exec(clean(option.textContent)); return { key: option.value, text: name, note: id || '', act: () => { if (list.value !== option.value) press($('analysisStudent'), option.value); it.open(); } }; }), list.value);
      const chosen = clean(list.selectedOptions[0]?.textContent).replace(/ \([^()]*\)$/, '');
      const node = kept(panel, '.app-detail-title', () => { const head = make('h2', 'app-detail-title'); side.after(head); return head; });
      text(node, chosen); if (node.hidden !== !chosen) node.hidden = !chosen;
    } else if (view === 'class-analysis' && panels[1]) {
      const it = ui.split(main, panels[0], 'class-analysis'), nameOf = node => clean(node.querySelector('.class-analysis-student-name small')?.textContent), ids = pupils.map(nameOf);
      const numbers = pupils.map(node => Number(node.querySelector('.class-analysis-student-count strong')?.textContent) || 0);
      if (!ids.includes(mine.pupil)) mine.pupil = ids[Math.max(0, numbers.indexOf(Math.max(0, ...numbers)))] || '';
      ui.rows(panels[0], pupils.map((node, i) => ({ key: ids[i], text: clean(node.querySelector('.class-analysis-student-name strong')?.textContent), badge: numbers[i], act: () => { mine.pupil = ids[i]; ui.refresh(); it.open(); } })), mine.pupil);
      pupils.forEach((node, i) => { const on = ids[i] === mine.pupil; flag(node, 'data-hw-off', !on); if (node.open !== on) node.open = on; });
      title(panels[1], pupils.length ? clean(pupils[ids.indexOf(mine.pupil)]?.querySelector('.class-analysis-student-name strong')?.textContent) : '');
    } else ui.split(null);
  }

  // ---------------------------------------------------------------- figures
  // On the website a button shows them. Here choosing is enough.
  function run(id, key) { if (mine.ran === key) return; const node = $(id); if (!node || node.disabled) return; mine.ran = key; node.click(); }
  function analysis(app) {
    const year = $('analysisYear'), group = $('analysisClass'), pupil = $('analysisStudent');
    if (pupil.value) run('runAnalysis', ['a', year.value, group.value, pupil.value].join());
    const table = app.querySelector('.analysis-table'), panel = pupil.closest('.panel');
    if (table) {
      if (!table.hasAttribute('data-app-native')) { table.setAttribute('data-app-native', ''); table.removeAttribute('data-app-table'); }
      const inputs = [...table.querySelectorAll('.analysis-made-up')];
      const line = kept(panel, '.hw-total', () => { const node = make('p', 'hw-total'); table.before(node); return node; });
      const done = inputs.filter(input => input.defaultChecked).length, state = `${inputs.length},${done}`;
      if (line.dataset.state !== state) { line.dataset.state = state; line.replaceChildren(make('b', '', String(inputs.length)), make('span', '', say('項欠交', inputs.length === 1 ? 'missing' : 'missing')), make('small', '', say(`已補做 ${done} 項`, `${done} caught up`))); }
      const save = $('saveAnalysisMadeUp');
      if (save) flag(save.closest('.actions') || save, 'data-app-dock', true);
      changed(panel, '.analysis-made-up');
    } else {
      const state = pupil.value ? asked.analysis : asked['all-users'];
      waiting(app, state === 'ok' ? pupil.value ? say('這位學生沒有欠交記錄。', 'This pupil has nothing missing.') : say('這個年級暫時沒有學生。', 'No pupils in this year group yet.') : state === 'failed' ? '' : null);
    }
  }
  function classAnalysis(app) {
    run('runClassAnalysis', ['c', ...['Year', 'Term', 'Class', 'From', 'To'].map(name => $('classAnalysis' + name).value)].join());
    if (!app.querySelector('.class-analysis-student') && !$('runClassAnalysis').disabled && !app.querySelector('.notice')) waiting(app, asked['class-analysis'] === 'ok' ? say('這個時期沒有學生。', 'No pupils in this period.') : asked['class-analysis'] === 'failed' ? '' : null);
    const all = [...app.querySelectorAll('.class-analysis-student')], most = Math.max(1, ...all.map(node => Number(node.querySelector('.class-analysis-student-count strong')?.textContent) || 0));
    for (const node of all) {
      const n = Number(node.querySelector('.class-analysis-student-count strong')?.textContent) || 0, part = Math.round(n / most * 100) + '%';
      if (node.style.getPropertyValue('--part') !== part) node.style.setProperty('--part', part);
      flag(node, 'data-hw-none', !n);
    }
  }
  function exporting(app) {
    const panel = $('summaryExportYear').closest('.panel');
    const hints = [...panel.querySelectorAll(':scope > .hint')].map(node => clean(node.textContent));
    if (hints.length) kept(panel, '.hw-explain', () => { const node = button('hw-explain', say('計算方法和顏色說明', 'How it counts, and the colours'), () => about(say('說明', 'About the report'), hints)); panel.querySelector('.actions').after(node); return node; });
    const file = $('weeklyReportFile');
    if (!file) return;
    const box = file.closest('.report-upload'), words = clean(box.querySelector('.hint')?.textContent);
    const choose = kept(box, '.hw-file', () => { const node = make('label', 'hw-file'); node.htmlFor = 'weeklyReportFile'; node.append(ui.icon('file'), make('span')); file.closest('.field').append(node); return node; });
    text(choose.lastChild, clean(file.closest('.field').querySelector('small')?.textContent) || say('選擇 Excel 檔案', 'Choose an Excel file'));
    if (words) kept(box, '.hw-explain', () => { const node = button('hw-explain', say('上載前要做甚麼', 'Before you upload'), () => about(say('上載前要做甚麼', 'Before you upload'), [words])); box.append(node); return node; });
  }

  // ---------------------------------------------------------------- the rest
  /** A pupil who is not a monitor, told kindly and with a way back. */
  function closed() {
    if (document.querySelector('.hw-layout, .hw-closed') || !/未獲委任為科長|not a subject monitor/.test(document.body.textContent)) return;
    const box = make('section', 'hw-closed'), picture = make('span', 'hw-round'), home = make('a', 'app-button', say('返回首頁', 'Back to home'));
    picture.append(ui.icon('lock'));
    home.href = '/';
    box.append(picture, make('h2', '', say('這裏由科長使用', 'This is for subject monitors')), make('p', '', say('老師選你做科長後，就可以在這裏記錄同學交功課。', 'When a teacher makes you a monitor, you can record homework here.')), home);
    // The page has put its words in place of everything else.
    const app = make('div'), head = make('header', 'bui-bar hw-made'), back = make('a', 'bui-back', say('返回', 'Back'));
    app.id = 'app'; back.href = '/';
    head.append(back, make('h1', 'bui-title', say('欠交功課', 'Missing homework')));
    app.append(head, box);
    [...document.body.childNodes].forEach(node => { if (node.nodeType === 3 || node.id === 'app') node.remove(); });
    document.body.prepend(app);
  }
  document.addEventListener('change', event => {
    if (!ui.isPhone()) return;
    const card = event.target.closest?.('.homework-card');
    if (event.target.matches?.('.teacher-class-made-up, .analysis-made-up, .monitor-check') || card) ui.refresh();
  });

  ui.each(() => {
    if (!ui.isPhone()) return;
    closed();
    const app = $('app');
    if (!app) return;
    bar(app);
    failed(app);
    if (!app.querySelector('.hw-layout')) return;
    if (/^en/.test(document.documentElement.lang)) for (const label of app.querySelectorAll('.field > label')) if (clean(label.textContent) === 'Academic year') label.textContent = 'Year';
    if (!/^en/.test(document.documentElement.lang)) for (const node of app.querySelectorAll('option, .app-segment, label, small, p, h2, h3, button, .hw-tag')) { const words = node.firstChild; if (words?.nodeType === 3 && /Week \d/.test(words.data)) words.data = words.data.replace(/\s*Week (\d+)\s*/g, '第 $1 周'); }
    const view = app.querySelector('.nav button.active')?.dataset.view || '';
    // The page opens on the monitors' list; the app opens on its first tab.
    if (!mine.started) { mine.started = true; if (view === 'monitors' && !/[?&]draft=/.test(location.search)) { app.querySelector('.nav button[data-view="classes"]')?.click(); return; } }
    if (app.dataset.hwView !== view) { app.dataset.hwView = view; mine.ran = ''; }
    for (const [name, ids] of Object.entries({ year: ['monitorYear', 'recordYear', 'analysisYear', 'classAnalysisYear', 'summaryExportYear', 'teacherClassYear'], class: ['monitorClass', 'recordClass', 'analysisClass', 'classAnalysisClass', 'summaryExportClass'],
      main: ['monitorSubject', 'recordSubject', 'analysisStudent', 'studentAssignment'], date: ['classAnalysisFrom', 'classAnalysisTo', 'summaryExportFrom', 'summaryExportTo'] })) ids.forEach(id => field(id, name));
    dayPicker($('recordDate') || $('studentDate'));
    if (view === 'classes') classes(app);
    if (view === 'analysis') analysis(app);
    if (view === 'class-analysis') classAnalysis(app);
    if (view === 'summary-export') exporting(app);
    if (view === 'records' || !view) record(app);
    if (view === 'monitors') {
      const save = $('saveMonitors'), n = document.querySelectorAll('.monitor-check:checked').length;
      flag(save.closest('.actions'), 'data-app-dock', true);
      const line = kept(save.parentElement, 'span', () => { const node = make('span'); save.before(node); return node; });
      text(line, say(`已選 ${n} 位`, `${n} chosen`));
    }
    beside(app, view);
    days(app.querySelectorAll('.missing-record-row > span:first-child, .class-analysis-record-row > span:first-child, .analysis-table tbody td:first-child'));
    news();
  });

  // ---------------------------------------------------------------- leaving with ticks or a record not saved
  // What the form says now, beside what it said before a finger touched it. Drawing it again is not a change.
  let touched = false, first = '', where = '', sentAs = null;
  const EDITS = '.homework-name, .status-options input, .caught-up-check input, .analysis-made-up, .monitor-check';
  const place = () => [...document.querySelectorAll('#app [data-view].active, #app .filters select, #app .filters input')].map(node => node.dataset.view || node.value).join('|');
  function form() {
    const names = [...document.querySelectorAll('.homework-name')].map(node => { const hw = node.dataset.hw, chosen = [...document.querySelectorAll('.status-options input:checked')].filter(input => input.dataset.hw === hw).map(input => input.dataset.student + (input.hasAttribute('data-made-up') ? '+' : input.value)); return [node.value.trim(), chosen]; })
      // A homework just added is nothing to lose: a pupil's has no ticks yet, a teacher's has everybody alike.
      .filter(([name, chosen]) => name || (document.querySelector('#app .nav') ? new Set(chosen.map(item => /(?:complete|missing|absent|\+)$/.exec(item)?.[0])).size > 1 : chosen.length));
    return JSON.stringify([names, [...document.querySelectorAll('.caught-up-check input, .analysis-made-up, .monitor-check')].map(node => node.checked)]);
  }
  function unsaved() {
    const now = place(), is = form();
    if (now !== where || !document.querySelector(EDITS)) { where = now; touched = false; }
    if (!touched) first = is;
    ui.guard?.('hw-form', touched && is !== first ? say('你的改動還沒有儲存。離開的話，改動會消失。', 'Your changes are not saved yet. They will be lost if you leave.') : '');
  }
  for (const type of ['input', 'change', 'click']) addEventListener(type, event => { if (!event.target.closest?.(type === 'click' ? '#addHomework, #addTeacherHomework, .remove-homework' : EDITS)) return; touched = true; ui.refresh(); }, true);
  // Another tab, class, date or pupil inside the page draws the form anew: asked first, too.
  let going = false, wanted = null;
  const drawn = node => node.matches('select') ? ([...node.options].find(option => option.defaultSelected) || node.options[0])?.value : node.defaultValue;
  async function elsewhere(event, back, go) {
    if (going || !touched || form() === first && !wanted) return;
    event.preventDefault(); event.stopImmediatePropagation();
    back?.();
    const asking = Boolean(wanted);
    wanted = go; // a date wheel may report again while the question is up: the last one counts
    if (asking) return;
    ui.refresh();
    await new Promise(done => setTimeout(done, 0)); // the sheet it was chosen in closes first
    const yes = await ui.ask({ title: say('不儲存改動嗎？', 'Leave without saving?'), text: say('你的改動還沒有儲存。離開這裏的話，改動會消失。', 'Your changes are not saved yet. They will be lost if you go on.'), yes: say('不儲存', 'Don’t save'), no: say('留下', 'Stay'), danger: true });
    const act = wanted; wanted = null;
    if (!yes) return;
    touched = false; going = true;
    try { act(); } finally { going = false; }
    ui.refresh();
  }
  addEventListener('change', event => {
    const node = event.target;
    if (!node.matches?.('#app select, #app input[type="date"]')) return;
    const value = node.value, before = drawn(node);
    if (value === before) return;
    void elsewhere(event, () => { node.value = before; }, () => press(node.id && $(node.id) || node, value));
  }, true);
  addEventListener('click', event => {
    const node = event.target.closest?.('#app [data-view], #app [data-edit-record], #runAnalysis');
    if (node) void elsewhere(event, null, () => (node.isConnected ? node : node.id ? $(node.id) : document.querySelector(`#app [data-view="${node.dataset.view}"]`))?.click());
  }, true);
  const send = window.fetch;
  window.fetch = function (...args) {
    const answer = send.apply(this, args), url = String(args[0]?.url || args[0]), method = args[1]?.method || args[0]?.method || 'GET';
    if (/\/api\/homework\//.test(url) && /^(?:PUT|POST)$/i.test(method)) {
      const was = sentAs = form();
      // Saved is what was sent; what was changed since then still counts.
      answer.then(result => { if (!result.ok || sentAs !== was) return; first = was; if (form() === was) touched = false; ui.refresh(); }, () => {});
    }
    return answer;
  };
  ui.each(unsaved);
})();
