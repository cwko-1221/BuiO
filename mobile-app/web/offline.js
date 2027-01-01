// The page for "no connection". It comes with the app, shows the pupil's practice only through offline-practice.js, and
// goes back by itself to the page that was wanted (kept in the fragment by the app).
(function () {
  'use strict';
  const english = !/^zh/i.test(navigator.language || 'zh');
  const TEXT = {
    title: ['暫時未能連接', 'No connection right now'],
    text: ['請看看 Wi-Fi 或流動網絡有沒有開啟。連線後會自動返回剛才的頁面。', 'Please check that Wi-Fi or mobile data is on. You go back to your page when the connection returns.'],
    retry: ['重新連接', 'Try again'], start: ['等候時練習乘法', 'Practise times tables while you wait'],
    work: ['做離線練習', 'Do offline practice'],
    practice: ['乘法練習', 'Times tables'], back: ['已連線，返回平台', 'Connected. Go back'], leave: ['返回', 'Back'],
    note: ['這裏的練習不會計分，也不會傳送給老師。', 'This practice is not marked or sent to your teacher.'],
    offline: ['這部裝置未連接網絡', 'This device is not connected'], checking: ['正在連接…', 'Connecting…'],
    silent: ['平台暫時未有回應，稍後會再試', 'The platform is not answering yet. Trying again soon'],
    ready: ['已連線', 'Connected'], right: ['答對了！', 'Correct!']
  };
  const say = name => TEXT[name][english ? 1 : 0];
  const $ = id => document.getElementById(id);
  document.documentElement.lang = english ? 'en' : 'zh-Hant';
  for (const node of document.querySelectorAll('[data-say]')) node.textContent = say(node.dataset.say);
  $('leave').setAttribute('aria-label', say('leave'));

  const status = $('status'), back = $('back');
  const usable = list => list.filter(Boolean).filter(address => {
    const url = new URL(address);
    return url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
  }).map(address => new URL(address).origin);
  let addresses = usable([window.BuiOAppSettings.backendUrl, window.BuiOAppSettings.backupUrl]);

  // Only a path is taken from the fragment, so nothing can send the app to another site.
  function wanted() {
    const path = location.hash.slice(1);
    return /^\/(?![/\\])/.test(path) && !/^\/offline\.html/.test(path) ? path : '/';
  }
  const go = origin => location.assign(origin + wanted());

  // Reachability only: no sign-in, no pupil data, nothing written. An answer that cannot be read is still an answer.
  const reach = origin => fetch(origin + '/health/live', { mode: 'no-cors', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(8000) }).then(() => origin);
  const find = () => Promise.any(addresses.map(reach)).catch(() => '');

  // A platform that answers but cannot show the page must not send the app round in circles.
  const TRIED = 'buio-offline-returned';
  const wait = () => { try { return Math.max(0, Number(sessionStorage.getItem(TRIED) || 0) + 60000 - Date.now()); } catch { return 0; } };

  // One screen at a time. The way back to the platform moves with it.
  const show = id => { for (const page of document.querySelectorAll('main')) page.hidden = page.id !== id; $(id).append(back); back.hidden = !found || id === 'lost'; scrollTo(0, 0); };
  window.BuiOOffline = Object.freeze({ show, english,
    // Practice from the demonstration school for App Review goes back there; it is a site of its own.
    demo: () => { addresses = usable([window.BuiOAppSettings.reviewUrl]); found = ''; back.hidden = true; check(false); },
    times: () => { show('practice'); score = 0; $('score').textContent = '0'; next(); } });
  let busy = false, found = '', later;
  async function check(pressed) {
    if (busy) return;
    if (navigator.onLine === false && !pressed) { status.textContent = say('offline'); return; }
    busy = true; $('retry').disabled = true; status.textContent = say('checking');
    const asked = addresses;
    found = await find();
    busy = false;
    if (asked !== addresses) { found = ''; return check(pressed); }
    $('retry').disabled = false;
    back.hidden = !found || !$('lost').hidden;
    status.textContent = found ? say('ready') : navigator.onLine === false ? say('offline') : say('silent');
    if (!found || $('lost').hidden) return; // busy with practice: the button is there
    if (pressed || !wait()) {
      try { sessionStorage.setItem(TRIED, String(Date.now())); } catch { /* a return too many does no harm */ }
      go(found);
    } else {
      // Just back from there without a page: look again when the minute is over.
      status.textContent = say('silent');
      clearTimeout(later);
      later = setTimeout(() => check(false), wait());
    }
  }
  $('retry').addEventListener('click', () => check(true));
  back.addEventListener('click', () => go(found || addresses[0]));
  window.addEventListener('online', () => check(false));
  window.addEventListener('offline', () => { found = ''; back.hidden = true; status.textContent = say('offline'); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(false); });
  setInterval(() => { if (!document.hidden && !found) check(false); }, 10000);
  check(false);

  // ---- Times tables from 2 to 10, the ones pupils learn by heart ----
  let score = 0, last = '';
  const pick = (from, to) => from + Math.floor(Math.random() * (to - from + 1));
  function next() {
    let a, b;
    do { a = pick(2, 10); b = pick(2, 10); } while (a + 'x' + b === last);
    last = a + 'x' + b;
    const product = a * b, choices = new Set([product]);
    // Wrong answers a pupil might really give: one row or one column away.
    const near = [product + a, product - a, product + b, product - b, product + 1, product - 1, product + 10, product + 2].filter(value => value > 0);
    while (choices.size < 4) choices.add(near[pick(0, near.length - 1)]);
    $('question').textContent = `${a} × ${b} = ?`;
    $('answer').textContent = '';
    $('choices').replaceChildren(...[...choices].sort((x, y) => x - y).map(value => {
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = value;
      button.addEventListener('click', () => {
        const right = value === product;
        for (const other of $('choices').children) {
          other.disabled = true;
          if (Number(other.textContent) === product) other.className = 'right';
        }
        if (!right) button.className = 'wrong';
        if (right) score++;
        $('score').textContent = score;
        $('answer').textContent = right ? say('right') : `${a} × ${b} = ${product}`;
        window.BuiOMobile?.haptic(right ? 'success' : 'warning');
        setTimeout(next, right ? 900 : 2200);
      });
      return button;
    }));
  }
  $('start').addEventListener('click', () => window.BuiOOffline.times());
  $('leave').addEventListener('click', () => show($('work').hidden ? 'lost' : 'choose'));
})();
