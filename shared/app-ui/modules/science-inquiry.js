// 科學探究閣: the feed, a pupil's own videos, sending one in, and the teacher's review.
(function () {
  'use strict';
  const { each, make, say, icon, isPhone, tabs, toast, openSheet } = BuiOAppUI;
  const $ = (selector, from = document) => from.querySelector(selector);
  const text = (node, value) => { if (node && node.textContent !== value) node.textContent = value; };
  const put = (node, name, value) => { if (node && node.getAttribute(name) !== value) node.setAttribute(name, value); };

  tabs({ from: '#tabs', items: 'button', icons: ['play', 'check'], short: ['發現', '審核'], shortEn: ['Discover', 'Review'] });
  let pupil = false;

  /** The words for a pupil's video are asked for when they are needed, not under every video. */
  function words({ title, note, hint, yes, needed, danger, start = '', done }) {
    const { body, close } = openSheet(title, { done: say('取消', 'Cancel'), guard: 'science-inquiry' });
    const box = make('div', 'sq-ask'), field = make('textarea'), send = make('button', 'app-button' + (danger ? ' is-danger' : ''), yes);
    field.rows = 4;
    field.maxLength = needed === 'reply' ? 2000 : 500;
    field.placeholder = hint;
    field.setAttribute('aria-label', title);
    send.type = 'button';
    const check = () => { send.disabled = Boolean(needed) && !field.value.trim(); work(); };
    field.value = start;
    field.addEventListener('input', check);
    send.addEventListener('click', () => { close(); done(field.value.trim()); });
    check();
    if (note) box.append(make('p', '', note));
    box.append(field, send);
    body.append(box);
  }
  /** What was typed and could not be sent comes back. */
  const unsent = (field, kind = '') => field?.dataset.kind === kind ? field.value : '';
  let passing = false;
  const press = (button, field, value, kind = '') => { if (field) { field.value = value; field.dataset.kind = kind; } passing = true; button.click(); passing = false; };
  document.addEventListener('click', event => {
    if (!isPhone() || passing || !(event.target instanceof Element)) return;
    const button = event.target.closest('[data-review], [data-add-comment]'), card = button?.closest('[data-id]');
    if (!card) return;
    event.preventDefault();
    event.stopPropagation();
    const kind = button.dataset.review;
    if (!kind) return words({ title: say('公開回應', 'Public reply'), note: say('全校同學都會在發現廣場看到。', 'Everyone sees it in Discover.'), hint: say('回答疑問，或給一點探究建議…', 'Answer the question, or suggest something to try…'), yes: say('發佈回應', 'Post reply'), needed: 'reply', start: unsent($('[data-comment]', card)), done: value => press(button, $('[data-comment]', card), value) });
    if (kind === 'pending') return press(button);
    const back = kind === 'rejected';
    words({
      title: back ? button.textContent.trim() : say('通過並發佈', 'Approve and publish'),
      note: back ? say('只有上傳的學生看到。請寫出要改甚麼。', 'Only this pupil sees it. Say what to change.') : say('發佈後全校同學都能觀看。請確定影片沒有拍到他人的樣貌或個人資料。', 'The whole school can watch it. Check that no other people or personal details can be seen.'),
      hint: back ? say('例如：請重拍，避開同學的樣貌', 'e.g. Please film again without showing classmates') : say('給學生的話（選填，只有他看到）', 'A word to the pupil (optional, private)'),
      yes: back ? say('退回', 'Return') : say('發佈', 'Publish'), needed: back ? 'note' : '', danger: back,
      start: unsent($('[data-note]', card), kind), done: value => press(button, $('[data-note]', card), value, kind),
    });
  }, true);

  function page() {
    const scope = $('#tabs [aria-selected="true"]')?.dataset.scope;
    if (!scope) return;
    put(document.body, 'data-scope', scope);
    pupil = Boolean($('#tab-mine'));
    put(document.body, 'data-role', pupil ? 'pupil' : 'teacher');
    if (pupil && !page.named) { page.named = true; tabs({ from: '#tabs', items: 'button', icons: ['play', 'person'], short: ['發現', '我的'], shortEn: ['Discover', 'Mine'] }); }
    text($('#pageTitle'), pupil ? say('今天有甚麼新發現？', 'What did you notice today?') : say('看看同學的發現', 'See what pupils found'));

    text($('.bui-bar .bui-title'), say('科學探究閣', 'Science Inquiry'));

    text($('[data-status="pending"]'), say('審核中', 'New'));

    // The bar: read again, as an icon.
    const again = $('#refresh'), bar = $('.bui-bar');
    if (again.parentElement !== bar) {
      again.classList.add('app-more', 'sq-again');
      again.setAttribute('aria-label', say('重新整理', 'Refresh'));
      again.replaceChildren(icon('redo'));
      bar.append(again);
    }
    // The main thing a pupil does here stays under the thumb.
    const share = $('#openUpload');
    if (pupil && !$('.sq-dock')) {
      const dock = make('div', 'sq-dock');
      dock.setAttribute('data-app-dock', '');
      share.replaceChildren(icon('camera'), make('span', '', say('分享我的發現', 'Share a discovery')));
      dock.append(share);
      $('main').append(dock);
    }
    const reward = $('#rewardInfo');
    if (!$('.app-icon', reward)) { const said = reward.textContent; reward.replaceChildren(icon('coin'), make('span', '', said)); }
  }

  function cards() {
    for (const small of document.querySelectorAll('.author small')) if (pupil && small.textContent.includes(' · ')) small.textContent = small.textContent.split(' · ')[0];
    for (const actions of document.querySelectorAll('.review-actions')) {
      if (actions.dataset.app) continue;
      actions.dataset.app = '1';
      const reply = $('[data-add-comment]', actions.parentElement);
      text(reply, say('公開回應', 'Public reply'));
      text($('[data-review="published"]', actions), say('通過並發佈', 'Approve'));
      const back = $('[data-review="rejected"]', actions);
      if (back && $('[data-review="published"]', actions)) text(back, say('退回', 'Return'));
    }
    const empty = $('#videos > .empty');
    if (empty) {
      const symbol = $('.empty-symbol', empty), name = document.body.dataset.scope === 'review' ? 'check' : 'camera';
      if (symbol && !$('.app-icon', symbol)) symbol.replaceChildren(icon(name));
      empty.classList.toggle('sq-wait', !symbol);
    }
  }

  // What the page has to say is shown where the eye is; only a list that could not be read keeps its words.
  function news() {
    const note = $('#notice'), said = note.hidden ? '' : note.textContent, failed = note.classList.contains('error') && !$('#videos').children.length;
    note.classList.toggle('sq-failed', Boolean(said) && failed);
    if (said && failed && !$('.app-button', note)) {
      if (/^[\x00-\x7f]+$/.test(said) && /fetch|network|load|json|token/i.test(said)) note.textContent = say('未能連線。請檢查網絡後再試。', 'No connection. Check the network and try again.');
      const retry = make('button', 'app-button', say('再試一次', 'Try again'));
      retry.type = 'button';
      retry.addEventListener('click', () => { if ($('#tabs').children.length) $('#refresh').click(); else location.reload(); });
      note.append(retry);
    }
    if (said && !failed && note.dataset.app !== said) toast(said);
    if ((note.dataset.app || '') !== said) note.dataset.app = said;
  }

  function sending() {
    const form = $('#uploadDialog');
    if (!form.dataset.app) {
      form.dataset.app = '1';
      $('#closeUpload').replaceChildren(icon('cross'));
      text($('#submitUpload'), say('提交老師審核', 'Send to the teacher'));
      text($('#chooseLabel'), say('選擇影片', 'Choose video'));
      text($('#cameraLabel'), say('拍攝影片', 'Film it'));
      $('#chooseLabel').prepend(icon('image'));
      $('#cameraLabel').prepend(icon('camera'));
      text($('#recordVideo'), say('在這裏錄影，夠 1 分鐘自動停止', 'Record here: stops by itself at 1 minute'));
      text($('#fileLimit'), say('最長 1 分鐘', 'Up to 1 minute'));
      text($('#titleLabel'), say('標題（選填）', 'Title (optional)'));
      text($('#kindLegend'), say('這是…', 'This is…'));
      text($('#descriptionLabel'), say('我看到甚麼？我想知道甚麼？（選填）', 'What did I see? What do I wonder? (optional)'));
      $('#videoTitle').placeholder = say('例如：冰水杯外面為甚麼有水珠？', 'e.g. Why is the cold glass wet?');
      $('#privacyHint').prepend(icon('shield'));
      const show = () => { if (form.open && isPhone() && $('#uploadError').textContent) $('#uploadForm').scrollTo({ top: 0, behavior: 'smooth' }); };
      new MutationObserver(show).observe($('#uploadError'), { childList: true });
    }
    const step = !$('#uploadProgress').hidden ? 'sending' : !$('#stopRecording').hidden ? 'recording' : !$('#preview').hidden ? 'chosen' : 'empty';
    put(form, 'data-step', step);
  }

  // ------------------------------------------------------------ nothing is thrown away without asking
  let kept = '';
  const keep = reason => { if (reason !== kept) { kept = reason; BuiOAppUI.guard?.('science-inquiry', reason); } };
  const shown = node => Boolean(node) && !node.hidden;
  const draft = () => $('#uploadDialog')?.open && (shown($('#preview')) || Boolean($('#videoTitle').value.trim() || $('#description').value.trim()));
  function work() {
    const typed = [...document.querySelectorAll('.app-sheet[open]:not(.is-closing) .sq-ask textarea')]
      .concat(...document.querySelectorAll('#videos textarea[data-kind]')).some(field => field.value.trim());
    keep(shown($('#uploadProgress')) ? say('影片正在上傳，離開便要重新上傳。', 'The video is being sent. If you leave, it has to be sent again.')
      : shown($('#stopRecording')) ? say('正在錄影，離開便會失去影片。', 'You are filming. If you leave, the video is lost.')
        : draft() ? say('你的發現還未提交，離開便會失去。', 'Your discovery is not sent yet. If you leave, it is lost.')
          : typed ? say('你寫的字還未送出，離開便會失去。', 'Your words are not sent yet. If you leave, they are lost.') : '');
  }
  document.addEventListener('input', work);
  // The cross of the form throws the film away as well.
  let sure = false;
  const close = event => {
    if (sure || !isPhone() || shown($('#uploadProgress')) || !draft()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    BuiOAppUI.ask({ title: say('放棄這個發現？', 'Discard this discovery?'), text: say('影片和文字都不會保留。', 'The video and the words are not kept.'), yes: say('放棄', 'Discard'), no: say('繼續', 'Keep going'), danger: true })
      .then(yes => { if (yes) { sure = true; $('#closeUpload').click(); sure = false; BuiOAppUI.refresh(); } });
  };
  document.addEventListener('click', event => { if (event.target.closest?.('#closeUpload, #cancelUpload')) close(event); }, true);
  document.addEventListener('cancel', event => { if (event.target.id === 'uploadDialog') close(event); }, true);

  // Refused by the phone itself: the page speaks of permissions, not of where they are.
  // The name in the phone's Settings: the phone's language decides it, not the page's. Android has the Chinese name only.
  const APP = /Android/.test(navigator.userAgent) || /^zh/i.test(navigator.language) ? '杯澳學習平台' : 'BuiO Learning';
  const REFUSED = ['未能開啟鏡頭和咪高峰，請檢查權限，或選擇已拍好的影片。', 'Check camera and microphone permissions, or choose an existing video.'];
  function refused() {
    const box = $('#uploadError');
    if (!box || !REFUSED.includes(box.textContent)) return;
    box.textContent = /Android/.test(navigator.userAgent)
      ? say(`未能使用相機和麥克風。請到手機「設定」→「應用程式」→「${APP}」→「權限」，開啟「相機」和「麥克風」，或選擇已拍好的影片。`, `${APP} cannot use the camera and microphone. Open the phone’s Settings → Apps → ${APP} → Permissions and turn both on, or choose a video you already have.`)
      : say(`未能使用相機和麥克風。請到 ${isPhone() ? 'iPhone' : 'iPad'}「設定」→「${APP}」，開啟「相機」和「麥克風」，或選擇已拍好的影片。`, `${APP} cannot use the camera and microphone. Open ${isPhone() ? 'iPhone' : 'iPad'} Settings → ${APP} and turn both on, or choose a video you already have.`);
  }
  // On an iPad the teacher's review is a list with the chosen video beside it.
  let chosen = '';
  function beside() {
    const box = $('.workspace'), filters = $('#reviewFilters'), more = $('.pagination'), on = BuiOAppUI.isPad() && document.body.dataset.scope === 'review';
    let side = $('.sq-side');
    const cards = [...document.querySelectorAll('#videos > .video-card')];
    if (!on) {
      if (side) { $('.workspace-head').after(filters); $('#videos').after(more); side.remove(); }
      for (const card of cards) card.removeAttribute('data-sq-off');
      BuiOAppUI.split(null);
      return;
    }
    if (!side) { side = make('div', 'sq-side'); box.prepend(side); side.append(filters); }
    const ids = cards.map(card => card.dataset.id), gone = chosen && ids.length && !ids.includes(chosen);
    if (gone || !chosen) chosen = ids[0] || chosen;
    const it = BuiOAppUI.split(box, side, 'review');
    BuiOAppUI.rows(side, cards.map(card => ({ key: card.dataset.id, text: $('h3', card).textContent, note: ($('.author', card).firstChild?.textContent || '') + ' · ' + ($('.author small', card)?.textContent.split(' · ')[0] || ''), act: () => { if (chosen !== card.dataset.id) $('#videos > .video-card:not([data-sq-off]) video')?.pause(); chosen = card.dataset.id; BuiOAppUI.refresh(); it.open(); } })), chosen);
    if (more.parentElement !== side || more.nextSibling) side.append(more);
    if (gone) it.close(); // dealt with: back to the list where only that is seen
    for (const card of cards) if (card.hasAttribute('data-sq-off') !== (card.dataset.id !== chosen)) card.toggleAttribute('data-sq-off');
  }

  each(refused);
  // The player without the browser's own menu: a pupil's video is not for keeping.
  each(() => { for (const clip of document.querySelectorAll('video[controls]')) if (!clip.hasAttribute('controlslist')) { clip.setAttribute('controlslist', 'nodownload noplaybackrate noremoteplayback'); clip.disablePictureInPicture = true; } });

  each(() => { if (!isPhone() || !$('#videos')) return; work(); if (say('', 'en')) for (const [find, words] of [['.workspace', 'Science inquiry videos'], ['#tabs', 'Sections'], ['#closeUpload', 'Close']]) { const node = $(find); if (node && node.getAttribute('aria-label') !== words) node.setAttribute('aria-label', words); } page(); cards(); news(); sending(); beside(); });
})();
