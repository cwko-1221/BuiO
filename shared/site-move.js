// Runs on /move (the retired address) and /arrive (the new one). See site-move.cjs.
(async () => {
  'use strict';
  const mode = document.currentScript.dataset.mode;
  const { collect, restore } = window.BuiNetwork.device;
  const movedKey = 'buio:moved';
  const within = (ms, work) => Promise.race([work, new Promise((_, reject) => setTimeout(() => reject(Error('Timed out')), ms))]);
  const localPath = value => {
    try { const url = new URL(value || '/', location.origin); return url.origin === location.origin && !/^\/(?:move|arrive)(?:\/|$)/.test(url.pathname) ? url.pathname + url.search + url.hash : '/'; }
    catch { return '/'; }
  };
  const post = (url, body) => fetch(url, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(response => response.ok ? response.json() : Promise.reject(Error('HTTP ' + response.status)));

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
