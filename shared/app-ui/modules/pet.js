// Pet Paradise on a phone: the room's buttons go into one dock, the pages get a title,
// and the game's own sheets can be swiped away. The page is redrawn from strings by its
// own code, so everything here is put back after such a drawing, before it is shown.
// Nothing here looks at the page while the 3D town, a fight or the coin game runs.
(function () {
  'use strict';
  const UI = window.BuiOAppUI, { make, say, clean, isPhone, openSheet } = UI, one = (q, from = document) => from.querySelector(q), all = (q, from = document) => [...from.querySelectorAll(q)];
  const svg = path => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
  const HEART = svg('<path d="M12 19.5C6.500 16 4 13 4 9.700 4 7 6 5.300 8.200 5.300c1.700 0 3 .9 3.800 2.400.8-1.500 2.100-2.400 3.800-2.400C18 5.300 20 7 20 9.700c0 3.300-2.500 6.300-8 9.800Z"/>');
  const PRIZE = svg('<rect x="4.500" y="10" width="15" height="10" rx="1.500"/><path d="M3.500 7.500h17V10h-17ZM12 7.500V20M12 7.500C10 7.500 7.500 6.500 8 4.500s3.500-.5 4 3Zm0 0c2 0 4.500-1 4-3s-3.500-.5-4 3Z"/>');
  const watch = (node, options, run) => { if (!node || node.petWatched) return; node.petWatched = true; new MutationObserver(run).observe(node, options); run(); };

  // The egg of the app: painted as the pets are, light from the left and a soft shade below.
  let eggs = 0;
  /** Every egg has its own names for its colours: a hidden one must not take them from another. */
  const egg = () => { const n = 'egg' + ++eggs; return `<svg viewBox="0 0 200 250" aria-hidden="true"><defs>
    <radialGradient id="${n}a" cx=".38" cy=".3" r=".82"><stop offset="0" stop-color="#fffdf6"/><stop offset=".45" stop-color="#ffefd6"/><stop offset=".8" stop-color="#fbd5ab"/><stop offset="1" stop-color="#efb588"/></radialGradient>
    <radialGradient id="${n}b" cx=".36" cy=".28" r=".85"><stop offset="0" stop-color="#ffd0bd"/><stop offset=".5" stop-color="#ff9f87"/><stop offset="1" stop-color="#e67862"/></radialGradient>
    <radialGradient id="${n}c" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#7a4a2c" stop-opacity=".34"/><stop offset=".55" stop-color="#7a4a2c" stop-opacity=".16"/><stop offset="1" stop-color="#7a4a2c" stop-opacity="0"/></radialGradient>
    <radialGradient id="${n}d" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".5" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <linearGradient id="${n}e" x1=".2" y1="0" x2=".75" y2="1"><stop offset="0" stop-color="#ffc3ae"/><stop offset=".5" stop-color="#ff9279"/><stop offset="1" stop-color="#de6650"/></linearGradient>
    <clipPath id="${n}f"><path d="M100 8C56 8 18 88 18 146c0 56 34 92 82 92s82-36 82-92C182 88 144 8 100 8Z"/></clipPath></defs>
    <ellipse cx="102" cy="236" rx="96" ry="14" fill="url(#${n}c)"/>
    <g clip-path="url(#${n}f)"><path d="M0 0h200v250H0Z" fill="url(#${n}a)"/>
      <g fill="url(#${n}b)"><circle cx="42" cy="104" r="13"/><circle cx="148" cy="66" r="11"/><circle cx="165" cy="172" r="15"/><circle cx="46" cy="190" r="14"/><circle cx="94" cy="40" r="8"/><circle cx="112" cy="214" r="8"/></g></g>
    <path d="m101 100 13 24 27 4-19 20 4 27-25-12-24 12 4-27-19-20 27-4Z" fill="#a34a35" opacity=".22" stroke="#a34a35" stroke-width="13" stroke-linejoin="round" transform="translate(2 5)"/>
    <path d="m101 98 13 24 27 4-19 20 4 27-25-12-24 12 4-27-19-20 27-4Z" fill="url(#${n}e)" stroke="url(#${n}e)" stroke-width="12" stroke-linejoin="round"/>
    <path d="m101 106 9 17 18 3-13 13 3 18-17-8-16 8 3-18-13-13 18-3Z" fill="#ffb9a4" opacity=".55" stroke="#ffb9a4" stroke-width="6" stroke-linejoin="round" transform="translate(-3 -4)"/>
    <ellipse cx="86" cy="118" rx="11" ry="6" fill="url(#${n}d)" transform="rotate(-32 86 118)"/>
    <ellipse cx="66" cy="62" rx="20" ry="36" fill="url(#${n}d)" transform="rotate(26 66 62)"/></svg>`; };

  /** The way back to the platform's first page, where every other module has it: top left. */
  const exit = () => { const link = make('a', 'pet-exit'); link.href = '/'; link.setAttribute('aria-label', say('返回首頁', 'Back to the main page')); return link; };

  /** The app may be sent without the coin game: then there is no way to it, nor to its prizes (see the end of pet.css). */
  const noCoins = () => document.documentElement.matches('[data-app-without~="coin-pusher"]');

  // ---------------------------------------------------------------- the room
  function dock(hud) {
    const side = one('.life-side', hud), row = one('.life-bagrow', hud), out = side && one('[data-act="out"]', side);
    if (!isPhone() || !out || !row) return;
    const bar = make('div', 'pet-dock'), tray = make('div', 'pet-care'), care = make('button', 'life-round');
    care.type = 'button';
    care.innerHTML = `<span>${HEART}</span><small>${say('照顧', 'Care')}</small>`;
    care.setAttribute('aria-expanded', 'false');
    tray.hidden = true;
    // On an iPad the pet itself is on the card, large, above what can be done with it.
    const face = () => {
      const now = one('#petStatus');
      if (!UI.isPad() || !now?.dataset.art) return;
      const head = one('.pet-care-head', tray) || tray.insertBefore(make('div', 'pet-care-head'), tray.firstChild), picture = make('img');
      picture.src = now.dataset.art; picture.alt = '';
      head.replaceChildren(picture, ...[...now.childNodes].map(node => node.cloneNode(true)));
    };
    const show = on => { if (on) face(); tray.hidden = !on; care.setAttribute('aria-expanded', String(on)); };
    care.addEventListener('click', event => { event.stopPropagation(); show(tray.hidden); });
    tray.addEventListener('click', () => show(false));
    one('.life-view', hud.parentElement)?.addEventListener('pointerdown', () => show(false), { passive: true });
    tray.append(...['open-feed', 'open-outfit', 'play', 'sleep'].map(name => one(`[data-action="${name}"]`, side)).filter(Boolean));
    bar.append(care, one('[data-action="decorate"]', side), out, one('[data-act="pockets"]', row), one('[data-act="phone"]', row));
    side.setAttribute('data-app-empty', '');
    row.setAttribute('data-app-empty', '');
    hud.append(exit(), tray, bar);
  }

  // ---------------------------------------------------------------- sheets
  /** Pull a sheet down by its head to close it. */
  function pull(sheet, head, close) {
    if (!head || head.petPull) return;
    head.petPull = true;
    let from = null, by = 0;
    head.addEventListener('touchstart', e => { from = e.touches[0].clientY; by = 0; sheet.style.animation = 'none'; sheet.style.transition = 'none'; }, { passive: true });
    head.addEventListener('touchmove', e => { if (from === null) return; by = Math.max(0, e.touches[0].clientY - from); sheet.style.transform = `translateY(${by}px)`; }, { passive: true });
    const end = () => { if (from === null) return; from = null; sheet.style.transition = 'transform .18s ease-out'; if (by > 80) { sheet.style.transform = 'translateY(100%)'; close(); } else sheet.style.transform = ''; };
    head.addEventListener('touchend', end);
    head.addEventListener('touchcancel', () => { by = 0; end(); });
  }
  function panel(box) {
    if (!isPhone()) return;
    const sheet = one('.life-sheet', box);
    if (!sheet) return;
    pull(sheet, one('header', sheet), () => one('.life-x', box)?.click());
    // A gift box has no picture of its own in the game's set.
    for (const glyph of all('.life-glyph', box)) if (glyph.textContent.trim() === 'undefined') glyph.innerHTML = PRIZE;
    if (!sheet.classList.contains('phone')) return;
    // The phone in the game tells the time as the clock on the wall does.
    const clock = one('header h2', sheet), time = /^(\d{1,2}):(\d\d)$/.exec(clock?.textContent.trim() || '');
    if (time) { const said = `${(+time[1] + 11) % 12 + 1}:${time[2]}`; clock.textContent = say(`${+time[1] < 12 ? '上午' : '下午'} ${said}`, `${said} ${+time[1] < 12 ? 'am' : 'pm'}`); }
    for (const link of all('a[href="/"]', sheet)) for (const node of link.childNodes) if (node.nodeType === 3) node.data = node.data.replace('主頁', '首頁');
    if (noCoins() || one('.pet-prizes', sheet)) return;
    const coin = one('.life-apps [data-id="coinPusher"]', sheet), prizes = make('button', 'pet-prizes');
    prizes.type = 'button';
    prizes.innerHTML = `<span style="background:#c98a4b">${PRIZE}</span><small>${say('獎品袋', 'Prizes')}</small>`;
    prizes.addEventListener('click', () => { one('.life-x', box)?.click(); relay.click(); });
    coin?.after(prizes);
  }
  // The town keeps presses to itself; the prize bag belongs to the page round it.
  const relay = make('button');
  relay.hidden = true;
  relay.dataset.action = 'arcade-prize-bag';

  function life(root) {
    if (!root || root.petLife) return;
    root.petLife = true;
    watch(one('.life-hud', root), { childList: true }, () => dock(one('.life-hud', root)));
    watch(root, { childList: true }, () => { for (const box of root.children) if (box.classList.contains('life-panel')) watch(box, { childList: true }, () => panel(box)); });
  }

  // ---------------------------------------------------------------- when something fails
  const TECHNICAL = /failed to fetch|load failed|networkerror|aborted|signal|unexpected token|\bJSON\b/i;
  const offline = () => navigator.onLine ? say('暫時未能連線，請再試一次。', 'Could not connect. Please try again.') : say('手機未連上網絡。連線後再試一次。', 'This phone is offline. Try again when it is connected.');
  /** The browser's own words for a lost connection mean nothing to a reader. */
  const plain = node => { if (node && TECHNICAL.test(node.textContent)) node.textContent = offline(); };
  /** A list that could not be fetched says so and offers another go; it never looks like an empty list. */
  function failed(text, again) {
    const card = make('div', 'pet-failed'), retry = make('button', '', say('再試一次', 'Try again'));
    card.setAttribute('role', 'alert'); retry.type = 'button'; retry.addEventListener('click', again);
    card.append(make('b', '', say('未能載入', 'Could not load')), make('p', '', text), retry);
    return card;
  }
  function shop(root) {
    const shop = one('.real-shop', root), note = shop && one('.real-message', shop), content = shop && one('.real-content', shop);
    const lost = note && /正在等候連線|^Waiting for a connection/.test(note.textContent); // loading.js has already put its own words there
    if (!lost && !note?.classList.contains('error') || !content || content.childElementCount) return;
    const text = lost || TECHNICAL.test(note.textContent) ? offline() : note.textContent;
    note.setAttribute('data-app-hide', '');
    content.append(failed(text, () => one('[data-refresh]', shop).click()));
  }
  // The class list has no failure of its own: it would go on looking for ever.
  addEventListener('unhandledrejection', event => {
    const box = isPhone() && one('#sidePanel .loading-card');
    if (!box) return;
    const text = String(event.reason?.message || '');
    box.replaceWith(failed(!text || TECHNICAL.test(text) ? offline() : text, () => one('.pet-nav .active')?.click()));
  });
  // What cannot be taken back is asked first. The page's own button is pressed once the answer is yes.
  let sure = null;
  const ASK = {
    '[data-do="toss"]': () => ({ title: say('丟掉這件東西？', 'Drop this item?'), text: say('丟掉後不能取回。', 'You cannot get it back.'), yes: say('丟掉', 'Drop it'), danger: true }),
    '[data-action="coin-pusher-reset-board"]': () => ({ title: say('重設盤面？', 'Reset the board?'), text: say('盤面上的銀仔會變回三排，不能還原。你的金幣不變。', 'The board goes back to three rows and cannot be restored. Your coins stay the same.'), yes: say('重設盤面', 'Reset'), danger: true }),
  };
  addEventListener('click', event => {
    if (!isPhone() || !event.target.closest) return;
    for (const name in ASK) {
      const button = event.target.closest(name);
      if (!button || button.disabled) continue;
      if (sure === button) { sure = null; return; }
      event.preventDefault(); event.stopImmediatePropagation();
      UI.ask(ASK[name]()).then(yes => { if (yes && button.isConnected) { sure = button; button.click(); sure = null; } });
    }
  }, true);

  // ---------------------------------------------------------------- the pages
  const FOOD = ['🍎', '🍪', '🥕', '🫐', '🥪', '🥗', '🍞', '🍙', '🌙', '🥧', '🍲', '✨']; // the same pictures as at feeding time
  const SHOP = { from: '#sidePanel .filter-row[role="tablist"]', items: 'button', icons: ['pet-egg', 'pet-food', 'pet-shirt', 'home', 'pet-sofa'] };
  function pages() {
    if (!isPhone()) return;
    shop(one('#sidePanel'));
    all('.shop-card .item-glyph.food').forEach((glyph, i) => { if (glyph.hasAttribute('data-food') || !FOOD[i]) return; glyph.setAttribute('data-food', ''); glyph.append(FOOD[i]); });
    for (const place of all('.shop-egg, .poster-egg')) if (!one('svg', place)) place.innerHTML = egg();
    padPages(one('#sidePanel'));
    // Which pets a hat fits is asked when it is put on; a list of names is no way to open a shop.
    for (const note of all('#sidePanel p.muted')) if (/^3D /.test(note.textContent)) note.textContent = say('戴上後，在房間和小鎮都看得見。', 'Worn in your room and in the town.');
    // The goods' kind in the program's own words says nothing to a pupil.
    for (const kind of all('.shop-card > p')) if (/^[a-z_ -]+$/.test(kind.textContent.trim()) && !kind.hasAttribute('data-app-hide')) kind.setAttribute('data-app-hide', '');
  }
  function title(pet) {
    const bar = one('.pet-topbar', pet), now = one('.pet-nav .active .pet-nav-label', pet);
    if (!bar) return; // the page is still being drawn, or is going away
    let name = one('.pet-app-title', bar);
    if (!name) { name = make('strong', 'pet-app-title'); one('.pet-back', bar).after(name); bar.prepend(exit()); }
    if (now && name.textContent !== now.textContent) name.textContent = now.textContent;
  }
  function modal() {
    const card = isPhone() && one('#modalRoot .modal-card');
    const words = card && one('.arcade-prize-bag > p', card);
    if (words && !/^en/.test(root.lang)) words.textContent = words.textContent.replace('Common / Rare', '普通或稀有寵物').replace('Common', '普通').replace('Rare', '稀有');
    if (card) pull(card, one('.picker-head, .coin-pusher-collection-heading', card), () => one('[data-action="close-modal"]', card)?.click());
  }
  // ---------------------------------------------------------------- an iPad: a list beside what it lists
  // The page's own card is the detail, with its own button; the rows only choose which card shows.
  const mine = {};
  let pane = null;
  const flag = (node, name, on) => { if (node && node.hasAttribute(name) !== on) node.toggleAttribute(name, on); };
  const pictures = (list, cards) => [...one('.app-rows', list)?.children || []].forEach((row, i) => {
    const from = cards[i] && one('img, .shop-egg, .item-glyph, .real-product-placeholder', cards[i]);
    if (!from || one('.pet-thumb', row)) return;
    const thumb = make('i', 'pet-thumb'), copy = from.cloneNode(true);
    copy.removeAttribute('id'); if (from.matches('.shop-egg')) copy.innerHTML = egg(); thumb.append(copy); row.prepend(thumb);
  });
  /** box: the page. cards: what can be chosen, [{ key, card, text, note, act }]. first: chosen until something else is. */
  function beside(box, name, cards, first, head = '') {
    let list = one(':scope > .pet-list', box);
    if (!list) { list = make('div', 'pet-list'); box.prepend(list); }
    let words = one(':scope > .pet-list-head', list);
    if (head && !words) { words = make('p', 'pet-list-head'); list.prepend(words); }
    if (words && words.textContent !== head) words.textContent = head;
    pane = UI.split(box, list, 'pet-' + name);
    const at = pane;
    if (!cards.some(item => item.key === mine[name])) mine[name] = cards.some(item => item.key === first) ? first : cards.find(item => item.card)?.key;
    UI.rows(list, cards.map(item => ({ key: item.key, text: item.text, note: item.note || '', icon: item.icon, act: item.act || (() => { mine[name] = item.key; beside(box, name, cards, first, head); at.open(); const page = one('.pet-page-scroll, .panel-scroll'); if (page) page.scrollTop = 0; }) })), mine[name]);
    pictures(list, cards.map(item => item.card));
    const row = one('[aria-current]', list); // in sight in a long list, without moving the page
    if (row && list.petRow !== row.textContent) { list.petRow = row.textContent; const rows = row.parentElement, top = row.getBoundingClientRect().top - rows.getBoundingClientRect().top; if (top < 0 || top > rows.clientHeight - 70) rows.scrollTop += top - rows.clientHeight / 2; }
    for (const item of cards) flag(item.card, 'data-pet-off', item.key !== mine[name]);
  }
  /** Shop, album and rewards, from the cards the page has just drawn. */
  function padPages(panel) {
    const page = one('.panel-scroll', panel), grid = page && one('.shop-grid, .collection-grid', page);
    if (!UI.isPad()) { for (const node of all('[data-pet-off]')) flag(node, 'data-pet-off', false); if (pane) { pane = null; UI.split(null); } return; }
    if (!page) return;
    const text = (card, q) => clean(one(q, card)?.textContent || '');
    if (grid) {
      const album = grid.classList.contains('collection-grid'), egg = one('.shop-feature', page), kind = one('.filter-row .active', page)?.dataset.id || 'eggs';
      const cards = [...grid.children].map((card, i) => {
        const button = one('button', card), price = album ? text(card, 'p') : clean(button?.textContent || '').replace(/^(?:購買|Buy) · /, '');
        return { key: album ? card.dataset.speciesId : button?.dataset.id || String(i), card, text: text(card, 'h3'), note: [text(card, '.rarity'), price].filter(Boolean).join(' · ') };
      });
      if (!album && egg) cards.unshift({ key: 'random', card: egg, text: text(egg, 'h3'), note: clean(one('button', egg).textContent).replace(/^(?:購買|Buy) · /, '') });
      if (album) for (const { key, card } of cards) if (card.matches('.locked:not(.mystery-pet)') && !one('button', card)) {
        const go = make('button', 'pet-to-shop', say('到商店看看', 'Look in the shop'));
        go.type = 'button'; go.addEventListener('click', () => { mine.eggs = key; one('#petMenu [data-tab="shop"]').click(); });
        card.append(go);
      }
      const now = album && cards.find(({ card }) => one('button:disabled', card));
      beside(page, album ? 'album' : kind, cards, now?.key, album ? clean(one(':scope > .muted', page)?.textContent || '') : '');
    } else if (one('.real-shop', page)) rewards(page);
    else if (pane) { pane = null; UI.split(null); }
  }
  let before;
  function rewards(place) {
    const content = one('.real-content', place), grid = content && one('.real-product-grid', content), add = content && one('[data-new]', content);
    if (!content || !UI.isPad()) return;
    const goods = grid ? [...grid.querySelectorAll('.real-product-card')] : [];
    if (!goods.length && !add) { if (pane) { pane = null; UI.split(null); } return; }
    // A product half written is not thrown away by choosing another.
    const free = async go => {
      const form = one('.real-product-form', content);
      if (form?.petTouched && !await UI.ask({ title: say('放棄這次改動？', 'Discard your changes?'), text: say('這件商品還沒有儲存。', 'This product has not been saved.'), yes: say('放棄', 'Discard'), danger: true })) return;
      if (form) one('[data-cancel-edit]', form).click();
      go();
    };
    const cards = goods.map(card => ({ key: one('[data-product]', card)?.dataset.product || clean(card.textContent), card, text: clean(one('h2', card).textContent), note: clean(one('strong', card)?.textContent || '').replace(/^🪙\s*/, '') + say(' 金幣', ' coins') }));
    const name = add ? 'goods' : 'gifts', draw = () => beside(content, name, [...add ? [{ key: 'new', icon: 'plus', text: say('新增商品', 'Add product'), act: () => void free(() => { const was = mine[name]; add.click(); if (one('.real-product-form', content)) { before = was; mine[name] = 'new'; draw(); } }) }] : [], ...cards.map(item => ({ ...item, act: () => void free(() => { mine[name] = item.key; draw(); pane.open(); }) }))], cards[0]?.key);
    if (mine[name] === 'new' && !one('.real-product-form', content)) mine[name] = before;
    draw();
    flag(content, 'data-pet-none', !cards.length);
  }

  // ---------------------------------------------------------------- pet brawl
  const INFO = svg('<circle cx="12" cy="12" r="8.500"/><path d="M12 11.200v5M12 7.800v.1"/>');
  let rosterAt = 0, chosen = '';
  function lobby(root) {
    if (!isPhone()) return;
    const lost = one('.brawl-lobby-content > h1 .buio-spinner', root);
    if (lost) lost.parentElement.textContent = say('未能載入', 'Could not load');
    const page = one('.brawl-lobby-content', root), modes = page && one('.brawl-mode-tabs', page);
    if (!modes || one('.pet-brawl-day', page)) return;
    const middle = (row, item) => { if (row && item) row.scrollLeft = item.offsetLeft - (row.clientWidth - item.offsetWidth) / 2; };
    const notes = all('.brawl-heading > div:first-child > p:not(.brawl-eyebrow), .brawl-adventure-intro h2, .brawl-adventure-intro p', page);
    // An arrow promises another page; this button starts the fight.
    for (const go of all('.brawl-stage-grid button', page)) go.textContent = go.textContent.replace(/\s*→$/, '');
    const daily = one('.brawl-daily', page), day = make('div', 'pet-brawl-day'), info = make('button');
    info.type = 'button'; info.innerHTML = INFO; info.setAttribute('aria-label', say('玩法', 'How it works'));
    info.addEventListener('click', () => { const sheet = openSheet(say('玩法', 'How it works')); sheet.body.append(...notes.map(note => note.cloneNode(true))); });
    day.append(one('b', daily).cloneNode(true), make('span', '', clean(one('small', daily).textContent)), info);
    page.append(day);
    middle(modes, one('.selected', modes));
    const acts = one('.brawl-act-tabs', page);
    middle(acts, acts && one('.selected', acts));
    const row = one('.brawl-fighters', page), now = row && one('.brawl-fighter.selected', row);
    if (row) {
      if (chosen && row.scrollWidth > rosterAt) row.scrollLeft = rosterAt; else middle(row, now);
      chosen = now?.dataset.id || chosen;
      row.addEventListener('scroll', () => { rosterAt = row.scrollLeft; }, { passive: true });
    }
    if (now) {
      const box = make('section', 'pet-chosen'), head = make('div', 'pet-chosen-head'), kit = one('.brawl-kit-note', page);
      head.append(make('b', '', one('h2', now).textContent), make('span', '', one('p', now).textContent), make('i', '', (one(':scope > small', now)?.textContent || '').split('·')[0].trim()));
      box.append(head);
      // The letters are keys of a keyboard.
      if (kit) { for (const node of kit.childNodes) if (node.nodeType === 3) node.data = node.data.replace(/^\s*[UI] · /, ''); box.append(kit); } else box.append(one('.brawl-skill-names', now).cloneNode(true));
      row.after(box);
      // Large on an iPad, beside where it goes.
      const face = one('img', now); if (face) { const big = face.cloneNode(); big.className = 'pet-chosen-face'; box.prepend(big); }
    }
    arrange(root);
    UI.refresh();
  }
  // What the app's own shell has to know: may the screen turn, and is it a game that fills it?
  const root = document.documentElement, put = (name, value) => { if (value === null ? root.hasAttribute(name) : root.getAttribute(name) !== value) value === null ? root.removeAttribute(name) : root.setAttribute(name, value); };
  function play(pet) {
    if (pet.dataset.tabOpen === 'coinPusher' && noCoins()) { one('#petMenu [data-tab="home"]', pet)?.click(); return; }
    const screen = pet.dataset.screen || '';
    const fight = one('#brawl-root.brawl-battle', pet);
    // On an iPad the frame of the app goes before the room is drawn, not after; the first egg is an ordinary page.
    const room = UI.isPad() && !one('.hatch-bar', pet) && /^(home|park|coinPusher)?$/.test(pet.dataset.tabOpen || '');
    put('data-app-play', fight ? 'landscape' : room || /^(life|coast|coin-pusher)/.test(screen) ? 'any' : null);
    put('data-app-dark', fight || screen === 'coin-pusher' ? '#2a2142' : null);
  }

  // ---------------------------------------------------------------- the teacher's five tools
  const EMOJI = /[\u{1F000}-\u{1FAFF}\u2600-\u27BF\uFE0F]/gu;
  const NOTES = '.grant-head p, .quiet-intro, .pet-access-heading p:not(.eyebrow), .real-shop-head p:not(.eyebrow)';
  function teacher(shell) {
    const bar = one('.teacher-header', shell), rail = one('.teacher-tool-tabs', shell), name = make('strong', 'pet-app-title'), about = make('button', 'pet-note-button');
    const without = noCoins(), kept = list => without ? list.filter((_, i) => i !== 2) : list;
    UI.tabs({ from: '.teacher-tool-tabs', items: without ? 'button:not([data-teacher-tool="arcade"])' : 'button', icons: kept(['coin', 'sound', 'pet-arcade', 'lock', 'pet-gift']), short: kept(['金幣', '安靜房', '推銀仔', '鎖定', '商店']), shortEn: kept(['Coins', 'Quiet', 'Arcade', 'Lock', 'Shop']) });
    one('.brand', bar).setAttribute('aria-label', say('返回首頁', 'Back to the main page'));
    about.type = 'button'; about.innerHTML = INFO; about.setAttribute('aria-label', say('說明', 'About this tool'));
    about.addEventListener('click', () => { const sheet = openSheet(name.textContent); sheet.body.append(...notes().map(note => make('p', '', clean(note.textContent)))); });
    one('.brand', bar).after(name, about);
    const main = () => one('main:not([hidden])', shell), notes = () => all(NOTES, main()).filter(note => clean(note.textContent));
    // The button that does the work, and what it is about to do, stay in reach of the thumb.
    const fix = (after, ...nodes) => { nodes = nodes.filter(Boolean); if (!nodes.length || nodes[0].parentElement.classList.contains('pet-fix')) return; const row = make('div', 'pet-fix'); after.append(row); row.append(...nodes); };
    // A new product has the whole screen to itself: the picture first, and the button that saves always in reach.
    let leave = null;
    const product = () => {
      const form = one('.real-product-form', shell);
      if (!form) { const done = leave; leave = null; done?.(); if (done) UI.guard?.('pet-form', ''); return; }
      if (form.petReady) return;
      form.petReady = true;
      const touched = () => { form.petTouched = true; UI.guard?.('pet-form', form.isConnected ? say('這件商品還沒有儲存。離開的話，改動會消失。', 'This product is not saved yet. It will be lost if you leave.') : ''); };
      form.addEventListener('input', touched); form.addEventListener('change', touched);
      const cancel = one('[data-cancel-edit]', form), head = make('div', 'pet-editor-head'), close = make('button'), file = one('[name="image"]', form), field = file.closest('label'), preview = one('.real-image-preview', form), tip = make('span', 'pet-photo-tip');
      close.type = 'button'; close.setAttribute('aria-label', say('關閉', 'Close')); close.addEventListener('click', () => cancel.click());
      head.append(close, one('h2', form));
      const camera = svg('<path d="M4 8.500h3.500L9 6h6l1.500 2.500H20V19H4Z"/><circle cx="12" cy="13.300" r="3.300"/>');
      const show = () => { const has = Boolean(one('img', preview)); field.classList.toggle('has-photo', has); tip.innerHTML = `${camera}<b>${has ? say('更換相片', 'Change photo') : say('加入相片', 'Add a photo')}</b>`; };
      one('span', field).classList.add('pet-photo-label');
      field.classList.add('pet-photo'); field.append(preview, tip); show();
      new MutationObserver(show).observe(preview, { childList: true });
      form.prepend(head, field);
      const said = one('.real-editor-message', form), tone = () => { plain(said); said.classList.toggle('is-good', /已上傳|正在上傳|uploaded|Uploading/.test(said.textContent)); };
      field.after(said); new MutationObserver(tone).observe(said, { childList: true });
      one('.real-teacher', form).textContent = clean(one('.real-teacher', form).textContent).replace('上架／領取老師', '領取老師').replace('Listing / collection teacher', 'Collect from');
      one('.real-checkbox', form).after(one('.real-teacher', form));
      form.scrollTop = 0; document.activeElement?.blur();
      leave ||= UI.back(() => { leave = null; one('.real-product-form [data-cancel-edit]', shell)?.click(); });
    };
    // The list stands beside the form, or under it.
    const where = () => {
      const hint = one('#grantSummaryHint', shell);
      if (!hint || !/右邊|下面剔|on the right|Tick pupils/.test(hint.textContent)) return;
      const words = root.hasAttribute('data-app-two') ? say('請在右邊剔選學生。', 'Tick pupils on the right.') : say('請在下面剔選學生。', 'Tick pupils below.');
      if (hint.textContent !== words) hint.textContent = words;
    };
    const tidy = () => {
      if (!isPhone()) return;
      shop(shell);
      product();
      for (const option of all('option[value=""]', shell)) if (option.textContent === 'All classs') option.textContent = 'All classes';
      rewards(one('#teacherRealShopMain', shell));
      // The countdown is for the whole class to see: it has the screen to itself.
      if (UI.isPad() || shell.petPlay) { const on = UI.isPad() && !main().hidden && Boolean(one('#teacherQuietMain:not([hidden]) #quietCountdownPage:not([hidden])', shell)); if (on !== Boolean(shell.petPlay)) { shell.petPlay = on; put('data-app-play', on ? 'any' : null); } }
      if (UI.isPad() && !one('#teacherRealShopMain:not([hidden]) .real-product-grid', shell) && pane) { pane = null; UI.split(null); }
      for (const card of all('.real-product-card', shell)) { const note = one('.real-description', card); if (note && clean(note.textContent) === clean(one('h2', card)?.textContent || '')) note.setAttribute('data-app-hide', ''); }
      for (const note of all('.pet-access-timezone', shell)) if (/UTC\+8/.test(note.textContent)) note.textContent = note.textContent.replace(/\s*[（(]UTC\+8[）)]/, '');
      const page = main(), now = clean((one('.active', rail)?.textContent || '').replace(EMOJI, ''));
      if (name.textContent !== now) { name.textContent = now; shell.scrollTop = 0; }
      about.hidden = !notes().length;
      const grant = one('.grant-panel', page);
      if (page.id === 'teacherCoinMain') fix(grant, one('#grantMessage', page), one('#grantSummary', page), one('#previewGrant', page));
      if (page.id === 'teacherQuietMain') fix(one('#quietForm', page) || page, one('#quietStart', page));
      if (page.id === 'teacherArcadeMain') fix(one('form', page) || page, one('#coinPusherSettingsStatus', page), one('#saveCoinPusherSettings', page));
      if (page.id === 'teacherAccessMain') fix(one('#petAccessForm', page) || page, one('.pet-access-message', page), one('.pet-access-unlock', page), one('.pet-access-submit', page));
      // Results and errors stay above the main button. That a page has been fetched needs no telling.
      for (const note of all('.pet-fix > :is(.grant-message, .pet-access-message)', page)) {
        plain(note);
        if (note.petSaid !== note.textContent) { note.petSaid = note.textContent; note.toggleAttribute('data-app-hide', !note.classList.contains('error') && /載入|目前每枚|loaded|Loading|Current reward/.test(note.textContent)); }
      }
      plain(one('#quietMessage', page));
      where();
      const card = one('#modalRoot .grant-confirm'), commit = card && one('#commitGrant', card);
      if (commit) {
        // A refusal is written on the button itself; here it is told above, and the button keeps its name.
        if (!card.petLabel) card.petLabel = commit.innerHTML;
        else if (commit.innerHTML !== card.petLabel && !commit.disabled) {
          const note = one('.pet-final', card);
          note.textContent = TECHNICAL.test(commit.textContent) ? offline() : commit.textContent;
          note.classList.add('is-error'); note.setAttribute('role', 'alert');
          commit.innerHTML = card.petLabel;
        }
      }
      if (card && !one('.pet-final', card)) one('.recipients', card)?.after(make('p', 'pet-final', say('確認後不能撤回。', 'This cannot be undone.')));
      UI.refresh();
    };
    one('.brand', bar).addEventListener('click', leaveDetail, true);
    UI.each(() => { if (shell.isConnected) where(); if (shell.isConnected && UI.isPad()) rewards(one('#teacherRealShopMain:not([hidden])', shell) || document.createElement('i')); });
    shell.addEventListener('input', () => all('.pet-fix > :is(.grant-message, .pet-access-message):not(.error)', shell).forEach(note => note.setAttribute('data-app-hide', '')));
    watch(shell, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] }, tidy);
    for (const list of ['#petAccessDuration', '.real-product-form select']) UI.segments(list);
  }

  /** Out of a detail that covers its list: one step, not the whole page. */
  const leaveDetail = event => { if (!root.hasAttribute('data-app-pushed') || !pane) return; event.preventDefault(); event.stopImmediatePropagation(); pane.close(); };
  /** The lobby on an iPad: the pet that fights on the left, where it goes on the right. */
  function arrange(lobby) {
    const page = lobby && one('.brawl-lobby-content', lobby), row = page && one(':scope > .brawl-fighters', page);
    if (!row || !UI.isPad()) return;
    const side = make('div', 'pet-brawl-side'), rest = make('div', 'pet-brawl-rest');
    side.append(...['.brawl-roster-head', '.brawl-fighters', '.pet-chosen'].map(q => one(':scope > ' + q, page)).filter(Boolean));
    rest.append(...[...page.children].filter(node => !node.matches('.brawl-mode-tabs, .pet-brawl-day, .brawl-resume, .brawl-notice, .brawl-heading, .brawl-eyebrow, .brawl-adventure-intro')));
    const two = make('div', 'pet-brawl-two'); two.append(side, rest); page.append(two);
    const now = one('.brawl-fighter.selected', side), box = one('.brawl-fighters', side);
    if (now) box.scrollTop = Math.max(0, now.offsetTop - box.offsetTop - 60);
  }

  // ---------------------------------------------------------------- start
  function shell() {
    const desk = one('.teacher-shell');
    // The page speaks the account's language but leaves the document's own label Chinese; the layer goes by that label.
    const words = one('.pet-topbar .pet-back, .teacher-tool-tabs');
    if (words) document.documentElement.lang = /[\u4e00-\u9fff]/.test(words.textContent) ? 'zh-HK' : 'en';
    if (desk && !desk.petReady) { desk.petReady = true; teacher(desk); }
    const pet = one('.pet-shell');
    // One note at a time: a new one takes the place of the one before it.
    const notes = one('#toasts');
    watch(notes, { childList: true }, () => { while (notes.children.length > 1) notes.firstElementChild.remove(); });
    if (pet && !pet.petReady) {
      pet.petReady = true;
      pet.append(relay);
      UI.tabs(SHOP);
      UI.segments('#brawlDifficulty');
      watch(pet, { attributes: true, attributeFilter: ['data-tab-open', 'data-screen'] }, () => { title(pet); play(pet); });
      watch(one('#sidePanel'), { childList: true, subtree: true }, () => { pages(); UI.refresh(); });
      watch(one('#playSurface'), { childList: true }, () => {
        const brawl = one('#brawl-root');
        play(pet);
        watch(brawl, { childList: true, attributes: true, attributeFilter: ['class'] }, () => {
          play(pet); lobby(brawl);
          // The phone turns by itself; the advice is for a tablet.
          const advice = isPhone() && one(':scope > .brawl-modal p:not(.brawl-eyebrow)', brawl);
          if (advice && /iPad/.test(advice.textContent)) advice.textContent = say('進度已經存好，隨時可以繼續。', 'Your progress is saved. Carry on whenever you like.');
        });
      });
      if (UI.isPad()) { const way = document.createTreeWalker(one('.pet-leave', pet), NodeFilter.SHOW_TEXT); while (way.nextNode()) way.currentNode.data = way.currentNode.data.replace('主頁', '首頁'); }
      watch(one('#roomBar'), { childList: true }, () => { play(pet); pages(); });
      one('.pet-back', pet).addEventListener('click', leaveDetail, true);
      UI.each(() => { if (pet.isConnected) { play(pet); if (UI.isPad() || pane) { padPages(one('#sidePanel')); arrange(one('#brawl-root')); } } });
      watch(one('#modalRoot'), { childList: true }, modal);
      for (const id of ['life-root', 'park-root']) watch(document.getElementById(id), { childList: true }, () => all('.life-root', document.getElementById(id)).forEach(life));
    }
  }
  // A pupil comes to the room first: the frame does not show for a moment and go again.
  if (UI.isPad() && UI.nav.data()?.role === 'student') put('data-app-play', 'any');
  const start = () => watch(document.getElementById('app'), { childList: true }, shell);
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start, { once: true }) : start();
})();
