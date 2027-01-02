// AI 聊天助手 in the app: a chat with one bar, a page of past conversations, and sheets for the rest.
// The page's own buttons still do the work; what is added here only presses them.
(() => {
  const ui = window.BuiOAppUI;
  if (!ui) return;
  const { say, make, clean } = ui, root = document.documentElement, $ = id => document.getElementById(id);
  const attr = (node, name, value) => { if (!node) return; if (value === null) { if (node.hasAttribute(name)) node.removeAttribute(name); } else if (node.getAttribute(name) !== value) node.setAttribute(name, value); };
  const text = (node, value) => { if (node && node.textContent !== value) node.textContent = value; };
  const button = (cls, name, icon, act) => {
    const node = make('button', cls, icon ? '' : name);
    node.type = 'button';
    if (icon) { node.append(ui.icon(icon)); node.setAttribute('aria-label', name); }
    node.addEventListener('click', act);
    return node;
  };
  const escape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  const kind = () => (document.body.classList.contains('reader') ? 'reader' : document.body.classList.contains('rules') ? 'rules' : document.body.classList.contains('pupil') ? 'pupil' : 'teacher');
  let group = 0, part = 'rules', named = '', touched = false, shut = null;

  /** What the AI costs is counted in units nobody knows: ten thousand of them are the day's share. */
  const share = n => Math.max(1, Math.round(String(n).replace(/,/g, '') / 100));
  function plain() {
    for (const box of document.querySelectorAll('dialog[open], .usage-panel:not([hidden]), .models:not([hidden]), .messages')) {
      const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const node = walk.currentNode;
        if (!/neurons?/i.test(node.data) || node.parentElement.closest('.words, .question')) continue;
        node.data = node.data.replace(/([\d,]+)\s*neurons?/gi, (_, n) => say(`今日額度的 ${share(n)}%`, `${share(n)}% of today’s share`)).replace(/\s*[（(]\s*neurons?\s*[）)]/gi, '').replace(/ ?neurons?/gi, say('用量', 'of the allowance'));
      }
    }
  }

  // ---------------------------------------------------------------- the bar
  function more(event) {
    event.stopPropagation();
    const list = [{ text: say('新對話', 'New chat'), icon: 'plus', act: () => $('newChat').click() }], pupils = $('pupilsLink'), notes = $('notes');
    if (pupils) list.push({ text: say('學生對話', 'Pupils’ chats'), note: pupils.hasAttribute('data-waiting') ? say('有學生需要留意', 'A pupil may need help') : '', icon: 'people', act: () => { location.href = pupils.href; } });
    if (notes && !notes.hidden) list.push({ text: clean(notes.textContent), icon: 'pencil', act: () => notes.click() });
    for (const id of ['usage', 'freeUsage', 'googleUsage']) {
      const node = $(id);
      // Only services the school has set up and switched on.
      const off = id === 'googleUsage' && node?.disabled || id === 'freeUsage' && /^(?:未設定|Key not set)/.test(clean(node?.querySelector('b')?.textContent));
      if (node && !node.hidden && !off) list.push({ text: say(['今日 AI 用量', 'OpenRouter 用量', 'Google AI 用量'][['usage', 'freeUsage', 'googleUsage'].indexOf(id)], ['AI used today', 'OpenRouter use', 'Google AI use'][['usage', 'freeUsage', 'googleUsage'].indexOf(id)]), note: [...node.querySelectorAll('b, small')].map(item => clean(item.textContent)).filter(Boolean).slice(-1)[0]?.replace(id === 'usage' ? /[\d,]{3,}/ : /$^/, n => share(n) + '%') || clean(node.textContent), icon: 'chart', disabled: node.disabled, act: () => node.click() });
    }
    list.push({ text: say('使用須知', 'Good to know'), icon: 'info', act: () => { const { body } = ui.openSheet(say('使用須知', 'Good to know')); body.append(make('p', 'ac-know', clean($('chatNote').textContent)), make('p', 'ac-know', clean($('keep')?.textContent || ''))); } });
    ui.menu(say('更多', 'More'), list);
  }
  function bar(page) {
    const head = document.querySelector('.bui-bar'), title = head?.querySelector('.bui-title');
    if (!head || !title) return;
    if (!named) named = clean(title.textContent);
    if (page === 'rules') return;
    const now = page === 'reader' ? $('about')?.hidden === false && $('about').querySelector('h2') : $('list')?.querySelector('li.now a');
    text(title, (location.hash.length > 1 && !$('chats').classList.contains('open') || page === 'pupil' || page === 'teacher') && now ? clean(now.textContent) : named);
    if (page === 'reader') return;
    if (!head.querySelector('.ac-list')) {
      const open = button('ac-list ac-round', say('對話紀錄', 'Past chats'), 'chat', () => $('openChats').click());
      head.append(open);
      if (page === 'teacher') head.append(button('ac-more ac-round', say('更多', 'More'), 'more', more));
      else open.after(button('ac-more ac-round', say('新對話', 'New chat'), 'plus', () => $('newChat').click()));
    }
    // How many questions are left, in a word: the bar has no room for a sentence.
    const left = $('left'), n = left && /\d+/.exec(left.textContent);
    if (left) attr(left, 'data-n', n ? say(`剩 ${n[0]} 次`, `${n[0]} left`) : null);
    attr(head.querySelector('.ac-more'), 'data-dot', $('pupilsLink')?.hasAttribute('data-waiting') ? '' : null);
  }

  // ---------------------------------------------------------------- the list of conversations
  function past(page) {
    const side = $('chats');
    if (!side || page === 'reader') return;
    if (!side.querySelector('.ac-head')) {
      const head = make('div', 'ac-head');
      head.append(button('ac-close ac-round', say('關閉', 'Close'), 'cross', () => $('veil').click()), make('strong', '', say('對話紀錄', 'Past chats')), button('ac-fresh', say('＋ 新對話', '+ New chat'), '', () => $('newChat').click()));
      side.prepend(head);
    }
    const open = side.classList.contains('open');
    // The phone's own way back closes the list first.
    if (open && !shut) shut = ui.back(() => { shut = null; $('veil').click(); });
    else if (!open && shut) { const done = shut; shut = null; done(); }
    if (root.hasAttribute('data-ac-side') !== open) root.toggleAttribute('data-ac-side', open);
  }

  // ---------------------------------------------------------------- windows that rise from below
  function panels() {
    root.toggleAttribute('data-ac-sheet', Boolean(document.querySelector('.usage-panel:not([hidden]), .models:not([hidden])')));
    for (const node of document.querySelectorAll('.usage-panel:not([hidden]), .models:not([hidden])')) {
      if (node.querySelector(':scope > .ac-done')) continue;
      const head = make('div', 'ac-done');
      head.append(make('strong', '', node.matches('.models') ? say('回答方式', 'How it answers') : say('AI 用量', 'AI use')), button('', say('完成', 'Done'), '', event => { event.stopPropagation(); escape(); }));
      node.prepend(head);
    }
    const panel = $('modelPanel'), think = $('thinking');
    if (panel && !panel.hidden && think && !think.hidden) {
      let row = panel.querySelector('.ac-think');
      if (!row) {
        row = button('ac-think', '', '', event => { event.stopPropagation(); think.click(); ui.refresh(); });
        row.setAttribute('role', 'switch');
        const words = make('span');
        words.append(make('b', '', say('先想清楚才回答', 'Think before answering')), make('small', '', say('較準確，但需時較長', 'More careful, but slower')));
        row.append(words, make('i'));
        panel.querySelector('.ac-done').after(row);
      }
      attr(row, 'aria-checked', think.getAttribute('aria-pressed') === 'true' ? 'true' : 'false');
    }
  }

  // ---------------------------------------------------------------- the conversation
  function talk(page) {
    const start = document.querySelector('.start'), heads = start ? [...start.querySelectorAll('h3')] : [];
    if (page === 'teacher' && heads.length > 1) {
      const short = heads.length === 3 ? [say('查資料', 'Look up'), say('製作', 'Make'), say('寫作備課', 'Write')] : [say('查資料', 'Look up'), say('寫作備課', 'Write')];
      let row = start.querySelector('.ac-groups');
      if (!row) {
        row = make('div', 'app-segments ac-groups');
        row.setAttribute('role', 'radiogroup');
        row.append(...short.map((name, i) => { const node = button('app-segment', name, '', () => { group = i; ui.refresh(); }); node.setAttribute('role', 'radio'); return node; }));
        heads[0].before(row);
      }
      if (group >= heads.length) group = 0;
      heads.forEach((head, i) => attr(head.nextElementSibling, 'data-ac-off', i === group ? null : ''));
      [...row.children].forEach((node, i) => attr(node, 'aria-checked', String(i === group)));
    }
    for (const node of document.querySelectorAll('.tools .quiet:not([aria-label])')) node.setAttribute('aria-label', clean(node.textContent));
    const given = document.querySelector('.stage .given');
    if (given && /用方向鍵或|the arrow keys or /.test(given.textContent)) given.textContent = given.textContent.replace(/用方向鍵或|the arrow keys or /, '');
    if ($('text')) root.toggleAttribute('data-ac-talk', Boolean(document.querySelector('.messages')));
  }

  /** A game has gone to a class: say so where it cannot be missed. */
  function given() {
    const note = document.querySelector('.stage .given:not([hidden])'), words = note && clean(note.querySelector('span')?.textContent);
    if (!words || note.dataset.acTold === words) return;
    note.dataset.acTold = words;
    const { body, close, dialog } = ui.openSheet(say('已給學生', 'Given to pupils')), picture = make('span', 'ac-tick'), to = note.querySelector('a');
    dialog.classList.add('is-ask');
    picture.append(ui.icon('check'));
    const link = make('a', 'app-button is-plain', clean(to?.textContent));
    link.href = to?.href || '/class-games';
    body.append(picture, make('p', 'ac-lead ac-centre', words), button('app-button', say('完成', 'Done'), '', () => close()), link);
  }
  /** A tablet held upright: the title, the past chats and one button for the rest. */
  function tablet(page) {
    const head = document.querySelector('.bui-bar'), pupils = $('pupilsLink');
    if (page !== 'teacher' || !head) return;
    if (!head.querySelector('.ac-more')) head.append(button('ac-more ac-round', say('更多', 'More'), 'more', more));
    attr(pupils, 'data-ac-words', pupils?.hasAttribute('data-waiting') ? say('學生需要留意', 'A pupil may need help') : null);
  }

  // ---------------------------------------------------------------- a pupil tells the teachers about an answer
  const sent = new Map();   // "conversation:answer" -> the reason given
  function report(chat, answer) {
    const { body, close, dialog } = ui.openSheet(say('回報這個回答', 'Report this answer'), { done: say('取消', 'Cancel') });
    const lead = make('p', 'ac-lead', say('這個回答有甚麼問題？老師會看到。', 'What is wrong with this answer? Teachers will see it.')), list = make('div', 'app-options'), bad = make('p', 'ac-bad');
    bad.setAttribute('role', 'alert');
    for (const [reason, name, mark] of [['wrong', say('答案錯誤', 'The answer is wrong'), 'cross'], ['upset', say('令我不舒服', 'It makes me uncomfortable'), 'warning'], ['other', say('其他', 'Something else'), 'chat']]) {
      const row = button('app-option', '', '', async () => {
        const rows = [...list.children];
        rows.forEach(node => { node.disabled = true; });
        text(bad, '');
        try {
          const reply = await fetch(`/api/ai-chat/${encodeURIComponent(chat)}/report`, { method: 'POST', credentials: 'include', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answer, reason }) });
          const data = await reply.json().catch(() => ({}));
          if (!reply.ok || !data.success) throw Object.assign(new Error('refused'), { code: data.code });
        } catch (error) {
          rows.forEach(node => { node.disabled = false; });
          text(bad, error.code === 'WORKING' ? say('AI 仍在回答，請等它答完再回報。', 'The AI is still answering. Report it when it has finished.') : say('未能送出。請稍後再試，或直接告訴老師。', 'It was not sent. Please try again later, or tell your teacher.'));
          return;
        }
        sent.set(`${chat}:${answer}`, reason);
        ui.refresh();
        if (!dialog.isConnected) return;
        text(dialog.querySelector('h2'), say('多謝你告訴我們', 'Thank you'));
        dialog.classList.add('is-ask');
        body.replaceChildren(make('p', 'ac-lead', reason === 'upset' ? say('老師會看到這個回答。如果你現在不開心或害怕，請告訴老師或你信任的大人。', 'Teachers will see this answer. If you are sad or afraid now, please tell a teacher or a grown-up you trust.') : say('老師會看到這個回答，並會跟進。', 'Teachers will see this answer and look into it.')), button('app-button is-main', say('好', 'OK'), '', close));
      });
      row.append(ui.icon(mark), make('span', 'app-option-text', name));
      list.append(row);
    }
    body.append(lead, list, bad);
  }
  function answers() {
    [...document.querySelectorAll('#talk .messages > .answer:not(.live)')].forEach((node, i) => {
      if (node.querySelector(':scope > .ac-about')) return;
      node.append(button('ac-about ac-round', say('更多', 'More'), 'more', () => {
        const chat = location.hash.slice(1), done = sent.has(`${chat}:${i}`);
        ui.menu(say('這個回答', 'This answer'), [{ text: done ? say('已回報', 'Reported') : say('回報', 'Report'), note: done ? say('老師會看到', 'Teachers will see it') : say('答案錯誤或令你不舒服，告訴老師', 'Wrong, or makes you uncomfortable? Tell a teacher'), icon: 'warning', disabled: done, act: () => report(chat, i) }]);
      }));
    });
  }

  // ---------------------------------------------------------------- the rules: written on one page, tried on another
  function rules() {
    const columns = document.querySelector('.columns'), form = $('rules'), state = $('state');
    if (!form || form.hidden) return;
    let row = document.querySelector('.ac-parts');
    if (!row) {
      row = make('div', 'app-segments ac-parts');
      row.setAttribute('role', 'radiogroup');
      for (const [key, name] of [['rules', say('規則', 'Rules')], ['trial', say('試用', 'Try it')]]) { const node = button('app-segment', name, '', () => { part = key; ui.refresh(); }); node.dataset.key = key; node.setAttribute('role', 'radio'); row.append(node); }
      columns.before(row);
      form.prepend(make('p', 'ac-state'));
      form.addEventListener('input', () => { touched = true; ui.refresh(); });
      const dock = make('div', 'ac-save');
      dock.setAttribute('data-app-dock', '');
      dock.append(button('app-button', clean($('save').textContent), '', () => $('save').click()));
      columns.after(dock);
    }
    [...row.children].forEach(node => attr(node, 'aria-checked', String(node.dataset.key === part)));
    attr(columns, 'data-ac-part', part);
    // Suggested words nobody has touched are not "changes"; the note above them already says what they are.
    text(form.querySelector('.ac-state'), !touched && !$('presetNote').hidden ? '' : clean(state.textContent));
    const save = document.querySelector('.ac-save button');
    if (save.disabled !== $('save').disabled) save.disabled = $('save').disabled;
  }

  document.addEventListener('click', event => {
    if (!ui.isPhone() || kind() !== 'reader' || !event.target.closest?.('.bui-back') || $('chats').classList.contains('open')) return;
    event.preventDefault(); event.stopPropagation();
    $('openChats').click();
  }, true);
  addEventListener('hashchange', () => { if (ui.isPhone() && kind() === 'reader' && location.hash.length < 2) setTimeout(() => { if (!$('chats').classList.contains('open')) $('openChats').click(); }, 0); });

  ui.segments('.reader #classes', { chips: true });

  // The page asks with the browser's own box; here the same words come in a sheet, and a yes presses the button again.
  let pressed = null, agreed = false;
  const boxed = window.confirm.bind(window);
  document.addEventListener('click', event => { if (!agreed) pressed = event.target.closest?.('button, a') || null; }, true);
  window.confirm = words => {
    if (agreed || !ui.isPhone() || !pressed) return agreed || boxed(words);
    const node = pressed, gone = /刪除|移除|失去|delete|remove|not saved/i.test(words), last = /刪除|移除|delete|remove/i.test(words);
    ui.ask({ title: last ? say('確定刪除？', 'Delete this?') : gone ? say('離開而不儲存？', 'Leave without saving?') : say('確定繼續？', 'Go on?'), text: words, yes: last ? say('刪除', 'Delete') : gone ? say('離開', 'Leave') : say('繼續', 'Go on'), danger: gone }).then(yes => {
      if (!yes) return;
      agreed = true;
      try { node.click(); } finally { agreed = false; }
    });
    return false;
  };

  ui.each(() => {
    const page = kind();
    if (ui.isPad() && document.body.classList.contains('staged')) attr(root, 'data-app-play', 'any');
    else root.removeAttribute('data-app-play');
    // On a tablet too: whoever reads an answer can report it.
    if (page === 'pupil') answers();
    if (!ui.isPhone()) return tablet(page);
    attr(root, 'data-ac', page);
    given(); plain();
    // The whole word does not fit beside Chat and Work.
    const how = $('model')?.querySelector('b');
    if (how && clean(how.textContent) === 'Automatic') how.textContent = 'Auto';
    bar(page);
    past(page);
    panels();
    if (page === 'rules') rules(); else talk(page);
  });

  // ---------------------------------------------------------------- leaving with something unsent
  let typed = false, edited = false;
  addEventListener('input', event => { if (event.target.id === 'text') { typed = true; ui.refresh(); } if (event.target.closest?.('#rules')) { edited = true; ui.refresh(); } }, true);
  addEventListener('click', event => { if (event.target.closest?.('#preset')) edited = true; }, true);
  ui.each(() => {
    const box = $('text'), tray = $('tray');
    // A suggested question nobody has touched is one press away again.
    if (box && !box.value.trim()) typed = false;
    ui.guard?.('ac-question', box && typed || tray && !tray.hidden ? say('你的問題還沒有送出。離開的話，寫好的內容會消失。', 'Your question has not been sent. What you wrote will be lost if you leave.') : '');
    ui.guard?.('ac-rules', edited && /未儲存|Unsaved/i.test($('state')?.textContent || '') ? say('規則的改動還沒有儲存。', 'Your changes to the rules are not saved yet.') : '');
  });
})();
