/* global BuiI18n */
'use strict';
// 「告訴老師」: a pupil reports a video or a reply; a teacher sees what was said and keeps or hides that video or that reply.
// Works on the page that app.js draws, on the website and in the App alike.
(() => {
  const $ = (selector, from = document) => from.querySelector(selector);
  const tr = (zh, en) => BuiI18n.pick(zh, en);
  const make = (tag, name, words) => { const node = document.createElement(tag); if (name) node.className = name; if (words) node.textContent = words; if (tag === 'button') node.type = 'button'; return node; };
  const symbol = (name, path) => { const box = make('span', name); box.setAttribute('aria-hidden', 'true'); box.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`; return box; };
  const reasons = () => [
    ['person', tr('拍到別人的樣貌或個人資料', 'It shows someone’s face or personal details')],
    ['unkind', tr('不友善，令人不舒服', 'It is unkind or upsetting')],
    ['unsafe', tr('做的事情很危險', 'It shows something dangerous')],
    ['other', tr('其他問題', 'Something else')],
  ];
  let account = '', told = [], ready = false, failed = false;

  async function api(path, body) {
    let response;
    try {
      response = await fetch('/api/science-inquiry' + path, { credentials: 'same-origin', method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', 'X-BuiO-Account': account }, body: body && JSON.stringify(body) });
    } catch { throw Error(tr('未能連線，請檢查網絡後再試。', 'No connection. Check the network and try again.')); }
    const result = await response.json().catch(() => ({}));
    if (response.status === 503) throw Error(tr('「告訴老師」暫時未能使用，請直接告訴老師。', 'This is not ready yet. Please tell your teacher in person.'));
    if (response.status === 409) throw Object.assign(Error(tr('另一位老師已經處理了，畫面已更新。', 'Another teacher has already dealt with this. The page is now up to date.')), { settled: true });
    if (!response.ok || !result.success) throw Error(result.message || tr('暫時未能完成，請稍後再試。', 'Please try again later.'));
    return result;
  }

  /** One window for asking and for thanking. act() may fail: its words are shown above the button. */
  function ask({ title, note, options, yes, danger, act, thanks }) {
    const box = make('dialog', 'tell-dialog'), head = make('h2', '', title), text = make('p', 'tell-note', note), list = make('div', 'tell-options'), error = make('p', 'tell-error');
    const buttons = make('div', 'tell-buttons'), cancel = make('button', 'secondary', tr('取消', 'Cancel')), send = make('button', danger ? 'primary tell-danger' : 'primary', yes);
    let chosen = '';
    head.id = 'tellTitle';
    box.setAttribute('aria-labelledby', head.id);
    error.setAttribute('role', 'alert');
    error.hidden = true;
    list.setAttribute('role', 'radiogroup');
    list.setAttribute('aria-labelledby', head.id);
    for (const [value, words] of options || []) {
      const label = make('label'), input = make('input');
      input.type = 'radio';
      input.name = 'tell-reason';
      input.addEventListener('change', () => { chosen = value; send.disabled = false; });
      label.append(input, make('span', '', words));
      list.append(label);
    }
    send.disabled = Boolean(options);
    cancel.addEventListener('click', () => box.close());
    send.addEventListener('click', async () => {
      for (const control of box.querySelectorAll('button, input')) control.disabled = true;
      error.hidden = true;
      try {
        await act(chosen);
        if (!thanks || !box.open) return box.close();
        const done = make('button', 'primary', tr('好的', 'OK'));
        done.addEventListener('click', () => box.close());
        head.textContent = thanks[0];
        text.textContent = thanks[1];
        box.classList.add('is-thanks');
        box.replaceChildren(symbol('tell-tick', '<path d="m5 12.5 4.5 4.5L19 7.5"/>'), head, text, done);
        done.focus();
      } catch (problem) {
        error.textContent = problem.message;
        error.hidden = false;
        if (problem.settled) { text.remove(); cancel.disabled = false; cancel.textContent = tr('關閉', 'Close'); send.remove(); return; }
        for (const control of box.querySelectorAll('button, input')) control.disabled = false;
        error.scrollIntoView({ block: 'nearest' });
      }
    });
    box.addEventListener('close', () => box.remove());
    buttons.append(cancel, send);
    box.append(head, text, list, error, buttons);
    if (!options) list.remove();
    document.body.append(box);
    box.showModal();
  }

  function tell(id, commentId) {
    ask({
      title: tr('告訴老師', 'Tell a teacher'),
      note: commentId ? tr('這則回應有甚麼問題？', 'What is wrong with this reply?') : tr('這段影片有甚麼問題？', 'What is wrong with this video?'),
      options: reasons(), yes: tr('告訴老師', 'Tell a teacher'),
      act: reason => api(`/videos/${id}/reports`, { reason, commentId }),
      thanks: [tr('謝謝你告訴老師', 'Thank you for telling us'), tr('老師會看一看。其他同學不會知道是你說的。', 'A teacher will look at it. Other pupils will not know it was you.')],
    });
  }
  const more = (words, act) => {
    const button = make('button', 'tell-more');
    button.append(symbol('', '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.4"/>'));
    button.setAttribute('aria-label', words);
    button.addEventListener('click', act);
    return button;
  };

  function pupil() {
    if (!$('#tab-published[aria-selected="true"]')) return;
    for (const card of document.querySelectorAll('.video-card:not([data-tell])')) {
      card.dataset.tell = '';
      const id = card.dataset.id, own = / · (我|Me)$/.test($('.author', card).firstChild.textContent);
      if (!own) $('.card-bottom', card).append(more(tr('更多：告訴老師', 'More: tell a teacher'), () => tell(id)));
      $('.teacher-comments', card)?.querySelectorAll('.teacher-comment').forEach(reply => {
        if (reply.dataset.reply) $('.comment-author', reply).append(more(tr('更多：告訴老師', 'More: tell a teacher'), () => tell(id, reply.dataset.reply)));
      });
    }
  }

  // ---------------------------------------------------------------- teachers
  let reading = 0;
  async function read() {
    const turn = ++reading;
    try { const answer = await api('/reports'); if (turn !== reading) return; ({ ready, reports: told } = answer); failed = false; } catch { if (turn !== reading) return; failed = true; }
    teacher();
  }
  const videos = () => new Set(told.map(row => row.videoId)).size;
  const day = value => new Date(value).toLocaleDateString(BuiI18n.lang || 'zh-HK', { month: 'short', day: 'numeric' });
  function decide(id, action, commentId) {
    const hide = action === 'hide', act = async () => { try { await api(`/videos/${id}/reports/resolve`, { action, commentId }); } catch (problem) { if (problem.settled) $('#refresh').click(); throw problem; } told = told.filter(row => row.videoId !== id || (row.commentId || '') !== (commentId || '')); $('#refresh').click(); };
    if (commentId) return ask({
      title: hide ? tr('隱藏這則回應？', 'Hide this reply?') : tr('保留這則回應？', 'Keep this reply?'),
      note: hide ? tr('只會隱藏這則老師回應，影片繼續公開。隱藏後不能再顯示，但可以再寫一則回應。', 'Only this teacher’s reply is hidden; the video stays public. It cannot be shown again, but you can write a new reply.') : tr('回應繼續顯示，這些反映會標為已處理。', 'The reply stays, and these reports are marked as dealt with.'),
      yes: hide ? tr('隱藏回應', 'Hide reply') : tr('保留回應', 'Keep reply'), danger: hide, act,
    });
    ask({
      title: hide ? tr('隱藏這段影片？', 'Hide this video?') : tr('保留這段影片？', 'Keep this video?'),
      note: hide ? tr('同學不會再看到它，會放到「已退回」。你之後可以再發佈。', 'Pupils can no longer see it. It moves to “Returned”, and you can publish it again.') : tr('影片繼續公開，這些反映會標為已處理。', 'It stays public, and these reports are marked as dealt with.'),
      yes: hide ? tr('隱藏影片', 'Hide video') : tr('保留影片', 'Keep video'), danger: hide,
      act,
    });
  }
  function teacher() {
    const filters = $('#reviewFilters'), gallery = $('#videos');
    let row = $('.tell-waiting');
    if (!row) {
      row = make('button', 'tell-waiting');
      row.hidden = true;
      row.addEventListener('click', () => { if (failed) return read(); $('#tab-review').click(); teacher(); $('#reviewFilters [data-status="reported"]').click(); });
      gallery.before(row);
    }
    row.classList.toggle('is-failed', failed);
    if (failed) { row.textContent = tr('未能讀取同學的反映，按這裏再試', 'Could not read what pupils reported. Tap to try again'); row.hidden = false; return; }
    if (!ready) { row.hidden = true; return; }
    let filter = $('[data-status="reported"]', filters);
    if (filters.children.length && !filter) {
      filter = make('button', 'filter');
      filter.dataset.status = 'reported';
      filters.append(filter);
    }
    if (!filter) return;
    const words = tr('同學反映', 'Reported');
    if (filter.textContent !== words) filter.textContent = words;
    const here = !filters.hidden && ![...filters.children].some(button => button !== filter && button.getAttribute('aria-pressed') === 'true');
    if (filter.getAttribute('aria-pressed') !== String(here)) filter.setAttribute('aria-pressed', String(here));
    gallery.classList.toggle('is-reported', here);

    row.hidden = here || !told.length;
    const waiting = tr(`有 ${videos()} 段影片有同學反映，請看一看`, `${videos()} reported ${videos() === 1 ? 'video needs' : 'videos need'} a look`);
    if (row.textContent !== waiting) row.textContent = waiting;
    if (!here) return;

    const empty = $('.empty', gallery);
    if (empty && $('.empty-symbol', empty) && !empty.dataset.tell) {
      empty.dataset.tell = '';
      empty.replaceChildren($('.empty-symbol', empty), make('strong', '', tr('沒有要處理的反映', 'Nothing to deal with')), tr('同學按「告訴老師」後，影片會在這裏出現。', 'A video appears here after a pupil taps “Tell a teacher”.'));
    }
    for (const card of gallery.querySelectorAll('.video-card:not([data-tell])')) {
      const id = card.dataset.id, mine = told.filter(item => item.videoId === id);
      if (!mine.length) continue;
      card.dataset.tell = '';
      // One box for the video and one for each reply: what is decided is that thing only.
      for (const about of new Set(mine.map(item => item.commentId || ''))) {
      const box = make('div', 'tell-box'), list = make('ul'), buttons = make('div', 'tell-buttons');
      for (const item of mine.filter(row => (row.commentId || '') === about)) {
        const line = make('li'), reply = item.commentId && $(`[data-reply="${CSS.escape(item.commentId)}"] p`, card)?.textContent;
        line.append(make('strong', '', Object.fromEntries(reasons())[item.reason]), make('small', '', `${item.reporterName} · ${day(item.createdAt)}${item.commentId ? ` · ${tr('關於老師回應', 'about a reply')}${reply ? `：${reply.slice(0, 40)}` : ''}` : ''}`));
        list.append(line);
      }
      const keep = make('button', 'secondary', about ? tr('保留回應', 'Keep reply') : tr('保留影片', 'Keep video')), hide = make('button', 'danger', about ? tr('隱藏回應', 'Hide reply') : tr('隱藏影片', 'Hide video'));
      keep.addEventListener('click', () => decide(id, 'keep', about));
      hide.addEventListener('click', () => decide(id, 'hide', about));
      buttons.append(keep, hide);
      box.append(list, buttons);
      $('.card-content', card).append(box);
      }
    }
  }

  let role = '';
  function start() {
    const now = $('#tab-review') ? 'teacher' : $('#tab-mine') ? 'pupil' : '';
    if (now && !role) {
      role = now;
      api('/meta').then(result => { account = result.studentId; }).catch(() => {}).then(() => { if (role === 'teacher') { $('#refresh').addEventListener('click', read); read(); } });
    }
    if (role === 'pupil') pupil(); else if (role) teacher();
  }
  for (const node of [$('#tabs'), $('#reviewFilters'), $('#videos')]) new MutationObserver(start).observe(node, { childList: true });
  start();
})();
