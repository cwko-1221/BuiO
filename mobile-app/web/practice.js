// Practice kept for the time without a network. prepare.mjs puts this into runtime.js.
// The app's own page (offline.html) cannot read the website's storage, so the shell keeps two private files:
//   lists   { owner: { id, name }, at, time, stale, sets, words }   what the pupil can do; removed when nobody or somebody else is signed in
//   results { <pupil>: { sets, words, drafts, marked, dropped, seen } }   what was done and not sent or shown yet; only for that pupil
// Only the platform decides that work is too old, by its own clock: the clock of a tablet can be years out.
function buioStore(post) {
  const waiting = new Map();
  let last = 0;
  Object.defineProperty(window, 'BuiOStored', { value: (id, text) => { const done = waiting.get(id); waiting.delete(id); done?.(text); } });
  const ask = body => new Promise(done => {
    const id = ++last;
    waiting.set(id, done);
    post('buioNative', { ...body, id });
    setTimeout(() => { if (waiting.delete(id)) done(null); }, 2500);
  });
  return {
    /** Null when the shell does not answer or cannot read: an app without this part, which then goes on as before. */
    read: name => ask({ store: 'read', name }).then(text => { if (typeof text !== 'string') return null; try { return JSON.parse(text) || {}; } catch { return {}; } }),
    /** True only when the shell says that it is on the disk. */
    write: (name, value) => ask({ store: 'write', name, text: value ? JSON.stringify(value) : '' }).then(answer => answer === true)
  };
}

function buioPractice({ store, who, clock, hub }) {
  const DAY = 86400000, FRESH = 12 * 3600000, LONGEST = 30 * DAY, MOST = 2500000, ADDRESS = '/api/offline-practice';
  const demo = /^review\./.test(location.hostname); // the demonstration school for App Review, with a sign-in of its own
  let busy = false, again = false, turn = 0; // turn: goes up when somebody signs in or out

  /** A small copy of a picture, or nothing: a word without its picture can still be practised. */
  async function small(address) {
    try {
      const answer = await fetch(address, { credentials: new URL(address, location.href).origin === location.origin ? 'include' : 'omit', signal: AbortSignal.timeout(8000) });
      const picture = answer.ok && await createImageBitmap(await answer.blob()), scale = picture && Math.min(1, 280 / Math.max(picture.width, picture.height));
      if (!picture) return '';
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(picture.width * scale)); canvas.height = Math.max(1, Math.round(picture.height * scale));
      const paint = canvas.getContext('2d');
      paint.fillStyle = '#fff'; paint.fillRect(0, 0, canvas.width, canvas.height); paint.drawImage(picture, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.8);
    } catch { return ''; }
  }
  async function fetchLists(id, same) {
    const answer = await fetch(ADDRESS, { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(20000) });
    if (!answer.ok) return;
    const { owner, sets, words } = await answer.json(), time = clock() || null;
    if (owner.id !== id) return;
    for (const list of words) await Promise.all(list.items.map(async item => { item.picture = item.picture ? await small(item.picture) : ''; }));
    const lists = { owner, demo, at: Date.now(), time, sets, words };
    if (JSON.stringify(lists).length > MOST) for (const list of words) for (const item of list.items) item.picture = '';
    // Signed out, or somebody else signed in, while the pictures were coming.
    if (await same()) await store.write('lists', lists);
  }
  function show(marked, dropped, english) {
    const say = (zh, en) => english ? en : zh, make = (tag, name, text) => { const node = document.createElement(tag); if (name) node.className = name; if (text) node.textContent = text; return node; };
    const rows = marked.flatMap(set => set.results), right = rows.filter(row => row.right).length;
    const dialog = make('dialog', 'buio-marked'), title = make('h2', '', rows.length ? say('離線練習批改好了', 'Your offline practice is marked') : say('有些離線練習沒有計入', 'Some offline practice was not counted'));
    title.id = 'buio-marked-title'; dialog.setAttribute('aria-labelledby', title.id); dialog.lang = say('zh-HK', 'en');
    const list = make('ul');
    for (const row of rows) {
      const line = make('li', row.right ? 'right' : 'wrong');
      line.append(make('span', 'mark', row.right ? '✓' : '✗'), make('span', 'sum', row.text),
        make('span', 'given', row.right ? row.given : say('你的答案 ', 'You: ') + (row.given || '—') + say('，正確答案 ', '. Correct: ') + row.answer));
      line.firstChild.setAttribute('aria-label', row.right ? say('答對', 'Correct') : say('答錯', 'Not correct'));
      list.append(line);
    }
    const close = make('button', '', say('知道了', 'OK')); close.type = 'button';
    close.addEventListener('click', () => { dialog.close(); dialog.remove(); });
    const told = {
      late: n => say(`${n} 組數學超過 30 日才連線，不能再批改，沒有計入紀錄。`, `${n} maths set(s) came more than 30 days late and could not be marked.`),
      unreadable: n => say(`平台更新後，${n} 組數學不能再批改，沒有計入紀錄。這不是你的錯，請做新的一組。`, `The platform was updated and can no longer mark ${n} maths set(s). This is not your fault. Please do a new one.`),
      before: n => say(`${n} 組數學之前已經交過，保留第一次的答案。`, `${n} maths set(s) had been handed in before. The first answers stay.`),
      answers: n => say(`${n} 組數學的資料不完整，未能批改。請告訴老師。`, `${n} maths set(s) arrived incomplete and could not be marked. Please tell your teacher.`),
      half: n => say(`${n} 組未做完的數學已超過 30 日，請做新的一組。`, `${n} unfinished maths set(s) are more than 30 days old. Please do a new one.`),
      gone: n => say(`${n} 個英文生字沒有計入，因為老師已收回那份練習。`, `${n} English word(s) were not counted, because your teacher took the list back.`),
      kept: n => say(`${n} 個英文生字之前已有答案，保留第一次的答案。`, `${n} English word(s) already had an answer. The first answer stays.`)
    };
    dialog.append(title);
    if (rows.length) dialog.append(make('p', '', say(`${rows.length} 題答對 ${right} 題，已加入你的練習紀錄。`, `${right} of ${rows.length} correct. It is now in your practice record.`)));
    for (const [reason, n] of Object.entries(dropped)) dialog.append(make('p', 'dropped', (told[reason] || told.answers)(n)));
    if (rows.length) dialog.append(list);
    dialog.append(close);
    document.body.append(dialog); dialog.showModal();
  }
  const empty = mine => !mine.sets?.length && !mine.words?.length && !mine.marked?.length && !Object.keys(mine.drafts || {}).length && !Object.keys(mine.dropped || {}).length;
  async function sync() {
    const at = turn, kept = await store.read('results');
    if (kept === null) return;
    const waiting = Object.values(kept).some(mine => mine.sets?.length || mine.words?.length);
    if (!hub && !waiting) return;
    const account = document.documentElement.getAttribute('data-session-state') === 'anonymous' && !turn && !Object.keys(kept).length ? null : await who();
    if (account === undefined || turn !== at) return;
    const time = clock(), lists = await store.read('lists') || {}, pupil = account?.role === 'student' ? account.id : null;
    if (turn !== at) return;
    let changed = false;
    const save = () => { for (const id of Object.keys(kept)) if (empty(kept[id])) delete kept[id]; changed = false; return store.write('results', Object.keys(kept).length ? kept : null); };
    // Work of a pupil who does not come back goes 30 days after the first connection it was seen at.
    for (const [id, theirs] of Object.entries(kept)) {
      if (id === pupil) { if (theirs.seen) { delete theirs.seen; changed = true; } continue; }
      if (!time) continue;
      if (!theirs.seen) { theirs.seen = time; changed = true; }
      if (time - theirs.seen > LONGEST) { delete kept[id]; changed = true; }
    }
    if (!pupil) {
      if (lists.owner && Boolean(lists.demo) === demo) await store.write('lists', null);
      if (changed) await save();
      return;
    }
    // Asked again after every reply of the platform: a tablet changes hands while one is on its way.
    const same = async () => (await who())?.id === pupil && turn === at;
    const mine = kept[pupil] || { sets: [], words: [] }, own = lists.owner?.id === pupil;
    const drop = (reason, n = 1) => { if (n) { mine.dropped ||= {}; mine.dropped[reason] = (mine.dropped[reason] || 0) + n; changed = true; } };
    if (lists.owner && !own) await store.write('lists', null);
    for (const [id, draft] of Object.entries(mine.drafts || {})) if (time && draft.at && time - draft.at > LONGEST) { delete mine.drafts[id]; drop('half'); }
    let sent = false;
    const sets = (mine.sets || []).slice(0, 12), words = (mine.words || []).slice(0, 60);
    if (sets.length || words.length) {
      const answer = await fetch(ADDRESS, { method: 'POST', credentials: 'include', signal: AbortSignal.timeout(20000), headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ owner: pupil, sets, words }) }).catch(() => null);
      const body = answer?.ok ? await answer.json().catch(() => null) : null;
      // Gone from the device only when the platform has named it, as marked or as refused.
      if (Array.isArray(body?.marked) && Array.isArray(body.refused)) {
        const named = new Set([...body.marked, ...body.refused].map(one => one.set));
        mine.sets = (mine.sets || []).filter(one => !named.has(one.set));
        mine.marked = [...(mine.marked || []), ...body.marked];
        for (const { reason } of body.refused) drop(reason);
        if (body.words) { mine.words = (mine.words || []).slice(words.length); drop('gone', body.words.gone); drop('kept', body.words.kept); }
        kept[pupil] = mine;
        await save();
        sent = true;
      }
      if (!(await same())) return; // the marks wait for their pupil
      if (sent && own) {
        // What is handed in is no longer offered, also when the new lists do not arrive.
        lists.sets = (lists.sets || []).filter(set => !sets.some(done => done.set === set.set));
        for (const list of lists.words || []) for (const item of list.items) item.done ||= words.some(done => done.list === list.list && done.item === item.item);
        lists.stale = true;
        await store.write('lists', lists);
      }
    }
    if (turn !== at) return;
    if (hub && (mine.marked?.length || Object.keys(mine.dropped || {}).length)) {
      show(mine.marked || [], mine.dropped || {}, String(account.language || '').startsWith('en'));
      delete mine.marked; delete mine.dropped; changed = true;
    }
    if (changed) await save();
    // A date in the future was written while the clock was ahead. No sets at all is an answer too: maths can be closed.
    const age = Date.now() - lists.at;
    if (hub && turn === at && (!own || lists.stale || !(age > -300000 && age < FRESH))) await fetchLists(pupil, same).catch(() => {});
  }
  async function run() {
    if (busy) { again = true; return; }
    busy = true;
    do {
      again = false;
      await sync().catch(() => {}); // the next page tries again
    } while (again);
    busy = false;
  }
  setTimeout(() => void run(), hub ? 2500 : 4000);
  // Signing in and out does not open a new page on the home page.
  try {
    new PerformanceObserver(list => {
      for (const { name } of list.getEntries()) {
        if (/\/api\/auth\/(?:logout|login)(?:$|\?)/.test(name)) {
          turn++;
          document.querySelectorAll('dialog.buio-marked').forEach(dialog => dialog.remove());
        }
        if (/\/api\/auth\/logout(?:$|\?)/.test(name)) void store.write('lists', null);
        if (hub && /\/api\/auth\/login(?:$|\?)/.test(name)) setTimeout(() => void run(), 1500);
      }
    }).observe({ type: 'resource' });
  } catch { /* the next page does it */ }
}
