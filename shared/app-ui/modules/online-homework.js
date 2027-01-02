/* 網上功課 on a phone. A pupil sees one question at a time with its button under the thumb.
   A teacher makes homework in three steps, sees results as short lists, and marks with
   five buttons that stay in place. Every control below only presses the page's own. */
(function () {
  'use strict';
  const ui = window.BuiOAppUI, { make, say, clean } = ui, root = document.documentElement;
  const one = (find, from = document) => from.querySelector(find), all = (find, from = document) => [...from.querySelectorAll(find)];
  const text = (node, value) => { if (node && node.textContent !== value) node.textContent = value; };
  const flag = (node, name, on = true) => { if (node && node.hasAttribute(name) !== Boolean(on)) node.toggleAttribute(name, Boolean(on)); };
  const attr = (node, name, value) => { if (node.getAttribute(name) !== value) node.setAttribute(name, value); };
  const button = (className, name, act) => { const node = make('button', className, name); node.type = 'button'; node.addEventListener('click', event => { event.stopPropagation(); act(event); }); return node; };
  ui.bar({ bar: '.top:not(:has([data-m]))', back: 'a.ghost, button.ghost', title: 'h1' });
  ui.segments('.sheetset select, select[data-p="mode"], [data-f="mode"], [data-f="shape"], [data-f="layout"], [data-f="lang"], [data-f="hand"], [data-f="photos"], [data-ai="kind"]');

  const mine = { step: '', at: '', open: '', count: 0, side: '', question: '', who: 'done', part: 'questions', known: null };
  /** Buttons side by side: [[value, name]]. */
  function sides(row, choices, value, act) {
    const state = JSON.stringify([choices, value]);
    if (row.dataset.state === state) return;
    row.dataset.state = state;
    row.setAttribute('role', 'radiogroup');
    row.replaceChildren(...choices.map(([key, name]) => { const node = button('app-segment', name, () => act(key)); node.setAttribute('role', 'radio'); node.setAttribute('aria-checked', String(key === value)); return node; }));
  }
  const kept = (find, build) => one(find) || build();

  // ---------------------------------------------------------------- the teacher's list
  function list() {
    const fresh = one('.top [data-do="new"]');
    if (fresh && !fresh.getAttribute('aria-label')) { fresh.setAttribute('aria-label', clean(fresh.textContent)); fresh.textContent = say('＋ 新增', '+ New'); }
    // What it earns sits at the end of the last line.
    for (const coin of all('.hw:not(.teacher) .meta > [data-icon="coin"]')) { const before = coin.previousSibling; if (before?.nodeType === 3 && /\s·\s*$/.test(before.data)) before.data = before.data.replace(/\s·\s*$/, ''); }
    for (const row of all('.hw.teacher')) {
      const tools = one('.tools', row);
      if (!tools || one('.oh-more', row)) continue;
      const more = button('oh-more', '⋯', () => ui.menu(clean(one('strong', row).textContent), all('button', tools).map(node => ({ text: clean(node.textContent), icon: node.dataset.do === 'delete' ? 'trash' : 'copy', danger: node.dataset.do === 'delete', act: () => node.click() }))));
      more.setAttribute('aria-label', say('更多', 'More'));
      row.append(more);
    }
  }

  // ---------------------------------------------------------------- making homework, step by step
  const STEPS = () => [['about', say('內容', 'Content')], one('#ai [data-do="aiQuestions"], #ai [data-ai]') && ['ai', say('AI 出題', 'AI')], ['questions', say('題目', 'Questions') + ' ' + all('.qcard').length]].filter(Boolean);
  function go(step) { mine.step = step; ui.refresh(); scrollTo(0, 0); }
  function editor(box) {
    const at = location.hash, draft = Boolean(one('.setup [data-c="title"]', box)), cards = all('.qcard', box);
    if (mine.at !== at) Object.assign(mine, { at, step: !draft || !cards.length ? 'about' : 'questions', open: '', known: null });
    if (draft && mine.known === null && !clean(one('[data-c="title"]', box).value)) mine.step = 'about';
    const steps = STEPS();
    if (!steps.some(([key]) => key === mine.step)) mine.step = 'about';
    attr(box, 'data-oh-step', mine.step);
    const row = kept('.oh-steps', () => { const node = make('div', 'oh-steps'), inner = make('div', 'app-segments'); node.append(inner); box.before(node); return node; });
    sides(row.firstChild, steps, mine.step, go);

    // Each question is one line; a press opens it.
    const ids = cards.map(card => card.dataset.id);
    if (mine.known) { const fresh = ids.filter(id => !mine.known.includes(id)); if (fresh.length === 1 && mine.step === 'questions') { mine.open = fresh[0]; mine.reveal = true; } else if (fresh.length > 1 && mine.step === 'ai') ui.toast(say(`已加入 ${fresh.length} 題`, `${fresh.length} questions added`)); }
    mine.known = ids;
    cards.forEach((card, i) => {
      flag(card, 'data-oh-open', card.dataset.id === mine.open);
      let line = one(':scope > .oh-row', card);
      if (!line) {
        line = make('div', 'oh-row');
        const main = button('oh-line', '', () => { mine.open = mine.open === card.dataset.id ? '' : card.dataset.id; ui.refresh(); });
        main.append(make('b', 'oh-no'), make('span', 'oh-what'), make('i', 'oh-warn'));
        line.append(main);
        if (draft) {
          const more = button('oh-more', '⋯', () => {
            const icons = { up: 'bars', down: 'bars', again: 'magic', twin: 'copy', drop: 'trash' };
            ui.menu(say('第 ', 'Question ') + (all('.qcard').indexOf(card) + 1) + say(' 題', ''), all('.qhead .tools button', card).map(node => ({ text: clean(node.getAttribute('aria-label') || node.textContent), icon: icons[node.dataset.do] || 'more', danger: node.dataset.do === 'drop', disabled: node.disabled, act: () => node.click() })));
          });
          more.setAttribute('aria-label', say('更多', 'More'));
          line.append(more);
        }
        card.prepend(line);
      }
      const [number, what, warn] = line.firstChild.children, kind = clean(one('.qhead .tag', card)?.textContent);
      const prompt = clean(one('[data-f="prompt"]', card)?.value || one('h3', card)?.textContent || one('[data-f="word"], [data-f="text"]', card)?.value);
      text(number, String(i + 1));
      const words = JSON.stringify([kind, prompt]);
      if (what.dataset.state !== words) { what.dataset.state = words; what.replaceChildren(make('small', '', kind), document.createTextNode(prompt || say('未填寫題目', 'Not written yet'))); }
      const stop = one('.problems .stop', card), look = one('.problems li', card);
      attr(warn, 'class', 'oh-warn' + (stop ? ' is-stop' : look ? ' is-look' : ''));
      attr(line.firstChild, 'aria-expanded', String(card.dataset.id === mine.open));
    });
    // What can be done to one choice of an answer.
    for (const line of all('.optionrows > div', box)) {
      if (one('.oh-more', line) || !one('button', line)) continue;
      const more = button('oh-more', '⋯', () => ui.menu(clean(one('[data-option]', line)?.value) || say('選項', 'Choice'), all('button:not(.oh-more)', line).map(node => ({ text: clean(node.title || node.getAttribute('aria-label') || node.textContent), icon: node.dataset.icon || (node.dataset.do.startsWith('drop') ? 'trash' : ''), danger: node.dataset.do.startsWith('drop'), disabled: node.disabled, act: () => node.click() }))));
      more.setAttribute('aria-label', say('更多', 'More'));
      line.append(more);
    }
    if (mine.reveal) { mine.reveal = false; one(`.qcard[data-oh-open]`)?.scrollIntoView({ block: 'start' }); }

    // Which AI writes is for those who want to choose.
    const panel = one('#ai', box), first = one('[data-ai="model"]', panel || box)?.closest('.field');
    if (first && !first.closest('.oh-more-ai')) {
      const fold = make('details', 'oh-more-ai');
      fold.append(make('summary', '', say('進階：選擇 AI 模型', 'Advanced: AI model')));
      first.before(fold);
      for (const node of [...all(':scope > .field:has([data-ai="model"], [data-ai="reviewModel"], [data-ai="blindModel"])', panel), one('#writerNote', panel), one('#aiUsage', panel)]) if (node) fold.append(node);
      const note = one('.ainote', panel);
      panel.append(fold); if (note) panel.append(note);
    }
    const speech = one('#speech', box), head = speech && !speech.hidden && one('h2', speech);
    if (head) {
      flag(speech, 'data-oh-open', Boolean(mine.speech));
      if (!one('.oh-fold', head)) { const fold = button('oh-fold', '', () => { mine.speech = !mine.speech; ui.refresh(); }); fold.setAttribute('aria-label', say('朗讀設定', 'Reading settings')); head.append(fold); }
    }

    // New questions come from a list of kinds.
    const adders = one('#adders', box);
    if (adders && !one('.oh-add', box)) {
      const add = button('oh-add', say('新增題目', 'Add a question'), () => {
        const { body, close } = ui.openSheet(say('新增題目', 'Add a question')), kinds = make('div', 'app-options');
        const line = (node, icon) => { const option = make('button', 'app-option'), words = make('span', 'app-option-text', clean(one('.tag', node)?.textContent || node.textContent)); option.type = 'button'; if (icon) option.append(ui.icon(icon)); const about = one('small', node); if (about) words.append(make('small', '', clean(about.textContent))); option.append(words); option.addEventListener('click', () => { close(); node.click(); }); return option; };
        all(':scope > .types button', adders).forEach(node => kinds.append(line(node)));
        all(':scope > .row button', adders).forEach(node => kinds.append(line(node, node.dataset.icon)));
        const others = all('details .types button', adders);
        if (others.length) { kinds.append(make('div', 'app-option-group', clean(one('details summary', adders).textContent))); others.forEach(node => kinds.append(line(node))); }
        body.append(kinds);
      });
      add.prepend(ui.icon('plus'));
      adders.before(add);
    }

    const dock = kept('.oh-dock', () => { const node = make('div', 'oh-dock'); node.setAttribute('data-app-dock', ''); box.append(node); return node; });
    const next = steps[steps.findIndex(([key]) => key === mine.step) + 1], trial = one('.top [data-do="try"]'), give = one('.top [data-do="publish"], .top a.primary');
    const wanted = JSON.stringify([mine.step, next, Boolean(trial), clean(give?.textContent), cards.length > 0]);
    if (dock.dataset.state !== wanted) {
      dock.dataset.state = wanted;
      const parts = [];
      if (draft && next) parts.push(button('app-button' + (mine.step === 'ai' ? ' is-plain' : ''), say('下一步：', 'Next: ') + next[1], () => go(next[0])));
      else {
        if (trial && cards.length) parts.push(button('app-button is-plain', clean(trial.textContent), () => one('.top [data-do="try"]').click()));
        if (give && (cards.length || !draft)) parts.push(button('app-button', clean(give.textContent.replace(/→/, '')), () => one('.top [data-do="publish"], .top a.primary').click()));
      }
      dock.replaceChildren(...parts);
    }
  }

  // ---------------------------------------------------------------- how the class did
  function results(wrap) {
    const table = one('.tablebox table', wrap), stats = one('.qstats', wrap);
    if (!table || !stats) return;
    flag(table, 'data-app-native');
    const rows = all('tbody tr', table), handed = row => row.classList.contains('submitted'), call = one('.markcall', wrap);
    const row = kept('.oh-parts', () => { const node = make('div', 'app-segments oh-parts'); stats.previousElementSibling.previousElementSibling.before(node); return node; });
    sides(row, [['questions', one(':scope > h2', wrap) ? clean(all(':scope > h2', wrap)[0].textContent) : ''], ['pupils', clean(all(':scope > h2', wrap)[1].textContent)]], mine.part, key => { mine.part = key; ui.refresh(); });
    attr(wrap, 'data-oh-part', mine.part);
    const count = [rows.filter(handed).length, rows.filter(item => !handed(item)).length];
    if (!count[0] && mine.who === 'done') mine.who = 'open';
    const who = kept('.oh-who', () => { const node = make('div', 'app-segments oh-who'); table.parentElement.before(node); return node; });
    sides(who, [['done', say('已交', 'Handed in') + ' ' + count[0]], ['open', say('未交', 'Not yet') + ' ' + count[1]]], mine.who, key => { mine.who = key; ui.refresh(); });
    for (const item of rows) {
      flag(item, 'data-oh-off', handed(item) !== (mine.who === 'done'));
      const see = one('[data-do="see"]', item);
      if (see && !item.dataset.ohPress) { item.dataset.ohPress = '1'; item.addEventListener('click', event => { if (!event.target.closest('button')) see.click(); }); }
    }
    if (call) flag(call, 'data-app-dock');
  }

  // ---------------------------------------------------------------- marking
  function marking(box) {
    const head = one('.top');
    flag(head, 'data-app-bar'); flag(one('[data-m="back"]', head), 'data-app-back'); flag(one('h1', head), 'data-app-title');
    const levels = one('.levels', box);
    flag(levels, 'data-app-dock');
    const now = one('.pupils .now', box), strip = one('.pupils', box);
    if (now && strip.dataset.at !== now.dataset.pupil) { strip.dataset.at = now.dataset.pupil; centre(strip, now); }
  }

  // ---------------------------------------------------------------- a pupil at work
  function player(box) {
    all('table', box).forEach(node => flag(node, 'data-app-native'));
    const head = one('.playbar', box), exit = one('[data-exit]', head), title = one('strong', head), dots = one('.dots', box), now = one('.dots .now', box);
    if (exit && !exit.getAttribute('aria-label')) exit.setAttribute('aria-label', clean(exit.textContent.replace('←', '')));
    if (title && now) { const words = say('第 ', 'Question ') + now.dataset.go.replace(/\d+/, n => Number(n) + 1) + say(' 題', ''); if (title.dataset.ohName !== words) title.dataset.ohName = words; }
    if (now) centre(dots, now);
    all('.question > .actions', box).forEach(node => flag(node, 'data-app-dock'));
    // The text and the question each get the whole screen. A text to listen to stays with its question.
    const passage = one('.passage', box), main = one('main', box), key = location.hash + (box.closest('dialog') ? 't' : '');
    const read = passage && !one('[data-hear], audio', passage);
    if (mine.playing !== key) { mine.playing = key; mine.side = all('.dots button:is(.right, .wrong, .part, .wait)', box).length ? 'ask' : 'text'; }
    if (!read) { if (main?.dataset.ohSide) delete main.dataset.ohSide; one('.oh-sides', box)?.remove(); return; }
    const opener = one('[data-passage][aria-expanded="false"]', passage);
    if (opener) { opener.click(); return; }
    if (main.dataset.ohSide !== mine.side) main.dataset.ohSide = mine.side;
    let row = one('.oh-sides', box);
    if (!row) { row = make('div', 'app-segments oh-sides'); main.before(row); }
    sides(row, [['text', say('文章', 'Text')], ['ask', say('題目', 'Question')]], mine.side, side => { mine.side = side; ui.refresh(); scrollTo(0, 0); box.closest('dialog')?.scrollTo(0, 0); });
    if (!one('.oh-toask', main)) { const next = button('app-button', say('看題目', 'To the question'), () => { mine.side = 'ask'; ui.refresh(); scrollTo(0, 0); box.closest('dialog')?.scrollTo(0, 0); }), foot = make('div', 'oh-toask'); foot.setAttribute('data-app-dock', ''); foot.append(next); passage.append(foot); }
  }
  // ---------------------------------------------------------------- a second tap is not an answer to what it has not seen
  // After a level the next pupil is there, and after 檢查答案 the button to the next question,
  // both under the same finger.
  let work = '', since = 0;
  const pupilNow = () => { const now = one('.pupils .now'); return now ? (one('[data-m="question"]')?.value || '') + now.dataset.pupil + now.textContent : ''; };
  function fresh() { const now = pupilNow(); if (now !== work) { work = now; since = performance.now(); } return performance.now() - since; }
  document.addEventListener('click', event => {
    const node = event.target.closest?.('[data-level], [data-forward]');
    if (!node || !ui.isPhone()) return;
    let early;
    if (node.dataset.level) {
      const age = fresh(), coming = all('.handedwork img').some(image => !image.complete);
      early = age < 450 || (coming && age < 5000);
      if (coming && age >= 450 && early) ui.toast(say('作品仍在載入，請稍等', 'The work is still loading'));
    } else { if (!node.dataset.ohSince) node.dataset.ohSince = performance.now(); early = performance.now() - node.dataset.ohSince < 450; }
    if (early) { event.preventDefault(); event.stopImmediatePropagation(); }
  }, true);

  const centre = (strip, now) => { const a = strip.getBoundingClientRect(), b = now.getBoundingClientRect(); strip.scrollLeft += b.left + b.width / 2 - a.left - a.width / 2; };

  // ---------------------------------------------------------------- the help button (shared/rescue.js)
  // Its card keeps to clear space, and what it speaks of gets a frame that leaves the words alone.
  let rings = null, hinted = '';
  function rescue() {
    const host = document.getElementById('buio-rescue');
    if (!host || host.hidden) return;
    const title = one('header strong', host), show = one('.show', host), ring = one('ellipse', host), card = one('section', host);
    let frame = one('.oh-ring', host);
    if (!frame) { frame = make('div', 'oh-ring'); show.prepend(frame); }
    const place = () => {
      const [x, y, rx, ry] = ['cx', 'cy', 'rx', 'ry'].map(name => Number(ring.getAttribute(name)) || 0), point = rx === 34 && ry === 28;
      Object.assign(frame.style, { left: x - rx + 'px', top: y - ry + 'px', width: rx * 2 + 'px', height: ry * 2 + 'px', borderRadius: point ? '50%' : '14px' });
      const dock = one('#app .question > .actions')?.getBoundingClientRect().top || innerHeight, low = Math.max(10, innerHeight - Math.min(dock, innerHeight) + 6);
      host.style.setProperty('--oh-low', low + 'px');
      // Down by the answer button, unless it hides less of what it speaks of further up.
      const head = one('.playbar')?.getBoundingClientRect().bottom || 58, tall = card.offsetHeight;
      const hides = from => Math.max(0, Math.min(y + ry, from + tall) - Math.max(y - ry, from));
      flag(card, 'data-oh-high', hides(innerHeight - low - tall) > hides(head + 4));
    };
    if (!rings) { rings = new MutationObserver(place); rings.observe(ring, { attributes: true }); addEventListener('resize', place); }
    if (show.hidden) { hinted = ''; return; }
    place();
    host.closest('body').style.setProperty('--oh-tip', card.offsetHeight + 'px');
    // The answers come up above the card, as far as what it speaks of stays in view.
    const asked = title.textContent;
    if (hinted !== asked && (ui.isPad() || innerHeight > innerWidth) && !card.hasAttribute('data-oh-high')) requestAnimationFrame(() => {
      const last = one('#app .question > .qbody')?.lastElementChild, bar = one('.playbar')?.getBoundingClientRect().bottom || 58;
      if (!last || show.hidden) return;
      const over = last.getBoundingClientRect().bottom + 10 - card.getBoundingClientRect().top, room = Number(ring.getAttribute('cy')) - Number(ring.getAttribute('ry')) - bar - 8;
      // The row of numbers goes under the bar whole, or not at all.
      const dots = one('#app .player .dots')?.getBoundingClientRect().bottom - bar || 0, by = Math.min(Math.max(over, dots > 0 && room >= dots ? dots : 0), room);
      if (over > 4 && by > 4) scrollBy({ top: by, behavior: 'instant' });
    });
    hinted = asked;
  }

  // ---------------------------------------------------------------- a photo over the whole screen
  document.addEventListener('click', event => {
    const link = event.target.closest?.('.photos a, .photos figure img');
    if (!link || event.target.closest('button')) return;
    event.preventDefault(); event.stopPropagation();
    photo(link.matches('img') ? link : one('img', link));
  }, true);
  function photo(from) {
    const box = make('dialog', 'oh-photo'), stage = make('div', 'oh-stage'), image = make('img'), tools = make('div', 'oh-phototools');
    let turned = Number(/rotate\((-?\d+)deg\)/.exec(from.style.transform)?.[1]) || 0, size = 1, x = 0, y = 0;
    const act = (name, icon, press) => { const node = button('oh-tool', '', press); node.append(ui.icon(icon)); node.setAttribute('aria-label', name); return node; };
    const fit = () => { const side = turned % 180 !== 0, w = image.naturalWidth || 1, h = image.naturalHeight || 1; return Math.min(stage.clientWidth / (side ? h : w), stage.clientHeight / (side ? w : h)); };
    const paint = () => {
      const base = fit(), side = turned % 180 !== 0, w = (side ? image.naturalHeight : image.naturalWidth) * base * size, h = (side ? image.naturalWidth : image.naturalHeight) * base * size;
      const most = [Math.max(0, (w - stage.clientWidth) / 2), Math.max(0, (h - stage.clientHeight) / 2)];
      x = Math.min(most[0], Math.max(-most[0], x)); y = Math.min(most[1], Math.max(-most[1], y));
      image.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px) rotate(${turned}deg) scale(${base * size})`;
    };
    const zoom = (next, cx = 0, cy = 0) => { next = Math.min(6, Math.max(1, next)); const by = next / size; x = cx - (cx - x) * by; y = cy - (cy - y) * by; size = next; paint(); };
    const bigger = act(say('放大', 'Zoom in'), 'plus', () => zoom(size * 1.6)), smaller = act(say('縮小', 'Zoom out'), 'minus', () => zoom(size / 1.6));
    tools.append(smaller, act(say('旋轉', 'Rotate'), 'redo', () => { turned += 90; size = 1; x = y = 0; paint(); }), bigger);
    const shut = act(say('關閉', 'Close'), 'cross', () => box.close());
    shut.classList.add('is-close');
    image.alt = from.alt; image.src = from.currentSrc || from.src;
    image.addEventListener('load', paint);
    stage.append(image); box.append(stage, shut, tools); document.body.append(box);
    box.setAttribute('aria-label', say('相片', 'Photo'));
    // Two fingers make it larger, one moves it, two taps go in and out.
    const fingers = new Map(); let start = null, tapped = 0;
    const middle = () => { const [a, b = a] = [...fingers.values()], r = stage.getBoundingClientRect(); return { x: (a.x + b.x) / 2 - r.left - r.width / 2, y: (a.y + b.y) / 2 - r.top - r.height / 2, far: Math.hypot(a.x - b.x, a.y - b.y) }; };
    const begin = () => { start = fingers.size ? { ...middle(), size, px: x, py: y } : null; };
    stage.addEventListener('pointerdown', event => { stage.setPointerCapture(event.pointerId); fingers.set(event.pointerId, { x: event.clientX, y: event.clientY, ox: event.clientX, oy: event.clientY }); begin(); });
    stage.addEventListener('pointermove', event => {
      const finger = fingers.get(event.pointerId);
      if (!finger) return;
      finger.x = event.clientX; finger.y = event.clientY;
      const now = middle();
      if (fingers.size > 1 && start.far) size = Math.min(6, Math.max(1, start.size * now.far / start.far));
      x = now.x - (start.x - start.px) * size / start.size; y = now.y - (start.y - start.py) * size / start.size;
      paint();
    });
    const end = event => {
      const finger = fingers.get(event.pointerId);
      if (!finger) return;
      fingers.delete(event.pointerId);
      if (event.type === 'pointerup' && !fingers.size && Math.hypot(finger.x - finger.ox, finger.y - finger.oy) < 8) { const at = Date.now(), r = stage.getBoundingClientRect(); if (at - tapped < 320) { zoom(size > 1.05 ? 1 : 2.5, finger.x - r.left - r.width / 2, finger.y - r.top - r.height / 2); tapped = 0; } else tapped = at; }
      begin();
    };
    stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
    stage.addEventListener('wheel', event => { event.preventDefault(); const r = stage.getBoundingClientRect(); zoom(size * (event.deltaY < 0 ? 1.15 : 1 / 1.15), event.clientX - r.left - r.width / 2, event.clientY - r.top - r.height / 2); }, { passive: false });
    addEventListener('resize', paint);
    box.addEventListener('close', () => { removeEventListener('resize', paint); box.remove(); });
    box.showModal(); paint();
  }

  // ---------------------------------------------------------------- the result, and amounts in plain words
  /** A whole mark is told only when everything has been marked. */
  function result() {
    const score = one('.wrap > .score'), percent = score && one('.percent', score), parts = all('.wrap > .review:not(details)'), left = parts.filter(node => node.classList.contains('wait')).length;
    if (!percent || !left || one('.oh-marked', score)) return;
    const right = parts.filter(node => node.classList.contains('right')).length, done = parts.length - left;
    flag(score, 'data-oh-waiting');
    percent.after(make('p', 'oh-marked', say(`已改 ${done} 題，答對 ${right} 題`, `${done} marked, ${right} right`)));
    attr(one('.bigicon', score), 'data-icon', 'pencil');
  }
  /** What the AI costs is counted in units nobody knows: ten thousand of them are the day's share. */
  function plain() {
    for (const box of all('dialog[open], #ai, .usage-panel')) {
      const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const node = walk.currentNode;
        if (!/neurons?/i.test(node.data)) continue;
        node.data = node.data.replace(/([\d,]+)\s*neurons?/gi, (_, n) => { const part = Math.max(1, Math.round(n.replace(/,/g, '') / 100)); return say(`今日 AI 額度的 ${part}%`, `${part}% of today’s AI`); }).replace(/\s*[（(]\s*neurons?\s*[）)]/gi, '').replace(/\s*neurons?/gi, '');
      }
    }
  }
  // Turning the phone brings the question beside its text: a changed style lets the help button look again.
  addEventListener('resize', () => setTimeout(() => one('.player')?.style.setProperty('--oh-turned', innerWidth), 60));
  /** How many will get it stands with the classes; the note only tells how to send it to one group. */
  function brief() {
    const note = document.getElementById('groupNote');
    if (note && !note.hidden) text(note, note.textContent.replace(/：現時未選組別，.*$/s, '。只派其中一組，請按下面「只給某些組別」。').replace(/ No group is selected yet.*$/s, ' To send it to one group, press “Only some groups” below.'));
  }
  /** The list should not open the calendar by itself. */
  function calm() { const due = document.getElementById('due'); if (!due || due.dataset.ohCalm) return; due.dataset.ohCalm = '1'; due.blur(); setTimeout(() => { if (document.activeElement === due) due.blur(); }, 60); }

  // Another question begins at its top.
  document.addEventListener('click', event => { if (ui.isPhone() && event.target.closest?.('[data-go], [data-forward]')) { mine.side = 'ask'; setTimeout(() => { scrollTo(0, 0); document.querySelector('dialog.sheet.full')?.scrollTo(0, 0); }, 0); } });

  ui.each(() => {
    if (!ui.isPhone()) return;
    const screen = one('.editor') ? 'edit' : one('.marking') ? 'mark' : one('.qstats') ? 'results' : one('#app > .player') ? 'play' : one('.desk, .sheetset') ? 'print' : 'list';
    attr(root, 'data-oh', screen);
    if (screen === 'play' && ui.isPad()) attr(root, 'data-app-play', 'any');
    else root.removeAttribute('data-app-play');
    if (screen === 'print') root.style.setProperty('--oh-paper', String(Math.min(1, (document.body.clientWidth - 28) / 794)));
    list();
    if (screen === 'edit') editor(one('.editor'));
    if (screen === 'mark') marking(one('.marking'));
    if (screen === 'results') results(one('.wrap'));
    all('.player').forEach(player);
    all('[data-forward]').forEach(node => { if (!node.dataset.ohSince) node.dataset.ohSince = performance.now(); });
    fresh(); rescue(); result(); plain(); calm(); brief();
  });

  // ---------------------------------------------------------------- leaving with something unfinished
  // The editor's own arrow saves first, and asks by itself if that fails: the guard keeps out of its way.
  let ownWay = 0;
  addEventListener('pointerdown', event => { if (!event.target.closest?.('[data-do="leave"]')) return; ownWay = Date.now() + 1500; ui.guard?.('oh-editor', ''); setTimeout(ui.refresh, 1550); }, true);
  ui.each(() => {
    const speaking = Boolean(one('.recbtn.on, dialog[open] #rec[data-icon="stop"]')) || Boolean(one('dialog[open] #keep:not([hidden])')), state = clean(one('.saved')?.textContent);
    ui.guard?.('oh-recording', speaking ? say('錄音還沒有儲存。離開的話，這段錄音會消失。', 'The recording is not saved yet. It will be lost if you leave.') : '');
    // 儲存並離開 keeps the answers, but not a recording that is still running. (The editor's own arrow saves first and asks by itself.)
    const exit = one('.playbar [data-exit]');
    if (exit) flag(exit, 'data-app-leave', Boolean(one('.recbtn.on')));
    ui.guard?.('oh-editor', state && Date.now() > ownWay && !/^(?:已儲存|Saved)$/.test(state) ? say('功課的改動還沒有儲存。', 'Your changes to this homework are not saved yet.') : '');
  });
  // Out after the question with work that could not be saved: the page would put the editor back.
  addEventListener('hashchange', event => {
    if (!one('header.top .saved.bad') || document.documentElement.hasAttribute('data-app-stay')) return;
    event.stopImmediatePropagation();
    location.reload();
  }, true);
})();
