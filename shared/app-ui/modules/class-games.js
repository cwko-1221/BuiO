// 老師的遊戲: a card keeps one button, the rest is behind "more"; a game takes the whole screen.
(() => {
  const ui = BuiOAppUI, root = document.documentElement;
  const press = (button, sure) => { const own = window.confirm; if (sure) window.confirm = () => true; try { button.click(); } finally { window.confirm = own; } };
  ui.each(() => {
    const playing = Boolean(document.querySelector('.stage'));
    if (playing !== root.hasAttribute('data-app-play')) playing ? root.setAttribute('data-app-play', 'any') : root.removeAttribute('data-app-play');
    if (!ui.isPhone()) return;
    for (const item of document.querySelectorAll('.mine > li:not(:has(.app-more))')) {
      const find = what => item.querySelector(`[data-do="${what}"]`), title = item.querySelector('h2').textContent;
      const more = ui.make('button', 'app-more', '⋯'); more.type = 'button'; more.setAttribute('aria-label', ui.say('更多', 'More'));
      more.addEventListener('click', () => ui.menu(title, [
        { text: find('who').textContent, icon: 'people', act: () => press(find('who')) },
        { text: find('toggle').textContent, icon: item.classList.contains('shut') ? 'unlock' : 'lock', act: () => press(find('toggle')) },
        { text: ui.say('刪除遊戲', 'Delete game'), icon: 'trash', danger: true, act: async () => {
          if (await ui.ask({ title: ui.say('刪除這個遊戲？', 'Delete this game?'), text: ui.say(`「${title}」會從學生的清單中移除。`, `“${title}” is removed from the pupils' list.`), yes: ui.say('刪除', 'Delete'), danger: true })) press(find('remove'), true);
        } }]));
      item.append(more);
    }
  });
})();
