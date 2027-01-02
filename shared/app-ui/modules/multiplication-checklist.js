// 乘數表: the two pages are tabs at the bottom; the step that comes next is the button above them.
(function () {
  'use strict';
  const { each, make, say, clean, isPhone, tabs, segments } = BuiOAppUI;
  const $ = (selector, from = document) => from.querySelector(selector);
  const put = (node, name, value = '') => { if (node && node.getAttribute(name) !== value) node.setAttribute(name, value); };

  tabs({ from: '.page-tabs', items: '.page-tab', icons: ['target', 'chart'], short: ['抽籤', '記錄'], shortEn: ['Draw', 'Records'] });
  segments('.mc-view');

  // Records: the totals of the class, or the last checks. Only one at a time.
  let view = 'totals';
  function records() {
    const page = $('.records-page');
    if (!page) return;
    const names = [...page.querySelectorAll('thead th')].map(cell => clean(cell.textContent));
    put($('table', page), 'data-app-native');
    $('table', page)?.removeAttribute('data-app-table');
    for (const row of page.querySelectorAll('tbody tr')) if (row.cells.length === names.length) [...row.cells].forEach((cell, i) => put(cell, 'data-name', names[i]));
    put(page, 'data-view', view);
    if ($('.mc-view', page)) return;
    const select = make('select', 'mc-view');
    select.setAttribute('aria-label', say('記錄', 'Records'));
    select.append(new Option(say('全班總表', 'Totals'), 'totals'), new Option(say('最近記錄', 'Recent'), 'recent'));
    select.value = view;
    select.addEventListener('change', () => { view = select.value; put(page, 'data-view', view); });
    page.prepend(select);
  }

  const name = (node, text) => { if (node && clean(node.textContent) !== text) node.textContent = text; };
  let asked = false;
  each(() => {
    if (!isPhone()) return;
    put($('.draw-actions'), 'data-app-dock');
    name($('.bui-title'), say('乘數表', 'Times tables'));
    const sound = $('.draw-heading .sound-toggle');
    if (sound) {
      const label = clean(sound.textContent);
      sound.setAttribute('aria-label', label);
      sound.replaceChildren(BuiOAppUI.icon(sound.getAttribute('aria-pressed') === 'true' ? 'sound' : 'mute'));
      $('.bui-bar').append(sound);
    }
    // Who takes part and how many are drawn stand in one row.
    const count = $('.filter-count'), fields = $('.filter-fields'), many = $('.spin-toolbar .field');
    if (count && fields && count.previousElementSibling !== fields) fields.after(count);
    if (many && fields) fields.append(many);
    name($('label[for="gradeSelect"]'), say('年級', 'Grade'));
    name($('label[for="groupSelect"]'), say('數學分組', 'Group'));
    name($('label[for="spinCount"]'), say('人數', 'Draw'));
    for (const option of document.querySelectorAll('#gradeSelect option[value=""], #groupSelect option[value=""]')) name(option, say('全部', 'All'));
    for (const option of document.querySelectorAll('#spinCount option')) name(option, option.value);
    for (const zoom of document.querySelectorAll('.wheel-zoom')) { const words = zoom.lastChild; if (words.nodeType === 3 && clean(words.data) !== say('放大', 'Enlarge')) words.data = ' ' + say('放大', 'Enlarge'); }
    if (say('', 'en')) for (const group of document.querySelectorAll('.group-chip, .wheel-outcome small, #groupSelect option[value]')) { const text = group.textContent.replace(/(^|· )([A-Z])組(?=\s*$)/, '$1Group $2'); if (text !== group.textContent) group.textContent = text; }
    // The wheels have stopped: the two answers come into view.
    const answer = $('.result-button:enabled');
    if (answer && !asked) answer.closest('.wheel-pair').querySelector('.pair-result-actions').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    asked = Boolean(answer);
    records();
  });
})();
