// Runs on /move (the retired address) and /arrive (the new one). See site-move.cjs.
(async () => {
  'use strict';
  const mode = document.currentScript.dataset.mode;
  const { collect, restore, transfer, each } = window.BuiNetwork.device;
  const movedKey = 'buio:moved';
  const within = (ms, work) => Promise.race([work, new Promise((_, reject) => setTimeout(() => reject(Error('Timed out')), ms))]);
  const localPath = value => {
    try { const url = new URL(value || '/', location.origin); return url.origin === location.origin && !/^\/(?:move|arrive)(?:\/|$)/.test(url.pathname) ? url.pathname + url.search + url.hash : '/'; }
    catch { return '/'; }
  };
  const post = (url, body) => fetch(url, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(response => response.ok ? response.json() : Promise.reject(Error('HTTP ' + response.status)));

  function incomplete(to) {
    const message = document.getElementById('message');
    message.textContent = '部分進度未能轉移。請保留原網址的資料，返回原網址再試。 Some progress could not be transferred. Retry from the original address.';
    const link = document.createElement('a');
    link.href = to; link.textContent = '繼續前往 BuiO · Continue';
    message.after(link);
  }
  if (mode === 'arrive') {
    const fields = new URLSearchParams(location.hash.slice(1));
    history.replaceState(null, '', '/arrive');
    const to = localPath(fields.get('to'));
    // From the paired address: a lesson is under way, so never stop here. Take
    // what arrives in time and leave a note for the page if something did not.
    async function carryOn() {
      const end = performance.now() + 3500, left = () => end - performance.now();
      let complete = !fields.has('partial'), studentId = null;
      const take = async result => {
        studentId = result.studentId;
        return !result.data || restore({ ...result.data, current: true }, studentId);
      };
      if (first && !await within(left(), take(first)).catch(() => false)) complete = false;
      if (!await each(fields.getAll('part'), left, async ticket => take(await post('/api/auth/handoff/claim', { ticket })))) complete = false;
      if (studentId && window.BuiReliable) {
        window.BuiReliable.remember(studentId);
        if (left() > 0) await within(left(), window.BuiReliable.resume()).catch(() => {});
      }
      if (!complete) try { sessionStorage.setItem('buio:partial', '1'); } catch {}
      location.replace(to);
    }
    let first = null;
    if (!fields.has('ticket') && !fields.has('device')) return carryOn();
    const claim = ticket => within(fields.has('device') ? 12000 : 3500, post('/api/auth/handoff/claim', { ticket }));
    try {
      const result = await claim(fields.get('ticket') || '');
      const { studentId, retired } = result;
      if (!retired) { first = result; return carryOn(); }
      let data = result.data;
      if (data?.batch) {
        const parts = fields.getAll('part');
        if (data.index !== 0 || parts.length + 1 !== data.count) throw Error('Incomplete handoff');
        const chunks = [data.chunk];
        for (const ticket of parts) {
          const part = await claim(ticket);
          if (part.studentId !== studentId || part.data?.batch !== data.batch ||
              part.data.index !== chunks.length || part.data.count !== data.count) throw Error('Mismatched handoff');
          chunks.push(part.data.chunk);
        }
        data = JSON.parse(chunks.join(''));
      }
      // Record completion at the destination only after the storage transactions
      // finish. A failed exchange or a different account must remain retryable.
      const receipt = movedKey + ':' + studentId;
      let received = false;
      try { received = retired && !!localStorage.getItem(receipt); } catch {}
      let complete = true;
      if (studentId && data && !received) {
        complete = await restore(data, studentId);
        if (complete) try { localStorage.setItem(receipt, String(Date.now())); received = true; } catch {}
      }
      // Lets the old address skip the upload on the next visit.
      if (studentId && received && fields.has('device')) await within(3000, post('/api/auth/handoff/done', { device: fields.get('device') })).catch(() => {});
      if (studentId && window.BuiReliable) {
        window.BuiReliable.remember(studentId);
        await within(4000, window.BuiReliable.resume()).catch(() => {});
      }
      if (!complete) return incomplete(to);
    } catch {
      // The old address names its device; without one this came from the paired address.
      if (!fields.has('device')) { fields.set('partial', '1'); fields.delete('part'); return carryOn(); }
      return incomplete(to);
    }
    location.replace(to);
    return;
  }

  // The browser carries the fragment over the redirect by itself.
  const to = localPath((new URLSearchParams(location.search).get('to') || '/') + location.hash);
  let device = '';
  try {
    device = localStorage.getItem(movedKey + '-device') || window.BuiNetwork.makeId();
    localStorage.setItem(movedKey + '-device', device);
  } catch {}
  const target = await post('/api/auth/handoff/target', { device }).catch(() => null);
  let origin = null;
  for (const candidate of target?.origins || []) {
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
  // Honour the marker written by earlier releases. New confirmations are
  // scoped to the receiving account, never to the entire shared iPad.
  let legacy = 0;
  try { legacy = Number(localStorage.getItem(movedKey)) || 0; } catch {}
  try {
    const fresh = !legacy || Date.now() - legacy < 600000;
    const data = target.studentId && fresh && !target.received ? await collect(target.studentId) : null;
    const fields = await transfer('', data, target.studentId);
    fields.set('to', to); fields.set('device', device);
    location.replace(origin + '/arrive#' + fields);
  } catch {
    // No complete set of tickets: keep the original session and all drafts.
    document.cookie = 'buio_stay=1; Path=/; Max-Age=1800; SameSite=Lax';
    incomplete(to);
  }
})();
