// Runs on /move (the retired address) and /arrive (the new one). See site-move.cjs.
(async () => {
  'use strict';
  const mode = document.currentScript.dataset.mode;
  // Stores whose records exist only on this device. Audio recordings are not
  // plain data and stay behind; their module uploads them from the old address.
  const stores = [['buio-pending-writes', 'writes', 'id'], ['buio-pet-brawl', 'sessions', 'studentId'], ['buio-pet-coin-pusher', 'studentSessions', 'studentId']];
  const movedKey = 'buio:moved';
  const within = (ms, work) => Promise.race([work, new Promise((_, reject) => setTimeout(() => reject(Error('Timed out')), ms))]);
  const localPath = value => {
    try { const url = new URL(value || '/', location.origin); return url.origin === location.origin && !/^\/(?:move|arrive)(?:\/|$)/.test(url.pathname) ? url.pathname + url.search + url.hash : '/'; }
    catch { return '/'; }
  };
  function plain(value, depth = 0) {
    if (value === null || value === undefined || ['string', 'boolean'].includes(typeof value)) return true;
    if (typeof value === 'number') return Number.isFinite(value);
    if (typeof value !== 'object' || depth > 24) return false;
    if (Array.isArray(value)) return value.every(item => plain(item, depth + 1));
    return Object.getPrototypeOf(value) === Object.prototype && Object.values(value).every(item => plain(item, depth + 1));
  }
  const open = ([name, store, keyPath]) => new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(store)) request.result.createObjectStore(store, { keyPath }); };
    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); request.onblocked = () => reject(Error('Blocked'));
  });
  async function withStore(definition, access, run) {
    const db = await open(definition);
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(definition[1], access), result = run(tx.objectStore(definition[1]));
        tx.oncomplete = () => resolve(result?.result); tx.onerror = tx.onabort = () => reject(tx.error);
      });
    } finally { db.close(); }
  }
  const post = (url, body) => fetch(url, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(response => response.ok ? response.json() : Promise.reject(Error('HTTP ' + response.status)));

  async function collect() {
    const data = { local: {}, stores: {} };
    let size = 0;
    for (const key of Object.keys(localStorage)) {
      // Reports and the teacher workbook have their own server copies.
      if (key === movedKey || key === 'assessmentData' || key.startsWith('buio:network:')) continue;
      const value = localStorage.getItem(key);
      if (value === null || (size += key.length + value.length) > 600000) continue;
      data.local[key] = value;
    }
    for (const definition of stores) {
      try {
        const rows = (await within(3000, withStore(definition, 'readonly', store => store.getAll())) || []).filter(row => plain(row));
        if (rows.length && JSON.stringify(rows).length < 300000) data.stores[definition[0]] = rows;
      } catch { /* Safari can leave a store unopened; the rest still moves. */ }
    }
    return data;
  }
  // Whatever the new address already has is newer and is never replaced.
  async function restore(data) {
    for (const [key, value] of Object.entries(data?.local || {})) {
      try { if (typeof value === 'string' && localStorage.getItem(key) === null) localStorage.setItem(key, value); } catch {}
    }
    for (const definition of stores) {
      const rows = data?.stores?.[definition[0]];
      if (!Array.isArray(rows)) continue;
      try {
        await within(3000, withStore(definition, 'readwrite', store => {
          for (const row of rows) { const found = store.get(row[definition[2]]); found.onsuccess = () => { if (!found.result) store.put(row); }; }
        }));
      } catch {}
    }
  }

  if (mode === 'arrive') {
    const fields = new URLSearchParams(location.hash.slice(1));
    history.replaceState(null, '', '/arrive');
    try {
      const result = await within(12000, post('/api/auth/handoff/claim', { ticket: fields.get('ticket') || '' }));
      await restore(result.data);
      if (result.studentId && window.BuiReliable) {
        window.BuiReliable.remember(result.studentId);
        await within(4000, window.BuiReliable.resume()).catch(() => {});
      }
    } catch { /* Without a valid ticket the page itself asks for a login. */ }
    location.replace(localPath(fields.get('to')));
    return;
  }

  // The browser carries the fragment over the redirect by itself.
  const to = localPath((new URLSearchParams(location.search).get('to') || '/') + location.hash);
  const target = await post('/api/auth/handoff/target', {}).then(r => r.origins, () => null);
  let origin = null;
  for (const candidate of target || []) {
    try {
      const response = await within(5000, fetch(candidate + '/health/live?move=' + Date.now(), { cache: 'no-store', credentials: 'omit' }));
      if (response.ok) { origin = candidate; break; }
    } catch {}
  }
  if (!origin) {
    // Blocked or unreachable from here: carry on at this address and try again later.
    document.cookie = 'buio_stay=1; Path=/; Max-Age=1800; SameSite=Lax';
    location.replace(to);
    return;
  }
  let moved = 0;
  try { moved = Number(localStorage.getItem(movedKey)) || 0; } catch {}
  // A copy taken long ago has been used since; sending it again would bring back
  // finished work. A very recent one is repeated in case it never arrived.
  const fresh = !moved || Date.now() - moved < 600000;
  let ticket = '';
  try {
    ticket = (await within(10000, post('/api/auth/handoff', { data: fresh ? await collect() : null }))).ticket;
    if (!moved) try { localStorage.setItem(movedKey, String(Date.now())); } catch {}
  } catch {}
  location.replace(origin + '/arrive#' + new URLSearchParams({ ticket, to }));
})();
