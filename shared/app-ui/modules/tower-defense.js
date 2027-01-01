// 晶核守衛戰. Joining and choosing a battlefield are upright pages; the battle itself lies on its side.
// Only the class of the screens is watched, never the battle.
(() => {
  const ui = BuiOAppUI, root = document.documentElement, $ = id => document.getElementById(id), say = ui.say;
  ui.bar({ bar: '.menu-topbar, .teacher-topbar', back: ':scope > .ghost-button', title: '.brand-link', drop: '.brand-crystal, .teacher-badge' });
  /** The page asks with the browser's own box: ask with ours, then let it go on. */
  function ask(control, words) {
    control?.addEventListener('click', async event => {
      if (!ui.isPhone() || control.dataset.sure) return;
      event.preventDefault(); event.stopImmediatePropagation();
      if (!await ui.ask(words)) return;
      const old = window.confirm; window.confirm = () => true; control.dataset.sure = '1';
      try { control.click(); } finally { window.confirm = old; delete control.dataset.sure; }
    }, true);
  }
  const dock = (box, ...nodes) => { const row = ui.make('div', 'app-dock'); row.setAttribute('data-app-dock', ''); row.append(...nodes); box.append(row); };
  const hero = (box, cls = '') => box.prepend(ui.make('div', `app-fort ${cls}`));

  function pupil() {
    for (const bar of document.querySelectorAll('.menu-topbar')) { const back = bar.querySelector('.ghost-button'); back.href = '/games'; bar.prepend(back); }
    hero(document.querySelector('.classroom-shell'));
    const sound = $('menuAudioBtn'), show = () => { const off = sound.textContent.trim() === '×'; sound.replaceChildren(ui.icon(off ? 'mute' : 'sound')); };
    sound.addEventListener('click', () => setTimeout(show)); show();
    dock($('menuScreen'), $('startCampaignBtn'));
    // no keyboard here: the manual names the buttons
    if (window.BuiI18n) for (const [n, key] of [['help3Body', 'help3Touch'], ['help4Body', 'help4Touch']]) { const line = document.querySelector(`[data-i18n="td.${n}"]`); if (line) { line.dataset.i18n = `td.${key}`; line.textContent = BuiI18n.t(`td.${key}`); } }
    // the battle: pause, speed and one more button; the rest is in a sheet
    const more = ui.make('button', 'app-battle-more', '⋯'); more.type = 'button'; more.setAttribute('aria-label', say('更多', 'More'));
    more.addEventListener('click', () => ui.menu($('mapName').textContent, [
      { text: say('戰場說明', 'How to play'), icon: 'info', act: () => $('helpBtn').click() },
      { text: say('開關聲音', 'Sound on or off'), icon: 'sound', act: () => $('audioBtn').click() },
      { text: say('退出戰役', 'Leave the battle'), icon: 'logout', danger: true, act: () => $('exitBtn').click() }]));
    document.querySelector('.battle-controls').append(more);
    ask($('exitBtn'), { title: say('要退出戰役嗎？', 'Leave the battle?'), text: say('這場戰役的進度不會保留。', 'Your progress in this battle is not kept.'), yes: say('退出', 'Leave'), no: say('繼續守衛', 'Keep defending'), danger: true });
    const turn = $('rotateNotice'), leave = ui.make('button', 'app-turn-leave', say('退出戰役', 'Leave the battle'));
    leave.type = 'button'; leave.addEventListener('click', () => $('exitBtn').click());
    turn.prepend(ui.make('i', 'app-turn-phone')); turn.append(leave);
  }
  function host() {
    const bar = document.querySelector('.teacher-topbar'), back = bar.querySelector('.ghost-button'), end = $('endClassroomBtn'); bar.prepend(back); bar.append(end); back.href = '/games';
    back.addEventListener('click', async event => {
      if (!ui.isPhone() || !$('teacherLobby').classList.contains('active')) return;
      event.preventDefault(); $('closeClassroomBtn').click();
    });
    ask($('closeClassroomBtn'), { title: say('要關閉房間嗎？', 'Close the room?'), text: say('已加入的學生會離開房間。', 'Pupils who joined will leave the room.'), yes: say('關閉房間', 'Close room'), no: say('留在這裡', 'Stay here'), danger: true });
    ask(end, { title: say('要結束課堂嗎？', 'End the class?'), text: say('會立即顯示全班成績。', 'The class results are shown at once.'), yes: say('結束課堂', 'End class'), no: say('繼續', 'Keep going'), danger: true });
    dock($('teacherLobby'), $('startClassroomBtn')); dock($('teacherResults'), $('newClassroomBtn')); dock($('teacherSetup'), $('createClassroomBtn'));
    hero($('teacherSetup')); hero(document.querySelector('.teacher-result-card'), 'is-small');
  }
  // On an iPad an open room has the whole screen too; the sidebar comes back with the result.
  let last = '', pad;
  addEventListener('resize', () => setTimeout(() => { if (ui.isPad() !== pad) state(); }, 60));
  function state() {
    const now = document.querySelector('.screen.active, .teacher-screen.active')?.id || ''; if (now === last && ui.isPad() === pad) return; last = now; pad = ui.isPad();
    now === 'gameScreen' ? root.setAttribute('data-app-play', 'landscape') : pad && ['menuScreen', 'teacherLobby', 'teacherLive'].includes(now) ? root.setAttribute('data-app-play', 'any') : root.removeAttribute('data-app-play');
    root.dataset.appScreen = now; ui.refresh();
  }
  const start = () => { const teacher = document.querySelector('.teacher-app'); root.dataset.appRole = teacher ? 'teacher' : 'pupil'; if (!ui.isPhone() && !teacher) { const turn = $('rotateNotice'), out = ui.make('button', 'app-turn-leave', say('退出戰役', 'Leave the battle')); out.type = 'button'; out.addEventListener('click', () => $('exitBtn').click()); turn.prepend(ui.make('i', 'app-turn-phone')); turn.append(out); } if (ui.isPhone()) { teacher ? host() : pupil(); for (const name of document.querySelectorAll('.brand-link')) name.removeAttribute('href'); } state(); const watch = new MutationObserver(state); for (const screen of document.querySelectorAll('.screen, .teacher-screen')) watch.observe(screen, { attributes: true, attributeFilter: ['class'] }); };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start, { once: true }) : start();
})();
