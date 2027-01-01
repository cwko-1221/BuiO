/* 考評報告 in the app: each section opens on something to look at, the lists that choose
   the pupils sit in one block, and charts are drawn for a narrow screen. Every control
   below only presses the page's own. */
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
  ui.tabs({ from: '#sidebar', items: '.nav-item', icons: ['folder', 'person', 'people', 'book', 'chart', 'target'], short: ['數據', '學生', '全班', '科目', '分佈', '對比'], shortEn: ['Data', 'Pupil', 'Class', 'Subject', 'Curve', 'Compare'] });
  ui.segments('#compare-mode, #bell-bin-select, #bell-range-select, #bell-theme-select, #subject-bell-bin-select, #student-term-select');

  const text = (node, value) => { if (node && node.textContent !== value) node.textContent = value; };
  const flag = (node, name, on) => { if (node && node.hasAttribute(name) !== on) node.toggleAttribute(name, on); };
  const button = (className, name, act) => { const node = make('button', className, name); node.type = 'button'; node.addEventListener('click', act); return node; };
  const press = view => document.querySelector(`#sidebar [data-view="${view}"]`)?.click();
  const shown = node => Boolean(node) && !node.classList.contains('hidden');

  // ---------------------------------------------------------------- charts for a narrow screen
  // The page makes its charts with Chart.js, sized for a desk. The same charts get bigger
  // letters here, bars lie down so that their names can be read, and each has room to its own need.
  const INK = '#33291f', SOFT = '#5a4d3f';
  // On an iPad a chart with room for it keeps the page's own shape.
  const ROOMY = 520, roomy = box => ui.isPad() && box.clientWidth >= ROOMY;
  function suit(item, config) {
    const canvas = item?.canvas || item, box = canvas?.parentElement;
    if (!ui.isPhone() || !box?.matches('.chart-container') || !config?.options) return config;
    const options = config.options, plugins = options.plugins ||= {}, rows = config.data.labels?.length || 0, sets = config.data.datasets.length;
    const font = (part, size, extra) => { part.font = { ...part.font, size, ...extra }; };
    const legend = plugins.legend ||= {}, labels = legend.labels ||= {};
    const large = roomy(box);
    let height = large ? canvas.id === 'chart-compare' ? Math.max(340, Math.min(620, innerHeight - 440)) : 340 : 280;
    if (legend.display !== false) {
      legend.position = 'bottom';
      Object.assign(labels, { color: INK, usePointStyle: true, boxWidth: 9, boxHeight: 9, padding: 12 });
      font(labels, 13);
      height += Math.ceil(sets / 3) * 26;
    }
    if (config.type === 'bar') {
      const scales = options.scales ||= {}, stands = large && options.indexAxis !== 'y' && (box.clientWidth - 60) / (rows * (Object.values(scales).some(scale => scale.stacked) ? 1 : sets)) >= 46;
      if (options.indexAxis !== 'y' && !stands) {
        options.indexAxis = 'y';
        [scales.x, scales.y] = [scales.y || {}, scales.x || {}];
        const say = plugins.tooltip?.callbacks?.label;
        if (say) plugins.tooltip.callbacks.label = context => say({ ...context, dataset: context.dataset, parsed: { x: context.parsed.y, y: context.parsed.x } });
      }
      const stacked = Object.values(scales).some(scale => scale.stacked);
      if (!stands) height = rows * (stacked ? 48 : Math.max(34, sets * 20 + 12)) + 34 + (legend.display === false ? 0 : 40);
    }
    if (config.type === 'doughnut') { height = ui.isPad() ? 300 : 340; if (plugins.title) plugins.title.display = false; }
    if (config.type === 'radar') height = ui.isPad() ? 340 : 360;
    for (const [name, scale] of Object.entries(options.scales || {})) {
      const ticks = scale.ticks ||= {};
      ticks.color = SOFT;
      font(ticks, 12);
      if (name === 'r') { font(ticks, 11); ticks.stepSize = 25; scale.pointLabels = { ...scale.pointLabels, color: INK }; font(scale.pointLabels, 13); }
      else if (options.indexAxis === 'y' && name === 'y') { ticks.color = INK; ticks.autoSkip = false; ticks.minRotation = ticks.maxRotation = 0; font(ticks, 13); }
      else { ticks.minRotation = 0; ticks.maxRotation = 40; }
      if (scale.max === 100 && name !== 'r') ticks.stepSize = 20;
      if (scale.title?.display) font(scale.title, 12);
    }
    box.style.height = height + 'px';
    return config;
  }
  let real;
  Object.defineProperty(window, 'Chart', { configurable: true, get: () => real, set(chart) { real = chart?.defaults ? class extends chart { constructor(item, config) { super(item, suit(item, config)); } } : chart; } });

  // Turned, or with the sidebar folded, the charts are drawn anew for the room they have.
  const DRAWN = { 'view-student': 'student-term-select', 'view-class': 'class-term-select', 'view-subject': 'subject-subitem-select', 'view-compare': 'compare-subject-select' };
  let width = 0, later = 0, was = false;
  const main = document.querySelector('.main-content') || document.documentElement;
  new ResizeObserver(() => {
    const now = main.clientWidth;
    if (now === width || document.documentElement.hasAttribute('data-rp-print')) return;
    const first = !width;
    width = now;
    const frame = ui.isPad() || was;
    was = ui.isPad();
    if (first || !frame) return;
    clearTimeout(later);
    later = setTimeout(() => {
      dispatchEvent(new Event('resize')); // the score curves follow the window only
      const view = document.querySelector('.view.active'), select = $(DRAWN[view?.id]);
      if (select && shown(view.querySelector('#student-content, #class-content, #subject-content, #compare-content'))) select.dispatchEvent(new Event('change', { bubbles: true }));
      ui.refresh();
    }, 160);
  }).observe(main);

  // ---------------------------------------------------------------- the bar
  function bar(view) {
    const head = document.querySelector('.buio-topbar');
    if (!head) return;
    text(head.querySelector('.bui-title'), clean(view.querySelector('.view-header h2')?.textContent) || document.title);
    if (head.querySelector('.rp-more')) return;
    const more = button('app-more rp-more', '⋯', () => {
      const now = document.querySelector('.view.active'), home = now?.id === 'view-home', data = shown($('data-overview')), pdf = $('btn-export-pdf');
      const something = home ? data : shown(now?.querySelector('#student-content, #class-content, #subject-content, #compare-content')) || Boolean(now?.querySelector('.bell-card[data-bell-index]'));
      ui.menu(say('更多', 'More'), [
        { text: say('匯出這一頁為 PDF', 'Save this page as PDF'), note: something ? '' : say('先選擇要看的內容', 'Choose what to see first'), icon: 'download', disabled: !something || pdf.disabled, act: savePdf },
        home && data && { text: say('清除全部考評數據', 'Delete all assessment data'), icon: 'trash', danger: true, act: clearAll },
      ]);
    });
    more.setAttribute('aria-label', say('更多', 'More'));
    head.append(more);
  }
  /** On paper every table is whole again; the phone's own lists step aside while it is made. */
  function savePdf() {
    const pdf = $('btn-export-pdf'), boxes = ui.isPad() ? [...document.querySelectorAll('.view.active :is(.chart-container, .bell-canvas-wrap)')] : [];
    // Drawn beside the list, the charts keep their shape on the wider paper.
    boxes.map(box => box.clientWidth).forEach((wide, i) => { boxes[i].style.width = wide + 'px'; });
    document.documentElement.setAttribute('data-rp-print', '');
    pdf.click();
    const timer = setInterval(() => { if (pdf.disabled) return; clearInterval(timer); document.documentElement.removeAttribute('data-rp-print'); for (const box of boxes) box.style.width = ''; }, 250);
  }
  const clearAll = () => ui.confirmed($('btn-clear-data'), { title: say('清除全部考評數據？', 'Delete all assessment data?'), yes: say('全部清除', 'Delete everything') });

  // ---------------------------------------------------------------- nothing to show yet
  // Marks that have not come are not the same as no marks.
  let arrived = 'loading';
  const get = window.fetch;
  window.fetch = function (...args) {
    const asked = get.apply(this, args), url = String(args[0]?.url || args[0]);
    if (/\/api\/report\/data(?:$|\?)/.test(url) && !/^(?!get$)./i.test(args[1]?.method || 'GET')) asked.then(answer => { arrived = answer.ok ? 'ok' : 'failed'; }, () => { arrived = 'failed'; }).finally(() => setTimeout(ui.refresh, 0));
    return asked;
  };
  function empty(view, { icon, title, words, name, act }) {
    let box = view.querySelector('.rp-empty');
    if (!box) {
      box = make('div', 'rp-empty');
      const picture = make('span', 'rp-picture');
      picture.append(ui.icon(icon));
      box.append(picture, make('h3'), make('p'), button('app-button', '', () => box.act()));
      view.append(box);
    }
    box.act = act;
    text(box.querySelector('h3'), title);
    text(box.querySelector('p'), words);
    text(box.querySelector('button'), name);
    box.hidden = false;
  }

  // ---------------------------------------------------------------- choosing
  const wanted = {};
  let filling = false;
  document.addEventListener('change', event => { if (!filling && event.target.matches?.('.view select')) wanted[event.target.id] = event.target.value; }, true);
  /** A list left at "choose…" takes the last choice again, or the newest one. */
  function fill(id, last) {
    const select = $(id);
    if (!select || select.value || select.options.length < 2) return false;
    const values = [...select.options].map(option => option.value).filter(Boolean);
    filling = true;
    ui.choose(select, values.includes(wanted[id]) ? wanted[id] : last ? values.at(-1) : values.includes('中文') ? '中文' : values[0]);
    filling = false;
    return true;
  }
  /** Several pupils from one list, with a tick for each. */
  function pickMany(select) {
    const { body, dialog } = ui.openSheet(say('選擇學生', 'Choose pupils'), { at: $('compare-students-filters').querySelector('.rp-many') }), list = make('div', 'app-options'), search = make('input', 'app-search');
    const before = JSON.stringify([...select.selectedOptions].map(option => option.value));
    search.type = 'search'; search.placeholder = say('搜尋姓名或班別', 'Search a name or class'); search.setAttribute('aria-label', search.placeholder);
    let group = null;
    for (const option of select.options) {
      if (option.parentElement !== group && option.parentElement.tagName === 'OPTGROUP') list.append(make('div', 'app-option-group', option.parentElement.label));
      group = option.parentElement;
      const row = button('app-option rp-tick', clean(option.textContent), () => { option.selected = !option.selected; row.setAttribute('aria-selected', String(option.selected)); });
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', String(option.selected));
      list.append(row);
    }
    search.addEventListener('input', () => {
      const words = search.value.trim().toLowerCase();
      for (const row of list.querySelectorAll('.app-option')) row.hidden = !row.textContent.toLowerCase().includes(words);
      for (const name of list.querySelectorAll('.app-option-group')) name.hidden = Boolean(words);
    });
    list.setAttribute('role', 'listbox'); list.setAttribute('aria-multiselectable', 'true');
    body.append(search, list);
    dialog.addEventListener('close', () => { if (JSON.stringify([...select.selectedOptions].map(option => option.value)) !== before) { select.dispatchEvent(new Event('change', { bubbles: true })); ui.refresh(); } });
  }

  // ---------------------------------------------------------------- how a chart is drawn
  /** The page's own settings, carried into a sheet and put back afterwards. */
  function settings(nodes, at) {
    const { body, dialog } = ui.openSheet(say('圖表設定', 'Chart settings'), { at }), box = make('div', 'rp-settings');
    const places = nodes.map(node => { const mark = document.createComment(''); node.before(mark); if (node.matches('#subject-bell-bin-select')) { const field = make('div', 'filter-group'); field.append(make('label', '', say('分數區間', 'Score interval')), node); box.append(field); } else box.append(node); return mark; });
    body.append(box);
    ui.refresh();
    dialog.addEventListener('close', () => { places.forEach((mark, i) => mark.replaceWith(nodes[i])); ui.refresh(); });
  }
  const tune = nodes => { const node = button('rp-tune', say('圖表設定', 'Chart settings'), () => settings(nodes(), node)); node.prepend(ui.icon('gear')); return node; };

  // ---------------------------------------------------------------- one line for each pupil
  const pen = document.createElement('canvas').getContext('2d');
  /** How wide the longest word of these headings is: a column may not be narrower. */
  function widest(names) {
    pen.font = `700 13px ${getComputedStyle(document.body).fontFamily}`;
    return Math.max(...names.flatMap(name => /[^\u0000-\u00ff]/.test(name) ? [name.slice(0, 2)] : name.split(' ')).map(word => pen.measureText(word).width));
  }
  /** The class list by rank. A press shows that pupil's marks in every subject. */
  function ranking() {
    const table = $('class-ranking-table'), wrap = table?.closest('.table-wrap');
    if (!wrap || !table.tHead) return;
    const names = [...table.tHead.rows[0].cells].map(cell => clean(cell.textContent)), rows = [...table.tBodies[0].rows];
    // On an iPad the subjects stand beside the name, if all of them have the room.
    const subjects = names.map((name, i) => i).slice(3, -1).filter(i => !table.tHead.rows[0].cells[i].matches('.subitem-th')), column = Math.max(38, Math.ceil(widest(subjects.map(i => names[i]))) + 6);
    const whole = ui.isPad() && wrap.parentElement.clientWidth - 330 >= subjects.length * column;
    const state = names.join() + whole + column + table.tBodies[0].textContent;
    let list = wrap.parentElement.querySelector('.rp-ranks');
    if (list?.state === state) return;
    if (!list) { list = make('div', 'rp-ranks'); wrap.before(list); }
    list.state = state;
    flag(list, 'data-whole', whole);
    list.style.setProperty('--n', subjects.length);
    list.replaceChildren(...rows.map(row => {
      const cells = [...row.cells], [rank, number, name] = cells.map(cell => clean(cell.textContent)), overall = cells.at(-1).textContent;
      const line = button('rp-rank', '', () => {
        const { body } = ui.openSheet(name, { at: line }), marks = make('div', 'rp-marks');
        body.append(make('p', 'rp-marks-note', say(`第 ${rank} 名 · 班號 ${number} · 總平均 ${overall}`, `Rank ${rank} · No. ${number} · Average ${overall}`)));
        cells.slice(3, -1).forEach((cell, i) => {
          const mark = make('div', cell.matches('.subitem-cell') ? 'is-part' : ''), value = make('b', cell.matches('.high') ? 'high' : cell.matches('.low') ? 'low' : '', clean(cell.textContent));
          mark.append(make('span', '', names[i + 3]), value);
          marks.append(mark);
        });
        body.append(marks);
      });
      const who = make('span', 'rp-who', name);
      who.append(make('small', '', say(`${number} 號`, `No. ${number}`)));
      line.append(make('span', 'rp-place', rank), who, ...whole ? subjects.map(i => make('span', 'rp-cell' + (cells[i].matches('.high') ? ' high' : cells[i].matches('.low') ? ' low' : ''), clean(cells[i].textContent).replace('%', ''))) : [], make('b', '', overall));
      return line;
    }));
    if (whole) { const head = make('div', 'rp-rank rp-head'); head.append(make('span', '', names[0]), make('span', 'rp-who', names[2]), ...subjects.map(i => make('span', 'rp-cell', names[i])), make('span', '', names.at(-1))); list.prepend(head); }
  }

  /** A pupil's marks: one term at a time, and every term of a subject on a press. */
  let term = '';
  /** Where all the terms fit beside the subjects, they are all there. */
  function allTerms(box, terms, rows) {
    const table = make('div', 'rp-terms'), line = (cells, className) => { const node = make('div', className); node.append(...cells.map((cell, i) => make(i ? 'b' : 'span', '', i ? cell : cell.replace(/^└\s*/, '')))); return node; };
    table.style.setProperty('--n', terms.length);
    table.append(line(['', ...terms], 'rp-head'), ...rows.map(row => line(row.cells, row.part ? 'is-part' : '')));
    box.querySelector('.rp-marks').replaceChildren(table);
  }
  ui.segments('.rp-term', { chips: true });
  function details() {
    const table = $('student-detail-table'), wrap = table?.closest('.table-wrap');
    if (!wrap || !table.tHead) return;
    const terms = [...table.tHead.rows[0].cells].slice(1).map(cell => clean(cell.textContent)), rows = [...table.tBodies[0].rows].map(row => ({ part: row.matches('.subitem-row'), cells: [...row.cells].map(cell => clean(cell.textContent)) }));
    if (!terms.includes(term)) term = terms.at(-1);
    const whole = ui.isPad() && wrap.parentElement.clientWidth - 150 >= terms.length * Math.max(76, Math.ceil(widest(terms)) + 14);
    const state = JSON.stringify([terms, rows, term, whole]);
    let box = wrap.parentElement.querySelector('.rp-detail');
    if (box?.state === state) return;
    if (!box) { box = make('div', 'rp-detail'); const select = make('select', 'rp-term'); select.setAttribute('aria-label', say('考績期', 'Term')); select.addEventListener('change', () => { term = select.value; ui.refresh(); }); box.append(select, make('div', 'rp-marks')); wrap.before(box); }
    box.state = state;
    const select = box.querySelector('.rp-term'), at = terms.indexOf(term) + 1, names = JSON.stringify(terms);
    if (select.dataset.names !== names) { select.dataset.names = names; select.replaceChildren(...terms.map(name => { const option = make('option', '', name); option.value = name; return option; })); }
    if (select.value !== term) select.value = term;
    flag(box, 'data-whole', whole);
    if (whole) { allTerms(box, terms, rows); return; }
    box.querySelector('.rp-marks').replaceChildren(...rows.map(({ part, cells }, i) => {
      if (part) { const line = make('div', 'is-part'); line.append(make('span', '', cells[0].replace(/^└\s*/, '')), make('b', '', cells[at])); return line; }
      const line = button('rp-subject', '', () => {
        const { body } = ui.openSheet(cells[0], { at: line }), marks = make('div', 'rp-marks');
        // The parts of a paper follow their subject.
        const own = [rows[i]]; for (let j = i + 1; rows[j]?.part; j++) own.push(rows[j]);
        terms.forEach((name, k) => own.forEach((row, j) => { const mark = make('div', j ? 'is-part' : ''); mark.append(make('span', '', j ? row.cells[0].replace(/^└\s*/, '') : name), make('b', '', row.cells[k + 1])); marks.append(mark); }));
        body.append(marks);
      });
      line.append(make('span', '', cells[0]), make('b', '', cells[at]));
      return line;
    }));
  }
  // ---------------------------------------------------------------- the pupils beside their marks
  let group = '', asked = '';
  /** On an iPad: one class at a time, or everyone whose name fits what is typed. */
  function pupils(view) {
    const select = $('student-select');
    let side = view.querySelector(':scope > .rp-side');
    if (!ui.isPad()) { ui.split(null); return; }
    if (!side) {
      side = make('div', 'rp-side');
      const list = make('select', 'rp-class'), search = make('input', 'app-search'), title = make('h2', 'app-detail-title');
      list.setAttribute('aria-label', say('班別', 'Class'));
      list.addEventListener('change', () => { group = list.value; ui.refresh(); });
      search.type = 'search'; search.placeholder = say('搜尋學生', 'Search pupils'); search.setAttribute('aria-label', search.placeholder);
      search.addEventListener('input', () => { asked = search.value.trim().toLowerCase(); ui.refresh(); });
      side.append(list, search);
      view.prepend(side, title);
    }
    const all = [...select.options].filter(option => option.value).map(option => ({ name: option.value, words: clean(option.textContent), group: option.parentElement.label || '' })), groups = [...new Set(all.map(one => one.group))];
    const chosen = all.find(one => one.name === select.value);
    if (!groups.includes(group)) group = chosen?.group ?? groups[0];
    const list = side.querySelector('.rp-class'), names = JSON.stringify(groups);
    if (list.dataset.names !== names) { list.dataset.names = names; list.replaceChildren(...groups.map(name => { const option = make('option', '', name); option.value = name; return option; })); }
    if (list.value !== group) list.value = group;
    flag(list, 'hidden', groups.length < 2);
    const some = all.filter(one => asked ? one.words.toLowerCase().includes(asked) : one.group === group), it = ui.split(view, side, 'student');
    const last = one => number(one).split(' ').pop();
    const number = one => one.words.slice(0, one.words.length - one.name.length).trim();
    ui.rows(side, some.map(one => ({ key: one.name, text: one.name, note: asked ? number(one) : /^\d+$/.test(last(one)) ? say(`${Number(last(one))} 號`, `No. ${Number(last(one))}`) : '', act: () => { ui.choose(select, one.name); it.open(); } })), select.value);
    let none = side.querySelector('.rp-none');
    if (!none) { none = make('p', 'rp-none', say('找不到這位學生。', 'No pupil by that name.')); side.append(none); }
    none.hidden = some.length > 0;
    text(view.querySelector(':scope > .app-detail-title'), select.value);
    // Beside the list there is always a pupil to look at.
    if (!select.value && all.length) { filling = true; ui.choose(select, all.find(one => one.group === group).name); filling = false; }
  }

  // ---------------------------------------------------------------- each section
  const start = { icon: 'folder', get title() { return say('還沒有考評數據', 'No assessment data yet'); }, get words() { return say('先匯入學校的考評 Excel，便可以在這裏看分析。', 'Import the school’s assessment Excel files first.'); }, get name() { return say('匯入考評檔案', 'Import files'); }, act: () => press('home') };
  ui.each(() => {
    flag($('class-ranking-table'), 'data-app-native', true);
    const view = document.querySelector('.view.active');
    if (!view) return;
    bar(view);
    if (view.id !== 'view-student') ui.split(null);
    text(document.querySelector('.upload-area h3'), say('匯入考評檔案', 'Import assessment files'));
    text(document.querySelector('.upload-area p'), say('學校匯出的 Excel（.xls 或 .xlsx），可以一次選幾個', 'Excel files from the school system (.xls or .xlsx). Several at once is fine.'));
    if (view.id === 'view-home') {
      flag($('data-table'), 'data-app-native', true);
      const wait = !shown($('data-overview')) && arrived !== 'ok', box = view.querySelector('.rp-empty');
      flag(view, 'data-rp-none', wait);
      if (!wait) { if (box) box.hidden = true; return; }
    }
    // “-- choose --” is no choice.
    for (const first of view.querySelectorAll('.filters-row select:not([multiple]) > option[value=""]:first-child')) if (/^\s*[-—]/.test(first.textContent) && !first.hidden) first.hidden = true;
    const old = view.querySelector('.rp-empty'), data = shown($('data-overview'));
    flag(view, 'data-rp-none', !data);
    document.documentElement.toggleAttribute('data-rp-fail', !data && arrived === 'failed');
    if (!data && arrived === 'failed') return empty(view, { icon: 'warning', title: say('未能載入考評數據', 'Marks could not be loaded'), words: say('請檢查網絡，再試一次。已匯入的檔案仍在。', 'Check the connection and try again. Files already added are safe.'), name: say('再試一次', 'Try again'), act: () => location.reload() });
    if (!data && arrived === 'loading') return empty(view, { icon: 'chart', title: say('正在載入考評數據…', 'Loading marks…'), words: '', name: '', act: () => {} });
    if (!data) return empty(view, start);
    if (view.id === 'view-student') {
      flag($('student-detail-table'), 'data-app-native', true);
      pupils(view);
      flag(view, 'data-rp-none', !$('student-select').value);
      if (!$('student-select').value) return empty(view, { icon: 'person', title: say('想看哪一位學生？', 'Which pupil?'), words: say('選擇一位學生，看他各科的成績和走勢。', 'Choose a pupil to see marks and trends in each subject.'), name: say('選擇學生', 'Choose a pupil'), act: () => ui.pick($('student-select')) });
      details();
    } else if (view.id === 'view-class') {
      if (fill('class-grade-select') || fill('class-year-select', true) || fill('class-term-select', true)) return;
      ranking();
    } else if (view.id === 'view-subject') {
      if (fill('subject-select')) return;
      const row = view.querySelector('.bell-inline-actions');
      if (row && !row.querySelector('.rp-tune')) { const parts = [$('subject-bell-bin-select'), $('subject-bell-labels-toggle').parentElement, $('subject-bell-hist-toggle').parentElement]; $('subject-bell-cohort-select').after(tune(() => [...parts, view.querySelector('#subject-bell-bin-select + .app-segments')].filter(Boolean))); }
    } else if (view.id === 'view-bell') {
      const row = view.querySelector('.filters-row');
      if (!row.querySelector('.rp-tune')) { const parts = view.querySelector('.bell-controls-bar'); row.append(tune(() => [parts])); }
    } else if (view.id === 'view-compare') {
      const group = $('compare-students-filters'), select = $('compare-student-select'), chosen = [...select.selectedOptions];
      let field = group.querySelector('.rp-many');
      if (!field) { field = button('rp-many', '', () => pickMany(select)); group.append(field); }
      text(field, chosen.length ? chosen.length > 2 ? say(`${chosen.length} 位學生`, `${chosen.length} pupils`) : chosen.map(option => option.value).join(say('、', ', ')) : say('未選擇', 'None yet'));
      const none = $('compare-mode').value === 'students' && !chosen.length;
      flag($('compare-content'), 'data-rp-off', none);
      if (none) return empty(view, { icon: 'people', title: say('比較幾位學生', 'Compare pupils'), words: say('選擇兩位或以上的學生，看他們同一科的走勢。', 'Choose two or more pupils to see their trend in one subject.'), name: say('選擇學生', 'Choose pupils'), act: () => pickMany(select) });
    }
    if (old && !old.hidden) old.hidden = true;
  });

  // Files that have not gone up yet would have to be chosen again.
  ui.each(() => { const going = $('upload-progress'); ui.guard?.('rp-upload', going && !going.classList.contains('hidden') ? say('檔案仍在匯入。離開的話，未完成的檔案要重新選擇。', 'Files are still being imported. The rest must be chosen again if you leave.') : ''); });
})();
