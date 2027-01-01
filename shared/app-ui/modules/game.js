// 無限跳跳跳. Only the class of the screens and of <html> is watched, never what happens in the game.
(() => {
  const ui = BuiOAppUI, root = document.documentElement, $ = id => document.getElementById(id);
  let host = false;
  const say = ui.say, lobbies = '/games';
  const button = (cls, name, icon) => { const b = ui.make('button', cls); b.type = 'button'; b.setAttribute('aria-label', name); b.append(typeof icon === 'string' ? icon : ui.icon(icon.name)); return b; };
  /** The bar of a screen that has none on the website. */
  function bar(screen, title, back, end) {
    if (!screen || screen.querySelector('.bui-bar')) return;
    const head = ui.make('header', 'bui-bar app-game-bar');
    if (back) { const a = ui.make('a', 'bui-back', say('返回', 'Back')); a.href = lobbies; a.addEventListener('click', event => { event.preventDefault(); back(); }); head.append(a); }
    head.append(ui.make('strong', 'bui-title', title)); if (end) head.append(end);
    screen.prepend(head);
  }
  /** The page asks with the browser's own box: ask with ours, then let it go on. */
  function ask(control, words) {
    control?.addEventListener('click', async event => {
      if (!ui.isPhone() || control.dataset.sure) return;
      event.preventDefault(); event.stopImmediatePropagation();
      if (!await ui.ask(words)) return;
      press(control);
    }, true);
  }
  function press(control) { const old = window.confirm; window.confirm = () => true; control.dataset.sure = '1'; try { control.click(); } finally { window.confirm = old; delete control.dataset.sure; } }
  const leave = () => ui.ask({ title: say('要離開遊戲嗎？', 'Leave the game?'), text: say('老師未完結前，可以再加入繼續爬。', 'You can join again until your teacher ends the game.'), yes: say('離開', 'Leave'), no: say('繼續玩', 'Keep playing'), danger: true }).then(yes => { if (yes) location.href = lobbies; });
  const CLOSE = '#editorBackBtn';
  // A full screen to type in: going back closes it, and asks first when something was typed.
  let shutForm = null, typed = '';
  const values = box => JSON.stringify([...box.querySelectorAll('input:not([type="file"]), textarea, select')].map(field => ['checkbox', 'radio'].includes(field.type) ? field.checked : field.value)) + box.querySelectorAll('img[src]').length;
  async function leaveForm(box, close) {
    if (values(box) !== typed && !await ui.ask({ title: ui.say('要放棄未儲存的內容嗎？', 'Leave without saving?'), text: ui.say('剛才輸入的內容不會保留。', 'What you typed will not be kept.'), yes: ui.say('放棄', 'Discard'), no: ui.say('繼續編輯', 'Keep editing'), danger: true })) return;
    const old = window.confirm; window.confirm = () => true; box.dataset.appSure = '1';
    try { close.click(); } finally { window.confirm = old; delete box.dataset.appSure; }
  }
  function form(box, open, close) {
    if (!box) return;
    const arm = () => { shutForm = ui.back(() => { shutForm = null; arm(); void leaveForm(box, close); }); };
    if (open && !shutForm) {
      typed = values(box); arm();
      if (!box.dataset.appForm) {
        box.dataset.appForm = '1';
        document.addEventListener('click', event => {
          if (box.dataset.appSure || !(event.target instanceof Element) || !event.target.closest(CLOSE)) return;
          event.preventDefault(); event.stopImmediatePropagation(); void leaveForm(box, close);
        }, true);
      }
    } else if (!open && shutForm) { const done = shutForm; shutForm = null; done(); }
  }
  const name = () => say('無限跳跳跳', 'Endless Jump');
  function hero(card, words) { if (!card || card.querySelector('.app-climb')) return; const art = ui.make('div', 'app-climb'); if (words) art.append(ui.make('p', '', words)); card.prepend(art); }
  function dock(card) { if (!card || card.querySelector(':scope > .app-dock')) return; const row = ui.make('div', 'app-dock'); row.setAttribute('data-app-dock', ''); row.append(...card.querySelectorAll(':scope > .btn')); card.append(row); }

  // While a room is open, the swipe from the left edge is off (data-app-stay), and any other way back asks as the arrow does.
  let shut = null, leaving;
  function stay(on, leave) {
    if (root.hasAttribute('data-app-stay') !== on) root.toggleAttribute('data-app-stay', on);
    leaving = leave;
    const arm = () => { shut = ui.back(() => { shut = null; arm(); if (!document.querySelector('dialog.app-sheet[open]')) leaving(); }); };
    if (on && !shut) arm(); else if (!on && shut) { const done = shut; shut = null; done(); }
  }
  const closeRoom = () => ui.ask({ title: say('要關閉房間嗎？', 'Close the room?'), text: say('已加入的學生會離開房間。', 'Pupils who joined will leave the room.'), yes: say('關閉房間', 'Close room'), no: say('留在這裡', 'Stay here'), danger: true }).then(yes => { if (yes) $('cancelRoomBtn').click(); });
  const ENDING = { title: say('要結束遊戲嗎？', 'End the game?'), text: say('會立即計算名次。', 'The ranking is worked out at once.'), yes: say('結束遊戲', 'End game'), no: say('繼續比賽', 'Keep going'), danger: true };
  const endGame = () => ui.ask(ENDING).then(yes => { if (yes) press($('endGameBtn')); });

  function build() {
    const lobby = $('lobbyScreen'), result = $('resultScreen');
    if (host) {
      bar(lobby, name(), closeRoom);
      $('lobbyRoster').dataset.word = say('已加入學生', 'Pupils who joined');
      const roster = $('lobbyRoster'), count = () => { const n = String([...roster.children].filter(node => !node.matches('.muted, .empty, p')).length); if (roster.dataset.count !== n) roster.dataset.count = n; };
      count(); new MutationObserver(count).observe(roster, { childList: true });
      const end = $('endGameBtn'); if (end) { bar($('liveScreen'), name(), null, end); end.before($('liveTimer')); }
      ask(end, ENDING);
    } else {
      bar(lobby, name(), leave);
      const more = button('app-game-more', say('更多', 'More'), '⋯');
      more.addEventListener('click', () => ui.menu(name(), [
        { text: $('audioBtn').getAttribute('aria-pressed') === 'true' ? say('開啟聲音', 'Turn sound on') : say('關閉聲音', 'Turn sound off'), icon: 'sound', act: () => $('audioBtn').click() },
        { text: say('返回最近檢查點', 'Back to the last checkpoint'), icon: 'redo', act: () => $('resetBtn').click() },
        { text: say('離開遊戲', 'Leave the game'), icon: 'logout', danger: true, act: leave }]));
      document.querySelector('.hud-cluster-secondary')?.append(more);
    }
    bar(result, say('賽果', 'Results'), () => { location.href = lobbies; });
    for (const id of ['joinScreen', 'lobbyScreen']) hero(document.querySelector(`#${id} .card`));
    dock(document.querySelector('#resultScreen .card')); if (host) dock(document.querySelector('#lobbyScreen .card'));
  }
  let now, last = '';
  // Sideways, the arrows lie over the first metres of the route: some air on both sides keeps the pupil in the middle.
  function room() {
    if (!now || !ui.isPhone()) return;
    const width = now.scene.course?.world.width, height = now.scene.course?.world.height, air = innerWidth > innerHeight ? 520 : 0;
    if (width) now.setBounds(-air, 0, width + 2 * air, height);
  }
  /** The socket is gone or back while climbing. */
  function line(up) {
    let note = document.querySelector('.app-offline');
    if (up) return note?.remove();
    document.querySelector('#toasts')?.lastElementChild?.remove(); // the page's own short message says the same
    if (note) return;
    note = ui.make('p', 'app-offline', say('連線中斷，正在重新連接…', 'Connection lost. Reconnecting…')); note.setAttribute('role', 'status'); document.body.append(note);
  }
  // The game picks its zoom once, at the start: a phone turned during play needs it worked out again.
  if (!window.Phaser) Object.defineProperty(window, 'Phaser', { configurable: true, get: () => undefined, set(phaser) {
    Object.defineProperty(window, 'Phaser', { configurable: true, writable: true, value: phaser });
    const camera = phaser?.Cameras?.Scene2D?.Camera?.prototype, follow = camera?.startFollow; if (!follow) return;
    camera.startFollow = function (...words) { now = this; const done = follow.apply(this, words); room(); return done; };
    addEventListener('resize', () => setTimeout(() => { if (now?.scene && last === 'gameScreen') { now.setZoom(Math.max(.68, Math.min(1, now.height / 900))); room(); now.scene.resizeSky?.(); } }, 350));
  } });
  /** The page answers a closed room with the browser's own box and leaves; a pupil gets a screen instead. */
  function closed(message) {
    if (last === 'resultScreen') return ui.toast(say('老師已關閉房間。', 'Your teacher has closed the room.')); // the result stays in view
    if (document.querySelector('.app-room-closed')) return;
    now?.scene?.sys?.game?.loop?.sleep();
    for (const sheet of document.querySelectorAll('dialog.app-sheet[open]')) sheet.close();
    const screen = ui.make('main', 'app-room-closed'), go = ui.make('button', 'app-button is-main', say('返回遊戲大廳', 'Back to the games')); go.type = 'button';
    go.addEventListener('click', () => location.replace(lobbies));
    screen.setAttribute('role', 'alert');
    screen.append(ui.make('div', 'app-climb'), ui.make('h1', '', say('房間已關閉', 'The room is closed')), ui.make('p', '', say((message || '老師已關閉房間').replace(/。?$/, '。') + '你可以到遊戲大廳加入其他遊戲。', 'Your teacher has closed the room. You can join another game from the games page.')), go);
    document.body.append(screen); root.removeAttribute('data-app-play'); root.dataset.appScreen = 'closed'; ui.refresh();
  }
  if (!window.io) Object.defineProperty(window, 'io', { configurable: true, get: () => undefined, set(io) {
    Object.defineProperty(window, 'io', { configurable: true, writable: true, value: io });
    const socket = io?.Socket?.prototype, on = socket?.on; if (!on) return;
    socket.on = function (name, act) { return on.call(this, name, host || !ui.isPhone() ? act
      : name === 'room:closed' ? data => closed(data?.message)
      : name === 'disconnect' ? (...words) => { act(...words); if (last === 'gameScreen') line(false); }
      : name === 'connect' ? (...words) => { line(true); act(...words); } : act); };
  } });
  // On an iPad an open room has the whole screen too; the sidebar comes back with the result.
  let pad;
  addEventListener('resize', () => setTimeout(() => { if (ui.isPad() !== pad) state(); }, 60));
  function state() {
    if (root.dataset.appScreen === 'closed') return;
    const id = document.querySelector('.screen.active')?.id || ''; if (id === last && ui.isPad() === pad) return; last = id; pad = ui.isPad();
    const play = id === 'gameScreen' || (pad && (id === 'lobbyScreen' || id === 'liveScreen')); play ? root.setAttribute('data-app-play', 'any') : root.removeAttribute('data-app-play');
    root.dataset.appScreen = id; ui.refresh();
    if (host) form($('editorScreen'), id === 'editorScreen', $('editorBackBtn'));
    if (host) stay(id === 'lobbyScreen' || id === 'liveScreen', () => id === 'lobbyScreen' ? closeRoom() : endGame());
  }
  const start = () => { host = Boolean($('liveScreen')); if (ui.isPhone()) build(); state(); const watch = new MutationObserver(state); for (const screen of document.querySelectorAll('.screen')) watch.observe(screen, { attributes: true, attributeFilter: ['class'] }); };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start, { once: true }) : start();
})();
