// 深海尋寶隊, 墨彩大作戰. The page changes its whole screen by filling #app again: only that is watched, never the game.
(() => {
  const ui = BuiOAppUI, root = document.documentElement, $ = (find, from = document) => from.querySelector(find);
  const turn = box => {
    if (!box || $('.app-turn-leave', box)) return;
    const inner = box.firstElementChild, leave = ui.make('button', 'app-turn-leave', ui.say('離開遊戲', 'Leave the game'));
    leave.type = 'button'; leave.setAttribute('data-leave', '');
    inner.prepend(ui.make('i', 'app-turn-phone')); inner.append(leave);
  };
  const more = bar => {
    if (!bar || $('.app-more', bar)) return;
    const button = ui.make('button', 'app-more', '⋯'); button.type = 'button'; button.setAttribute('aria-label', ui.say('更多', 'More'));
    button.addEventListener('click', () => {
      const sound = $('[data-sound]', bar);
      ui.menu(ui.say('更多', 'More'), [
        { text: ui.say('加 2 分鐘', 'Add 2 minutes'), icon: 'clock', act: () => $('#more')?.click() },
        { text: ui.say('開關聲音', 'Sound on or off'), icon: 'sound', act: () => sound?.click() },
        { text: ui.say('提早完結', 'End now'), icon: 'stop', danger: true, act: endNow }]);
    });
    bar.append(button);
  };
  // While a room is open, the swipe from the left edge is off (data-app-stay), and any other way back asks as the arrow does.
  let shut = null, leaving;
  function stay(on, leave) {
    if (root.hasAttribute('data-app-stay') !== on) root.toggleAttribute('data-app-stay', on);
    leaving = leave;
    const arm = () => { shut = ui.back(() => { shut = null; arm(); if (!document.querySelector('dialog.app-sheet[open]')) leaving(); }); };
    if (on && !shut) arm(); else if (!on && shut) { const done = shut; shut = null; done(); }
  }
  const endNow = () => { $('#stop')?.click(); $('.ask [data-yes]')?.setAttribute('data-danger', ''); };
  function screen() {
    const live = $('#app > .live'), play = $('#app > .stage') ? 'landscape' : live || (ui.isPad() && $('#app > :is(.lobby, .host-lobby)')) ? 'any' : '';
    if ((root.dataset.appPlay || '') !== play) play ? root.setAttribute('data-app-play', play) : root.removeAttribute('data-app-play');
    turn($('#app > .turn'));
    stay(Boolean(live || $('#app > .host-lobby')), () => $('#app > .live') ? endNow() : $('.bui-back[data-close]')?.click());
    if (!ui.isPhone()) return;
    more(live && $('.live-bar', live));
    const word = $('.join .code small'); if (word) word.dataset.word = ui.say('房間號碼', 'Room code');
    const table = $('.host-end table');
    if (table) { table.setAttribute('data-app-native', ''); const names = [...table.tHead.rows[0].cells].map(cell => cell.textContent.trim()); for (const row of table.tBodies[0].rows) names.forEach((name, i) => { if (i > 2) row.cells[i].dataset.word = name; }); }
    ui.refresh();
  }
  // On an iPad an open room has the whole screen too; a window made narrow is a phone again.
  let pad = ui.isPad();
  addEventListener('resize', () => setTimeout(() => { if (ui.isPad() !== pad) { pad = ui.isPad(); screen(); } }, 60));
  // Beside the ship on an upright iPad the panel lies lower: the picture moves over until the submarine is whole.
  let looking = 0;
  function aside() {
    clearInterval(looking);
    if (!ui.isPad() || document.body.dataset.game !== 'dive' || !$('#app > .stage')) return;
    let tries = 0;
    looking = setInterval(() => {
      const scene = window.__arcade?.run?.scene, camera = scene?.cameras?.main;
      if (!camera) { if (++tries > 100) clearInterval(looking); return; }
      clearInterval(looking);
      if (camera.appAside) return;
      camera.appAside = true;
      const centre = camera.centerOn; let by = 0;
      camera.centerOn = function (x, y) {
        by += ((ui.isPad() && innerHeight > innerWidth && scene.sim.phase === 'ship' ? 170 : 0) - by) * .08;
        return centre.call(this, x - by, y);
      };
    }, 300);
  }
  const start = () => { screen(); aside(); new MutationObserver(() => { screen(); aside(); }).observe($('#app'), { childList: true }); };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start, { once: true }) : start();
})();
