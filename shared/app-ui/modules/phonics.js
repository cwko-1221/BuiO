// 音素列車: the pupils' journey (a list of lines, then one word on one screen) and the teachers' page.
(function () {
  'use strict';
  const { each, make, say, clean, isPhone, isPad, segments, menu, icon, split, rows, choose, refresh } = BuiOAppUI;
  const $ = (selector, from = document) => from.querySelector(selector);
  const text = (node, value) => { if (node && clean(node.textContent) !== value) node.textContent = value; };
  const teacher = () => Boolean($('.teacher-main')); // asked later: teachers get their page at /phonics too

  segments('#classAccent');

  // The arrow of the bar leaves the word for the list of lines first, then the module.
  document.addEventListener('click', event => {
    if (!isPhone() || !event.target.closest?.('.bui-back')) return;
    const game = $('#gameScreen');
    if (!game || game.classList.contains('hidden')) return;
    event.preventDefault();
    $('#backToLevels').click();
    BuiOAppUI.refresh();
  }, true);

  let kept = '';
  const keep = reason => { if (reason !== kept) { kept = reason; BuiOAppUI.guard?.('phonics', reason); } };
  /** On the way: a word has been finished or begun, and the end is not reached. */
  const riding = () => !$('#gameScreen').classList.contains('hidden') && $('#celebration').classList.contains('hidden') && Boolean($('#joinedTrain').children.length || Number($('#starCounter').textContent));

  // On an iPad the sidebar steps back during a journey. The page is then looked at less often: a new word says so itself.
  let mine = false, told = false;
  function playing(on) {
    if (on !== mine) { mine = on; if (on) document.documentElement.setAttribute('data-app-play', ''); else document.documentElement.removeAttribute('data-app-play'); }
    if (on && !told) { told = true; new MutationObserver(() => { if (mine) refresh(); }).observe($('#gameScreen'), { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] }); }
  }

  function pupil() {
    keep(riding() ? say('這一程還未到站。完成了的字已經儲存，但要由頭開始。', 'This journey is not finished. The words you made are saved, but it starts again from the first.') : '');
    const game = !$('#gameScreen').classList.contains('hidden');
    document.body.toggleAttribute('data-game', game);
    playing(game && isPad());
    const note = $('.section-heading > p'), grid = $('#levelGrid');
    if (note) { note.classList.add('ph-note'); grid.after(note); }
    // A teacher who looks at the pupils' page has no figures of their own.
    const figures = $('#summaryRow');
    figures.hidden = clean(figures.textContent).includes('0/0');
    if (!game) { text($('.bui-title'), say('音素列車', 'Phonics Train')); return; }
    // "短元音 · 3/12": the name of the line is the title, the count stands by the bar.
    const label = clean($('#journeyLabel').textContent), cut = label.lastIndexOf(' · ');
    if (cut > 0) { text($('.bui-title'), label.slice(0, cut)); $('#journeyLabel').textContent = label.slice(cut + 3); }
    const total = $('#carriageBank').childElementCount;
    if ($('#trackZone').dataset.count !== String(total)) $('#trackZone').dataset.count = total;
  }

  function classPage() {
    text($('.bui-title'), say('全班拼讀進度', 'Class progress'));
    const table = $('table');
    if (table && !table.hasAttribute('data-app-native')) { table.setAttribute('data-app-native', ''); table.removeAttribute('data-app-table'); }
    if (!$('.app-more')) {
      const more = make('button', 'app-more');
      more.type = 'button';
      more.setAttribute('aria-label', say('更多', 'More'));
      more.append(icon('more'));
      more.addEventListener('click', () => menu(say('更多', 'More'), [
        { text: say('預覽學生畫面（英式）', 'Preview, British'), icon: 'eye', act: () => $('a[href*="accent=en-gb"]').click() },
        { text: say('預覽學生畫面（美式）', 'Preview, American'), icon: 'eye', act: () => $('a[href*="accent=en-us"]').click() },
        { text: say('更新資料', 'Refresh'), icon: 'redo', act: () => $('#refreshSummary').click() }
      ]));
      $('.bui-bar').append(more);
    }
    const mastered = $('#teacherTotals .summary-card:last-child .summary-icon + div > span');
    if (mastered && mastered.textContent.includes(' · ')) mastered.textContent = mastered.textContent.split(' · ')[0];
    for (const row of document.querySelectorAll('#studentRows tr')) {
      if (row.cells.length < 6 || row.dataset.app) continue;
      row.dataset.app = '1';
      // The page writes the date the Chinese way in either language.
      const [, year, month, day, half, hour, minute] = /(\d+)年(\d+)月(\d+)日\s*(上午|下午)?\s*(\d+):(\d+)/.exec(row.cells[5].textContent) || [];
      if (year && say('', 'en')) row.cells[5].textContent = new Date(year, month - 1, day, half ? hour % 12 + (half === '下午' ? 12 : 0) : hour, minute).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
      row.cells[2].prepend(make('span', 'ph-label', say('練習 ', 'Practised ')));
      row.cells[3].append(make('span', 'ph-label', say(' 字', ' words')));
    }
  }

  /** On an iPad: the classes on the left, the one chosen on the right. */
  function classes() {
    const main = $('.teacher-main'), list = $('.filter-panel'), select = $('#className');
    if (!isPad()) { split(null); return; }
    const it = split(main, list, 'classes');
    rows(list, [...select.options].length > 1 ? [...select.options].map(option => ({ key: option.value || 'all', text: clean(option.textContent), act: () => { if (select.value !== option.value) choose(select, option.value); refresh(); it.open(); } })) : [], select.value || 'all');
    let head = $('.app-detail-title', main);
    if (!head) { head = make('h2', 'app-detail-title'); list.after(head); }
    text(head, clean(select.selectedOptions[0]?.textContent || ''));
    const accent = $('.accent-panel');
    if (accent.hasAttribute('data-ph-off') !== !select.value) accent.toggleAttribute('data-ph-off', !select.value);
  }

  each(() => {
    if (!isPhone() || !$('.bui-bar')) return;
    if (teacher()) { classPage(); classes(); } else if ($('#gameScreen')) pupil();
  });
})();
