// 數學練習: the pupils' start page, the exercise, the progress page and the teachers' lists.
(function () {
  'use strict';
  const { each, make, say, clean, isPhone, tabs, ask, toast } = BuiOAppUI;
  let page = (location.pathname.replace(/\/$|\.html$/g, '').split('/').pop() || 'math');
  const $ = (selector, from = document) => from.querySelector(selector);
  const text = (node, value) => { if (node && node.textContent !== value) node.textContent = value; };
  const title = value => text($('.bui-bar .bui-title'), value);
  const tiersOpen = () => page === 'dashboard' && location.hash === '#tiers';

  tabs({ from: '.navbar-nav', items: 'a', icons: ['people', 'book', 'gear'], short: ['學生', '題目', '級別'] });

  // ------------------------------------------------------------ teachers' tabs
  // One address of its own for each: the list of pupils, the topics and the levels.
  function teacherNav() {
    let list = $('.navbar-nav');
    if (!list && page === 'teacher-topics') {
      list = make('ul', 'navbar-nav');
      list.setAttribute('data-app-made', '');
      $('.bui-bar').append(list);
    }
    if (!list) return;
    if (page === 'dashboard' && !list.dataset.app && $('#teacher-topics-nav')?.hidden !== false) return;
    if (!list.dataset.app) {
      list.dataset.app = '1';
      const link = (href, name) => { const item = make('li'), a = make('a', '', name); a.href = href; item.append(a); return item; };
      list.replaceChildren(link('/dashboard.html', say('學生', 'Pupils')), link('/teacher-topics.html', say('題目', 'Topics')), link('/dashboard.html#tiers', say('級別', 'Levels')));
    }
    const on = page === 'teacher-topics' ? 1 : tiersOpen() ? 2 : 0;
    const links = [...list.querySelectorAll('a')], late = !links[on].classList.contains('active');
    links.forEach((a, i) => a.classList.toggle('active', i === on));
    if (late) setTimeout(BuiOAppUI.refresh);
    const back = $('.bui-back');
    if (back.getAttribute('href') !== '/') back.setAttribute('href', '/');
  }

  // ------------------------------------------------------------ progress page
  let query = '';
  function pupilList(select) {
    let box = $('.ml-pupils');
    if (!box) {
      box = make('section', 'ml-pupils');
      const search = make('input', 'ml-search');
      search.type = 'search';
      search.placeholder = say('搜尋學生', 'Search pupils');
      search.setAttribute('aria-label', search.placeholder);
      search.addEventListener('input', () => { query = search.value.trim().toLowerCase(); filter(); });
      box.append(search, make('div', 'ml-list'));
      select.closest('.main-content').querySelector('#dashboard-content').before(box);
    }
    const options = [...select.options].filter(option => option.value);
    const list = $('.ml-list', box);
    if (list.childElementCount !== options.length) {
      list.replaceChildren(...options.map(option => {
        // "S901 - 陳小明 (120題, 80%)": the page writes the figures into the option's name.
        const name = clean(option.textContent), figures = name.match(/[（(]([^（()）]*)[)）]\s*$/)?.[1] || '';
        const row = make('button', 'ml-row'), words = make('span', 'ml-words'), rate = figures.match(/([\d.]+)\s*%/)?.[1];
        row.type = 'button';
        const plain = clean(name.replace(/\s*[（(][^（()）]*[)）]\s*$/, '')).replace(option.value, '').replace(/^[\s\-–—·:：.]+/, '');
        words.append(make('b', '', plain || name), make('small', '', clean(option.value + (figures ? ' · ' + figures.replace(/[,，、]?\s*[^\d,，、]*[\d.]+\s*%.*$/, '') : ''))));
        row.append(make('i', 'ml-face', (plain || name)[0]), words);
        if (rate !== undefined && !/^0(\D|$)/.test(figures)) { const mark = make('em', 'ml-rate', Math.round(rate) + '%'); mark.dataset.level = rate >= 70 ? 'high' : rate >= 50 ? 'mid' : 'low'; row.append(mark); }
        row.addEventListener('click', () => { select.value = option.value; select.dispatchEvent(new Event('change', { bubbles: true })); scrollTo(0, 0); BuiOAppUI.refresh(); });
        return row;
      }));
      filter();
    }
  }
  function filter() {
    let shown = 0;
    for (const row of document.querySelectorAll('.ml-pupils .ml-row')) { row.hidden = Boolean(query) && !row.textContent.toLowerCase().includes(query); if (!row.hidden) shown++; }
    const list = $('.ml-pupils .ml-list');
    list.dataset.empty = shown ? '' : say('找不到學生', 'No pupil found');
  }
  /** The pupil now shown, with a way back to the list. */
  function chosen(select) {
    let head = $('.ml-chosen');
    if (!head) {
      head = make('div', 'ml-chosen');
      const change = make('button', 'ml-change', say('換學生', 'Change'));
      change.type = 'button';
      change.addEventListener('click', () => { select.value = ''; select.dispatchEvent(new Event('change', { bubbles: true })); scrollTo(0, 0); BuiOAppUI.refresh(); });
      head.append(make('i', 'ml-face'), make('b'), change);
      $('#dashboard-content').before(head);
    }
    const row = [...document.querySelectorAll('.ml-pupils .ml-row')][select.selectedIndex - 1];
    text($('b', head), $('b', row || head).textContent);
    text($('.ml-face', head), $('b', head).textContent[0] || '');
  }

  const PANELS = [['skills', say('能力', 'Skills')], ['weak', say('要加強', 'To improve')], ['time', say('用時', 'Time')]];
  function panels() {
    const content = $('#dashboard-content'), sections = document.querySelectorAll('#dashboard-content .chart-section .chart-card');
    if (sections.length < 4) return;
    ['skills', 'bars', 'weak', 'time'].forEach((name, i) => { if (sections[i].dataset.panel !== name) sections[i].dataset.panel = name; });
    if (!content.dataset.panel) content.dataset.panel = 'skills';
    if (!$('.ml-segments')) {
      const box = make('div', 'app-segments ml-segments');
      box.setAttribute('role', 'radiogroup');
      for (const [name, label] of PANELS) {
        const button = make('button', 'app-segment', label);
        button.type = 'button';
        button.dataset.to = name;
        button.setAttribute('role', 'radio');
        button.addEventListener('click', () => { content.dataset.panel = name; BuiOAppUI.refresh(); });
        box.append(button);
      }
      $('#overview-cards').after(box);
    }
    for (const button of document.querySelectorAll('.ml-segments button')) { const on = String(button.dataset.to === content.dataset.panel); if (button.getAttribute('aria-checked') !== on) button.setAttribute('aria-checked', on); }
  }

  const level = rate => rate >= 70 ? 'high' : rate >= 50 ? 'mid' : 'low';
  const words = label => Array.isArray(label) ? label.join('') : String(label);
  // Names do not fit round a radar on a phone. The corners carry numbers, and the
  // list under it says what each one is, how well it goes, and starts an exercise.
  function radars() {
    if (!window.Chart?.getChart) return;
    const pupil = !$('.navbar-nav')?.dataset.app;
    for (const cell of document.querySelectorAll('.radar-tier-cell')) {
      const chart = window.Chart.getChart($('canvas', cell));
      if (!chart || $('.ml-skills', cell)) continue;
      const labels = chart.options.scales.r.pointLabels, names = [...chart.data.labels], rates = [...chart.data.datasets[0].data];
      labels.callback = (_, i) => String(i + 1);
      labels.font = { size: 13, weight: 700 };
      labels.padding = 4;
      chart.options.layout.padding = 4;
      chart.options.scales.r.ticks.display = false;
      chart.options.plugins.tooltip.enabled = false;
      const act = chart.options.onClick;
      chart.options.onClick = undefined;
      chart.update('none');
      const list = make('ol', 'ml-skills');
      names.forEach((name, i) => {
        const item = make('li'), row = make(pupil && act ? 'button' : 'div', 'ml-skill'), bar = make('span', 'ml-bar'), fill = make('span');
        if (row.tagName === 'BUTTON') {
          row.type = 'button';
          // The page's own press finds its topic by the place of its label.
          row.addEventListener('click', async () => {
            const press = answer => {
              const spot = chart.scales.r.getPointPosition(i, chart.scales.r.drawingArea + 22), question = window.confirm;
              let asked = '';
              window.confirm = words => { asked = words; return answer; };
              try { act.call(chart, { x: spot.x, y: spot.y }, [], chart); } finally { window.confirm = question; }
              return asked;
            };
            if (await ask({ title: words(name), text: press(false), yes: say('開始練習', 'Start') })) press(true);
          });
        }
        fill.style.width = rates[i] + '%';
        bar.dataset.level = level(rates[i]);
        bar.append(fill);
        row.append(make('i', 'ml-no', String(i + 1)), make('span', 'ml-name', words(name)), make('b', '', Math.round(rates[i]) + '%'), bar);
        item.append(row);
        list.append(item);
      });
      cell.append(list);
    }
  }
  // One level at a time: all four together are as long as seven screens.
  let shown = -1;
  function levels() {
    const grid = $('.radar-tier-grid'), cells = grid ? [...grid.children].filter(node => node.matches('.radar-tier-cell')) : [];
    if (cells.length < 2) return;
    if (shown < 0 || shown >= cells.length) shown = 0;
    if (!$('.ml-levels', grid)) {
      const box = make('div', 'app-segments is-chips ml-levels');
      box.setAttribute('role', 'radiogroup');
      cells.forEach((cell, i) => {
        const head = clean($('.radar-tier-head > span:nth-child(2)', cell)?.textContent || ''), part = head.match(/(\d+) *(?:\/|of) *\d+/)?.[1];
        const button = make('button', 'app-segment', (head.split(/ *等級| *[Tt]ier| *[Ll]evel| *·/)[0] || String(i + 1)) + (part ? ' ' + part : ''));
        button.type = 'button';
        button.setAttribute('role', 'radio');
        button.addEventListener('click', () => { shown = i; BuiOAppUI.refresh(); });
        box.append(button);
      });
      grid.prepend(box);
    }
    cells.forEach((cell, i) => { if (cell.hasAttribute('data-off') !== (i !== shown)) cell.toggleAttribute('data-off', i !== shown); });
    [...$('.ml-levels', grid).children].forEach((button, i) => { const on = String(i === shown); if (button.getAttribute('aria-checked') !== on) button.setAttribute('aria-checked', on); });
  }
  function times() {
    const canvas = $('#time-chart'), chart = canvas && window.Chart?.getChart?.(canvas), box = $('#time-chart-container');
    if (!chart || canvas.dataset.app) return;
    canvas.dataset.app = '1';
    $('.ml-times', box)?.remove();
    const list = make('ol', 'ml-skills ml-times'), values = chart.data.datasets[0].data, most = Math.max(1, ...values);
    chart.data.labels.forEach((name, i) => {
      const item = make('li'), row = make('div', 'ml-skill'), bar = make('span', 'ml-bar'), fill = make('span');
      fill.style.width = values[i] / most * 100 + '%';
      bar.dataset.level = values[i] <= 10 ? 'high' : values[i] <= 20 ? 'mid' : 'low';
      bar.append(fill);
      row.append(make('span', 'ml-name', words(name)), make('b', '', say(values[i] + ' 秒', values[i] + ' s')), bar);
      item.append(row);
      list.append(item);
    });
    box.append(list);
  }

  // The page says nothing when the list of pupils cannot be read, so this does.
  let late = 0;
  function waiting(on) {
    let box = $('.ml-wait');
    if (!on) { clearTimeout(late); return box?.remove(); }
    if (box) return;
    box = make('div', 'ml-wait');
    box.setAttribute('role', 'status');
    box.append(make('i'), make('p', '', say('正在讀取學生名單…', 'Loading the pupils…')));
    $('.main-content').prepend(box);
    late = setTimeout(() => {
      const again = make('button', 'app-button', say('再試一次', 'Try again'));
      again.type = 'button';
      again.addEventListener('click', () => location.reload());
      box.replaceChildren(make('p', '', say('未能讀取學生名單。請檢查網絡。', 'Could not load the pupils. Check your connection.')), again);
    }, 12000);
  }

  function dashboard() {
    const select = $('#student-selector');
    const teacher = Boolean($('.navbar-nav')?.dataset.app), view = !teacher ? 'pupil' : tiersOpen() ? 'tiers' : select.value ? 'result' : 'pupils';
    if (document.body.dataset.view !== view) document.body.dataset.view = view;
    title(view === 'tiers' ? say('題目級別', 'Question levels') : view === 'pupil' ? say('我的能力', 'My skills') : say('學習進度', 'Progress'));
    if (teacher) waiting(view === 'pupils' && select.options.length < 2);
    if (teacher && select.options.length > 1) { pupilList(select); chosen(select); }
    if (view === 'tiers' && $('#tier-policy-body')?.hidden && !$('#tier-policy-panel').hidden) $('#tier-policy-toggle').click();
    const mean = $('#avg-time');
    if (/^[\d.]+s$/.test(mean?.textContent)) mean.textContent = mean.textContent.replace('s', say(' 秒', ' s'));
    panels();
    levels();
    radars();
    times();
  }

  // ------------------------------------------------------------ exercise
  // Question, answer and keys fill the screen; the paper to work on slides over the keys.
  function quiz() {
    const root = document.documentElement;
    if (BuiOAppUI.isPad() && document.body.dataset.quizState === 'quiz') {
      if (!root.hasAttribute('data-app-play')) root.setAttribute('data-app-play', 'any');
    } else root.removeAttribute('data-app-play');
    title(say('數學練習', 'Maths exercise'));
    $('.results-actions')?.setAttribute('data-app-dock', '');
    const pad = $('.sketchpad-container'), prompt = $('.quiz-prompt');
    if (!pad || $('.ml-paper')) return;
    const open = make('button', 'ml-paper', say('計算紙', 'Paper')), done = make('button', 'ml-paper-done', say('收起', 'Close'));
    open.type = done.type = 'button';
    open.setAttribute('aria-expanded', 'false');
    const place = () => pad.style.setProperty('--paper-top', Math.round($('#question-text').getBoundingClientRect().bottom + 14) + 'px');
    const show = on => {
      place();
      pad.classList.toggle('is-open', on);
      document.body.toggleAttribute('data-paper', on);
      open.setAttribute('aria-expanded', String(on));
      if (on) window.resizeCanvas?.();
    };
    open.addEventListener('click', () => show(true));
    done.addEventListener('click', () => show(false));
    $('.sketchpad-tools', pad).append(done);
    open.prepend(BuiOAppUI.icon('pencil'));
    prompt.append(open);
    // A new question starts with its keys in view.
    let last = '';
    each(() => { const now = $('#question-number').textContent + $('#question-text').textContent; if (now !== last) { last = now; $('#question-text').toggleAttribute('data-long', clean($('#question-text').textContent).length > 14); if (pad.classList.contains('is-open')) show(false); } });
    addEventListener('resize', place);
  }

  // ------------------------------------------------------------ topics
  // Ticks count only once 儲存 is pressed. The list is drawn anew when it is read or saved,
  // so each box remembers how it came.
  let ticks = '', choosing = false;
  const changed = () => [...document.querySelectorAll('.topic-enable input')].some(box => {
    if (!box.dataset.was) box.dataset.was = String(box.checked);
    return box.dataset.was !== String(box.checked);
  });
  const lost = () => say('你剛才的選擇還未儲存。', 'Your changes are not saved yet.');
  function ticked() {
    const reason = changed() ? lost() : '';
    if (reason !== ticks) { ticks = reason; BuiOAppUI.guard?.('math-topics', reason); }
  }
  document.addEventListener('change', event => {
    const field = event.target;
    if (page !== 'teacher-topics' || !isPhone()) return;
    if (field.matches('.topic-enable input')) return setTimeout(ticked);
    if (choosing || !field.matches('select')) return;
    if (!changed()) { field.dataset.was = field.value; return; }
    // Another grade or group reads another list: the ticks of this one would go.
    const wanted = field.value;
    event.stopImmediatePropagation();
    field.value = field.dataset.was;
    BuiOAppUI.refresh();
    ask({ title: say('不儲存便離開？', 'Leave without saving?'), text: lost(), yes: say('離開', 'Leave'), no: say('留下', 'Stay'), danger: true }).then(yes => {
      if (!yes) return;
      choosing = true;
      field.value = field.dataset.was = wanted;
      field.dispatchEvent(new Event('change', { bubbles: true }));
      choosing = false;
    });
  }, true);
  function topics() {
    title(say('題目列表', 'Topics'));
    for (const field of document.querySelectorAll('select')) if (!changed()) field.dataset.was = field.value;
    ticked();
    const save = $('#topic-save');
    if (save) text(save, say('儲存', 'Save'));
    const actions = $('.topic-policy-actions'), main = $('.topic-bank-page');
    if (actions && main.lastElementChild !== actions) { actions.setAttribute('data-app-dock', ''); main.append(actions); }
  }

  // A set is sent only when its last question is answered: until then, and until it is
  // saved (or stored on this device to be sent later), leaving would lose it.
  let kept = '';
  const keep = reason => { if (reason !== kept) { kept = reason; BuiOAppUI.guard?.('math-quiz', reason); } };
  let owed = false;
  function unsaved() {
    const now = document.body.dataset.quizState, saved = $('#save-status')?.dataset.state;
    if (now === 'results') owed = saved === 'saving' || saved === 'failed';
    const begun = now === 'quiz' && $('.quiz-dot.correct, .quiz-dot.incorrect, .quiz-dot.answered');
    keep(begun ? say('這一組練習還未完成，離開後答案不會儲存。', 'This set is not finished. If you leave, your answers are not saved.')
      : now === 'results' && owed || owed && saved === 'failed' ? say('成績還未儲存，請等一會。', 'Your result is not saved yet. Please wait a moment.') : '');
  }

  // What was saved, or why not, is said once above the tabs.
  let told = '';
  function tell() {
    const box = document.querySelector('.tier-policy-message:not([hidden]), .topic-policy-message:not([hidden])'), words = box ? clean(box.textContent) : '';
    if (words && words !== told) toast(words);
    told = words;
  }

  // ------------------------------------------------------------ English
  // shared/server-i18n.js puts most topic names into English; these it does not know.
  const ENGLISH = {
    '2個同分母分數加法': 'Add 2 fractions (same denominator)', '2個同分母分數減法': 'Subtract 2 fractions (same denominator)',
    '3個同分母分數加法': 'Add 3 fractions (same denominator)', '3個同分母分數減法': 'Subtract 3 fractions (same denominator)',
    '假分數與帶分數互化': 'Improper fractions ↔ mixed numbers', '分數擴分': 'Equivalent fractions: scale up', '分數約分': 'Simplify fractions',
    '最多3個同分母分數加法': 'Add up to 3 fractions (same denominator)', '最多3個同分母分數減法': 'Subtract up to 3 fractions (same denominator)',
    '3個同分母分數加減混合': 'Add and subtract 3 fractions (same denominator)',
    '不超過三個數的小數加法': 'Add up to 3 decimals', '不超過三個數的小數減法': 'Subtract up to 3 decimals',
    '三個數（小數和整數）的加減混合運算': 'Add and subtract 3 numbers (decimals and whole numbers)',
    '不超過3個異分母分數的加法': 'Add up to 3 fractions (different denominators)', '不超過3個異分母分數的減法': 'Subtract up to 3 fractions (different denominators)',
    '3個異分母分數的加減混合運算': 'Add and subtract 3 fractions (different denominators)', '不超過3個分數的乘法運算': 'Multiply up to 3 fractions',
    '一個數（小數或整數）乘以10、100、1000': 'Multiply by 10, 100, 1000 (decimals or whole numbers)', '一個數（小數或整數）乘以0.1、0.01、0.001': 'Multiply by 0.1, 0.01, 0.001 (decimals or whole numbers)',
    '兩個數（小數或整數）的乘法運算': 'Multiply 2 numbers (decimals or whole numbers)',
    '一個數（小數或整數）除以10、100、1000': 'Divide by 10, 100, 1000 (decimals or whole numbers)', '一個數（小數或整數）除以0.1、0.01、0.001': 'Divide by 0.1, 0.01, 0.001 (decimals or whole numbers)',
    '涉及小數的除法運算': 'Division with decimals', '不超過四個數（小數或整數）的四則混合運算': 'Mixed operations with up to 4 numbers (decimals or whole numbers)',
    '小數與分數互化': 'Decimals ↔ fractions', '百分數與小數互化': 'Percentages ↔ decimals', '百分數與分數互化': 'Percentages ↔ fractions',
    '簡易方程一': 'Simple equations 1', '簡易方程二': 'Simple equations 2',
    '不超過3個數（分數或整數）的分數除法運算': 'Divide up to 3 numbers (fractions or whole numbers)', '3個數（分數或整數）的分數四則混合運算': 'Mixed operations with 3 numbers (fractions or whole numbers)',
    '代數': 'Algebra', '整數': 'Whole numbers', '分數': 'Fractions', '小數': 'Decimals', '火焰': 'Fire', '太陽': 'Sun',
    '整數部分': 'Whole number part', '分子': 'Numerator', '分母': 'Denominator', '年級': 'Grade', '數學分組': 'Maths group'
  };
  const inEnglish = words => ENGLISH[words] || words.replace(/^(火焰|太陽)(?= )/, name => ENGLISH[name]).replace(/([A-Z])組/g, 'Group $1');
  // Put into English as they arrive, so that the page's own search and labels have them too.
  const FIELDS = new Set(['name', 'tagName', 'label', 'title', 'category']);
  const arrived = value => {
    if (value && typeof value === 'object') for (const key of Object.keys(value)) {
      if (typeof value[key] === 'object') arrived(value[key]);
      else if (FIELDS.has(key) && ENGLISH[value[key]]) value[key] = ENGLISH[value[key]];
    }
    return value;
  };
  if (say('', 'en')) {
    const read = Response.prototype.json;
    Response.prototype.json = async function () { return arrived(await read.call(this)); };
  }
  function translate() {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node = walk.currentNode, words = node.data.trim();
      if (!/[\u4e00-\u9fff]/.test(words) || node.parentElement.closest('script, style')) continue;
      const english = inEnglish(words), option = node.parentElement.closest('option');
      if (english === words) continue;
      if (option && !option.hasAttribute('value')) option.value = option.value;
      node.data = node.data.replace(words, () => english);
    }
    for (const node of document.querySelectorAll('[aria-label]')) { const words = node.getAttribute('aria-label'); if (ENGLISH[words]) node.setAttribute('aria-label', ENGLISH[words]); }
  }

  if (isPhone()) window.alert = words => toast(words);
  each(() => {
    if (!isPhone() || !$('.bui-bar')) return;
    if (page === 'math' && $('#dashboard-content')) page = 'dashboard'; // teachers get this page at /math
    tell();
    if (page === 'dashboard' || page === 'teacher-topics') teacherNav();
    if (page === 'dashboard') dashboard();
    else if (page === 'quiz') { quiz(); unsaved(); }
    else if (page === 'teacher-topics') topics();
    else if (page === 'tag-picker') title(say('選擇題型', 'Choose a topic'));
    else {
      title(say('數學練習', 'Maths'));
      $('#hero-status')?.setAttribute('data-app-keep', '');
    }
    if (say('', 'en')) translate();
  });
  addEventListener('hashchange', () => { scrollTo(0, 0); BuiOAppUI.refresh(); });
})();
