// 互動白板. The page is a built React app: this file only adds names, icons and a few buttons around it.
(() => {
  const ui = BuiOAppUI, say = ui.say, root = document.documentElement;
  const one = (name, from = document) => from.querySelector(`[class*="_${name}_"]`);
  const room = () => new URLSearchParams(location.search).get('room') || '';
  ui.bar({ bar: 'header:has(> a[href="/"])', back: ':scope > a', title: 'strong' });

  let me; const user = () => (me ??= fetch('/api/auth/me', { credentials: 'include' }).then(res => res.json()).then(data => data.user || data.student || {}).catch(() => { me = null; return {}; }));
  const back = act => { const button = ui.make('button', 'app-back'); button.type = 'button'; button.setAttribute('aria-label', say('返回', 'Back')); button.addEventListener('click', act); return button; };
  /** One name and one picture for each tool; the page's own words stay for readers. */
  const tool = (node, icon, word) => { if (!node) return; if (node.dataset.appIcon !== icon) node.dataset.appIcon = icon; if (node.dataset.word !== word) node.dataset.word = word; };

  // ---- a worksheet keeps its own shape on a tall phone (the page stretches it over the whole board)
  const draw = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function (picture, ...at) {
    if (picture instanceof HTMLImageElement && picture.naturalWidth && (this.canvas.className.includes('_bgCanvas_') || this.canvas.className.includes('_miniCanvas_') || this.canvas.className.includes('_zoomCanvas_') || this.canvas.className.includes('_teacherBoard'))) {
      const shape = String(picture.naturalWidth / picture.naturalHeight); if (root.style.getPropertyValue('--board-shape') !== shape) { root.style.setProperty('--board-shape', shape); root.dataset.appSheet = ''; }
    }
    return draw.call(this, picture, ...at);
  };

  // ---- on an iPad: what was written keeps its shape when the iPad is turned or its window changes.
  // Every point is a part of the board's width and height, so a board with writing on it keeps
  // the proportions it was written in; an empty one takes the new ones.
  let padSeen = false, shape = 0, held = '', until = 0;
  const probe = document.createElement('canvas'); probe.width = probe.height = 48;
  function written(canvas) {
    if (!canvas?.width || !canvas.height) return false;
    const pen = probe.getContext('2d', { willReadFrequently: true });
    pen.clearRect(0, 0, 48, 48); pen.drawImage(canvas, 0, 0, 48, 48);
    return pen.getImageData(0, 0, 48, 48).data.some((value, i) => i % 4 === 3 && value > 0);
  }
  function keepShape(area, moved) {
    padSeen ||= ui.isPad();
    if (!padSeen || !area) return;
    // A person who comes back to the board finds it as it was left.
    const key = 'buio:app:board-shape:' + room();
    if (!shape) { try { shape = Number(sessionStorage.getItem(key)) || 0; } catch { /* only for now */ } if (shape) { until = Date.now() + 4000; setTimeout(() => keepShape(one('boardArea'), true), 4050); } }
    // The page is still taking its form and the writing is on its way.
    if (Date.now() < until) { hold(area, true); return; }
    if (moved) hold(area, shape > 0 && written(one('canvas', area)));
    if (!held) { const { width, height } = area.getBoundingClientRect(); if (width > 50 && height > 50) shape = width / height; }
    try { if (written(one('canvas', area))) sessionStorage.setItem(key, String(shape)); else if (!held) sessionStorage.removeItem(key); } catch { /* only for now */ }
  }
  function hold(area, on) {
    const { width, height } = area.getBoundingClientRect(), next = on && !('appSheet' in root.dataset) && Math.abs(width / height / shape - 1) > .02 ? String(shape) : '';
    if (next === held) return;
    held = next;
    next ? root.style.setProperty('--board-held', next) : root.style.removeProperty('--board-held');
    root.toggleAttribute('data-app-held', Boolean(next));
  }
  addEventListener('resize', () => keepShape(one('boardArea'), true));
  addEventListener('pointerup', () => setTimeout(() => keepShape(one('boardArea')), 60), { capture: true, passive: true });

  // On an iPad a board has the whole screen; the sidebar comes back with the list of boards. The core
  // looks at such a screen only now and then, so what changes on the page asks for it here.
  let watch = null;
  function playing(on) {
    if (Boolean(watch) === on) return;
    if (on) { watch = new MutationObserver(() => ui.refresh()); watch.observe(document.getElementById('root'), { childList: true, subtree: true }); root.setAttribute('data-app-play', 'any'); }
    else { watch.disconnect(); watch = null; root.removeAttribute('data-app-play'); }
  }

  // ---- home: the open boards come first, the number stays as a second way in
  let boards = null, failed = false, timer = 0;
  async function lookForBoards() {
    try {
      const res = await fetch('/api/classroom/sessions', { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(12000) }), data = await res.json();
      if (!res.ok || !Array.isArray(data.whiteboards)) throw new Error('boards');
      boards = data.whiteboards.filter(board => board.active).sort((a, b) => Number(b.teacherConnected) - Number(a.teacherConnected)); failed = false;
    } catch { failed = true; }
    drawBoards();
  }
  async function drawBoards() {
    if (!one('form') || (boards === null && !failed)) return;
    const { role, name } = await user(), section = one('form')?.closest('section'); if (role !== 'student' || !section) return;
    let list = section.querySelector('.app-boards'); if (!list) { list = ui.make('div', 'app-boards'); section.prepend(list); }
    const key = failed ? 'failed' : boards.map(board => board.roomCode + board.teacherConnected).join(); if (list.dataset.key === key) return; list.dataset.key = key;
    list.replaceChildren(ui.make('h2', '', say('開放中的白板', 'Open boards')));
    if (failed) {
      const box = ui.make('div', 'app-boards-none'), again = ui.make('button', '', say('再試一次', 'Try again')); again.type = 'button';
      again.addEventListener('click', () => { list.dataset.key = ''; lookForBoards(); });
      box.setAttribute('role', 'alert'); box.append(ui.icon('warning'), ui.make('p', '', say('未能查看開放中的白板，請檢查網絡。', 'The open boards could not be loaded. Check the connection.')), again); list.append(box);
    } else if (!boards.length) { const box = ui.make('div', 'app-boards-none'); box.append(ui.icon('board'), ui.make('p', '', say('現時沒有開放中的白板。老師開啟後會在這裡出現。', 'No board is open now. Your teacher’s board will appear here.'))); list.append(box); }
    else for (const board of boards) {
      const row = ui.make('button', 'app-room'), words = ui.make('span'); row.type = 'button';
      words.append(ui.make('b', '', say('老師的白板', 'Teacher’s board')), ui.make('small', '', `${say('房間', 'Room')} ${board.roomCode}${board.teacherConnected ? '' : say(' · 老師暫時離開', ' · teacher is away')}`));
      row.append(ui.make('i'), words, ui.make('em', '', say('加入', 'Join')));
      row.addEventListener('click', () => { location.href = `/whiteboard/class-student?room=${encodeURIComponent(board.roomCode)}&name=${encodeURIComponent(name)}`; });
      list.append(row);
    }
  }
  function home() {
    const on = Boolean(one('form')); if (on && !timer) { lookForBoards(); timer = setInterval(() => { if (!document.hidden) lookForBoards(); }, 5000); }
    if (!on && timer) { clearInterval(timer); timer = 0; }
    if (on) drawBoards();
  }

  // ---- the name is known: a pupil who typed a number goes straight to the board
  let named = false;
  function joinPage() {
    const card = one('joinCard'); if (!card) return;
    if (!card.querySelector('.app-back')) card.prepend(back(() => { location.href = '/whiteboard'; }));
    const refused = card.querySelector('form > p');
    if (refused && !card.dataset.appRefused) {
      // shown out, or not one of the chosen classes: nothing to fill in here
      card.dataset.appRefused = '1';
      const go = ui.make('button', 'app-refused-back', say('返回白板', 'Back to whiteboards')); go.type = 'button'; go.addEventListener('click', () => { location.href = '/whiteboard'; }); card.append(go);
    }
    if (!named && !refused && room() && !new URLSearchParams(location.search).get('name')) { named = true; user().then(({ role, name }) => { if (role !== 'student' || !name || !one('joinCard')) return; const url = new URL(location.href); url.searchParams.set('name', name); location.replace(url); }); }
  }

  // While this runs, the swipe from the left edge is off (data-app-stay), and any other way back asks as the arrow does.
  let shut = null, leaving;
  function stay(on, leave) {
    if (root.hasAttribute('data-app-stay') !== on) root.toggleAttribute('data-app-stay', on);
    leaving = leave;
    const arm = () => { shut = ui.back(() => { shut = null; arm(); leaving(); }); };
    if (on && !shut) arm(); else if (!on && shut) { const done = shut; shut = null; done(); }
  }

  // ---- a pupil's board
  async function leaveBoard() {
    if (document.querySelector('dialog.app-sheet[open]')) return;
    if (await ui.ask({ title: say('要離開白板嗎？', 'Leave the board?'), text: say('老師未結束課堂前，可以再加入。', 'You can join again until your teacher ends the class.'), yes: say('離開', 'Leave'), no: say('繼續書寫', 'Keep writing') })) location.href = '/whiteboard';
  }
  function board() {
    const area = one('boardArea'), box = area?.parentElement; if (!box) return;
    if (!box.querySelector(':scope > .app-board-bar')) {
      const bar = ui.make('header', 'app-board-bar');
      bar.append(back(leaveBoard),
        ui.make('strong', '', say('白板', 'Board')), ui.make('span', '', `${say('房間', 'Room')} ${room()}`));
      box.prepend(bar);
    }
    const bar = one('toolbar'); if (!bar) return;
    const [pen, shape, eraser] = bar.querySelectorAll(':scope > [class*="_toolBtn_"]');
    for (const [node, word] of [[pen, say('筆', 'Pen')], [shape, say('圖形', 'Shapes')], [eraser, say('橡皮擦', 'Eraser')]]) if (node && node.dataset.word !== word) node.dataset.word = word;
    if (!bar.querySelector('.app-clear')) {
      const clear = ui.make('button', 'app-clear'); clear.type = 'button'; clear.append(ui.icon('trash'), ui.make('span', '', say('清除', 'Clear')));
      clear.addEventListener('click', async () => {
        if (!await ui.ask({ title: say('要清除整塊白板嗎？', 'Clear the whole board?'), text: say('清除後不能復原。', 'This cannot be undone.'), yes: say('清除', 'Clear'), no: say('保留', 'Keep it'), danger: true })) return;
        const slider = one('clearSlider'); if (!slider) return;
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(slider, '100'); slider.dispatchEvent(new Event('input', { bubbles: true }));
      });
      bar.append(clear);
    }
  }

  // ---- the teacher's board: name and number on top, tools at the bottom
  async function endClass() {
    if (!await ui.ask({ title: say('要結束課堂嗎？', 'End the class?'), text: say('所有學生會離開，筆跡不會保留。', 'Every pupil leaves and the writing is not kept.'), yes: say('結束課堂', 'End the class'), no: say('取消', 'Cancel'), danger: true })) return;
    try {
      const res = await fetch('/api/whiteboard/sessions/end', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ roomId: room() }) });
      if (!res.ok) throw new Error('end'); location.href = '/whiteboard';
    } catch { ui.toast(say('未能結束課堂，請檢查網絡後再試。', 'The class could not be ended. Check the connection and try again.')); }
  }
  ui.sure('[class*="_resumed_"] button:first-of-type', () => ({ title: say('要改用全新白板嗎？', 'Use a new board?'), text: say('所有學生會離開，上次的筆跡不會保留。', 'Every pupil leaves and the writing on the last board is not kept.'), yes: say('改用全新白板', 'Use a new board'), no: say('取消', 'Cancel'), danger: true }));

  function leaveTeacher() {
    if (document.querySelector('dialog.app-sheet[open]')) return;
    ui.menu(say('離開白板', 'Leave the board'), [
      { text: say('結束課堂', 'End the class'), note: say('學生會離開，筆跡不會保留', 'Pupils leave; the writing is not kept'), icon: 'stop', danger: true, act: endClass },
      { text: say('留在白板', 'Stay on the board'), icon: 'board', act: () => {} }]);
  }
  function teacher() {
    const head = one('header'), tools = one('headerRight'); if (!head || !tools) return;
    const count = one('studentCount', head);
    if (count) { const n = parseInt(count.textContent.replace(/\D/g, ''), 10) || 0, words = say(`${n} 人`, n === 1 ? '1 pupil' : `${n} pupils`); if (count.dataset.word !== words) count.dataset.word = words; }
    if (!head.querySelector('.app-back')) {
      head.prepend(back(leaveTeacher));
      const more = ui.make('button', 'app-board-more', '⋯'); more.type = 'button'; more.setAttribute('aria-label', say('更多', 'More'));
      more.addEventListener('click', () => ui.menu(say('更多', 'More'), [
        { text: say('班級／組別', 'Classes and groups'), note: say('誰可以看見這塊白板', 'Who can see this board'), icon: 'people', act: () => one('wrapper', tools)?.querySelector('button')?.click() },
        { text: say('清除全部白板', 'Clear every board'), icon: 'trash', danger: true, act: () => one('clearBtn', tools)?.click() },
        { text: say('結束課堂', 'End the class'), icon: 'stop', danger: true, act: endClass }]));
      head.append(more);
      one('roomBadge', head)?.addEventListener('click', () => one('qrContainer')?.click());
      one('clearBtn', tools)?.addEventListener('click', async event => {
        const button = event.currentTarget; if (!ui.isPhone() || button.dataset.sure) return;
        event.preventDefault(); event.stopPropagation();
        if (await ui.ask({ title: say('要清除所有白板嗎？', 'Clear every board?'), text: say('所有學生的筆跡都會清除，不能復原。', 'The writing of every pupil is removed and cannot be brought back.'), yes: say('清除全部', 'Clear all'), no: say('取消', 'Cancel'), danger: true })) { button.dataset.sure = '1'; button.click(); delete button.dataset.sure; }
      }, true);
    }
    const badge = one('roomBadge', head); if (badge && badge.dataset.code !== room()) badge.dataset.code = room();
    const name = head.querySelector('h1'), word = one('uploadBtn', tools) ? say('工作紙', 'Worksheet') : say('白板', 'Board'); if (name && name.dataset.word !== word) name.dataset.word = word;
    tool(one('qrContainer', tools), 'qr', say('加入碼', 'Join')); tool(one('teachingBtn', tools), 'pencil', say('示範', 'Teach')); tool(one('uploadBtn', tools), 'image', say('上載圖片', 'Picture'));
    const buzz = one('buzzerBtn', tools); tool(buzz, 'bell', say('搶答', 'Buzz'));
    tool(one('lockBtn', tools), 'lock', say('鎖定', 'Lock')); tool(one('unlockBtn', tools), 'unlock', say('解鎖', 'Unlock'));
    const empty = one('emptyState');
    // React keeps the same box when the first pupil comes in.
    for (const card of document.querySelectorAll('.app-code')) if (card.parentElement !== empty) card.remove();
    if (empty && !empty.querySelector('.app-code')) {
      const card = ui.make('div', 'app-code'), qr = one('qrContainer', tools)?.querySelector('svg')?.cloneNode(true);
      card.append(ui.make('span', '', say('房間號碼', 'Room code')), ui.make('strong', '', room())); if (qr) { const frame = ui.make('div'); frame.append(qr); card.append(frame); }
      empty.prepend(card);
    }
    const reward = one('rewardEditor'); if (reward && !reward.dataset.seen) { reward.dataset.seen = '1'; reward.scrollIntoView({ block: 'center' }); }
    const zoom = one('zoomToolbar'); if (zoom) { const [pen, eraser, clear] = zoom.children; tool(pen, 'pencil', say('筆', 'Pen')); tool(eraser, 'eraser', say('橡皮擦', 'Eraser')); tool(clear, 'trash', say('清除', 'Clear')); }
  }
  // The number beside the board in the iPad's list: the class that has just ended is not counted any more.
  let onBoard = false;
  async function recount() {
    const kept = ui.isPad() && ui.nav.data(); if (!kept || kept.role === 'teacher') return;
    try {
      const open = await fetch('/api/classroom/sessions', { credentials: 'include', cache: 'no-store' }).then(reply => reply.json());
      const badge = [open.whiteboards, open.buzzers].flat().filter(Boolean).length;
      ui.nav.set({ ...kept, items: kept.items.map(item => item.id === 'whiteboard' ? { ...item, badge } : item) });
    } catch { /* the next page reads it again */ }
  }
  ui.each(() => {
    // React keeps the same box when the class is over: the bar of the board goes with the board.
    for (const bar of document.querySelectorAll('.app-board-bar')) if (!one('boardArea', bar.parentElement)) bar.remove();
    stay(Boolean(one('boardArea') || (one('headerRight') && !one('joinCard'))), () => one('boardArea') ? leaveBoard() : leaveTeacher());
    playing(Boolean(ui.isPad() && (one('boardArea') || (one('headerRight') && !one('joinCard')))));
    if (one('boardArea')) onBoard = true; else if (onBoard && one('joinCard')) { onBoard = false; setTimeout(recount, 600); }
    keepShape(one('boardArea'));
    if (!ui.isPhone()) return; root.dataset.appBoard = one('boardArea') ? 'pupil' : one('headerRight') ? 'teacher' : one('joinCard') ? 'join' : 'home'; home(); joinPage(); board(); teacher(); });
})();
