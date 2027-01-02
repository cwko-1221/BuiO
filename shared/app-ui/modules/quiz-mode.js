// 問答模式: the buttons of the bar move into a sheet, and a pupil presses an open room instead of typing its number.
(() => {
  const ui = BuiOAppUI, root = document.documentElement, $ = (find, from = document) => from.querySelector(find), host = /\/host\/?$/.test(location.pathname);
  const text = (node, words) => { if (node && node.textContent !== words) node.textContent = words; };
  const inRoom = () => { const pin = $('#roomPin'); return pin && !pin.hidden; };
  // The page asks with the browser's own box; the app asks with a sheet and then answers the page.
  const pressed = button => { const own = window.confirm; window.confirm = () => true; try { button.click(); } finally { window.confirm = own; } };
  const ASK = {
    endBtn: () => ({ title: ui.say('提早結束問答？', 'End the quiz now?'), text: ui.say('餘下的題目不會再做，會直接顯示最終排行榜。', 'The remaining questions are skipped and the final leaderboard is shown.'), yes: ui.say('結束問答', 'End quiz') }),
    closeBtn: () => ({ title: ui.say('關閉房間？', 'Close the room?'), text: ui.say('所有同學會離開這個房間。', 'Everyone will leave this room.'), yes: ui.say('關閉房間', 'Close room') }),
  };
  // While a room is open, the swipe from the left edge is off (data-app-stay), and any other way back asks as the arrow does.
  let shut = null, leaving;
  function stay(on, leave) {
    if (root.hasAttribute('data-app-stay') !== on) root.toggleAttribute('data-app-stay', on);
    leaving = leave;
    const arm = () => { shut = ui.back(() => { shut = null; arm(); if (!document.querySelector('dialog.app-sheet[open]')) leaving(); }); };
    if (on && !shut) arm(); else if (!on && shut) { const done = shut; shut = null; done(); }
  }
  async function leaveRoom() { if (await ui.ask({ title: ui.say('離開房間？', 'Leave the room?'), text: host ? ui.say('你離開後，問答會暫停，直到你回來。', 'The quiz is paused until you come back.') : ui.say('房間仍然開放時，你可以再次加入。', 'You can join again while the room is open.'), yes: ui.say('離開', 'Leave') })) location.href = $('#backLink').href; }
  document.addEventListener('click', async event => {
    if (!ui.isPhone() || !event.isTrusted || !(event.target instanceof Element)) return;
    const button = event.target.closest('#endBtn, #closeBtn'), back = event.target.closest('#backLink');
    if (button) { event.preventDefault(); event.stopPropagation(); if (await ui.ask({ ...ASK[button.id](), danger: true })) pressed(button); return; }
    if (back && inRoom() && !$('.podium')) {
      event.preventDefault(); event.stopPropagation();
      await leaveRoom();
      return;
    }
    if (event.target.closest('[data-bar], #unansweredBtn')) requestAnimationFrame(voters);
  }, true);
  function voters() {
    const from = $('#voterDetails'); if (!from) return;
    const { body } = ui.openSheet($('h2', from)?.textContent || ''), items = from.querySelectorAll('li');
    if (!items.length) { body.append(ui.make('p', 'app-ask-text', $('p', from)?.textContent || '')); return; }
    const list = ui.make('ul', 'app-people'); list.style.gridTemplateColumns = '1fr';
    items.forEach(item => list.append(item.cloneNode(true))); body.append(list);
  }
  function sound() {
    const { body } = ui.openSheet(ui.say('聲音', 'Sound'));
    for (const id of ['musicToggle', 'effectsToggle', 'volumeSlider']) {
      const own = document.getElementById(id), row = ui.make('label', 'app-setting', $('span', own.closest('label')).textContent), copy = own.cloneNode();
      copy.removeAttribute('id'); copy.checked = own.checked; copy.value = own.value;
      copy.addEventListener('input', () => { own.checked = copy.checked; own.value = copy.value; own.dispatchEvent(new Event('input', { bubbles: true })); own.dispatchEvent(new Event('change', { bubbles: true })); });
      row.append(copy); body.append(row);
    }
  }
  function people() {
    const { body } = ui.openSheet(ui.say('參賽同學', 'Players')), list = ui.make('ul', 'app-people');
    for (const item of document.querySelectorAll('#liveRoster li')) list.append(ui.make('li', item.className, $('span', item).textContent));
    body.append(list);
  }
  function more() {
    const press = id => document.getElementById(id), end = press('endBtn'), close = press('closeBtn'), save = press('exportBtn');
    ui.menu(ui.say('更多', 'More'), [
      $('#liveRoster li') && { text: ui.say('參賽同學', 'Players'), note: $('#liveRosterCount')?.textContent, icon: 'people', act: people },
      { text: ui.say('聲音', 'Sound'), icon: 'sound', act: sound },
      save && { text: save.textContent, icon: 'download', act: () => save.click() },
      end && { text: end.textContent, icon: 'stop', danger: true, act: async () => { if (await ui.ask({ ...ASK.endBtn(), danger: true })) pressed(press('endBtn') || end); } },
      close && { text: close.textContent, icon: 'logout', danger: true, act: async () => { if (await ui.ask({ ...ASK.closeBtn(), danger: true })) pressed(press('closeBtn') || close); } }]);
  }

  // ---- the open rooms
  let rooms = null, asked = 0;
  async function findRooms() {
    clearTimeout(asked); asked = setTimeout(findRooms, 4000);
    if (document.hidden || !$('#joinForm') || !ui.isPhone()) return;
    try {
      const reply = await fetch('/api/games/rooms', { cache: 'no-store' });
      if (!reply.ok) throw 0;
      const next = (await reply.json()).sessions?.quiz || [];
      if (JSON.stringify(next) === JSON.stringify(rooms)) return;
      rooms = next; ui.refresh();
    } catch { if (!rooms) { rooms = []; ui.refresh(); } }
  }
  function drawJoin(form) {
    const code = $('#codeInput', form);
    if (code.placeholder !== '000000') code.placeholder = '000000';
    form.classList.toggle('is-known', !/preview/.test(location.href) && Boolean($('#nameInput', form)?.value.trim()));
    let list = $('.app-rooms'); if (!list) { list = ui.make('div', 'app-rooms'); form.before(list); findRooms(); }
    const state = JSON.stringify(rooms); if (list.dataset.state === state || !rooms) return;
    list.dataset.state = state;
    if (!rooms.length) {
      const none = ui.make('div', 'app-rooms-none');
      none.append(ui.make('i'), ui.make('b', '', ui.say('等待老師開啟房間', 'Waiting for your teacher')), ui.make('small', '', ui.say('房間開啟後會在這裏出現', 'An open room will show up here')));
      list.replaceChildren(none); return;
    }
    list.replaceChildren(ui.make('h2', '', ui.say('開放中的房間', 'Open rooms')), ...rooms.map(room => {
      const row = ui.make('button', 'app-room'), words = ui.make('span'); row.type = 'button';
      words.append(ui.make('b', '', room.setTitle || ui.say('問答模式', 'Quiz')), ui.make('small', '', `${room.hostName || ''} · ${ui.say(`${room.players || 0} 人`, `${room.players || 0} joined`)}`));
      row.append(ui.make('i'), words, ui.make('em', '', ui.say('加入', 'Join')));
      row.addEventListener('click', () => { location.href = `/quiz-mode?room=${encodeURIComponent(room.code)}&autojoin=1`; });
      return row;
    }));
  }

  // The question, its picture and all four answers stay in sight: the picture takes what is left, and
  // when that is too little the words get smaller step by step. Only what fits in no way may scroll.
  let fitted = '';
  function fit(again) {
    const stage = $('.question-stage, .player-round, .question-review:not([hidden])'), grid = stage && $('.answer-grid, .answer-pad', stage), last = grid?.lastElementChild;
    if (!last || !ui.isPhone()) { fitted = ''; root.removeAttribute('data-app-fit'); return; }
    const picture = $('.question-media img', stage), figure = picture?.closest('.question-media');
    const key = [innerWidth, innerHeight, stage.className, stage.id, stage.textContent.length, $('h1, h2', stage)?.textContent, picture?.src, picture?.naturalWidth, figure?.offsetWidth, $('#controls')?.offsetHeight].join();
    if (key === fitted && !again) return;
    fitted = key;
    if (figure && picture.naturalWidth) {
      const ratio = picture.naturalWidth / picture.naturalHeight; // a small picture grows, but not until it is a blur
      stage.dataset.appPicture = ratio < 1.15 ? 'tall' : 'wide';
      stage.style.setProperty('--ratio', ratio); stage.style.setProperty('--ideal', Math.round(Math.min(figure.offsetWidth / ratio, picture.naturalHeight * 2.5, innerHeight * .62)) + 'px');
    }
    if (picture && !picture.complete) picture.addEventListener('load', () => fit(true), { once: true });
    const words = $('h1, h2', stage), above = $('.time-track', stage), beside = matchMedia('(orientation: landscape) and (max-height: 480px)').matches;
    const controls = $('#controls'), end = innerHeight - (controls?.offsetHeight || parseFloat(getComputedStyle(root).getPropertyValue('--app-bottom')) || 0), wanted = figure && picture.naturalWidth ? Math.min(parseFloat(getComputedStyle(root).getPropertyValue('--least')) || 110, parseFloat(stage.style.getPropertyValue('--ideal'))) : 0;
    const fits = least => {
      const scrolled = document.scrollingElement.scrollTop, top = grid.getBoundingClientRect().top;
      return last.getBoundingClientRect().bottom + scrolled <= end + 1 && (beside || (figure || words).getBoundingClientRect().bottom <= top + 1) && (!above || words.getBoundingClientRect().top >= above.getBoundingClientRect().bottom - 1) && (!figure || figure.offsetHeight >= least - 1) && [...grid.children].every(choice => choice.scrollHeight <= choice.clientHeight + 2);
    };
    for (const step of ['', '1', '2', '3']) { step ? root.setAttribute('data-app-fit', step) : root.removeAttribute('data-app-fit'); if (fits(wanted)) return; }
    if (!fits(Math.min(wanted, 60))) root.setAttribute('data-app-fit', 'long');
  }
  addEventListener('resize', () => requestAnimationFrame(() => fit()));

  // On an iPad an open room has the whole screen; the sidebar comes back with the final result. The core
  // looks at such a screen only now and then, so what changes in the room asks for it here.
  let watch = null;
  function playing(on) {
    if (Boolean(watch) === on) return;
    if (on) { watch = new MutationObserver(() => ui.refresh()); for (const node of [$('#main'), $('#controls')]) watch.observe(node, { childList: true, subtree: true }); root.setAttribute('data-app-play', 'any'); }
    else { watch.disconnect(); watch = null; root.removeAttribute('data-app-play'); }
  }
  ui.each(() => {
    stay(Boolean(host && inRoom() && !$('.podium')), leaveRoom);
    playing(Boolean(ui.isPad() && !$('.podium') && $('.lobby, .student-waiting, .question-stage, .player-round, .result-heading, #scoreTable, #questionIntro:not([hidden])')));
    const bar = $('.topbar'); if (!bar || !ui.isPhone()) return;
    let button = $('.app-bar-button', bar);
    if (!button) {
      button = ui.make('button', 'app-bar-button'); button.type = 'button';
      button.append(ui.icon(host ? 'more' : 'sound')); button.setAttribute('aria-label', host ? ui.say('更多', 'More') : ui.say('聲音', 'Sound'));
      button.addEventListener('click', host ? more : sound); bar.append(button);
    }
    fit();
    const form = $('#joinForm'); if (form) drawJoin(form);
    const lobby = $('.lobby');
    if (lobby) {
      let card = $('.app-code', lobby);
      if (!card) { card = ui.make('div', 'app-code'); card.append(ui.make('span', '', ui.say('房間號碼', 'Room code')), ui.make('strong'), ui.make('small', '', ui.say('同學在「遊戲問答」按一下房間即可加入', 'Pupils press the room in Games to join'))); lobby.prepend(card); }
      text($('strong', card), $('#pinValue').textContent.trim());
      const count = lobby.querySelectorAll('.roster li').length;
      text($('.roster-heading h2', lobby), ui.say(`參賽同學 ${count} 人`, `Players: ${count}`));
    }
    const table = $('#scoreTable');
    if (table) {
      if (!table.hasAttribute('data-app-native')) { table.setAttribute('data-app-native', ''); table.removeAttribute('data-app-table'); }
      const word = table.tHead.rows[0].cells[3].textContent.trim();
      for (const cell of table.querySelectorAll('tbody td:nth-child(4)')) if (cell.dataset.word !== word) cell.dataset.word = word;
    }
  });
})();
