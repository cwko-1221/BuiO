// 搶答課堂: ending the class moves behind "more", the pupil's figures become two cards, and the screen takes the colour of the result.
(() => {
  const ui = BuiOAppUI, root = document.documentElement, $ = (find, from = document) => from.querySelector(find);
  const text = (node, words) => { if (node && node.textContent !== words) node.textContent = words; };
  const end = () => $('.session-head [data-action="end"]');
  let asking = false;
  async function finish(then) {
    if (asking) return; asking = true;
    const yes = await ui.ask({ title: ui.say('結束課堂？', 'End the class?'), text: ui.say('同學會離開課堂，已獲得的金幣會保留。', 'Pupils leave the class. The coins they earned are kept.'), yes: ui.say('結束課堂', 'End class'), danger: true });
    asking = false;
    if (!yes) return;
    end()?.click(); then?.();
  }
  const running = () => Boolean(end() || ($('.student-room') && $('#app').dataset.phase !== 'ended'));
  async function leaveClass() {
    const out = () => { location.href = $('#back').href; };
    if (end()) return finish(() => setTimeout(out, 250));
    if (asking) return; asking = true;
    const yes = await ui.ask({ title: ui.say('離開課堂？', 'Leave the class?'), text: ui.say('課堂仍然進行時，你可以再次加入。', 'You can join again while the class is open.'), yes: ui.say('離開', 'Leave') });
    asking = false; if (yes) out();
  }
  // While this runs, the swipe from the left edge is off (data-app-stay), and any other way back asks as the arrow does.
  let shut = null, leaving;
  function stay(on, leave) {
    if (root.hasAttribute('data-app-stay') !== on) root.toggleAttribute('data-app-stay', on);
    leaving = leave;
    const arm = () => { shut = ui.back(() => { shut = null; arm(); leaving(); }); };
    if (on && !shut) arm(); else if (!on && shut) { const done = shut; shut = null; done(); }
  }
  document.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const back = event.target.closest('#back'); if (!back) return;
    // A teacher who leaves this page ends the class.
    if (running()) { event.preventDefault(); event.stopPropagation(); void leaveClass(); }
  }, true);
  // On an iPad a running class has the whole screen; the sidebar comes back when it is over. The core
  // looks at such a screen only now and then, so what changes in the class asks for it here.
  let watch = null;
  function playing(on) {
    if (Boolean(watch) === on) return;
    if (on) { watch = new MutationObserver(() => ui.refresh()); watch.observe($('#app'), { childList: true, subtree: true, attributes: true, attributeFilter: ['data-phase'] }); root.setAttribute('data-app-play', 'any'); }
    else { watch.disconnect(); watch = null; root.removeAttribute('data-app-play'); }
  }
  ui.each(() => {
    stay(running(), () => void leaveClass());
    playing(running() && ui.isPad());
    const app = $('#app'); if (!app || !ui.isPhone()) { root.removeAttribute('data-app-state'); return; }
    const bar = $('.topbar');
    let more = $('.app-bar-button', bar);
    if (!more) {
      more = ui.make('button', 'app-bar-button'); more.type = 'button'; more.append(ui.icon('more')); more.setAttribute('aria-label', ui.say('更多', 'More')); more.hidden = true; more.style.display = 'none';
      more.addEventListener('click', () => ui.menu(ui.say('更多', 'More'), [{ text: ui.say('結束課堂', 'End class'), icon: 'stop', danger: true, act: () => finish() }]));
      bar.append(more);
    }
    const show = end() ? '' : 'none'; if (more.style.display !== show) { more.style.display = show; more.hidden = Boolean(show); }
    // Setup: the main button stays at the bottom.
    const create = $('#createClass');
    if (create && !create.parentElement.hasAttribute('data-app-dock')) { const dock = ui.make('div'); dock.setAttribute('data-app-dock', ''); create.before(dock); dock.append(create); }
    const points = $('#points'); if (points && points.inputMode !== 'numeric') points.inputMode = 'numeric';
    // The pupil
    const room = $('.student-room');
    let figures = $('.app-figures');
    if (!figures) {
      figures = ui.make('div', 'app-figures'); figures.hidden = true;
      for (const name of ['', '']) { const cell = ui.make('div'); cell.append(ui.make('b'), ui.make('span', '', name)); figures.append(cell); }
      app.before(figures);
    }
    if (figures.hidden !== !room) figures.hidden = !room;
    let state = '';
    if (room) {
      const [won, coins] = figures.children;
      text($('b', won), $('#successes').textContent); text($('span', won), ui.say('成功搶答', 'Buzzed first'));
      text($('b', coins), $('#score').textContent); text($('span', coins), ui.say('獲得金幣', 'Coins earned'));
      const phase = app.dataset.phase, title = $('.student-stage h1')?.textContent || '';
      state = phase === 'countdown' || phase === 'open' ? 'ready' : phase === 'claimed' ? $('.stage-symbol') ? 'won' : 'late'
        : phase === 'judged' ? /^(答對|Correct)/.test(title) ? 'right' : /^(本題不加分|No points)/.test(title) ? 'wrong' : 'idle' : '';
    }
    if ((root.dataset.appState || '') !== state) state ? root.setAttribute('data-app-state', state) : root.removeAttribute('data-app-state');
  });
})();
