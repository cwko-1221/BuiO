// 奇趣科學島: the list of experiments, an experiment on its side, and the teacher's progress page.
(function () {
  'use strict';
  const { each, make, say, icon, isPhone, isPad, ask, bar, menu, split, rows: draw, refresh } = BuiOAppUI;
  const $ = (selector, from = document) => from.querySelector(selector);
  const text = (node, value) => { if (node && node.textContent !== value) node.textContent = value; };
  const put = (node, name, value) => { if (!node) return; if (value == null) { if (node.hasAttribute(name)) node.removeAttribute(name); } else if (node.getAttribute(name) !== String(value)) node.setAttribute(name, value); };
  const plain = value => value.replace(/\s*[·・]?\s*[A-Z][A-Z ]{3,}$/, '').trim();

  bar({ bar: '#topbar', back: '.portal-link:not(.teacher-link)', title: '.brand-button' });
  bar({ bar: '.teacher-bar', back: '.bar-link', title: 'h1', drop: '.bar-link ~ .bar-link' });

  // ------------------------------------------------------------ the list
  const press = selector => $(selector)?.click();
  const soundOn = () => $('#soundButton')?.getAttribute('aria-pressed') === 'true';
  function options(inLab) {
    menu(say('更多', 'More'), [
      inLab && { text: say('重新開始這個實驗', 'Start this experiment again'), icon: 'redo', act: restart },
      { text: say('科學筆記', 'Science notebook'), icon: 'book', act: () => press('#notebookButton') },
      !inLab && { text: say('怎樣玩', 'How to play'), icon: 'help', act: () => press('#tourButton') },
      { text: soundOn() ? say('關閉聲音', 'Turn sound off') : say('開啟聲音', 'Turn sound on'), icon: soundOn() ? 'mute' : 'sound', act: () => press('#soundButton') },
      { text: say('設定', 'Settings'), icon: 'gear', act: () => press('#settingsButton') },
    ]);
  }
  let sure = false;
  async function restart() {
    const old = window.confirm;
    if (!await ask({ title: say('重新開始？', 'Start again?'), text: say('這次做過的步驟會清除。', 'The steps you did this time are cleared.'), yes: say('重新開始', 'Start again') })) return;
    window.confirm = () => true;
    sure = true;
    try { press('#resetButton'); } finally { window.confirm = old; sure = false; }
  }
  document.addEventListener('click', event => {
    if (sure || !isPhone() || !event.target.closest?.('#resetButton')) return;
    event.preventDefault();
    event.stopPropagation();
    restart();
  }, true);

  const round = (name, icons, words, act) => {
    const button = make('button', name);
    button.type = 'button';
    button.setAttribute('aria-label', words);
    button.append(icon(icons));
    button.addEventListener('click', act);
    return button;
  };

  function catalogue() {
    const actions = $('.topbar-actions');
    if (!$('.sl-options', actions)) actions.append(round('app-more sl-options', 'more', say('更多', 'More'), () => options(false)));
    const link = $('.teacher-link'), hero = $('.catalog-hero');
    if (link && !$('.sl-teacher')) {
      const row = make('a', 'sl-teacher'), words = make('span', '', say('學生實驗進度', 'Pupils’ progress'));
      row.href = link.href;
      row.append(icon('chart'), words);
      hero.after(row);
    }
    for (const small of document.querySelectorAll('.notebook-entry small')) if (/^(完成於|尚未完成)/.test(small.textContent)) text(small, small.textContent.replace(/^完成於/, say('完成於', 'Done on')).replace('尚未完成', say('尚未完成', 'Not done yet')));
    const done = $('#progressCount')?.textContent;
    if (done) {
      let line = $('.sl-done', hero);
      if (!line) { line = make('p', 'sl-done'); line.setAttribute('data-app-keep', ''); $('h1', hero).after(line); }
      text(line, say(`已完成 ${done}`, `${done} done`));
    }
    for (const card of document.querySelectorAll('.experiment-card:not([data-app])')) {
      card.dataset.app = '1';
      // A name and what it asks; how long and for whom in one short line.
      $('.card-footer', card).prepend($('.card-topline > span:last-child', card));
    }
  }

  // ------------------------------------------------------------ an experiment
  function leave() { location.assign(location.pathname + location.search); }
  function lab() {
    const screen = $('#labScreen'), stage = $('#stageScreen'), playing = !screen.hidden;
    if (playing || $('#bootScreen').classList.contains('done')) put(document.documentElement, 'data-app-play', playing ? 'landscape' : null);
    put(document.body, 'data-lab', playing ? 'on' : null);
    if (!playing) return;
    if (!$('.sl-options', screen)) screen.append(round('sl-round sl-options', 'more', say('更多', 'More'), () => options(true)));
    if (!$('.sl-leave', stage)) stage.append(round('sl-round sl-leave', 'cross', say('離開實驗', 'Leave the experiment'), leave));
    const kicker = $('#stageKicker');
    if (/[A-Z]{4}/.test(kicker.textContent) && /[\u4e00-\u9fff]/.test(kicker.textContent)) text(kicker, plain(kicker.textContent));
    const body = $('#stageBody');
    put(body, 'data-count', body.querySelectorAll('.stage-option, .stage-list li').length || null);
    put(body, 'data-long', body.scrollHeight > body.clientHeight + 4 ? '' : null);
    const step = $('.mission-toggle-copy small'), of = step.textContent.match(/(\d+)\D+(\d+)/);
    if (of) text(step, `${of[1]}/${of[2]}`);
    const answer = $('.stage-feedback', body);
    if (answer && !answer.hidden && !answer.dataset.app && answer.textContent) { answer.dataset.app = '1'; answer.scrollIntoView({ block: 'end', behavior: 'smooth' }); }
    for (const [find, name] of [['#cameraLeftButton', 'redo'], ['#cameraResetButton', 'home'], ['#cameraRightButton', 'redo']]) { const button = $(find); if (!$('.app-icon', button)) button.replaceChildren(icon(name)); }
    put($('#missionPanel'), 'data-open', $('#missionPanel').classList.contains('collapsed') ? null : '');
  }
  // Turned already while the apparatus is fetched, so the first picture is the right way round.
  document.addEventListener('click', event => {
    if (isPhone() && !isPad() && event.target.closest?.('[data-experiment], #continueButton, [data-notebook-id]')) setTimeout(() => { if (!$('#bootScreen')?.classList.contains('done')) put(document.documentElement, 'data-app-play', 'landscape'); });
  });

  // ------------------------------------------------------------ 可逆及不可逆變化, an experiment with its own page
  const away = () => location.assign($('#platformHome')?.href || '/science-lab');
  const chapters = () => ({ observe: say('第一步 · 觀察', 'Step one · Observe'), wonder: say('第一步 · 觀察', 'Step one · Observe'), hypothesis: say('第二步 · 假說', 'Step two · Hypothesis'), analysis: say('第四步 · 分析與反思', 'Step four · Analyse'), complete: say('完成', 'Finished') });
  let reason = '';
  function changes() {
    const lab = $('#laboratory'), stage = $('#stage');
    put(document.documentElement, 'data-app-play', 'landscape');
    if (!$('.sl-back', lab)) {
      const back = round('sl-round sl-back', 'cross', say('離開實驗', 'Leave the experiment'), away);
      back.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H5M11 5.5 4.5 12l6.5 6.5"/></svg>';
      lab.append(back, round('sl-round sl-options', 'more', say('更多', 'More'), () => menu(say('更多', 'More'), [
        { text: say('科學筆記', 'Science notebook'), icon: 'book', act: () => press('#notesButton') },
        { text: say('換一份新的材料', 'Start this material again'), icon: 'redo', act: () => press('#freshButton') },
        { text: $('#pauseButton').textContent.trim() === '▶' ? say('繼續', 'Resume') : say('暫停', 'Pause'), icon: $('#pauseButton').textContent.trim() === '▶' ? 'play' : 'stop', act: () => press('#pauseButton') },
        { text: say('重設視角', 'Reset the view'), icon: 'target', act: () => press('#cameraButton') },
        { text: say('怎樣做', 'How to do it'), icon: 'help', act: () => press('#helpButton') },
        { text: soundOn() ? say('關閉聲音', 'Turn sound off') : say('開啟聲音', 'Turn sound on'), icon: soundOn() ? 'mute' : 'sound', act: () => press('#soundButton') },
        { text: say('設定', 'Settings'), icon: 'gear', act: () => press('#settingsButton') },
      ])));
      stage.prepend(round('sl-round sl-leave', 'cross', say('離開實驗', 'Leave the experiment'), event => { event.stopPropagation(); away(); }), make('p', 'sl-kicker'));
    }
    text($('.sl-kicker', stage), chapters()[stage.dataset.kind] || '');
    const why = $('#dialog[open] .answer-feedback'), told = why ? why.textContent : '';
    if (told && told !== reason) requestAnimationFrame(() => why.scrollIntoView({ block: 'nearest' }));
    reason = told;
    const count = document.querySelectorAll('.material-choice.recorded').length, mission = $('.mission');
    put(mission, 'data-count', `${Math.min(count, 3)}/3`);
    put(document.body, 'data-lab', 'on');
    put($('#toast'), 'data-same', !$('#observationCue').hidden && $('#toast').textContent === $('#observationCueText').textContent ? '' : null);
    for (const node of document.querySelectorAll('.stage-footer button, .stage-footer .primary, .question-footer .primary')) if (/[→←]/.test(node.textContent)) node.textContent = node.textContent.replace(/[→←]/g, '').trim();
    const said = $('#analysisFeedback');
    if (said?.textContent && !said.dataset.app) { said.dataset.app = '1'; said.scrollIntoView({ block: 'end', behavior: 'smooth' }); }
    const close = $('.dialog-header [data-action="close"]');
    if (close && !close.classList.contains('dialog-close')) close.classList.add('dialog-close');
  }

  // ------------------------------------------------------------ the teacher's page
  let shown = 'pupils', drawn = null;
  function teacher() {
    const wrap = $('#tableWrap'), table = $('table', wrap), again = $('#refreshButton'), head = $('.teacher-bar');
    put(table, 'data-app-native', '');
    put(table, 'data-app-table', null);
    if (again.parentElement !== head) {
      again.classList.add('app-more');
      again.setAttribute('aria-label', say('更新', 'Refresh'));
      again.replaceChildren(icon('redo'));
      head.append(again);
    }
    text($('.legend'), say('按學生姓名看每個實驗和日期。', 'Tap a pupil for each experiment and its date.'));
    let list = $('.sl-list');
    if (!list) {
      const tabs = make('div', 'app-segments sl-segments');
      for (const [name, words] of [['pupils', say('學生', 'Pupils')], ['tests', say('實驗', 'Experiments')]]) {
        const button = make('button', 'app-segment', words);
        button.type = 'button';
        button.setAttribute('role', 'radio');
        button.dataset.show = name;
        button.addEventListener('click', () => { shown = name; drawn = null; BuiOAppUI.refresh(); });
        tabs.append(button);
      }
      tabs.setAttribute('role', 'radiogroup');
      list = make('div', 'sl-list');
      wrap.before(tabs, list);
    }
    // No class could be read: an empty list to choose from says nothing.
    const none = !$('#classSelect').options.length;
    if ($('.controls').hidden !== none) $('.controls').hidden = none;
    const message = $('#message');
    if (!message.hidden && message.textContent === BuiI18n.t('sl.tFailed')) {
      const retry = make('button', 'app-button', say('再試一次', 'Try again'));
      retry.type = 'button';
      retry.addEventListener('click', () => again.click());
      message.replaceChildren(make('p', '', say('未能讀取學生進度。請檢查網絡。', 'Could not load the progress. Check your connection.')), retry);
    }
    for (const button of document.querySelectorAll('.sl-segments button')) put(button, 'aria-checked', button.dataset.show === shown);
    if (list.hidden !== wrap.hidden) { list.hidden = wrap.hidden; $('.sl-segments').hidden = wrap.hidden; }
    const rows = [...table.tBodies[0].rows];
    if (wrap.hidden || drawn === rows[0]) return;
    drawn = rows[0];
    const heads = [...table.tHead.rows[0].cells].slice(1, -1);
    if (shown === 'pupils') {
      list.replaceChildren(...rows.map(row => {
        const cells = [...row.cells], button = make('button', 'sl-row'), dots = make('span', 'sl-dots');
        button.type = 'button';
        for (const cell of cells.slice(1, -1)) dots.append(make('i', cell.className));
        const words = make('span', 'sl-words');
        words.append(make('b', '', $('.student-button span', row).textContent), dots);
        const total = cells.at(-1).textContent.split('/');
        const mark = make('span', 'sl-total', total[0].trim());
        mark.append(make('small', '', '/' + total[1].trim()));
        button.append(make('small', 'sl-number', $('.student-button small', row).textContent), words, mark);
        button.addEventListener('click', () => $('.student-button', row).click());
        return button;
      }));
    } else {
      list.replaceChildren(...heads.map((cell, i) => {
        const row = make('div', 'sl-row is-test'), words = make('span', 'sl-words'), line = make('span', 'sl-bar'), full = make('i');
        const count = kind => rows.filter(item => item.cells[i + 1].classList.contains(kind)).length, done = count('done'), going = count('going');
        full.style.width = done / rows.length * 100 + '%';
        line.append(full);
        words.append(make('b', '', cell.firstChild.textContent), line);
        if (going) words.append(make('small', '', say(`${going} 人進行中`, `${going} in progress`)));
        const mark = make('span', 'sl-total', String(done));
        mark.append(make('small', '', '/' + rows.length));
        row.append(words, mark);
        return row;
      }));
    }
  }

  // On an iPad: the class and its pupils on the left; what the chosen one has done on the right.
  let who = 'class', shownFor = null;
  function beside() {
    const main = $('.teacher-bar ~ main'), list = $('.controls'), table = $('#tableWrap table'), wrap = $('#tableWrap');
    let detail = $('.sl-pupil'), head = $('.app-detail-title', main);
    if (!isPad()) {
      split(null);
      if (detail) { detail.remove(); head.remove(); shownFor = null; drawn = null; refresh(); }
      return;
    }
    if (!detail) {
      detail = make('ul', 'sl-pupil');
      head = make('h2', 'app-detail-title');
      $('.sl-list').before(head, detail);
    }
    const rows = wrap.hidden ? [] : [...table.tBodies[0].rows], name = row => $('.student-button span', row).textContent;
    const key = row => $('.student-button small', row).textContent + ' ' + name(row);
    if (rows.length && who !== 'class' && !rows.some(row => key(row) === who)) who = 'class';
    const it = split(main, list, 'progress');
    const go = to => () => { who = to; refresh(); it.open(); };
    draw(list, rows.length ? [{ key: 'class', text: say('全班', 'Whole class'), note: $('#overview').textContent, act: go('class') }, ...rows.map(row => ({ key: key(row), text: name(row), note: [$('.student-button small', row).textContent, say('完成 ', 'Done ') + row.cells[row.cells.length - 1].textContent.replace(/\s/g, '')].filter(Boolean).join(' · '), act: go(key(row)) }))] : [], who);
    const row = rows.find(one => key(one) === who), wanted = row || (rows.length ? 'class' : null);
    put(main, 'data-who', !rows.length ? 'none' : row ? 'pupil' : 'class');
    if (wanted === shownFor) return;
    shownFor = wanted;
    head.hidden = !wanted;
    head.textContent = row ? name(row) : say('全班', 'Whole class');
    if (!row) { detail.replaceChildren(); return; }
    // The page writes each experiment and its date into its own window; here they are read without opening it.
    const window_ = $('#studentDialog');
    window_.showModal = () => {};
    $('.student-button', row).click();
    delete window_.showModal;
    detail.replaceChildren(...[...$('#studentDetail').children].map((item, i) => { const copy = item.cloneNode(true); copy.className = row.cells[i + 1]?.className || ''; return copy; }));
  }

  each(() => {
    if (!isPhone()) { document.documentElement.removeAttribute('data-app-play'); return; }
    if ($('.teacher-bar')) { if (isPad()) shown = 'tests'; teacher(); beside(); return; }
    // An experiment on an iPad keeps the bench it has: no phone layout, and no sidebar beside it.
    if (isPad() && (document.body.classList.contains('platform-lab') || $('#labScreen') && !$('#labScreen').hidden)) {
      put(document.documentElement, 'data-app-play', '');
      put(document.documentElement, 'data-app-phone', null);
      put(document.body, 'data-lab', null);
      return;
    }
    if (document.body.classList.contains('platform-lab')) return changes();
    if ($('#catalogScreen')) { if (!$('#topbar').hidden) catalogue(); lab(); }
  });
})();
