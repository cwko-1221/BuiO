// The app's own frame on a phone: sign-in, home, modules, pupils, settings and school
// administration. The page at "/" draws itself again after every change; each time, this file
// arranges what it drew into the app's screens. The page's own buttons and forms are moved,
// never copied, so they keep doing their work. Styles are in home.css.
(function () {
  'use strict';
  const UI = window.BuiOAppUI, { say, make, icon, clean } = UI;
  const root = document.documentElement;
  // Modules that are not part of the app: named nowhere in it.
  const LEFT_OUT = (document.currentScript?.dataset.leftOut || '').split(' ').filter(Boolean);
  const version = /BuiOApp\/([\d.]+)/.exec(navigator.userAgent)?.[1] || '';
  const button = (className, act) => { const node = make('button', className); node.type = 'button'; node.addEventListener('click', act); return node; };
  const press = selector => document.querySelector('#app ' + selector)?.click();
  const go = view => press(`.side-nav [data-app-view="${view}"]`);
  const open = path => window.BuiNetwork?.goTo ? window.BuiNetwork.goTo(path) : location.assign(path);

  // Kept while the page draws itself again.
  let app, role = '', view = '', pane = '', languageTo = '', search = '', group = '', person = null, form = null, people = null;
  const offline = () => !navigator.onLine;

  // ---------------------------------------------------------------- parts
  const letter = name => [...clean(name)][0] || '?';
  const avatar = name => { const node = make('span', 'home-avatar', letter(name)); node.setAttribute('aria-hidden', 'true'); node.dataset.tint = [...name].reduce((sum, c) => sum + c.codePointAt(0), 0) % 5; return node; };
  function bar(title, { back, action } = {}) {
    const head = make('header', 'home-bar');
    if (back) { const arrow = button('home-back', back); arrow.setAttribute('aria-label', say('返回', 'Back')); arrow.append(make('i')); head.append(arrow); }
    head.append(make('h1', '', title));
    if (action) head.append(...[action].flat());
    return head;
  }
  const barButton = (name, words, act) => { const node = button('home-bar-button', act); node.setAttribute('aria-label', words); node.append(icon(name)); return node; };
  /** A screen, or a part of one, with nothing to show: on its way, missing or not reached. */
  function blank({ art, title, text, act, yes }) {
    const part = make('section', 'home-empty');
    part.append(art ? icon(art) : make('span', 'home-spinner'));
    if (title) part.append(make('h2', '', title));
    if (text) part.append(make('p', '', text));
    if (act) { const again = button('app-button is-plain', act); again.textContent = yes || say('再試一次', 'Try again'); part.append(again); }
    return part;
  }
  const loading = text => blank({ text });
  const noNet = () => say('沒有網絡連線。請檢查 Wi-Fi 或流動數據。', 'No network connection. Check Wi-Fi or mobile data.');
  const failed = (title, act) => blank({ art: 'warning', title, text: offline() ? noNet() : say('連線或伺服器暫時有問題，資料沒有改動。', 'There is a problem with the connection or the server. No data was changed.'), act });
  /** One line of a list: a drawing, words, a value or control on the right, and an arrow if it opens something. */
  function row({ art, tint = 'teal', text, note, value, control, act, danger }) {
    const node = act ? button('home-row', act) : make('div', 'home-row');
    if (danger) node.classList.add('is-danger');
    if (art) { const tile = make('span', 'home-row-art'); tile.dataset.tint = danger ? 'coral' : tint; tile.append(icon(art)); node.append(tile); }
    const words = make('span', 'home-row-text', text);
    if (note) words.append(make('small', '', note));
    node.append(words);
    if (value) node.append(make('span', 'home-row-value', value));
    if (control) node.append(control);
    if (act && !danger) node.append(icon('next'));
    return node;
  }
  function list(title, rows, note) {
    const part = make('section', 'home-list'), box = make('div', 'home-list-box');
    if (title) part.append(make('h2', '', title));
    box.append(...rows.filter(Boolean));
    part.append(box);
    if (note) part.append(make('p', 'home-list-note', note));
    return part;
  }

  // ---------------------------------------------------------------- modules
  const FIRST = { teacher: ['homework', 'online-homework', 'report', 'math'], student: ['online-homework', 'math', 'pet', 'game'] };
  const recentKey = () => 'buio:app:recent:' + role;
  const recent = () => { try { const saved = JSON.parse(localStorage.getItem(recentKey())); return Array.isArray(saved) ? saved.filter(id => typeof id === 'string') : []; } catch { return []; } };
  document.addEventListener('click', event => {
    const id = event.target instanceof Element && event.target.closest('[data-open-module]')?.dataset.openModule;
    if (id) try { localStorage.setItem(recentKey(), JSON.stringify([id, ...recent().filter(other => other !== id)].slice(0, 8))); } catch { /* private browsing */ }
  }, true);
  const cardsOf = place => [...place.querySelectorAll('.module-card[data-open-module]')];
  function tiles(title, cards, action) {
    const part = make('section', 'home-tiles'), head = make('div', 'home-tiles-head'), grid = make('div', 'home-tiles-grid');
    head.append(make('h2', '', title));
    if (action) head.append(action);
    grid.append(...cards);
    part.append(head, grid);
    return part;
  }

  // ---------------------------------------------------------------- home
  let known = { name: '', id: '' };
  function who() {
    // "王小明，午安" / "Good afternoon, Siu Ming": the page shows the name only here.
    const heading = document.querySelector('#app .hero-copy h1, #app .home-hello h1')?.textContent;
    const name = clean(heading).replace(/^Good (?:morning|afternoon|evening), |，(?:早晨|午安|晚上好)$/, '');
    const id = clean(document.querySelector('#app .account-chip')?.textContent);
    if (id && id !== known.id) known = { name: '', id };
    if (name && name !== clean(heading)) known.name = name;
    // The app may open on another tab than home, which is the only one with the name.
    const kept = UI.nav.data()?.person;
    if (!known.name && known.id && kept?.id === known.id) known.name = kept.name;
    return known;
  }
  function hello(panel) {
    const hero = panel.querySelector('.hero-copy'), head = make('header', 'home-hello'), words = make('div');
    const me = button('home-me', () => go('settings'));
    words.append(...['.hero-date', 'h1'].map(part => hero?.querySelector(part)).filter(Boolean));
    me.setAttribute('aria-label', say('我的帳戶及設定', 'My account and settings'));
    me.append(avatar(who().name || who().id));
    head.append(words, me);
    return head;
  }
  // 2026-09-27 → 9月27日
  const day = text => text.replace(/\b(\d{4})-(\d\d)-(\d\d)\b/g, (_, y, m, d) => say(`${+m}月${+d}日`, new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })));
  const lines = node => [...node?.querySelectorAll('li') || []].map(item => day(clean(item.textContent)));

  // "T1 沒有待補做的功課" → without the code of the term; one piece, two pieces.
  const plain = text => clean(text).replace(/^T\d\s*(?:·\s*)?/, '').replace('You have 1 pieces', 'You have 1 piece');

  function missing(node) {
    const now = node.querySelector('.homework-reminder:not(.history)'), all = node.querySelector('.homework-reminder.history');
    const due = lines(now), total = lines(all), title = plain(now?.querySelector('strong')?.textContent || now?.textContent);
    const show = () => {
      const { body } = UI.openSheet(say('欠交功課', 'Missing homework'));
      const block = (name, items) => {
        if (!items.length) return;
        const box = make('ul', 'home-sheet-list');
        for (const item of items) { const [date, subject, ...rest] = item.split(' · '), line = make('li'); line.append(make('strong', '', rest.join(' · ') || item)); if (rest.length) line.append(make('small', '', `${subject} · ${date}`)); box.append(line); }
        body.append(make('h3', 'home-sheet-title', name), box);
      };
      block(title, due);
      block(clean(all?.querySelector('strong')?.textContent) || say('所有記錄', 'All records'), total);
    };
    return due.length ? row({ art: 'warning', tint: 'coral', text: title, note: due[0], act: show })
      : row({ art: 'check', tint: 'green', text: title, act: total.length ? show : undefined });
  }
  function today(panel) {
    const rows = [], cards = [];
    for (const node of panel.querySelectorAll('.today-notes > *')) {
      const words = clean(node.querySelector('strong')?.textContent);
      if (node.matches('.sso-status')) continue;
      if (node.matches('.homework-reward')) cards.push(node);
      else if (node.matches('.ai-waiting')) rows.push(row({ art: 'bell', tint: 'coral', text: words, act: () => node.querySelector('a').click() }));
      else if (node.querySelector('a[href="/online-homework"]')) rows.push(row({ art: 'pencil', tint: 'amber', text: words, note: lines(node)[0], act: () => node.querySelector('a').click() }));
      else if (node.matches('.homework-reminders')) rows.push(missing(node));
      else if (node.matches('.homework-reminder')) rows.push(row(node.matches('.clear') ? { art: 'check', tint: 'green', text: plain(node.textContent) } : { art: 'clock', tint: 'plain', text: clean(node.textContent) }));
      else cards.push(node);
    }
    return { rows, cards };
  }
  function home(panel) {
    const parts = [hello(panel)], cards = cardsOf(panel), notes = today(panel), live = [...panel.querySelectorAll('.session-card')];
    // "房間：陳大文老師 · 14:20 開課" breaks between the two, never inside the time.
    for (const meta of panel.querySelectorAll('.session-meta')) meta.replaceChildren(...clean(meta.textContent).split(' · ').map((part, i, all) => make('span', '', part + (i < all.length - 1 ? ' · ' : ''))));
    if (live.length) {
      const part = make('section', 'home-live');
      part.append(make('h2', '', say('老師正在上課', 'Class in progress')), ...live);
      parts.push(part);
    }
    if (role === 'teacher') {
      const hero = panel.querySelector('.hero-board'), status = hero?.querySelector('.active-session-badge'), acts = [...hero?.querySelectorAll('.action-row button') || []];
      const count = Number(/\d+/.exec(clean(hero?.querySelector('.hero-copy > p:not(.hero-date)')?.textContent))?.[0]) || 0;
      if (notes.rows.length) parts.push(list('', notes.rows));
      if (acts.length) {
        const start = make('section', 'home-class'), line = make('div', 'home-class-row');
        start.append(make('h2', '', say('課堂', 'Class')));
        if (status) start.append(status);
        for (const act of acts) {
          // 開啟白板課堂 → 白板課堂: the button itself says that it opens.
          act.classList.add('home-class-button');
          const name = clean(act.textContent).replace(/^Open (buzz|whiteboard) class(?:room)?$/, (_, kind) => kind === 'buzz' ? 'Open buzzer' : 'Open board');
          act.replaceChildren(icon({ openBuzzerBtn: 'bell', endSessionBtn: 'stop' }[act.id] || 'board'), make('span', '', name));
        }
        line.append(...acts);
        line.dataset.count = acts.length;
        start.append(line);
        parts.push(start);
      }
      parts.push(list('', [row({ art: 'people', text: say('學生名單', 'Pupils'), value: count ? say(count + ' 位', String(count)) : '', act: () => go('students') })]));
    } else {
      const math = panel.querySelector('#openMathBtn'), picture = cards.find(card => card.dataset.openModule === 'math')?.querySelector('img')?.src || '';
      if (math) {
        const lead = make('section', 'home-lead'), words = make('div');
        lead.style.setProperty('--art', `url("${picture.replace(/\/math\.webp/, '/math-hero.webp')}")`);
        math.replaceChildren(say('開始', 'Start'));
        words.append(make('h2', '', say('每日數學練習', 'Daily maths')), math);
        lead.append(words);
        lead.addEventListener('click', event => { if (!event.target.closest('button')) math.click(); });
        parts.push(lead);
      }
      const pet = panel.querySelector('.pet-visit'), rows = [...notes.rows];
      if (pet) {
        pet.className = 'home-row';
        const face = pet.querySelector('img'), words = pet.querySelector('span');
        if (face) face.className = 'home-row-pet';
        if (words) words.className = 'home-row-text';
        pet.append(icon('next'));
        rows.push(pet);
      }
      if (rows.length) parts.push(list(say('今天', 'Today'), rows));
      parts.push(...notes.cards);
    }
    const used = recent(), wanted = [...new Set([...used, ...FIRST[role], ...cards.map(card => card.dataset.openModule)])].map(id => cards.find(card => card.dataset.openModule === id)).filter(Boolean).slice(0, UI.isPad() ? 12 : 4);
    const all = button('home-link', () => go('modules'));
    all.append(say('全部', 'All'), icon('next'));
    if (wanted.length) parts.push(tiles(used.length ? say('最近使用', 'Recently used') : say('常用', 'Suggested'), wanted, all));
    return parts;
  }

  function modules(panel) {
    const cards = cardsOf(panel), parts = [], left = new Set(cards);
    const add = (name, some) => { if (some.length) { some.forEach(card => left.delete(card)); parts.push(tiles(name, some)); } };
    for (const { zh, en, ids } of UI.nav.groups(role)) add(say(zh, en), ids.map(id => cards.find(card => card.dataset.openModule === id)).filter(Boolean));
    add(say('其他', 'More'), [...left]);
    for (const part of parts) { part.classList.add('is-small'); part.classList.toggle('is-packed', role === 'teacher'); part.style.setProperty('--n', Math.min(6, part.querySelectorAll('.module-card').length)); }
    return [bar(say('模組', 'Modules')), ...parts];
  }

  // ---------------------------------------------------------------- what the server answers
  // The page asks and draws; these answers also tell the app whether a list is on its way,
  // could not be fetched, or belongs to another school year than the one chosen.
  let request = (...args) => window.fetch(...args), hear = null, imported = null, turn = 0;
  const pupils = { state: '', year: '' };
  const watch = {
    '/api/stats/teacher/all-users': async (send, url) => {
      const mine = ++turn, done = state => { if (mine === turn) { pupils.state = state; if (state === 'failed') people?.(); } };
      pupils.state = 'wait';
      try {
        const reply = await send(), data = reply.ok ? await reply.clone().json().catch(() => null) : null;
        if (data?.success) pupils.year = data.academicYear || new URL(url, location.href).searchParams.get('academicYear') || data.currentAcademicYear;
        done(data?.success ? 'ok' : 'failed');
        return reply;
      } catch (error) { done('failed'); throw error; }
    },
    '/api/auth/register-student': async send => { const reply = await send(); if ((await answer(reply))?.success) form?.close(); return reply; },
    '/api/auth/register-students-batch': async (send, url, options) => {
      let rows = [];
      try { rows = JSON.parse(options.body).students; } catch { /* the server will say */ }
      const wrong = rows.filter(row => row.className && !CLASSES.includes(row.className));
      if (wrong.length && !await UI.ask({ title: say('有些班級不正確', 'Some classes are not known'), yes: say('照樣匯入', 'Import anyway'), no: say('不匯入', 'Do not import'),
        text: say(`${rowsOf(wrong)}的班級不是 P1 至 P6，匯入後這 ${wrong.length} 位學生會列入「未分班」。`, `${rowsOf(wrong)}: the class is not P1 to P6. ${wrong.length > 1 ? 'These pupils' : 'This pupil'} would be listed without a class.`) })) throw new Error(say('沒有匯入。請修改檔案，再選擇一次。', 'Nothing was imported. Correct the file and choose it again.'));
      const reply = await send(), data = await answer(reply);
      if (reply.ok && data?.success) { imported = data; hear = result; form?.close(); }
      return reply;
    },
    '/api/auth/upgrade-students': async send => { const reply = await send(); year.done = Boolean((await answer(reply))?.success); return reply; },
  };
  const answer = reply => reply.clone().json().catch(() => null);
  const rowsOf = rows => { const some = rows.slice(0, 6).map(row => row.rowNumber); return say(`第 ${some.join('、')} 行${rows.length > 6 ? '等' : ''}`, `Row ${some.join(', ')}${rows.length > 6 ? ' and more' : ''}`); };
  function listen() {
    const put = () => {
      const fetch = window.fetch;
      request = fetch.bind(window);
      window.fetch = function (input, options) {
        const url = typeof input === 'string' ? input : input?.url || String(input), send = () => fetch.call(this === undefined ? window : this, input, options);
        const seen = watch[url.split('?')[0]];
        return seen ? seen(send, url, options) : send();
      };
      // Above shared/loading.js, which keeps news about the connection to itself.
      const alert = window.alert;
      window.alert = text => { if (hear) hear(String(text)); else alert.call(window, text); };
    };
    document.readyState === 'complete' ? put() : document.addEventListener('DOMContentLoaded', put, { once: true });
  }

  // ---------------------------------------------------------------- what is typed and not yet saved
  // The page writes what is saved into its fields (value, selected). Only the term dates are
  // different: they are drawn from what was typed, so what the server has is remembered here.
  let termsKept = null;
  const termFields = () => [...document.querySelectorAll('#homeworkTermForm :is(input, select)')];
  watch['/api/homework/term-settings'] = async send => { const reply = await send(); if (reply.ok) termsKept = null; return reply; };
  const typedIn = field => field.type === 'file' ? field.files.length > 0 : field.type === 'checkbox' ? field.checked !== field.defaultChecked
    : field.tagName === 'SELECT' ? field.selectedIndex !== Math.max(0, [...field.options].findIndex(option => option.defaultSelected)) : field.value !== field.defaultValue;
  const FIELDS = {
    form: ['#addStudentForm, #addTeacherForm, .batch-import-card', () => say('新增的資料還未儲存。', 'What you filled in is not saved yet.')],
    password: [':is(.student-password-form, .teacher-password-form):not([hidden])', () => say('新密碼還未儲存。', 'The new password is not saved yet.')],
    subjects: ['.subject-teacher-list', () => say('科任老師的更改還未儲存。', 'The change of subject teachers is not saved yet.')],
    settings: ['#settingsForm', () => say('設定的更改還未儲存。', 'The change of settings is not saved yet.')],
  };
  function unsaved() {
    for (const [key, [find, reason]] of Object.entries(FIELDS)) {
      // On a phone the forms are only used in a sheet, and the language is kept as soon as it is chosen.
      const parts = UI.isPhone() && key === 'settings' ? [] : [...document.querySelectorAll(find)].filter(part => !UI.isPhone() || !part.closest('.home-rest'));
      UI.guard(key, parts.some(part => [...part.querySelectorAll('input, select')].some(typedIn)) && reason());
    }
    const terms = termFields();
    if (terms.length) termsKept ||= terms.map(field => field.value);
    UI.guard('terms', terms.some((field, i) => field.value !== termsKept[i]) && say('學段與獎勵的更改還未儲存。', 'The change of terms and rewards is not saved yet.'));
    UI.guard('year', year.state === 'busy' && !year.left && say('學年升級仍在進行。離開後，請再回來查看結果。', 'The school year is being upgraded. If you leave, come back to see the result.'));
  }
  for (const type of ['input', 'change']) document.addEventListener(type, () => setTimeout(unsaved));
  addEventListener('app-discard', () => {
    year.left = year.state === 'busy'; // told once
    const terms = termFields();
    if (termsKept && terms.length) { terms.forEach((field, i) => { field.value = termsKept[i]; }); terms[0].dispatchEvent(new Event('input', { bubbles: true })); }
    for (const field of document.querySelectorAll('.subject-teacher-list select')) field.selectedIndex = Math.max(0, [...field.options].findIndex(option => option.defaultSelected));
  });

  // ---------------------------------------------------------------- questions before what cannot be undone
  const inform = {
    '#endSessionBtn': () => ({ title: say('結束白板課堂？', 'End the whiteboard class?'), text: say('學生會即時離開，不能再加入這一堂。', 'Pupils leave at once and cannot join this class again.'), yes: say('結束課堂', 'End class') }),
    '.delete-student-btn': node => {
      const line = node.closest('.management-student-row, .teacher-account-row'), teacher = line?.matches('.teacher-account-row'), name = clean(line?.querySelector('strong')?.textContent), id = node.dataset.id;
      return { title: say(`永久刪除「${name || id}」？`, `Delete ${name || id} for good?`), yes: teacher ? say('永久刪除老師帳戶', 'Delete this teacher account') : say('永久刪除學生帳戶', 'Delete this pupil account'),
        text: teacher ? say(`帳號 ${id}。刪除後不能登入，也無法復原。`, `ID ${id}. The account can no longer sign in. This cannot be undone.`)
          : say(`學號 ${id}。帳戶、練習記錄和寵物會一併刪除，無法復原。如學生只是畢業，可把班級改為「已畢業」，記錄便會保留。`, `ID ${id}. The account, its practice records and its pet are deleted and cannot be brought back. For a pupil who has only left school, set the class to Graduated instead; the records are then kept.`) };
    },
  };
  for (const [find, words] of Object.entries(inform)) UI.sure(find, words);
  // The website's own button for the new school year, as shown on an iPad.
  document.addEventListener('click', event => {
    if (!event.isTrusted || !(event.target instanceof Element) || !event.target.closest('#upgradeStudentsBtn')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    openYear();
    const { body } = UI.openSheet(say('學年升級', 'New school year'), { done: say('取消', 'Cancel') }), place = make('div', 'home-year');
    body.append(place);
    drawYear(place);
  }, true);

  // ---------------------------------------------------------------- the new school year
  const CLASSES = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'Graduated'];
  const year = { facts: null, state: '', said: '', done: false };
  const nextOf = name => { const start = Number(String(name).slice(0, 4)); return start ? `${start + 1}-${String(start + 2).slice(-2)}` : ''; };
  async function yearFacts() {
    const reply = await request('/api/stats/teacher/all-users', { credentials: 'include' }), data = reply.ok ? await reply.json() : null;
    if (!data?.success || !nextOf(data.currentAcademicYear)) throw new Error('No school year');
    const all = data.students.filter(user => user.role !== 'teacher'), count = {};
    for (const user of all) { const name = CLASSES.includes(user.className) ? user.className : ''; count[name] = (count[name] || 0) + 1; }
    return { now: data.currentAcademicYear, next: nextOf(data.currentAcademicYear), count, moving: CLASSES.slice(0, 6).reduce((sum, name) => sum + (count[name] || 0), 0) };
  }
  function openYear() { if (year.state !== 'busy' && year.state !== 'unsure') { Object.assign(year, { state: '', said: '' }); void readYear(); } }
  async function readYear() {
    year.state = 'wait'; year.facts = null; drawYear();
    try { year.facts = await yearFacts(); year.state = 'ready'; } catch { year.state = 'failed'; }
    drawYear();
  }
  /** Where the answer to an upgrade was lost: look at what the server has now, before anyone presses again. */
  async function checkYear() {
    const wanted = year.facts.next;
    year.state = 'unsure'; year.said = say('正在檢查結果…', 'Checking the result…'); drawYear();
    try {
      const facts = await yearFacts();
      if (facts.now === wanted) { yearDone(say(`已升級到 ${wanted} 學年`, `Now in school year ${wanted}`)); press('#adminBtn'); return; }
      Object.assign(year, { facts, state: 'ready', said: say(`沒有升級，現時仍是 ${facts.now} 學年。可以再試一次。`, `Nothing was changed; it is still ${facts.now}. You can try again.`) });
    } catch { year.said = say('連線中斷，未能確定是否已經升級。請先檢查結果，不要重複升級。', 'The connection was lost, so it is not certain whether the upgrade was done. Check the result first; do not upgrade twice.'); }
    drawYear();
  }
  function yearDone(text) {
    Object.assign(year, { state: '', said: '', facts: null });
    document.querySelector('dialog[open] .home-year')?.closest('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
    UI.toast(text);
    if (UI.isPhone() && pane === 'year') leave();
  }
  async function upgradeYear() {
    const { now, next, moving } = year.facts;
    if (!await UI.ask({ title: say(`升級到 ${next} 學年？`, `Move to school year ${next}?`), text: say(`${moving} 位學生會由 ${now} 學年一次過升級。完成後無法復原。`, `${moving} pupils move up from ${now} at once. This cannot be undone.`), yes: say(`升級到 ${next} 學年`, `Move to ${next}`), danger: true })) return;
    const node = document.querySelector('#app #upgradeStudentsBtn');
    if (!node || year.state !== 'ready') return;
    Object.assign(year, { state: 'busy', said: '', done: false, left: false });
    drawYear();
    // The page says how it went with alert().
    hear = text => { hear = null; if (year.done) yearDone(text); else void checkYear(); };
    const own = window.confirm;
    window.confirm = () => true;
    try { node.click(); } finally { window.confirm = own; }
  }
  function drawYear(only) {
    for (const place of only ? [only] : document.querySelectorAll('.home-year')) {
      const { facts, state, said } = year;
      if (!facts) { place.replaceChildren(state === 'failed' ? failed(say('未能載入學年資料', 'The school year could not be loaded'), () => void readYear()) : loading(say('正在載入學年資料…', 'Loading the school year…'))); continue; }
      const turnover = make('div', 'home-year-turn'), names = { Graduated: say('已畢業', 'Graduated'), '': say('未分班', 'No class') };
      for (const [name, words] of [[facts.now, say('現時學年', 'Now')], [facts.next, say('升級後', 'After')]]) { const part = make('div'); part.append(make('small', '', words), make('strong', '', name)); turnover.append(part); }
      turnover.children[0].after(icon('next'));
      const people = n => say(`${n} 位`, `${n}`);
      const lines = CLASSES.slice(0, 6).filter(name => facts.count[name]).map(name => row({ text: `${name} → ${name === 'P6' ? names.Graduated : 'P' + (Number(name[1]) + 1)}`, value: people(facts.count[name]) }));
      for (const name of ['', 'Graduated']) if (facts.count[name]) lines.push(row({ text: names[name] + say('（不變）', ' (no change)'), value: people(facts.count[name]) }));
      const parts = [turnover, list(say(`${facts.moving} 位學生會升班`, `${facts.moving} pupils move up`), lines, say('班號和中英數分組會保留。舊學年的名單之後仍可在「學生」查閱。', 'Class numbers and subject groups stay. The lists of past years can still be read under Pupils.'))];
      const start = Number(facts.next.slice(0, 4)), early = new Date() < new Date(start, 5, 1), warn = make('div', 'home-warning');
      warn.append(icon('warning'), make('p', '', say('全校學生會一次過升班，完成後無法復原。', 'The whole school moves up at once. This cannot be undone.')));
      let tick = null;
      if (early) {
        warn.append(make('p', '', say(`${facts.next} 學年在 ${start} 年 9 月才開始，現在升級會太早。`, `School year ${facts.next} only starts in September ${start}; it is too early now.`)));
        const line = make('label', 'home-tick', say('我仍然要現在升級', 'Upgrade now all the same'));
        tick = make('input'); tick.type = 'checkbox'; line.prepend(tick); warn.append(line);
      }
      const act = button('app-button is-danger', () => state === 'unsure' ? void checkYear() : void upgradeYear());
      act.textContent = state === 'busy' ? say('正在升級…', 'Moving up…') : state === 'unsure' ? say('檢查結果', 'Check the result') : say(`升級到 ${facts.next} 學年`, `Move to ${facts.next}`);
      const ready = () => { act.disabled = state === 'busy' || state === 'ready' && Boolean(tick && !tick.checked); };
      tick?.addEventListener('change', ready);
      ready();
      if (state === 'unsure') act.className = 'app-button is-main';
      const end = make('div', 'home-year-end');
      if (said) { const note = make('p', 'home-error', said); note.setAttribute('role', 'alert'); parts.unshift(note); }
      end.setAttribute('data-app-dock', '');
      end.append(act);
      place.replaceChildren(...parts, warn, end);
      if (said) (place.closest('.app-sheet-body') || window).scrollTo({ top: 0 });
    }
  }

  // ---------------------------------------------------------------- one person: details, password, delete
  const value = (node, field) => clean(node.querySelector(`[data-field="${field}"]`)?.value);
  const idOf = node => clean(node.querySelector('strong + span')?.textContent);
  const rename = (label, words) => { const text = [...label?.childNodes || []].find(node => node.nodeType === 3 && node.data.trim()); if (text) text.data = words; };
  /** Moves a part of the page into a sheet and puts it back when the sheet closes. */
  function borrow(dialog) {
    const moved = [];
    dialog.addEventListener('close', () => { for (const [part, parent, next] of moved.reverse()) parent?.insertBefore(part, next?.parentElement === parent ? next : null); });
    return (part, into) => { if (!part) return; moved.push([part, part.parentElement, part.nextSibling]); into.append(part); };
  }
  function openPerson(node) {
    const name = clean(node.querySelector('strong')?.textContent), { body, dialog, close } = UI.openSheet(name), take = borrow(dialog);
    body.append(make('p', 'home-person-id', say('帳號 ', 'ID ') + idOf(node)));
    const details = node.querySelector('.student-edit-fields');
    for (const option of details?.querySelectorAll('option[value="Graduated"]') || []) option.textContent = say('已畢業', 'Graduated');
    for (const [field, words] of [['chineseGroup', say('中文分組', 'Chinese group')], ['englishGroup', say('英文分組', 'English group')], ['mathGroup', say('數學分組', 'Maths group')]]) rename(details?.querySelector(`[data-field="${field}"]`)?.closest('label'), words);
    if (details) {
      const part = make('div', 'home-fields');
      take(details, part);
      body.append(part);
      // A class number such as 0 or 120 is not sent.
      part.addEventListener('change', event => { if (event.target.checkValidity()) return; event.stopPropagation(); }, true);
    }
    const toggle = node.querySelector('.student-password-toggle, .teacher-password-toggle'), remove = node.querySelector('.delete-student-btn'), acts = [];
    if (toggle) acts.push(row({ art: 'key', text: clean(toggle.textContent), act: () => openPassword(node, toggle, name) }));
    if (remove) acts.push(row({ art: 'trash', text: say('刪除帳戶', 'Delete account'), danger: true, act: () => void UI.confirmed(remove, inform['.delete-student-btn'](remove)) }));
    if (acts.length) body.append(list('', acts));
    person = { id: idOf(node), close };
    dialog.addEventListener('close', () => { person = null; people?.(); });
  }
  function openPassword(node, toggle, name) {
    const fields = node.querySelector('.student-password-form, .teacher-password-form'), message = node.querySelector('.student-password-message, .teacher-password-message');
    if (!fields || !message) return;
    const { body, dialog, close } = UI.openSheet(clean(toggle.textContent), { done: say('取消', 'Cancel'), guard: 'password' }), take = borrow(dialog), part = make('div', 'home-password');
    body.append(make('p', 'home-person-id', `${name} · ${idOf(node)}`), part);
    take(fields, part);
    fields.classList.add('home-ends');
    take(message, fields);
    fields.lastElementChild.previousElementSibling.before(message); // above the button
    message.classList.add('home-error');
    if (fields.hidden) toggle.click();
    // The page says how it went; it hides the form when the new password is kept.
    const seen = new MutationObserver(() => {
      if (message.hidden || message.classList.contains('is-error')) return;
      seen.disconnect();
      close();
      UI.toast(clean(message.textContent));
      message.hidden = true;
    });
    seen.observe(message, { attributes: true, childList: true });
    dialog.addEventListener('close', () => { seen.disconnect(); if (!fields.hidden) fields.querySelector('.student-password-cancel, .teacher-password-cancel')?.click(); });
  }
  function personRow(node, note) {
    const name = clean(node.querySelector('strong')?.textContent), line = button('home-row', () => openPerson(node)), words = make('span', 'home-row-text', name);
    words.append(make('small', '', note));
    line.append(avatar(name), words, icon('next'));
    return line;
  }

  // ---------------------------------------------------------------- the page's own forms, in a sheet
  /** The message and the button of a form stay in view at the end of the sheet. */
  function ending(node, error, act) {
    const end = make('div', 'home-form-end');
    if (error) { error.classList.add('home-error'); error.setAttribute('role', 'alert'); end.append(error); node.addEventListener('input', () => { error.style.display = 'none'; }); }
    end.append(act);
    node.append(end);
  }
  /** Typed words become a choice. The page reads the field by its id, whatever kind it is. */
  function choice(field, options) {
    if (!field) return;
    const select = make('select');
    select.id = field.id;
    for (const [value, words] of options) { const option = make('option', '', words); option.value = value; select.append(option); }
    field.replaceWith(select);
  }
  function arrangeAdd(node, prefix) {
    const at = name => node.querySelector(`#new${prefix}${name}`), label = name => at(name)?.closest('label');
    rename(label('Id'), prefix === 'Teacher' ? say('教師號', 'Teacher ID') : say('學號', 'Pupil ID'));
    rename(label('Pw'), say('初始密碼', 'First password'));
    const id = at('Id');
    Object.assign(id, { autocapitalize: 'characters', spellcheck: false });
    id.setAttribute('autocorrect', 'off');
    const grid = node.querySelector('.student-fields-grid');
    if (grid) {
      const groups = [['', say('未設定', 'Not set')], ['A組', say('A組', 'Group A')], ['B組', say('B組', 'Group B')]];
      choice(at('Class'), [['', say('未分班', 'No class')], ...CLASSES.slice(0, 6).map(name => [name, name])]);
      for (const [name, words] of [['Chi', say('中文分組', 'Chinese group')], ['Eng', say('英文分組', 'English group')], ['Math', say('數學分組', 'Maths group')]]) { choice(at(name), groups); rename(label(name), words); }
      const part = make('div', 'home-fields');
      grid.className = 'student-edit-fields';
      grid.replaceWith(part);
      part.append(grid);
      label('Pw').after(part);
      at('ClassNo').placeholder = say('未設定', 'Not set');
    }
    ending(node, node.querySelector(`#add${prefix}Error`), node.querySelector(`#add${prefix}Btn`));
  }
  function arrangeExcel(node) {
    const file = node.querySelector('#studentExcelInput'), act = node.querySelector('#importStudentsBtn'), message = node.querySelector('#batchImportMessage'), table = node.querySelector('#batchImportPreview');
    const cover = make('span', 'home-file'), words = make('span'), note = make('p', 'home-result'), rows = make('div', 'home-preview'), idle = say('匯入學生', 'Import');
    cover.append(icon('file'), words);
    file.before(cover);
    message.before(note);
    table.after(rows);
    ending(node, null, act);
    act.classList.remove('secondary-action');
    const draw = () => {
      const chosen = file.files?.[0]?.name, bad = message.classList.contains('error'), shown = !table.hidden && table.querySelectorAll('tbody tr').length, busy = shown && act.disabled && !bad;
      const count = Number(/\d+/.exec(clean(message.textContent))?.[0]) || shown;
      words.replaceChildren(...chosen ? [make('strong', '', chosen), make('small', '', say('按這裏選擇另一個檔案', 'Press to choose another file'))] : [say('選擇 Excel 或 CSV 檔案', 'Choose an Excel or CSV file')]);
      cover.classList.toggle('is-chosen', Boolean(chosen));
      if (!busy && shown && !bad) total = count;
      act.textContent = busy ? say('正在匯入…', 'Importing…') : shown ? say(`匯入 ${total} 位學生`, `Import ${total} pupil${total > 1 ? 's' : ''}`) : idle;
      note.hidden = message.hidden;
      note.className = 'home-result' + (bad ? ' home-error' : shown && !busy ? ' is-good' : '');
      note.textContent = bad || busy || !shown ? clean(message.textContent) : say(`已讀取 ${total} 位學生。請先核對下面的資料。`, `${total} pupil${total > 1 ? 's' : ''} read. Check the list below first.`);
      const names = [...table.querySelectorAll('tbody tr')].map(tr => [...tr.cells].map(cell => clean(cell.textContent)));
      rows.replaceChildren(...names.map(([no, id, name, className, classNo, ...groups]) => {
        const line = make('div', 'home-preview-row'), text = make('div'), known = !className || CLASSES.includes(className);
        text.append(make('strong', '', name || say('沒有姓名', 'No name')), make('small', '', [id || say('沒有學號', 'No ID'), classNo && say(classNo + ' 號', 'No. ' + classNo), groups.some(Boolean) && ['中', '英', '數'].map((subject, i) => groups[i] && say(subject, ['Chi ', 'Eng ', 'Maths '][i]) + groups[i]).filter(Boolean).join(' ')].filter(Boolean).join(' · ')));
        const kind = make('span', known ? '' : 'is-wrong', known ? className || say('未分班', 'No class') : say(`沒有「${className}」班`, `No class “${className}”`));
        line.append(make('small', 'home-preview-no', say(`第 ${no} 行`, `Row ${no}`)), text, kind);
        return line;
      }));
      if (shown && total > shown) rows.append(make('p', 'home-list-note', say(`只顯示首 ${shown} 位，匯入時會包括全部 ${total} 位。`, `Only the first ${shown} are shown; all ${total} are imported.`)));
    };
    let total = 0;
    const seen = new MutationObserver(draw);
    seen.observe(message, { attributes: true, childList: true, characterData: true, subtree: true });
    seen.observe(table, { attributes: true, childList: true });
    seen.observe(act, { attributes: true, attributeFilter: ['disabled'] });
    file.addEventListener('change', draw);
    draw();
  }
  /** The chosen file and its preview go with the sheet, as the fields of a form do. */
  function unpick(node) {
    const file = node.querySelector('#studentExcelInput');
    if (!file?.files.length) return;
    file.value = '';
    file.dispatchEvent(new Event('change', { bubbles: true })); // the page forgets the rows it read
    node.querySelector('#batchImportMessage').hidden = true;
  }
  /** How an import went, with the rows the server left out. */
  function result(text) {
    const data = imported;
    hear = imported = null;
    const left = data?.skipped || [], { body } = UI.openSheet(say('匯入結果', 'Import result'));
    body.append(make('p', 'home-result is-good', data?.message || text));
    if (left.length) body.append(list(say(`${left.length} 行沒有匯入`, `${left.length} row${left.length > 1 ? 's' : ''} not imported`), left.map(item => row({ text: say(`第 ${item.rowNumber} 行`, `Row ${item.rowNumber}`), note: item.reason })), say('修改檔案後可以再匯入一次，已有的學生不會重複。', 'Correct the file and import it again; pupils who are already there are not doubled.')));
  }
  const FORMS = {
    pupil: { at: '#addStudentForm', title: () => say('新增學生', 'Add a pupil'), arrange: node => arrangeAdd(node, 'Student') },
    excel: { at: '.batch-import-card', title: () => say('由 Excel 匯入', 'Import from Excel'), arrange: arrangeExcel },
    teacher: { at: '#addTeacherForm', title: () => say('新增老師', 'Add a teacher'), arrange: node => arrangeAdd(node, 'Teacher') },
  };
  // The page may draw itself again while the form is open, for example when the list of pupils
  // arrives. The form in the sheet stays, with what was typed; the page's new copy waits
  // outside the page, because its fields have the same names and would be read instead.
  // While a form is on its way to the server, presses in it do nothing: a second tap on the
  // button would land on whatever has moved under the finger. 取消 still works.
  let sent = null;
  document.addEventListener('submit', event => { if (event.target.closest?.('.home-form')) { sent = event.submitter || event.target.querySelector('[type="submit"]'); UI.settle(); } }, true);
  addEventListener('click', event => {
    if (sent && !(sent.disabled && sent.isConnected)) sent = null;
    if (!sent || !(event.target instanceof Element) || !event.target.closest('.home-form')) return;
    event.preventDefault(); event.stopImmediatePropagation();
  }, true);
  function openForm(kind) {
    const { at, title, arrange } = FORMS[kind], find = () => app.querySelector(at), node = find();
    if (!node || form) return;
    const { body, dialog, close } = UI.openSheet(title(), { done: say('取消', 'Cancel'), guard: 'form' });
    let place = document.createComment(''), spare = node;
    if (!node.hasAttribute('data-home')) { node.setAttribute('data-home', ''); arrange(node); }
    node.replaceWith(place);
    body.classList.add('home-form');
    body.append(node);
    form = { close, redrawn() {
      const fresh = find();
      if (!fresh) { close(); return; }
      place = document.createComment('');
      spare = fresh;
      fresh.replaceWith(place);
    } };
    dialog.addEventListener('close', () => { form = null; sent = null; UI.settle(); if (place.isConnected) place.replaceWith(spare); else spare.remove(); if (node.matches('form')) node.reset(); else unpick(node); UI.guard('form', ''); });
  }

  // ---------------------------------------------------------------- pupils
  /** Stands where a list will be: on its way, or could not be fetched. */
  function waitFor(words, title, act) {
    const part = make('div'), draw = () => part.replaceChildren(pupils.state === 'failed' || offline() ? failed(title, act) : loading(words));
    draw();
    const before = people;
    people = () => { before?.(); if (part.isConnected) draw(); };
    return part;
  }
  for (const type of ['online', 'offline']) addEventListener(type, () => { if (app && UI.isPhone()) people?.(); });
  const notLoaded = () => say('未能載入學生名單', 'The pupils could not be loaded');
  function tabletPupils(panel) {
    tabletFile(panel);
    const show = () => {
      const chosen = panel.querySelector('#studentAcademicYear')?.value, old = panel.querySelector('.home-tablet-note'), table = panel.querySelector('.student-table');
      const rows = table?.querySelector('.management-student-row'), other = rows && chosen !== pupils.year;
      const wrong = pupils.state === 'failed' || offline() && pupils.state === 'wait', needed = other || wrong || !rows && pupils.state === 'wait';
      table?.toggleAttribute('hidden', Boolean(other || needed && !rows));
      old?.remove();
      if (needed && table) { const note = make('div', 'home-tablet-note'); note.append(wrong ? failed(notLoaded(), () => go('students')) : loading(say('正在載入學生名單…', 'Loading pupils…'))); table.before(note); }
    };
    people = show;
    show();
  }
  /** The browser's own file button speaks the phone's language: the app's stands over it. */
  function tabletFile(panel) {
    const label = panel.querySelector('.file-picker'), input = label?.querySelector('input[type="file"]');
    if (!input || label.querySelector('.home-file-name')) return;
    const words = make('span', 'home-file-name'), show = () => { words.textContent = input.files?.[0]?.name || say('選擇 Excel 或 CSV 檔案', 'Choose an Excel or CSV file'); };
    show();
    input.addEventListener('change', show);
    input.after(words);
  }
  function students(panel) {
    if (!panel.querySelector('#studentAcademicYear')) return null; // on its way, or not reached
    const rows = [...panel.querySelectorAll('.management-student-row')], choice = panel.querySelector('#studentAcademicYear');
    const add = panel.querySelector('#addStudentForm'), excel = panel.querySelector('.batch-import-card'), yearName = clean(choice?.selectedOptions[0]?.textContent);
    const acts = [];
    if (add && choice?.options.length > 1) acts.push(barButton('calendar', say('查看其他學年', 'See another school year'), () => UI.pick(choice)));
    if (add || excel) acts.push(barButton('plus', say('新增學生', 'Add pupils'), () => UI.menu(say('新增學生', 'Add pupils'), [
      add && { icon: 'plus', text: say('新增一位學生', 'Add a pupil'), act: () => openForm('pupil') },
      excel && { icon: 'upload', text: say('由 Excel 匯入', 'Import from Excel'), note: say('一次新增或更新多位學生', 'Add or update many pupils at once'), act: () => openForm('excel') },
    ])));
    choice?.setAttribute('aria-label', say('學年', 'School year'));
    const parts = [bar(say('學生', 'Pupils'), { action: acts })];
    if (!add && choice?.value) parts.push(list('', [row({ art: 'calendar', tint: 'amber', text: yearName, note: say('舊學年的資料只供查閱', 'Past years are read-only'), act: () => UI.pick(choice) })]));
    const tools = make('div', 'home-tools'), found = make('div', 'home-people'), field = make('input', 'home-search'), classes = [...new Set(rows.map(node => value(node, 'className')))].sort((a, b) => (a || '~').localeCompare(b || '~'));
    Object.assign(field, { type: 'search', enterKeyHint: 'search', placeholder: say('搜尋姓名或學號', 'Search name or ID'), autocomplete: 'off', value: search });
    field.setAttribute('aria-label', field.placeholder);
    const chips = make('div', 'app-segments is-chips');
    chips.setAttribute('role', 'radiogroup');
    chips.setAttribute('aria-label', say('班級', 'Class'));
    if (rows.length && group && !classes.includes(group)) group = '';
    const nameOf = className => className === 'Graduated' ? say('已畢業', 'Graduated') : className || say('未分班', 'No class');
    const retry = () => go('students');
    const draw = () => {
      // Pupils of another year than the one chosen are never shown under its name.
      const right = !choice?.value || !pupils.year || choice.value === pupils.year, stuck = pupils.state === 'failed' || offline() && pupils.state === 'wait';
      tools.hidden = !rows.length || !right;
      if (tools.hidden) {
        found.replaceChildren(stuck ? failed(notLoaded(), retry) : pupils.state === 'ok' && right
          ? blank({ art: 'people', title: say('未有學生', 'No pupils yet'), text: add ? say('按右上角的加號新增。', 'Use the plus at the top to add one.') : say('這個學年沒有記錄。', 'There are no records for this year.') })
          : loading(say('正在載入學生名單…', 'Loading pupils…')));
        return;
      }
      const wanted = search.trim().toLowerCase(), some = [];
      if (stuck) some.push(list('', [row({ art: 'warning', tint: 'amber', text: say('未能更新名單', 'The list could not be updated'), note: say('下面是上次載入的資料。按這裏再試一次。', 'Below is what was loaded before. Press here to try again.'), act: retry })]));
      const before = some.length;
      for (const chip of chips.children) chip.setAttribute('aria-checked', String(chip.dataset.group === group));
      for (const className of classes) {
        if (group && className !== group) continue;
        const members = rows.filter(node => value(node, 'className') === className && (!wanted || clean(node.querySelector('strong')?.textContent + ' ' + idOf(node)).toLowerCase().includes(wanted)))
          .sort((a, b) => (Number(value(a, 'classNo')) || 999) - (Number(value(b, 'classNo')) || 999));
        if (members.length) some.push(list(`${nameOf(className)} · ${say(members.length + ' 人', members.length + (members.length > 1 ? ' pupils' : ' pupil'))}`, members.map(node => {
          const no = value(node, 'classNo');
          return personRow(node, [no && say(no + ' 號', 'No. ' + no), idOf(node)].filter(Boolean).join(' · '));
        })));
      }
      if (some.length === before) some.push(blank({ art: 'search', text: say('找不到學生。', 'No pupil found.') }));
      found.replaceChildren(...some);
    };
    if (classes.length > 1) for (const className of ['', ...classes.filter(Boolean)]) {
      const chip = button('app-segment', () => { group = className; draw(); });
      chip.textContent = className ? nameOf(className) : say('全部', 'All');
      chip.dataset.group = className;
      chip.setAttribute('role', 'radio');
      chips.append(chip);
    }
    field.addEventListener('input', () => { search = field.value; draw(); });
    tools.append(field);
    if (chips.children.length) tools.append(chips);
    people = draw;
    draw();
    return [...parts, tools, found];
  }

  // ---------------------------------------------------------------- settings
  /** The volume control (shared/sound.js) keeps the settings; the app shows them as rows. */
  function sound(control) {
    // It draws itself again when it is moved, so its parts are looked up each time they are used.
    const at = selector => control?.shadowRoot?.querySelector(selector), keys = [...control?.shadowRoot?.querySelectorAll('input[data-key]') || []].map(range => range.dataset.key);
    const rangeOf = key => at(`input[data-key="${key}"]`), mute = () => at('header button'), preset = () => at('select');
    if (!mute() || !keys.length || !preset()) return control ? [control] : [];
    const names = [say('總音量', 'Overall'), say('背景音樂', 'Music'), say('互動音效', 'Sound effects'), say('環境聲音', 'Background sounds')];
    const slider = (key, name) => {
      const line = make('label', 'home-slider', name), copy = make('input'), number = make('output');
      Object.assign(copy, { type: 'range', min: 0, max: 100 });
      copy.setAttribute('aria-label', name);
      const show = () => { const range = rangeOf(key); if (!range) return; copy.value = range.value; number.value = range.value + '%'; copy.style.setProperty('--at', range.value + '%'); };
      copy.addEventListener('input', () => { const range = rangeOf(key); if (!range) return; range.value = copy.value; range.oninput?.(); show(); });
      line.append(number, copy);
      show();
      return { line, show };
    };
    const flip = (name, isOn, press) => {
      const node = make('input', 'home-switch'), draw = () => { node.checked = isOn(); };
      node.type = 'checkbox';
      node.setAttribute('role', 'switch');
      node.setAttribute('aria-label', name);
      node.addEventListener('change', () => { press(); draw(); });
      const follow = () => { if (node.isConnected) draw(); else removeEventListener('buio-mix', follow); };
      addEventListener('buio-mix', follow);
      draw();
      return node;
    };
    // The two tunes a user may switch on: at home and while a game waits for players.
    const tunes = [...control.shadowRoot.querySelectorAll('buio-music')].map(node => {
      const track = node.getAttribute('track'), press = () => at(`buio-music[track="${track}"]`)?.shadowRoot?.querySelector('button'), name = track === 'school' ? say('首頁音樂', 'Home music') : say('遊戲等候音樂', 'Game lobby music');
      return press() && row({ art: 'music', text: name, control: flip(name, () => press()?.getAttribute('aria-pressed') === 'true', () => press()?.click()) });
    }).filter(Boolean);
    const toggle = make('input', 'home-switch'), volume = slider(keys[0], names[0]);
    toggle.type = 'checkbox';
    toggle.setAttribute('role', 'switch');
    toggle.setAttribute('aria-label', say('聲音', 'Sound'));
    const show = () => { toggle.checked = mute()?.getAttribute('aria-pressed') !== 'true'; volume.show(); };
    toggle.addEventListener('change', () => { mute()?.click(); show(); });
    const refresh = () => { if (toggle.isConnected) show(); else removeEventListener('buio-mix', refresh); };
    addEventListener('buio-mix', refresh);
    show();
    const more = () => {
      const { body } = UI.openSheet(say('個別音量', 'Volume of each')), all = keys.map((key, i) => slider(key, names[i] || key));
      const box = make('div', 'home-list-box'), hear = button('app-button is-plain', () => at('#test')?.click()), kinds = make('div', 'app-segments');
      // The first, "custom", is there while it is what the ranges say.
      const draw = () => { [...kinds.children].forEach((node, i) => { node.setAttribute('aria-checked', String(preset()?.selectedIndex === i)); if (!i) node.hidden = preset()?.selectedIndex !== 0; }); all.forEach(item => item.show()); };
      kinds.setAttribute('role', 'radiogroup');
      kinds.setAttribute('aria-label', say('聲音模式', 'Sound preset'));
      [...preset().options].forEach((option, i) => {
        const kind = button('app-segment', () => { const list = preset(); if (!list || !i) return; list.selectedIndex = i; list.onchange?.(); draw(); });
        kind.textContent = clean(option.textContent).replace('家中學習', '家中');
        kind.setAttribute('role', 'radio');
        kinds.append(kind);
      });
      box.append(...all.map(item => item.line));
      box.addEventListener('input', draw);
      const follow = () => { if (box.isConnected) draw(); else removeEventListener('buio-mix', follow); };
      addEventListener('buio-mix', follow);
      hear.textContent = say('試聽', 'Play a sound');
      body.classList.add('home-sound');
      body.append(kinds, box, hear, make('p', 'home-list-note', say('只影響這部裝置。教學語音不受影響。', 'For this device only. Teaching voices are not affected.')));
      draw();
    };
    return [row({ art: 'sound', text: say('聲音', 'Sound'), control: toggle }), volume.line, ...tunes, row({ art: 'bars', text: say('個別音量', 'Volume of each'), act: more })];
  }
  /** Also shown under the website's own settings on an iPad. */
  const about = () => list(say('關於', 'About'), [
    typeof window.BuiOMobile?.openSettings === 'function' && row({ art: 'gear', tint: 'plain', text: say('提示及 App 設定', 'Reminders and app settings'), act: () => window.BuiOMobile.openSettings() }),
    row({ art: 'help', tint: 'plain', text: say('支援', 'Support'), note: say('忘記密碼、使用問題、聯絡', 'Passwords, problems and contact'), act: () => open('/support') }),
    row({ art: 'shield', tint: 'plain', text: say('私隱政策', 'Privacy policy'), act: () => open('/privacy') }),
    row({ art: 'info', tint: 'plain', text: say('版本', 'Version'), value: version }),
  ]);
  /** The page draws itself in the new language only after the server has kept it. */
  async function changeLanguage(select, settingsForm) {
    const wanted = select.value, back = () => { select.value = [...select.options].find(option => option.value !== wanted)?.value || wanted; UI.refresh(); };
    if (offline()) { back(); UI.toast(say('沒有網絡連線，語言沒有更改。', 'No network connection. The language was not changed.')); return; }
    const line = select.closest('.home-language');
    line?.setAttribute('aria-busy', 'true');
    let kept = false;
    try { kept = (await request('/api/auth/language', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ language: wanted }) })).ok; } catch { /* said below */ }
    line?.removeAttribute('aria-busy');
    if (!kept) { back(); UI.toast(say('未能更改語言，請再試一次。', 'The language could not be changed. Please try again.')); return; }
    // The user has gone on to something else in the meantime: leave them there.
    if (!settingsForm?.isConnected || document.querySelector('dialog[open]')) {
      try { localStorage.setItem('buiSettings', JSON.stringify({ language: wanted })); } catch { /* the account keeps it */ }
      UI.toast(say('已更改語言，下次開啟時生效。', 'Language changed. You will see it next time.'));
      return;
    }
    languageTo = wanted;
    settingsForm.requestSubmit();
  }
  /** The page could not fetch the program of this screen. */
  const notHere = panel => /未能載入|could not load/i.test(panel.querySelector(':scope > p[role="status"]')?.textContent || '');
  // A browser remembers a program that it could not fetch, so only a new page helps. It opens
  // on the same screen again.
  const RETURN = 'buio:app:return', show = name => name === 'admin' ? press('#adminBtn') : go(name);
  let stuckOn = '';
  function again(name) {
    if (offline()) { UI.toast(noNet()); return; }
    try { sessionStorage.setItem(RETURN, name); } catch { /* it opens at home */ }
    location.reload();
  }
  addEventListener('online', () => setTimeout(() => { if (stuckOn && !offline() && !document.querySelector('dialog[open]')) again(stuckOn); }, 800));
  function settings(panel) {
    const select = panel.querySelector('#settingsForm select[name="language"]'), control = panel.querySelector('buio-sound'), me = who();
    const missing = !select && !control, stuck = missing && notHere(panel);
    if (missing && !stuck) return null;
    const account = make('section', 'home-account'), words = make('div');
    words.append(make('strong', '', me.name || me.id), make('span', '', [role === 'teacher' ? say('老師', 'Teacher') : say('學生', 'Pupil'), me.id].join(' · ')));
    account.append(avatar(me.name || me.id), words);
    const parts = [bar(say('設定', 'Settings')), account];
    if (stuck) parts.push(list('', [row({ art: 'warning', tint: 'amber', text: say('語言和聲音設定暫時未能載入', 'Language and sound could not be loaded'), note: offline() ? noNet() : say('按這裏再試一次。', 'Press here to try again.'), act: () => again('settings') })]));
    if (select) {
      const line = make('div', 'home-language');
      // Each name in its own language, whatever the page is in.
      [...select.options].forEach((option, i) => { option.textContent = ['繁體中文', 'English'][i] || option.textContent; });
      select.setAttribute('form', 'settingsForm');
      select.setAttribute('aria-label', say('語言', 'Language'));
      select.addEventListener('change', () => changeLanguage(select, panel.querySelector('#settingsForm')));
      line.append(select);
      parts.push(list(say('語言', 'Language'), [line]));
    }
    const rows = sound(control);
    if (rows.length) parts.push(list(say('聲音', 'Sound'), rows));
    if (document.querySelector('#app #adminBtn')) parts.push(list(say('學校', 'School'), [row({ art: 'school', tint: 'amber', text: say('學校管理', 'School administration'), note: say('模組、老師帳戶、學年', 'Modules, teacher accounts, school year'), act: () => { step(''); press('#adminBtn'); } })]));
    parts.push(about());
    parts.push(list('', [row({ text: say('登出', 'Sign out'), danger: true, act: async () => {
      if (await UI.ask({ title: say('要登出嗎？', 'Sign out?'), text: say('下次使用要再輸入帳號和密碼。', 'You will need your ID and password next time.'), yes: say('登出', 'Sign out'), danger: true })) press('#logoutBtn');
    } })]));
    return parts;
  }

  // ---------------------------------------------------------------- school administration
  // One row for each subject, each with a screen of its own, instead of one long page.
  // Each screen is a step in the history, so the phone's own gesture goes back as well.
  // Where the index stays beside its screens, the next one takes the place of the last.
  const beside = () => root.hasAttribute('data-app-two');
  const step = name => { if (beside() && name && history.state?.home === 'admin' && history.state.pane) { try { history.replaceState({ ...history.state, pane: name }, ''); } catch { /* as below */ } return; } try { history.pushState({ home: 'admin', pane: name, depth: (history.state?.depth || 0) + 1 }, ''); } catch { /* only the gesture is lost */ } };
  const showPane = name => { pane = name; UI.settle(); if (name === 'year') openYear(); const box = document.querySelector('#app .home-admin'); if (box) { box.dataset.pane = name; beginPane(box); } scrollTo({ top: 0 }); };
  const leave = () => { if (history.state?.home) history.back(); else if (pane) showPane(''); else go('settings'); };
  addEventListener('popstate', () => {
    unwinding = false;
    if (!UI.isPhone() || !role) return;
    const here = history.state?.home === 'admin';
    if (here && view !== 'admin') { if (role === 'teacher') { pane = history.state.pane || ''; press('#adminBtn'); } }
    else if (here) showPane(history.state.pane || '');
    else if (view === 'admin') go('settings');
  });
  /** The index is never alone on an iPad: its first screen stands beside it. */
  function beginPane(box) {
    const names = [...box.children].map(node => node.dataset.name).filter(Boolean), on = box.dataset.pane || names[0];
    box.dataset.beside = on;
    for (const node of box.children) node.toggleAttribute('data-beside', node.dataset.name === on);
    box.querySelectorAll('.home-row[data-pane-row]').forEach(line => line.toggleAttribute('data-on', line.dataset.paneRow === on));
  }
  // Leaving by a tab takes the steps out of the history: going back would do nothing visible.
  let unwinding = false;
  function unwind() { const depth = history.state?.home === 'admin' && history.state.depth; if (depth && !unwinding) { unwinding = true; void UI.tidy().then(() => history.go(-depth)); } }
  function admin(panel) {
    const unlock = panel.querySelector('#adminUnlockForm'), title = say('學校管理', 'School administration');
    if (unlock) {
      const part = make('section', 'home-unlock'), badge = make('span', 'home-row-art');
      badge.append(icon('lock'));
      unlock.querySelector('input').placeholder = say('管理密碼', 'Administration password');
      const open = unlock.querySelector('#adminUnlockBtn'), wrong = unlock.querySelector('#adminUnlockError');
      open?.replaceChildren(say('解鎖', 'Unlock'));
      if (wrong) { wrong.classList.add('home-error'); wrong.setAttribute('role', 'alert'); open?.before(wrong);
        new MutationObserver(() => { const plain = clean(wrong.textContent).replace(/^Admin 密碼不正確$/, '管理密碼不正確。').replace(/^無法解鎖 Admin$/, '未能解鎖，請再試一次。').replace(/^Admin 密碼/, '管理密碼').replace(/^Wrong Admin password$/, 'Wrong administration password.').replace(/^Could not unlock Admin$/, 'Could not unlock. Please try again.'); if (plain !== wrong.textContent) wrong.textContent = plain; }).observe(wrong, { childList: true }); }
      part.append(badge, make('h2', '', say('輸入管理密碼', 'Administration password')), make('p', '', say('只有學校管理員可以更改這些設定。', 'Only school administrators may change these settings.')), unlock);
      return [bar(title, { back: leave }), part];
    }
    if (!panel.querySelector('.module-access, #addTeacherForm')) return null; // still loading, or not reached
    const box = make('div', 'home-admin'), index = make('div', 'home-pane'), rows = [];
    index.dataset.name = '';
    const add = (name, words, art, tint, note, nodes, action) => {
      const part = make('div', 'home-pane');
      part.dataset.name = name;
      part.append(bar(words, { back: leave, action }), ...nodes);
      box.append(part);
      const line = row({ art, tint, text: words, note, act: () => { step(name); showPane(name); } });
      line.dataset.paneRow = name;
      rows.push(line);
      return line;
    };
    const switches = panel.querySelector('.module-access');
    if (switches) {
      const all = [...switches.querySelectorAll('input[data-module-access]')];
      const count = () => { const closed = all.filter(input => !input.checked).length; return closed ? say(`${all.length - closed} 個開放，${closed} 個收起`, `${all.length - closed} open, ${closed} closed`) : say(`${all.length} 個全部開放`, `All ${all.length} open`); };
      switches.querySelector('h3')?.remove();
      const about = switches.querySelector('p');
      if (about) about.textContent = say('收起後，老師和學生即時看不到該模組，記錄會保留。上課時請不要收起正在使用的模組。', 'A closed module disappears for everyone at once; its records are kept. Do not close one that a class is using.');
      const line = add('modules', say('模組開關', 'Module switches'), 'grid', 'teal', count(), [switches]);
      // The page writes "open" or "closed" beside a switch when the server has kept it.
      new MutationObserver(() => { line.querySelector('small').textContent = count(); }).observe(switches, { childList: true, characterData: true, subtree: true });
    }
    const teachers = [...panel.querySelectorAll('.teacher-account-row')], create = panel.querySelector('#addTeacherForm');
    if (create) {
      const plus = barButton('plus', say('新增老師', 'Add a teacher'), () => openForm('teacher'));
      add('teachers', say('老師帳戶', 'Teacher accounts'), 'people', 'teal', teachers.length ? say(teachers.length + ' 位老師', teachers.length + ' teachers') : '',
        [teachers.length ? list('', teachers.map(node => personRow(node, idOf(node)))) : waitFor(say('正在載入老師帳戶…', 'Loading teacher accounts…'), say('未能載入老師帳戶', 'Teacher accounts could not be loaded'), () => press('#adminBtn'))], plus);
    }
    const subjects = panel.querySelector('.subject-teacher-settings');
    if (subjects) {
      subjects.querySelector('h3')?.remove();
      subjects.querySelector('.subject-teacher-actions')?.setAttribute('data-app-dock', '');
      for (const line of subjects.querySelectorAll('.subject-teacher-row')) line.querySelector('select')?.setAttribute('aria-label', clean(line.querySelector('strong')?.textContent));
      add('subjects', say('科任老師', 'Subject teachers'), 'book', 'teal', say('每班各科由誰任教', 'Who teaches each subject'), [subjects]);
    }
    const terms = panel.querySelector('.homework-term-settings');
    if (terms) {
      terms.querySelector('h3')?.remove();
      terms.querySelector('.homework-term-actions')?.setAttribute('data-app-dock', '');
      add('terms', say('功課學段與獎勵', 'Terms and rewards'), 'calendar', 'amber', say('學段日期、每日金幣', 'Term dates and daily coins'), [terms]);
    }
    const rules = panel.querySelector('#aiRulesBtn'), upgrade = panel.querySelector('#upgradeStudentsBtn');
    if (rules) rows.push(row({ art: 'chat', tint: 'amber', text: say('學生使用 AI 的規範', 'AI rules for pupils'), act: () => rules.click() }));
    if (upgrade) { const place = make('div', 'home-year'); add('year', say('學年升級', 'New school year'), 'up', 'coral', '', [place]); drawYear(place); }
    const yearly = upgrade && rows.pop();
    index.append(bar(title, { back: leave }), list('', rows));
    if (yearly) index.append(list(say('每年一次', 'Once a year'), [yearly], say('每個學年開始時，把全部學生升一級。', 'At the start of a school year, move every pupil up one class.')));
    box.prepend(index);
    if (![...box.children].some(node => node.dataset.name === pane)) pane = '';
    box.dataset.pane = pane;
    beginPane(box);
    if (pane === 'year' && !year.state) openYear();
    return [box];
  }

  // ---------------------------------------------------------------- sign-in
  function loginFoot() {
    const foot = make('nav', 'home-login-foot');
    for (const [words, path] of [[say('支援', 'Support'), '/support'], [say('私隱政策', 'Privacy policy'), '/privacy']]) { const link = button('home-link', () => open(path)); link.textContent = words; foot.append(link); }
    return foot;
  }
  function login(shell) {
    const panel = shell.querySelector('.login-panel'), fields = shell.querySelector('#loginForm'), id = shell.querySelector('#userIdInput'), password = shell.querySelector('#passwordInput'), lockup = shell.querySelector('.brand-lockup');
    if (!panel || !fields || !id || !password) return;
    if (lockup) panel.prepend(lockup);
    Object.assign(id, { autocapitalize: 'characters', spellcheck: false, enterKeyHint: 'next' });
    id.setAttribute('autocorrect', 'off');
    password.enterKeyHint = 'go';
    const cover = make('span', 'home-field'), show = button('home-show', () => seen(password.type === 'password'));
    const seen = on => { password.type = on ? 'text' : 'password'; show.replaceChildren(icon(on ? 'hide' : 'eye')); show.setAttribute('aria-label', on ? say('隱藏密碼', 'Hide password') : say('顯示密碼', 'Show password')); };
    // The keyboard stays open when the eye is pressed.
    show.addEventListener('pointerdown', event => event.preventDefault());
    seen(false);
    password.after(cover);
    cover.append(password, show);
    const message = fields.querySelector('.login-error');
    const submit = fields.querySelector('button[type="submit"]');
    submit.textContent = say('登入', 'Sign in');
    submit.before(message);
    // "未能登入 · 1a2b3c4d": the code is for the school's support, on a line of its own.
    const words = message.querySelector('span'), split = () => {
      const [, said, code] = /^(.*?) · ([0-9a-f]{8})$/.exec(clean(words.textContent)) || [];
      if (!code) return;
      message.querySelector('small')?.remove();
      words.textContent = offline() ? noNet() : said;
      if (!offline()) message.append(make('small', '', say('支援代碼 ', 'Support code ') + code));
    };
    split();
    new MutationObserver(split).observe(words, { childList: true, characterData: true, subtree: true });
    // Say what is missing in the page's own words, not in a bubble of the browser.
    fields.noValidate = true;
    shell.addEventListener('submit', event => {
      const empty = !id.value.trim() ? id : !password.value ? password : null;
      if (!empty && !offline()) { seen(false); document.activeElement?.blur(); return; }
      event.preventDefault();
      event.stopPropagation();
      message.querySelector('small')?.remove();
      message.querySelector('span').textContent = !empty ? noNet() : empty === id ? say('請輸入學號或教師號。', 'Enter your ID.') : say('請輸入密碼。', 'Enter your password.');
      message.hidden = false;
      empty?.focus();
    }, true);
    id.addEventListener('keydown', event => { if (event.key === 'Enter' && !password.value) { event.preventDefault(); password.focus(); } });
    fields.addEventListener('input', () => { message.hidden = true; });
    const language = button('home-login-language', () => {
      if (offline()) { UI.toast(noNet()); return; }
      let saved = {};
      try { saved = JSON.parse(localStorage.getItem('buiSettings')) || {}; } catch { /* nothing kept yet */ }
      try { localStorage.setItem('buiSettings', JSON.stringify({ ...saved, language: say('en-US', 'zh-HK') })); } catch { return; }
      location.reload();
    });
    language.append(icon('globe'), say('English', '中文'));
    shell.append(language);
    panel.append(loginFoot());
  }

  // ---------------------------------------------------------------- back from a module
  // Leaving the page keeps the tab, the administration's screen and the place on it. Coming back
  // by the arrow, a link or the phone finds them again; the app opened anew starts at home,
  // because this storage lasts only as long as the window. On an iPad as well.
  const PLACE = 'buio:app:place';
  let placed = false, topAt = 0, topUntil = 0, pressed = null;
  // Some modules draw the page again before they open, which may move it: the place is that of the press.
  addEventListener('click', event => { pressed = event.target.closest?.('[data-open-module], a[href]') ? { top: scrollY, view, until: performance.now() + 2500 } : null; }, true);
  addEventListener('pagehide', () => {
    const on = app?.querySelector('.side-nav button.active'), name = on?.id === 'adminBtn' || root.getAttribute('data-home-view') === 'admin' && UI.isPhone() ? 'admin' : on?.dataset.appView;
    try { name && app.querySelector('.app-shell') ? sessionStorage.setItem(PLACE, JSON.stringify({ name, pane, top: Math.round(pressed && pressed.view === view && performance.now() < pressed.until ? pressed.top : scrollY) })) : sessionStorage.removeItem(PLACE); } catch { /* it opens at home */ }
  });
  /** Once, when the page is first drawn: true when it is about to be drawn again on the tab it was left on. */
  function replace(next) {
    if (placed) return false;
    placed = true;
    let kept = null;
    try { kept = JSON.parse(sessionStorage.getItem(PLACE)); sessionStorage.removeItem(PLACE); } catch { /* at home, then */ }
    if (!kept?.name || performance.getEntriesByType('navigation')[0]?.type === 'reload') return false;
    // Back on a step of the administration: that step says where.
    if (history.state?.home === 'admin') return false;
    topAt = kept.top || 0;
    topUntil = performance.now() + 4000;
    if (topAt) keepTop();
    if (kept.name === next) return false;
    if (UI.isPhone()) { view = next; pane = kept.name === 'admin' ? kept.pane || '' : ''; }
    show(kept.name);
    return true;
  }
  // What is on the screen comes from the server a moment later: the place is held until it is
  // reached, or until the person moves.
  function keepTop(there = 0) {
    if (performance.now() > topUntil || there > 8) return;
    const off = Math.abs(scrollY - topAt) > 1;
    if (off) scrollTo({ top: topAt, behavior: 'instant' });
    setTimeout(keepTop, 60, off ? 0 : there + 1);
  }
  for (const type of ['pointerdown', 'touchstart', 'wheel', 'keydown']) addEventListener(type, () => { topUntil = 0; }, { capture: true, passive: true });

  // ---------------------------------------------------------------- where one can go
  // The list of places for the iPad's sidebar, kept in the core (nav): the tabs, then the modules
  // this account has, with the numbers that home shows.
  let offered = [], badges = {}, named = '';
  const numberIn = node => Number(/\d+/.exec(plain(node?.querySelector('strong')?.textContent))?.[0]) || 0;
  function where(panel, next) {
    const cards = cardsOf(panel), teacher = role === 'teacher';
    const kept = UI.nav.data(), mine = kept?.person?.id === known.id && kept.role === role;
    if (!offered.length && mine) {
      const old = kept.items.filter(item => !item.view);
      offered = old.map(({ id, title }) => ({ id, title }));
      badges = Object.fromEntries(old.map(item => [item.id, item.badge]));
    }
    // The names in another language, without a visit to the tab that shows them.
    if (UI.isPad() && !cards.length && offered.length && named !== root.lang) {
      const lang = named = root.lang;
      Promise.all([import('/src/config.js'), import('/src/i18n.js')]).then(([{ ALL_MODULES }, { I18N }]) => {
        if (lang !== root.lang) return;
        const words = I18N[say('zh-HK', 'en-US')], names = new Map(ALL_MODULES.map(module => [module.id, words[module.name]]));
        offered = offered.map(item => ({ ...item, title: names.get(item.id) || item.title }));
        where(panel, next);
      }).catch(() => { /* the names as they were */ });
    }
    if (cards.length) named = root.lang;
    if (cards.length) offered = cards.map(card => ({ id: card.dataset.openModule, title: clean(card.querySelector('strong')?.textContent) }));
    if (next === 'dashboard') badges = {
      'online-homework': numberIn(panel.querySelector('.today-notes a[href="/online-homework"]')?.closest('.homework-reminder')),
      homework: teacher ? 0 : numberIn(panel.querySelector('.homework-reminder.pending:not(.history, .ai-waiting):not(:has(a))')),
      'ai-chat': numberIn(panel.querySelector('.ai-waiting')), whiteboard: teacher ? 0 : panel.querySelectorAll('.session-card').length };
    UI.nav.fill({ role, person: { id: known.id, name: known.name }, modules: offered, badges });
    UI.nav.at(next === 'admin' ? 'settings' : next);
    let wanted = '';
    try { wanted = sessionStorage.getItem('buio:app:open') || ''; sessionStorage.removeItem('buio:app:open'); } catch { /* nothing asked for */ }
    if (wanted) setTimeout(() => UI.nav.open(wanted), 60);
  }
  UI.nav.handle(id => {
    if (!app?.querySelector('.app-shell')) return false;
    if (VIEWS[id]) { if (id !== view) go(id); else scrollTo({ top: 0, behavior: 'smooth' }); return true; }
    const card = () => app.querySelector(`[data-open-module="${id}"]`);
    if (id !== 'whiteboard') { if (!card()) return false; card().click(); return true; }
    if (!card()) go('modules');
    card()?.click();
    return true;
  });

  // ---------------------------------------------------------------- drawing
  const VIEWS = { dashboard: home, modules, students, settings, admin };
  let tabsFor = '';
  function dress() {
    const shell = app.querySelector('.app-shell'), sign = app.querySelector('.login-shell'), nav = shell?.querySelector('.side-nav'), panel = shell?.querySelector('.main-panel');
    // The page follows the account's language; so must the words written here.
    const words = app.querySelector('.side-nav button, .login-panel h2')?.textContent;
    if (words) { const lang = /[\u3400-\u9fff]/.test(words) ? 'zh-HK' : 'en-US'; if (root.lang.slice(0, 2) !== lang.slice(0, 2)) root.lang = lang; }
    for (const node of nav?.querySelectorAll('[data-view]') || []) node.dataset.appView = node.dataset.view;
    // An earlier version of the app looked for this button and then took modules away from teachers.
    const pupils = nav?.querySelector('[data-view="students"]');
    if (pupils) { pupils.dataset.view = 'pupils'; pupils.addEventListener('click', () => { pupils.dataset.view = 'students'; }, { capture: true, once: true }); }
    root.toggleAttribute('data-home-login', Boolean(sign));
    for (const id of LEFT_OUT) for (const node of app.querySelectorAll(`[data-module-access="${id}"], [data-open-module="${id}"]`)) (node.closest('.module-access-row') || node).remove();
    if (sign) { placed = true; UI.nav.set(null); try { sessionStorage.removeItem(PLACE); } catch { /* nothing kept */ } }
    if (nav && replace(nav.querySelector('button.active')?.id === 'adminBtn' ? 'admin' : nav.querySelector('button.active')?.dataset.appView || 'dashboard')) return;
    if (!UI.isPhone()) {
      // Its bar and its sign-out button ask first while something is not saved.
      for (const node of nav?.querySelectorAll('button') || []) node.setAttribute('data-app-leave', '');
      app.querySelector('#logoutBtn')?.setAttribute('data-app-leave', '');
      // An iPad keeps the website's layout, with the app's own links added.
      const layout = panel?.querySelector('.settings-layout');
      if (layout && !panel.querySelector('.home-list')) layout.after(about());
      if (sign && !sign.querySelector('.home-login-foot')) sign.querySelector('.login-panel')?.append(loginFoot());
      if (panel?.querySelector('#studentAcademicYear')) tabletPupils(panel);
      return;
    }
    if (sign) { role = view = pane = ''; person?.close(); form?.close(); unwind(); if (!sign.hasAttribute('data-home')) { sign.setAttribute('data-home', ''); login(sign); } return; }
    if (!shell || shell.hasAttribute('data-home')) return;
    shell.setAttribute('data-home', '');
    role = pupils ? 'teacher' : 'student';
    const on = nav.querySelector('button.active'), next = on?.id === 'adminBtn' ? 'admin' : on?.dataset.appView || 'dashboard';
    if (languageTo && next === 'dashboard') { languageTo = ''; who(); go('settings'); UI.toast(say('已更改語言', 'Language changed')); return; }
    if (!view) {
      who();
      let wanted = '';
      try { wanted = sessionStorage.getItem(RETURN) || ''; sessionStorage.removeItem(RETURN); } catch { /* at home, then */ }
      if (wanted && wanted !== next) { view = next; show(wanted); return; }
    }
    // The page was loaded anew on a step of the administration: the way back is still there.
    if (!view && history.state?.home === 'admin') { if (role === 'teacher') { view = next; pane = history.state.pane || ''; press('#adminBtn'); return; } }
    const top = next === view ? scrollY : 0;
    if (next !== 'admin') { pane = ''; unwind(); }
    if (next !== 'students') search = group = '';
    stuckOn = notHere(panel) ? next : '';
    who();
    people = null;
    view = next;
    where(panel, next);
    root.setAttribute('data-home-view', next);
    if (next === 'admin') nav.querySelector('[data-app-view="settings"]')?.classList.add('active');
    // What a screen does not show stays on the page, unseen: the screen presses it.
    const rest = make('div', 'home-rest'), title = { students: say('學生', 'Pupils'), settings: say('設定', 'Settings'), admin: say('學校管理', 'School administration') }[next];
    const parts = VIEWS[next]?.(panel) || title && [bar(title, next === 'admin' ? { back: leave } : {}), notHere(panel) ? failed(say('這個畫面未能載入', 'This screen could not be loaded'), () => again(next)) : loading(say('正在載入…', 'Loading…'))];
    if (parts) { rest.hidden = true; rest.append(...panel.childNodes); panel.append(...parts, rest); }
    form?.redrawn();
    if (person && ![...app.querySelectorAll('.management-student-row, .teacher-account-row')].some(node => idOf(node) === person.id)) person.close();
    if (tabsFor !== role + root.lang) {
      tabsFor = role + root.lang;
      const teacher = role === 'teacher';
      UI.tabs({ side: true, from: '.side-nav', items: '[data-app-view]', icons: teacher ? ['home', 'people', 'grid', 'gear'] : ['home', 'grid', 'gear'],
        short: teacher ? ['首頁', '學生', '模組', '設定'] : ['首頁', '模組', '設定'], shortEn: teacher ? ['Home', 'Pupils', 'Modules', 'Settings'] : ['Home', 'Modules', 'Settings'] });
    }
    scrollTo({ top });
  }
  function start() {
    app = document.getElementById('app');
    if (!app) return;
    listen();
    // Before the page's own scripts run, so that nothing is ever seen half arranged.
    new MutationObserver(dress).observe(app, { childList: true });
    dress();
    UI.segments('.home-language select');
  }
  // Short news ("saved") slides in; long messages and questions keep the phone's own window.
  const tell = window.alert.bind(window);
  window.alert = text => { if (UI.isPhone() && String(text).length <= 60) UI.toast(String(text)); else tell(text); };
  document.readyState === 'loading' ? document.addEventListener('readystatechange', start, { once: true }) : start();
  // Rules an earlier version of the app carries for this page would fight with these on a phone.
  let phone;
  UI.each(() => {
    if (app) unsaved();
    if (UI.isPhone() && root.getAttribute('data-buio-page') === 'hub') root.setAttribute('data-buio-page', 'home');
    if (phone === UI.isPhone()) return;
    if (phone !== undefined && app) {
      if (!UI.isPhone()) root.setAttribute('data-buio-page', 'hub');
      if (app.querySelector('.login-shell')) location.reload();
      else if (view === 'admin') press('#adminBtn');
      else go(view || 'dashboard');
    }
    phone = UI.isPhone();
  });
})();
