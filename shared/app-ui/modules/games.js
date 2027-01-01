// 遊戲問答. The teacher's three cards become three screens; the arrow goes one screen back.
(() => {
  const ui = BuiOAppUI, root = document.documentElement, $ = (find, from = document) => from.querySelector(find);
  const STEPS = ['bank', 'game', 'rules'];
  const TITLES = { bank: ['選擇題庫', 'Question bank'], game: ['選擇遊戲', 'Choose a game'], rules: ['遊戲設定', 'Game settings'] };
  const teacher = () => $('#teacherView.active');
  let step = 'bank', base = '', since = -1e4;
  // On an iPad with room for both, the banks stand on the left and the game with its rules on the right.
  const two = () => ui.isPad() && root.hasAttribute('data-app-two');
  let beside = false, touched = false, going = false;
  // Each screen is an entry in the history, so that the phone's own swipe back works as well.
  const show = (next, move) => {
    if (next === step && root.hasAttribute('data-app-step')) return;
    step = next; since = performance.now();
    root.setAttribute('data-app-step', step);
    move ? root.setAttribute('data-app-move', move) : root.removeAttribute('data-app-move');
    scrollTo(0, 0);
    ui.refresh();
  };
  const go = next => { if (!ui.isPhone() || two() || step === next) return; history.pushState({ appStep: next }, ''); show(next, 'next'); };
  const picked = next => next === 'game' ? $('.hub-set.selected') : next === 'rules' ? $('.game-choice.selected') : true;
  addEventListener('popstate', event => {
    if (!teacher() || two()) return;
    const next = STEPS.includes(event.state?.appStep) ? event.state.appStep : 'bank';
    show(picked(next) ? next : 'bank', STEPS.indexOf(next) < STEPS.indexOf(step) ? 'back' : 'next');
  });
  document.addEventListener('click', event => {
    if (!ui.isPhone() || !(event.target instanceof Element) || !teacher()) return;
    // The second press of a double tap belongs to the screen before.
    if (performance.now() - since < 450 && event.target.closest('[data-game], [data-select-set], #createGameBtn')) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    if (event.target.closest('.bui-back') && !two() && step !== 'bank') { event.preventDefault(); event.stopImmediatePropagation(); history.back(); }
  }, true);
  document.addEventListener('click', event => {
    if (!ui.isPhone() || !(event.target instanceof Element)) return;
    if (event.isTrusted && event.target.closest('[data-select-set], [data-game]')) touched = true;
    if (event.target.closest('[data-select-set]')) setTimeout(() => go('game'), 110);
    else if (event.target.closest('[data-game]:not(:disabled)')) setTimeout(() => two() ? $('#settingsStep').scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) : go('rules'), 110);
  });
  // The page asks with the browser's own box; the app asks with a sheet and then answers the page.
  async function remove(row) {
    const name = row.parentElement.querySelector('.hub-set b').textContent, id = $('[data-delete-set]', row).dataset.deleteSet;
    if (!await ui.ask({ title: ui.say('刪除這個題庫？', 'Delete this question bank?'), text: ui.say(`「${name}」會永久刪除，不能復原。`, `“${name}” is deleted for good. This cannot be undone.`), yes: ui.say('刪除', 'Delete'), danger: true })) return;
    const own = window.confirm; window.confirm = () => true;
    try { document.querySelector(`[data-delete-set="${CSS.escape(id)}"]`)?.click(); } finally { window.confirm = own; }
  }
  const CLOSE = '#closeEditorBtn, #cancelEditorBtn';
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
  const text = (node, words) => { if (node && node.textContent !== words) node.textContent = words; };

  // From one screen after the other to both side by side and back: what was chosen stays, and the narrow window opens where the teacher was.
  function widths() {
    const on = two();
    if (on === beside) return;
    beside = on;
    if (on) {
      const n = STEPS.indexOf(step);
      root.removeAttribute('data-app-step'); root.removeAttribute('data-app-move'); step = 'bank';
      if (n > 0 && history.state?.appStep) { going = true; void Promise.resolve(ui.tidy()).then(() => { history.go(-n); setTimeout(() => { going = false; ui.refresh(); }, 250); }); }
      return;
    }
    ui.split(null);
    const next = !touched ? 'bank' : $('.game-choice.selected') ? 'rules' : $('.hub-set.selected') ? 'game' : 'bank';
    root.removeAttribute('data-app-step'); step = 'bank';
    for (const at of STEPS.slice(1, STEPS.indexOf(next) + 1)) history.pushState({ appStep: at }, '');
    show(next);
  }
  function drawBeside(view) {
    const bank = $('.bank-card', view), flow = $('.teacher-flow', view), list = $('#hubSetList', view);
    ui.split(flow, bank, 'banks');
    // Something is always chosen, so that the right side is never empty.
    if (!$('.hub-set.selected', list)) $('[data-select-set]', list)?.click();
    let head = $('.app-detail-title', flow);
    if (!head) { head = ui.make('h2', 'app-detail-title'); $('#gameStep').prepend(head); }
    text(head, $('.hub-set.selected b', list)?.textContent || '');
    for (const button of list.querySelectorAll('.hub-set')) { const on = button.classList.contains('selected'); if (button.hasAttribute('aria-current') !== on) on ? button.setAttribute('aria-current', 'true') : button.removeAttribute('aria-current'); }
  }

  function drawTeacher() {
    widths();
    if (going) return;
    if (!beside && !root.hasAttribute('data-app-step')) { if (history.state?.appStep) history.replaceState(null, ''); show('bank'); }
    const view = teacher(), flow = $('.teacher-flow', view);
    let bars = $('.app-steps', view);
    if (!bars) { bars = ui.make('div', 'app-steps'); bars.setAttribute('role', 'img'); bars.append(ui.make('i'), ui.make('i'), ui.make('i')); flow.before(bars); }
    const at = STEPS.indexOf(step), label = ui.say(`第 ${at + 1} 步，共 3 步`, `Step ${at + 1} of 3`);
    if (bars.getAttribute('aria-label') !== label) bars.setAttribute('aria-label', label);
    [...bars.children].forEach((node, i) => { if (node.classList.contains('is-done') !== i <= at) node.classList.toggle('is-done', i <= at); });
    const title = $('.bui-title');
    if (title) { base ||= title.textContent; text(title, beside ? base : ui.say(...TITLES[step])); }
    if (beside) drawBeside(view);
    const pushed = ui.isPad() && !beside && step !== 'bank';
    if (root.hasAttribute('data-app-pushed') !== pushed) root.toggleAttribute('data-app-pushed', pushed);
    // The bank that was chosen, on the next screen; pressing it goes back.
    const bank = $('.hub-set.selected b')?.textContent || '';
    let chosen = $('.app-chosen');
    if (!chosen) {
      chosen = ui.make('button', 'app-chosen'); chosen.type = 'button'; chosen.append(ui.icon('book'), ui.make('span'), ui.make('em', '', ui.say('更改', 'Change')));
      chosen.addEventListener('click', () => history.back());
      $('#gameStep .game-choice-grid').before(chosen);
    }
    text($('span:not(.app-icon)', chosen), bank);
    // The game that was chosen, over its settings.
    const game = $('.game-choice.selected');
    let card = $('.app-game-card');
    if (!card) { card = ui.make('div', 'app-game-card'); const words = ui.make('div'); words.append(ui.make('b'), ui.make('span')); card.append(words); $('#settingsStep > header').after(card); }
    if (game) {
      const art = `url("${$('img', game).getAttribute('src')}")`;
      if (card.dataset.art !== art) { card.dataset.art = art; card.style.backgroundImage = art; }
      text($('b', card), $('.game-copy b', game).textContent); text($('span', card), bank);
    }
    const create = $('#createGameBtn');
    if (!create.parentElement.hasAttribute('data-app-dock')) {
      const dock = ui.make('div'); dock.setAttribute('data-app-dock', '');
      create.closest('section').append($('#teacherHubError'), dock); dock.append(create);
    }
    for (const item of view.querySelectorAll('#quizSecondsInput option')) text(item, item.value + ui.say(' 秒', ' s'));
    for (const field of view.querySelectorAll('input[type="number"]')) if (field.inputMode !== 'numeric') field.inputMode = 'numeric';
    for (const row of view.querySelectorAll('.set-actions:not(:has(.app-more))')) {
      const more = ui.make('button', 'app-more', '⋯'); more.type = 'button';
      more.setAttribute('aria-label', ui.say('更多', 'More'));
      more.addEventListener('click', () => ui.menu(row.parentElement.querySelector('.hub-set b').textContent, [
        { text: ui.say('編輯題庫', 'Edit'), icon: 'pencil', act: () => $('[data-edit-set]', row).click() },
        { text: ui.say('刪除題庫', 'Delete'), icon: 'trash', danger: true, act: () => void remove(row) }]));
      row.append(more);
    }
    for (const [find, name] of [['.set-orb', 'book'], ['.new-set-button > span', 'plus']]) for (const node of view.querySelectorAll(find)) if (node.getAttribute('data-app-icon') !== name) node.setAttribute('data-app-icon', name);
  }

  function drawPupil() {
    // A row of filters only helps when rooms of more than one game are open.
    const games = new Set([...document.querySelectorAll('[data-room-game]')].map(node => node.dataset.roomGame)), row = $('.room-filter'), all = $('[data-filter="all"]', row).classList.contains('selected');
    if (all) for (const button of row.querySelectorAll('[data-filter]')) { const hide = button.dataset.filter !== 'all' && !games.has(button.dataset.filter); if (button.hidden !== hide) button.hidden = hide; }
    const idle = all && games.size < 2;
    if (row.classList.contains('is-idle') !== idle) row.classList.toggle('is-idle', idle);
  }
  ui.segments('.settings-panel select[data-arcade-setting], #durationSelect', { max: 4 });
  ui.each(() => {
    const editing = $('#questionBankModal')?.hidden === false, under = editing && ui.isPad();
    form($('#questionBankModal'), editing, $('#closeEditorBtn'));
    // What lies under the window cannot be reached.
    for (const node of [$('.pad-side'), $('.hub-app'), $('header.bui-bar')]) if (node && node.inert !== under) node.inert = under;
    if (!ui.isPhone()) { if (root.hasAttribute('data-app-step')) { root.removeAttribute('data-app-step'); if (base) text($('.bui-title'), base); } return; }
    if (teacher()) drawTeacher(); else if ($('#studentView.active')) drawPupil();
  });
})();
