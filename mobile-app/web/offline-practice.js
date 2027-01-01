// Practice from the platform, done without a connection. Kept by the shell (practice.js); an app without
// that part has no BuiOStore, and then this page is only the times tables, as before.
// Maths is marked by the platform later: the answers are not on the device. Spelling marks itself, as online.
(async function () {
  'use strict';
  const store = window.BuiOStore, shell = window.BuiOOffline;
  if (!store || !shell) return;
  const DAY = 86400000, $ = id => document.getElementById(id), say = (zh, en) => shell.english ? en : zh;
  const [lists, kept] = await Promise.all([store.read('lists'), store.read('results')]);
  if (!lists?.owner?.id || !kept || !(Date.now() - lists.at < 14 * DAY)) return;
  const mine = kept[lists.owner.id] ||= {};
  mine.sets ||= []; mine.words ||= []; mine.drafts ||= {};
  // A set begun before the lists were renewed is still there to be finished.
  const old = Object.values(mine.drafts).filter(draft => draft.questions?.length && !lists.sets?.some(set => set.set === draft.set));
  lists.sets = [...old, ...(lists.sets || [])];
  if (!lists.sets.length && !lists.words?.length) return;
  if (lists.demo) shell.demo();
  let unsaved = false;
  const FULL = [say('未能保存', 'Not saved'), say('這部裝置的儲存空間可能已滿，答案還未保存。請不要關閉 App，刪除一些不用的相片或檔案後再試。', 'This device may be full, and your answers are not saved yet. Keep the app open, delete some photos or files you do not need, and try again.')];
  const warn = () => { for (const node of document.querySelectorAll('.full')) { node.hidden = !unsaved; node.textContent = unsaved ? FULL[1] : ''; } };
  const full = () => { const node = make('p', 'full', unsaved ? FULL[1] : ''); node.setAttribute('role', 'alert'); node.hidden = !unsaved; return node; };
  const save = async () => { delete mine.seen; unsaved = !(await store.write('results', kept)); warn(); return !unsaved; };
  /** Nothing is called saved that is not on the disk. */
  async function keep(then) {
    if (await save()) { then(); return; }
    finish(FULL[0], FULL[1]);
    $('finish').querySelector('.actions').replaceChildren(button('main', say('再試一次', 'Try again'), event => { event.currentTarget.disabled = true; void keep(then); }));
  }

  const make = (tag, name, text) => { const node = document.createElement(tag); if (name) node.className = name; if (text !== undefined) node.textContent = text; return node; };
  const button = (name, text, press) => { const node = make('button', name, text); node.type = 'button'; node.addEventListener('click', press); return node; };
  const haptic = kind => window.BuiOMobile?.haptic(kind);
  function head(title, side, back) {
    const node = make('header'), leave = button('leave', undefined, back);
    leave.setAttribute('aria-label', say('返回', 'Back'));
    leave.append(document.querySelector('#leave svg').cloneNode(true));
    node.append(leave, make('h1', '', title), make('span', 'side', side));
    return node;
  }
  /** Fractions as they are written in class: one number above the other. */
  function sum(text) {
    const node = make('span', 'sum');
    for (const part of text.split(/((?:\d+|\?)\/(?:\d+|\?))/)) {
      if (!/^(\d+|\?)\/(\d+|\?)$/.test(part)) { node.append(part); continue; }
      const fraction = make('span', 'fraction'); fraction.append(...part.split('/').map(number => make('span', '', number))); node.append(fraction);
    }
    node.setAttribute('role', 'img'); node.setAttribute('aria-label', text);
    return node;
  }

  // ---- What there is to do ----
  const answered = (list, item) => item.done || mine.words.some(row => row.list === list.list && row.item === item.item);
  function choose() {
    const page = $('choose'), row = (title, state, done, press) => {
      const node = button('row', undefined, press), words = make('span'); words.append(make('b', '', title), make('small', done ? 'done' : '', state)); node.append(words); node.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>'); node.disabled = !press; return node; };
    page.replaceChildren(head(say('離線練習', 'Offline practice'), '', () => shell.show('lost')),
      make('p', 'lead', say(`${lists.owner.name}的練習`, `Practice for ${lists.owner.name}`)), full());
    if (lists.sets?.length) {
      page.append(make('h2', '', say('數學', 'Maths')));
      lists.sets.forEach((set, n) => {
        const marked = mine.marked?.some(one => one.set === set.set), done = marked || mine.sets.some(sent => sent.set === set.set), draft = mine.drafts[set.set]?.answers.length || 0;
        page.append(row(say(`第 ${n + 1} 組`, `Set ${n + 1}`), marked ? say('已批改，連線後看結果', 'Marked. See it when you are online') : done ? say('已完成，連線後批改', 'Done. Marked when you are online') : draft ? say(`已做 ${draft} 題，按此繼續`, `${draft} done. Tap to go on`) : say(`${set.questions.length} 題`, `${set.questions.length} questions`), done, done ? null : () => maths(set, n)));
      });
    }
    if (lists.words?.length) {
      page.append(make('h2', '', say('英文串字', 'English spelling')));
      for (const list of lists.words) {
        const left = list.items.filter(item => !answered(list, item)).length;
        page.append(row(list.title, left ? say(`${left} 個生字`, `${left} words`) : say('已完成，可以溫習', 'Done. You can revise'), !left, () => spell(list)));
      }
    }
    page.append(make('h2', '', say('自由練習', 'Free practice')), row(say('乘法練習', 'Times tables'), say('不計分', 'Not marked'), false, shell.times),
      make('p', 'note', say('做完的練習會在下次連線時自動交給老師。', 'Finished work goes to your teacher at the next connection.')));
    shell.show('choose');
  }
  function finish(title, text, again) {
    const page = $('finish');
    page.replaceChildren(Object.assign(make('img'), { src: 'mark.png', alt: '', width: 132, height: 132 }), make('h1', '', title), make('p', 'lead', text), make('div', 'actions'));
    page.lastChild.append(button('main', say('選擇其他練習', 'Choose another'), choose));
    if (again) page.lastChild.append(button('', say('再做一次', 'Do it again'), again));
    if (!unsaved) haptic('success'); shell.show('finish');
  }

  // ---- Maths: one question after another, marked by the platform later ----
  function maths(set, n) {
    const draft = mine.drafts[set.set] || { set: set.set, sealed: set.sealed, at: lists.time, questions: set.questions, answers: [] };
    const answers = draft.answers, page = $('maths');
    let since = Date.now();
    (function ask() {
      const at = answers.length, question = set.questions[at], NAMES = { value: say('答案', 'Answer'), whole: say('整數', 'Whole number'), top: say('分子', 'Numerator'), bottom: say('分母', 'Denominator') };
      const fields = question.form === 'number' ? ['value'] : question.form === 'mixed' ? ['whole', 'top', 'bottom'] : ['top', 'bottom'], given = Object.fromEntries(fields.map(name => [name, ''])), boxes = {};
      let active = fields[0];
      const box = name => { boxes[name] = button('box', '', () => { active = name; show(); }); return boxes[name]; };
      const answer = make('div', 'answer');
      if (!question.text.includes('=')) answer.append(make('span', 'equals', '='));
      if (given.value !== undefined) answer.append(box('value'));
      if (given.whole !== undefined) answer.append(box('whole'));
      if (given.top !== undefined) { const fraction = make('span', 'fraction'); fraction.append(box('top'), box('bottom')); answer.append(fraction); }
      const keys = make('div', 'keys');
      const press = key => {
        const text = given[active], most = active === 'value' ? 9 : 4;
        given[active] = key === '⌫' ? text.slice(0, -1) : key === '.' ? (text.includes('.') || text.length > most - 2 ? text : (text || '0') + '.') : text.length < most && !/\.\d{6}$/.test(text) ? (text === '0' ? key : text + key) : text;
        show();
      };
      for (const key of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫']) {
        const node = button('', key, () => press(key));
        if (key === '⌫') node.setAttribute('aria-label', say('刪除', 'Delete')); if (key === '.') { node.setAttribute('aria-label', say('小數點', 'Decimal point')); node.disabled = question.form !== 'number'; }
        keys.append(node);
      }
      const last = at === set.questions.length - 1, next = button('main', last ? say('完成', 'Finish') : say('下一題', 'Next'), () => {
        const empty = fields.find(name => !given[name] || given[name].endsWith('.'));
        if (empty) { active = empty; show(); return; }
        answers.push({ ...given, seconds: Math.min(3600, Math.round((Date.now() - since) / 1000)) }); since = Date.now(); haptic('light');
        next.disabled = true; // one press, one answer
        if (!last) { mine.drafts[set.set] = draft; void save(); ask(); return; }
        mine.sets.push({ set: set.set, sealed: set.sealed, answers, finishedAt: Date.now() }); delete mine.drafts[set.set];
        void keep(() => finish(say('做完了！', 'Well done!'), say(`${answers.length} 題已經保存。下次連線時會自動批改，讓你看看答對了多少。`, `${answers.length} answers are saved. They are marked at the next connection, and you will see how you did.`)));
      });
      function show() {
        for (const name of fields) { boxes[name].textContent = given[name] || ' '; boxes[name].setAttribute('aria-label', NAMES[name] + ' ' + given[name]); boxes[name].classList.toggle('on', name === active && fields.length > 1); boxes[name].setAttribute('aria-pressed', String(name === active)); }
        next.disabled = fields.some(name => !given[name] || given[name].endsWith('.'));
      }
      const bar = make('progress'); bar.max = set.questions.length; bar.value = at; bar.setAttribute('aria-label', say('進度', 'Progress'));
      const card = make('div', 'card' + (question.text.length > 16 ? ' long' : '')); card.append(full(), sum(question.text), answer);
      page.replaceChildren(head(say(`數學第 ${n + 1} 組`, `Maths set ${n + 1}`), `${at + 1}/${set.questions.length}`, choose), bar, card, keys, next);
      show(); shell.show('maths');
    })();
  }

  // ---- English: letters into the word, three hearts, as on the platform ----
  const english = () => window.speechSynthesis?.getVoices().filter(voice => /^en/i.test(voice.lang) && voice.localService !== false).sort((a, b) => Number(/US/.test(b.lang)) - Number(/US/.test(a.lang)))[0];
  english(); // the list is empty until it has been asked for once
  function speak(word) {
    const said = new SpeechSynthesisUtterance(word), voice = english();
    if (voice) said.voice = voice;
    said.lang = 'en-US'; said.rate = 0.85; speechSynthesis.cancel(); speechSynthesis.speak(said);
  }
  const mix = letters => { for (let i = letters.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [letters[i], letters[j]] = [letters[j], letters[i]]; } return letters; };
  function spell(list) {
    // What is not answered yet; a finished list is revision and is not sent.
    const open = list.items.filter(item => !answered(list, item)), items = open.length ? open : list.items, revision = !open.length, page = $('spell');
    let right = 0;
    (function ask(at) {
      const item = items[at], word = [...item.word.toLowerCase()], found = word.map(letter => letter === ' ' || letter === '-' ? letter : '');
      let presses = '', hearts = 3;
      const slots = make('div', 'slots'), life = make('p', 'hearts'), tiles = make('div', 'tiles'), told = make('p', 'told'), next = button('main', at === items.length - 1 ? say('完成', 'Finish') : say('下一個', 'Next'), () => {
        if (at < items.length - 1) { ask(at + 1); return; }
        next.disabled = true;
        const end = () => finish(say('做完了！', 'Well done!'), say(`${items.length} 個生字答對 ${right} 個。`, `${right} of ${items.length} words correct. `) + (revision ? say('這次是溫習，不會再交給老師。', 'This was revision and is not sent again.') : say('結果會在下次連線時交給老師。', 'Your teacher gets the result at the next connection.')), () => spell(list));
        if (unsaved) void keep(end); else end();
      });
      told.setAttribute('role', 'status'); next.disabled = true;
      const show = lost => {
        slots.replaceChildren(...word.map((letter, i) => make('span', lost && !found[i] ? 'missed' : found[i] ? 'filled' : '', found[i] || (lost ? letter : ' '))));
        slots.setAttribute('role', 'img'); slots.setAttribute('aria-label', word.map((letter, i) => found[i] || (lost ? letter : '_')).join(' '));
        life.replaceChildren(...[1, 2, 3].map(n => make('span', n <= hearts ? '' : 'gone', '♥'))); life.setAttribute('role', 'img'); life.setAttribute('aria-label', say(`還有 ${hearts} 次機會`, `${hearts} hearts left`));
      };
      const letters = word.filter((letter, i) => !found[i]);
      while (letters.length < 10) letters.push('abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)]);
      for (const letter of mix(letters)) tiles.append(button('', letter, event => {
        const tile = event.currentTarget, place = word.findIndex((wanted, i) => !found[i] && wanted === letter);
        presses += letter;
        if (place >= 0) { found[place] = letter; tile.disabled = true; } else { hearts--; tile.classList.add('wrong'); setTimeout(() => tile.classList.remove('wrong'), 500); haptic('warning'); }
        const won = found.every(Boolean);
        show(!hearts && !won);
        if (!won && hearts) return;
        for (const other of tiles.children) other.disabled = true;
        if (won) { right++; haptic('success'); }
        told.textContent = won ? say('答對了！', 'Correct!') : say('記住這個字，下次再試。', 'Remember this word for next time.'); told.className = 'told ' + (won ? 'right' : 'wrong');
        // Finish must see the outcome of the last write, even on a slow or full device.
        if (revision) next.disabled = false;
        else {
          mine.words.push({ list: list.list, item: item.item, presses });
          void save().then(() => { next.disabled = false; });
        }
      }));
      const card = make('div', 'card word'); card.append(full());
      if (item.picture) card.append(Object.assign(make('img'), { src: item.picture, alt: '' }));
      if (item.hint) card.append(make('p', 'hint', item.hint));
      if (window.speechSynthesis) { const hear = button('hear', say('聽讀音', 'Hear the word'), () => speak(item.word)); hear.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zm12-.5a5 5 0 0 1 0 7M18.5 6a9 9 0 0 1 0 12"/></svg>'); card.append(hear); }
      card.append(slots);
      page.replaceChildren(head(list.title, `${at + 1}/${items.length}`, choose), life, card, told, tiles, next);
      page.classList.toggle('many', word.length > 10); show(false); shell.show('spell');
    })(0);
  }

  $('work').addEventListener('click', choose);
  $('work').hidden = false; $('start').hidden = true;
})();
